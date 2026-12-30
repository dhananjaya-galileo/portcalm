import type { BulkCandidateFieldMeta, BulkCandidateParsedRow } from "@/api/onboarding-division/bulkCandidates";
import {
  BULK_FIELD_DEFINITIONS,
  BulkFieldDefinition,
  isFieldRequiredForType,
} from "./fieldConfig";
import { joinShiftTimes, parseShiftTimeValue } from "@/utils/shift-time";
import {
  calculateContractEndDate,
  getContractPeriodOptions,
  normalizeProbationPeriod,
  PROBATION_PERIOD_OPTIONS,
} from "./employmentUtils";
import {
  applyCrossFieldErrorsToFields,
  collectBulkCrossFieldErrors,
  type BulkCrossFieldContext,
} from "./crossFieldValidation";
import {
  GRADE_OPTIONS,
  matchEmploymentType,
  matchGrade,
  matchWorkLocation,
  normalizeLookupText,
} from "./employmentFieldOptions";
import {
  validateContactNumber,
} from "./phoneValidation";
import {
  ADDRESS_SUBFIELD_LABELS,
  getMissingAddressSubFields,
  normalizeAddressValue,
  serializeAddress,
} from "@/utils/address";

export interface DepartmentOption {
  id: string;
  name: string;
  designations?: Array<{ id: string; title: string }>;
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

function validateFieldValue(
  field: BulkFieldDefinition,
  rawVal: string,
  employeeType: string,
  values: Record<string, string>,
  subdivisionWorkLocations: string[] = [],
  agreementValidityPeriod?: string | null,
): { value: string | number | null; missing: boolean; error?: string } {
  const required = isFieldRequiredForType(field, employeeType, values);
  let missing = required && !rawVal.trim();
  let value: string | number | null = rawVal.trim() || null;
  let error: string | undefined;

  if (field.type === "date" && rawVal.trim()) {
    if (!/^\d{4}-\d{2}-\d{2}$/.test(rawVal.trim())) {
      error = `${field.label}: use YYYY-MM-DD format`;
      missing = true;
    }
  }

  if (field.type === "number" && rawVal.trim()) {
    const num = Number(rawVal);
    if (Number.isNaN(num)) {
      error = `${field.label}: must be a valid number`;
      missing = true;
    } else {
      value = num;
      if (required && field.key === "applicantHeight" && num <= 0) {
        error = `${field.label}: must be greater than 0`;
        missing = true;
      }
    }
  }

  if (field.type === "enum" && rawVal.trim()) {
    const normalized = rawVal.toUpperCase().replace(/\s+/g, "_");
    if (field.key === "employeeType") {
      value = rawVal.toLowerCase() === "expat" ? "Expat" : "Local";
    } else if (field.key === "nicPassportSelection") {
      value = rawVal.toLowerCase();
    } else if (field.key === "probationPeriod") {
      value = normalizeProbationPeriod(rawVal);
      if (!PROBATION_PERIOD_OPTIONS.some((o) => o.value === value)) {
        error = `${field.label}: select 90, 180, or 270 days`;
        missing = true;
      }
    } else if (field.key === "contractPeriod") {
      value = rawVal.trim();
      const allowed = getContractPeriodOptions(
        employeeType,
        agreementValidityPeriod,
      ).map((o) => o.value);
      if (!allowed.includes(value)) {
        error = `${field.label}: invalid contract period for ${employeeType}`;
        missing = true;
      }
    } else if (field.key === "grade") {
      const matched = matchGrade(rawVal);
      if (matched) {
        value = matched;
      } else {
        error = `${field.label}: must be one of ${GRADE_OPTIONS.join(", ")}`;
        missing = true;
      }
    } else if (field.key === "employmentType") {
      const matched = matchEmploymentType(rawVal);
      if (matched) {
        value = matched;
      } else {
        error = `${field.label}: must be CONTRACT`;
        missing = true;
      }
    } else if (
      field.key === "physicalDisability" ||
      field.key === "majorIllnesses"
    ) {
      const val = rawVal.trim();
      if (field.enumValues?.includes(val)) {
        value = val;
      } else {
        error = `${field.label}: must be Yes, No, or N/A`;
        missing = true;
      }
    } else if (field.enumValues?.includes(normalized)) {
      value = normalized;
    } else if (field.enumValues?.includes(rawVal)) {
      value = rawVal;
    } else {
      error = `${field.label}: must be one of ${field.enumValues?.join(", ")}`;
      missing = true;
    }
  }

  if (
    (field.type === "workLocation" || field.key === "workLocation") &&
    rawVal.trim()
  ) {
    const matched = matchWorkLocation(rawVal, subdivisionWorkLocations);
    if (matched) {
      value = matched;
    } else if (subdivisionWorkLocations.length > 0) {
      error = `${field.label}: must be one of ${subdivisionWorkLocations.join(", ")}`;
      missing = true;
    } else {
      value = rawVal.trim();
    }
  }

  if (
    field.key === "contactNumber" &&
    rawVal.trim()
  ) {
    const result = validateContactNumber(rawVal);
    if (result.isValid && result.normalized) {
      value = result.normalized;
    } else {
      error = result.error ?? "Invalid contact number";
      missing = true;
    }
  }

  if (
    field.key === "email" &&
    rawVal.trim() &&
    !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(rawVal.trim())
  ) {
    error = "Invalid email address";
    missing = true;
  }

  if (field.type === "address") {
    const missingSub = getMissingAddressSubFields(rawVal);
    if (missingSub.length > 0) {
      missing = required;
      if (rawVal.trim()) {
        const subLabels = missingSub
          .map((sub) => ADDRESS_SUBFIELD_LABELS[sub])
          .join(", ");
        error = `${field.label}: missing ${subLabels}`;
      }
    } else {
      value = normalizeAddressValue(rawVal);
    }
  }

  return { value, missing, error };
}

export function rowToEditValues(
  row: BulkCandidateParsedRow,
  departments: DepartmentOption[],
): Record<string, string> {
  const values: Record<string, string> = {};
  for (const f of row.fields) {
    if (f.value !== null && f.value !== undefined) {
      values[f.key] = String(f.value);
    }
  }

  const deptId = row.payload.departmentId as string | undefined;
  const desigId = row.payload.designationId as string | undefined;
  if (deptId) values.departmentId = deptId;
  if (desigId) values.designationId = desigId;

  if (!values.departmentId) {
    const deptName = row.fields.find((f) => f.key === "departmentName")?.value;
    if (deptName) {
      const normalizedName = normalizeLookupText(String(deptName)).toLowerCase();
      const dept = departments.find(
        (d) => normalizeLookupText(d.name).toLowerCase() === normalizedName,
      );
      if (dept) values.departmentId = dept.id;
    }
  }

  if (!values.designationId && values.departmentId) {
    const desigTitle = row.fields.find((f) => f.key === "designationTitle")?.value;
    const dept = departments.find((d) => d.id === values.departmentId);
    if (desigTitle && dept?.designations) {
      const title = String(desigTitle).trim().toLowerCase();
      const desig = dept.designations.find(
        (d) => d.title.trim().toLowerCase() === title,
      );
      if (desig) values.designationId = desig.id;
    }
  }

  if (!values.grade) {
    const fromField = row.fields.find((f) => f.key === "grade")?.value;
    const fromPayload = row.payload.grade;
    const rawGrade = fromField ?? fromPayload;
    if (rawGrade != null) {
      const matched = matchGrade(String(rawGrade));
      if (matched) values.grade = matched;
    }
  }

  if (!values.workLocation) {
    const fromField = row.fields.find((f) => f.key === "workLocation")?.value;
    const fromPayload = row.payload.workLocation;
    const rawLocation = fromField ?? fromPayload;
    if (rawLocation != null) values.workLocation = String(rawLocation).trim();
  }

  if (!values.employmentType) {
    const fromPayload = row.payload.employmentType;
    if (fromPayload != null) {
      const matched = matchEmploymentType(String(fromPayload));
      if (matched) values.employmentType = matched;
    }
  }

  if (!values.contactNumber) {
    const fromField = row.fields.find((f) => f.key === "contactNumber")?.value;
    const fromPayload = row.payload.contactNumber;
    const rawPhone = fromField ?? fromPayload;
    if (rawPhone != null) {
      const result = validateContactNumber(String(rawPhone));
      values.contactNumber = result.isValid
        ? result.normalized!
        : String(rawPhone).trim();
    }
  }

  if (!values.employeeType) {
    values.employeeType = row.payload.isExpat ? "Expat" : "Local";
  }

  if (!values.probationPeriod) {
    const fromPayload = row.payload.probationPeriod;
    if (fromPayload != null) {
      values.probationPeriod = normalizeProbationPeriod(String(fromPayload));
    }
  }

  if (!values.contractPeriod && values.commencementDate) {
    const end = row.payload.contractEndDate as string | undefined;
    if (end) {
      const commencement = new Date(values.commencementDate);
      const endDate = new Date(end);
      if (!Number.isNaN(commencement.getTime()) && !Number.isNaN(endDate.getTime())) {
        const months =
          (endDate.getFullYear() - commencement.getFullYear()) * 12 +
          (endDate.getMonth() - commencement.getMonth());
        if (months <= 6) values.contractPeriod = "6";
        else if (months <= 12) values.contractPeriod = "12";
        else if (months <= 24) values.contractPeriod = "24";
        else if (months <= 36) values.contractPeriod = "36";
        else values.contractPeriod = "48";
      }
    }
  }

  if (!values.permanentAddress) {
    const fromPayload = row.payload.permanentAddress;
    if (typeof fromPayload === "string" && fromPayload.trim()) {
      values.permanentAddress = fromPayload;
    } else if (
      values.permanentHouseApartment ||
      values.permanentStreetCity ||
      values.permanentCountry
    ) {
      values.permanentAddress = serializeAddress({
        houseApartment: values.permanentHouseApartment ?? "",
        streetCity: values.permanentStreetCity ?? "",
        country: values.permanentCountry ?? "",
      });
    }
  }

  if (!values.residentialAddress) {
    const fromPayload = row.payload.residentialAddress;
    if (typeof fromPayload === "string" && fromPayload.trim()) {
      values.residentialAddress = fromPayload;
    } else if (
      values.residentialHouseApartment ||
      values.residentialStreetCity ||
      values.residentialCountry
    ) {
      values.residentialAddress = serializeAddress({
        houseApartment: values.residentialHouseApartment ?? "",
        streetCity: values.residentialStreetCity ?? "",
        country: values.residentialCountry ?? "",
      });
    }
  }

  return values;
}

export function revalidateCandidateRow(
  rowNumber: number,
  values: Record<string, string>,
  existingPayload: Record<string, unknown>,
  departments: DepartmentOption[],
  subdivisionShiftTimes: string[] = [],
  subdivisionWorkLocations: string[] = [],
  agreementValidityPeriod?: string | null,
): BulkCandidateParsedRow {
  const employeeType = values.employeeType?.trim().toLowerCase() || "local";
  const isExpat = employeeType === "expat";
  const errors: string[] = [];
  const fields: BulkCandidateFieldMeta[] = [];
  const raw: Record<string, string> = { ...values };

  // Expat candidates only have one identity document (the passport), so
  // keep the top-level "NIC Or Passport" field and the Visa/Immigration
  // "Passport Number" field in sync instead of requiring an exact manual
  // duplicate entry across both.
  if (isExpat) {
    const identityNumber =
      raw.passportNumber?.trim() || raw.nicOrPassport?.trim() || "";
    if (identityNumber) {
      raw.passportNumber = identityNumber;
      raw.nicOrPassport = identityNumber;
    }
  }

  for (const field of BULK_FIELD_DEFINITIONS) {
    if (field.group === "expat" && !isExpat) continue;

    const rawVal = raw[field.key] ?? "";
    const required = isFieldRequiredForType(field, employeeType, raw);
    const { value, missing, error } = validateFieldValue(
      field,
      rawVal,
      employeeType,
      raw,
      subdivisionWorkLocations,
      agreementValidityPeriod,
    );

    if (error) errors.push(error);

    fields.push({
      key: field.key,
      label: field.label,
      required,
      value,
      missing: missing || !!error,
    });
  }

  const dept = departments.find((d) => d.id === raw.departmentId);
  const designation = dept?.designations?.find((d) => d.id === raw.designationId);

  if (!raw.departmentId) {
    errors.push("Department is required");
  } else if (!dept) {
    errors.push("Invalid department selected");
  }
  if (raw.departmentId && !raw.designationId) {
    errors.push("Designation is required");
  } else   if (dept && raw.designationId && !designation) {
    errors.push("Invalid designation for selected department");
  }

  const selectedShifts = parseShiftTimeValue(raw.shiftTime);
  if (subdivisionShiftTimes.length > 0) {
    if (selectedShifts.length === 0) {
      errors.push("Select at least one shift time for your subdivision");
    } else {
      const invalid = selectedShifts.filter(
        (t) => !subdivisionShiftTimes.includes(t),
      );
      if (invalid.length > 0) {
        errors.push(
          `Shift time must be from your subdivision options: ${invalid.join(", ")}`,
        );
      }
      raw.shiftTime = joinShiftTimes(
        selectedShifts.filter((t) => subdivisionShiftTimes.includes(t)),
      );
    }
  } else if (selectedShifts.length === 0) {
    errors.push("Shift time is required");
  }

  const shiftField = fields.find((f) => f.key === "shiftTime");
  if (shiftField) {
    const shiftInvalid =
      selectedShifts.length === 0 ||
      (subdivisionShiftTimes.length > 0 &&
        selectedShifts.some((t) => !subdivisionShiftTimes.includes(t)));
    shiftField.missing = shiftInvalid;
    shiftField.value = raw.shiftTime || null;
  }

  const contractEndDate =
    calculateContractEndDate(raw.commencementDate ?? "", raw.contractPeriod ?? "") ??
    raw.contractEndDate?.trim() ??
    null;

  if (isFieldRequiredForType(
    { key: "contractPeriod", label: "Contract Period", required: true, type: "enum", group: "employment" },
    employeeType,
    raw,
  )) {
    if (!raw.contractPeriod?.trim()) {
      errors.push("Contract period is required");
      const cpField = fields.find((f) => f.key === "contractPeriod");
      if (cpField) cpField.missing = true;
    } else if (!contractEndDate) {
      errors.push("Contract end date could not be calculated — check commencement date and contract period");
      const cpField = fields.find((f) => f.key === "contractPeriod");
      if (cpField) cpField.missing = true;
    }
  }

  if (raw.probationPeriod?.trim()) {
    const normalizedProbation = normalizeProbationPeriod(raw.probationPeriod);
    if (!PROBATION_PERIOD_OPTIONS.some((o) => o.value === normalizedProbation)) {
      errors.push("Probation period must be 90, 180, or 270 days");
      const probField = fields.find((f) => f.key === "probationPeriod");
      if (probField) probField.missing = true;
    } else {
      raw.probationPeriod = normalizedProbation;
    }
  }

  const crossFieldContext: BulkCrossFieldContext = {
    workLocations: subdivisionWorkLocations,
    agreementValidityPeriod,
  };
  const crossFieldErrors = collectBulkCrossFieldErrors(
    raw,
    employeeType,
    crossFieldContext,
  );
  errors.push(...applyCrossFieldErrorsToFields(crossFieldErrors, fields));

  const payload: Record<string, unknown> = {
    ...existingPayload,
    fullName: raw.fullName?.trim(),
    nameWithInitials: raw.nameWithInitials?.trim(),
    calledName: raw.calledName?.trim(),
    email: raw.email?.trim(),
    contactNumber: (() => {
      const result = validateContactNumber(raw.contactNumber ?? "");
      return result.isValid ? result.normalized! : raw.contactNumber?.trim();
    })(),
    nicOrPassport: raw.nicOrPassport?.trim(),
    dateOfBirth: raw.dateOfBirth?.trim(),
    placeOfBirth: raw.placeOfBirth?.trim(),
    gender: raw.gender?.trim(),
    maritalStatus: raw.maritalStatus?.trim(),
    religion: raw.religion?.trim() || undefined,
    nationality: raw.nationality?.trim(),
    permanentAddress: normalizeAddressValue(raw.permanentAddress),
    residentialAddress: normalizeAddressValue(raw.residentialAddress),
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
    shiftTime: raw.shiftTime?.trim() || joinShiftTimes(selectedShifts),
    workLocation:
      matchWorkLocation(raw.workLocation ?? "", subdivisionWorkLocations) ??
      raw.workLocation?.trim(),
    basicSalary: raw.basicSalary?.trim(),
    physicalDisability: raw.physicalDisability?.trim() || "N/A",
    majorIllnesses: raw.majorIllnesses?.trim() || "N/A",
    currencyType: "USD",
    isExpat,
    isPassport: isExpat || raw.nicPassportSelection === "passport",
    nicPassportSelection: isExpat ? "passport" : raw.nicPassportSelection?.trim() || "nic",
  };

  if (isExpat) {
    payload.entryType = raw.entryType?.trim();
    const visa = buildVisaImmigrationSelf(raw, payload);
    if (visa) payload.visaImmigration = visa;
  } else {
    delete payload.entryType;
    delete payload.visaImmigration;
  }

  const isValid = errors.length === 0 && !fields.some((f) => f.missing);

  return {
    rowNumber,
    isValid,
    errors: [...new Set(errors)],
    fields,
    payload,
  };
}
