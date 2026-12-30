import { z } from "zod";
import {
  AllowanceTypeEnum,
  DateOfBirth,
  GenderEnum,
  RelationWithCandidate,
  VariablePayTypeEnum,
} from "./candidate.schema";
import { isValidProbationDays, isContractEndDateWithinMax } from "../../../utils/validator";

/* ==================== ENUMS ==================== */

const GenderSchema = z.enum(["MALE", "FEMALE", "OTHER"]);
const MaritalStatusSchema = z.enum(["SINGLE", "MARRIED", "DIVORCED"]);
const ReligionSchema = z.enum([
  "BUDDHISM",
  "HINDUISM",
  "ISLAM",
  "CHRISTIANITY",
  "OTHER",
]);
const EmploymentTypeSchema = z.enum([
  "PERMANENT",
  "CONTRACT",
  "TEMPORARY",
  "INTERN",
]);
const ProficiencyLevelSchema = z.enum([
  "EXCELLENT",
  "GOOD",
  "FAIR",
  "POOR",
  "NONE",
]);
const SkillLevelSchema = z.enum(["VERY_GOOD", "GOOD", "FAIR"]);
const LandingEndorsementTypeSchema = z.enum(["FIRST_ISSUANCE", "REAPPLY"]);
const HealthCheckStatusSchema = z.enum([
  "PENDING",
  "COMPLETED",
  "APPROVED",
  "REJECTED",
]);
const ResidenceVisaApplicationTypeSchema = z.enum([
  "FIRST_ISSUANCE",
  "EXTENSION",
]);
const EducationLevelSchema = z.enum([
  "PRIMARY",
  "SECONDARY",
  "ADVANCED_LEVEL",
  "ADVANCE_LEVEL",
  "HIGHER_EDUCATION",
  "HIGHER",
  "PROFESSIONAL",
]);
const EntryTypeSchema = z.enum(["LE", "ENTRY_VISA", "POEA"]);

/* ==================== COMMON HELPERS ==================== */

const EmailSchema = z
  .string()
  .email({ message: "Invalid email format" })
  .max(100, { message: "Email cannot exceed 100 characters" });

const PhoneSchema = z
  .string()
  .min(7, { message: "Phone number must be at least 7 digits" })
  .max(20, { message: "Phone number cannot exceed 20 digits" })
  .regex(/^[0-9+\-\s()]+$/, {
    message:
      "Phone number can only contain numbers, spaces, +, -, and parentheses",
  });

/* ==================== NESTED RELATION UPDATE SCHEMAS ==================== */

const PreviousPassportUpdateSchema = z.object({
  id: z.string().uuid({ message: "Invalid passport ID format" }).optional(),
  passportNumber: z
    .string()
    .min(1, { message: "Passport number is required" })
    .max(50, { message: "Passport number cannot exceed 50 characters" }),
  dateIssued: z.coerce.date({ message: "Invalid issue date" }),
  dateExpiry: z.coerce.date({ message: "Invalid expiry date" }),
  placeIssued: z
    .string()
    .min(1, { message: "Place issued is required" })
    .max(100, { message: "Place issued cannot exceed 100 characters" }),
});

const PreviousResidenceVisaUpdateSchema = z.object({
  id: z.string().uuid({ message: "Invalid visa ID format" }).optional(),
  visaNumber: z
    .string()
    .min(1, { message: "Visa number is required" })
    .max(50, { message: "Visa number cannot exceed 50 characters" }),
  issuedDate: z.coerce.date({ message: "Invalid issue date" }),
  expiryDate: z.coerce.date({ message: "Invalid expiry date" }),
});

const EmploymentVisaReferenceUpdateSchema = z.object({
  countryOfEmployment: z
    .string(),
  visaReferenceNumber: z
    .string()
});

const VisaImmigrationUpdateSchema = z.object({
  id: z
    .string()
    .uuid({ message: "Invalid visa immigration ID format" })
    .optional(),
  relationWithCandidate: RelationWithCandidate.optional(),
  departureCountry: z.string("Departure country is required"),
  // Embassy for the DIE Request Letter (PP-1373): checked against the country on save
  embassyId: z.string().uuid({ message: "Invalid embassy" }).nullable().optional(),
  gender: GenderEnum,
  dateOfBirth: DateOfBirth,
  passportNumber: z
    .string()
    .min(1, { message: "Passport number is required" })
    .max(50, { message: "Passport number cannot exceed 50 characters" }),
  passportPlaceIssued: z
    .string()
    .min(1, { message: "Passport place issued is required" })
    .max(100, {
      message: "Passport place issued cannot exceed 100 characters",
    }),
  passportDateIssued: z.coerce.date({
    message: "Invalid passport issue date",
  }),
  passportDateExpiry: z.coerce.date({
    message: "Invalid passport expiry date",
  }),
  passportNationality: z
    .string()
    .min(1, { message: "Passport nationality is required" })
    .max(50, { message: "Passport nationality cannot exceed 50 characters" }),
  passportFullName: z
    .string()
    .min(1, { message: "Passport full name is required" })
    .max(150, { message: "Passport full name cannot exceed 150 characters" }),
  passportComments: z
    .string()
    .max(500, { message: "Passport comments cannot exceed 500 characters" }).optional(),
  naturalizationDate: z.coerce
    .date({ message: "Invalid naturalization date" })
    .nullable()
    .optional(),
  naturalizationPlace: z
    .string()
    .max(100, { message: "Naturalization place cannot exceed 100 characters" })
    .nullable()
    .optional(),
  formerNationality: z
    .string()
    .max(50, { message: "Former nationality cannot exceed 50 characters" })
    .nullable()
    .optional(),
  applicantHeight: z
    .number()
    .int({ message: "Height must be a whole number" })
    .nullable()
    .optional(),
  identificationMarks: z
    .string()
    .max(200, { message: "Identification marks cannot exceed 200 characters" })
    .nullable()
    .optional(),
  landingEndorsementType: LandingEndorsementTypeSchema.nullable().optional(),
  landingEndorsementIssuedDate: z.coerce
    .date({ message: "Invalid landing endorsement issue date" })
    .nullable()
    .optional(),
  landingEndorsementReissuedDate: z.coerce
    .date({ message: "Invalid landing endorsement reissue date" })
    .nullable()
    .optional(),
  entryVisaIssuedDate: z.coerce
    .date({ message: "Invalid entry visa issue date" })
    .nullable()
    .optional(),
  entryVisaReissuedDate: z.coerce
    .date({ message: "Invalid entry visa reissue date" })
    .nullable()
    .optional(),
  poeaClearanceDate: z.coerce
    .date({ message: "Invalid POEA clearance date" })
    .nullable()
    .optional(),
  arrivalDateToSriLanka: z.coerce
    .date({ message: "Invalid arrival date" })
    .nullable()
    .optional(),
  healthCheckAppointment: z.coerce
    .date({ message: "Invalid health check appointment date" })
    .nullable()
    .optional(),
  healthCheckResultStatus: HealthCheckStatusSchema.nullable().optional(),
  residenceVisaApplicationType:
    ResidenceVisaApplicationTypeSchema.nullable().optional(),
  residenceVisaIssuedDate: z.coerce
    .date({ message: "Invalid residence visa issue date" })
    .nullable()
    .optional(),
  residenceVisaValidityPeriod: z
    .string()
    .min(1, {
      message: "Residence visa validity period must be at least 1 day",
    })
    .max(4, { message: "Validity period cannot exceed 3650 days" })
    .nullable()
    .optional(),
  residenceVisaExpiryDate: z.coerce
    .date({ message: "Invalid residence visa expiry date" })
    .nullable()
    .optional(),
  residenceVisaNumber: z
    .string()
    .max(50, { message: "Residence visa number cannot exceed 50 characters" })
    .nullable()
    .optional(),
  previousPassports: z
    .array(PreviousPassportUpdateSchema)
    .max(10, { message: "Cannot have more than 10 previous passports" })
    .optional(),
  previousResidenceVisas: z
    .array(PreviousResidenceVisaUpdateSchema)
    .max(10, { message: "Cannot have more than 10 previous residence visas" })
    .optional(),
  employmentVisaReferences: z
    .array(EmploymentVisaReferenceUpdateSchema)
    .optional(),
});

const EmergencyContactUpdateSchema = z.object({
  id: z
    .string()
    .uuid({ message: "Invalid emergency contact ID format" })
    .optional(),
  emergencyContactName: z
    .string()
    .max(100, {
      message: "Emergency contact name cannot exceed 100 characters",
    })
    .nullable()
    .optional(),
  emergencyRelationship: z
    .string()
    .max(50, { message: "Emergency relationship cannot exceed 50 characters" })
    .nullable()
    .optional(),
  emergencyAddress: z
    .string()
    .max(200, { message: "Emergency address cannot exceed 200 characters" })
    .nullable()
    .optional(),
  emergencyEmail: EmailSchema.nullable().optional(),
  emergencyOfficeNo: z
    .string()
    .max(20, { message: "Emergency office number cannot exceed 20 characters" })
    .nullable()
    .optional(),
  emergencyMobileNo: PhoneSchema.nullable().optional(),
});

const LanguageSkillUpdateSchema = z.object({
  id: z
    .string()
    .uuid({ message: "Invalid language skill ID format" })
    .optional(),
  language: z
    .string()
    .min(1, { message: "Language name is required" })
    .max(50, { message: "Language cannot exceed 50 characters" }),
  speak: SkillLevelSchema.nullable().optional(),
  speakLevel: ProficiencyLevelSchema.nullable().optional(),
  read: SkillLevelSchema.nullable().optional(),
  readLevel: ProficiencyLevelSchema.nullable().optional(),
  write: SkillLevelSchema.nullable().optional(),
  writeLevel: ProficiencyLevelSchema.nullable().optional(),
});

const ComputerSkillUpdateSchema = z.object({
  id: z
    .string()
    .uuid({ message: "Invalid computer skill ID format" })
    .optional(),
  skillName: z
    .string()
    .min(1, { message: "Skill name is required" })
    .max(100, { message: "Skill name cannot exceed 100 characters" }),
  proficiency: SkillLevelSchema,
});

const PreviousEmploymentUpdateSchema = z.object({
  id: z
    .string()
    .uuid({ message: "Invalid previous employment ID format" })
    .optional(),
  companyName: z
    .string()
    .min(1, { message: "Company name is required" })
    .max(100, { message: "Company name cannot exceed 100 characters" }),
  employmentPeriod: z
    .string()
    .min(1, { message: "Employment period is required" })
    .max(50, { message: "Employment period cannot exceed 50 characters" }),
  reasonOfLeaving: z
    .string()
    .max(200, { message: "Reason of leaving cannot exceed 200 characters" })
    .nullable()
    .optional(),
});

const EducationUpdateSchema = z.object({
  id: z.string().uuid({ message: "Invalid education ID format" }).optional(),
  educationType: EducationLevelSchema,
  institution: z
    .string()
    .min(1, { message: "Institution name is required" })
    .max(100, { message: "Institution cannot exceed 100 characters" }),
  yearFrom: z.coerce.date({ message: "Invalid start date" }),
  yearTo: z.coerce.date({ message: "Invalid end date" }).nullable().optional(),
});

const PersonalReferenceUpdateSchema = z.object({
  id: z
    .string()
    .uuid({ message: "Invalid personal reference ID format" })
    .optional(),
  name: z
    .string()
    .min(1, { message: "Reference name is required" })
    .max(100, { message: "Reference name cannot exceed 100 characters" }),
  designation: z
    .string()
    .min(1, { message: "Designation is required" })
    .max(100, { message: "Designation cannot exceed 100 characters" }),
  contactNo: PhoneSchema,
  emailAddress: EmailSchema.nullable().optional(),
  isFormerEmployer: z.boolean().optional(),
});



/* ==================== MAIN UPDATE CANDIDATE SCHEMA ==================== */

export const UpdateCandidateSchema = z
  .object({
    // Employee/HR Identifiers
    employeeId: z
      .string()
      .max(50, { message: "Employee ID cannot exceed 50 characters" })
      .nullable()
      .optional(),
    employeeNo: z
      .string()
      .max(50, { message: "Employee number cannot exceed 50 characters" })
      .nullable()
      .optional(),
    hrNo: z
      .string()
      .max(50, { message: "HR number cannot exceed 50 characters" })
      .nullable()
      .optional(),

    // Position & Application Info
    positionAppliedFor: z
      .string()
      .min(1, { message: "Position applied for is required" })
      .max(100, {
        message: "Position applied for cannot exceed 100 characters",
      })
      .optional(),
    howDidYouHear: z
      .string()
      .max(100, { message: "How did you hear cannot exceed 100 characters" })
      .nullable()
      .optional(),

    // Personal Information
    fullName: z
      .string("please enter full name")
      .min(1, { message: "Full name is required" })
      .max(150, { message: "Full name cannot exceed 150 characters" }),
    nameWithInitials: z
      .string()
      .min(1, { message: "Name with initials is required" })
      .max(100, { message: "Name with initials cannot exceed 100 characters" })
      .optional(),
    calledName: z
      .string()
      .min(1, { message: "Called name is required" })
      .max(100, { message: "Called name cannot exceed 100 characters" })
      .optional(),
    dateOfBirth: z.coerce.date({ message: "Invalid date of birth" }).optional(),
    placeOfBirth: z
      .string()
      .min(1, { message: "Place of birth is required" })
      .max(100, { message: "Place of birth cannot exceed 100 characters" })
      .optional(),
    gender: GenderSchema.optional(),
    maritalStatus: MaritalStatusSchema.optional(),
    religion: ReligionSchema.nullable().optional(),
    nationality: z
      .string()
      .min(1, { message: "Nationality is required" })
      .max(50, { message: "Nationality cannot exceed 50 characters" })
      .optional(),

    // Identification
    nicOrPassport: z
      .string("please provide")
      .min(1, { message: "NIC or Passport is required" })
      .max(20, { message: "NIC or Passport cannot exceed 20 characters" }),
    tinNumber: z
      .string()
      .optional(),

    // Contact Information
    contactNumber: PhoneSchema.optional(),
    email: EmailSchema.optional(),
    permanentAddress: z
      .string()
      .trim()
      .min(1, { message: "Permanent address is required" })
      .max(1000, { message: "Permanent address cannot exceed 1000 characters" })
      .optional(),
    residentialAddress: z
      .string()
      .trim()
      .min(1, { message: "Residential address is required" })
      .max(1000, {
        message: "Residential address cannot exceed 1000 characters",
      })
      .optional(),
    countryOfResidence: z
      .string()
      .min(1, { message: "Country of residence is required" })
      .max(50, { message: "Country of residence cannot exceed 50 characters" })
      .optional(),
    province: z
      .string()
      .min(1, { message: "Province is required" })
      .max(50, { message: "Province cannot exceed 50 characters" })
      .optional(),

    // Residency
    isExpat: z.boolean().optional(),
    isPassport: z.boolean().optional(),
    nicPassportSelection: z.enum(["nic", "passport"]).optional(),
    entryType: EntryTypeSchema.nullable().optional(),

    // Employment Details
    designationId: z
      .string()
      .max(100, { message: "Designation cannot exceed 100 characters" })
      .optional(),
    departmentId: z
      .string()
      .max(100, { message: "Designation cannot exceed 100 characters" })
      .optional(),
    divisionCode: z
      .string()
      .max(20, { message: "Division code cannot exceed 20 characters" })
      .nullable()
      .optional(),
    subdivisionCode: z
      .string()
      .max(20, { message: "Subdivision code cannot exceed 20 characters" })
      .nullable()
      .optional(),
    grade: z
      .string()
      // .max(10, { message: "Grade cannot exceed 10 characters" })
      .optional(),
    employmentType: EmploymentTypeSchema.optional(),
    commencementDate: z.coerce
      .date({ message: "Invalid commencement date" })
      .nullable()
      .optional(),
    contractEndDate: z.coerce
      .date({ message: "Invalid contract end date" })
      .nullable()
      .optional(),
    probationPeriod: z
      .string()
      .refine(isValidProbationDays, {
        message: "Probation period must be between 0 and 365 days",
      })
      .nullable()
      .optional(),
    shiftTime: z
      .string()
      .nullable()
      .optional(),
    workLocation: z
      .string()
      .max(100, { message: "Work location cannot exceed 100 characters" })
      .nullable()
      .optional(),
    workEmail: z
      .string()
      .email({ message: "Invalid work email address" })
      .max(100, { message: "Work email cannot exceed 100 characters" })
      .nullable()
      .optional(),

    // Compensation & Payroll
    basicSalary: z
      .string()
      .max(50, { message: "Basic salary cannot exceed 50 characters" })
      .nullable()
      .optional(),
    allowances: z
      .array(
        z.object({
          id: z.string().uuid().optional(),
          allowanceType: AllowanceTypeEnum,
          amount: z.string().min(1, { message: "Amount is required" }),
          currencyType: z.string().max(10).optional(),
        }),
      )
      .max(10, { message: "Cannot have more than 10 allowances" })
      .nullable()
      .optional(),
    epfEtfDeduction: z
      .string()
      .max(50, { message: "EPF/ETF deduction cannot exceed 50 characters" })
      .nullable()
      .optional(),
    otherAllowance: z
      .string()
      .max(50, { message: "Other allowance cannot exceed 50 characters" })
      .nullable()
      .optional(),
    currencyType: z
      .string()
      .max(10, { message: "Currency type cannot exceed 10 characters" })
      .optional(),

    // Bank Details
    bankName: z
      .string()
      .max(100, { message: "Bank name cannot exceed 100 characters" })
      .nullable()
      .optional(),
    bankAccountNumber: z
      .string()
      .max(50, { message: "Bank account number cannot exceed 50 characters" })
      .nullable()
      .optional(),
    accountHolderName: z
      .string()
      .max(100, { message: "Account holder name cannot exceed 100 characters" })
      .nullable()
      .optional(),
    bankBranch: z
      .string()
      .max(100, { message: "Bank branch cannot exceed 100 characters" })
      .nullable()
      .optional(),
    bankCode: z.string().optional(),
    branchCode: z
      .string()
      .max(20, { message: "Branch code cannot exceed 20 characters" })
      .nullable()
      .optional(),
    swiftCode: z
      .string()
      .max(20, { message: "SWIFT code cannot exceed 20 characters" })
      .nullable()
      .optional(),

    // Current Employment (for applicants)
    currentCompanyName: z
      .string()
      .max(100, {
        message: "Current company name cannot exceed 100 characters",
      })
      .nullable()
      .optional(),
    currentHeadOrSupervisor: z
      .string()
      .max(100, {
        message: "Current head or supervisor cannot exceed 100 characters",
      })
      .nullable()
      .optional(),
    currentEmploymentPeriod: z
      .string()
      .max(50, {
        message: "Current employment period cannot exceed 50 characters",
      })
      .nullable()
      .optional(),
    currentTelephoneNumber: z
      .string()
      .max(20, {
        message: "Current telephone number cannot exceed 20 characters",
      })
      .nullable()
      .optional(),
    currentPositionHeld: z
      .string()
      .max(100, {
        message: "Current position held cannot exceed 100 characters",
      })
      .nullable()
      .optional(),
    currentSalaryDrawn: z
      .string()
      .max(50, {
        message: "Current salary drawn cannot exceed 50 characters",
      })
      .nullable()
      .optional(),
    currentReasonOfLeaving: z
      .string()
      .max(200, {
        message: "Current reason of leaving cannot exceed 200 characters",
      })
      .nullable()
      .optional(),

    // Health Information
    physicalDisability: z
      .string()
      .max(200, {
        message: "Physical disability cannot exceed 200 characters",
      })
      .optional(),
    majorIllnesses: z
      .string()
      .max(200, { message: "Major illnesses cannot exceed 200 characters" })
      .optional(),

    // Previous PCB Employment
    pcbDateOfAppointment: z.coerce
      .date({ message: "Invalid PCB appointment date" })
      .nullable()
      .optional(),
    pcbPosition: z
      .string()
      .max(100, { message: "PCB position cannot exceed 100 characters" })
      .nullable()
      .optional(),
    pcbDivision: z
      .string()
      .max(100, { message: "PCB division cannot exceed 100 characters" })
      .nullable()
      .optional(),

    // Document Flags
    policeClearanceCertificate: z.boolean().nullable().optional(),
    nicOrPassportDoc: z.boolean().nullable().optional(),

    // Nested Relations (for nested updates)
    visaImmigration: z
      .array(VisaImmigrationUpdateSchema)
      .max(10, { message: "Cannot have more than 10 visa immigration records" })
      .optional(),
    emergencyContacts: z
      .array(EmergencyContactUpdateSchema)
      .max(5, { message: "Cannot have more than 5 emergency contacts" })
      .optional(),
    languageSkills: z
      .array(LanguageSkillUpdateSchema)
      .max(10, { message: "Cannot have more than 10 language skills" })
      .optional(),
    computerSkills: z
      .array(ComputerSkillUpdateSchema)
      .max(20, { message: "Cannot have more than 20 computer skills" })
      .optional(),
    previousEmployments: z
      .array(PreviousEmploymentUpdateSchema)
      .max(10, { message: "Cannot have more than 10 previous employments" })
      .optional(),
    educations: z
      .array(EducationUpdateSchema)
      .max(10, { message: "Cannot have more than 10 education entries" })
      .optional(),
    personalReferences: z
      .array(PersonalReferenceUpdateSchema)
      .max(5, { message: "Cannot have more than 5 personal references" })
      .optional(),
    variablePays: z
      .array(
        z.object({
          id: z.string().uuid().optional(),
          variableType: VariablePayTypeEnum,
          amount: z.string().min(1, { message: "Amount is required" }),
          currencyType: z.string().max(10).optional(),
        }),
      )
      .max(10, { message: "Cannot have more than 10 variable pay entries" })
      .nullable()
      .optional(),
    // previousEmploymentPCB:
    //   PreviousEmploymentPCBPOUpdateSchema.nullable().optional(),
    // connections: z
    //   .array(EmployeeConnectionUpdateSchema)
    //   .max(10, { message: "Cannot have more than 10 employee connections" })
    //   .optional(),
  })
  .superRefine((data, ctx) => {
    // Custom validation for expat candidates
    if (data.isExpat && !data.visaImmigration) {
      ctx.addIssue({
        path: ["visaImmigration"],
        message: "Visa & Immigration details are required for expat candidates",
        code: z.ZodIssueCode.custom,
      });
    }

    // If NOT expat → province is mandatory
    if (data.isExpat === false && !data.province) {
      ctx.addIssue({
        path: ["province"],
        message: "Province is required for local candidates",
        code: z.ZodIssueCode.custom,
      });
    }

    // Custom validation for date of birth (must be at least 16 years old)
    if (data.dateOfBirth) {
      const minDate = new Date();
      minDate.setFullYear(minDate.getFullYear() - 16);
      if (data.dateOfBirth > minDate) {
        ctx.addIssue({
          path: ["dateOfBirth"],
          message: "Candidate must be at least 16 years old",
          code: z.ZodIssueCode.custom,
        });
      }
    }

    // Custom validation for passport expiry
    if (data.visaImmigration && data.visaImmigration.length > 0) {
      data.visaImmigration.forEach((visa, index) => {
        if (visa.passportDateExpiry) {
          const today = new Date();
          today.setHours(0, 0, 0, 0);
          if (visa.passportDateExpiry < today) {
            ctx.addIssue({
              path: ["visaImmigration", index, "passportDateExpiry"],
              message: "Passport has expired",
              code: z.ZodIssueCode.custom,
            });
          }
        }
      });
    }

    // Custom validation for contract dates
    if (data.commencementDate && data.contractEndDate) {
      if (data.contractEndDate <= data.commencementDate) {
        ctx.addIssue({
          path: ["contractEndDate"],
          message: "Contract end date must be after commencement date",
          code: z.ZodIssueCode.custom,
        });
      } else if (
        !isContractEndDateWithinMax(data.commencementDate, data.contractEndDate)
      ) {
        ctx.addIssue({
          path: ["contractEndDate"],
          message: "Contract period cannot exceed 48 months from commencement date",
          code: z.ZodIssueCode.custom,
        });
      }
    }

    // Custom validation for education dates
    if (data.educations) {
      data.educations.forEach((education, index) => {
        if (education.yearTo && education.yearTo < education.yearFrom) {
          ctx.addIssue({
            path: ["educations", index, "yearTo"],
            message: "Education end date must be after start date",
            code: z.ZodIssueCode.custom,
          });
        }
      });
    }

    // Custom validation for NIC/Passport format
    if (data.nicOrPassport) {
      const nicPassportRegex = /^[A-Za-z0-9\-]+$/;
      if (!nicPassportRegex.test(data.nicOrPassport)) {
        ctx.addIssue({
          path: ["nicOrPassport"],
          message:
            "NIC or Passport can only contain letters, numbers, and hyphens",
          code: z.ZodIssueCode.custom,
        });
      }
    }

    // Custom validation for TIN number format
    if (data.tinNumber) {
      const tinRegex = /^[A-Za-z0-9\-]+$/;
      if (!tinRegex.test(data.tinNumber)) {
        ctx.addIssue({
          path: ["tinNumber"],
          message: "TIN number can only contain letters, numbers, and hyphens",
          code: z.ZodIssueCode.custom,
        });
      }
    }

    // Custom validation for unique passport numbers in visa immigration
    if (data.visaImmigration) {
      const seen = new Map<string, number>();
      data.visaImmigration.forEach((item, index) => {
        const passport = item.passportNumber.trim();
        if (seen.has(passport)) {
          ctx.addIssue({
            code: z.ZodIssueCode.custom,
            message: "Passport number must be unique",
            path: ["visaImmigration", index, "passportNumber"],
          });
        } else {
          seen.set(passport, index);
        }
      });
    }

    // Custom validation for SELF relation visa immigration
    if (data.visaImmigration && data.visaImmigration.length > 0) {
      data.visaImmigration.forEach((visa, index) => {
        if (visa.relationWithCandidate === "SELF") {
          // Validate passport number matches nicOrPassport (only if isPassport is true)
          if (
            data.isPassport &&
            visa.passportNumber.trim() !== data.nicOrPassport.trim()
          ) {
            ctx.addIssue({
              path: ["visaImmigration", index, "passportNumber"],
              message:
                "Passport number must match the candidate's passport number",
              code: z.ZodIssueCode.custom,
            });
          }

          // Validate passport full name matches fullName
          if (
            visa.passportFullName.trim().toLowerCase() !==
            data.fullName.trim().toLowerCase()
          ) {
            ctx.addIssue({
              path: ["visaImmigration", index, "passportFullName"],
              message:
                "Passport full name must match the candidate's full name",
              code: z.ZodIssueCode.custom,
            });
          }

          if (data.dateOfBirth && visa.dateOfBirth) {
            const candDOB = new Date(data.dateOfBirth).setHours(0, 0, 0, 0);
            const visaDOB = new Date(visa.dateOfBirth).setHours(0, 0, 0, 0);

            if (candDOB !== visaDOB) {
              ctx.addIssue({
                path: ["visaImmigration", index, "dateOfBirth"],
                message:
                  "Visa date of birth must match candidate date of birth",
                code: z.ZodIssueCode.custom,
              });
            }
          }

          // ✅ NEW — Validate Gender matches Candidate Gender
          if (data.gender && visa.gender && visa.gender !== data.gender) {
            ctx.addIssue({
              path: ["visaImmigration", index, "gender"],
              message: "Visa gender must match candidate gender",
              code: z.ZodIssueCode.custom,
            });
          }
        }
      });
    }
  });

// Export type for TypeScript usage
export type UpdateCandidateInput = z.infer<typeof UpdateCandidateSchema>;
