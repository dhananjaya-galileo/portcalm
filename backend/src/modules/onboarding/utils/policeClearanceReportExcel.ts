import ExcelJS from "exceljs";

export interface PoliceClearanceSubDivisionRow {
  divisionName: string;
  divisionCode: string;
  subDivisionName: string;
  subDivisionCode: string;
  missingCount: number;
}

export interface PoliceClearanceDetailRow {
  candidateName: string;
  candidateType: string;
  nationality: string | null;
  positionAppliedFor: string;
  email: string | null;
  contactNumber: string | null;
  divisionName: string;
  subDivisionName: string;
  selfMissing: boolean;
  missingDependents: { name: string; relation: string | null }[];
}

const HEADER_FILL = "FFDDEBF7";

function styleHeader(row: ExcelJS.Row) {
  row.font = { bold: true, size: 10 };
  row.alignment = { vertical: "middle", wrapText: true };
  row.eachCell((cell) => {
    cell.fill = { type: "pattern", pattern: "solid", fgColor: { argb: HEADER_FILL } };
    cell.border = {
      top: { style: "thin" },
      left: { style: "thin" },
      bottom: { style: "thin" },
      right: { style: "thin" },
    };
  });
  row.height = 28;
}

export async function generatePoliceClearanceReportExcel(
  summary: PoliceClearanceSubDivisionRow[],
  rows: PoliceClearanceDetailRow[],
): Promise<Buffer> {
  const workbook = new ExcelJS.Workbook();
  workbook.creator = "Sonar HR";
  workbook.created = new Date();

  const summarySheet = workbook.addWorksheet("By Sub-Division");
  summarySheet.columns = [
    { header: "Division", key: "divisionName", width: 30 },
    { header: "Sub-Division", key: "subDivisionName", width: 30 },
    { header: "Sub-Division Code", key: "subDivisionCode", width: 20 },
    { header: "Missing Police Clearance", key: "missingCount", width: 24 },
  ];
  styleHeader(summarySheet.getRow(1));
  summary.forEach((s) => summarySheet.addRow(s));

  const detailSheet = workbook.addWorksheet("Missing Police Clearance");
  detailSheet.columns = [
    { header: "Candidate", key: "candidateName", width: 30 },
    { header: "Type", key: "candidateType", width: 10 },
    { header: "Nationality", key: "nationality", width: 18 },
    { header: "Position", key: "positionAppliedFor", width: 28 },
    { header: "Division", key: "divisionName", width: 28 },
    { header: "Sub-Division", key: "subDivisionName", width: 28 },
    { header: "Email", key: "email", width: 32 },
    { header: "Phone", key: "contactNumber", width: 16 },
    { header: "Self Clearance Missing", key: "selfMissingLabel", width: 20 },
    { header: "Dependents Missing Clearance", key: "dependentsMissing", width: 40 },
  ];
  styleHeader(detailSheet.getRow(1));

  rows.forEach((r) => {
    detailSheet.addRow({
      ...r,
      nationality: r.nationality ?? "",
      email: r.email ?? "",
      contactNumber: r.contactNumber ?? "",
      selfMissingLabel: r.selfMissing ? "Yes" : "No",
      dependentsMissing: r.missingDependents
        .map((d) => `${d.relation ?? "Dependent"}: ${d.name}`)
        .join("; "),
    });
  });

  detailSheet.views = [{ state: "frozen", ySplit: 1 }];

  return Buffer.from(await workbook.xlsx.writeBuffer());
}
