import crypto from "crypto";
import { BillingCategory } from "../../../../prisma/generated/prisma/client";
import { ENV } from "../../../config/env";

// One saved report row. Holds no NIC/passport — see BillingReportVersion in billing.prisma.
export interface BillingVersionRow {
  entityKey: string;
  candidateId: string | null;
  employeeId: string | null;
  dependentVisaImmigrationId: string;
  no: number;
  epf: string;
  name: string;
  doj?: string;
  leIssuedDate?: string;
  expatOrLocal?: string;
  remark?: string;
  visaDuration?: string;
  rowHash: string;
}

export interface BillingMissingRow {
  entityKey: string;
  epf: string;
  name: string;
  // Given by the analyst when the version is sent for approval
  reason?: string;
}

type RowContent = Omit<BillingVersionRow, "rowHash"> & { nicOrPassport: string };

// Report columns whose change creates a new version, per report type (mirrors the report
// and export columns). NIC/passport, EPF and name apply to every report.
const VERSIONED_FIELDS: Record<string, (keyof RowContent)[]> = {
  [BillingCategory.LEP]: ["leIssuedDate"],
  [BillingCategory.RVP]: ["doj", "remark", "visaDuration"],
  [BillingCategory.ONB]: ["doj"],
  [BillingCategory.HRM]: ["doj"],
};

export const billingEntityKey = (tx: {
  candidateId?: string | null;
  employeeId?: string | null;
  dependentVisaImmigrationId?: string | null;
}): string => `${tx.candidateId ?? ""}|${tx.employeeId ?? ""}|${tx.dependentVisaImmigrationId ?? ""}`;

// Keyed so the low-entropy NIC/passport inside a row can't be brute-forced from a stored hash
export function hashBillingRow(row: RowContent, category: string): string {
  const fields = [
    row.epf,
    row.name,
    row.nicOrPassport,
    ...(VERSIONED_FIELDS[category] ?? []).map((field) => row[field] ?? ""),
  ];
  return crypto
    .createHmac("sha256", `billing-report-row:${ENV.JWT_SECRET}`)
    .update(JSON.stringify(fields))
    .digest("hex");
}

// Same display as the client's report date helpers: taken from the stored UTC date, so a
// date never shifts with the server's timezone. HRM/ONB use DD-MM-YYYY, others DD Mon YYYY.
export function formatVersionDate(date: Date | string | null | undefined, category: string): string {
  if (!date) return "";
  const iso = new Date(date).toISOString();
  const [year, month, day] = iso.slice(0, 10).split("-");
  if (category === BillingCategory.HRM || category === BillingCategory.ONB) return `${day}-${month}-${year}`;
  const monthName = new Date(iso).toLocaleDateString("en-GB", { month: "short", timeZone: "UTC" });
  return `${day} ${monthName} ${year}`;
}

const rowHashes = (rows: BillingVersionRow[]) => new Map(rows.map((r) => [r.entityKey, r.rowHash]));

// Same people with the same visible values, regardless of row order
export function hasSameRows(a: BillingVersionRow[], b: BillingVersionRow[]): boolean {
  if (a.length !== b.length) return false;
  const hashes = rowHashes(b);
  return a.every((row) => hashes.get(row.entityKey) === row.rowHash);
}

// Rows of the previous version that are absent from the current one
export function findMissingRows(previous: BillingVersionRow[], current: BillingVersionRow[]): BillingMissingRow[] {
  const currentKeys = new Set(current.map((r) => r.entityKey));
  return previous
    .filter((r) => !currentKeys.has(r.entityKey))
    .map(({ entityKey, epf, name }) => ({ entityKey, epf, name }));
}

export const describeMissingRow = (row: BillingMissingRow): string => (row.epf ? `${row.name} (${row.epf})` : row.name);

export const allVersionRows = (version: { employeeRows: unknown; dependentRows: unknown }): BillingVersionRow[] => [
  ...(version.employeeRows as unknown as BillingVersionRow[]),
  ...(version.dependentRows as unknown as BillingVersionRow[]),
];

const FIELD_LABELS: Partial<Record<keyof RowContent, string>> = {
  leIssuedDate: "LE Issue Date",
  remark: "Remark",
  visaDuration: "Visa Duration",
};

// What changed between two versions, for the new-version email. NIC/passport isn't saved, so
// it is the one left when a row's hash differs but none of its saved values do.
export function describeAmendedFields(
  earlier: BillingVersionRow[],
  current: BillingVersionRow[],
  category: string,
): string[] {
  const earlierByKey = new Map(earlier.map((r) => [r.entityKey, r]));
  const dojLabel = category === BillingCategory.ONB ? "DOJ/HC" : "DOJ";
  const fields = new Set<string>();

  for (const row of current) {
    const before = earlierByKey.get(row.entityKey);
    if (!before) {
      fields.add("Employee added");
      continue;
    }
    if (before.rowHash === row.rowHash) continue;

    const changed: string[] = [];
    if (before.epf !== row.epf) changed.push("EPF");
    if (before.name !== row.name) changed.push("Name");
    for (const field of VERSIONED_FIELDS[category] ?? []) {
      if ((before[field as keyof BillingVersionRow] ?? "") !== (row[field as keyof BillingVersionRow] ?? "")) {
        changed.push(field === "doj" ? dojLabel : FIELD_LABELS[field] ?? String(field));
      }
    }
    if (changed.length === 0) changed.push("NIC/Passport");
    changed.forEach((label) => fields.add(label));
  }
  return [...fields];
}
