import ExcelJS from "exceljs";
import {
  BATCH_TYPE_LABELS,
  BatchKind,
  VISA_APPLICATION_STAGE_LABELS,
  VISA_APPLICATION_STAGES,
  VisaApplicationStage,
} from "./visaApplicationPipeline";

export interface VisaApplicationsSubDivisionRow {
  divisionName: string;
  subDivisionName: string;
  subDivisionCode: string;
  total: number;
  dependantTotal: number;
  counts: Record<VisaApplicationStage, number>;
}

export interface VisaApplicationsDetailRow {
  applicantType: "MAIN_APPLICANT" | "DEPENDANT";
  candidateName: string;
  dependants: string[];
  /** Set on LE / EV issuance rows (one per visa holder). */
  holder: { name: string; relation: string | null; addedLater: boolean } | null;
  pcecBatchType: BatchKind | null;
  pcecRequestNo: string | null;
  dieBatchType: BatchKind | null;
  diePcecRefNo: string | null;
  employeeNo: string | null;
  passportNumber: string | null;
  nationality: string | null;
  divisionName: string;
  subDivisionName: string;
  currentRole: string | null;
  stages: VisaApplicationStage[];
  correction: { reason: string | null; returnedByRole: string } | null;
  woCancelReason: string | null;
  leExpiryDate: Date | null;
  evExpiryDate: Date | null;
  agingDays: number;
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
  row.height = 32;
}

const fmtDate = (d: Date | null) => (d ? d.toISOString().slice(0, 10) : "");

export async function generateVisaApplicationsReportExcel(
  totals: Record<VisaApplicationStage, number>,
  subDivisions: VisaApplicationsSubDivisionRow[],
  rows: VisaApplicationsDetailRow[],
): Promise<Buffer> {
  const workbook = new ExcelJS.Workbook();
  workbook.creator = "Sonar HR";
  workbook.created = new Date();

  const summarySheet = workbook.addWorksheet("Summary");
  summarySheet.columns = [
    { header: "Stage", key: "stage", width: 40 },
    { header: "Count", key: "count", width: 12 },
  ];
  styleHeader(summarySheet.getRow(1));
  VISA_APPLICATION_STAGES.forEach((s) =>
    summarySheet.addRow({ stage: VISA_APPLICATION_STAGE_LABELS[s], count: totals[s] }),
  );

  const subSheet = workbook.addWorksheet("By Sub-Division");
  subSheet.columns = [
    { header: "Division", key: "divisionName", width: 28 },
    { header: "Sub-Division", key: "subDivisionName", width: 28 },
    { header: "Applications", key: "total", width: 14 },
    { header: "Dependant Applications", key: "dependantTotal", width: 16 },
    ...VISA_APPLICATION_STAGES.map((s) => ({
      header: VISA_APPLICATION_STAGE_LABELS[s],
      key: s,
      width: 16,
    })),
  ];
  styleHeader(subSheet.getRow(1));
  subDivisions.forEach((s) =>
    subSheet.addRow({
      divisionName: s.divisionName,
      subDivisionName: s.subDivisionName,
      total: s.total,
      dependantTotal: s.dependantTotal,
      ...s.counts,
    }),
  );

  const detailSheet = workbook.addWorksheet("Applications");
  detailSheet.columns = [
    { header: "Candidate / Employee", key: "candidateName", width: 30 },
    { header: "Type", key: "applicantType", width: 14 },
    { header: "Dependants", key: "dependants", width: 30 },
    { header: "Visa Holder", key: "holderName", width: 30 },
    { header: "Relation", key: "holderRelation", width: 14 },
    { header: "Dependant Source", key: "holderSource", width: 20 },
    { header: "Employee No", key: "employeeNo", width: 16 },
    { header: "Passport No", key: "passportNumber", width: 18 },
    { header: "Nationality", key: "nationality", width: 18 },
    { header: "Division", key: "divisionName", width: 26 },
    { header: "Sub-Division", key: "subDivisionName", width: 26 },
    { header: "Currently With", key: "currentRole", width: 22 },
    { header: "Stages", key: "stages", width: 50 },
    { header: "PCEC Batch", key: "pcecBatchType", width: 14 },
    { header: "PCEC Request No", key: "pcecRequestNo", width: 22 },
    { header: "DIE Batch", key: "dieBatchType", width: 14 },
    { header: "DIE PCEC Ref No", key: "diePcecRefNo", width: 22 },
    { header: "Correction Reason", key: "correctionReason", width: 40 },
    { header: "Correction Requested By", key: "returnedByRole", width: 22 },
    { header: "WO Cancel Reason", key: "woCancelReason", width: 30 },
    { header: "LE Expiry", key: "leExpiryDate", width: 14 },
    { header: "EV Expiry", key: "evExpiryDate", width: 14 },
    { header: "Aging (days)", key: "agingDays", width: 12 },
  ];
  styleHeader(detailSheet.getRow(1));
  rows.forEach((r) =>
    detailSheet.addRow({
      candidateName: r.candidateName,
      applicantType:
        r.applicantType === "DEPENDANT"
          ? "Dependant"
          : r.pcecBatchType === "EMPLOYEE" || r.dieBatchType === "EMPLOYEE"
            ? "Employee"
            : "Candidate",
      dependants: r.dependants.join(", "),
      holderName: r.holder?.name ?? "",
      holderRelation: r.holder?.relation ?? "",
      holderSource:
        r.holder && r.applicantType === "DEPENDANT"
          ? r.holder.addedLater
            ? "Added later"
            : "Onboarded with candidate"
          : "",
      employeeNo: r.employeeNo ?? "",
      passportNumber: r.passportNumber ?? "",
      nationality: r.nationality ?? "",
      divisionName: r.divisionName,
      subDivisionName: r.subDivisionName,
      currentRole: r.currentRole ?? "",
      stages: r.stages.map((s) => VISA_APPLICATION_STAGE_LABELS[s]).join(", "),
      pcecBatchType: r.pcecBatchType ? BATCH_TYPE_LABELS[r.pcecBatchType] : "",
      pcecRequestNo: r.pcecRequestNo ?? "",
      dieBatchType: r.dieBatchType ? BATCH_TYPE_LABELS[r.dieBatchType] : "",
      diePcecRefNo: r.diePcecRefNo ?? "",
      correctionReason: r.correction?.reason ?? "",
      returnedByRole: r.correction?.returnedByRole ?? "",
      woCancelReason: r.woCancelReason ?? "",
      leExpiryDate: fmtDate(r.leExpiryDate),
      evExpiryDate: fmtDate(r.evExpiryDate),
      agingDays: r.agingDays,
    }),
  );

  return Buffer.from(await workbook.xlsx.writeBuffer());
}
