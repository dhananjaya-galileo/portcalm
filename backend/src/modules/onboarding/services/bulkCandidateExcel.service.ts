import ExcelJS from "exceljs";
import { z } from "zod";
import {
  BULK_CANDIDATE_COLUMNS,
  BulkCandidateColumn,
  getBulkColumnHeader,
} from "../config/bulkCandidateTemplate.config";
import { DepartmentService } from "./department.service";
import type { DepartmentWithDesignations } from "../repositories/department.repository";
import { DivisionsRepository } from "../../user/repositories/divisions.repository";
import ErrorHandler from "../../../middlewares/errorHandler.middleware";
import { CreateCandidateSchema } from "../validators/candidate.schema";
import {
  applyCrossFieldErrorsToFields,
  collectBulkCrossFieldErrors,
} from "../config/bulkCandidateValidation";
import {
  getAllowedContractPeriodValues,
} from "../config/contractPeriod.config";
import {
  EMPLOYMENT_TYPE_OPTIONS,
  GRADE_OPTIONS,
  matchEmploymentType,
  matchGrade,
  matchWorkLocation,
  normalizeLookupText,
} from "../config/bulkEmploymentFieldOptions";
import { validateBulkContactNumber } from "../config/bulkPhoneValidation";
import {
  extractDialCode,
  getCountryCodeDropdownOptions,
  getCountryNames,
  matchCountryName,
} from "../config/countries.config";
import { serializeAddress } from "../../../utils/address.util";

const REQUIRED_HEADER_BG = "FFFFC7CE";
const OPTIONAL_HEADER_BG = "FFB4C6E7";
const INSTRUCTIONS_BG = "FFF2F2F2";

function calculateContractEndDate(
  commencementDate: string,
  contractPeriod: string,
): string | null {
  if (!commencementDate?.trim() || !contractPeriod?.trim()) return null;
  const commencement = new Date(commencementDate.trim());
  if (Number.isNaN(commencement.getTime())) return null;
  const endDate = new Date(commencement);
  switch (contractPeriod.trim()) {
    case "6":
      endDate.setMonth(endDate.getMonth() + 6);
      break;
    case "12":
      endDate.setFullYear(endDate.getFullYear() + 1);
      break;
    case "24":
      endDate.setFullYear(endDate.getFullYear() + 2);
      break;
    case "36":
      endDate.setFullYear(endDate.getFullYear() + 3);
      break;
    case "48":
      endDate.setFullYear(endDate.getFullYear() + 4);
      break;
    default:
      return null;
  }
  return endDate.toISOString().split("T")[0] ?? null;
}

function normalizeProbationPeriod(raw: string): string {
  const trimmed = normalizeLookupText(raw);
  if (!trimmed) return "";
  if (["90", "180", "270"].includes(trimmed)) return trimmed;
  const num = Number(trimmed.replace(/[^\d]/g, ""));
  if (num === 90 || num === 180 || num === 270) return String(num);
  const lower = trimmed.toLowerCase();
  if (lower.includes("90") || lower.includes("3 month")) return "90";
  if (lower.includes("180") || lower.includes("6 month")) return "180";
  if (lower.includes("270") || lower.includes("9 month")) return "270";
  return trimmed;
}

function normalizeCellText(value: ExcelJS.CellValue): string {
  return normalizeLookupText(cellToString(value));
}

function buildColumnMap(sheet: ExcelJS.Worksheet): Record<string, number> {
  const colMap: Record<string, number> = {};
  const headerRow = sheet.getRow(1);

  headerRow.eachCell((cell, colNumber) => {
    const key = headerToKey(normalizeCellText(cell.value));
    if (key) colMap[key] = colNumber;
  });

  BULK_CANDIDATE_COLUMNS.forEach((col, index) => {
    if (!colMap[col.key]) {
      colMap[col.key] = index + 1;
    }
  });

  return colMap;
}

function getColumnEnumValues(key: string): string[] {
  return BULK_CANDIDATE_COLUMNS.find((c) => c.key === key)?.enumValues ?? [];
}

function findDepartmentByName(
  departments: DepartmentWithDesignations[],
  rawName: string,
) {
  const name = normalizeLookupText(rawName).toLowerCase();
  if (!name) return undefined;
  return departments.find(
    (d) => normalizeLookupText(d.name).toLowerCase() === name,
  );
}

function findDesignationByTitle(
  dept: { designations: Array<{ id: string; title: string }> },
  rawTitle: string,
) {
  const title = normalizeLookupText(rawTitle).toLowerCase();
  if (!title) return undefined;
  return dept.designations.find(
    (d) => normalizeLookupText(d.title).toLowerCase() === title,
  );
}

export interface BulkCandidateFieldMeta {
  key: string;
  label: string;
  required: boolean;
  value: string | number | boolean | null;
  missing: boolean;
}

export interface BulkCandidateParsedRow {
  rowNumber: number;
  isValid: boolean;
  errors: string[];
  fields: BulkCandidateFieldMeta[];
  payload: Record<string, unknown>;
}

const normalizeHeader = (h: string) =>
  h
    .toLowerCase()
    .replace(
      /\(required\)|\(optional\)|\(required for local\)|\(required for expat\)/gi,
      "",
    )
    .replace(/[^a-z0-9]/g, "");

function headerToKey(header: string): string | undefined {
  const normalized = normalizeHeader(header);
  for (const col of BULK_CANDIDATE_COLUMNS) {
    if (normalizeHeader(col.header) === normalized) return col.key;
    if (normalizeHeader(getBulkColumnHeader(col)) === normalized) return col.key;
  }
  return undefined;
}

function cellToString(value: ExcelJS.CellValue): string {
  if (value === null || value === undefined) return "";
  if (typeof value === "number") {
    return Number.isInteger(value) ? String(value) : String(value);
  }
  if (value instanceof Date) {
    return value.toISOString().split("T")[0] ?? "";
  }
  if (typeof value === "object") {
    if ("text" in value) {
      return String((value as { text: string }).text ?? "").trim();
    }
    if ("richText" in value && Array.isArray((value as { richText: Array<{ text?: string }> }).richText)) {
      return (value as { richText: Array<{ text?: string }> }).richText
        .map((r) => r.text ?? "")
        .join("")
        .trim();
    }
    if ("result" in value) {
      return cellToString((value as { result: ExcelJS.CellValue }).result);
    }
  }
  return String(value).trim();
}

function parseDateValue(raw: string): string | null {
  const trimmed = raw?.trim();
  if (!trimmed) return null;
  if (/^\d{4}-\d{2}-\d{2}$/.test(trimmed)) return trimmed;

  // Excel/HR users commonly type day-first dates (DD/MM/YYYY, DD-MM-YYYY,
  // DD.MM.YYYY). JS Date parsing assumes MM/DD/YYYY (US) and either
  // misreads or outright rejects these (e.g. 25/12/2026), so handle
  // day-first formats explicitly before falling back to native parsing.
  const dmy = trimmed.match(/^(\d{1,2})[/\-.](\d{1,2})[/\-.](\d{4})$/);
  if (dmy) {
    const day = Number(dmy[1]);
    const month = Number(dmy[2]);
    const year = Number(dmy[3]);
    if (month >= 1 && month <= 12 && day >= 1 && day <= 31) {
      const candidate = new Date(Date.UTC(year, month - 1, day));
      if (
        candidate.getUTCFullYear() === year &&
        candidate.getUTCMonth() === month - 1 &&
        candidate.getUTCDate() === day
      ) {
        return candidate.toISOString().split("T")[0] ?? null;
      }
    }
  }

  const d = new Date(trimmed);
  // Native parsing yields local midnight here; read local parts so a non-UTC server doesn't shift the day back
  if (!isNaN(d.getTime())) {
    return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
  }
  return null;
}

function isColumnRequiredForRow(
  col: BulkCandidateColumn,
  employeeType: string,
): boolean {
  if (col.requiredWhen === "local") return employeeType === "local";
  if (col.requiredWhen === "expat") return employeeType === "expat";
  return col.required;
}

function buildVisaImmigrationSelf(
  raw: Record<string, string>,
  candidate: Record<string, unknown>,
) {
  if (candidate.isExpat !== true) return undefined;
  return [
    {
      relationWithCandidate: "SELF",
      gender: candidate.gender,
      dateOfBirth: candidate.dateOfBirth,
      departureCountry: raw.departureCountry?.trim(),
      passportNumber: raw.passportNumber?.trim() || raw.nicOrPassport?.trim(),
      passportPlaceIssued: raw.passportPlaceIssued?.trim(),
      passportDateIssued: raw.passportDateIssued?.trim(),
      passportDateExpiry: raw.passportDateExpiry?.trim(),
      passportNationality: raw.passportNationality?.trim(),
      passportFullName: raw.fullName?.trim(),
      passportComments: undefined,
      applicantHeight: Number(raw.applicantHeight) || 0,
      identificationMarks: "",
      landingEndorsementType: "FIRST_ISSUANCE",
      healthCheckResultStatus: "PENDING",
      residenceVisaApplicationType: "FIRST_ISSUANCE",
    },
  ];
}

export class BulkCandidateExcelService {
  private departmentService = new DepartmentService();
  private divisionsRepository = new DivisionsRepository();

  async generateTemplate(userId: string): Promise<Buffer> {
    const departments = await this.departmentService.getAllDepartments();
    const scope =
      await this.divisionsRepository.getDivisionAndSubDivisionCodesByUserId(
        userId,
      );
    const divisionCode = scope.productCodes[0] ?? "";
    const subdivisionCode = scope.lobCodes[0] ?? "";
    const division = divisionCode
      ? await this.divisionsRepository.getDivisionByCode(divisionCode)
      : null;
    const agreementValidityPeriod = division?.agreementValidityPeriod ?? null;
    const subdivision = subdivisionCode
      ? await this.divisionsRepository.getSubDivisionByLobCode(subdivisionCode)
      : null;
    const workLocations = (subdivision?.location ?? []).filter(Boolean);
    const shiftTimes = (subdivision?.shiftTime ?? []).filter(Boolean);
    const departmentNames = departments.map((d) => d.name).filter(Boolean);
    const designationTitles = [
      ...new Set(
        departments.flatMap((d) => d.designations.map((des) => des.title)),
      ),
    ].filter(Boolean);

    const workbook = new ExcelJS.Workbook();
    workbook.creator = "Sonar HR";
    workbook.created = new Date();

    const sheet = workbook.addWorksheet("Candidates");
    sheet.columns = BULK_CANDIDATE_COLUMNS.map((col) => ({
      header: getBulkColumnHeader(col),
      key: col.key,
      width: Math.min(Math.max(col.header.length + 14, 18), 42),
    }));

    const headerRow = sheet.getRow(1);
    headerRow.font = { bold: true, size: 10 };
    headerRow.alignment = { vertical: "middle", wrapText: true };

    BULK_CANDIDATE_COLUMNS.forEach((col, index) => {
      const cell = headerRow.getCell(index + 1);
      cell.fill = {
        type: "pattern",
        pattern: "solid",
        fgColor: {
          argb:
            col.required && !col.requiredWhen
              ? REQUIRED_HEADER_BG
              : OPTIONAL_HEADER_BG,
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

    const example: Record<string, string> = {
      employeeType: "Local",
      nicPassportSelection: "nic",
      fullName: "John Doe",
      nameWithInitials: "J. Doe",
      calledName: "John",
      email: "john.doe@example.com",
      countryCode: "Sri Lanka (+94)",
      phoneNumber: "771234567",
      nicOrPassport: "199012345678",
      dateOfBirth: "1990-01-15",
      placeOfBirth: "Colombo",
      gender: "MALE",
      maritalStatus: "SINGLE",
      religion: "BUDDHISM",
      nationality: "Sri Lanka",
      permanentHouseApartment: "No. 1",
      permanentStreetCity: "Vauxhall Street, Colombo 02",
      permanentCountry: "Sri Lanka",
      residentialHouseApartment: "No. 1",
      residentialStreetCity: "Vauxhall Street, Colombo 02",
      residentialCountry: "Sri Lanka",
      countryOfResidence: "Sri Lanka",
      province: "Western",
      positionAppliedFor: "Software Engineer",
      departmentName: departmentNames[0] ?? "IT",
      designationTitle: designationTitles[0] ?? "Engineer",
      grade: GRADE_OPTIONS[0],
      employmentType: EMPLOYMENT_TYPE_OPTIONS[0],
      commencementDate: "2026-07-01",
      contractPeriod: "12",
      probationPeriod: "180",
      shiftTime: shiftTimes[0] ?? "Day",
      workLocation: workLocations[0] ?? "Colombo",
      basicSalary: "1500",
      physicalDisability: "N/A",
      majorIllnesses: "N/A",
    };
    const exampleRow = sheet.addRow(
      BULK_CANDIDATE_COLUMNS.map((col) => example[col.key] ?? ""),
    );
    exampleRow.font = { size: 10, italic: true, color: { argb: "FF666666" } };

    sheet.views = [{ state: "frozen", ySplit: 1 }];

    const contractPeriodOptions = [
      ...new Set([
        ...getAllowedContractPeriodValues("local", agreementValidityPeriod),
        ...getAllowedContractPeriodValues("expat", agreementValidityPeriod),
      ]),
    ];

    this.applyTemplateDropdowns(sheet, {
      departmentNames,
      designationTitles,
      workLocations,
      shiftTimes,
      contractPeriodOptions,
      countryNames: getCountryNames(),
      countryCodeOptions: getCountryCodeDropdownOptions(),
    });

    const instructions = workbook.addWorksheet("Instructions");
    instructions.getColumn(1).width = 28;
    instructions.getColumn(2).width = 70;
    instructions.addRow(["Field", "Guidance"]).font = { bold: true };
    instructions.addRow([
      "General",
      "Delete the example row before uploading. One row = one candidate. Division/subdivision codes are filled automatically from your account.",
    ]);
    instructions.addRow(["Dates", "Use YYYY-MM-DD format (e.g. 2026-07-01)."]);
    instructions.addRow([
      "Country Code / Phone Number",
      "Pick the Country Code from the dropdown (e.g. Sri Lanka (+94)), then enter only the national digits in Phone Number (e.g. 771234567). The two are combined automatically.",
    ]);
    instructions.addRow([
      "Country fields",
      "Nationality, Permanent Country, Residential Country, Country Of Residence, Departure Country, and Passport Nationality must be selected from the dropdown list of countries.",
    ]);
    instructions.addRow([
      "Expat NIC/Passport",
      "Expat candidates always use Passport — NIC/Passport Selection does not apply to Expat rows.",
    ]);
    instructions.addRow([
      "Department / Designation",
      "Enter exact department name and designation title as shown in the onboarding form dropdowns.",
    ]);
    instructions.addRow([
      "Contract Period",
      agreementValidityPeriod
        ? `Allowed values for your division (up to ${agreementValidityPeriod} year${Number(agreementValidityPeriod) > 1 ? "s" : ""}): ${getAllowedContractPeriodValues("local", agreementValidityPeriod).join(", ")} months for Local; ${getAllowedContractPeriodValues("expat", agreementValidityPeriod).join(", ")} for Expat.`
        : "Use 6, 12, 24, 36 (months). Local may use 6; Expat may use 12, 24, or 36.",
    ]);
    instructions.addRow([
      "Documents",
      "Documents are NOT uploaded in Excel. After uploading this file, upload required documents per candidate in the next step.",
    ]);

    BULK_CANDIDATE_COLUMNS.forEach((col) => {
      const reqLabel = col.requiredWhen
        ? `Required for ${col.requiredWhen}`
        : col.required
          ? "Required"
          : "Optional";
      const enumHint = col.enumValues?.length
        ? ` Allowed: ${col.enumValues.join(", ")}.`
        : "";
      const desc = col.description ? ` ${col.description}.` : "";
      instructions.addRow([col.header, `${reqLabel}.${enumHint}${desc}`]);
    });

    instructions.eachRow((row, rowNumber) => {
      if (rowNumber === 1) return;
      row.getCell(1).fill = {
        type: "pattern",
        pattern: "solid",
        fgColor: { argb: INSTRUCTIONS_BG },
      };
    });

    return Buffer.from(await workbook.xlsx.writeBuffer());
  }

  private applyTemplateDropdowns(
    sheet: ExcelJS.Worksheet,
    options: {
      departmentNames: string[];
      designationTitles: string[];
      workLocations: string[];
      shiftTimes: string[];
      contractPeriodOptions: string[];
      countryNames: string[];
      countryCodeOptions: string[];
    },
  ) {
    const lists =
      sheet.workbook.getWorksheet("Lists") ??
      sheet.workbook.addWorksheet("Lists");
    lists.state = "veryHidden";

    const writeList = (colIndex: number, values: string[]): string | null => {
      const items = values.filter((v) => v.trim().length > 0);
      if (!items.length) return null;
      items.forEach((value, rowIndex) => {
        lists.getCell(rowIndex + 1, colIndex).value = value;
      });
      const letter = lists.getColumn(colIndex).letter;
      return `Lists!$${letter}$1:$${letter}$${items.length}`;
    };

    const countryNamesFormula = writeList(18, options.countryNames);

    const listByKey: Record<string, string | null> = {
      departmentName: writeList(1, options.departmentNames),
      designationTitle: writeList(2, options.designationTitles),
      grade: writeList(3, [...GRADE_OPTIONS]),
      employmentType: writeList(4, [...EMPLOYMENT_TYPE_OPTIONS]),
      probationPeriod: writeList(5, getColumnEnumValues("probationPeriod")),
      workLocation: writeList(6, options.workLocations),
      shiftTime: writeList(7, options.shiftTimes),
      employeeType: writeList(8, getColumnEnumValues("employeeType")),
      gender: writeList(9, getColumnEnumValues("gender")),
      maritalStatus: writeList(10, getColumnEnumValues("maritalStatus")),
      religion: writeList(11, getColumnEnumValues("religion")),
      contractPeriod: writeList(12, options.contractPeriodOptions),
      nicPassportSelection: writeList(13, getColumnEnumValues("nicPassportSelection")),
      physicalDisability: writeList(14, getColumnEnumValues("physicalDisability")),
      majorIllnesses: writeList(15, getColumnEnumValues("majorIllnesses")),
      entryType: writeList(16, getColumnEnumValues("entryType")),
      countryCode: writeList(17, options.countryCodeOptions),
      nationality: countryNamesFormula,
      permanentCountry: countryNamesFormula,
      residentialCountry: countryNamesFormula,
      countryOfResidence: countryNamesFormula,
      departureCountry: countryNamesFormula,
      passportNationality: countryNamesFormula,
    };

    const maxRow = 500;
    for (let rowNumber = 2; rowNumber <= maxRow; rowNumber++) {
      for (const [key, formula] of Object.entries(listByKey)) {
        if (!formula) continue;
        const colIndex = BULK_CANDIDATE_COLUMNS.findIndex((c) => c.key === key);
        if (colIndex < 0) continue;
        sheet.getCell(rowNumber, colIndex + 1).dataValidation = {
          type: "list",
          allowBlank: true,
          formulae: [formula],
          showErrorMessage: true,
          errorTitle: "Invalid value",
          error: "Choose a value from the dropdown list.",
        };
      }
    }
  }

  async parseUploadedFile(
    fileBuffer: Buffer,
    userId: string,
  ): Promise<{
    rows: BulkCandidateParsedRow[];
    columns: Array<{ key: string; label: string; required: boolean }>;
    summary: { total: number; valid: number; invalid: number };
  }> {
    const workbook = new ExcelJS.Workbook();
    await workbook.xlsx.load(fileBuffer as any);

    const sheet =
      workbook.getWorksheet("Candidates") ?? workbook.worksheets[0];
    if (!sheet) throw new ErrorHandler("Empty file — no worksheet found", 400);

    const colMap = buildColumnMap(sheet);

    const departments = await this.departmentService.getAllDepartments();

    const scope =
      await this.divisionsRepository.getDivisionAndSubDivisionCodesByUserId(
        userId,
      );
    const divisionCode = scope.productCodes[0] ?? "";
    const subdivisionCode = scope.lobCodes[0] ?? "";

    if (!divisionCode || !subdivisionCode) {
      throw new ErrorHandler(
        "You are not assigned to a division/subdivision",
        400,
      );
    }

    const subdivision = await this.divisionsRepository.getSubDivisionByLobCode(
      subdivisionCode,
    );
    const division = await this.divisionsRepository.getDivisionByCode(
      divisionCode,
    );
    const agreementValidityPeriod = division?.agreementValidityPeriod ?? null;
    const workLocations = (subdivision?.location ?? [])
      .map((loc) => normalizeLookupText(loc))
      .filter(Boolean);

    const rows: BulkCandidateParsedRow[] = [];

    sheet.eachRow((row, rowNumber) => {
      if (rowNumber === 1) return;

      const raw: Record<string, string> = {};
      let hasAnyValue = false;
      for (const col of BULK_CANDIDATE_COLUMNS) {
        const colIndex = colMap[col.key];
        if (!colIndex) {
          raw[col.key] = "";
          continue;
        }
        const val = normalizeCellText(row.getCell(colIndex).value);
        raw[col.key] = val;
        if (val) hasAnyValue = true;
      }
      if (!hasAnyValue) return;

      const dialCode = raw.countryCode ? extractDialCode(raw.countryCode) : null;
      const nationalDigits = (raw.phoneNumber ?? "").replace(/\D/g, "");
      raw.contactNumber =
        dialCode && nationalDigits ? `${dialCode}${nationalDigits}` : "";
      if (raw.contactNumber) {
        const phoneResult = validateBulkContactNumber(raw.contactNumber);
        if (phoneResult.valid && phoneResult.normalized) {
          raw.contactNumber = phoneResult.normalized;
        }
      }

      for (const countryKey of [
        "nationality",
        "permanentCountry",
        "residentialCountry",
        "countryOfResidence",
        "departureCountry",
        "passportNationality",
      ]) {
        const value = raw[countryKey];
        if (value) {
          raw[countryKey] = matchCountryName(value) ?? value;
        }
      }

      const employeeType = raw.employeeType?.trim().toLowerCase() || "local";
      const isExpat = employeeType === "expat";

      // Expat rows have both a top-level "NIC Or Passport" field and a
      // Visa/Immigration "Passport Number" field, but they represent the
      // same document. Sync them so entering it once (in either column)
      // is enough — otherwise a harmless formatting difference between the
      // two cells fails validation with "Passport number must match".
      if (isExpat) {
        const identityNumber =
          raw.passportNumber?.trim() || raw.nicOrPassport?.trim() || "";
        if (identityNumber) {
          raw.passportNumber = identityNumber;
          raw.nicOrPassport = identityNumber;
        }
      }

      const errors: string[] = [];
      const fields: BulkCandidateFieldMeta[] = [];

      for (const col of BULK_CANDIDATE_COLUMNS) {
        const required = isColumnRequiredForRow(col, employeeType);
        const rawVal = raw[col.key] ?? "";
        let value: string | number | boolean | null = rawVal || null;
        let missing = required && !rawVal;

        if (col.type === "number" && rawVal) {
          const num = Number(rawVal);
          if (Number.isNaN(num)) {
            errors.push(`${col.header}: must be a valid number`);
            missing = true;
          } else {
            value = num;
            if (required && col.key === "applicantHeight" && num <= 0) {
              errors.push(`${col.header}: must be greater than 0`);
              missing = true;
            }
          }
        }

        if (col.type === "date" && rawVal) {
          const parsed = parseDateValue(rawVal);
          if (!parsed) {
            errors.push(`${col.header}: invalid date format`);
            missing = true;
          } else {
            value = parsed;
            raw[col.key] = parsed;
          }
        }

        if (col.type === "enum" && rawVal) {
          const normalized = rawVal.toUpperCase().replace(/\s+/g, "_");
          if (col.key === "employeeType") {
            value = rawVal.toLowerCase() === "expat" ? "Expat" : "Local";
          } else if (col.key === "nicPassportSelection") {
            value = rawVal.toLowerCase();
          } else if (col.key === "probationPeriod") {
            value = normalizeProbationPeriod(rawVal);
            raw[col.key] = value as string;
            if (required && !["90", "180", "270"].includes(String(value))) {
              errors.push(`${col.header}: must be 90, 180, or 270 days`);
              missing = true;
            }
          } else if (col.key === "contractPeriod") {
            value = rawVal.trim();
            raw[col.key] = value;
            const allowed = getAllowedContractPeriodValues(
              employeeType,
              agreementValidityPeriod,
            );
            if (required && !allowed.includes(value)) {
              errors.push(
                `${col.header}: must be one of ${allowed.join(", ")} for ${employeeType}`,
              );
              missing = true;
            }
          } else if (col.key === "grade") {
            const matched = matchGrade(rawVal);
            if (matched) {
              value = matched;
              raw[col.key] = matched;
            } else {
              errors.push(
                `${col.header}: must be one of ${GRADE_OPTIONS.join(", ")}`,
              );
              missing = true;
            }
          } else if (col.key === "employmentType") {
            const matched = matchEmploymentType(rawVal);
            if (matched) {
              value = matched;
              raw[col.key] = matched;
            } else {
              errors.push(`${col.header}: must be CONTRACT`);
              missing = true;
            }
          } else if (
            col.key === "physicalDisability" ||
            col.key === "majorIllnesses"
          ) {
            const val = rawVal.trim();
            if (col.enumValues?.includes(val)) {
              value = val;
              raw[col.key] = val;
            } else {
              errors.push(`${col.header}: must be Yes, No, or N/A`);
              missing = true;
            }
          } else if (col.enumValues?.includes(normalized)) {
            value = normalized;
            raw[col.key] = normalized;
          } else if (col.enumValues?.includes(rawVal)) {
            value = rawVal;
          } else {
            errors.push(
              `${col.header}: must be one of ${col.enumValues?.join(", ")}`,
            );
            missing = true;
          }
        }

        fields.push({
          key: col.key,
          label: col.header,
          required,
          value,
          missing,
        });
      }

      const dept = findDepartmentByName(departments, raw.departmentName ?? "");
      const designation = dept
        ? findDesignationByTitle(dept, raw.designationTitle ?? "")
        : undefined;

      if (raw.departmentName?.trim() && !dept) {
        errors.push(`Department not found: ${raw.departmentName}`);
        const deptField = fields.find((f) => f.key === "departmentName");
        if (deptField) deptField.missing = true;
      }
      if (dept && raw.designationTitle?.trim() && !designation) {
        errors.push(
          `Designation not found in ${dept.name}: ${raw.designationTitle}`,
        );
        const desigField = fields.find((f) => f.key === "designationTitle");
        if (desigField) desigField.missing = true;
      }

      if (raw.workLocation?.trim() && workLocations.length > 0) {
        const matchedLocation = matchWorkLocation(
          raw.workLocation,
          workLocations,
        );
        if (matchedLocation) {
          raw.workLocation = matchedLocation;
        }
      }

      const contractEndDate = calculateContractEndDate(
        raw.commencementDate ?? "",
        raw.contractPeriod ?? "",
      );
      if (raw.commencementDate && raw.contractPeriod && !contractEndDate) {
        errors.push("Contract end date could not be calculated from commencement date and contract period");
      }

      const crossFieldErrors = collectBulkCrossFieldErrors(raw, employeeType, {
        workLocations,
        agreementValidityPeriod,
      });
      errors.push(...applyCrossFieldErrorsToFields(crossFieldErrors, fields));

      const payload: Record<string, unknown> = {
        fullName: raw.fullName?.trim(),
        nameWithInitials: raw.nameWithInitials?.trim(),
        calledName: raw.calledName?.trim(),
        email: raw.email?.trim(),
        contactNumber:
          validateBulkContactNumber(raw.contactNumber ?? "").normalized ??
          raw.contactNumber?.trim(),
        nicOrPassport: raw.nicOrPassport?.trim(),
        dateOfBirth: raw.dateOfBirth?.trim(),
        placeOfBirth: raw.placeOfBirth?.trim(),
        gender: raw.gender?.trim(),
        maritalStatus: raw.maritalStatus?.trim(),
        religion: raw.religion?.trim() || undefined,
        nationality: raw.nationality?.trim(),
        permanentAddress: serializeAddress({
          houseApartment: raw.permanentHouseApartment ?? "",
          streetCity: raw.permanentStreetCity ?? "",
          country: raw.permanentCountry ?? "",
        }),
        residentialAddress: serializeAddress({
          houseApartment: raw.residentialHouseApartment ?? "",
          streetCity: raw.residentialStreetCity ?? "",
          country: raw.residentialCountry ?? "",
        }),
        countryOfResidence: raw.countryOfResidence?.trim(),
        province: raw.province?.trim() || undefined,
        positionAppliedFor: raw.positionAppliedFor?.trim(),
        departmentId: dept?.id,
        designationId: designation?.id,
        grade: matchGrade(raw.grade ?? "") ?? raw.grade?.trim(),
        employmentType:
          matchEmploymentType(raw.employmentType ?? "") ??
          raw.employmentType?.trim(),
        commencementDate: raw.commencementDate?.trim(),
        contractEndDate: contractEndDate ?? undefined,
        probationPeriod: normalizeProbationPeriod(raw.probationPeriod ?? ""),
        shiftTime: raw.shiftTime?.trim(),
        workLocation:
          matchWorkLocation(raw.workLocation ?? "", workLocations) ??
          raw.workLocation?.trim(),
        basicSalary: raw.basicSalary?.trim(),
        physicalDisability: raw.physicalDisability?.trim() || "N/A",
        majorIllnesses: raw.majorIllnesses?.trim() || "N/A",
        currencyType: "USD",
        divisionCode,
        subdivisionCode,
        isExpat,
        isPassport: isExpat || raw.nicPassportSelection === "passport",
        nicPassportSelection: isExpat
          ? "passport"
          : raw.nicPassportSelection?.trim() || "nic",
      };

      if (isExpat) {
        payload.entryType = raw.entryType?.trim();
        const visa = buildVisaImmigrationSelf(raw, payload);
        if (visa) payload.visaImmigration = visa;
      }

      try {
        CreateCandidateSchema.parse(payload);
      } catch (err) {
        if (err instanceof z.ZodError) {
          for (const issue of err.issues) {
            errors.push(`${issue.path.join(".")}: ${issue.message}`);
          }
        }
      }

      const isValid = errors.length === 0 && !fields.some((f) => f.missing);

      rows.push({
        rowNumber,
        isValid,
        errors: [...new Set(errors)],
        fields,
        payload,
      });
    });

    if (!rows.length) {
      throw new ErrorHandler("No candidate rows found in the uploaded file", 400);
    }

    const columns = BULK_CANDIDATE_COLUMNS.map((col) => ({
      key: col.key,
      label: col.header,
      required: col.required && !col.requiredWhen,
    }));

    return {
      rows,
      columns,
      summary: {
        total: rows.length,
        valid: rows.filter((r) => r.isValid).length,
        invalid: rows.filter((r) => !r.isValid).length,
      },
    };
  }
}
