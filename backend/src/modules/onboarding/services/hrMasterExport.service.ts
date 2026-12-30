import ExcelJS from "exceljs";
import { format } from "date-fns";
import { formatAddress } from "../../../utils/address.util";

const LIGHT_BLUE = "FFB4C6E7";
const YELLOW = "FFFFFF00";

export const HR_MASTER_EXPORT_COLUMNS = [
  { header: "Item No", key: "itemNo" },
  { header: "Emp No", key: "empNo" },
  {
    header: "Group Date of Join (Transfer Employees) DD-MMM-YYYY",
    key: "groupDateOfJoin",
    highlight: true,
  },
  { header: "Date of Join (DD-MMM-YYYY)", key: "dateOfJoin" },
  { header: "Probation End Date (DD-MMM-YYYY)", key: "probationEndDate" },
  {
    header: "Contract End Date (DD-MMM-YYYY)",
    key: "contractEndDate",
    highlight: true,
  },
  { header: "Status of Employee", key: "statusOfEmployee" },
  { header: "Reason for Inactive", key: "reasonForInactive" },
  { header: "W.E.F. Date of Inactive (DD-MMM-YYYY)", key: "wefDateOfInactive" },
  { header: "Division", key: "division" },
  { header: "LOB Code", key: "lobCode" },
  { header: "Divisional Representative", key: "divisionalRepresentative" },
  { header: "Expatriate / Local", key: "expatriateLocal" },
  { header: "Full Name", key: "fullName" },
  { header: "Designation", key: "designation" },
  { header: "Permanent Address", key: "permanentAddress" },
  { header: "Resident Address", key: "residentAddress" },
  { header: "Province", key: "province" },
  { header: "Country", key: "country" },
  { header: "Date of Birth (DD-MMM-YYYY)", key: "dateOfBirth" },
  { header: "NIC Number", key: "nicNumber" },
  { header: "Passport Number", key: "passportNumber" },
  { header: "Gender", key: "gender" },
  { header: "Civil Status", key: "civilStatus" },
  { header: "e-mail Address", key: "email" },
  { header: "Mobile Number", key: "mobileNumber" },
  { header: "Emergency Contact", key: "emergencyContact" },
  {
    header: "Emergency Contact Relationship",
    key: "emergencyContactRelationship",
  },
  { header: "Confirmed / Probation", key: "confirmedProbation" },
  { header: "Location", key: "location" },
  { header: "Basic Salary (USD)", key: "basicSalaryUsd" },
  { header: "Bank Account - USD", key: "bankAccountUsd" },
  { header: "Branch", key: "branch" },
  { header: "Branch Code", key: "branchCode" },
  { header: "Bank Account - LKR", key: "bankAccountLkr" },
  { header: "Branch2", key: "branch2" },
  { header: "Branch Code2", key: "branchCode2" },
  { header: "Remark", key: "remark" },
] as const;

// Used in place of "Status of Employee" by the HRBP Local / Expat onboarding
// exports, so they show the same two status columns as the on-screen table.
const SPLIT_STATUS_COLUMNS = [
  { header: "Offer Letter Status", key: "offerLetterStatus" },
  { header: "Onboarding Status", key: "onboardingStatus" },
] as const;

type HrMasterExportColumn =
  | (typeof HR_MASTER_EXPORT_COLUMNS)[number]
  | (typeof SPLIT_STATUS_COLUMNS)[number];

export type HrMasterExportRow = Record<
  HrMasterExportColumn["key"],
  string | number
>;

function getExportColumns(options?: {
  splitStatusColumns?: boolean;
  omitOfferLetterStatus?: boolean;
}): readonly HrMasterExportColumn[] {
  if (!options?.splitStatusColumns) return HR_MASTER_EXPORT_COLUMNS;
  // Expat has no offer acceptance step, so it only gets "Onboarding Status".
  const statusColumns = SPLIT_STATUS_COLUMNS.filter(
    (col) => !(options.omitOfferLetterStatus && col.key === "offerLetterStatus"),
  );
  return HR_MASTER_EXPORT_COLUMNS.flatMap<HrMasterExportColumn>((col) =>
    col.key === "statusOfEmployee" ? statusColumns : [col],
  );
}

type EmergencyContact = {
  emergencyContactName?: string | null;
  emergencyContactRelationship?: string | null;
  emergencyContactMobileNo?: string | null;
  emergencyMobileNo?: string | null;
  emergencyName?: string | null;
  emergencyRelationship?: string | null;
};

type ExportSourceRecord = {
  employeeNo?: string | null;
  hrNo?: string | null;
  groupDateOfJoin?: Date | string | null;
  commencementDate?: Date | string | null;
  probationPeriod?: string | null;
  contractEndDate?: Date | string | null;
  employmentStatus?: string | null;
  reasonForInactive?: string | null;
  dateOfInactive?: Date | string | null;
  divisionCode?: string | null;
  subdivisionCode?: string | null;
  divisionRepresentator?: string | null;
  isExpat?: boolean | null;
  fullName?: string | null;
  designation?: { title?: string | null } | string | null;
  permanentAddress?: string | null;
  residentialAddress?: string | null;
  province?: string | null;
  countryOfResidence?: string | null;
  dateOfBirth?: Date | string | null;
  nicOrPassport?: string | null;
  isPassport?: boolean | null;
  gender?: string | null;
  maritalStatus?: string | null;
  email?: string | null;
  contactNumber?: string | null;
  emergencyContacts?: EmergencyContact[] | null;
  workLocation?: string | null;
  basicSalary?: string | null;
  currencyType?: string | null;
  bankAccountNumber?: string | null;
  bankBranch?: string | null;
  branchCode?: string | null;
  oldAccountNumber?: string | null;
  oldBankCode?: string | null;
  oldBranchCode?: string | null;
  remark?: string | null;
  visaImmigration?: Array<{ passportNumber?: string | null }> | null;
  status?: string | null;
  offerStatus?: string | null;
  offerLetterStatus?: string | null;
  // Split status columns (HRBP Local / Expat onboarding exports only)
  offerLetterStatusColumn?: string | null;
  onboardingStatusColumn?: string | null;
};

export function deriveOfferExportStatus(row: {
  currentStepOrder?: number;
  currentRole?: string | null;
  status?: string;
}): string | undefined {
  if (row.currentStepOrder === 6) return "ACCEPTED";
  if (row.currentStepOrder === 5) return "SENT";
  if (row.currentRole === "CANDIDATE") return "PENDING";
  return undefined;
}

function formatExportDate(value?: Date | string | null): string {
  if (!value) return "";
  const d = value instanceof Date ? value : new Date(value);
  if (Number.isNaN(d.getTime())) return "";
  return format(d, "dd-MMM-yyyy");
}

function computeProbationEndDate(
  commencementDate?: Date | string | null,
  probationPeriod?: string | null,
): string {
  if (!commencementDate || !probationPeriod) return "";
  const days = parseInt(probationPeriod, 10);
  if (Number.isNaN(days)) return "";
  const d = new Date(commencementDate);
  d.setDate(d.getDate() + days);
  return formatExportDate(d);
}

function formatEnumLabel(value?: string | null): string {
  if (!value) return "";
  return value
    .replace(/_/g, " ")
    .toLowerCase()
    .replace(/\b\w/g, (c) => c.toUpperCase());
}

function mapConfirmedProbation(employmentStatus?: string | null): string {
  if (!employmentStatus) return "";
  const upper = employmentStatus.toUpperCase();
  if (upper === "CONFIRMED") return "Confirmed";
  if (upper === "PROBATION") return "Probation";
  return formatEnumLabel(employmentStatus);
}

function getDesignationTitle(
  designation?: { title?: string | null } | string | null,
): string {
  if (!designation) return "";
  if (typeof designation === "string") return designation;
  return designation.title ?? "";
}

function getEmergencyContact(
  record: ExportSourceRecord,
): EmergencyContact | undefined {
  return record.emergencyContacts?.[0];
}

function getPassportNumber(record: ExportSourceRecord): string {
  const fromVisa = record.visaImmigration?.[0]?.passportNumber;
  if (fromVisa) return fromVisa;
  if (record.isPassport && record.nicOrPassport) return record.nicOrPassport;
  return "";
}

function getNicNumber(record: ExportSourceRecord): string {
  if (record.isPassport) return "";
  return record.nicOrPassport ?? "";
}

type MergedExportStatus = {
  status?: string | null;
  offerStatus?: string | null;
  offerLetterStatusColumn?: string | null;
  onboardingStatusColumn?: string | null;
};

export function mergeCandidateExportRows<
  TCandidate extends { id: string },
>(
  candidates: TCandidate[],
  filteredRows: Array<{
    id: string;
    status?: string | null;
    offerStatus?: string | null;
    offerLetterStatus?: string | null;
    onboardingStatus?: string | null;
  }>,
): Array<TCandidate & MergedExportStatus> {
  const byId = new Map(candidates.map((candidate) => [candidate.id, candidate]));

  const merged: Array<TCandidate & MergedExportStatus> = [];
  for (const row of filteredRows) {
    const candidate = byId.get(row.id);
    if (!candidate) continue;
    merged.push({
      ...candidate,
      status: row.status ?? null,
      offerStatus: row.offerStatus ?? null,
      offerLetterStatusColumn: row.offerLetterStatus ?? null,
      onboardingStatusColumn: row.onboardingStatus ?? null,
    });
  }
  return merged;
}

export function mapToHrMasterExportRow(
  record: ExportSourceRecord,
  itemNo: number,
): HrMasterExportRow {
  const emergency = getEmergencyContact(record);
  const emergencyName =
    emergency?.emergencyContactName ?? emergency?.emergencyName ?? "";
  const emergencyMobile =
    emergency?.emergencyContactMobileNo ?? emergency?.emergencyMobileNo ?? "";
  const emergencyDisplay = [emergencyName, emergencyMobile]
    .filter(Boolean)
    .join(" / ");

  const status =
    record.offerStatus ??
    record.offerLetterStatus ??
    record.employmentStatus ??
    record.status ??
    "";

  return {
    itemNo,
    empNo: record.hrNo ?? record.employeeNo ?? "",
    groupDateOfJoin: formatExportDate(record.groupDateOfJoin),
    dateOfJoin: formatExportDate(record.commencementDate),
    probationEndDate: computeProbationEndDate(
      record.commencementDate,
      record.probationPeriod,
    ),
    contractEndDate: formatExportDate(record.contractEndDate),
    statusOfEmployee: formatEnumLabel(status),
    offerLetterStatus: formatEnumLabel(record.offerLetterStatusColumn) || "-",
    onboardingStatus: formatEnumLabel(record.onboardingStatusColumn) || "-",
    reasonForInactive: record.reasonForInactive ?? "",
    wefDateOfInactive: formatExportDate(record.dateOfInactive),
    division: record.divisionCode ?? "",
    lobCode: record.subdivisionCode ?? "",
    divisionalRepresentative: record.divisionRepresentator ?? "",
    expatriateLocal: record.isExpat ? "Expatriate" : "Local",
    fullName: record.fullName ?? "",
    designation: getDesignationTitle(record.designation),
    permanentAddress: formatAddress(record.permanentAddress),
    residentAddress: formatAddress(record.residentialAddress),
    province: record.province ?? "",
    country: record.countryOfResidence ?? "",
    dateOfBirth: formatExportDate(record.dateOfBirth),
    nicNumber: getNicNumber(record),
    passportNumber: getPassportNumber(record),
    gender: formatEnumLabel(record.gender),
    civilStatus: formatEnumLabel(record.maritalStatus),
    email: record.email ?? "",
    mobileNumber: record.contactNumber ?? "",
    emergencyContact: emergencyDisplay,
    emergencyContactRelationship:
      emergency?.emergencyContactRelationship ??
      emergency?.emergencyRelationship ??
      (emergency as { emergencyContactRelationship?: string | null })
        ?.emergencyContactRelationship ??
      "",
    confirmedProbation: mapConfirmedProbation(record.employmentStatus),
    location: record.workLocation ?? "",
    basicSalaryUsd:
      (record.currencyType ?? "USD").toUpperCase() === "USD"
        ? (record.basicSalary ?? "")
        : "",
    bankAccountUsd:
      (record.currencyType ?? "USD").toUpperCase() === "USD"
        ? (record.bankAccountNumber ?? "")
        : "",
    branch:
      (record.currencyType ?? "USD").toUpperCase() === "USD"
        ? (record.bankBranch ?? "")
        : "",
    branchCode:
      (record.currencyType ?? "USD").toUpperCase() === "USD"
        ? (record.branchCode ?? "")
        : "",
    bankAccountLkr: record.oldAccountNumber ?? "",
    branch2: record.oldBankCode ?? "",
    branchCode2: record.oldBranchCode ?? "",
    remark: record.remark ?? "",
  };
}

export async function generateHrMasterExportExcel(
  records: ExportSourceRecord[],
  sheetName = "Export",
  options?: { splitStatusColumns?: boolean; omitOfferLetterStatus?: boolean },
): Promise<Buffer> {
  const columns = getExportColumns(options);
  const workbook = new ExcelJS.Workbook();
  workbook.creator = "Sonar HR";
  workbook.created = new Date();

  const sheet = workbook.addWorksheet(sheetName);
  sheet.columns = columns.map((col) => ({
    header: col.header,
    key: col.key,
    width: Math.min(Math.max(col.header.length + 2, 14), 40),
  }));

  const headerRow = sheet.getRow(1);
  headerRow.font = { bold: true, size: 10 };
  headerRow.alignment = { vertical: "middle", wrapText: true };

  columns.forEach((col, index) => {
    const cell = headerRow.getCell(index + 1);
    cell.fill = {
      type: "pattern",
      pattern: "solid",
      fgColor: {
        argb: "highlight" in col && col.highlight ? YELLOW : LIGHT_BLUE,
      },
    };
    cell.border = {
      top: { style: "thin" },
      left: { style: "thin" },
      bottom: { style: "thin" },
      right: { style: "thin" },
    };
  });
  headerRow.height = 36;

  records.forEach((record, index) => {
    const rowData = mapToHrMasterExportRow(record, index + 1);
    const row = sheet.addRow(
      columns.map((col) => rowData[col.key] ?? ""),
    );
    row.font = { size: 10 };
    row.alignment = { vertical: "top", wrapText: true };
  });

  sheet.views = [{ state: "frozen", ySplit: 1 }];
  return Buffer.from(await workbook.xlsx.writeBuffer());
}
