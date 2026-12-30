import { DivisionForm, FeeType } from "@/types/division";

export interface FormError {
  [key: string]: string;
}

// Email validation regex
const EMAIL_REGEX = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

// Phone validation regex (supports international format)
const PHONE_REGEX = /^[\+]?[1-9][\d\s\-\(\)]{8,}$/;

// URL validation regex (optional for future use)
const URL_REGEX = /^(https?:\/\/)?([\da-z.-]+)\.([a-z.]{2,6})([/\w .-]*)*\/?$/;

export const validateForm = (
  form: DivisionForm,
  activeSection: string
): FormError => {
  const errors: FormError = {};

  switch (activeSection) {
    case "company":
      validateCompanySection(form, errors);
      break;
    case "subdivision":
      validateSubDivisionSection(form, errors);
      break;
    case "fees":
      validateFeesSection(form, errors);
      break;
    case "all":
      validateCompanySection(form, errors);
      validateSubDivisionSection(form, errors);
      validateFeesSection(form, errors);
      break;
  }

  return errors;
};

// REPLACE your phone validation with this:
const validateCompanySection = (form: DivisionForm, errors: FormError) => {
  if (!form.companyName?.trim()) {
    errors.companyName = "Company name is required";
  }

  // Registration Number - just check it exists
  if (!form.companyRegistrationNumber?.trim()) {
    errors.companyRegistrationNumber = "Registration number is required";
  }

  // Owner Name - just check it exists
  if (!form.companyOwnerName?.trim()) {
    errors.companyOwnerName = "Owner name is required";
  }

  // Phone Number - VERY SIMPLE validation
  if (!form.companyPhoneNumber?.trim()) {
    errors.companyPhoneNumber = "Phone number is required";
  } else {
    // Remove all non-digits and check length
    const phoneDigits = form.companyPhoneNumber.replace(/\D/g, "");
    if (phoneDigits.length < 9) {
      errors.companyPhoneNumber = "Phone number seems too short";
    }
  }

  const validateEmail = (email: string): boolean => {
    // More flexible email regex
    const emailRegex = /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/;
    return emailRegex.test(email);
  };

  // Product Code - optional, no validation needed
};

const validateSubDivisionSection = (form: DivisionForm, errors: FormError) => {
  if (form.subDivisions.length === 0) {
    errors.subDivisions = "At least one subdivision is required";
    return;
  }

  form.subDivisions.forEach((subDiv, index) => {
    const baseKey = `subDivisions.${subDiv.id}`;

    // Subdivision Name validation
    if (!subDiv.name?.trim()) {
      errors[`${baseKey}.name`] = "Division name is required";
    } else if (subDiv.name.trim().length < 2) {
      errors[`${baseKey}.name`] = "Division name must be at least 2 characters";
    } else if (subDiv.name.trim().length > 50) {
      errors[`${baseKey}.name`] = "Division name cannot exceed 50 characters";
    }

    // LOB Code validation
    if (!subDiv.code?.trim()) {
      errors[`${baseKey}.code`] = "LOB code is required";
    } else if (!/^[A-Za-z0-9\-_]+$/.test(subDiv.code.trim())) {
      errors[`${baseKey}.code`] =
        "LOB code can only contain letters, numbers, hyphens, and underscores";
    } else if (subDiv.code.trim().length < 2) {
      errors[`${baseKey}.code`] = "LOB code must be at least 2 characters";
    } else if (subDiv.code.trim().length > 20) {
      errors[`${baseKey}.code`] = "LOB code cannot exceed 20 characters";
    }

    const locs = Array.isArray(subDiv.location)
      ? subDiv.location.map((l) => l.trim()).filter(Boolean)
      : subDiv.location?.trim()
        ? [subDiv.location.trim()]
        : [];
    if (locs.length === 0) {
      errors[`${baseKey}.location`] = "At least one location is required";
    } else {
      const invalid = locs.find(
        (l) => l.length < 3 || l.length > 100
      );
      if (invalid) {
        if (invalid.length < 3) {
          errors[`${baseKey}.location`] =
            "Each location must be at least 3 characters";
        } else {
          errors[`${baseKey}.location`] =
            "Each location cannot exceed 100 characters";
        }
      }
    }

    // HR Team validation (optional but validate format if provided)
    const validateHRTeamMember = (
      field: string,
      value: string,
      fieldName: string
    ) => {
      if (
        value &&
        !/^[0-9a-fA-F]{8}\b-[0-9a-fA-F]{4}\b-[0-9a-fA-F]{4}\b-[0-9a-fA-F]{4}\b-[0-9a-fA-F]{12}$/.test(
          value
        )
      ) {
        errors[`${baseKey}.${field}`] = `Invalid ${fieldName} ID format`;
      }
    };

    validateHRTeamMember("hrbp", subDiv.hrbp, "HRBP");
    validateHRTeamMember("hrbpLead", subDiv.hrbpLead, "HRBP Lead");
    validateHRTeamMember(
      "divisionHead",
      subDiv.divisionHead,
      "Division Head"
    );
    validateHRTeamMember("divisionEr", subDiv.divisionEr, "Division ER");
  });

  // Validate duplicate subdivision names
  const subdivisionNames = form.subDivisions.map((s) =>
    s.name.trim().toLowerCase()
  );
  const duplicates = subdivisionNames.filter(
    (name, index) => name && subdivisionNames.indexOf(name) !== index
  );

  if (duplicates.length > 0) {
    form.subDivisions.forEach((subDiv, index) => {
      if (
        subDiv.name.trim() &&
        duplicates.includes(subDiv.name.trim().toLowerCase())
      ) {
        errors[`subDivisions.${subDiv.id}.name`] =
          "Division name must be unique";
      }
    });
  }

  // Validate duplicate LOB codes
  const subdivisionCodes = form.subDivisions.map((s) =>
    s.code.trim().toLowerCase()
  );
  const duplicateCodes = subdivisionCodes.filter(
    (code, index) => code && subdivisionCodes.indexOf(code) !== index
  );

  if (duplicateCodes.length > 0) {
    form.subDivisions.forEach((subDiv, index) => {
      if (
        subDiv.code.trim() &&
        duplicateCodes.includes(subDiv.code.trim().toLowerCase())
      ) {
        errors[`subDivisions.${subDiv.id}.code`] = "LOB code must be unique";
      }
    });
  }
};

const validateFeesSection = (form: DivisionForm, errors: FormError) => {
  // Validate fixed fees
  const requiredFixedFees = [
    "Registration",
    "Service Fee",
    "Security Deposit",
    "Commercial Handling",
  ];

  requiredFixedFees.forEach((feeType) => {
    const fee = form.feeTypes.find((f) => f.type === feeType && f.isFixed);
    const feeKey = `feeTypes.fixed.${feeType
      .toLowerCase()
      .replace(/\s+/g, "_")}`;

    if (!fee) {
      errors[feeKey] = `${feeType} fee is required`;
    } else {
      validateFeeAmount(fee, feeKey, errors);
      validatePeriodicity(fee, feeKey, errors);
    }
  });

  // Validate custom fees
  form.feeTypes
    .filter((fee) => fee.isCustom)
    .forEach((fee, index) => {
      const feeKey = `feeTypes.custom.${fee.id || `custom_${index}`}`;

      // Custom fee name validation
      if (!fee.type?.trim()) {
        errors[`${feeKey}.name`] = "Custom fee name is required";
      } else if (fee.type.trim().length < 3) {
        errors[`${feeKey}.name`] =
          "Custom fee name must be at least 3 characters";
      } else if (fee.type.trim().length > 50) {
        errors[`${feeKey}.name`] =
          "Custom fee name cannot exceed 50 characters";
      }

      // Custom fee amount validation
      validateFeeAmount(fee, feeKey, errors);
      validatePeriodicity(fee, feeKey, errors);
    });

  // Validate local fees
  const localFees = ["Onboarding Fee", "HR Management"];
  localFees.forEach((feeType) => {
    const fee = form.feeTypes.find(
      (f) => f.type === feeType && f.category === "local"
    );
    const feeKey = `feeTypes.local.${feeType
      .toLowerCase()
      .replace(/\s+/g, "_")}`;

    if (fee) {
      validateFeeAmount(fee, feeKey, errors);
      validatePeriodicity(fee, feeKey, errors);
    }
  });

  // Validate expat fees
  const expatFees = ["Onboarding Fee", "HR Management", "Visa Processing"];
  expatFees.forEach((feeType) => {
    const fee = form.feeTypes.find(
      (f) => f.type === feeType && f.category === "expat"
    );
    const feeKey = `feeTypes.expat.${feeType
      .toLowerCase()
      .replace(/\s+/g, "_")}`;

    if (fee) {
      validateFeeAmount(fee, feeKey, errors);
      validatePeriodicity(fee, feeKey, errors);
    }
  });

  // Validate duplicate custom fee names
  const customFeeNames = form.feeTypes
    .filter((fee) => fee.isCustom)
    .map((fee) => fee.type?.trim().toLowerCase());

  const duplicateCustomFees = customFeeNames.filter(
    (name, index) => name && customFeeNames.indexOf(name) !== index
  );

  if (duplicateCustomFees.length > 0) {
    form.feeTypes.forEach((fee, index) => {
      if (
        fee.isCustom &&
        fee.type?.trim() &&
        duplicateCustomFees.includes(fee.type.trim().toLowerCase())
      ) {
        const feeKey = `feeTypes.custom.${fee.id || `custom_${index}`}.name`;
        errors[feeKey] = "Custom fee name must be unique";
      }
    });
  }
};

// Helper function to validate fee amount
const validateFeeAmount = (fee: FeeType, key: string, errors: FormError) => {
  if (fee.amount === undefined || fee.amount === null) {
    errors[`${key}.amount`] = "Amount is required";
    return;
  }

  if (typeof fee.amount !== "number" || isNaN(fee.amount)) {
    errors[`${key}.amount`] = "Amount must be a valid number";
    return;
  }

  if (fee.amount < 0) {
    errors[`${key}.amount`] = "Amount cannot be negative";
    return;
  }

  if (fee.currencyType === "Percentage") {
    if (fee.amount > 100) {
      errors[`${key}.amount`] = "Percentage cannot exceed 100%";
    }
    if (fee.amount < 0 || fee.amount > 100) {
      errors[`${key}.amount`] = "Percentage must be between 0 and 100";
    }
  } else {
    // USD validation
    if (fee.amount > 1000000) {
      errors[`${key}.amount`] = "Amount cannot exceed $1,000,000";
    }

    // Validate decimal places
    const decimalPlaces = fee.amount.toString().split(".")[1]?.length || 0;
    if (decimalPlaces > 2) {
      errors[`${key}.amount`] = "Amount can have maximum 2 decimal places";
    }
  }
};

// Helper function to validate periodicity
const validatePeriodicity = (fee: FeeType, key: string, errors: FormError) => {
  const validPeriodicities = [
    "One Time",
    "Monthly",
    "Quarterly",
    "Half Yearly",
    "Yearly",
  ];

  if (!fee.periodicity?.trim()) {
    errors[`${key}.periodicity`] = "Periodicity is required";
    return;
  }

  if (!validPeriodicities.includes(fee.periodicity)) {
    errors[`${key}.periodicity`] = "Invalid periodicity selected";
  }
};

// Helper function to validate email
export const validateEmail = (email: string): boolean => {
  return EMAIL_REGEX.test(email);
};

// Helper function to validate phone number
export const validatePhone = (phone: string): boolean => {
  return PHONE_REGEX.test(phone.replace(/\s/g, ""));
};

// Helper function to validate URL (optional)
export const validateURL = (url: string): boolean => {
  return URL_REGEX.test(url);
};

// Helper function to get error message for a specific field
export const getErrorMessage = (
  fieldName: string,
  errors: FormError
): string | undefined => {
  return errors[fieldName];
};

// Helper function to check if a field has errors
export const hasErrors = (fieldName: string, errors: FormError): boolean => {
  return !!errors[fieldName];
};

// Helper function to check if form has any errors
export const hasAnyErrors = (errors: FormError): boolean => {
  return Object.keys(errors).length > 0;
};

// Helper function to get section-specific errors
export const getSectionErrors = (
  errors: FormError,
  section: string
): FormError => {
  const sectionErrors: FormError = {};

  Object.keys(errors).forEach((key) => {
    if (
      key.startsWith(section) ||
      (section === "company" &&
        !key.startsWith("subDivisions") &&
        !key.startsWith("feeTypes")) ||
      (section === "subdivision" && key.startsWith("subDivisions")) ||
      (section === "fees" && key.startsWith("feeTypes"))
    ) {
      sectionErrors[key] = errors[key];
    }
  });

  return sectionErrors;
};

// Helper function to format error messages for display
export const formatErrorMessage = (error: string): string => {
  // Capitalize first letter and add period if missing
  return (
    error.charAt(0).toUpperCase() +
    error.slice(1) +
    (error.endsWith(".") ? "" : ".")
  );
};

// Helper function to validate minimum subdivision count
export const validateMinSubDivisions = (form: DivisionForm): boolean => {
  return form.subDivisions.length >= 1;
};

// Helper function to validate required fields for submission
export const validateRequiredFields = (form: DivisionForm): string[] => {
  const missingFields: string[] = [];

  if (!form.companyName?.trim()) missingFields.push("Company Name");
  if (!form.companyRegistrationNumber?.trim())
    missingFields.push("Registration Number");
  if (!form.companyOwnerName?.trim()) missingFields.push("Owner Name");
  if (!form.companyPhoneNumber?.trim()) missingFields.push("Phone Number");
  if (!form.companyAddress?.trim()) missingFields.push("Company Address");

  // Validate at least one subdivision has required fields
  const hasValidSubDivision = form.subDivisions.some(
    (subDiv) =>
      subDiv.name?.trim() &&
      subDiv.code?.trim() &&
      (Array.isArray(subDiv.location)
        ? subDiv.location.some((l) => l?.trim())
        : subDiv.location?.trim())
  );

  if (!hasValidSubDivision) {
    missingFields.push(
      "At least one valid subdivision (Name, Code, and Location)"
    );
  }

  return missingFields;
};
