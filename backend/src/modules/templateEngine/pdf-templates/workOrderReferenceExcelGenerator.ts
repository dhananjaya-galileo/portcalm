import ExcelJS from "exceljs";
import fs from "fs";
import { WorkOrderReferenceExcelData } from "../dtos/work-order-reference.dto";

const ORANGE = "FFF4B084";
const GREY = "FFD9D9D9";

/** LE-only: VP Work Order Landing Endorsement (HCU uses separate HcuWorkOrderExcelGenerator) */
export class WorkOrderReferenceExcelGenerator {
  async generateExcelBuffer(
    data: WorkOrderReferenceExcelData,
    logoPath?: string,
  ): Promise<Buffer> {
    const workbook = new ExcelJS.Workbook();
    const ws = workbook.addWorksheet("Work Order Landing Endorsement", {
      pageSetup: {
        orientation: "portrait",
        paperSize: 9,
        margins: {
          left: 0.5,
          right: 0.5,
          top: 0.5,
          bottom: 0.5,
          header: 0,
          footer: 0,
        },
      },
    });

    /* =======================
       COLUMNS
    ======================= */
    ws.columns = [
      { width: 5 },
      { width: 22 },
      { width: 28 },
      { width: 22 },
      { width: 14 },
      { width: 24 },
    ];

    /* =======================
       ROW HEIGHTS FOR LOGO
    ======================= */
    [1, 2, 3, 4, 5].forEach((r) => (ws.getRow(r).height = 28));

    /* =======================
       LOGO (LEFT)
    ======================= */
    if (logoPath && fs.existsSync(logoPath)) {
      const imgId = workbook.addImage({
        buffer: fs.readFileSync(logoPath) as unknown as ExcelJS.Buffer,
        extension: "png",
      });

      ws.addImage(imgId, {
        tl: { col: 0, row: 0 },
        ext: { width: 110, height: 70 },
      });
    }

    /* =======================
       COMPANY DETAILS (RIGHT)
    ======================= */
    this.mergeRight(ws, "D1:F1", "Port City BPO (Pvt) Ltd.", true);
    this.mergeRight(ws, "D2:F2", "(Reg. No. PCC00289735)");
    this.mergeRight(ws, "D3:F3", "2nd Floor, Aitken Spence Tower 2");
    this.mergeRight(ws, "D4:F4", "315, Vauxhall Street, Colombo 02");
    this.mergeRight(ws, "D5:F5", "00200 Sri Lanka");

    /* =======================
       PRIORITY BOX
    ======================= */
    [
      ["CRITICAL", "2 WORKING DAYS"],
      ["PRIORITY", "7 WORKING DAYS"],
      ["NORMAL", "14 WORKING DAYS"],
    ].forEach((p, i) => {
      const r = ws.getRow(i + 1);
      r.getCell(2).value = p[0];
      r.getCell(3).value = p[1];
      r.getCell(2).font = {
        bold: true,
        color: p[0] === "CRITICAL" ? { argb: "FFFF0000" } : undefined,
      };
      r.getCell(3).font = r.getCell(2).font;
      r.getCell(2).alignment = r.getCell(3).alignment = {
        horizontal: "center",
      };
      r.getCell(2).border = r.getCell(3).border = this.border();
    });

    /* =======================
       TITLE
    ======================= */
    ws.mergeCells("A7:F7");
    ws.getCell("A7").value = "VP Work Order Landing Endorsement";
    ws.getCell("A7").font = { bold: true, size: 14 };
    ws.getCell("A7").alignment = { horizontal: "center" };
    ws.getCell("A7").border = this.border();

    /* =======================
       HEADER DETAILS
    ======================= */
    this.label(ws, "A9", "REF NO.", "B9", data.refNumber, ORANGE);
    this.label(
      ws,
      "D9",
      "DATE",
      "E9",
      new Date(data.date).toLocaleDateString(),
    );
    this.label(ws, "A10", "CONTACT PERSON", "B10", data.contactPerson);
    this.label(ws, "D10", "CLIENT CODE", "E10", data.clientCode);
    this.label(ws, "A11", "EMAIL", "B11", data.email);
    this.label(ws, "D11", "CLIENT DIVISION", "E11", data.clientDivision);
    this.label(ws, "A12", "PHONE NUMBER", "B12", data.phoneNumber ?? "");
    this.label(ws, "D12", "CURRENCY", "E12", data.currency, ORANGE);
    this.label(ws, "A13", "BANK", "B13", data.bank ?? "");
    this.label(ws, "D13", "DESCRIPTION", "E13", data.description, ORANGE);
    this.label(ws, "A14", "CUSTOMER NAME", "B14", data.customerName);
    this.label(ws, "A15", "CUSTOMER LOCATION", "B15", data.customerLocation);

    /* =======================
       TABLE HEADER
    ======================= */
    const tableHeaderRow = 17;
    ["S#", "Request Number", "Name", "PP Num", "Amount", "GL Code"].forEach(
      (h, i) => {
        const c = ws.getRow(tableHeaderRow).getCell(i + 1);
        c.value = h;
        c.font = { bold: true };
        c.alignment = { horizontal: "center" };
        c.fill = { type: "pattern", pattern: "solid", fgColor: { argb: GREY } };
        c.border = this.border();
      },
    );

    /* =======================
       TABLE ROWS (from data.items, up to 14 rows)
    ======================= */
    const startRow = tableHeaderRow + 1;
    const items = data.items ?? [];
    for (let i = 0; i < 14; i++) {
      const r = ws.getRow(startRow + i);
      const item = items[i];
      r.getCell(1).value = i + 1;
      r.getCell(2).value = item?.requestNumber ?? "";
      r.getCell(3).value = item?.name ?? "";
      r.getCell(4).value = item?.passportNumber ?? "";
      r.getCell(5).value = item?.amount != null ? `$${item.amount}` : "";
      r.getCell(6).value = item?.glCode ?? "";
      r.getCell(5).fill = r.getCell(6).fill = {
        type: "pattern",
        pattern: "solid",
        fgColor: { argb: ORANGE },
      };
      for (let c = 1; c <= 6; c++) r.getCell(c).border = this.border();
    }

    /* =======================
       APPROVAL SECTION (IMAGE MATCH)
    ======================= */
    this.addApprovalSection(ws, startRow + 14 + 1);

    return Buffer.from(await workbook.xlsx.writeBuffer());
  }

  /* =======================
     APPROVAL SECTION
  ======================= */
  private addApprovalSection(ws: ExcelJS.Worksheet, row: number) {
    // HEADERS
    ws.mergeCells(`A${row}:C${row}`);
    ws.mergeCells(`D${row}:F${row}`);
    ws.getCell(`A${row}`).value = "REQUESTED";
    ws.getCell(`D${row}`).value = "REVIEWED";
    ws.getCell(`A${row}`).font = ws.getCell(`D${row}`).font = { bold: true };
    ws.getCell(`A${row}`).alignment = ws.getCell(`D${row}`).alignment = {
      horizontal: "center",
    };

    this.approvalLine(
      ws,
      row + 1,
      "NAME",
      "[Person who generating request]",
      "REVIEWED BY",
      "GEHAN WIJESINGHE",
    );
    this.approvalLine(
      ws,
      row + 2,
      "DATE",
      "[Date or report generation]",
      "DATE",
      "Reviewed date of request",
    );
    this.approvalLine(
      ws,
      row + 3,
      "SIGNATURE",
      "Signature of the person who generate the request",
      "SIGNATURE",
      "Reviewed person signature",
    );

    const mid = row + 5;
    ws.mergeCells(`A${mid}:C${mid}`);
    ws.mergeCells(`D${mid}:F${mid}`);
    ws.getCell(`A${mid}`).value = "REVIEWED";
    ws.getCell(`D${mid}`).value = "APPROVED";
    ws.getCell(`A${mid}`).font = ws.getCell(`D${mid}`).font = { bold: true };
    ws.getCell(`A${mid}`).alignment = ws.getCell(`D${mid}`).alignment = {
      horizontal: "center",
    };

    this.approvalLine(
      ws,
      mid + 1,
      "Client NAME",
      "[Contact Person Name]",
      "REVIEWED BY",
      "YUDESH GUNARATNE",
    );
    this.approvalLine(
      ws,
      mid + 2,
      "DATE",
      "[Date or report generation]",
      "DATE",
      "[Date or report generation]",
    );
    this.approvalLine(
      ws,
      mid + 3,
      "SIGNATURE",
      "As per the Google form request.",
      "SIGNATURE",
      "Approved person signature",
    );

    const ceo = mid + 5;
    ws.mergeCells(`D${ceo}:F${ceo}`);
    ws.getCell(`D${ceo}`).value = "CEO APPROVAL";
    ws.getCell(`D${ceo}`).font = { bold: true };
    ws.getCell(`D${ceo}`).alignment = { horizontal: "center" };

    this.singleApproval(ws, ceo + 1, "NAME", "GARY LEE SEATON");
    this.singleApproval(ws, ceo + 2, "DATE", "[Date or report generation]");
    this.singleApproval(ws, ceo + 3, "SIGNATURE", "CEO Signature");
  }

  /* =======================
     HELPERS
  ======================= */
  private approvalLine(
    ws: ExcelJS.Worksheet,
    row: number,
    ll: string,
    lv: string,
    rl: string,
    rv: string,
  ) {
    ws.getCell(`A${row}`).value = ll;
    ws.getCell(`B${row}`).value = ":";
    ws.getCell(`C${row}`).value = lv;
    ws.getCell(`D${row}`).value = rl;
    ws.getCell(`E${row}`).value = ":";
    ws.getCell(`F${row}`).value = rv;
    ["A", "B", "C", "D", "E", "F"].forEach(
      (c) => (ws.getCell(`${c}${row}`).border = this.border()),
    );
  }

  private singleApproval(
    ws: ExcelJS.Worksheet,
    row: number,
    label: string,
    value: string,
  ) {
    ws.getCell(`D${row}`).value = label;
    ws.getCell(`E${row}`).value = ":";
    ws.getCell(`F${row}`).value = value;
    ["D", "E", "F"].forEach(
      (c) => (ws.getCell(`${c}${row}`).border = this.border()),
    );
  }

  private label(
    ws: ExcelJS.Worksheet,
    lCell: string,
    label: string,
    vCell: string,
    value: any,
    fill?: string,
  ) {
    ws.getCell(lCell).value = `${label} :`;
    ws.getCell(lCell).font = { bold: true };
    ws.getCell(vCell).value = value;
    ws.getCell(vCell).font = { bold: true };
    ws.getCell(lCell).border = ws.getCell(vCell).border = this.border();
    if (fill)
      ws.getCell(vCell).fill = {
        type: "pattern",
        pattern: "solid",
        fgColor: { argb: fill },
      };
  }

  private mergeRight(
    ws: ExcelJS.Worksheet,
    range: string,
    value: string,
    bold = false,
  ) {
    ws.mergeCells(range);
    const c = ws.getCell(range.split(":")[0]);
    c.value = value;
    c.font = { bold };
    c.alignment = { horizontal: "right" };
  }

  private border(): Partial<ExcelJS.Borders> {
    return {
      top: { style: "thin" },
      left: { style: "thin" },
      bottom: { style: "thin" },
      right: { style: "thin" },
    };
  }
}
