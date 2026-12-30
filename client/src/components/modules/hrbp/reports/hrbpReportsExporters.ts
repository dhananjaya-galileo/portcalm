"use client";

/* eslint-disable @typescript-eslint/no-explicit-any */
import * as XLSX from "xlsx";
import jsPDF from "jspdf";
import autoTable from "jspdf-autotable";
import { format } from "date-fns";

export type TotalEmployeeReportRow = {
  itemNo: number;
  employeeNo: string | null;
  fullName: string;
  employmentStatus: string;
  groupDateOfJoin: string | null;
  designation: string | null;
  employmentLevel: string | null;
};

export type DivisionEmployeeReportRow = {
  division: string;
  itemNo: number;
  employeeNo: string | null;
  fullName: string;
  employmentStatus: string;
  groupDateOfJoin: string | null;
  designation: string | null;
};

export type VisaStampedReportRow = {
  itemNo: number;
  employeeNo: string | null;
  fullName: string;
  visaStampedDate: string | null;
  division?: string;
  employeeType?: string;
};

export type LandingEndorsementReportRow = {
  itemNo: number;
  employeeNo: string | null;
  fullName: string;
  landingEndorsementIssuedDate: string | null;
  employmentStatus?: string;
  division?: string;
};

export type ApprovedEmployeeReportRow = {
  itemNo: number;
  employeeNo: string | null;
  fullName: string;
  confirmedOrProbation: string;
  statusOfEmployee: string;
  approvedDate: string | null;
};
export type GenericReportRow = Record<string, any>;

function toExcelDate(value: string | Date | null | undefined) {
  if (!value) return "";
  const d = value instanceof Date ? value : new Date(value);
  if (Number.isNaN(d.getTime())) return typeof value === "string" ? value : "";
  return format(d, "dd-MMM-yyyy");
}

function toStringValue(value: any) {
  if (value === null || value === undefined) return "";
  return String(value);
}

export function exportTotalEmployeesExcel(rows: TotalEmployeeReportRow[]) {
  const mapped = rows.map((r) => ({
    "Item No": r.itemNo,
    "EMP No": toStringValue(r.employeeNo),
    "Full Name of Employee": r.fullName,
    "Status of Employee": r.employmentStatus,
    "Date of Join (Group)": toExcelDate(r.groupDateOfJoin),
    Designation: toStringValue(r.designation),
    "Employment Level": toStringValue(r.employmentLevel),
  }));

  const wb = XLSX.utils.book_new();
  const ws: XLSX.WorkSheet = XLSX.utils.json_to_sheet(mapped);
  XLSX.utils.book_append_sheet(wb, ws, "Total Employees");

  XLSX.writeFile(wb, "total_employee_report.xlsx");
}

export function exportDivisionEmployeesExcel(
  rows: DivisionEmployeeReportRow[],
) {
  const mapped = rows.map((r) => ({
    Division: r.division,
    "Item No": r.itemNo,
    "EMP No": toStringValue(r.employeeNo),
    "Full Name of Employee": r.fullName,
    "Status of Employee": r.employmentStatus,
    "Date of Join (Group)": toExcelDate(r.groupDateOfJoin),
    Designation: toStringValue(r.designation),
  }));

  const wb = XLSX.utils.book_new();
  const ws: XLSX.WorkSheet = XLSX.utils.json_to_sheet(mapped);
  XLSX.utils.book_append_sheet(wb, ws, "Division Employees");

  XLSX.writeFile(wb, "division_employee_report.xlsx");
}

export function exportVisaStampedEmployeesExcel(
  rows: VisaStampedReportRow[],
) {
  const mapped = rows.map((r) => ({
    "EMP No": toStringValue(r.employeeNo),
    "Full Name of Employee": r.fullName,
    "Visa Stamped Date": toExcelDate(r.visaStampedDate),
  }));

  const wb = XLSX.utils.book_new();
  const ws: XLSX.WorkSheet = XLSX.utils.json_to_sheet(mapped);
  XLSX.utils.book_append_sheet(wb, ws, "Visa Stamped");

  XLSX.writeFile(wb, "visa_stamped_report.xlsx");
}

function makePdfDoc(title: string) {
  const doc = new jsPDF({ orientation: "landscape", unit: "pt", format: "a4" });
  doc.setFontSize(14);
  doc.text(title, 40, 40);
  return doc;
}

export function exportTotalEmployeesPdf(rows: TotalEmployeeReportRow[]) {
  const doc = makePdfDoc("Total Employee Report");
  const head = [
    [
      "Item No",
      "EMP No",
      "Full Name of Employee",
      "Status of Employee",
      "Date of Join (Group)",
      "Designation",
      "Employment Level",
    ],
  ];

  const body = rows.map((r) => [
    r.itemNo,
    toStringValue(r.employeeNo),
    r.fullName,
    r.employmentStatus,
    toExcelDate(r.groupDateOfJoin),
    toStringValue(r.designation),
    toStringValue(r.employmentLevel),
  ]);

  autoTable(doc, {
    head,
    body,
    startY: 60,
    styles: { fontSize: 8 },
    headStyles: { fillColor: [30, 58, 95] },
  });

  doc.save("total_employee_report.pdf");
}

export function exportDivisionEmployeesPdf(
  rows: DivisionEmployeeReportRow[],
) {
  const doc = makePdfDoc("Division-wise Employee Report");
  const head = [
    [
      "Division",
      "Item No",
      "EMP No",
      "Full Name of Employee",
      "Status of Employee",
      "Date of Join (Group)",
      "Designation",
    ],
  ];

  const body = rows.map((r) => [
    r.division,
    r.itemNo,
    toStringValue(r.employeeNo),
    r.fullName,
    r.employmentStatus,
    toExcelDate(r.groupDateOfJoin),
    toStringValue(r.designation),
  ]);

  autoTable(doc, {
    head,
    body,
    startY: 60,
    styles: { fontSize: 8 },
    headStyles: { fillColor: [30, 58, 95] },
  });

  doc.save("division_employee_report.pdf");
}

export function exportVisaStampedEmployeesPdf(
  rows: VisaStampedReportRow[],
) {
  const doc = makePdfDoc("Total Visa Stamped Report");
  const head = [["EMP No", "Full Name of Employee", "Visa Stamped Date"]];
  const body = rows.map((r) => [
    toStringValue(r.employeeNo),
    r.fullName,
    toExcelDate(r.visaStampedDate),
  ]);

  autoTable(doc, {
    head,
    body,
    startY: 60,
    styles: { fontSize: 10 },
    headStyles: { fillColor: [30, 58, 95] },
  });

  doc.save("visa_stamped_report.pdf");
}

export function exportLandingEndorsementExcel(
  rows: LandingEndorsementReportRow[],
  includeDivision = false,
) {
  const mapped = rows.map((r) => ({
    ...(includeDivision ? { Division: toStringValue(r.division) } : {}),
    "EMP No": toStringValue(r.employeeNo),
    "Full Name of Employee": r.fullName,
    "Landing Endorsement Issued Date": toExcelDate(r.landingEndorsementIssuedDate),
    ...(includeDivision ? {} : { "Status of Employee": toStringValue(r.employmentStatus) }),
  }));
  const wb = XLSX.utils.book_new();
  const ws: XLSX.WorkSheet = XLSX.utils.json_to_sheet(mapped);
  XLSX.utils.book_append_sheet(wb, ws, "Landing Endorsement");
  XLSX.writeFile(
    wb,
    includeDivision
      ? "division_landing_endorsement_report.xlsx"
      : "landing_endorsement_report.xlsx",
  );
}

export function exportLandingEndorsementPdf(
  rows: LandingEndorsementReportRow[],
  includeDivision = false,
) {
  const doc = makePdfDoc(
    includeDivision
      ? "Division Wise Landing Endorsement Issued Report"
      : "Total Landing Endorsement Issued Report",
  );
  const head = includeDivision
    ? [["Division", "EMP No", "Full Name of Employee", "Landing Endorsement Issued Date"]]
    : [[
      "EMP No",
      "Full Name of Employee",
      "Landing Endorsement Issued Date",
      "Status of Employee",
    ]];
  const body = includeDivision
    ? rows.map((r) => [
      toStringValue(r.division),
      toStringValue(r.employeeNo),
      r.fullName,
      toExcelDate(r.landingEndorsementIssuedDate),
    ])
    : rows.map((r) => [
      toStringValue(r.employeeNo),
      r.fullName,
      toExcelDate(r.landingEndorsementIssuedDate),
      toStringValue(r.employmentStatus),
    ]);
  autoTable(doc, { head, body, startY: 60, styles: { fontSize: 9 }, headStyles: { fillColor: [30, 58, 95] } });
  doc.save(
    includeDivision
      ? "division_landing_endorsement_report.pdf"
      : "landing_endorsement_report.pdf",
  );
}

export function exportApprovedEmployeesExcel(rows: ApprovedEmployeeReportRow[]) {
  const mapped = rows.map((r) => ({
    "EMP No": toStringValue(r.employeeNo),
    "Full Name of Employee": r.fullName,
    "Confirmed or Probation": r.confirmedOrProbation,
    "Status of Employee": r.statusOfEmployee,
    "Approved Date": toExcelDate(r.approvedDate),
  }));
  const wb = XLSX.utils.book_new();
  const ws: XLSX.WorkSheet = XLSX.utils.json_to_sheet(mapped);
  XLSX.utils.book_append_sheet(wb, ws, "Approved Employees");
  XLSX.writeFile(wb, "total_approved_employee_report.xlsx");
}

export function exportApprovedEmployeesPdf(rows: ApprovedEmployeeReportRow[]) {
  const doc = makePdfDoc("Total Approved Employee List");
  const head = [[
    "EMP No",
    "Full Name of Employee",
    "Confirmed or Probation",
    "Status of Employee",
    "Approved Date",
  ]];
  const body = rows.map((r) => [
    toStringValue(r.employeeNo),
    r.fullName,
    r.confirmedOrProbation,
    r.statusOfEmployee,
    toExcelDate(r.approvedDate),
  ]);
  autoTable(doc, { head, body, startY: 60, styles: { fontSize: 9 }, headStyles: { fillColor: [30, 58, 95] } });
  doc.save("total_approved_employee_report.pdf");
}

export function exportGenericExcel(
  rows: GenericReportRow[],
  filename: string,
) {
  const mapped = rows.map((r) => {
    const out: Record<string, string | number> = {};
    Object.entries(r).forEach(([k, v]) => {
      if (v instanceof Date) out[k] = toExcelDate(v.toISOString());
      else if (typeof v === "string" && k.toLowerCase().includes("date")) out[k] = toExcelDate(v);
      else out[k] = typeof v === "number" ? v : toStringValue(v);
    });
    return out;
  });
  const wb = XLSX.utils.book_new();
  const ws: XLSX.WorkSheet = XLSX.utils.json_to_sheet(mapped);
  XLSX.utils.book_append_sheet(wb, ws, "Report");
  XLSX.writeFile(wb, filename);
}

export type EmployeeExportRow = {
  employeeNo: string | null;
  name: string;
  email: string;
  contactNumber: string;
  designation: string | null;
  divisionCode: string;
  subDivisionCode?: string | null;
  type: string;
  employmentType?: string | null;
  employmentStatus: string;
  status: string;
  commencementDate: string | null;
  lastWorkingDate: string | null;
};

export function exportHrbpEmployeesExcel(rows: EmployeeExportRow[], filename = "hrbp_employees.xlsx") {
  const mapped = rows.map((r, i) => ({
    "No": i + 1,
    "EMP No": toStringValue(r.employeeNo),
    "Full Name": r.name,
    "Email": r.email,
    "Contact Number": r.contactNumber || "N/A",
    "Designation": toStringValue(r.designation),
    "Division": r.divisionCode,
    "SubDivision": toStringValue(r.subDivisionCode),
    "Type": r.type,
    "Employment Status": r.employmentStatus,
    "Status": r.status,
    "Start Date": toExcelDate(r.commencementDate),
    "Last Working Day": r.lastWorkingDate ? toExcelDate(r.lastWorkingDate) : "—",
  }));

  const wb = XLSX.utils.book_new();
  const ws: XLSX.WorkSheet = XLSX.utils.json_to_sheet(mapped);
  XLSX.utils.book_append_sheet(wb, ws, "Employees");
  XLSX.writeFile(wb, filename);
}

export function exportHrbpHeadEmployeesExcel(rows: EmployeeExportRow[], filename = "hrbp_head_employees.xlsx") {
  const mapped = rows.map((r, i) => ({
    "No": i + 1,
    "EMP No": toStringValue(r.employeeNo),
    "Full Name": r.name,
    "Email": r.email,
    "Contact Number": r.contactNumber || "N/A",
    "Designation": toStringValue(r.designation),
    "Division": r.divisionCode,
    "SubDivision": toStringValue(r.subDivisionCode),
    "Type": r.type,
    "Employment Type": toStringValue(r.employmentType),
    "Employment Status": r.employmentStatus,
    "Status": r.status,
    "Start Date": toExcelDate(r.commencementDate),
    "Last Working Day": r.lastWorkingDate ? toExcelDate(r.lastWorkingDate) : "—",
  }));

  const wb = XLSX.utils.book_new();
  const ws: XLSX.WorkSheet = XLSX.utils.json_to_sheet(mapped);
  XLSX.utils.book_append_sheet(wb, ws, "Employees");
  XLSX.writeFile(wb, filename);
}

export function exportGenericPdf(
  rows: GenericReportRow[],
  title: string,
  filename: string,
) {
  const doc = makePdfDoc(title);
  const headers = rows.length ? Object.keys(rows[0]) : [];
  // For audit turnaround report: user requested removing the "workedBy" column from PDF.
  const filteredHeaders = headers.filter((h) => h.toLowerCase() !== "workedby");
  const head = [headers];
  const body = rows.map((r) =>
    filteredHeaders.map((h) => {
      const v = r[h];
      if (v instanceof Date) return toExcelDate(v.toISOString());
      if (typeof v === "string" && h.toLowerCase().includes("date"))
        return toExcelDate(v);
      return toStringValue(v);
    }),
  );

  // Use filtered headers in PDF table (Excel remains unchanged).
  autoTable(doc, {
    head: [filteredHeaders],
    body,
    startY: 60,
    styles: { fontSize: 8 },
    headStyles: { fillColor: [30, 58, 95] },
  });
  doc.save(filename);
}

