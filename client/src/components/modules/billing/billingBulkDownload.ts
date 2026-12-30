import JSZip from "jszip";
import { getBillingBulkDownloadReports, type BillingBulkDownloadReport } from "@/api/super-admin";
import {
  buildExportFile,
  downloadBlob,
  type ExportParams,
} from "@/app/(dashboard)/super-admin/billing-periods/billingExport";
import { buildApprovalSignatures } from "@/utils/billingApprover";
import { buildDependentRows, buildEmployeeRows, formatReportDate } from "@/utils/rvpExportRows";
import { versionExportRows } from "./useBillingReportVersion";

export type BulkDownloadFormat = "excel" | "pdf";

const REPORTS_PER_REQUEST = 20;

function folderName(code: string, name?: string | null): string {
  return [code, name]
    .filter(Boolean)
    .join(" - ")
    .replace(/[\\/:*?"<>|]/g, "-")
    .replace(/^[.\s]+|[.\s]+$/g, "");
}

function reportLabel(report: BillingBulkDownloadReport): string {
  return [report.divisionCode, report.subdivisionCode, report.billingCategory].filter(Boolean).join(" / ");
}

function toExportParams(report: BillingBulkDownloadReport): ExportParams {
  const { billingCategory: category, billingPeriod: period, divisionCode, subdivisionCode } = report;
  const saved = report.savedVersion ? versionExportRows(report.savedVersion) : null;
  return {
    category,
    billingMonth: period.billingMonth,
    endDate: period.endDate,
    clientName: report.companyName ?? divisionCode,
    clientCode: divisionCode,
    clientDivision: subdivisionCode || divisionCode,
    date: formatReportDate(category, period.endDate),
    rows: saved?.rows ?? buildEmployeeRows(report.transactions, period.startDate, period.endDate, category),
    dependentRows: saved?.dependentRows ?? buildDependentRows(report.dependentTransactions, period.startDate, period.endDate),
    approvalSignatures: buildApprovalSignatures(report.approvals),
    lobName: report.subdivisionName ?? undefined,
  };
}

/**
 * Downloads every report of the billing month as one ZIP:
 * Billing_Reports_<month>/<division>/<sub-division>/<report file>.
 * A report that can't be rendered is left out and named in `failed`, so the rest still download.
 */
export async function downloadBillingReportsZip(
  billingMonth: string,
  format: BulkDownloadFormat,
  onProgress: (done: number, total: number) => void,
): Promise<{ total: number; failed: string[] }> {
  const rootFolder = `Billing_Reports_${billingMonth}`;
  const zip = new JSZip();
  const failed: string[] = [];
  let done = 0;
  let total = 0;
  let totalPages = 1;

  for (let page = 1; page <= totalPages; page++) {
    const result = await getBillingBulkDownloadReports({ billingMonth, page, limit: REPORTS_PER_REQUEST });
    total = result.pagination.total;
    totalPages = result.pagination.totalPages;

    for (const report of result.data) {
      try {
        const { blob, fileName } = await buildExportFile(toExportParams(report), format);
        const folders = [rootFolder, folderName(report.divisionCode, report.companyName)];
        if (report.subdivisionCode) folders.push(folderName(report.subdivisionCode, report.subdivisionName));
        zip.file([...folders, fileName].join("/"), blob);
      } catch {
        failed.push(reportLabel(report));
      }
      onProgress(++done, total);
    }
  }

  if (total > failed.length) {
    downloadBlob(await zip.generateAsync({ type: "blob" }), `${rootFolder}.zip`);
  }
  return { total, failed };
}
