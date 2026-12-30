import { BaseService } from "../../../core/BaseService";
import { ClientServiceService } from "../../onboarding/services/clientService.service";
import { ClientServiceOtherRequestsService } from "../../onboarding/services/clientServiceOtherRequests.service";
import { VISA_APPLICATION_STAGE_LABELS } from "../../onboarding/utils/visaApplicationPipeline";
import { HEALTH_CHECK_STAGE_LABELS } from "../../onboarding/utils/healthCheckReport";
import {
  RV_APPLICATION_STAGE_LABELS,
  RV_APPLICATION_TYPE_LABELS,
} from "../../onboarding/utils/rvApplicationReport";
import { RENEWAL_STAGE_LABELS } from "../../onboarding/utils/renewalReport";
import { VISA_CANCELLATION_STAGE_LABELS } from "../../onboarding/utils/visaCancellationReport";
import { REQUEST_STAGE_LABELS } from "../../onboarding/utils/requestPipeline";
import { OtherRequestTab } from "../../onboarding/utils/otherRequestsReport";
import {
  CANCELLATION_BUCKET_LABELS,
  CANCELLATION_SOURCE_LABELS,
} from "../../onboarding/utils/cancellationReport";
import { canonicalNationality } from "../../../utils/nationalityAliases";
import { CustomReportRepository } from "../repositories/customReport.repository";
import {
  agingBucketLabel,
  CustomReportDataset,
  CustomReportRow,
  WORK_ITEM_STATUS,
} from "../utils/customReportCatalog";
import {
  currentlyWith,
  daysBetween,
  pickStage,
  roleLabel,
  statusOfStage,
  toDateKey,
  waitingSince,
  WorkItemStatus,
} from "../utils/customReportWorkItems";

type Link = { kind: "candidate" | "employee"; id: string } | null;

interface PersonRowLike {
  id: string;
  name: string;
  employeeNo: string | null;
  passportNumber: string | null;
  nationality?: string | null;
  divisionName: string;
  subDivisionName: string;
  link: Link;
}

interface WorkItemInput {
  stages: readonly string[];
  labels: Record<string, string>;
  /** Days waiting, as the source report computes it (pending items). */
  agingDays?: number | null;
  /** Workflow role the item is with (Role enum value). */
  role?: string | null;
  /** Already-human "currently with" text from the source report. */
  withText?: string | null;
  type?: string | null;
  remark?: string | null;
  /** Process start / end, for "days taken" on completed items. */
  startDate?: string | Date | null;
  endDate?: string | Date | null;
  /** The source report's own key date, used when nothing more specific. */
  keyDate?: string | Date | null;
  forceStatus?: WorkItemStatus;
  stageLabel?: string;
}

interface WorkItem extends CustomReportRow {
  status: string;
}

/**
 * Areas whose cancelled / rejected items are already listed (with their
 * remark and who closed them) by the Cancelled / Rejected report — skipped
 * from the area itself so they aren't counted twice.
 */
const CLOSED_LISTED_ELSEWHERE = new Set(["New Visa Applications", "LE Reapply", "Re-stamp"]);

const OTHER_TABS: [OtherRequestTab, string][] = [
  ["local", "Local Onboarding"],
  ["restamp", "Re-stamp"],
  ["exits", "Resignation / Termination"],
  ["offers", "Offers"],
  ["requests", "Letters / Transfers"],
];

const BLANK = null;

function humanize(value: string | null | undefined) {
  if (!value) return null;
  return value
    .toLowerCase()
    .split("_")
    .map((w) => w.charAt(0).toUpperCase() + w.slice(1))
    .join(" ");
}

function nationalityLabel(value: string | null | undefined) {
  return value?.trim() ? canonicalNationality(value) : null;
}

/**
 * Builds the full, unfiltered row set of a Custom Report dataset for a user.
 * Work Items reuse the Client Service reports (same stage logic and the same
 * organisation-wide scope the HR Data Analyst has there); Employees come
 * straight from the employee master.
 */
export class CustomReportDataService extends BaseService {
  private reports = new ClientServiceService();
  private otherRequests = new ClientServiceOtherRequestsService();
  private repo = new CustomReportRepository();

  async collect(userId: string, dataset: CustomReportDataset): Promise<CustomReportRow[]> {
    return dataset === "EMPLOYEES" ? this.collectEmployees() : this.collectWorkItems(userId);
  }

  // ---------------------------------------------------------------- Employees

  private async collectEmployees(): Promise<CustomReportRow[]> {
    const [employees, divisions, subDivisions] = await Promise.all([
      this.repo.findEmployeesForReport(),
      this.repo.findDivisionNames(),
      this.repo.findSubDivisionNames(),
    ]);
    const divisionName = new Map(divisions.map((d) => [d.productCode, d.companyName]));
    const subDivisionName = new Map(subDivisions.map((s) => [s.lobCode, s.lobName]));

    return employees.map((e) => ({
      name: e.fullName,
      employeeNo: e.employeeNo,
      // nicOrPassport holds an NIC for locals — only ever shown when it is a passport.
      passportNumber: e.visaImmigration[0]?.passportNumber ?? (e.isPassport ? e.nicOrPassport : null),
      nationality: nationalityLabel(e.nationality),
      department: e.department?.name ?? BLANK,
      workLocation: e.workLocation?.trim() || BLANK,
      divisionName: divisionName.get(e.divisionCode) ?? e.divisionCode,
      subDivisionName: e.subdivisionCode
        ? (subDivisionName.get(e.subdivisionCode) ?? e.subdivisionCode)
        : BLANK,
      gender: humanize(e.gender),
      designation: e.designation?.title ?? BLANK,
      employmentType: humanize(e.employmentType),
      employmentStatus: humanize(e.employmentStatus),
      residency: e.isExpat ? "Expat" : "Local",
      joiningDate: toDateKey(e.joiningDate ?? e.commencementDate),
      contractEndDate: toDateKey(e.contractEndDate),
    }));
  }

  // --------------------------------------------------------------- Work items

  private async collectWorkItems(userId: string): Promise<CustomReportRow[]> {
    const base = { page: 1, limit: 100, format: "xlsx" as const };
    const full = { paginate: false };
    const otherTab = (tab: OtherRequestTab) =>
      this.otherRequests.getReport(userId, tab, { ...base, expiryWindowDays: 180 }, full);

    const [visa, hc, rv, renewals, vc, le, cancellations, ...others] = await Promise.all([
      this.reports.getVisaApplicationsReport(userId, { ...base, expiryWindowDays: 30 }, full),
      this.reports.getHealthChecksReport(userId, { ...base, view: "all" }, full),
      this.reports.getRvApplicationsReport(userId, { ...base, view: "all" }, full),
      this.reports.getRenewalsReport(userId, { ...base, view: "all", expiryWindowDays: 42 }, full),
      this.reports.getVisaCancellationsReport(userId, { ...base, tab: "visa-cancellation" }, full),
      this.reports.getVisaCancellationsReport(userId, { ...base, tab: "le-reapply" }, full),
      this.reports.getCancellationsReport(userId, { ...base, view: "all" }, full),
      ...OTHER_TABS.map(([tab]) => otherTab(tab)),
    ]);

    const items: { row: WorkItem; link: Link }[] = [];
    const add = (source: string, r: PersonRowLike, input: WorkItemInput) => {
      const stage = pickStage(input.stages);
      const status = input.forceStatus ?? statusOfStage(stage);
      if (status === WORK_ITEM_STATUS.CLOSED && !input.forceStatus && CLOSED_LISTED_ELSEWHERE.has(source)) {
        return;
      }

      const pending = status === WORK_ITEM_STATUS.PENDING;
      const agingDays = pending
        ? (input.agingDays ?? null)
        : status === WORK_ITEM_STATUS.COMPLETED
          ? daysBetween(input.startDate, input.endDate)
          : null;
      const date = pending
        ? (waitingSince(input.agingDays) ?? toDateKey(input.keyDate))
        : (toDateKey(input.endDate) ?? toDateKey(input.keyDate));

      items.push({
        link: r.link,
        row: {
          name: r.name,
          employeeNo: r.employeeNo,
          passportNumber: r.passportNumber,
          nationality: nationalityLabel(r.nationality),
          department: BLANK,
          workLocation: BLANK,
          divisionName: r.divisionName || BLANK,
          subDivisionName: r.subDivisionName || BLANK,
          personType: r.link ? (r.link.kind === "employee" ? "Employee" : "Candidate") : BLANK,
          source,
          type: input.type ?? BLANK,
          status,
          stage: input.stageLabel ?? (stage ? (input.labels[stage] ?? humanize(stage)) : BLANK),
          currentlyWith: pending
            ? (input.withText ?? currentlyWith(status, stage, input.role))
            : BLANK,
          agingDays,
          agingBucket: pending ? agingBucketLabel(agingDays) : BLANK,
          date,
          remark: input.remark?.trim() || BLANK,
        },
      });
    };

    for (const r of visa.rows) {
      add("New Visa Applications", { ...r, name: r.candidateName }, {
        stages: r.stages,
        labels: VISA_APPLICATION_STAGE_LABELS,
        agingDays: r.agingDays,
        role: r.currentRole,
        type: r.applicantType === "DEPENDANT" ? "Dependant" : "Main Applicant",
        remark: r.correction?.reason ?? r.woCancelReason,
        // Issued rows age from the latest workflow action (the issuance).
        keyDate: waitingSince(r.agingDays),
      });
    }

    for (const r of hc.rows) {
      add("Health Checks", r, {
        stages: r.stages,
        labels: HEALTH_CHECK_STAGE_LABELS,
        agingDays: r.overdueDays,
        type: humanize(r.type),
        remark: r.resultStatus,
        startDate: r.appointmentDate,
        endDate: r.completedDate,
        keyDate: r.appointmentDate,
      });
    }

    for (const r of rv.rows) {
      add("RV Applications", r, {
        stages: r.stages,
        labels: RV_APPLICATION_STAGE_LABELS,
        agingDays: r.agingDays,
        type: RV_APPLICATION_TYPE_LABELS[r.type] ?? humanize(r.type),
        startDate: r.submittedDate,
        endDate: r.issuedDate,
        keyDate: r.submittedDate,
      });
    }

    for (const r of renewals.rows) {
      const stage = pickStage(r.stages);
      add("RV Renewals", r, {
        stages: r.stages,
        labels: RENEWAL_STAGE_LABELS,
        agingDays: r.agingDays,
        // Only "Pending Other Approval" carries a real approver name; the
        // rest of currentWith is a stage label, so derive from the stage.
        withText: stage === "PENDING_OTHER_APPROVAL" ? r.currentWith : null,
        remark: r.correction?.reason ?? null,
        startDate: r.renewalSubmittedDate,
        keyDate: r.renewalSubmittedDate ?? r.rvExpiryDate,
      });
    }

    // Both tabs return both row kinds in `rows`'s type; each tab's rows are its own kind.
    for (const r of vc.rows) {
      if (!("exitType" in r)) continue;
      add("Visa Cancellation", r, {
        stages: r.stages,
        labels: VISA_CANCELLATION_STAGE_LABELS,
        agingDays: r.agingDays,
        type: humanize(r.exitType),
        remark: r.reason,
        startDate: r.lastWorkingDay,
        keyDate: r.submittedToDieDate ?? r.lastWorkingDay,
      });
    }

    for (const r of le.rows) {
      if (!("leIssuedDate" in r)) continue;
      add("LE Reapply", r, {
        stages: r.stages,
        labels: REQUEST_STAGE_LABELS,
        agingDays: r.agingDays,
        withText: r.currentWith,
        remark: r.correction?.reason ?? r.cancelRemark,
        startDate: r.submittedDate,
        endDate: r.leIssuedDate,
        keyDate: r.submittedDate,
      });
    }

    OTHER_TABS.forEach(([, source], i) => {
      const report = others[i];
      for (const r of report.rows) {
        add(source, r, {
          stages: r.stages,
          labels: report.stageLabels as Record<string, string>,
          agingDays: r.agingDays,
          type: r.type,
          remark: [r.remark, ...r.details].filter(Boolean).join(" · "),
          keyDate: r.date,
          endDate: r.date,
        });
      }
    });

    for (const r of cancellations.rows) {
      const by = CANCELLATION_BUCKET_LABELS[r.by] ?? r.by;
      add("Cancelled / Rejected", r, {
        stages: [],
        labels: {},
        forceStatus: WORK_ITEM_STATUS.CLOSED,
        stageLabel: humanize(r.outcome) ?? r.outcome,
        type: CANCELLATION_SOURCE_LABELS[r.source] ?? r.source,
        remark: `${by}${r.byRole ? ` (${roleLabel(r.byRole)})` : ""}${r.remark ? `: ${r.remark}` : ""}`,
        keyDate: r.dateKey,
      });
    }

    await this.addPersonAttributes(items);
    return items.map((i) => i.row);
  }

  /** Department and work location come from the candidate / employee record. */
  private async addPersonAttributes(items: { row: CustomReportRow; link: Link }[]) {
    const ids = (kind: "candidate" | "employee") => [
      ...new Set(items.filter((i) => i.link?.kind === kind).map((i) => i.link!.id)),
    ];
    const [candidates, employees] = await Promise.all([
      this.repo.findCandidateAttributes(ids("candidate")),
      this.repo.findEmployeeAttributes(ids("employee")),
    ]);
    const byKey = new Map<string, { workLocation: string; department: { name: string } | null }>();
    for (const c of candidates) byKey.set(`candidate:${c.id}`, c);
    for (const e of employees) byKey.set(`employee:${e.id}`, e);

    for (const { row, link } of items) {
      const attrs = link ? byKey.get(`${link.kind}:${link.id}`) : undefined;
      if (!attrs) continue;
      row.department = attrs.department?.name ?? BLANK;
      row.workLocation = attrs.workLocation?.trim() || BLANK;
    }
  }
}
