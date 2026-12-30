import ExcelJS from "exceljs";
import { downloadBlob } from "@/utils/downloadBlob";
import type { PettyCashRecord } from "@/api/petty-cash";

const ROLE_LABELS: Record<string, string> = {
  VISA_TEAM: "Visa Team",
  SENIOR_MANAGER_HR: "Senior Manager HR",
  FINANCE: "Finance",
};

function getPendingApprovalStage(
  approvals?: { level: number; role: string; status: string }[],
): string {
  if (!approvals?.length) return "—";
  const pending = approvals.find((a) => a.status === "PENDING");
  if (!pending) return "All approved";
  return ROLE_LABELS[pending.role] || pending.role.replace(/_/g, " ");
}

const EXPORT_COLUMNS = [
  { header: "#", key: "rowNum", width: 6, align: "center" as const },
  { header: "Ref No", key: "pettyCashRefNo", width: 18, align: "center" as const },
  { header: "Type", key: "workOrderType", width: 14, align: "center" as const },
  { header: "Batch No", key: "batchNo", width: 22, align: "center" as const },
  { header: "Date", key: "date", width: 14, align: "center" as const },
  { header: "Amount (USD)", key: "amountUsd", width: 16, align: "right" as const },
  { header: "Amount (LKR)", key: "amountLkr", width: 16, align: "right" as const },
  { header: "Status", key: "status", width: 14, align: "center" as const },
  { header: "Pending At", key: "pendingAt", width: 20, align: "center" as const },
  { header: "Issued By", key: "issuedBy", width: 18, align: "left" as const },
  { header: "Issued Date", key: "issuedAt", width: 14, align: "center" as const },
  { header: "Received By", key: "receivedBy", width: 18, align: "left" as const },
  { header: "Settled Date", key: "settledAt", width: 14, align: "center" as const },
  { header: "Variance Amount", key: "varianceAmount", width: 16, align: "right" as const },
];

const safeStr = (val: unknown): string => {
  if (val == null || val === "") return "—";
  return String(val);
};

const formatExportDate = (d: string | null | undefined): string => {
  if (!d) return "—";
  try {
    const parsed = new Date(d);
    if (Number.isNaN(parsed.getTime())) return String(d);
    return parsed.toISOString().split("T")[0];
  } catch {
    return String(d);
  }
};

const formatNumber = (val: unknown): string => {
  if (val == null || val === "" || Number.isNaN(Number(val))) return "0.00";
  return Number(val).toLocaleString("en-US", {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  });
};

export async function exportPettyCashToExcel(
  records: PettyCashRecord[],
  sheetTitle = "Petty Cash Management",
  filenamePrefix = "Petty_Cash_Management",
) {
  const wb = new ExcelJS.Workbook();
  wb.creator = "PortCalm";
  wb.created = new Date();

  const ws = wb.addWorksheet(sheetTitle.slice(0, 31), {
    views: [{ showGridLines: true }],
    properties: { tabColor: { argb: "FF2563EB" } },
  });

  ws.columns = EXPORT_COLUMNS.map((c) => ({
    header: c.header,
    key: c.key,
    width: c.width,
  }));

  // Style Header Row
  const headerRow = ws.getRow(1);
  headerRow.height = 30;
  headerRow.font = { name: "Calibri", size: 10, bold: true, color: { argb: "FFFFFFFF" } };
  headerRow.alignment = { vertical: "middle", horizontal: "center", wrapText: true };

  EXPORT_COLUMNS.forEach((col, idx) => {
    const cell = headerRow.getCell(idx + 1);
    cell.fill = {
      type: "pattern",
      pattern: "solid",
      fgColor: { argb: "FF1E3A5F" }, // Navy
    };
    cell.border = {
      top: { style: "thin", color: { argb: "FFCBD5E1" } },
      bottom: { style: "medium", color: { argb: "FF94A3B8" } },
      left: { style: "thin", color: { argb: "FFCBD5E1" } },
      right: { style: "thin", color: { argb: "FFCBD5E1" } },
    };
    if (col.align === "left") {
      cell.alignment = { vertical: "middle", horizontal: "left" };
    } else if (col.align === "right") {
      cell.alignment = { vertical: "middle", horizontal: "right" };
    }
  });

  if (records.length === 0) {
    ws.addRow({ rowNum: "—", pettyCashRefNo: "No records found" });
    ws.mergeCells(2, 1, 2, EXPORT_COLUMNS.length);
    const emptyCell = ws.getCell(2, 1);
    emptyCell.value = `No petty cash records found under "${sheetTitle}".`;
    emptyCell.alignment = { horizontal: "center", vertical: "middle" };
    emptyCell.font = { name: "Calibri", size: 10, italic: true, color: { argb: "FF64748B" } };
  } else {
    records.forEach((r, index) => {
      const rowNum = index + 1;
      const isEven = index % 2 === 0;
      const rowBg = isEven ? "FFFFFFFF" : "FFF8FAFC";

      const batchNo =
        r.rvBatch?.batchNo ??
        r.hcuBatch?.batchNo ??
        r.leBatch?.batchNo ??
        "—";

      ws.addRow({
        rowNum,
        pettyCashRefNo: safeStr(r.pettyCashRefNo),
        workOrderType: safeStr(r.workOrderType),
        batchNo: safeStr(batchNo),
        date: formatExportDate(r.createdAt),
        amountUsd: formatNumber(r.amountUsd),
        amountLkr: formatNumber(r.amountLkr),
        status: safeStr(r.status),
        pendingAt: getPendingApprovalStage(r.approvals),
        issuedBy: safeStr(r.issuedBy),
        issuedAt: formatExportDate(r.issuedAt),
        receivedBy: safeStr(r.receivedBy),
        settledAt: formatExportDate(r.settledAt),
        varianceAmount: r.varianceAmount != null ? formatNumber(r.varianceAmount) : "—",
      });

      const row = ws.getRow(index + 2);
      row.height = 22;
      row.font = { name: "Calibri", size: 9.5 };

      EXPORT_COLUMNS.forEach((col, colIdx) => {
        const cell = row.getCell(colIdx + 1);
        cell.fill = {
          type: "pattern",
          pattern: "solid",
          fgColor: { argb: rowBg },
        };
        cell.alignment = {
          vertical: "middle",
          horizontal: col.align,
        };
        cell.border = {
          top: { style: "thin", color: { argb: "FFE2E8F0" } },
          bottom: { style: "thin", color: { argb: "FFE2E8F0" } },
          left: { style: "thin", color: { argb: "FFE2E8F0" } },
          right: { style: "thin", color: { argb: "FFE2E8F0" } },
        };
      });
    });
  }

  const today = new Intl.DateTimeFormat("en-CA", {
    timeZone: "Asia/Colombo",
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
  }).format(new Date());

  const filename = `${filenamePrefix}_${today}.xlsx`;
  const buf = await wb.xlsx.writeBuffer();
  const blob = new Blob([buf], {
    type: "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
  });
  downloadBlob(blob, filename);
}

