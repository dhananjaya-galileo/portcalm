import ExcelJS from "exceljs";
import {
  HEALTH_CHECK_STAGE_LABELS,
  HEALTH_CHECK_STAGES,
  HEALTH_CHECK_TYPE_LABELS,
  HEALTH_CHECK_TYPES,
  HealthCheckStage,
  HealthCheckType,
} from "./healthCheckReport";

export interface HealthChecksSubDivisionRow {
  divisionName: string;
  subDivisionName: string;
  total: number;
  counts: Record<HealthCheckStage, number>;
  typeCounts: Record<HealthCheckType, number>;
}

export interface HealthChecksTimelineRow {
  period: string;
  toBeConducted: number;
  completed: number;
  failed: number;
}

export interface HealthChecksDetailRow {
  name: string;
  employeeNo: string | null;
  passportNumber: string | null;
  relation: string | null;
  nationality: string | null;
  divisionName: string;
  subDivisionName: string;
  type: HealthCheckType;
  stages: HealthCheckStage[];
  appointmentDate: string | null;
  appointmentTime: string | null;
  resultStatus: string | null;
  completedDate: string | null;
  overdueDays: number | null;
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
  row.height = 30;
}

export async function generateHealthChecksReportExcel(
  totals: Record<HealthCheckStage, number>,
  typeTotals: Record<HealthCheckType, number>,
  subDivisions: HealthChecksSubDivisionRow[],
  timeline: HealthChecksTimelineRow[],
  rows: HealthChecksDetailRow[],
): Promise<Buffer> {
  const workbook = new ExcelJS.Workbook();
  workbook.creator = "Sonar HR";
  workbook.created = new Date();

  const summary = workbook.addWorksheet("Summary");
  summary.columns = [
    { header: "Metric", key: "metric", width: 32 },
    { header: "Count", key: "count", width: 12 },
  ];
  styleHeader(summary.getRow(1));
  HEALTH_CHECK_STAGES.forEach((s) =>
    summary.addRow({ metric: HEALTH_CHECK_STAGE_LABELS[s], count: totals[s] }),
  );
  HEALTH_CHECK_TYPES.forEach((t) =>
    summary.addRow({ metric: `Type: ${HEALTH_CHECK_TYPE_LABELS[t]}`, count: typeTotals[t] }),
  );

  const subSheet = workbook.addWorksheet("By Sub-Division");
  subSheet.columns = [
    { header: "Division", key: "divisionName", width: 28 },
    { header: "Sub-Division", key: "subDivisionName", width: 28 },
    { header: "Total", key: "total", width: 10 },
    ...HEALTH_CHECK_STAGES.map((s) => ({
      header: HEALTH_CHECK_STAGE_LABELS[s],
      key: s,
      width: 16,
    })),
    ...HEALTH_CHECK_TYPES.map((t) => ({
      header: HEALTH_CHECK_TYPE_LABELS[t],
      key: `type_${t}`,
      width: 12,
    })),
  ];
  styleHeader(subSheet.getRow(1));
  subDivisions.forEach((s) =>
    subSheet.addRow({
      divisionName: s.divisionName,
      subDivisionName: s.subDivisionName,
      total: s.total,
      ...s.counts,
      ...Object.fromEntries(HEALTH_CHECK_TYPES.map((t) => [`type_${t}`, s.typeCounts[t]])),
    }),
  );

  const timelineSheet = workbook.addWorksheet("Timeline");
  timelineSheet.columns = [
    { header: "Period", key: "period", width: 14 },
    { header: "To Be Conducted", key: "toBeConducted", width: 16 },
    { header: "Completed", key: "completed", width: 12 },
    { header: "Failed", key: "failed", width: 10 },
  ];
  styleHeader(timelineSheet.getRow(1));
  timeline.forEach((t) => timelineSheet.addRow(t));

  const detail = workbook.addWorksheet("Health Checks");
  detail.columns = [
    { header: "Name", key: "name", width: 30 },
    { header: "Employee No", key: "employeeNo", width: 14 },
    { header: "Passport No", key: "passportNumber", width: 16 },
    { header: "Relation", key: "relation", width: 12 },
    { header: "Nationality", key: "nationality", width: 18 },
    { header: "Division", key: "divisionName", width: 24 },
    { header: "Sub-Division", key: "subDivisionName", width: 24 },
    { header: "Type", key: "type", width: 12 },
    { header: "Status", key: "stages", width: 40 },
    { header: "Appointment Date", key: "appointmentDate", width: 16 },
    { header: "Appointment Time", key: "appointmentTime", width: 16 },
    { header: "Result", key: "resultStatus", width: 12 },
    { header: "Completed Date", key: "completedDate", width: 16 },
    { header: "Days Since Appointment", key: "overdueDays", width: 14 },
  ];
  styleHeader(detail.getRow(1));
  rows.forEach((r) =>
    detail.addRow({
      ...r,
      employeeNo: r.employeeNo ?? "",
      passportNumber: r.passportNumber ?? "",
      relation: r.relation ?? "",
      nationality: r.nationality ?? "",
      type: HEALTH_CHECK_TYPE_LABELS[r.type],
      stages: r.stages.map((s) => HEALTH_CHECK_STAGE_LABELS[s]).join(", "),
      appointmentDate: r.appointmentDate ?? "",
      appointmentTime: r.appointmentTime ?? "",
      resultStatus: r.resultStatus ?? "",
      completedDate: r.completedDate ?? "",
      overdueDays: r.overdueDays ?? "",
    }),
  );

  return Buffer.from(await workbook.xlsx.writeBuffer());
}
