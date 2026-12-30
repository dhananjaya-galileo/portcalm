import { parseShiftTimeValue } from "@/utils/shift-time";
import { isAddressComplete } from "@/utils/address";

export type BulkFieldType = "string" | "date" | "enum" | "number" | "shiftTime" | "workLocation" | "phone" | "address";

export interface BulkFieldDefinition {
  key: string;
  label: string;
  required: boolean;
  type: BulkFieldType;
  enumValues?: string[];
  requiredWhen?: "local" | "expat";
  group: "personal" | "employment" | "compensation" | "expat";
}

export const BULK_FIELD_DEFINITIONS: BulkFieldDefinition[] = [
  { key: "employeeType", label: "Employee Type", required: true, type: "enum", enumValues: ["Local", "Expat"], group: "personal" },
  { key: "nicPassportSelection", label: "NIC/Passport Selection", required: true, type: "enum", enumValues: ["nic", "passport"], requiredWhen: "local", group: "personal" },
  { key: "fullName", label: "Full Name", required: true, type: "string", group: "personal" },
  { key: "nameWithInitials", label: "Name With Initials", required: true, type: "string", group: "personal" },
  { key: "calledName", label: "Called Name", required: true, type: "string", group: "personal" },
  { key: "email", label: "Email", required: true, type: "string", group: "personal" },
  { key: "contactNumber", label: "Contact Number", required: true, type: "phone", group: "personal" },
  { key: "nicOrPassport", label: "NIC Or Passport", required: true, type: "string", group: "personal" },
  { key: "dateOfBirth", label: "Date Of Birth", required: true, type: "date", group: "personal" },
  { key: "placeOfBirth", label: "Place Of Birth", required: true, type: "string", group: "personal" },
  { key: "gender", label: "Gender", required: true, type: "enum", enumValues: ["MALE", "FEMALE", "OTHER"], group: "personal" },
  { key: "maritalStatus", label: "Marital Status", required: true, type: "enum", enumValues: ["SINGLE", "MARRIED", "DIVORCED"], group: "personal" },
  { key: "religion", label: "Religion", required: true, type: "enum", enumValues: ["BUDDHISM", "HINDUISM", "ISLAM", "CHRISTIANITY"], group: "personal" },
  { key: "nationality", label: "Nationality", required: true, type: "string", group: "personal" },
  { key: "permanentAddress", label: "Permanent Address", required: true, type: "address", group: "personal" },
  { key: "residentialAddress", label: "Residential Address", required: true, type: "address", group: "personal" },
  { key: "countryOfResidence", label: "Country Of Residence", required: true, type: "string", group: "personal" },
  { key: "province", label: "Province", required: true, type: "string", requiredWhen: "local", group: "personal" },
  { key: "positionAppliedFor", label: "Position Applied For", required: true, type: "string", group: "employment" },
  { key: "departmentId", label: "Department", required: true, type: "string", group: "employment" },
  { key: "designationId", label: "Designation", required: true, type: "string", group: "employment" },
  { key: "grade", label: "Grade", required: true, type: "enum", enumValues: ["Associate", "Executive", "Officer", "Lead Administration", "Administrative Specialist"], group: "employment" },
  { key: "employmentType", label: "Employment Type", required: true, type: "enum", enumValues: ["CONTRACT"], group: "employment" },
  { key: "commencementDate", label: "Commencement Date", required: true, type: "date", group: "employment" },
  { key: "contractPeriod", label: "Contract Period", required: true, type: "enum", enumValues: ["6", "12", "24", "36"], group: "employment" },
  { key: "probationPeriod", label: "Probation Period", required: true, type: "enum", enumValues: ["90", "180", "270"], group: "employment" },
  { key: "shiftTime", label: "Shift Time", required: true, type: "shiftTime", group: "employment" },
  { key: "workLocation", label: "Work Location", required: true, type: "workLocation", group: "employment" },
  { key: "basicSalary", label: "Basic Salary", required: true, type: "string", group: "compensation" },
  { key: "physicalDisability", label: "Physical Disability", required: true, type: "enum", enumValues: ["Yes", "No", "N/A"], group: "personal" },
  { key: "majorIllnesses", label: "Major Illnesses", required: true, type: "enum", enumValues: ["Yes", "No", "N/A"], group: "personal" },
  { key: "entryType", label: "Entry Type", required: true, type: "enum", enumValues: ["LE", "ENTRY_VISA", "POEA"], requiredWhen: "expat", group: "expat" },
  { key: "passportNumber", label: "Passport Number", required: true, type: "string", requiredWhen: "expat", group: "expat" },
  { key: "passportPlaceIssued", label: "Passport Place Issued", required: true, type: "string", requiredWhen: "expat", group: "expat" },
  { key: "passportDateIssued", label: "Passport Date Issued", required: true, type: "date", requiredWhen: "expat", group: "expat" },
  { key: "passportDateExpiry", label: "Passport Date Expiry", required: true, type: "date", requiredWhen: "expat", group: "expat" },
  { key: "passportNationality", label: "Passport Nationality", required: true, type: "string", requiredWhen: "expat", group: "expat" },
  { key: "departureCountry", label: "Departure Country", required: true, type: "string", requiredWhen: "expat", group: "expat" },
  { key: "applicantHeight", label: "Applicant Height (cm)", required: true, type: "number", requiredWhen: "expat", group: "expat" },
];

export const BULK_FIELD_GROUPS = [
  { id: "personal" as const, label: "Personal Information" },
  { id: "employment" as const, label: "Employment" },
  { id: "compensation" as const, label: "Compensation & Bank" },
  { id: "expat" as const, label: "Expat / Visa" },
];

export function isFieldRequiredForType(
  field: BulkFieldDefinition,
  employeeType: string,
  values?: Record<string, string>,
): boolean {
  const t = employeeType.toLowerCase();
  if (field.requiredWhen === "local") return t === "local";
  if (field.requiredWhen === "expat") return t === "expat";
  return field.required;
}

export function getRequirementLabel(
  field: BulkFieldDefinition,
  employeeType: string,
  values?: Record<string, string>,
): "required" | "required-local" | "required-expat" | "conditional" | "optional" {
  const t = employeeType.toLowerCase();
  if (field.requiredWhen === "local" && t === "local") return "required-local";
  if (field.requiredWhen === "expat" && t === "expat") return "required-expat";
  if (field.required) return "required";
  return "optional";
}

export function getVisibleFieldsForType(employeeType: string) {
  const isExpat = employeeType.toLowerCase() === "expat";
  return BULK_FIELD_DEFINITIONS.filter(
    (f) => f.group !== "expat" || isExpat,
  );
}

export function getRequiredFieldsForType(
  employeeType: string,
  values?: Record<string, string>,
) {
  return getVisibleFieldsForType(employeeType).filter((f) =>
    isFieldRequiredForType(f, employeeType, values),
  );
}

export function getOptionalFieldsForType(
  employeeType: string,
  values?: Record<string, string>,
) {
  return getVisibleFieldsForType(employeeType).filter(
    (f) => !isFieldRequiredForType(f, employeeType, values),
  );
}

export function isFieldValueEmpty(
  field: BulkFieldDefinition,
  values: Record<string, string>,
): boolean {
  if (field.key === "shiftTime" || field.type === "shiftTime") {
    return parseShiftTimeValue(values.shiftTime).length === 0;
  }
  if (field.type === "address") {
    return !isAddressComplete(values[field.key]);
  }
  const val = values[field.key]?.trim() ?? "";
  return val === "";
}

export function getMissingRequiredFields(
  values: Record<string, string>,
  employeeType: string,
): BulkFieldDefinition[] {
  return getRequiredFieldsForType(employeeType, values).filter((f) =>
    isFieldValueEmpty(f, values),
  );
}
