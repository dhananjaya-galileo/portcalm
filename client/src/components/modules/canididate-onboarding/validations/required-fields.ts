// validations/required-fields.ts

import { EmployeeOnboardingForm } from "@/types/candidate-onboarding-form";
import {
  ADDRESS_SUBFIELD_LABELS,
  getMissingAddressSubFields,
} from "@/utils/address";

// Define required fields for each step
export const REQUIRED_FIELDS_BY_STEP: Record<string, string[]> = {
  personal: [
    "fullName",
    "nameWithInitials",
    "calledName",
    "email",
    "phoneNumber",
    "employeeType",
    "nicPassportSelection",
    "nicOrPassport",
    "dateOfBirth",
    "gender",
    "maritalStatus",
    "placeOfBirth",
    "countryOfResidence",
    "province",
    "nationality",
    "religion",
    "permanentAddress",
    "residentialAddress",
  ],
  skills: ["educations"],
  employment: [
    // "employeeId",
    "departmentId",
    "designationId",
    "designation",
    "employmentType",
    "commencementDate",
    "probationPeriod"
  ],
  compensation: [
    "basicSalary",
    // "allowanceType",
    // "allowance",
    // "bankName",
    // "bankAccountNumber",
    // "bankAccountName",
    // "bankBranch",
    // "swiftCode",
  ],
  health: ["physicalDisability", "majorIllnesses"],
};

// Special handling for expat visa step
export const REQUIRED_VISA_FIELDS = [
  "passportNumber",
  "passportPlaceIssued",
  "passportDateIssued",
  "passportDateExpiry",
  "passportNationality",
  "passportFullName",
  "gender",
  "dateOfBirth",
  "applicantHeight",
  "departureCountry",
] as const;

// Helper function to format field names for display
const formatFieldName = (field: string): string => {
  return field
    .replace(/([A-Z])/g, " $1")
    .replace(/^./, (str) => str.toUpperCase())
    .replace("Nic Or Passport", "Document Number")
    .replace("Nic Passport Selection", "Document Type")
    .replace("Name With Initials", "Name with Initials")
    .replace("Called Name", "Preferred Name")
    .replace("Country Code", "Country Code")
    .replace("Phone Number", "Phone Number")
    .replace("Tin Number", "TIN Number")
    .replace("Employee Type", "Employee Type")
    .replace("Date Of Birth", "Date of Birth")
    .replace("Place Of Birth", "Place of Birth")
    .replace("Country Of Residence", "Country of Residence")
    .replace("Permanent Address", "Permanent Address")
    .replace("Residential Address", "Residential Address")
    .replace("Appointment Basic Salary", "Appointment Basic Salary")
    .replace("Allowance Types", "Allowance Types")
    .replace("Allowance Amounts", "Allowance Amounts")
    .replace("CONVEYANCE", "Conveyance Allowance")
    .replace("ATTENDANCE", "Attendance Allowance")
    .replace("NIGHT_SHIFT", "Night Shift Allowance")
    .replace("LANGUAGE", "Language Allowance")
    .replace("Bank Name", "Bank Name")
    .replace("Bank Account Number", "Bank Account Number")
    .replace("Bank Account Name", "Account Holder Name")
    .replace("Bank Branch", "Bank Branch")
    .replace("Physical Disability", "Physical Disability")
    .replace("Major Illnesses", "Major Illnesses")
    .replace("Employee Id", "Employee ID")
    .replace("Employment Type", "Employment Type")
    .replace("Commencement Date", "Commencement Date")
    .replace("Designation", "Designation")
    .replace("Country Of Company", "Country of Company");

};

// Check if a field is empty
const isEmptyField = (value: any): boolean => {
  if (value === null || value === undefined) {
    return true;
  }

  if (typeof value === "string") {
    return value.trim() === "";
  }

  if (typeof value === "number") {
    return value === 0;
  }

  if (Array.isArray(value)) {
    return value.length === 0;
  }

  if (typeof value === "object") {
    // Special handling for File objects
    if (value instanceof File) {
      return false; // File object exists
    }
    return Object.keys(value).length === 0;
  }

  return false;
};

export const validateDateOfBirth = (
  value: string,
): { isValid: boolean; error?: string } => {
  const match =
    /^(\d{4})-(\d{2})-(\d{2})(?:T\d{2}:\d{2}:\d{2}(?:\.\d+)?(?:Z|[+-]\d{2}:\d{2}))?$/.exec(
      value,
    );
  if (!match) {
    return { isValid: false, error: "Invalid date format" };
  }

  const [, yearText, monthText, dayText] = match;
  const year = Number(yearText);
  const month = Number(monthText);
  const day = Number(dayText);
  const birthDate = new Date(year, month - 1, day);
  const today = new Date();

  if (birthDate > today) {
    return { isValid: false, error: "Date of birth cannot be in the future" };
  }

  let age = today.getFullYear() - year;
  if (
    today.getMonth() < month - 1 ||
    (today.getMonth() === month - 1 && today.getDate() < day)
  ) {
    age--;
  }

  if (age < 18) {
    return { isValid: false, error: "Must be at least 18 years old" };
  }

  if (
    year <= 1900 ||
    birthDate.getFullYear() !== year ||
    birthDate.getMonth() !== month - 1 ||
    birthDate.getDate() !== day ||
    age >= 100
  ) {
    return { isValid: false, error: "Please enter a valid date of birth" };
  }

  return { isValid: true };
};

// Validate personal info step with passport
export const validatePersonalInfo = (
  data: Partial<any>
): { isValid: boolean; missingFields: string[] } => {
  const missingFields: string[] = [];

  // Check all required personal fields
  const requiredFields = REQUIRED_FIELDS_BY_STEP.personal;

  requiredFields.forEach((field) => {
    const value = data[field];

    // Special handling for religion field
    if (field === "religion" && data.religion === "OTHER") {
      if (isEmptyField(data.otherReligion)) {
        missingFields.push("Religion (Other)");
      }
      return;
    }

    // Province is optional for expats
    if (field === "province" && data.employeeType === "Expat") {
      return;
    }

    // Special handling for NIC/Passport based on employee type
    if (field === "nicPassportSelection" && data.employeeType === "Expat") {
      // For expats, this should be 'passport'
      if (data.nicPassportSelection !== "passport") {
        missingFields.push("Document Type (must be Passport for expatriates)");
      }
      return;
    }

    if (field === "gender") {
      if (isEmptyField(value)) {
        missingFields.push("Gender");
      } else {
        const validGenders = ["male", "female", "other"];
        const valueLower = String(value).toLowerCase().trim();

        if (!validGenders.includes(valueLower)) {
          missingFields.push("Gender (Invalid selection)");
        }
      }
      return;
    }

    if (field === "dateOfBirth" && !isEmptyField(value)) {
      const validation = validateDateOfBirth(String(value));
      if (!validation.isValid) {
        missingFields.push(`Date of Birth (${validation.error})`);
      }
      return;
    }

    if (field === "permanentAddress" || field === "residentialAddress") {
      const missingSubFields = getMissingAddressSubFields(
        typeof value === "string" ? value : "",
      );
      if (missingSubFields.length > 0) {
        const subLabels = missingSubFields
          .map((sub) => ADDRESS_SUBFIELD_LABELS[sub])
          .join(", ");
        missingFields.push(`${formatFieldName(field)} (${subLabels})`);
      }
      return;
    }

    // Check if field is empty
    if (isEmptyField(value)) {
      missingFields.push(formatFieldName(field));
    }
  });

  // TIN number is optional for all candidates

  return {
    isValid: missingFields.length === 0,
    missingFields,
  };
};

// Validate skills step
export const validateSkillsStep = (
  data: Partial<EmployeeOnboardingForm>
): { isValid: boolean; missingFields: string[] } => {
  const missingFields: string[] = [];

  // Education is optional - only validate if entries exist
  if (data.educations && data.educations.length > 0) {
    // Validate each education entry only if it exists
    data.educations.forEach((edu, index) => {
      const educationNumber = index + 1;

      // If any education field is filled, validate all required fields
      const hasAnyEducationData =
        edu?.educationType?.trim() ||
        edu?.institution?.trim() ||
        edu?.yearFrom?.trim() ||
        edu?.yearTo?.trim();

      if (hasAnyEducationData) {
        // Check educationType (required if any education data exists)
        if (!edu?.educationType?.trim()) {
          missingFields.push(`Education ${educationNumber}: Education Level`);
        }

        // Check institution (required if any education data exists)
        if (!edu?.institution?.trim()) {
          missingFields.push(`Education ${educationNumber}: Institution Name`);
        } else if (edu.institution.trim().length < 2) {
          missingFields.push(
            `Education ${educationNumber}: Institution Name (at least 2 characters)`
          );
        }

        // Check yearFrom (required if any education data exists)
        if (!edu?.yearFrom?.trim()) {
          missingFields.push(`Education ${educationNumber}: Start Date`);
        } else {
          // Validate date format
          const fromDate = new Date(edu.yearFrom);
          if (isNaN(fromDate.getTime())) {
            missingFields.push(
              `Education ${educationNumber}: Invalid Start Date format`
            );
          } else {
            const currentYear = new Date().getFullYear();
            const year = fromDate.getFullYear();
            if (year < 1950 || year > currentYear + 5) {
              missingFields.push(
                `Education ${educationNumber}: Start Date year must be between 1950 and ${currentYear + 5
                }`
              );
            }
          }
        }

        // Check yearTo (required if any education data exists)
        if (!edu?.yearTo?.trim()) {
          missingFields.push(`Education ${educationNumber}: End Date`);
        } else {
          // Validate date format
          const toDate = new Date(edu.yearTo);
          if (isNaN(toDate.getTime())) {
            missingFields.push(
              `Education ${educationNumber}: Invalid End Date format`
            );
          } else {
            const currentYear = new Date().getFullYear();
            const year = toDate.getFullYear();
            if (year < 1950 || year > currentYear + 10) {
              missingFields.push(
                `Education ${educationNumber}: End Date year must be between 1950 and ${currentYear + 10
                }`
              );
            }
          }
        }

        // Validate date sequence if both dates exist
        if (edu?.yearFrom?.trim() && edu?.yearTo?.trim()) {
          const fromDate = new Date(edu.yearFrom);
          const toDate = new Date(edu.yearTo);

          if (!isNaN(fromDate.getTime()) && !isNaN(toDate.getTime())) {
            if (fromDate > toDate) {
              missingFields.push(
                `Education ${educationNumber}: Start Date must be before End Date`
              );
            }
          }
        }
      }
      // If no education data exists, skip validation for this entry
    });
  }

  // Validate language skills if provided (optional but if added, all fields must be filled)
  if (data.languageSkills && data.languageSkills.length > 0) {
    data.languageSkills.forEach((lang, index) => {
      const languageNumber = index + 1;

      // If any language field is filled, validate all fields
      const hasAnyLanguageData =
        lang?.language?.trim() ||
        lang?.speak?.trim() ||
        lang?.read?.trim() ||
        lang?.write?.trim();

      if (hasAnyLanguageData) {
        if (!lang?.language?.trim()) {
          missingFields.push(`Language ${languageNumber}: Language`);
        }

        if (!lang?.speak?.trim()) {
          missingFields.push(
            `Language ${languageNumber}: Speaking Proficiency`
          );
        }

        if (!lang?.read?.trim()) {
          missingFields.push(`Language ${languageNumber}: Reading Proficiency`);
        }

        if (!lang?.write?.trim()) {
          missingFields.push(`Language ${languageNumber}: Writing Proficiency`);
        }
      }
    });
  }

  // Validate computer skills if provided (optional but if added, all fields must be filled)
  if (data.computerSkills && data.computerSkills.length > 0) {
    data.computerSkills.forEach((skill, index) => {
      const skillNumber = index + 1;

      // If any computer skill field is filled, validate all fields
      const hasAnySkillData =
        skill?.skillName?.trim() || skill?.proficiency?.trim();

      if (hasAnySkillData) {
        if (!skill?.skillName?.trim()) {
          missingFields.push(`Computer Skill ${skillNumber}: Skill Name`);
        } else if (skill.skillName.trim().length < 1) {
          missingFields.push(
            `Computer Skill ${skillNumber}: Skill Name (at least 1 characters)`
          );
        }

        if (!skill?.proficiency?.trim()) {
          missingFields.push(
            `Computer Skill ${skillNumber}: Proficiency Level`
          );
        }
      }
    });
  }

  return {
    isValid: missingFields.length === 0,
    missingFields,
  };
};

// Validate employment step
export const validateEmploymentStep = (
  data: Partial<EmployeeOnboardingForm>
): { isValid: boolean; missingFields: string[] } => {
  const missingFields: string[] = [];

  // Check core employment fields from REQUIRED_FIELDS_BY_STEP.employment
  const requiredFields = REQUIRED_FIELDS_BY_STEP.employment;

  requiredFields.forEach((field) => {
    const value = data[field as keyof EmployeeOnboardingForm];
    if (isEmptyField(value)) {
      missingFields.push(formatFieldName(field));
    }
  });

  // Organizational details validation - ALL REQUIRED
  if (isEmptyField(data.divisionCode)) {
    missingFields.push("Division Code");
  }

  if (isEmptyField(data.subdivisionCode)) {
    missingFields.push("Subdivision Code");
  }

  if (isEmptyField(data.grade)) {
    missingFields.push("Grade");
  } else if (String(data.grade).trim().length < 1) {
    missingFields.push("Grade (must be at least 1 characters)");
  }

  // if (isEmptyField((data as any).workEmail)) {
  //   missingFields.push("Work Email");
  // } else {
  //   const emailRegex = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
  //   if (!emailRegex.test(((data as any).workEmail as string) || "")) {
  //     missingFields.push("Work Email (invalid format)");
  //   }
  // }

  // Position validation
  if (isEmptyField((data as any).positionAppliedFor)) {
    missingFields.push("Position Applied For");
  } else if (String((data as any).positionAppliedFor).trim().length < 2) {
    missingFields.push("Position Applied For (must be at least 2 characters)");
  }

  // Date validation
  if (isEmptyField(data.commencementDate)) {
    missingFields.push("Commencement Date");
  } else {
    const selected = new Date(data.commencementDate as string);

    if (isNaN(selected.getTime())) {
      missingFields.push("Commencement Date (invalid date)");
    } else {
      const today = new Date();

      // remove time from both
      selected.setHours(0, 0, 0, 0);
      today.setHours(0, 0, 0, 0);

      if (selected < today) {
        missingFields.push("Commencement Date (cannot be in the past)");
      }
    }
  }

  // Optional date validation
  if (data.contractEndDate && !isEmptyField(data.contractEndDate)) {
    const endDate = new Date(data.contractEndDate);
    const startDate = new Date(data.commencementDate || "");

    if (isNaN(endDate.getTime())) {
      missingFields.push("Contract End Date (invalid date)");
    } else if (!isNaN(startDate.getTime()) && endDate <= startDate) {
      missingFields.push("Contract End Date (must be after commencement date)");
    }
  }

  // Probation period validation (optional but with constraints)
  if (data.probationPeriod && !isEmptyField(data.probationPeriod)) {
    const probation = Number(data.probationPeriod);
    if (isNaN(probation) || probation < 0) {
      missingFields.push("Probation Period (invalid number)");
    } else if (probation > 365) {
      missingFields.push("Probation Period (cannot exceed 365 days)");
    }
  }

  // Work schedule validation - REQUIRED (supports comma-separated multiple shifts)
  const shiftTimes = String(data.shiftTime ?? "")
    .split(",")
    .map((s) => s.trim())
    .filter(Boolean);
  if (shiftTimes.length === 0) {
    missingFields.push("Shift Time");
  }

  if (isEmptyField(data.workLocation)) {
    missingFields.push("Work Location");
  } else if (String(data.workLocation).trim().length < 2) {
    missingFields.push("Work Location (must be at least 2 characters)");
  }

  // Validate marital status based fields
  if (
    data.maritalStatus === "Married" &&
    isEmptyField((data as any).spouseName)
  ) {
    missingFields.push("Spouse Name (required when married)");
  }

  // Validate email uniqueness
  if (
    (data as any).personalEmail &&
    (data as any).workEmail &&
    (data as any).personalEmail.toLowerCase() ===
    (data as any).workEmail.toLowerCase()
  ) {
    missingFields.push("Personal and Work emails cannot be the same");
  }

  return {
    isValid: missingFields.length === 0,
    missingFields,
  };
};

// Define required fields for each section in OtherInfo
export const REQUIRED_OTHER_INFO_FIELDS = {
  personalReferences: [
    "name",
    "designation",
    "contactNo",
    "emailAddress"
  ],
  emergencyContacts: [
    "name",
    "relationship",
    "address",
    "mobile"
  ],
  previousEmployments: [
    "companyName",
    "employmentPeriod",
    "reasonOfLeaving"
  ]
};

// Validate Personal References
export const validatePersonalReferences = (
  references: any[]
): { isValid: boolean; missingFields: string[] } => {
  const missingFields: string[] = [];

  if (references.length === 0) {
    return { isValid: true, missingFields: [] }; // Empty array is valid (optional section)
  }

  references.forEach((ref, index) => {
    const refNumber = index + 1;
    let hasAnyData = false;

    // Check if user has started filling this reference
    if (
      ref.name?.trim() ||
      ref.designation?.trim() ||
      ref.contactNo?.trim() ||
      ref.emailAddress?.trim()
    ) {
      hasAnyData = true;
    }

    if (hasAnyData) {
      // Validate all required fields
      REQUIRED_OTHER_INFO_FIELDS.personalReferences.forEach((field) => {
        const value = ref[field as keyof typeof ref];
        if (!value || (typeof value === "string" && value.trim() === "")) {
          const fieldName = field
            .replace(/([A-Z])/g, " $1")
            .replace(/^./, (str) => str.toUpperCase())
            .replace("Contact No", "Contact Number");
          missingFields.push(`Personal Reference #${refNumber}: ${fieldName}`);
        }
      });

      // Validate email format
      if (ref.emailAddress?.trim()) {
        const emailRegex = /^[A-Z0-9._%+-]+@[A-Z0-9.-]+\.[A-Z]{2,}$/i;
        if (!emailRegex.test(ref.emailAddress.trim())) {
          missingFields.push(`Personal Reference #${refNumber}: Invalid Email Address`);
        }
      }
    }
  });

  return {
    isValid: missingFields.length === 0,
    missingFields
  };
};

// Validate Emergency Contacts
export const validateEmergencyContacts = (
  contacts: any[]
): { isValid: boolean; missingFields: string[] } => {
  const missingFields: string[] = [];

  if (contacts.length === 0) {
    return { isValid: true, missingFields: [] }; // Empty array is valid (optional section)
  }

  contacts.forEach((contact, index) => {
    const contactNumber = index + 1;
    let hasAnyData = false;

    // Check if user has started filling this contact
    if (
      contact.name?.trim() ||
      contact.relationship?.trim() ||
      contact.address?.trim() ||
      contact.mobile?.trim() ||
      contact.email?.trim()
    ) {
      hasAnyData = true;
    }

    if (hasAnyData) {
      // Validate all required fields
      REQUIRED_OTHER_INFO_FIELDS.emergencyContacts.forEach((field) => {
        const value = contact[field as keyof typeof contact];
        if (!value || (typeof value === "string" && value.trim() === "")) {
          const fieldName = field
            .replace(/([A-Z])/g, " $1")
            .replace(/^./, (str) => str.toUpperCase());
          missingFields.push(`Emergency Contact #${contactNumber}: ${fieldName}`);
        }
      });

      // Validate email format if provided
      if (contact.email?.trim()) {
        const emailRegex = /^[A-Z0-9._%+-]+@[A-Z0-9.-]+\.[A-Z]{2,}$/i;
        if (!emailRegex.test(contact.email.trim())) {
          missingFields.push(`Emergency Contact #${contactNumber}: Invalid Email Address`);
        }
      }
    }
  });

  return {
    isValid: missingFields.length === 0,
    missingFields
  };
};

// Validate Previous Employments
export const validatePreviousEmployments = (
  employments: any[]
): { isValid: boolean; missingFields: string[] } => {
  const missingFields: string[] = [];

  if (employments.length === 0) {
    return { isValid: true, missingFields: [] }; // Empty array is valid (optional section)
  }

  employments.forEach((employment, index) => {
    const employmentNumber = index + 1;
    let hasAnyData = false;

    // Check if user has started filling this employment
    if (
      employment.companyName?.trim() ||
      employment.employmentPeriod?.trim() ||
      employment.reasonOfLeaving?.trim()
    ) {
      hasAnyData = true;
    }

    if (hasAnyData) {
      // Validate all required fields
      REQUIRED_OTHER_INFO_FIELDS.previousEmployments.forEach((field) => {
        const value = employment[field as keyof typeof employment];
        if (!value || (typeof value === "string" && value.trim() === "")) {
          const fieldName = field
            .replace(/([A-Z])/g, " $1")
            .replace(/^./, (str) => str.toUpperCase())
            .replace("Company Name", "Company Name")
            .replace("Employment Period", "Employment Period")
            .replace("Reason Of Leaving", "Reason for Leaving");
          missingFields.push(`Previous Employment #${employmentNumber}: ${fieldName}`);
        }
      });
    }
  });

  return {
    isValid: missingFields.length === 0,
    missingFields
  };
};



// Validate visa step for expat - COMPLETE validation for all required fields
export const validateVisaStep = (
  visaData: any[]
): { isValid: boolean; missingFields: string[] } => {
  const missingFields: string[] = [];

  if (!visaData || visaData.length === 0) {
    missingFields.push("At least one visa applicant is required");
    return { isValid: false, missingFields };
  }

  // Check each family member
  visaData.forEach((member, index) => {
    const memberType =
      member.relationWithCandidate === "SELF"
        ? "Main Applicant"
        : `Family Member ${index + 1} (${getRelationDisplayName(member.relationWithCandidate)})`;

    // 1. REQUIRED VISA FIELDS (passport identification)
    REQUIRED_VISA_FIELDS.forEach((field) => {
      const value = member[field as keyof any];

      if (field === "applicantHeight") {
        if (value === undefined || value === null || value <= 0) {
          missingFields.push(`${memberType}: Applicant Height`);
        }
      } else if (field === "departureCountry") {
        // More explicit validation with logging
        if (value === undefined) {
          // console.log(`Departure country is undefined for ${memberType}`);
          missingFields.push(`${memberType}: Departure Country Required`);
        } else if (value === null) {
          // console.log(`Departure country is null for ${memberType}`);
          missingFields.push(`${memberType}:Departure Country Required`);
        } else if (value === "") {
          // console.log(`Departure country is empty string for ${memberType}`);
          missingFields.push(`${memberType}: Departure Country Required`);
        } else if (typeof value !== "string") {
          // console.log(`Departure country is not a string for ${memberType}:`, value);
          missingFields.push(`${memberType}: Departure Country Required`);
        } else if (value.trim() === "") {
          // console.log(`Departure country is whitespace for ${memberType}`);
          missingFields.push(`${memberType}: Departure Country Required`);
        }
      } else if (isEmptyField(value)) {
        const fieldName = formatFieldName(field);
        missingFields.push(`${memberType}: ${fieldName}`);
      }
    });

    // 2. Entry Type (required)
    if (!member.entryType || isEmptyField(member.entryType) || member.entryType === "NONE") {
      missingFields.push(`${memberType}: Entry Type`);
    } else {
      const validEntryTypes = ["LE", "ENTRY_VISA", "POEA"];
      if (!validEntryTypes.includes(member.entryType)) {
        missingFields.push(`${memberType}: Invalid Entry Type`);
      }

      // 3. Entry Type Specific Fields
      if (member.entryType === "LE") {
        if (!member.landingEndorsementType || isEmptyField(member.landingEndorsementType)) {
          missingFields.push(`${memberType}: Landing Endorsement Type`);
        }
      }
      // No additional fields for ENTRY_VISA or POEA
    }

    // 4. Naturalization fields - CONDITIONAL VALIDATION
    // Check if any naturalization field has data
    const hasNaturalizationData =
      !isEmptyField(member.naturalizationDate) ||
      !isEmptyField(member.naturalizationPlace) ||
      !isEmptyField(member.formerNationality);

    if (hasNaturalizationData) {
      // If any naturalization field is filled, ALL three become required
      if (isEmptyField(member.naturalizationDate)) {
        missingFields.push(`${memberType}: Naturalization Date`);
      } else {
        const date = new Date(member.naturalizationDate);
        if (isNaN(date.getTime())) {
          missingFields.push(`${memberType}: Invalid Naturalization Date`);
        }
      }

      if (isEmptyField(member.naturalizationPlace)) {
        missingFields.push(`${memberType}: Naturalization Place`);
      } else if (member.naturalizationPlace.trim().length < 2) {
        missingFields.push(`${memberType}: Naturalization Place (at least 2 characters)`);
      }

      if (isEmptyField(member.formerNationality)) {
        missingFields.push(`${memberType}: Former Nationality`);
      } else if (member.formerNationality.trim().length < 2) {
        missingFields.push(`${memberType}: Former Nationality (at least 2 characters)`);
      }
    }
    // If no naturalization data, skip validation - it's optional

    // 5. Date validations
    if (member.passportDateIssued) {
      const issuedDate = new Date(member.passportDateIssued);
      if (isNaN(issuedDate.getTime())) {
        missingFields.push(`${memberType}: Invalid Passport Issue Date`);
      }
    }



    if (member.passportDateExpiry) {
      const expiryDate = new Date(member.passportDateExpiry);
      if (isNaN(expiryDate.getTime())) {
        missingFields.push(`${memberType}: Invalid Passport Expiry Date`);
      }

      if (
        member.passportDateIssued &&
        !isNaN(new Date(member.passportDateIssued).getTime())
      ) {
        const issueDate = new Date(member.passportDateIssued);
        if (expiryDate <= issueDate) {
          missingFields.push(
            `${memberType}: Passport Expiry Date must be after Issue Date`
          );
        }
      }
    }

    // 6. Validate previous passports (if any are partially filled)
    if (member.previousPassports && Array.isArray(member.previousPassports)) {
      member.previousPassports.forEach((passport: any, passportIndex: number) => {
        // Check if this passport entry has any data
        const hasAnyData =
          passport.passportNumber?.trim() ||
          passport.dateIssued?.trim() ||
          passport.dateExpiry?.trim() ||
          passport.placeIssued?.trim();

        if (hasAnyData) {
          // If any data exists, all fields become required
          if (!passport.passportNumber?.trim()) {
            missingFields.push(
              `${memberType}: Previous Passport ${passportIndex + 1}: Passport Number`
            );
          }
          if (!passport.dateIssued?.trim()) {
            missingFields.push(
              `${memberType}: Previous Passport ${passportIndex + 1}: Date Issued`
            );
          }
          if (!passport.dateExpiry?.trim()) {
            missingFields.push(
              `${memberType}: Previous Passport ${passportIndex + 1}: Date Expiry`
            );
          }
          if (!passport.placeIssued?.trim()) {
            missingFields.push(
              `${memberType}: Previous Passport ${passportIndex + 1}: Place Issued`
            );
          }

          // Validate date order if both dates exist
          if (passport.dateIssued && passport.dateExpiry) {
            const issuedDate = new Date(passport.dateIssued);
            const expiryDate = new Date(passport.dateExpiry);

            if (!isNaN(issuedDate.getTime()) && !isNaN(expiryDate.getTime())) {
              if (expiryDate <= issuedDate) {
                missingFields.push(
                  `${memberType}: Previous Passport ${passportIndex + 1}: Expiry Date must be after Issue Date`
                );
              }
            }
          }
        }
      });
    }

    // 7. Validate previous residence visas (if any are partially filled)
    if (member.previousResidenceVisas && Array.isArray(member.previousResidenceVisas)) {
      member.previousResidenceVisas.forEach((visa: any, visaIndex: number) => {
        // Check if this visa entry has any data
        const hasAnyData =
          visa.visaNumber?.trim() ||
          visa.issuedDate?.trim() ||
          visa.expiryDate?.trim();

        if (hasAnyData) {
          // If any data exists, all fields become required
          if (!visa.visaNumber?.trim()) {
            missingFields.push(
              `${memberType}: Previous Visa ${visaIndex + 1}: Visa Number`
            );
          }
          if (!visa.issuedDate?.trim()) {
            missingFields.push(
              `${memberType}: Previous Visa ${visaIndex + 1}: Issued Date`
            );
          }
          if (!visa.expiryDate?.trim()) {
            missingFields.push(
              `${memberType}: Previous Visa ${visaIndex + 1}: Expiry Date`
            );
          }

          // Validate date order if both dates exist
          if (visa.issuedDate && visa.expiryDate) {
            const issuedDate = new Date(visa.issuedDate);
            const expiryDate = new Date(visa.expiryDate);

            if (!isNaN(issuedDate.getTime()) && !isNaN(expiryDate.getTime())) {
              if (expiryDate <= issuedDate) {
                missingFields.push(
                  `${memberType}: Previous Visa ${visaIndex + 1}: Expiry Date must be after Issue Date`
                );
              }
            }
          }
        }
      });
    }

    // 8. Validate relation field
    if (!member.relationWithCandidate || isEmptyField(member.relationWithCandidate)) {
      missingFields.push(`${memberType}: Relationship to Candidate`);
    } else {
      const validRelations = ["SELF", "SPOUSE", "CHILDREN", "DEPENDENT"];
      if (!validRelations.includes(member.relationWithCandidate)) {
        missingFields.push(`${memberType}: Invalid Relationship`);
      }
    }
  });

  return {
    isValid: missingFields.length === 0,
    missingFields,
  };
};

// Helper function to get relation display name
const getRelationDisplayName = (relation: string): string => {
  switch (relation) {
    case "SELF":
      return "Self";
    case "SPOUSE":
      return "Spouse";
    case "CHILDREN":
      return "Children";
    case "DEPENDENT":
      return "Dependent";
    default:
      return relation || "Unknown";
  }
};


// Validate compensation step - ONLY Appointment Basic Salary REQUIRED
export const validateCompensationStep = (
  data: Partial<EmployeeOnboardingForm>
): { isValid: boolean; missingFields: string[] } => {
  const missingFields: string[] = [];

  // Check only Appointment Basic Salary from REQUIRED_FIELDS_BY_STEP.compensation
  const requiredFields = REQUIRED_FIELDS_BY_STEP.compensation;

  requiredFields.forEach((field) => {
    const value = data[field as keyof EmployeeOnboardingForm];
    if (isEmptyField(value)) {
      missingFields.push(formatFieldName(field));
    }
  });



  // Optional fields validation - only if they exist
  if (data.basicSalary && typeof data.basicSalary === "string") {
    const cleanSalary = data.basicSalary.replace(/,/g, "");
    const salaryNum = Number(cleanSalary);

    if (isNaN(salaryNum)) {
      missingFields.push("Basic Salary (Invalid number)");
    } else if (salaryNum <= 0) {
      missingFields.push("Basic Salary (Must be greater than 0)");
    } else if (salaryNum > 1000000000) {
      missingFields.push("Basic Salary (Amount too large)");
    }


  }

  // EPF/ETF Deduction validation - optional
  if (data.epfEtfDeduction && typeof data.epfEtfDeduction === "string") {
    const cleanDeduction = data.epfEtfDeduction.replace(/,/g, "");
    const deductionNum = Number(cleanDeduction);

    if (isNaN(deductionNum)) {
      missingFields.push("EPF/ETF Deduction (Invalid number)");
    } else if (deductionNum < 0) {
      missingFields.push("EPF/ETF Deduction (Cannot be negative)");
    } else if (deductionNum > 1000000000) {
      missingFields.push("EPF/ETF Deduction (Amount too large)");
    }
  }

  // Allowance amounts validation - optional, only if they exist
  if (data.allowanceAmounts) {
    if (data.allowanceAmounts.CONVEYANCE) {
      const cleanAmount = data.allowanceAmounts.CONVEYANCE.replace(/,/g, "");
      const amountNum = Number(cleanAmount);
      if (isNaN(amountNum)) {
        missingFields.push("Conveyance Allowance (Invalid number)");
      } else if (amountNum < 0) {
        missingFields.push("Conveyance Allowance (Cannot be negative)");
      } else if (amountNum > 1000000000) {
        missingFields.push("Conveyance Allowance (Amount too large)");
      }
    }

    if (data.allowanceAmounts.ATTENDANCE) {
      const cleanAmount = data.allowanceAmounts.ATTENDANCE.replace(/,/g, "");
      const amountNum = Number(cleanAmount);
      if (isNaN(amountNum)) {
        missingFields.push("Attendance Allowance (Invalid number)");
      } else if (amountNum < 0) {
        missingFields.push("Attendance Allowance (Cannot be negative)");
      } else if (amountNum > 1000000000) {
        missingFields.push("Attendance Allowance (Amount too large)");
      }
    }

    if (data.allowanceAmounts.NIGHT_SHIFT) {
      const cleanAmount = data.allowanceAmounts.NIGHT_SHIFT.replace(/,/g, "");
      const amountNum = Number(cleanAmount);
      if (isNaN(amountNum)) {
        missingFields.push("Night Shift Allowance (Invalid number)");
      } else if (amountNum < 0) {
        missingFields.push("Night Shift Allowance (Cannot be negative)");
      } else if (amountNum > 1000000000) {
        missingFields.push("Night Shift Allowance (Amount too large)");
      }
    }

    if (data.allowanceAmounts.LANGUAGE) {
      const cleanAmount = data.allowanceAmounts.LANGUAGE.replace(/,/g, "");
      const amountNum = Number(cleanAmount);
      if (isNaN(amountNum)) {
        missingFields.push("Language Allowance (Invalid number)");
      } else if (amountNum < 0) {
        missingFields.push("Language Allowance (Cannot be negative)");
      } else if (amountNum > 1000000000) {
        missingFields.push("Language Allowance (Amount too large)");
      }
    }
  }

  // Currency Type validation - optional
  if (data.currencyType) {
    const validCurrencies = ["USD", "LKR", "EUR"];
    if (!validCurrencies.includes(data.currencyType)) {
      missingFields.push("Currency Type (Invalid selection)");
    }
  }

  // Bank Account Number format validation - optional
  if (data.bankAccountNumber && typeof data.bankAccountNumber === "string") {
    const accountRegex = /^[0-9]{8,20}$/;
    if (!accountRegex.test(data.bankAccountNumber.replace(/\s/g, ""))) {
      missingFields.push(
        "Account Number (Invalid format - 8-20 digits required)"
      );
    }
  }

  // Bank Account Holder Name validation - optional
  if (data.bankAccountName && typeof data.bankAccountName === "string") {
    if (data.bankAccountName.trim().length < 2) {
      missingFields.push(
        "Account Holder Name (Too short - minimum 2 characters)"
      );
    } else if (!/^[a-zA-Z\s.'-]+$/.test(data.bankAccountName.trim())) {
      missingFields.push("Account Holder Name (Invalid characters)");
    }
  }

  // Bank Branch validation - optional
  if (data.bankBranch && typeof data.bankBranch === "string") {
    if (data.bankBranch.trim().length < 2) {
      missingFields.push("Bank Branch (Too short - minimum 2 characters)");
    }
  }

  // Bank Name validation - optional
  if (data.bankName && typeof data.bankName === "string") {
    if (data.bankName.trim().length < 2) {
      missingFields.push("Bank Name (Too short - minimum 2 characters)");
    }
  }

  return {
    isValid: missingFields.length === 0,
    missingFields,
  };
};

// Validate health step - SIMPLE validation
export const validateHealthStep = (
  data: Partial<EmployeeOnboardingForm>
): { isValid: boolean; missingFields: string[] } => {
  const missingFields: string[] = [];

  const requiredFields = REQUIRED_FIELDS_BY_STEP.health;

  requiredFields.forEach((field) => {
    const value = data[field as keyof EmployeeOnboardingForm];
    if (isEmptyField(value)) {
      missingFields.push(formatFieldName(field));
    }
  });

  // Conditional validation for disability details
  if (
    data.physicalDisability === "Yes" &&
    isEmptyField(data.physicalDisabilityDetails)
  ) {
    missingFields.push("Disability Details");
  }

  // Check major illnesses details if major illnesses is selected
  if (
    data.majorIllnesses === "Yes" &&
    isEmptyField(data.majorIllnessesDetails)
  ) {
    missingFields.push("Illness Details");
  }

  // Validate that radio button values are valid
  if (
    data.physicalDisability &&
    !["Yes", "No"].includes(data.physicalDisability)
  ) {
    missingFields.push("Physical Disability (Invalid value)");
  }

  if (data.majorIllnesses && !["Yes", "No"].includes(data.majorIllnesses)) {
    missingFields.push("Major Illness (Invalid value)");
  }

  return {
    isValid: missingFields.length === 0,
    missingFields,
  };
};

// Validate documents step
// Validate documents step
// Validate documents step
export const validateDocumentsStep = (
  documents: any[],
  employeeType: string,
  relationWithCandidate?: string
): { isValid: boolean; missingFields: string[] } => {
  const missingFields: string[] = [];

  const isExpat = employeeType === "Expat";

  // ========== SELF VALIDATION ==========
  if (relationWithCandidate === "SELF") {
    if (isExpat) {
      // SELF (Expat): Passport, Passport Pages are REQUIRED
      const hasPassport = documents.some((d) => d.documentType === "PASSPORT");
      const hasPassportPages = documents.some((d) => d.documentType === "PASSPORT_PAGES");
      if (!hasPassport) missingFields.push("Self (Expat): Passport Copy");
      if (!hasPassportPages) missingFields.push("Self (Expat): Passport Pages");

      // Note: Profile Photo is validated separately in the component
    } else {
      // SELF (Local): NIC/Passport and CV are REQUIRED
      const hasNIC = documents.some((d) => d.documentType === "NIC");
      const hasPassport = documents.some((d) => d.documentType === "PASSPORT");
      const hasCV = documents.some((d) => d.documentType === "CV");

      if (!hasNIC && !hasPassport) {
        missingFields.push("Self (Local): NIC OR Passport is required");
      }
      if (!hasCV) missingFields.push("Self (Local): CV is required");

      // Note: Profile Photo is validated separately in the component
    }
  }

  // ========== SPOUSE VALIDATION ==========
  else if (relationWithCandidate === "SPOUSE") {
    if (isExpat) {
      // SPOUSE (Expat): Marriage Certificate, Passport Spouse, Passport Spouse Pages are REQUIRED
      const hasMarriageCert = documents.some((d) => d.documentType === "MARRIAGE_CERTIFICATE");
      const hasPassportSpouse = documents.some((d) => d.documentType === "PASSPORT_SPOUSE");
      const hasPassportSpousePages = documents.some((d) => d.documentType === "PASSPORT_SPOUSE_PAGES");

      if (!hasMarriageCert) missingFields.push("Spouse (Expat): Marriage Certificate");
      if (!hasPassportSpouse) missingFields.push("Spouse (Expat): Passport Spouse");
      if (!hasPassportSpousePages) missingFields.push("Spouse (Expat): Passport Spouse Pages");
    } else {
      // SPOUSE (Local): Marriage Certificate, Passport Spouse are REQUIRED
      const hasMarriageCert = documents.some((d) => d.documentType === "MARRIAGE_CERTIFICATE");
      const hasPassportSpouse = documents.some((d) => d.documentType === "PASSPORT_SPOUSE");

      if (!hasMarriageCert) missingFields.push("Spouse (Local): Marriage Certificate");
      if (!hasPassportSpouse) missingFields.push("Spouse (Local): Passport Wife");
    }
  }

  // ========== CHILDREN VALIDATION ==========
  else if (relationWithCandidate === "CHILDREN") {
    if (isExpat) {
      // CHILDREN (Expat): Birth Certificate, Passport Child, Passport Child Pages are REQUIRED
      const hasBirthCert = documents.some((d) => d.documentType === "BIRTH_CERTIFICATE");
      const hasPassportChild = documents.some((d) => d.documentType === "PASSPORT_CHILD");
      const hasPassportChildPages = documents.some((d) => d.documentType === "PASSPORT_CHILD_PAGES");

      if (!hasBirthCert) missingFields.push("Child (Expat): Birth Certificate");
      if (!hasPassportChild) missingFields.push("Child (Expat): Passport Child");
      if (!hasPassportChildPages) missingFields.push("Child (Expat): Passport Child Pages");
    } else {
      // CHILDREN (Local): Birth Certificate, Passport Child are REQUIRED
      const hasBirthCert = documents.some((d) => d.documentType === "BIRTH_CERTIFICATE");
      const hasPassportChild = documents.some((d) => d.documentType === "PASSPORT_CHILD");

      if (!hasBirthCert) missingFields.push("Child (Local): Birth Certificate");
      if (!hasPassportChild) missingFields.push("Child (Local): Passport Child");
    }
  }

  // ========== DEPENDENT VALIDATION ==========
  else if (relationWithCandidate === "DEPENDENT") {
    if (isExpat) {
      // DEPENDENT (Expat): Affidavit, Passport Dependent, Passport Dependent Pages are REQUIRED
      const hasAffidavit = documents.some((d) => d.documentType === "AFFIDAVIT");
      const hasPassportDependent = documents.some((d) => d.documentType === "PASSPORT_DEPENDENT");
      const hasPassportDependentPages = documents.some((d) => d.documentType === "PASSPORT_DEPENDENT_PAGES");

      if (!hasAffidavit) missingFields.push("Dependent (Expat): Affidavit");
      if (!hasPassportDependent) missingFields.push("Dependent (Expat): Passport Dependent");
      if (!hasPassportDependentPages) missingFields.push("Dependent (Expat): Passport Dependent Pages");
    } else {
      // DEPENDENT (Local): Affidavit, Passport Dependent are REQUIRED
      const hasAffidavit = documents.some((d) => d.documentType === "AFFIDAVIT");
      const hasPassportDependent = documents.some((d) => d.documentType === "PASSPORT_DEPENDENT");

      if (!hasAffidavit) missingFields.push("Dependent (Local): Affidavit");
      if (!hasPassportDependent) missingFields.push("Dependent (Local): Passport Dependent");
    }
  }

  // ========== UNKNOWN RELATION ==========
  else {
    // Fallback validation for unknown relation
    if (documents.length === 0) {
      missingFields.push("At least one document is required");
    }
  }

  // console.log("Document validation result:", {
  //   relation: relationWithCandidate,
  //   employeeType,
  //   documents: documents.map((d) => d.documentType),
  //   missingFields,
  //   isValid: missingFields.length === 0,
  // });

  return {
    isValid: missingFields.length === 0,
    missingFields,
  };
};


// Main validation function for each step
export const validateStep = (
  step: string,
  data: Partial<EmployeeOnboardingForm>,
  visaData?: any[],
  documents?: any[],
  employeeType?: string,
  relationWithCandidate?: string,
  personalReferences?: any[],
  emergencyContacts?: any[],
  previousEmployments?: any[]
): { isValid: boolean; missingFields: string[] } => {

  // For employment step, validate both main employment fields AND OtherInfo sections
  if (step === "employment") {
    const missingFields: string[] = [];
    const isExpat = employeeType === "Expat" || data.employeeType === "Expat";

    // 1. Validate main employment fields
    const employmentValidation = validateEmploymentStep(data);
    missingFields.push(...employmentValidation.missingFields);

    // 2. Validate Personal References (for candidates only; not collected for expats in Division ER)
    if (personalReferences && !isExpat) {
      const refValidation = validatePersonalReferences(personalReferences);
      if (!refValidation.isValid) {
        missingFields.push(...refValidation.missingFields);
      }
    }

    // 3. Validate Emergency Contacts (for candidates only; not collected for expats in Division ER)
    if (emergencyContacts && !isExpat) {
      const contactValidation = validateEmergencyContacts(emergencyContacts);
      if (!contactValidation.isValid) {
        missingFields.push(...contactValidation.missingFields);
      }
    }

    // 4. Validate Previous Employments (for candidates only; not collected for expats in Division ER)
    if (previousEmployments && !isExpat) {
      const prevEmploymentValidation = validatePreviousEmployments(previousEmployments);
      if (!prevEmploymentValidation.isValid) {
        missingFields.push(...prevEmploymentValidation.missingFields);
      }
    }

    return {
      isValid: missingFields.length === 0,
      missingFields
    };
  }

  // For other steps, use existing validations
  switch (step) {
    case "personal":
      return validatePersonalInfo(data);
    case "skills":
      return validateSkillsStep(data);
    case "visa":
      return validateVisaStep(visaData || []);
    case "compensation":
      return validateCompensationStep(data);
    case "documents":
      return validateDocumentsStep(
        documents || [],
        employeeType || "Local",
        relationWithCandidate // ✅ Make sure this is passed correctly
      );
    case "health":
      return validateHealthStep(data);
    default:
      return { isValid: true, missingFields: [] };
  }
};