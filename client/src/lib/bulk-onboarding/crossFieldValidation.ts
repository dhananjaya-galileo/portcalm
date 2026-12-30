import { validateContactNumber } from "./phoneValidation";
import {
  getContractPeriodOptions,
  isPassportExpiryValid,
  parseAgreementValidityYears,
} from "./employmentUtils";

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

function isUnder18(dateStr: string): boolean {
  const dob = new Date(dateStr);
  if (Number.isNaN(dob.getTime())) return false;
  const today = new Date();
  const eighteenYearsAgo = new Date(
    today.getFullYear() - 18,
    today.getMonth(),
    today.getDate(),
  );
  return dob > eighteenYearsAgo;
}

export interface BulkCrossFieldContext {
  workLocations?: string[];
  agreementValidityPeriod?: string | null;
}

/**
 * Cross-field rules aligned with single candidate onboarding
 * (required-fields.ts personal, employment, compensation, health, visa steps).
 */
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

  if (raw.dateOfBirth?.trim()) {
    const dob = new Date(raw.dateOfBirth.trim());
    if (Number.isNaN(dob.getTime())) {
      errors.push({
        message: "Date of Birth (invalid date)",
        fieldKeys: ["dateOfBirth"],
      });
    } else if (isUnder18(raw.dateOfBirth.trim())) {
      errors.push({
        message: "Candidate must be at least 18 years old",
        fieldKeys: ["dateOfBirth"],
      });
    }
  }

  if (raw.positionAppliedFor?.trim()) {
    if (raw.positionAppliedFor.trim().length < 2) {
      errors.push({
        message: "Position Applied For must be at least 2 characters",
        fieldKeys: ["positionAppliedFor"],
      });
    }
  }

  if (raw.workLocation?.trim()) {
    const locations = context.workLocations ?? [];
    if (locations.length > 0) {
      const matched = locations.find(
        (loc) =>
          loc.toLowerCase() === raw.workLocation!.trim().toLowerCase(),
      );
      if (!matched) {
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

  if (raw.contactNumber?.trim()) {
    const phoneResult = validateContactNumber(raw.contactNumber);
    if (!phoneResult.isValid) {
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

    if (
      raw.passportDateExpiry?.trim() &&
      !isPassportExpiryValid(raw.passportDateExpiry.trim())
    ) {
      errors.push({
        message: "Passport must be valid for at least 18 months from today",
        fieldKeys: ["passportDateExpiry"],
      });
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

  return errors;
}

export function applyCrossFieldErrorsToFields(
  errors: BulkCrossFieldError[],
  fields: Array<{ key: string; missing: boolean }>,
): string[] {
  const messages: string[] = [];
  for (const err of errors) {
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
