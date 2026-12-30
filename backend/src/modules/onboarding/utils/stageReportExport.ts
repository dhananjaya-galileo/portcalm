import { REPORT_TIMEZONE, toDayKey } from "./healthCheckReport";
import { generateReportTablesPdf, PdfTable } from "./reportTablePdf";
import { generateReportTablesExcel } from "./reportTableExcel";
import { StageReportRow } from "./stageReport";

export interface ExportableStageRow extends StageReportRow {
  type: string | null;
  date: string | null;
  details: string[];
  remark: string | null;
}

export interface ExportableStageReport {
  generatedAt: Date;
  title: string;
  dateLabel: string;
  totalItems: number;
  stageKeys: readonly string[];
  stageLabels: Record<string, string>;
  totals: Record<string, number>;
  subDivisions: {
    divisionName: string;
    subDivisionName: string;
    total: number;
    counts: Record<string, number>;
  }[];
  rows: ExportableStageRow[];
}

/** Summary + by-sub-division + list, as Excel or PDF, for any generic stage report. */
export function exportStageReport(report: ExportableStageReport, format: "xlsx" | "pdf") {
  const label = (s: string) => report.stageLabels[s] ?? s;
  // Person-based reports set nationality on every row; division-level ones never do.
  const withNationality = report.rows.some((r) => r.nationality !== undefined);

  const tables: PdfTable[] = [
    {
      title: "Summary",
      columns: [
        { header: "Metric", width: 3 },
        { header: "Count", width: 1 },
      ],
      rows: report.stageKeys.map((s) => [label(s), report.totals[s]]),
    },
    {
      title: "By Sub-Division",
      columns: [
        { header: "Division", width: 2.5 },
        { header: "Sub-Division", width: 2.5 },
        { header: "Total", width: 1 },
        ...report.stageKeys.map((s) => ({ header: label(s), width: 1.2 })),
      ],
      rows: report.subDivisions.map((s) => [
        s.divisionName,
        s.subDivisionName,
        s.total,
        ...report.stageKeys.map((st) => s.counts[st]),
      ]),
    },
    {
      title: report.title,
      columns: [
        { header: "Name", width: 2.4 },
        { header: "Emp No", width: 1.1 },
        { header: "Passport", width: 1.4 },
        ...(withNationality ? [{ header: "Nationality", width: 1.3 }] : []),
        { header: "Sub-Division", width: 2 },
        { header: "Type", width: 1.4 },
        { header: "Status", width: 2.6 },
        { header: report.dateLabel, width: 1.3 },
        { header: "Details", width: 3.2 },
        { header: "Waiting (days)", width: 1 },
      ],
      rows: report.rows.map((r) => [
        r.name,
        r.employeeNo ?? "",
        r.passportNumber ?? "",
        ...(withNationality ? [r.nationality ?? ""] : []),
        r.subDivisionName,
        r.type ?? "",
        r.stages.map(label).join(", "),
        r.date ?? "",
        [...r.details, r.remark].filter(Boolean).join(" · "),
        r.agingDays ?? "",
      ]),
    },
  ];

  if (format === "xlsx") return generateReportTablesExcel(tables);
  return generateReportTablesPdf(
    report.title,
    `${report.totalItems} items · generated ${toDayKey(report.generatedAt)} (${REPORT_TIMEZONE})`,
    tables,
  );
}
