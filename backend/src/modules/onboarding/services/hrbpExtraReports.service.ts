import { BaseService } from "../../../core/BaseService";
import { HrbpHeadDataRepository } from "../repositories/hrbpHead.repository";
import { HrbpExtraReportsRepository } from "../repositories/hrbpExtraReports.repository";
import { getDivisionAndSubdivisionNameMaps } from "../../../utils/division-subdivision.helper";
import { nationalityFilterValues } from "../../../utils/nationalityAliases";
import {
  REHIRE_PREV_DIVISION_HEAD_STEP_OFFSET,
  REHIRE_REOPEN_GM_HR_STEP_OFFSET,
  REJOIN_HRBP_STEP_OFFSET,
} from "../../../constants/rehireCompliance.constants";
import { buildStageReport } from "../utils/stageReport";
import { ExportableStageRow, exportStageReport } from "../utils/stageReportExport";
import { REPORT_TIMEZONE, toDayKey } from "../utils/healthCheckReport";
import {
  DEPENDANT_DOCS,
  DEPENDANT_PASSPORT_DOCS,
  DocumentRequirement,
  EXPAT_DOCS,
  GENERAL_REQUEST_STAGE_LABELS,
  HRBP_EXTRA_REPORT_META,
  HrbpExtraReportTab,
  LOCAL_ONBOARDING_DOCS,
  LOCAL_POST_ACCEPTANCE_DOCS,
  daysSince,
} from "../utils/hrbpExtraReport";
import { HrbpExtraReportQuery } from "../validators/hrbpReports.schema";

type Person = {
  id: string;
  employeeId: string | null;
  fullName: string;
  nicOrPassport: string | null;
  nationality: string | null;
  divisionCode: string | null;
  subdivisionCode: string | null;
};

/** Row skeleton for a person; names are filled in once for all rows. */
function personRow(
  id: string,
  p: Person,
  kind: "candidate" | "employee",
): Omit<ExportableStageRow, "stages" | "agingDays" | "type" | "date" | "details" | "remark"> {
  return {
    id,
    name: p.fullName,
    employeeNo: p.employeeId,
    passportNumber: p.nicOrPassport,
    nationality: p.nationality,
    divisionCode: p.divisionCode,
    divisionName: p.divisionCode ?? "",
    subDivisionCode: p.subdivisionCode ?? "",
    subDivisionName: p.subdivisionCode ?? "",
    link: { kind, id: p.id },
  };
}

const dayKey = (d: Date | null | undefined) => (d ? toDayKey(new Date(d)) : null);

type DocumentHolder = {
  isExpat: boolean;
  documents: { documentType: string; visaImmigrationId: string | null }[];
  visaImmigration: {
    id: string;
    relationWithCandidate: "SELF" | "SPOUSE" | "CHILDREN" | "DEPENDENT" | null;
    passportFullName: string;
  }[];
};

/**
 * Missing mandatory documents for one person and their dependants.
 * Returns the stage keys (one per missing requirement, plus HAS_MISSING /
 * COMPLETE) and readable detail lines.
 */
function checkMandatoryDocuments(person: DocumentHolder, postAcceptanceDue: boolean) {
  const own = new Set(
    person.documents.filter((d) => !d.visaImmigrationId).map((d) => d.documentType),
  );
  const byDependant = new Map<string, Set<string>>();
  for (const d of person.documents) {
    if (!d.visaImmigrationId) continue;
    const set = byDependant.get(d.visaImmigrationId) ?? new Set<string>();
    set.add(d.documentType);
    byDependant.set(d.visaImmigrationId, set);
  }
  const has = (r: DocumentRequirement, set?: Set<string>) => r.codes.some((c) => set?.has(c));

  const required = person.isExpat
    ? EXPAT_DOCS
    : [...LOCAL_ONBOARDING_DOCS, ...(postAcceptanceDue ? LOCAL_POST_ACCEPTANCE_DOCS : [])];
  const missingOwn = required.filter((r) => !has(r, own));

  const stages = missingOwn.map((r) => r.key);
  const details: string[] = missingOwn.length
    ? [`Missing: ${missingOwn.map((r) => r.label).join(", ")}`]
    : [];

  for (const dep of person.visaImmigration) {
    const rel = dep.relationWithCandidate;
    if (rel !== "SPOUSE" && rel !== "CHILDREN" && rel !== "DEPENDENT") continue;
    const cfg = DEPENDANT_DOCS[rel];
    const missing = [
      ...(has(cfg.relationshipDoc, own) ? [] : [cfg.relationshipDoc.label]),
      ...DEPENDANT_PASSPORT_DOCS.filter((r) => !has(r, byDependant.get(dep.id))).map(
        (r) => r.label,
      ),
    ];
    if (!missing.length) continue;
    if (!stages.includes(cfg.stage)) stages.push(cfg.stage);
    details.push(`${cfg.label} (${dep.passportFullName}): ${missing.join(", ")}`);
  }

  stages.unshift(stages.length ? "HAS_MISSING" : "COMPLETE");
  return { stages, details };
}
const amount = (v: string | null | undefined) => {
  const n = Number(v);
  return Number.isFinite(n) ? n : 0;
};

/**
 * HRBP-only dashboard reports (requirement section 8) that Client Service
 * does not have. Read-only. Scope comes from the shared division scope
 * resolver, which covers every division on the HRBP report routes.
 */
export class HrbpExtraReportsService extends BaseService {
  private scopeRepo = new HrbpHeadDataRepository();
  private repo = new HrbpExtraReportsRepository();

  async getReport(
    userId: string,
    tab: HrbpExtraReportTab,
    query: HrbpExtraReportQuery,
    options: { paginate?: boolean } = {},
  ) {
    const { productCodes, lobCodes } =
      await this.scopeRepo.getDivisionAndSubDivisionCodesByUserId(userId);
    const scopedProducts = query.divisionCode
      ? productCodes.filter((c) => c === query.divisionCode)
      : productCodes;
    const scopedLobs = query.subDivisionCode
      ? lobCodes.filter((c) => c === query.subDivisionCode)
      : lobCodes;
    const nationalities = nationalityFilterValues(query.nationality);
    const now = new Date();
    const month = query.month ?? now.getMonth() + 1;
    const year = query.year ?? now.getFullYear();

    const rows = await this.buildRows(tab, scopedProducts, scopedLobs, nationalities, now, {
      month,
      year,
    });

    const { divisionMap, subdivisionMap } = await getDivisionAndSubdivisionNameMaps(
      rows.map((r) => r.divisionCode),
      rows.map((r) => r.subDivisionCode),
    );
    for (const r of rows) {
      r.divisionName = divisionMap[r.divisionCode ?? ""] ?? r.divisionCode ?? "";
      r.subDivisionName = subdivisionMap[r.subDivisionCode] ?? r.subDivisionCode;
    }

    const meta = HRBP_EXTRA_REPORT_META[tab];
    const report = buildStageReport(rows, meta.keys, query, {
      paginate: options.paginate,
      searchText: (r) => [r.remark, ...r.details],
    });

    return {
      ...report,
      tab,
      title: meta.title,
      dateLabel: meta.dateLabel,
      timezone: REPORT_TIMEZONE,
      stageKeys: meta.keys,
      stageLabels: meta.labels,
      ...(tab === "epf-contributions" ? { month, year } : {}),
    };
  }

  async exportReport(userId: string, tab: HrbpExtraReportTab, query: HrbpExtraReportQuery) {
    // The missing-documents download honours the stage filter, so it can be
    // just the people with missing documents; other exports cover all rows.
    const stage = tab === "missing-documents" ? query.stage : undefined;
    const report = await this.getReport(userId, tab, { ...query, stage }, {
      paginate: false,
    });
    return exportStageReport(report, query.format);
  }

  private buildRows(
    tab: HrbpExtraReportTab,
    productCodes: string[],
    lobCodes: string[],
    nationalities: string[] | undefined,
    now: Date,
    period: { month: number; year: number },
  ): Promise<ExportableStageRow[]> {
    switch (tab) {
      case "rejoins":
        return this.rejoinRows(productCodes, lobCodes, nationalities, now);
      case "offer-changes":
        return this.offerChangeRows(productCodes, lobCodes, nationalities, now);
      case "missing-documents":
        return this.missingDocumentRows(productCodes, lobCodes, nationalities);
      case "epf-contributions":
        return this.epfContributionRows(productCodes, lobCodes, nationalities, period);
      case "epf-claims":
        return this.epfClaimRows(productCodes, lobCodes, nationalities, now);
      case "air-tickets":
        return this.airTicketRows(productCodes, lobCodes, nationalities, now);
      case "general-requests":
        return this.generalRequestRows(productCodes, lobCodes, nationalities, now);
    }
  }

  /** Any other request with its status (see GENERAL_REQUEST_STAGES). */
  private async generalRequestRows(
    productCodes: string[],
    lobCodes: string[],
    nationalities: string[] | undefined,
    now: Date,
  ): Promise<ExportableStageRow[]> {
    const [employeeEvents, candidateEvents] = await Promise.all([
      this.repo.findEmployeeGeneralRequests(productCodes, lobCodes, nationalities),
      this.repo.findCandidateGeneralRequests(productCodes, lobCodes, nationalities),
    ]);

    type Approval = {
      pendingAt: { role: { name: string; displayName: string | null } } | null;
      transactions: { actedAt: Date; action: string; comment: string | null }[];
    } | null;
    const row = (
      id: string,
      person: Person,
      kind: "candidate" | "employee",
      typeKey: string,
      status: string,
      createdAt: Date,
      approval: Approval,
      extraDetails: string[] = [],
    ): ExportableStageRow => {
      const last = approval?.transactions[0];
      const role = approval?.pendingAt?.role;
      const open = status === "PENDING" || status === "IN_APPROVAL";
      return {
        ...personRow(id, person, kind),
        stages: [status, typeKey],
        agingDays: open ? daysSince(last?.actedAt ?? createdAt, now) : null,
        type: GENERAL_REQUEST_STAGE_LABELS[typeKey as keyof typeof GENERAL_REQUEST_STAGE_LABELS],
        date: dayKey(createdAt),
        details: [
          ...extraDetails,
          open && role ? `Pending with ${role.displayName ?? role.name}` : "",
        ].filter(Boolean),
        remark: last?.comment ?? null,
      };
    };

    return [
      ...employeeEvents.map((e) =>
        row(
          e.id,
          e.employee,
          "employee",
          e.eventType === "VISA_TRANSFER" ? "VISA_TRANSFER" : "PROFILE_UPDATE",
          e.status,
          e.createdAt,
          e.approval,
        ),
      ),
      ...candidateEvents.map((e) =>
        row(
          e.id,
          e.candidate,
          "candidate",
          e.eventType === "RE_ONBOARDING" ? "RE_ONBOARDING" : "CANDIDATE_UPDATE",
          e.status,
          e.createdAt,
          e.approval,
          e.reOnboardingRequest?.reason ? [`Reason: ${e.reOnboardingRequest.reason}`] : [],
        ),
      ),
    ];
  }

  /** Rejoining employees: where each rejoin onboarding currently sits. */
  private async rejoinRows(
    productCodes: string[],
    lobCodes: string[],
    nationalities: string[] | undefined,
    now: Date,
  ): Promise<ExportableStageRow[]> {
    const forms = await this.repo.findRejoinForms();
    if (!forms.length) return [];
    const candidates = await this.repo.findCandidatesByIds(
      forms.map((f) => f.id),
      productCodes,
      lobCodes,
      nationalities,
    );
    const byId = new Map(candidates.map((c) => [c.id, c]));

    const rows: ExportableStageRow[] = [];
    for (const form of forms) {
      const candidate = byId.get(form.id);
      if (!candidate) continue; // outside scope / filters

      const last = form.transactions[0];
      const stages: string[] = [];
      let pending = false;
      if (form.status === "APPROVED") stages.push("APPROVED");
      else if (form.status === "REJECTED") stages.push("REJECTED");
      else if (form.status === "CANCELLED") stages.push("CANCELLED");
      else {
        pending = true;
        const step = form.currentStepOrder;
        if (step >= REHIRE_REOPEN_GM_HR_STEP_OFFSET) stages.push("PENDING_REOPEN_APPROVAL");
        else if (step >= REHIRE_PREV_DIVISION_HEAD_STEP_OFFSET)
          stages.push("PENDING_PREVIOUS_DIVISION_HEAD");
        else if (step >= REJOIN_HRBP_STEP_OFFSET) stages.push("PENDING_HRBP");
        else stages.push("IN_ONBOARDING_APPROVAL");
      }
      if (form.isRehireRestricted) stages.push("REHIRE_RESTRICTED");

      rows.push({
        ...personRow(form.id, candidate, "candidate"),
        stages,
        agingDays: pending ? daysSince(last?.actedAt, now) : null,
        type: "Rejoin",
        date: dayKey(last?.actedAt),
        details: [
          form.previousSubdivisionCode ? `Previous sub-division: ${form.previousSubdivisionCode}` : "",
          last ? `Last action: ${last.action} by ${last.role}` : "",
        ].filter(Boolean),
        remark: last?.comment ?? null,
      });
    }
    return rows;
  }

  /** Offer-letter changes requested after the offer was issued. */
  private async offerChangeRows(
    productCodes: string[],
    lobCodes: string[],
    nationalities: string[] | undefined,
    now: Date,
  ): Promise<ExportableStageRow[]> {
    const events = await this.repo.findOfferChangeRequests(productCodes, lobCodes, nationalities);
    return events.map((e) => {
      const change = e.offerLetterChangeRequest;
      const last = e.approval?.transactions[0];
      const pendingRole = e.approval?.pendingAt?.role;
      const open = e.status === "PENDING" || e.status === "IN_APPROVAL";
      return {
        ...personRow(e.id, e.candidate, "candidate"),
        stages: [e.status, ...(change ? [change.changeType] : [])],
        agingDays: open ? daysSince(last?.actedAt ?? e.createdAt, now) : null,
        type: "Offer Change",
        date: dayKey(e.createdAt),
        details: [
          change?.requestedDetails ?? "",
          open && pendingRole ? `Pending with ${pendingRole.displayName ?? pendingRole.name}` : "",
        ].filter(Boolean),
        remark: last?.comment ?? null,
      };
    });
  }

  /**
   * Mandatory document submission, one row per person: candidates still in
   * onboarding (not yet employees) and in-service employees, each with their
   * missing documents, including their dependants' documents.
   */
  private async missingDocumentRows(
    productCodes: string[],
    lobCodes: string[],
    nationalities: string[] | undefined,
  ): Promise<ExportableStageRow[]> {
    const [candidates, employees] = await Promise.all([
      this.repo.findCandidatesWithDocuments(productCodes, lobCodes, nationalities),
      this.repo.findEmployeesWithDocuments(productCodes, lobCodes, nationalities),
    ]);

    const candidateIds = candidates.map((c) => c.id);
    const [forms, accepted, converted] = candidateIds.length
      ? await Promise.all([
          this.repo.findOnboardingForms(candidateIds),
          this.repo.findCandidateIdsWithAcceptedOffer(candidateIds),
          this.repo.findConvertedCandidateIds(candidateIds),
        ])
      : [[], new Set<string>(), new Set<string>()];
    const formById = new Map(forms.map((f) => [f.id, f]));

    const rows: ExportableStageRow[] = [];

    for (const c of candidates) {
      if (converted.has(c.id)) continue; // listed as an employee instead
      const form = formById.get(c.id);
      if (!form || form.applicantType !== "MAIN_APPLICANT") continue;
      if (form.status === "REJECTED" || form.status === "CANCELLED") continue;

      const check = checkMandatoryDocuments(c, accepted.has(c.id));
      rows.push({
        ...personRow(c.id, c, "candidate"),
        stages: check.stages,
        agingDays: null,
        type: `Candidate · ${c.isExpat ? "Expat" : "Local"}`,
        date: dayKey(c.joiningDate),
        details: check.details,
        remark: null,
      });
    }

    for (const e of employees) {
      // Employees have accepted their offer, so post-acceptance documents are due.
      const check = checkMandatoryDocuments(e, true);
      rows.push({
        ...personRow(e.id, e, "employee"),
        stages: check.stages,
        agingDays: null,
        type: `Employee · ${e.isExpat ? "Expat" : "Local"}`,
        date: dayKey(e.joiningDate),
        details: check.details,
        remark: null,
      });
    }

    return rows;
  }

  /** Whether each in-service employee's EPF / ETF was contributed for the month. */
  private async epfContributionRows(
    productCodes: string[],
    lobCodes: string[],
    nationalities: string[] | undefined,
    period: { month: number; year: number },
  ): Promise<ExportableStageRow[]> {
    const [employees, cycles, subsWithPayroll] = await Promise.all([
      this.repo.findActiveEmployees(productCodes, lobCodes, nationalities),
      this.repo.findPayrollCycles(period.month, period.year, lobCodes),
      this.repo.findSubDivisionsWithPayroll(lobCodes),
    ]);
    const cycleBySub = new Map(cycles.map((c) => [c.subdivisionCode, c]));
    const payrolls = cycles.length ? await this.repo.findPayrollsByCycles(cycles.map((c) => c.id)) : [];
    const payrollByEmployee = new Map(payrolls.map((p) => [`${p.cycleId}:${p.employeeId}`, p]));
    const usesPayroll = new Set(subsWithPayroll);
    const monthEnd = new Date(period.year, period.month, 0, 23, 59, 59);
    const monthLabel = `${period.year}-${String(period.month).padStart(2, "0")}`;

    const rows: ExportableStageRow[] = [];
    for (const e of employees) {
      if (!e.subdivisionCode) continue;
      if (e.joiningDate && new Date(e.joiningDate) > monthEnd) continue; // not yet joined

      const cycle = cycleBySub.get(e.subdivisionCode);
      const payroll = cycle ? payrollByEmployee.get(`${cycle.id}:${e.id}`) : undefined;
      let stage: string;
      const details: string[] = [];

      if (!usesPayroll.has(e.subdivisionCode)) stage = "PAYROLL_NOT_IN_SYSTEM";
      else if (!cycle || !payroll) stage = "NOT_IN_PAYROLL";
      else {
        const epfEmployee = amount(payroll.epfEmployee);
        const epfEmployer = amount(payroll.epfEmployer);
        const etfEmployer = amount(payroll.etfEmployer);
        details.push(
          `EPF employee ${epfEmployee.toFixed(2)}`,
          `EPF employer ${epfEmployer.toFixed(2)}`,
          `ETF employer ${etfEmployer.toFixed(2)}`,
        );
        if (cycle.status !== "APPROVED" && cycle.status !== "PAID") {
          stage = "IN_PROCESS";
          details.push(`Payroll status: ${cycle.status}`);
        } else stage = epfEmployee + epfEmployer + etfEmployer > 0 ? "CONTRIBUTED" : "NO_CONTRIBUTION";
      }

      rows.push({
        ...personRow(`${e.id}:${monthLabel}`, e, "employee"),
        stages: [stage],
        agingDays: null,
        type: "EPF / ETF",
        date: monthLabel,
        details,
        remark: null,
      });
    }
    return rows;
  }

  /** EPF / ETF claim status of exited employees (exit checklist). */
  private async epfClaimRows(
    productCodes: string[],
    lobCodes: string[],
    nationalities: string[] | undefined,
    now: Date,
  ): Promise<ExportableStageRow[]> {
    const exits = await this.repo.findDiscontinuations(productCodes, lobCodes, nationalities);
    return exits.map((d) => {
      const stage = d.isEpfEtfClaimed
        ? "CLAIMED"
        : d.isEpfClaimSubmitted
          ? "CLAIM_SUBMITTED"
          : "CLAIM_PENDING";
      const waiting = stage !== "CLAIMED" && d.status !== "COMPLETED";
      return {
        ...personRow(d.id, d.employee, "employee"),
        stages: [stage],
        agingDays: waiting ? daysSince(d.lastWorkingDay, now) : null,
        type: d.resignationId ? "Resignation" : "Termination",
        date: dayKey(d.lastWorkingDay),
        details: [`Exit status: ${d.status}`],
        remark: d.reason ?? null,
      };
    });
  }

  /** Expat exits: return air ticket details and copy (exit checklist). */
  private async airTicketRows(
    productCodes: string[],
    lobCodes: string[],
    nationalities: string[] | undefined,
    now: Date,
  ): Promise<ExportableStageRow[]> {
    const exits = await this.repo.findDiscontinuations(productCodes, lobCodes, nationalities, {
      expatOnly: true,
    });

    return exits.map((d) => {
      const waiting = !d.isReturnTicketSubmitted && d.status !== "COMPLETED";
      return {
        ...personRow(d.id, d.employee, "employee"),
        stages: [d.isReturnTicketSubmitted ? "TICKET_SUBMITTED" : "TICKET_PENDING", d.status],
        agingDays: waiting ? daysSince(d.lastWorkingDay, now) : null,
        type: d.resignationId ? "Resignation" : "Termination",
        date: dayKey(d.returnTravelDate),
        details: [`Last working day: ${dayKey(d.lastWorkingDay) ?? "-"}`],
        remark: d.reason ?? null,
      };
    });
  }
}
