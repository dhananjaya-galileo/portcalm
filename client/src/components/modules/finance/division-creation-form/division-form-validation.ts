import {
  DivisionForm,
  FormSubDivision,
  FormFeeType,
} from "@/types/division-create-form";
import { getValidSubdivisionLocations } from "@/utils/subdivision-location";

// Validation rules
export interface ValidationRule {
  field: string;
  test: (value: any) => boolean;
  message: string;
}

export interface ValidationResult {
  isValid: boolean;
  errors: string[];
  fieldErrors?: Record<string, string[]>;
}

// Email validation regex
const EMAIL_REGEX = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
const PHONE_REGEX = /^\+?[\d\s\-()]{10,}$/;

// Company info validation
export const validateCompanyInfo = (form: DivisionForm): ValidationResult => {
  const errors: string[] = [];
  const fieldErrors: Record<string, string[]> = {};

  // Company Name
  if (!form.companyName?.trim()) {
    errors.push("Company name is required");
    fieldErrors.companyName = ["Company name is required"];
  } else if (form.companyName.trim().length < 2) {
    errors.push("Company name must be at least 2 characters");
    fieldErrors.companyName = ["Company name must be at least 2 characters"];
  }

  // Registration Number
  if (!form.companyRegistrationNumber?.trim()) {
    errors.push("Registration number is required");
    fieldErrors.companyRegistrationNumber = ["Registration number is required"];
  }

  // Owner Name
  if (!form.companyOwnerName?.trim()) {
    errors.push("Owner name is required");
    fieldErrors.companyOwnerName = ["Owner name is required"];
  }

  // Phone Number
  if (!form.companyPhoneNumber?.trim()) {
    errors.push("Phone number is required");
    fieldErrors.companyPhoneNumber = ["Phone number is required"];
  } else if (!PHONE_REGEX.test(form.companyPhoneNumber)) {
    errors.push("Please enter a valid phone number (minimum 10 digits)");
    fieldErrors.companyPhoneNumber = ["Please enter a valid phone number"];
  }

  // Email
  if (!form.companyEmail?.trim()) {
    errors.push("Email address is required");
    fieldErrors.companyEmail = ["Email address is required"];
  } else if (!EMAIL_REGEX.test(form.companyEmail)) {
    errors.push("Please enter a valid email address (e.g., name@example.com)");
    fieldErrors.companyEmail = ["Please enter a valid email address"];
  }

  // Address
  if (!form.companyAddress?.trim()) {
    errors.push("Company address is required");
    fieldErrors.companyAddress = ["Company address is required"];
  } else if (form.companyAddress.trim().length < 5) {
    errors.push("Company address must be at least 5 characters");
    fieldErrors.companyAddress = ["Company address must be at least 5 characters"];
  }

  // Product Code
  if (!form.companyProductCode?.trim()) {
    errors.push("Product code is required");
    fieldErrors.companyProductCode = ["Product code is required"];
  }

  // Country Name
  if (!form.companyCountryName?.trim()) {
    errors.push("Country name is required");
    fieldErrors.companyCountryName = ["Country name is required"];
  }

  // Signed Date (optional but if provided, should be valid)
  if (form.companySignedDate && isNaN(Date.parse(form.companySignedDate))) {
    errors.push("Please enter a valid signed date");
    fieldErrors.companySignedDate = ["Please enter a valid date"];
  }

  // Agreement Validity Period (optional but if provided, should be positive)
  if (form.companyAgreementValidityPeriod && 
      parseInt(form.companyAgreementValidityPeriod) <= 0) {
    errors.push("Agreement validity period must be a positive number");
    fieldErrors.companyAgreementValidityPeriod = ["Must be a positive number"];
  }

  return {
    isValid: errors.length === 0,
    errors,
    fieldErrors,
  };
};

// Sub-division validation - Updated to validate only 3 fields: name, code, and location
export const validateSubDivisions = (
  subDivisions: FormSubDivision[]
): ValidationResult => {
  const errors: string[] = [];
  const fieldErrors: Record<string, string[]> = {};

  // Check if at least one sub-division exists
  if (subDivisions.length === 0) {
    errors.push("At least one sub-division is required");
    return { isValid: false, errors, fieldErrors };
  }

  // Validate each sub-division (only name, code, and location)
  subDivisions.forEach((subDiv, index) => {
    const prefix = `Sub-division ${index + 1}`;

    // Name validation
    if (!subDiv.name?.trim()) {
      errors.push(`${prefix}: Sub Division Name is required`);
      if (!fieldErrors[`subDivisions[${index}].name`]) {
        fieldErrors[`subDivisions[${index}].name`] = [];
      }
      fieldErrors[`subDivisions[${index}].name`].push("Sub Division Name is required");
    } else if (subDiv.name.trim().length < 2) {
      errors.push(`${prefix}: Sub Division Name must be at least 2 characters`);
      if (!fieldErrors[`subDivisions[${index}].name`]) {
        fieldErrors[`subDivisions[${index}].name`] = [];
      }
      fieldErrors[`subDivisions[${index}].name`].push("Name must be at least 2 characters");
    }

    // Code validation
    if (!subDiv.code?.trim()) {
      errors.push(`${prefix}: LOB Code is required`);
      if (!fieldErrors[`subDivisions[${index}].code`]) {
        fieldErrors[`subDivisions[${index}].code`] = [];
      }
      fieldErrors[`subDivisions[${index}].code`].push("LOB Code is required");
    }

    const validLocations = getValidSubdivisionLocations(subDiv.location);
    if (validLocations.length === 0) {
      errors.push(`${prefix}: At least one location is required`);
      if (!fieldErrors[`subDivisions[${index}].location`]) {
        fieldErrors[`subDivisions[${index}].location`] = [];
      }
      fieldErrors[`subDivisions[${index}].location`].push(
        "At least one location is required"
      );
    } else {
      const tooShort = validLocations.find((loc) => loc.length < 5);
      if (tooShort) {
        errors.push(
          `${prefix}: Each location must be at least 5 characters (e.g., Colombo, Sri Lanka)`
        );
        if (!fieldErrors[`subDivisions[${index}].location`]) {
          fieldErrors[`subDivisions[${index}].location`] = [];
        }
        fieldErrors[`subDivisions[${index}].location`].push(
          "Each location must be at least 5 characters"
        );
      }
    }

    // Note: HRBP, HRBP Lead, Division Head, and Division ER are no longer validated
    // as they are not required fields in this form
  });

  return {
    isValid: errors.length === 0,
    errors,
    fieldErrors,
  };
};

// Fees validation
export const validateFees = (feeTypes: FormFeeType[]): ValidationResult => {
  const errors: string[] = [];
  const fieldErrors: Record<string, string[]> = {};

  // Check if there are any fees
  if (feeTypes.length === 0) {
    errors.push("At least one fee configuration is required");
    return { isValid: false, errors, fieldErrors };
  }

  // Check required fixed fees
  const requiredFixedFees = ["Registration", "Service Fee", "Security Deposit"];
  const missingFees = requiredFixedFees.filter(
    feeType => !feeTypes.some(f => f.type === feeType && f.isFixed)
  );

  if (missingFees.length > 0) {
    missingFees.forEach(feeType => {
      errors.push(`${feeType} is required`);
    });
  }

  // Validate all fee amounts
  feeTypes.forEach((fee, index) => {
    const feeName = fee.type || fee.name || `Fee ${index + 1}`;

    // Check for missing amount
    if (fee.amount === undefined || fee.amount === null) {
      errors.push(`${feeName}: Amount is required`);
      if (!fieldErrors[`feeTypes[${index}].amount`]) {
        fieldErrors[`feeTypes[${index}].amount`] = [];
      }
      fieldErrors[`feeTypes[${index}].amount`].push("Amount is required");
    } else {
      // Check for negative amounts
      if (fee.amount < 0) {
        errors.push(`${feeName}: Amount cannot be negative`);
        if (!fieldErrors[`feeTypes[${index}].amount`]) {
          fieldErrors[`feeTypes[${index}].amount`] = [];
        }
        fieldErrors[`feeTypes[${index}].amount`].push("Amount cannot be negative");
      }

      // Check for zero amount
      if (fee.amount === 0) {
        errors.push(`${feeName}: Amount must be greater than zero`);
        if (!fieldErrors[`feeTypes[${index}].amount`]) {
          fieldErrors[`feeTypes[${index}].amount`] = [];
        }
        fieldErrors[`feeTypes[${index}].amount`].push("Amount must be greater than zero");
      }

      // Check percentage limits
      if (fee.currencyType === "PERCENTAGE" && fee.amount > 100) {
        errors.push(`${feeName}: Percentage cannot exceed 100%`);
        if (!fieldErrors[`feeTypes[${index}].amount`]) {
          fieldErrors[`feeTypes[${index}].amount`] = [];
        }
        fieldErrors[`feeTypes[${index}].amount`].push("Percentage cannot exceed 100%");
      }
    }

    // Check custom fee names
    if (fee.isCustom && !fee.type?.trim() && !fee.name?.trim()) {
      errors.push("Custom fee must have a name");
      if (!fieldErrors[`feeTypes[${index}].type`]) {
        fieldErrors[`feeTypes[${index}].type`] = [];
      }
      fieldErrors[`feeTypes[${index}].type`].push("Custom fee must have a name");
    }

    // Check periodicity
    if (!fee.periodicity) {
      errors.push(`${feeName}: Periodicity is required`);
      if (!fieldErrors[`feeTypes[${index}].periodicity`]) {
        fieldErrors[`feeTypes[${index}].periodicity`] = [];
      }
      fieldErrors[`feeTypes[${index}].periodicity`].push("Periodicity is required");
    }

    // Check currency type
    if (!fee.currencyType) {
      errors.push(`${feeName}: Currency type is required`);
      if (!fieldErrors[`feeTypes[${index}].currencyType`]) {
        fieldErrors[`feeTypes[${index}].currencyType`] = [];
      }
      fieldErrors[`feeTypes[${index}].currencyType`].push("Currency type is required");
    }
  });

  return {
    isValid: errors.length === 0,
    errors,
    fieldErrors,
  };
};

// Complete form validation
export const validateDivisionForm = (form: DivisionForm): ValidationResult => {
  const companyValidation = validateCompanyInfo(form);
  const subDivisionsValidation = validateSubDivisions(form.subDivisions);
  const feesValidation = validateFees(form.feeTypes);

  const allErrors = [
    ...companyValidation.errors,
    ...subDivisionsValidation.errors,
    ...feesValidation.errors,
  ];

  const allFieldErrors = {
    ...companyValidation.fieldErrors,
    ...subDivisionsValidation.fieldErrors,
    ...feesValidation.fieldErrors,
  };

  return {
    isValid: allErrors.length === 0,
    errors: allErrors,
    fieldErrors: allFieldErrors,
  };
};

// Get validation summary for display
export const getValidationSummary = (form: DivisionForm) => {
  const companyValidation = validateCompanyInfo(form);
  const subDivisionsValidation = validateSubDivisions(form.subDivisions);
  const feesValidation = validateFees(form.feeTypes);

  return {
    company: {
      isValid: companyValidation.isValid,
      errorCount: companyValidation.errors.length,
      errors: companyValidation.errors,
    },
    subDivisions: {
      isValid: subDivisionsValidation.isValid,
      errorCount: subDivisionsValidation.errors.length,
      errors: subDivisionsValidation.errors,
    },
    fees: {
      isValid: feesValidation.isValid,
      errorCount: feesValidation.errors.length,
      errors: feesValidation.errors,
    },
    totalErrors:
      companyValidation.errors.length +
      subDivisionsValidation.errors.length +
      feesValidation.errors.length,
    isValid:
      companyValidation.isValid &&
      subDivisionsValidation.isValid &&
      feesValidation.isValid,
  };
};

// Helper to format errors for toast display
export const formatErrorsForToast = (errors: string[]): string => {
  if (errors.length === 0) return "";

  if (errors.length === 1) {
    return errors[0];
  }

  return `${errors[0]} (+${errors.length - 1} more error${
    errors.length > 2 ? "s" : ""
  })`;
};