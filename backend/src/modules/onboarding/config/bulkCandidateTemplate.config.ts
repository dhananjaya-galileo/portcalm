export type BulkCandidateColumnType =
  | "string"
  | "date"
  | "enum"
  | "number"
  | "boolean";

export interface BulkCandidateColumn {
  key: string;
  header: string;
  required: boolean;
  type: BulkCandidateColumnType;
  enumValues?: string[];
  description?: string;
  /** Only required when employee type matches */
  requiredWhen?: "local" | "expat";
}

export const BULK_CANDIDATE_COLUMNS: BulkCandidateColumn[] = [
  {
    key: "employeeType",
    header: "Employee Type",
    required: true,
    type: "enum",
    enumValues: ["Local", "Expat"],
    description: "Local or Expat",
  },
  {
    key: "nicPassportSelection",
    header: "NIC/Passport Selection",
    required: true,
    type: "enum",
    enumValues: ["nic", "passport"],
    requiredWhen: "local",
    description: "For Local employees: nic or passport",
  },
  {
    key: "fullName",
    header: "Full Name",
    required: true,
    type: "string",
  },
  {
    key: "nameWithInitials",
    header: "Name With Initials",
    required: true,
    type: "string",
  },
  {
    key: "calledName",
    header: "Called Name",
    required: true,
    type: "string",
  },
  {
    key: "email",
    header: "Email",
    required: true,
    type: "string",
  },
  {
    key: "countryCode",
    header: "Country Code",
    required: true,
    type: "string",
    description: "Select from dropdown, e.g. Sri Lanka (+94)",
  },
  {
    key: "phoneNumber",
    header: "Phone Number",
    required: true,
    type: "string",
    description: "National number only, no leading 0 or country code, e.g. 771234567",
  },
  {
    key: "nicOrPassport",
    header: "NIC Or Passport",
    required: true,
    type: "string",
  },
  {
    key: "dateOfBirth",
    header: "Date Of Birth",
    required: true,
    type: "date",
    description: "YYYY-MM-DD",
  },
  {
    key: "placeOfBirth",
    header: "Place Of Birth",
    required: true,
    type: "string",
  },
  {
    key: "gender",
    header: "Gender",
    required: true,
    type: "enum",
    enumValues: ["MALE", "FEMALE", "OTHER"],
  },
  {
    key: "maritalStatus",
    header: "Marital Status",
    required: true,
    type: "enum",
    enumValues: ["SINGLE", "MARRIED", "DIVORCED"],
  },
  {
    key: "religion",
    header: "Religion",
    required: true,
    type: "enum",
    enumValues: ["BUDDHISM", "HINDUISM", "ISLAM", "CHRISTIANITY"],
  },
  {
    key: "nationality",
    header: "Nationality",
    required: true,
    type: "string",
    description: "Select from dropdown",
  },
  {
    key: "permanentHouseApartment",
    header: "Permanent House / Apartment",
    required: true,
    type: "string",
    description: "House / apartment number and details",
  },
  {
    key: "permanentStreetCity",
    header: "Permanent Street / City",
    required: true,
    type: "string",
    description: "Street and city for permanent address",
  },
  {
    key: "permanentCountry",
    header: "Permanent Country",
    required: true,
    type: "string",
    description: "Select from dropdown",
  },
  {
    key: "residentialHouseApartment",
    header: "Residential House / Apartment",
    required: true,
    type: "string",
    description: "House / apartment number and details",
  },
  {
    key: "residentialStreetCity",
    header: "Residential Street / City",
    required: true,
    type: "string",
    description: "Street and city for residential address",
  },
  {
    key: "residentialCountry",
    header: "Residential Country",
    required: true,
    type: "string",
    description: "Select from dropdown",
  },
  {
    key: "countryOfResidence",
    header: "Country Of Residence",
    required: true,
    type: "string",
    description: "Select from dropdown",
  },
  {
    key: "province",
    header: "Province",
    required: true,
    type: "string",
    requiredWhen: "local",
  },
  {
    key: "positionAppliedFor",
    header: "Position Applied For",
    required: true,
    type: "string",
  },
  {
    key: "departmentName",
    header: "Department Name",
    required: true,
    type: "string",
  },
  {
    key: "designationTitle",
    header: "Designation Title",
    required: true,
    type: "string",
  },
  {
    key: "grade",
    header: "Grade",
    required: true,
    type: "enum",
    enumValues: [
      "Associate",
      "Executive",
      "Officer",
      "Lead Administration",
      "Administrative Specialist",
    ],
  },
  {
    key: "employmentType",
    header: "Employment Type",
    required: true,
    type: "enum",
    enumValues: ["CONTRACT"],
    description: "Contract only",
  },
  {
    key: "commencementDate",
    header: "Commencement Date",
    required: true,
    type: "date",
    description: "YYYY-MM-DD",
  },
  {
    key: "contractPeriod",
    header: "Contract Period (months)",
    required: true,
    type: "enum",
    enumValues: ["6", "12", "24", "36"],
    description: "6 (Local only), 12, 24, or 36 — end date is calculated automatically",
  },
  {
    key: "probationPeriod",
    header: "Probation Period",
    required: true,
    type: "enum",
    enumValues: ["90", "180", "270"],
    description: "90, 180, or 270 days",
  },
  {
    key: "shiftTime",
    header: "Shift Time",
    required: true,
    type: "string",
  },
  {
    key: "workLocation",
    header: "Work Location",
    required: true,
    type: "string",
  },
  {
    key: "basicSalary",
    header: "Basic Salary",
    required: true,
    type: "string",
  },
  {
    key: "physicalDisability",
    header: "Physical Disability",
    required: true,
    type: "enum",
    enumValues: ["Yes", "No", "N/A"],
    description: "Yes, No, or N/A",
  },
  {
    key: "majorIllnesses",
    header: "Major Illnesses",
    required: true,
    type: "enum",
    enumValues: ["Yes", "No", "N/A"],
    description: "Yes, No, or N/A",
  },
  {
    key: "entryType",
    header: "Entry Type",
    required: true,
    type: "enum",
    enumValues: ["LE", "ENTRY_VISA", "POEA"],
    requiredWhen: "expat",
  },
  {
    key: "passportNumber",
    header: "Passport Number",
    required: true,
    type: "string",
    requiredWhen: "expat",
  },
  {
    key: "passportPlaceIssued",
    header: "Passport Place Issued",
    required: true,
    type: "string",
    requiredWhen: "expat",
  },
  {
    key: "passportDateIssued",
    header: "Passport Date Issued",
    required: true,
    type: "date",
    requiredWhen: "expat",
  },
  {
    key: "passportDateExpiry",
    header: "Passport Date Expiry",
    required: true,
    type: "date",
    requiredWhen: "expat",
  },
  {
    key: "passportNationality",
    header: "Passport Nationality",
    required: true,
    type: "string",
    requiredWhen: "expat",
    description: "Select from dropdown",
  },
  {
    key: "departureCountry",
    header: "Departure Country",
    required: true,
    type: "string",
    requiredWhen: "expat",
    description: "Select from dropdown",
  },
  {
    key: "applicantHeight",
    header: "Applicant Height (cm)",
    required: true,
    type: "number",
    requiredWhen: "expat",
  },
];

export function getBulkColumnHeader(col: BulkCandidateColumn): string {
  const suffix = col.required && !col.requiredWhen ? " (Required)" : " (Optional)";
  const conditional =
    col.requiredWhen === "local"
      ? " (Required for Local)"
      : col.requiredWhen === "expat"
        ? " (Required for Expat)"
        : "";
  if (col.requiredWhen) {
    return `${col.header}${conditional}`;
  }
  return `${col.header}${suffix}`;
}
