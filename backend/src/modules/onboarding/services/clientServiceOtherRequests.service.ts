import { BaseService } from "../../../core/BaseService";
import { HrbpHeadDataRepository } from "../repositories/hrbpHead.repository";
import { ClientServiceRepository } from "../repositories/clientService.repository";
import { WorkflowRepository } from "../repositories/workflow.repository";
import { ClientServiceOtherRequestsQuery } from "../validators/clientService.schema";
import { getDivisionAndSubdivisionNameMaps } from "../../../utils/division-subdivision.helper";
import { matchesNationality, nationalityFilterValues } from "../../../utils/nationalityAliases";
import { REPORT_TIMEZONE, toDayKey } from "../utils/healthCheckReport";
import { classifyRequest } from "../utils/requestPipeline";
import {
  classifyExit,
  classifyLetter,
  classifyLocalOnboarding,
  classifyOffer,
  classifyTransfer,
  daysUntil,
  isOpenExit,
  OTHER_REQUEST_TAB_STAGES,
  OtherRequestTab,
} from "../utils/otherRequestsReport";
import { buildStageReport, StageReportRow } from "../utils/stageReport";
import { exportStageReport } from "../utils/stageReportExport";

export interface OtherRequestRow extends StageReportRow {
  /** Short kind label, e.g. "Resignation", "Dependent", "Official Letter". */
  type: string | null;
  /** The tab's key date (see `dateLabel` in the response). */
  date: string | null;
  details: string[];
  remark: string | null;
}

const TAB_META: Record<OtherRequestTab, { title: string; dateLabel: string }> = {
  local: { title: "Local — New Requirement", dateLabel: "Raised" },
  restamp: { title: "Re-stamp Requests", dateLabel: "Submitted" },
  exits: { title: "Resignation / Termination", dateLabel: "Last Working Day" },
  offers: { title: "Offer Issued → Accepted → Onboarded", dateLabel: "Offer Issued" },
  passports: { title: "Staff Passport Expiry", dateLabel: "Passport Expiry" },
  requests: { title: "Other Requests", dateLabel: "Raised" },
};

const DAY_MS = 24 * 60 * 60 * 1000;

function agingSince(now: Date, since: Date) {
  return Math.max(
    0,
    Math.round(
      (Date.parse(`${toDayKey(now)}T00:00:00Z`) - Date.parse(`${toDayKey(since)}T00:00:00Z`)) /
        DAY_MS,
    ),
  );
}

/**
 * Client Service "Other Requests" report (requirement section 8): re-stamp,
 * resignation / termination, offer funnel, passport expiry, and other
 * requests (official letters, internal transfers). Read-only, scoped to the
 * caller's assigned divisions / sub-divisions.
 */
export class ClientServiceOtherRequestsService extends BaseService {
  private scopeRepo = new HrbpHeadDataRepository();
  private repo = new ClientServiceRepository();
  private workflowRepo = new WorkflowRepository();

  async getReport(
    userId: string,
    tab: OtherRequestTab,
    query: ClientServiceOtherRequestsQuery,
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
    const rows = await this.buildRows(tab, scopedProducts, scopedLobs, query, now, nationalities);

    const { divisionMap, subdivisionMap } = await getDivisionAndSubdivisionNameMaps(
      rows.map((r) => r.divisionCode),
      rows.map((r) => r.subDivisionCode),
    );
    for (const r of rows) {
      r.divisionName = divisionMap[r.divisionCode ?? ""] ?? r.divisionCode ?? "";
      r.subDivisionName = subdivisionMap[r.subDivisionCode] ?? r.subDivisionCode;
    }

    const stages = OTHER_REQUEST_TAB_STAGES[tab];
    const report = buildStageReport(rows, stages.keys, query, {
      paginate: options.paginate,
      searchText: (r) => [r.remark, ...r.details],
      // Passports: soonest expiry first; offers: newest first; others: longest waiting.
      sort:
        tab === "passports"
          ? (a, b) => (a.date ?? "").localeCompare(b.date ?? "")
          : tab === "offers"
            ? (a, b) => (b.date ?? "").localeCompare(a.date ?? "")
            : undefined,
    });

    return {
      ...report,
      tab,
      title: TAB_META[tab].title,
      dateLabel: TAB_META[tab].dateLabel,
      timezone: REPORT_TIMEZONE,
      expiryWindowDays: query.expiryWindowDays,
      stageKeys: stages.keys,
      stageLabels: stages.labels,
    };
  }

  async exportReport(userId: string, tab: OtherRequestTab, query: ClientServiceOtherRequestsQuery) {
    const report = await this.getReport(userId, tab, { ...query, stage: undefined }, {
      paginate: false,
    });
    return exportStageReport(report, query.format);
  }

  private async buildRows(
    tab: OtherRequestTab,
    productCodes: string[],
    lobCodes: string[],
    query: ClientServiceOtherRequestsQuery,
    now: Date,
    nationalities?: string[],
  ): Promise<OtherRequestRow[]> {
    switch (tab) {
      case "local":
        return this.localOnboardingRows(productCodes, lobCodes, now, nationalities);
      case "restamp":
        return this.restampRows(productCodes, lobCodes, now, nationalities);
      case "exits":
        return this.exitRows(productCodes, lobCodes, now, nationalities);
      case "offers":
        return this.offerRows(productCodes, lobCodes, query, nationalities);
      case "passports":
        return this.passportRows(productCodes, lobCodes, query, now, nationalities);
      case "requests":
        return this.requestRows(productCodes, lobCodes, now, nationalities);
    }
  }

  /**
   * Local new-requirement onboarding: where each submitted local application
   * is (Division Head after ER, Onboarding Team, SM HR / GM, candidate), and
   * corrections sent back to the division with their reason.
   */
  private async localOnboardingRows(
    productCodes: string[],
    lobCodes: string[],
    now: Date,
    nationalities?: string[],
  ) {
    const candidates = (
      await this.repo.findOfferFunnelCandidates(productCodes, lobCodes, nationalities)
    ).filter(
      (c) => !c.isExpat,
    );
    const forms = await this.workflowRepo.getFormsWithFullHistoryByIds(candidates.map((c) => c.id));
    const formById = new Map(forms.map((f) => [f.id, f]));
    const rows: OtherRequestRow[] = [];

    for (const c of candidates) {
      const form = formById.get(c.id);
      if (!form || form.candidateType !== "LOCAL") continue;
      const currentStep = form.workflow.steps.find((s) => s.stepOrder === form.currentStepOrder);
      const { stage, correction } = classifyLocalOnboarding({
        status: form.status,
        currentRole: currentStep?.role ?? null,
        transactions: form.transactions,
      });
      if (!stage) continue;

      const lastMoved = form.transactions[0]?.actedAt;
      const firstTx = form.transactions[form.transactions.length - 1];
      rows.push({
        id: c.id,
        name: c.fullName,
        employeeNo: c.employeeNo,
        passportNumber: c.nicOrPassport,
        nationality: c.nationality ?? null,
        divisionCode: c.divisionCode,
        divisionName: "",
        subDivisionCode: c.subdivisionCode ?? "",
        subDivisionName: "",
        stages: [stage],
        agingDays:
          stage !== "ONBOARDING_COMPLETE" && lastMoved ? agingSince(now, lastMoved) : null,
        link: c.employees ? { kind: "employee", id: c.employees.id } : { kind: "candidate", id: c.id },
        type: "Local",
        date: firstTx ? toDayKey(firstTx.actedAt) : null,
        details: [
          ...(c.positionAppliedFor ? [c.positionAppliedFor] : []),
          ...(currentStep && stage !== "ONBOARDING_COMPLETE" ? [`With ${currentStep.role}`] : []),
        ],
        remark: correction
          ? `Returned by ${correction.returnedByRole}: ${correction.reason ?? "No reason given"}`
          : null,
      });
    }

    return rows;
  }

  /** Latest re-stamp request per employee / candidate on the shared request pipeline. */
  private async restampRows(
    productCodes: string[],
    lobCodes: string[],
    now: Date,
    nationalities?: string[],
  ) {
    const [employeeEvents, candidateEvents] = await Promise.all([
      this.repo.findEmployeeRestampEvents(productCodes, lobCodes, nationalities),
      this.repo.findCandidateRestampEvents(productCodes, lobCodes, nationalities),
    ]);
    const rows: OtherRequestRow[] = [];

    const approvalInfo = (
      e: (typeof employeeEvents)[number] | (typeof candidateEvents)[number],
    ) => {
      const approval = e.approval;
      const rejection =
        e.status === "REJECTED" ? approval?.transactions.find((t) => t.action === "REJECTED") : undefined;
      const cancel =
        e.status === "CANCELLED" ? approval?.transactions.find((t) => t.action === "CANCELLED") : undefined;
      const rejectedBy = rejection
        ? approval?.template.steps.find((s) => s.stepOrder === rejection.stepOrder)?.role.name
        : undefined;
      const passports = e.restampRequests.map(
        (r) =>
          `${r.visaImmigration.relationWithCandidate === "SELF" || !r.visaImmigration.relationWithCandidate ? "Self" : r.visaImmigration.passportFullName}: ${r.passportNumber}`,
      );
      return {
        event: {
          status: e.status,
          createdAt: e.createdAt,
          pendingRole: approval?.pendingAt.role.name ?? null,
          lastActionAt: approval?.transactions[0]?.actedAt ?? null,
        },
        remark: rejection
          ? `Returned${rejectedBy ? ` by ${rejectedBy}` : ""}: ${rejection.comment ?? "No reason given"}`
          : cancel
            ? `Cancelled: ${cancel.comment ?? ""}`
            : null,
        passports,
        withRole:
          e.status === "PENDING" || e.status === "IN_APPROVAL"
            ? (approval?.pendingAt.role.displayName ?? approval?.pendingAt.role.name ?? null)
            : null,
      };
    };

    const dieState = (
      d: { createdAt: Date; dieRequestBatch: { isApproved: boolean; status: string; requestLetterKey: string | null; documentKeys: string[] } } | null | undefined,
    ) =>
      d
        ? {
            approved: d.dieRequestBatch.isApproved,
            submitted:
              !!d.dieRequestBatch.requestLetterKey ||
              d.dieRequestBatch.documentKeys.length > 0 ||
              d.dieRequestBatch.status === "CLOSED",
          }
        : null;

    const seenEmployees = new Set<string>();
    for (const e of employeeEvents) {
      if (seenEmployees.has(e.employee.id)) continue;
      seenEmployees.add(e.employee.id);
      const emp = e.employee;
      const info = approvalInfo(e);
      const pcecItem = emp.pcecRequestItem
        .filter((i) => i.createdAt >= e.createdAt)
        .sort((a, b) => b.createdAt.getTime() - a.createdAt.getTime())[0];
      const dieItem =
        emp.dieRequestCandidate.find((d) => d.createdAt >= e.createdAt) ?? null;
      const pcec = pcecItem
        ? { approved: pcecItem.pcecBatch.isApproved, lettersGenerated: pcecItem.pcecBatch.documentKeys.length > 0 }
        : null;
      const die = dieState(dieItem);
      const { stage, agingDays } = classifyRequest({
        now,
        event: info.event,
        pcec,
        die,
        // The new passport is applied on approval; the visa is re-stamped once
        // PCEC clears it (and DIE, when it was sent there).
        completed: !!pcec?.approved && (!die || die.approved),
      });
      rows.push({
        id: `emp-${e.id}`,
        name: emp.fullName,
        employeeNo: emp.employeeNo,
        passportNumber: emp.nicOrPassport,
        nationality: emp.nationality ?? null,
        divisionCode: emp.divisionCode,
        divisionName: "",
        subDivisionCode: emp.subdivisionCode ?? "",
        subDivisionName: "",
        stages: [stage],
        agingDays,
        link: { kind: "employee", id: emp.id },
        type: "Employee",
        date: toDayKey(e.createdAt),
        details: [
          ...(info.withRole ? [`With ${info.withRole}`] : []),
          ...info.passports,
          ...(pcecItem ? [`PCEC ${pcecItem.pcecBatch.requestNo}`] : []),
        ],
        remark: info.remark,
      });
    }

    const seenCandidates = new Set<string>();
    for (const e of candidateEvents) {
      if (seenCandidates.has(e.candidate.id)) continue;
      seenCandidates.add(e.candidate.id);
      const c = e.candidate;
      const info = approvalInfo(e);
      const pcecItem = c.leBatchItems
        .filter((i) => i.createdAt >= e.createdAt)
        .flatMap((i) => i.pcecRequestItems)
        .sort((a, b) => b.createdAt.getTime() - a.createdAt.getTime())[0];
      const dieItem = c.dieRequestCandidates.find((d) => d.createdAt >= e.createdAt);
      const die = dieState(dieItem);
      const { stage, agingDays } = classifyRequest({
        now,
        event: info.event,
        pcec: pcecItem
          ? { approved: pcecItem.pcecBatch.isApproved, lettersGenerated: pcecItem.pcecBatch.documentKeys.length > 0 }
          : null,
        die,
        // Candidate re-stamps run LE → PCEC → DIE; DIE approval completes it.
        completed: !!die?.approved,
      });
      rows.push({
        id: `cand-${e.id}`,
        name: c.fullName,
        employeeNo: c.employeeNo,
        passportNumber: c.nicOrPassport,
        nationality: c.nationality ?? null,
        divisionCode: c.divisionCode,
        divisionName: "",
        subDivisionCode: c.subdivisionCode ?? "",
        subDivisionName: "",
        stages: [stage],
        agingDays,
        link: { kind: "candidate", id: c.id },
        type: "Candidate",
        date: toDayKey(e.createdAt),
        details: [
          ...(info.withRole ? [`With ${info.withRole}`] : []),
          ...info.passports,
          ...(pcecItem ? [`PCEC ${pcecItem.pcecBatch.requestNo}`] : []),
        ],
        remark: info.remark,
      });
    }

    return rows;
  }

  /** Resignations (with their exit process) plus exits not raised as a resignation. */
  private async exitRows(
    productCodes: string[],
    lobCodes: string[],
    now: Date,
    nationalities?: string[],
  ) {
    const [resignations, terminations] = await Promise.all([
      this.repo.findResignations(productCodes, lobCodes, nationalities),
      this.repo.findTerminations(productCodes, lobCodes, nationalities),
    ]);
    const rows: OtherRequestRow[] = [];

    for (const r of resignations) {
      const stages = classifyExit({
        isResignation: true,
        resignationStatus: r.status,
        discontinuationStatus: r.discontinuation?.status ?? null,
      });
      const lwd = r.discontinuation?.lastWorkingDay ?? r.confirmedLwd ?? r.proposedLwd;
      const lastMoved = r.discontinuation?.updatedAt ?? r.updatedAt;
      rows.push({
        id: `res-${r.id}`,
        name: r.employee.fullName,
        employeeNo: r.employee.employeeNo,
        passportNumber: r.employee.nicOrPassport,
        nationality: r.employee.nationality ?? null,
        divisionCode: r.employee.divisionCode,
        divisionName: "",
        subDivisionCode: r.employee.subdivisionCode ?? "",
        subDivisionName: "",
        stages,
        agingDays: isOpenExit(stages) ? agingSince(now, lastMoved) : null,
        link: { kind: "employee", id: r.employee.id },
        type: r.employee.isExpat ? "Resignation · Expat" : "Resignation · Local",
        date: toDayKey(lwd),
        details: [`Submitted ${toDayKey(r.createdAt)}`],
        remark: r.reason,
      });
    }

    for (const d of terminations) {
      const stages = classifyExit({
        isResignation: false,
        resignationStatus: null,
        discontinuationStatus: d.status,
      });
      rows.push({
        id: `term-${d.id}`,
        name: d.employee.fullName,
        employeeNo: d.employee.employeeNo,
        passportNumber: d.employee.nicOrPassport,
        nationality: d.employee.nationality ?? null,
        divisionCode: d.employee.divisionCode,
        divisionName: "",
        subDivisionCode: d.employee.subdivisionCode ?? "",
        subDivisionName: "",
        stages,
        agingDays: isOpenExit(stages) ? agingSince(now, d.updatedAt) : null,
        link: { kind: "employee", id: d.employee.id },
        type: d.employee.isExpat ? "Termination · Expat" : "Termination · Local",
        date: toDayKey(d.lastWorkingDay),
        details: [d.reviewId ? "From performance review" : "Discontinuation", `Raised ${toDayKey(d.createdAt)}`],
        remark: d.reason,
      });
    }

    return rows;
  }

  /** Every candidate whose offer was issued, and whether it was accepted / onboarded. */
  private async offerRows(
    productCodes: string[],
    lobCodes: string[],
    query: ClientServiceOtherRequestsQuery,
    nationalities?: string[],
  ) {
    let candidates = await this.repo.findOfferFunnelCandidates(
      productCodes,
      lobCodes,
      nationalities,
    );
    if (query.candidateType) {
      candidates = candidates.filter((c) => (c.isExpat ? "EXPAT" : "LOCAL") === query.candidateType);
    }
    const forms = await this.workflowRepo.getFormsWithFullHistoryByIds(candidates.map((c) => c.id));
    const formById = new Map(forms.map((f) => [f.id, f]));
    const rows: OtherRequestRow[] = [];

    for (const c of candidates) {
      const form = formById.get(c.id);
      if (!form) continue;
      const candidateStep = form.workflow.steps.find((s) => s.role === "CANDIDATE");
      const result = classifyOffer({
        formStatus: form.status,
        currentStepOrder: form.currentStepOrder,
        candidateStepOrder: candidateStep?.stepOrder ?? null,
        transactions: form.transactions,
        onboardedAt: c.employees?.createdAt ?? null,
      });
      if (!result.stages.length) continue;

      const awaiting = result.stages.includes("AWAITING_RESPONSE");
      rows.push({
        id: c.id,
        name: c.fullName,
        employeeNo: c.employeeNo,
        passportNumber: c.nicOrPassport,
        nationality: c.nationality ?? null,
        divisionCode: c.divisionCode,
        divisionName: "",
        subDivisionCode: c.subdivisionCode ?? "",
        subDivisionName: "",
        stages: result.stages,
        agingDays: awaiting && result.issuedAt ? agingSince(new Date(), result.issuedAt) : null,
        link: c.employees ? { kind: "employee", id: c.employees.id } : { kind: "candidate", id: c.id },
        type: c.isExpat ? "Expat" : "Local",
        date: result.issuedAt ? toDayKey(result.issuedAt) : null,
        details: [
          ...(c.positionAppliedFor ? [c.positionAppliedFor] : []),
          ...(result.respondedAt ? [`Responded ${toDayKey(result.respondedAt)}`] : []),
          ...(c.employees ? [`Onboarded ${toDayKey(c.employees.createdAt)}`] : []),
        ],
        remark: null,
      });
    }

    return rows;
  }

  /** Staff and dependent passports expired, or expiring within the window. */
  private async passportRows(
    productCodes: string[],
    lobCodes: string[],
    query: ClientServiceOtherRequestsQuery,
    now: Date,
    nationalities?: string[],
  ) {
    const until =new Date(now.getTime() + query.expiryWindowDays * DAY_MS);
    const records = await this.repo.findExpiringPassports(
      productCodes,
      lobCodes,
      until,
      nationalities,
    );

    const rows = records.map((vi): OtherRequestRow => {
      const isSelf = vi.relationWithCandidate === "SELF" || !vi.relationWithCandidate;
      const days = daysUntil(now, vi.passportDateExpiry);
      const restamp = vi.employee.employeeEvents[0];
      return {
        id: vi.id,
        name: isSelf ? vi.employee.fullName : vi.passportFullName,
        employeeNo: vi.employee.employeeNo,
        passportNumber: vi.passportNumber,
        // A dependant's own nationality is the one on their passport.
        nationality: (isSelf ? vi.employee.nationality : vi.passportNationality) ?? null,
        divisionCode: vi.employee.divisionCode,
        divisionName: "",
        subDivisionCode: vi.employee.subdivisionCode ?? "",
        subDivisionName: "",
        stages: [days < 0 ? "EXPIRED" : "EXPIRING", isSelf ? "SELF" : "DEPENDENT"],
        agingDays: null,
        link: { kind: "employee", id: vi.employee.id },
        type: isSelf ? "Staff" : `Dependent (${vi.relationWithCandidate})`,
        date: toDayKey(vi.passportDateExpiry),
        details: [
          days < 0 ? `Expired ${-days} d ago` : days === 0 ? "Expires today" : `${days} d left`,
          ...(isSelf ? [] : [`Dependent of ${vi.employee.fullName}`]),
          ...(vi.passportNationality ? [vi.passportNationality] : []),
          ...(restamp ? [`Re-stamp ${restamp.status.toLowerCase().replace("_", " ")} since ${toDayKey(restamp.createdAt)}`] : []),
        ],
        remark: null,
      };
    });
    // Fetched when the passport or the employee matches; keep each row by its own.
    return rows.filter((r) => matchesNationality(r.nationality, nationalities));
  }

  /** Official letter requests and internal transfers. */
  private async requestRows(
    productCodes: string[],
    lobCodes: string[],
    now: Date,
    nationalities?: string[],
  ) {
    const [letters, transfers] = await Promise.all([
      this.repo.findOfficialLetterRequests(productCodes, lobCodes, nationalities),
      this.repo.findTransferRequests(lobCodes, nationalities),
    ]);
    const rows: OtherRequestRow[] = [];

    for (const l of letters) {
      const stages = classifyLetter(l.status);
      rows.push({
        id: `letter-${l.id}`,
        name: l.employee.fullName,
        employeeNo: l.employee.employeeNo,
        passportNumber: l.employee.nicOrPassport,
        nationality: l.employee.nationality ?? null,
        divisionCode: l.divisionCode,
        divisionName: "",
        subDivisionCode: l.subdivisionCode,
        subDivisionName: "",
        stages,
        agingDays:
          stages.includes("LETTER_COMPLETED") || l.status === "REJECTED" || l.status === "CANCELLED"
            ? null
            : agingSince(now, l.updatedAt),
        link: { kind: "employee", id: l.employee.id },
        type: `Official Letter · ${l.letterType.name}`,
        date: toDayKey(l.createdAt),
        details: [],
        remark: l.reason,
      });
    }

    const inScope = new Set(lobCodes);
    for (const t of transfers) {
      const stages = classifyTransfer(t.status, t.stage);
      const open = !stages.includes("TRANSFER_COMPLETED") && !stages.includes("TRANSFER_REJECTED");
      // Attribute to the side that's in the caller's scope (outgoing first).
      const subCode = inScope.has(t.fromSubdivisionCode) ? t.fromSubdivisionCode : t.toSubdivisionCode;
      rows.push({
        id: `transfer-${t.id}`,
        name: t.employee.fullName,
        employeeNo: t.employee.employeeNo,
        passportNumber: t.employee.nicOrPassport,
        nationality: t.employee.nationality ?? null,
        divisionCode: t.employee.divisionCode,
        divisionName: "",
        subDivisionCode: subCode,
        subDivisionName: "",
        stages,
        agingDays: open ? agingSince(now, t.updatedAt) : null,
        link: { kind: "employee", id: t.employee.id },
        type: "Internal Transfer",
        date: toDayKey(t.createdAt),
        details: [
          `${t.fromSubdivisionCode} → ${t.toSubdivisionCode}`,
          ...(t.effectiveTransferDate ? [`Effective ${toDayKey(t.effectiveTransferDate)}`] : []),
        ],
        remark: t.reason,
      });
    }

    return rows;
  }
}
