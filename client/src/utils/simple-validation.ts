import { DivisionForm } from "@/types/division";

export interface FormError {
  [key: string]: string;
}

export const validateForm = (
  form: DivisionForm,
  section: string
): FormError => {
  const errors: FormError = {};


  switch (section) {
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

const validateCompanySection = (form: DivisionForm, errors: FormError) => {
  // SUPER SIMPLE - Just check if field exists and has any text
  if (!form.companyName || form.companyName.trim().length === 0) {
    errors.companyName = "Company name is required";
  }

  if (
    !form.companyRegistrationNumber ||
    form.companyRegistrationNumber.trim().length === 0
  ) {
    errors.companyRegistrationNumber = "Registration number is required";
  }

  if (!form.companyOwnerName || form.companyOwnerName.trim().length === 0) {
    errors.companyOwnerName = "Owner name is required";
  }

  if (!form.companyPhoneNumber || form.companyPhoneNumber.trim().length === 0) {
    errors.companyPhoneNumber = "Phone number is required";
  }

  if (!form.companyAddress || form.companyAddress.trim().length === 0) {
    errors.companyAddress = "Company address is required";
  }

  // Email is optional - only validate if provided
  if (form.companyEmail && form.companyEmail.trim().length > 0) {
    const email = form.companyEmail.trim();
    if (!email.includes("@") || !email.includes(".")) {
      errors.companyEmail = "Please enter a valid email address";
    }
  }

  // Product Code is optional - no validation
};

const validateSubDivisionSection = (form: DivisionForm, errors: FormError) => {
  if (form.subDivisions.length === 0) {
    errors.subDivisions = "At least one subdivision is required";
    return;
  }

  form.subDivisions.forEach((subDiv, index) => {
    if (!subDiv.name || subDiv.name.trim().length === 0) {
      errors[`subDivisions.${index}.name`] = "Division name is required";
    }

    if (!subDiv.code || subDiv.code.trim().length === 0) {
      errors[`subDivisions.${index}.code`] = "LOB code is required";
    }

    const locs = Array.isArray(subDiv.location)
      ? subDiv.location.map((l) => l.trim()).filter(Boolean)
      : subDiv.location?.trim()
        ? [subDiv.location.trim()]
        : [];
    if (locs.length === 0) {
      errors[`subDivisions.${index}.location`] = "At least one location is required";
    }
  });
};

const validateFeesSection = (form: DivisionForm, errors: FormError) => {
  // Check for required fixed fees
  const requiredFixedFees = [
    "Registration",
    "Service Fee",
    "Security Deposit",
    "Commercial Handling",
  ];

  requiredFixedFees.forEach((feeType) => {
    const fee = form.feeTypes.find((f) => f.type === feeType && f.isFixed);
    if (!fee) {
      errors[`feeTypes.${feeType}`] = `${feeType} fee is required`;
    } else if (fee.amount === undefined || fee.amount === null) {
      errors[`feeTypes.${feeType}.amount`] = `${feeType} amount is required`;
    }
  });
};
