import { BaseService } from "../../../core/BaseService";
import { HrbpHeadDataRepository } from "../repositories/hrbpHead.repository";
import { ClientServiceRepository } from "../repositories/clientService.repository";
import { ClientServiceDivisionLevelQuery } from "../validators/clientService.schema";
import { getDivisionAndSubdivisionNameMaps } from "../../../utils/division-subdivision.helper";
import { REPORT_TIMEZONE, toDayKey } from "../utils/healthCheckReport";
import {
  agreementExpiryDate,
  BILLING_CATEGORY_LABELS,
  classifyAgreement,
  classifyBillingReport,
  DIVISION_LEVEL_TAB_STAGES,
  DivisionLevelTab,
} from "../utils/divisionLevelReport";
import { buildStageReport } from "../utils/stageReport";
import { ExportableStageRow, exportStageReport } from "../utils/stageReportExport";

const TAB_META: Record<DivisionLevelTab, { title: string; dateLabel: string }> = {
  agreements: { title: "Division Agreement Expiry", dateLabel: "Agreement Expiry" },
  billing: { title: "Division Billing Sign-off", dateLabel: "Billing Month" },
};

const DAY_MS = 24 * 60 * 60 * 1000;

/**
 * Client Service division-level reports (requirement section 9): agreement
 * expiry per division, and billing reports awaiting sign-off. Read-only,
 * scoped to the caller's assigned divisions / sub-divisions.
 */
export class ClientServiceDivisionLevelService extends BaseService {
  private scopeRepo = new HrbpHeadDataRepository();
  private repo = new ClientServiceRepository();

  async getReport(
    userId: string,
    tab: DivisionLevelTab,
    query: ClientServiceDivisionLevelQuery,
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

    const now = new Date();
    const rows =
      tab === "agreements"
        ? await this.agreementRows(scopedProducts, now)
        : await this.billingRows(scopedProducts, scopedLobs, now);

    const stages = DIVISION_LEVEL_TAB_STAGES[tab];
    const report = buildStageReport(rows, stages.keys, query, {
      paginate: options.paginate,
      searchText: (r) => [r.type, r.remark, ...r.details],
      sort:
        tab === "agreements"
          ? // Soonest expiry first; divisions with no dates last.
            (a, b) => (a.date ?? "9999").localeCompare(b.date ?? "9999")
          : undefined,
    });

    return {
      ...report,
      tab,
      title: TAB_META[tab].title,
      dateLabel: TAB_META[tab].dateLabel,
      timezone: REPORT_TIMEZONE,
      stageKeys: stages.keys,
      stageLabels: stages.labels,
    };
  }

  async exportReport(userId: string, tab: DivisionLevelTab, query: ClientServiceDivisionLevelQuery) {
    const report = await this.getReport(userId, tab, { ...query, stage: undefined }, {
      paginate: false,
    });
    return exportStageReport(report, query.format);
  }

  /** One row per division: agreement expiry = signed date + validity (years). */
  private async agreementRows(productCodes: string[], now: Date): Promise<ExportableStageRow[]> {
    const divisions = await this.repo.findDivisionAgreements(productCodes);

    return divisions.map((d) => {
      const expiry = agreementExpiryDate(d.signedDate, d.agreementValidityPeriod);
      const { stage, daysLeft } = classifyAgreement(now, expiry);
      const details: string[] = [];
      if (daysLeft !== null) {
        details.push(
          daysLeft < 0
            ? `Expired ${-daysLeft} d ago`
            : `${daysLeft} d left (${Math.floor(daysLeft / 7)} wks)`,
        );
      }
      details.push(
        d.signedDate ? `Signed ${toDayKey(d.signedDate)}` : "Signed date not set",
        d.agreementValidityPeriod
          ? `Validity ${d.agreementValidityPeriod} yr`
          : "Validity period not set",
        `${d.subDivisions.length} sub-division${d.subDivisions.length === 1 ? "" : "s"}`,
      );

      return {
        id: d.id,
        name: d.companyName,
        employeeNo: null,
        passportNumber: null,
        divisionCode: d.productCode,
        divisionName: d.companyName,
        // Division-wide row: group it under its own code in the breakdown.
        subDivisionCode: d.productCode,
        subDivisionName: "Whole division",
        stages: [stage],
        agingDays: null,
        link: null,
        type: d.productCode,
        date: expiry ? toDayKey(expiry) : null,
        details,
        remark: d.ownerName ? `Owner: ${d.ownerName}` : null,
      };
    });
  }

  /** One row per billing report, with the sign-off step it is waiting on. */
  private async billingRows(
    productCodes: string[],
    lobCodes: string[],
    now: Date,
  ): Promise<ExportableStageRow[]> {
    const [reports, steps] = await Promise.all([
      this.repo.findBillingReports(productCodes, lobCodes),
      this.repo.findBillingApprovalSteps(),
    ]);

    const stepsByFlow = new Map<string, typeof steps>();
    for (const s of steps) {
      stepsByFlow.set(s.flowType, [...(stepsByFlow.get(s.flowType) ?? []), s]);
    }

    const { divisionMap, subdivisionMap } = await getDivisionAndSubdivisionNameMaps(
      reports.map((r) => r.divisionCode),
      reports.map((r) => r.subdivisionCode || null),
    );

    return reports.map((r) => {
      const stage = classifyBillingReport(r.status);
      const flowSteps = stepsByFlow.get(r.billingCategory) ?? [];
      // SUBMITTED waits on the first step; IN_PROGRESS on currentStepOrder.
      const pendingStep =
        stage === "PENDING_SIGN_OFF"
          ? r.status === "SUBMITTED" || r.currentStepOrder === null
            ? flowSteps[0]
            : flowSteps.find((s) => s.order === r.currentStepOrder)
          : undefined;
      const lastAction = r.approvals[0];
      const category = BILLING_CATEGORY_LABELS[r.billingCategory] ?? r.billingCategory;

      const details: string[] = [
        `${r.employeeCount} employee${r.employeeCount === 1 ? "" : "s"} · ${Number(r.totalAmount).toLocaleString("en-US", { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`,
      ];
      if (pendingStep) {
        details.push(
          `Waiting on: ${pendingStep.label}${pendingStep.allowedRoles.length ? ` (${pendingStep.allowedRoles.join(", ")})` : ""}`,
        );
      }
      if (lastAction) {
        details.push(
          `Last: ${lastAction.stepLabel} ${lastAction.action.toLowerCase()}${lastAction.approverName ? ` by ${lastAction.approverName}` : ""} on ${toDayKey(lastAction.approvedAt)}`,
        );
      }

      const waitingSince = lastAction?.approvedAt ?? r.submittedAt ?? r.createdAt;
      const agingDays =
        stage === "PENDING_SIGN_OFF" || stage === "NOT_SUBMITTED"
          ? Math.max(
              0,
              Math.round(
                (Date.parse(`${toDayKey(now)}T00:00:00Z`) -
                  Date.parse(`${toDayKey(waitingSince)}T00:00:00Z`)) /
                  DAY_MS,
              ),
            )
          : null;

      const subCode = r.subdivisionCode || r.divisionCode;
      return {
        id: r.id,
        name: `${category} — ${r.billingPeriod.billingMonth}`,
        employeeNo: null,
        passportNumber: null,
        divisionCode: r.divisionCode,
        divisionName: divisionMap[r.divisionCode] ?? r.divisionCode,
        subDivisionCode: subCode,
        subDivisionName: r.subdivisionCode
          ? (subdivisionMap[r.subdivisionCode] ?? r.subdivisionCode)
          : "Whole division",
        stages: [stage],
        agingDays,
        link: null,
        type: r.billingCategory,
        date: toDayKey(r.billingPeriod.startDate),
        details,
        remark:
          stage === "REJECTED"
            ? `Rejected: ${r.rejectionReason ?? lastAction?.notes ?? "No reason given"}`
            : (lastAction?.notes ?? null),
      };
    });
  }
}
