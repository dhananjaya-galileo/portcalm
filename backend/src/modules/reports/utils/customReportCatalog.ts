/**
 * Custom Report Builder catalog (HR Data Analyst).
 *
 * Declares the datasets the analyst can build reports on and, per dataset,
 * every column they can show / filter / group / sort by. The service checks
 * saved configurations against this catalog, and the frontend renders the
 * builder from it — so a new column is added here once.
 *
 * Deliberately not offered: NIC, bank details, salary.
 */

export const CUSTOM_REPORT_DATASETS = ["WORK_ITEMS", "EMPLOYEES"] as const;
export type CustomReportDataset = (typeof CUSTOM_REPORT_DATASETS)[number];

export type CustomReportColumnKind = "text" | "number" | "date";

export interface CustomReportColumn {
  key: string;
  label: string;
  kind: CustomReportColumnKind;
  /** Offered as a multi-select filter, and as a group-by option. */
  categorical?: boolean;
  /** Pre-ticked when a new report is started. */
  defaultSelected?: boolean;
}

export interface CustomReportDatasetMeta {
  key: CustomReportDataset;
  label: string;
  description: string;
  /** Column the date-range filter applies to. */
  dateColumn: string;
  dateLabel: string;
  columns: CustomReportColumn[];
}

const PERSON_COLUMNS: CustomReportColumn[] = [
  { key: "name", label: "Name", kind: "text", defaultSelected: true },
  { key: "employeeNo", label: "Employee No", kind: "text", defaultSelected: true },
  { key: "passportNumber", label: "Passport No", kind: "text" },
  { key: "nationality", label: "Nationality", kind: "text", categorical: true },
  { key: "department", label: "Department", kind: "text", categorical: true, defaultSelected: true },
  { key: "workLocation", label: "Work Location", kind: "text", categorical: true },
  { key: "divisionName", label: "Division", kind: "text", categorical: true, defaultSelected: true },
  { key: "subDivisionName", label: "Sub-Division", kind: "text", categorical: true },
];

export const CUSTOM_REPORT_CATALOG: Record<CustomReportDataset, CustomReportDatasetMeta> = {
  WORK_ITEMS: {
    key: "WORK_ITEMS",
    label: "Work Items (pending & completed)",
    description:
      "Visa applications, health checks, RV applications, renewals, visa cancellations, LE reapply, re-stamps, resignations / terminations, offers, local onboarding, other requests and cancelled / rejected items.",
    dateColumn: "date",
    dateLabel: "Key Date (waiting since / completed / closed)",
    columns: [
      ...PERSON_COLUMNS,
      { key: "personType", label: "Candidate / Employee", kind: "text", categorical: true },
      { key: "source", label: "Report Area", kind: "text", categorical: true, defaultSelected: true },
      { key: "type", label: "Type", kind: "text", categorical: true },
      { key: "status", label: "Status", kind: "text", categorical: true, defaultSelected: true },
      { key: "stage", label: "Stage", kind: "text", categorical: true, defaultSelected: true },
      { key: "currentlyWith", label: "Currently With", kind: "text", categorical: true, defaultSelected: true },
      { key: "agingDays", label: "Aging (days)", kind: "number", defaultSelected: true },
      { key: "agingBucket", label: "Aging Bucket", kind: "text", categorical: true },
      { key: "date", label: "Key Date", kind: "date", defaultSelected: true },
      { key: "remark", label: "Remark", kind: "text" },
    ],
  },
  EMPLOYEES: {
    key: "EMPLOYEES",
    label: "Employees",
    description: "All active-record employees across every division (headcount style reports).",
    dateColumn: "joiningDate",
    dateLabel: "Joining Date",
    columns: [
      ...PERSON_COLUMNS,
      { key: "gender", label: "Gender", kind: "text", categorical: true },
      { key: "designation", label: "Designation", kind: "text", categorical: true, defaultSelected: true },
      { key: "employmentType", label: "Employment Type", kind: "text", categorical: true },
      { key: "employmentStatus", label: "Employment Status", kind: "text", categorical: true, defaultSelected: true },
      { key: "residency", label: "Expat / Local", kind: "text", categorical: true },
      { key: "joiningDate", label: "Joining Date", kind: "date", defaultSelected: true },
      { key: "contractEndDate", label: "Contract End Date", kind: "date" },
    ],
  },
};

export function getDatasetMeta(dataset: CustomReportDataset) {
  return CUSTOM_REPORT_CATALOG[dataset];
}

export function findColumn(dataset: CustomReportDataset, key: string) {
  return CUSTOM_REPORT_CATALOG[dataset].columns.find((c) => c.key === key);
}

/** A report row: column key → display value (dates as YYYY-MM-DD). */
export type CustomReportRow = Record<string, string | number | null>;

export const WORK_ITEM_STATUS = {
  PENDING: "Pending",
  COMPLETED: "Completed",
  CLOSED: "Cancelled / Rejected",
} as const;

export const AGING_BUCKET_LABELS = {
  AGE_0_1: "Today (0–1 day)",
  AGE_2_7: "This Week (2–7 days)",
  AGE_8_30: "This Month (8–30 days)",
  AGE_OVER_30: "Over a Month (30+ days)",
} as const;

export function agingBucketLabel(days: number | null): string | null {
  if (days === null || days === undefined) return null;
  if (days <= 1) return AGING_BUCKET_LABELS.AGE_0_1;
  if (days <= 7) return AGING_BUCKET_LABELS.AGE_2_7;
  if (days <= 30) return AGING_BUCKET_LABELS.AGE_8_30;
  return AGING_BUCKET_LABELS.AGE_OVER_30;
}
