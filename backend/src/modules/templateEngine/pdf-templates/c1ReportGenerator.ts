import ExcelJS from "exceljs";
import { format } from "date-fns";
import { formatAddress } from "../../../utils/address.util";

export interface C1ReportRow {
  no: number;
  requestLetterReference: string;
  name: string;
  passportNo: string;
  passportExpiryDate: string;
  nationality: string;
  domicileCountry: string;
  designation: string;
  residentVisaDurationRequest: string;
  securityClearanceSubmitted: string;
  leApprovedDate: string;
  arrivalDate: string;
  residentVisaNumber: string;
  visaType: string;
  residentVisaDuration: string;
  residentVisaStatus: string;
  residentialAddress: string;
  epfEtfRegistrationNo: string;
  departureDate: string;
  flightNumber: string;
  anyComments: string;
}

const BLUE_HEADER = "FF1F4E79";
const LIGHT_BLUE = "FFD6E4F0";
const WHITE = "FFFFFFFF";

function fmt(date: Date | string | null | undefined): string {
  if (!date) return "";
  try {
    return format(new Date(date), "dd/MM/yyyy");
  } catch {
    return "";
  }
}

export class C1ReportGenerator {
  async generateBuffer(rows: C1ReportRow[]): Promise<Buffer> {
    const wb = new ExcelJS.Workbook();
    const ws = wb.addWorksheet("Reporting Requirement-Visa Info");

    // Column widths matching the original format
    ws.columns = [
      { width: 5 },   // A - No
      { width: 22 },  // B - Request Letter Ref
      { width: 28 },  // C - Name
      { width: 16 },  // D - Passport No
      { width: 16 },  // E - Passport Expiry
      { width: 16 },  // F - Nationality
      { width: 18 },  // G - Domicile Country
      { width: 22 },  // H - Designation
      { width: 22 },  // I - RV Duration Request
      { width: 28 },  // J - Security Clearance
      { width: 18 },  // K - LE Approved Date
      { width: 16 },  // L - Arrival Date
      { width: 20 },  // M - RV Number
      { width: 16 },  // N - Visa Type
      { width: 20 },  // O - RV Duration
      { width: 18 },  // P - RV Status
      { width: 32 },  // Q - Residential Address
      { width: 20 },  // R - EPF/ETF No
      { width: 16 },  // S - Departure Date
      { width: 16 },  // T - Flight Number
      { width: 28 },  // U - Comments
    ];

    // ── Row 1: Group headers ──────────────────────────────────────────────────
    const row1 = ws.getRow(1);
    row1.height = 30;

    const setCell = (
      row: ExcelJS.Row,
      col: number,
      value: string,
      bgColor: string,
      fontColor = WHITE,
      bold = true,
    ) => {
      const cell = row.getCell(col);
      cell.value = value;
      cell.font = { bold, color: { argb: fontColor }, size: 10, name: "Calibri" };
      cell.fill = { type: "pattern", pattern: "solid", fgColor: { argb: bgColor } };
      cell.alignment = { horizontal: "center", vertical: "middle", wrapText: true };
      cell.border = {
        top: { style: "thin" },
        left: { style: "thin" },
        bottom: { style: "thin" },
        right: { style: "thin" },
      };
    };

    // "No" cell
    setCell(row1, 1, "No", BLUE_HEADER);

    // "Applicant Informations" spans A-J (cols 1-10)
    setCell(row1, 2, "Applicant Informations-Note: The format must not be altered.", BLUE_HEADER);
    ws.mergeCells(1, 2, 1, 10);

    // "Landing Endorsement" spans K-L (cols 11-12)
    setCell(row1, 11, "Landing Endorsement", "FF2E75B6");
    ws.mergeCells(1, 11, 1, 12);

    // "Resident Visa" spans M-R (cols 13-18)
    setCell(row1, 13, "Resident Visa", "FF548235");
    ws.mergeCells(1, 13, 1, 18);

    // "Resignation" spans S-U (cols 19-21)
    setCell(row1, 19, "Resignation", "FFC55A11");
    ws.mergeCells(1, 19, 1, 21);

    // ── Row 2: Column sub-headers ─────────────────────────────────────────────
    const row2 = ws.getRow(2);
    row2.height = 42;

    const headers = [
      "",
      "Request Letter Reference",
      "Name",
      "Passport No.",
      "Passport Expiry Date",
      "Nationality",
      "Domicile Country",
      "Designation",
      "Resident Visa Duration-Request",
      "Security Clearance submitted - at time of request",
      "LE Approved Date",
      "Arrival Date",
      "Resident Visa Number",
      "Visa Type",
      "Resident Visa Duration",
      "Resident Visa Status\n(Active/Cancelled)",
      "Employee's\nResidential\nAddress in Sri Lanka",
      "EPF/ETF\nRegistrations No.",
      "Departure\nDate",
      "Flight Number",
      "Any Comments",
    ];

    headers.forEach((h, i) => {
      setCell(row2, i + 1, h, LIGHT_BLUE, "FF1F4E79", true);
    });

    // ── Data rows ─────────────────────────────────────────────────────────────
    rows.forEach((r, idx) => {
      const dataRow = ws.getRow(idx + 3);
      dataRow.height = 20;

      const values = [
        r.no,
        r.requestLetterReference,
        r.name,
        r.passportNo,
        r.passportExpiryDate,
        r.nationality,
        r.domicileCountry,
        r.designation,
        r.residentVisaDurationRequest,
        r.securityClearanceSubmitted,
        r.leApprovedDate,
        r.arrivalDate,
        r.residentVisaNumber,
        r.visaType,
        r.residentVisaDuration,
        r.residentVisaStatus,
        r.residentialAddress,
        r.epfEtfRegistrationNo,
        r.departureDate,
        r.flightNumber,
        r.anyComments,
      ];

      values.forEach((v, i) => {
        const cell = dataRow.getCell(i + 1);
        cell.value = v ?? "";
        cell.font = { size: 10, name: "Calibri" };
        cell.alignment = { horizontal: "left", vertical: "middle", wrapText: false };
        cell.border = {
          top: { style: "thin", color: { argb: "FFD0D0D0" } },
          left: { style: "thin", color: { argb: "FFD0D0D0" } },
          bottom: { style: "thin", color: { argb: "FFD0D0D0" } },
          right: { style: "thin", color: { argb: "FFD0D0D0" } },
        };
        // Highlight status cell
        if (i === 15) {
          cell.font = {
            ...cell.font,
            bold: true,
            color: {
              argb: (v as string) === "Active" ? "FF375623" : "FF843C0C",
            },
          };
          cell.fill = {
            type: "pattern",
            pattern: "solid",
            fgColor: {
              argb: (v as string) === "Active" ? "FFE2EFDA" : "FFFCE4D6",
            },
          };
        }
      });
    });

    // Freeze top two header rows
    ws.views = [{ state: "frozen", xSplit: 0, ySplit: 2 }];

    const buffer = await wb.xlsx.writeBuffer();
    return Buffer.from(buffer);
  }

  /** Derive all C1 row values from a raw employee record */
  static buildRow(
    no: number,
    employee: {
      requestNumber?: string | null;
      policeClearanceCertificate?: boolean | null;
      residentialAddress?: string | null;
      employeeNo?: string | null;
      departureDateTime?: Date | null;
      flightNumber?: string | null;
      remark?: string | null;
      fullName?: string | null;
      nicOrPassport?: string | null;
      isPassport?: boolean | null;
      nationality?: string | null;
      countryOfResidence?: string | null;
      designation?: { title: string } | null;
      visaImmigration?: Array<{
        relationWithCandidate?: string | null;
        passportFullName?: string | null;
        passportNumber?: string | null;
        passportDateExpiry?: Date | null;
        passportNationality?: string | null;
        departureCountry?: string | null;
        residenceVisaValidityPeriod?: string | null;
        landingEndorsementIssuedDate?: Date | null;
        arrivalDateToSriLanka?: Date | null;
        residenceVisaNumber?: string | null;
        residenceVisaApplicationType?: string | null;
        residenceVisaExpiryDate?: Date | null;
      }>;
    },
  ): C1ReportRow {
    const self =
      employee.visaImmigration?.find(
        (v) => v.relationWithCandidate === "SELF",
      ) ??
      employee.visaImmigration?.find(
        (v) => v.relationWithCandidate === null || v.relationWithCandidate === undefined,
      ) ??
      employee.visaImmigration?.[0];

    // Resident visa status: compare expiry date with today
    let residentVisaStatus = "";
    if (self?.residenceVisaExpiryDate) {
      residentVisaStatus =
        new Date(self.residenceVisaExpiryDate) > new Date() ? "Active" : "Cancelled";
    }

    // Resident visa duration: format as "Till dd/MM/yyyy"
    let rvDurationRequest = "";
    if (self?.residenceVisaValidityPeriod) {
      rvDurationRequest = self.residenceVisaValidityPeriod.startsWith("Till")
        ? self.residenceVisaValidityPeriod
        : `Till ${self.residenceVisaValidityPeriod}`;
    }

    return {
      no,
      requestLetterReference: employee.requestNumber ?? "",
      name: self?.passportFullName ?? employee.fullName ?? "",
      passportNo:
        self?.passportNumber ??
        (employee.isPassport ? employee.nicOrPassport : null) ??
        "",
      passportExpiryDate: fmt(self?.passportDateExpiry),
      nationality: self?.passportNationality ?? employee.nationality ?? "",
      domicileCountry: self?.departureCountry ?? employee.countryOfResidence ?? "",
      designation: employee.designation?.title ?? "",
      residentVisaDurationRequest: rvDurationRequest,
      securityClearanceSubmitted: employee.policeClearanceCertificate
        ? "Security Clearance Submitted"
        : "No Adverse Records",
      leApprovedDate: fmt(self?.landingEndorsementIssuedDate),
      arrivalDate: fmt(self?.arrivalDateToSriLanka),
      residentVisaNumber: self?.residenceVisaNumber ?? "",
      visaType: self?.residenceVisaApplicationType ?? "",
      residentVisaDuration: rvDurationRequest,
      residentVisaStatus,
      residentialAddress: formatAddress(employee.residentialAddress),
      epfEtfRegistrationNo: employee.employeeNo ?? "",
      departureDate: fmt(employee.departureDateTime),
      flightNumber: employee.flightNumber ?? "",
      anyComments: employee.remark ?? "",
    };
  }
}
