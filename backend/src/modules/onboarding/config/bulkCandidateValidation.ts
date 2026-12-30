export interface BulkCrossFieldError {
  message: string;
  fieldKeys?: string[];
}

function isCommencementInPast(dateStr: string): boolean {
  const selected = new Date(dateStr);
  if (Number.isNaN(selected.getTime())) return false;
  const today = new Date();
  selected.setHours(0, 0, 0, 0);
  today.setHours(0, 0, 0, 0);
  return selected < today;
}

import {
  matchWorkLocation,
} from "./bulkEmploymentFieldOptions";
import { validateBulkContactNumber } from "./bulkPhoneValidation";
import {
  getContractPeriodOptions,
  parseAgreementValidityYears,
} from "./contractPeriod.config";
import { matchCountryCodeOption, matchCountryName } from "./countries.config";

export interface BulkCrossFieldContext {
  workLocations?: string[];
  agreementValidityPeriod?: string | null;
}

const COUNTRY_FIELD_LABELS: Record<string, string> = {
  nationality: "Nationality",
  permanentCountry: "Permanent Country",
  residentialCountry: "Residential Country",
  countryOfResidence: "Country Of Residence",
  departureCountry: "Departure Country",
  passportNationality: "Passport Nationality",
};

/** Mirrors single onboarding validation for bulk Excel rows. */
export function collectBulkCrossFieldErrors(
  raw: Record<string, string>,
  employeeType: string,
  context: BulkCrossFieldContext = {},
): BulkCrossFieldError[] {
  const errors: BulkCrossFieldError[] = [];
  const isExpat = employeeType.toLowerCase() === "expat";

  if (!raw.religion?.trim()) {
    errors.push({ message: "Religion is required", fieldKeys: ["religion"] });
  }

  if (!isExpat && !raw.province?.trim()) {
    errors.push({
      message: "Province is required for local candidates",
      fieldKeys: ["province"],
    });
  }

  if (raw.positionAppliedFor?.trim() && raw.positionAppliedFor.trim().length < 2) {
    errors.push({
      message: "Position Applied For must be at least 2 characters",
      fieldKeys: ["positionAppliedFor"],
    });
  }

  if (raw.workLocation?.trim()) {
    const locations = context.workLocations ?? [];
    if (locations.length > 0) {
      if (!matchWorkLocation(raw.workLocation, locations)) {
        errors.push({
          message: `Work Location must be one of: ${locations.join(", ")}`,
          fieldKeys: ["workLocation"],
        });
      }
    } else if (raw.workLocation.trim().length < 2) {
      errors.push({
        message: "Work Location must be at least 2 characters",
        fieldKeys: ["workLocation"],
      });
    }
  }

  if (raw.commencementDate?.trim()) {
    const commencement = new Date(raw.commencementDate.trim());
    if (Number.isNaN(commencement.getTime())) {
      errors.push({
        message: "Commencement Date (invalid date)",
        fieldKeys: ["commencementDate"],
      });
    } else if (isCommencementInPast(raw.commencementDate.trim())) {
      errors.push({
        message: "Commencement Date cannot be in the past",
        fieldKeys: ["commencementDate"],
      });
    }
  }

  if (raw.contractPeriod?.trim()) {
    const allowed = getContractPeriodOptions(
      employeeType,
      context.agreementValidityPeriod,
    ).map((o) => o.value as string);
    if (!allowed.includes(raw.contractPeriod.trim())) {
      const maxYears = parseAgreementValidityYears(
        context.agreementValidityPeriod,
      );
      const message = maxYears
        ? `Contract Period must be one of the periods allowed for your division (up to ${maxYears} year${maxYears > 1 ? "s" : ""})`
        : `Contract Period is invalid for ${employeeType} candidates`;
      errors.push({
        message,
        fieldKeys: ["contractPeriod"],
      });
    }
  }

  if (raw.basicSalary?.trim()) {
    const cleanSalary = raw.basicSalary.replace(/,/g, "");
    const salaryNum = Number(cleanSalary);
    if (Number.isNaN(salaryNum)) {
      errors.push({
        message: "Basic Salary (invalid number)",
        fieldKeys: ["basicSalary"],
      });
    } else if (salaryNum <= 0) {
      errors.push({
        message: "Basic Salary must be greater than 0",
        fieldKeys: ["basicSalary"],
      });
    } else if (salaryNum > 1_000_000_000) {
      errors.push({
        message: "Basic Salary (amount too large)",
        fieldKeys: ["basicSalary"],
      });
    }
  }

  if (!raw.physicalDisability?.trim()) {
    errors.push({
      message: "Physical Disability is required",
      fieldKeys: ["physicalDisability"],
    });
  } else if (
    !["Yes", "No", "N/A"].includes(raw.physicalDisability.trim())
  ) {
    errors.push({
      message: "Physical Disability must be Yes or No (use N/A if not applicable)",
      fieldKeys: ["physicalDisability"],
    });
  }

  if (!raw.majorIllnesses?.trim()) {
    errors.push({
      message: "Major Illnesses is required",
      fieldKeys: ["majorIllnesses"],
    });
  } else if (!["Yes", "No", "N/A"].includes(raw.majorIllnesses.trim())) {
    errors.push({
      message: "Major Illnesses must be Yes or No (use N/A if not applicable)",
      fieldKeys: ["majorIllnesses"],
    });
  }

  if (raw.nicOrPassport?.trim()) {
    if (!/^[A-Za-z0-9\-]+$/.test(raw.nicOrPassport.trim())) {
      errors.push({
        message:
          "NIC or Passport can only contain letters, numbers, and hyphens",
        fieldKeys: ["nicOrPassport"],
      });
    }
  }

  for (const [key, label] of Object.entries(COUNTRY_FIELD_LABELS)) {
    const value = raw[key]?.trim();
    if (value && !matchCountryName(value)) {
      errors.push({
        message: `${label} must be selected from the dropdown list`,
        fieldKeys: [key],
      });
    }
  }

  if (raw.countryCode?.trim() && !matchCountryCodeOption(raw.countryCode)) {
    errors.push({
      message: "Country Code must be selected from the dropdown list",
      fieldKeys: ["countryCode"],
    });
  }

  if (raw.email?.trim()) {
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(raw.email.trim())) {
      errors.push({
        message: "Invalid email address",
        fieldKeys: ["email"],
      });
    }
  }

  if (raw.contactNumber?.trim()) {
    const phoneResult = validateBulkContactNumber(raw.contactNumber);
    if (!phoneResult.valid) {
      errors.push({
        message: phoneResult.error ?? "Invalid contact number",
        fieldKeys: ["contactNumber"],
      });
    }
  }

  if (isExpat) {
    // NIC/Passport Selection does not apply to Expat rows — Expats always
    // use Passport (forced downstream), so a leftover "nic" value from a
    // copied Local row (or the column being left as-is) must not block
    // the import.
    if (!raw.entryType?.trim()) {
      errors.push({
        message: "Entry Type is required",
        fieldKeys: ["entryType"],
      });
    } else if (!["LE", "ENTRY_VISA", "POEA"].includes(raw.entryType.trim())) {
      errors.push({
        message: "Entry Type must be LE, ENTRY_VISA, or POEA",
        fieldKeys: ["entryType"],
      });
    }

    const height = Number(raw.applicantHeight);
    if (!raw.applicantHeight?.trim() || Number.isNaN(height) || height <= 0) {
      errors.push({
        message: "Applicant Height must be greater than 0",
        fieldKeys: ["applicantHeight"],
      });
    }

    if (raw.passportDateIssued?.trim() && raw.passportDateExpiry?.trim()) {
      const issued = new Date(raw.passportDateIssued.trim());
      const expiry = new Date(raw.passportDateExpiry.trim());
      if (
        !Number.isNaN(issued.getTime()) &&
        !Number.isNaN(expiry.getTime()) &&
        expiry <= issued
      ) {
        errors.push({
          message: "Passport Expiry Date must be after Issue Date",
          fieldKeys: ["passportDateExpiry"],
        });
      }
    }

    if (raw.passportDateExpiry?.trim()) {
      const expiry = new Date(raw.passportDateExpiry.trim());
      const today = new Date();
      today.setHours(0, 0, 0, 0);
      expiry.setHours(0, 0, 0, 0);
      if (!Number.isNaN(expiry.getTime()) && expiry < today) {
        errors.push({
          message: "Passport has expired",
          fieldKeys: ["passportDateExpiry"],
        });
      }
    }
  } else if (raw.nicPassportSelection?.trim()) {
    const selection = raw.nicPassportSelection.trim().toLowerCase();
    if (selection !== "nic" && selection !== "passport") {
      errors.push({
        message: "NIC/Passport Selection must be nic or passport",
        fieldKeys: ["nicPassportSelection"],
      });
    }
  }

  if (!raw.shiftTime?.trim()) {
    errors.push({
      message: "Shift time is required",
      fieldKeys: ["shiftTime"],
    });
  }

  return errors;
}

export function applyCrossFieldErrorsToFields(
  crossErrors: BulkCrossFieldError[],
  fields: Array<{ key: string; missing: boolean }>,
): string[] {
  const messages: string[] = [];
  for (const err of crossErrors) {
    messages.push(err.message);
    if (err.fieldKeys) {
      for (const key of err.fieldKeys) {
        const field = fields.find((f) => f.key === key);
        if (field) field.missing = true;
      }
    }
  }
  return messages;
}
