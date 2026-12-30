import { z } from "zod";
import { toDayKey } from "../utils/healthCheckReport";
import { isValidProbationDays, isContractEndDateWithinMax } from "../../../utils/validator";

/* ==================== ENUMS ==================== */

export const GenderEnum = z.enum(["MALE", "FEMALE", "OTHER"]);
export const MaritalStatusEnum = z.enum(["SINGLE", "MARRIED", "DIVORCED"]);
export const ReligionEnum = z.enum([
  "BUDDHISM",
  "HINDUISM",
  "ISLAM",
  "CHRISTIANITY",
  "OTHER",
]);
export const EmploymentTypeEnum = z.enum([
  "PERMANENT",
  "CONTRACT",
  "TEMPORARY",
  "INTERN",
]);
export const ResidencyTypeEnum = z.enum(["LOCAL", "EXPAT"]);
export const ProficiencyLevelEnum = z.enum([
  "EXCELLENT",
  "GOOD",
  "FAIR",
  "POOR",
  "NONE",
]);
export const SkillLevelEnum = z.enum(["VERY_GOOD", "GOOD", "FAIR"]);
export const LandingEndorsementTypeEnum = z.enum(["FIRST_ISSUANCE", "REAPPLY"]);
export const HealthCheckStatusEnum = z.enum([
  "PENDING",
  "COMPLETED",
  "APPROVED",
  "REJECTED",
]);
export const ResidenceVisaApplicationTypeEnum = z.enum([
  "FIRST_ISSUANCE",
  "EXTENSION",
]);
export const EducationLevelEnum = z.enum([
  "PRIMARY",
  "SECONDARY",
  "ADVANCED_LEVEL",
  "ADVANCE_LEVEL",
  "HIGHER_EDUCATION",
  "HIGHER",
  "PROFESSIONAL",
]);
export const EntryTypeEnum = z.enum(["LE", "ENTRY_VISA", "POEA"]);
export const RelationWithCandidate = z.enum([
  "SELF",
  "SPOUSE",
  "CHILDREN",
  "DEPENDENT",
]);

export const AllowanceTypeEnum = z.enum([
  "CONVEYANCE",
  "ATTENDANCE",
  "NIGHT_SHIFT",
  "LANGUAGE",
]);

export const VariablePayTypeEnum = z.enum([
  "INCENTIVE",
  "ATTENDANCE",
  "CS_BONUS",
  "POSITION_BONUS",
]);

/* ==================== COMMON ==================== */

// export const DateSchema = z.coerce.date("Invalid date format");

export const DateSchema = z
  .string("Invalid date format")
  .min(1, { message: "Date is required" })
  .refine((val) => /^\d{4}-\d{2}-\d{2}$/.test(val) || !isNaN(Date.parse(val)), {
    message: "Invalid date format",
  })
  .transform((val) =>
    /^\d{4}-\d{2}-\d{2}$/.test(val)
      ? new Date(val + "T00:00:00.000Z")
      : new Date(val),
  );

export const DateOfBirth = z
  .string("Date of birth is required")
  .min(1, { message: "Date is required" })
  .refine((val) => /^\d{4}-\d{2}-\d{2}$/.test(val) || !isNaN(Date.parse(val)), {
    message: "Invalid date format",
  })
  .transform((val) =>
    /^\d{4}-\d{2}-\d{2}$/.test(val)
      ? new Date(val + "T00:00:00.000Z")
      : new Date(val),
  );

const EmailSchema = z
  .string()
  .min(1, { message: "Email is required" })
  .email({ message: "Invalid email address" })
  .max(100, { message: "Email cannot exceed 100 characters" });

const PhoneSchema = z
  .string()
  .min(1, { message: "Phone number is required" })
  .min(7, { message: "Phone number must be at least 7 digits" })
  .max(20, { message: "Phone number cannot exceed 20 digits" })
  .regex(/^[0-9+\-\s()]+$/, {
    message:
      "Phone number can only contain numbers, spaces, +, -, and parentheses",
  });

// Decimal field helper for currency/monetary values
const DecimalSchema = z
  .number()
  .or(z.string())
  .pipe(z.coerce.number())
  .refine((val) => val >= 0, { message: "Value cannot be negative" })
  .refine(
    (val) => {
      const str = val.toString();
      const parts = str.split(".");
      return !parts[1] || parts[1].length <= 2;
    },
    { message: "Value can have at most 2 decimal places" },
  );

export const AllowanceSchema = z.object({
  type: AllowanceTypeEnum,
  amount: DecimalSchema, // uses your existing DecimalSchema
});

/* ==================== VISA & IMMIGRATION ==================== */

export const PreviousPassportSchema = z.object({
  id: z.string().optional(),
  passportNumber: z
    .string()
    .min(1, { message: "Passport number is required" })
    .max(50, { message: "Passport number cannot exceed 50 characters" }),
  dateIssued: DateSchema,
  dateExpiry: DateSchema,
  placeIssued: z
    .string()
    .min(1, { message: "Place issued is required" })
    .max(100, { message: "Place issued cannot exceed 100 characters" }),
});

export const PreviousResidenceVisaSchema = z.object({
  id: z.string().optional(),
  visaNumber: z
    .string()
    .min(1, { message: "Visa number is required" })
    .max(50, { message: "Visa number cannot exceed 50 characters" }),
  issuedDate: DateSchema,
  expiryDate: DateSchema,
});

// Past landing endorsement issue dates — LEP billing matches these when the current
// landingEndorsementIssuedDate has since been overwritten by a re-endorsement.
export const LeHistorySchema = z.object({
  id: z.string().optional(),
  leIssueDate: DateSchema,
});

export const EmploymentVisaReferenceSchema = z.object({
  countryOfEmployment: z
    .string(),
  visaReferenceNumber: z
    .string()
});

export const VisaImmigrationSchema = z.object({
  id: z.string().optional(),
  relationWithCandidate: RelationWithCandidate,
  gender: GenderEnum,
  dateOfBirth: DateOfBirth,
  departureCountry: z.string("Depature country is required"),
  // Embassy for the DIE Request Letter (PP-1373): checked against the country on save
  embassyId: z.string().uuid({ message: "Invalid embassy" }).nullable().optional(),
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
  passportDateIssued: DateSchema,
  passportDateExpiry: DateSchema,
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
    .min(1, { message: "Passport comments are required" })
    .max(500, { message: "Passport comments cannot exceed 500 characters" })
    .optional(),

  naturalizationDate: DateSchema.optional(),
  naturalizationPlace: z
    .string()
    .max(100, { message: "Naturalization place cannot exceed 100 characters" })
    .optional(),
  formerNationality: z
    .string()
    .max(50, { message: "Former nationality cannot exceed 50 characters" })
    .optional(),
  applicantHeight: z
    .number()
    .int({ message: "Height must be a whole number" })
    // .min(50, { message: "Height must be at least 50 cm" })
    // .max(250, { message: "Height cannot exceed 250 cm" })
    .optional(),
  identificationMarks: z
    .string()
    .max(200, { message: "Identification marks cannot exceed 200 characters" })
    .optional(),

  landingEndorsementType: LandingEndorsementTypeEnum.optional(),
  landingEndorsementIssuedDate: DateSchema.optional(),
  landingEndorsementReissuedDate: DateSchema.optional(),

  entryVisaIssuedDate: DateSchema.optional(),
  entryVisaReissuedDate: DateSchema.optional(),
  poeaClearanceDate: DateSchema.optional(),
  arrivalDateToSriLanka: DateSchema.optional(),

  flightNumber: z.string().max(50).optional(),
  departureDateTime: DateSchema.optional(),
  arrivalDateTime: DateSchema.optional(),
  departureLocation: z.string().max(100).optional(),
  arrivalLocation: z.string().max(100).optional(),
  airMailNumber: z.string().optional(),

  healthCheckAppointment: DateSchema.optional(),
  healthCheckAppointmentTime: z.string().optional(),
  hcuBookedAppointmentTime: z.string().optional(),
  healthCheckResultStatus: HealthCheckStatusEnum.optional(),
  healthCheckPassedDate: DateSchema.optional(),
  hcuSlotNotAvailable: z.boolean().optional(),

  residenceVisaApplicationType: ResidenceVisaApplicationTypeEnum.optional(),
  residenceVisaIssuedDate: DateSchema.optional(),
  residenceVisaPaymentDate: DateSchema.optional(),
  residenceVisaValidityPeriod: z
    .string()
    .min(1, {
      message: "Residence visa validity period must be at least 1 day",
    })
    .max(3650, {
      message:
        "Residence visa validity period cannot exceed 3650 days (10 years)",
    })
    .optional(),
  residenceVisaExpiryDate: DateSchema.optional(),
  residenceVisaNumber: z
    .string()
    .max(50, { message: "Residence visa number cannot exceed 50 characters" })
    .optional(),

  previousPassports: z
    .array(PreviousPassportSchema)
    .max(10, { message: "Cannot have more than 10 previous passports" })
    .optional(),
  previousResidenceVisas: z
    .array(PreviousResidenceVisaSchema)
    .max(10, { message: "Cannot have more than 10 previous residence visas" })
    .optional(),
  employmentVisaReferences: z
    .array(EmploymentVisaReferenceSchema)
    .optional(),
  // Ids of previousPassports / previousResidenceVisas explicitly removed by the user,
  // so the backend can delete exactly those rows instead of ones merely absent from the payload.
  removedPreviousPassportIds: z.array(z.string()).optional(),
  removedPreviousResidenceVisaIds: z.array(z.string()).optional(),

  // Visa & Processing Status Flags
  requestNumber: z.string().optional(),
  isLeVisaIssued: z.boolean().optional(),
  isEntryVisaIssued: z.boolean().optional(),
  isRvIssued: z.boolean().optional(),
  hasPoeaApproval: z.boolean().optional(),
  pcecReferenceNumber: z.string().optional(),
  isPcecCleared: z.boolean().optional(),
  isPassportHandOvered: z.boolean().optional(),
  isPassportCollected: z.boolean().optional(),
  isHcuCleared: z.boolean().optional(),
  hcuAppointmentConfirm: z.boolean().optional(),
});

// LE history is only editable from the super-admin candidate/employee edit screens, whose
// services upsert it explicitly. Kept off the shared VisaImmigrationSchema so create/convert
// paths that spread visa fields straight into Prisma keep stripping it.
export const VisaImmigrationEditSchema = VisaImmigrationSchema.extend({
  leHistories: z
    .array(LeHistorySchema)
    .max(20, { message: "Cannot have more than 20 LE history entries" })
    .optional(),
  removedLeHistoryIds: z.array(z.string()).optional(),
});

/* ==================== RELATIONS ==================== */

export const EmergencyContactSchema = z.object({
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

export const LanguageSkillSchema = z.object({
  language: z
    .string()
    .min(1, { message: "Language is required" })
    .max(50, { message: "Language cannot exceed 50 characters" }),
  speak: SkillLevelEnum.optional(),
  speakLevel: ProficiencyLevelEnum.optional(),
  read: SkillLevelEnum.optional(),
  readLevel: ProficiencyLevelEnum.optional(),
  write: SkillLevelEnum.optional(),
  writeLevel: ProficiencyLevelEnum.optional(),
});

export const ComputerSkillSchema = z.object({
  skillName: z
    .string()
    .min(1, { message: "Skill name is required" })
    .max(100, { message: "Skill name cannot exceed 100 characters" }),
  proficiency: SkillLevelEnum,
});



export const PreviousEmploymentSchema = z.object({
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
    .optional(),
});



export const EducationSchema = z.object({
  educationType: EducationLevelEnum,
  institution: z
    .string()
    .min(1, { message: "Institution is required" })
    .max(100, { message: "Institution cannot exceed 100 characters" }),
  yearFrom: DateSchema,
  yearTo: DateSchema.optional(),
});



export const ReferenceSchema = z.object({
  name: z
    .string()
    .min(1, { message: "Reference name is required" })
    .max(100, { message: "Reference name cannot exceed 100 characters" }),
  designation: z
    .string()
    .min(1, { message: "Designation is required" })
    .max(100, { message: "Designation cannot exceed 100 characters" }),
  contactNo: PhoneSchema,
  emailAddress: EmailSchema.optional(),
});

export const PersonalReferenceSchema = ReferenceSchema.extend({
  isFormerEmployer: z.boolean().optional(),
});



export const DocumentSchema = z.object({
  documentType: z
    .string()
    .min(1, { message: "Document type is required" })
    .max(50, { message: "Document type cannot exceed 50 characters" }),
  fileName: z
    .string()
    .min(1, { message: "File name is required" })
    .max(200, { message: "File name cannot exceed 200 characters" }),
  fileUrl: z
    .string()
    .url({ message: "File URL must be a valid URL" })
    .max(500, { message: "File URL cannot exceed 500 characters" }),
  fileSize: z
    .number()
    .int()
    .min(0, { message: "File size cannot be negative" })
    .max(100 * 1024 * 1024, { message: "File size cannot exceed 100MB" })
    .optional(),
  mimeType: z
    .string()
    .max(50, { message: "MIME type cannot exceed 50 characters" })
    .optional(),
  notes: z
    .string()
    .max(200, { message: "Notes cannot exceed 200 characters" })
    .optional(),
});

/* ==================== MAIN CANDIDATE ==================== */

export const RejoinMetaSchema = z.object({
  proceedDespiteExisting: z.boolean(),
  serviceYearsInPrevious: z
    .number()
    .int()
    .min(1, { message: "Service years must be at least 1" }),
  previousSubdivisionCode: z.string().optional(),
  linkedEmployeeId: z
    .string()
    .min(1, { message: "Linked employee ID is required" }),
});

export const CreateCandidateSchema = z
  .object({
    // Rejoin meta (optional)
    rejoin: RejoinMetaSchema.optional(),
    draftId: z.string().uuid().optional(),
    bulkRowNumber: z.coerce.number().int().positive().optional(),

    // Employee/HR Identifiers
    employeeId: z
      .string()
      .max(50, { message: "Employee ID cannot exceed 50 characters" })
      .optional(),
    employeeNo: z
      .string()
      .max(50, { message: "Employee number cannot exceed 50 characters" })
      .optional(),
    hrNo: z
      .string()
      .max(50, { message: "HR number cannot exceed 50 characters" })
      .optional(),

    // Position & Application Info
    positionAppliedFor: z
      .string()
      .min(1, { message: "Position applied for is required" })
      .max(100, {
        message: "Position applied for cannot exceed 100 characters",
      }),
    howDidYouHear: z
      .string()
      .max(100, { message: "How did you hear cannot exceed 100 characters" })
      .optional(),

    // Personal Information
    fullName: z
      .string()
      .min(1, { message: "Full name is required" })
      .max(150, { message: "Full name cannot exceed 150 characters" }),
    nameWithInitials: z
      .string()
      .min(1, { message: "Name with initials is required" })
      .max(100, { message: "Name with initials cannot exceed 100 characters" }),
    calledName: z
      .string()
      .min(1, { message: "Called name is required" })
      .max(100, { message: "Called name cannot exceed 100 characters" }),
    dateOfBirth: DateSchema,
    placeOfBirth: z
      .string()
      .min(1, { message: "Place of birth is required" })
      .max(100, { message: "Place of birth cannot exceed 100 characters" }),
    gender: GenderEnum,
    maritalStatus: MaritalStatusEnum,
    religion: ReligionEnum.optional(),
    otherReligion: z
      .string()
      .max(100, {
        message: "Religion description cannot exceed 100 characters",
      })
      .optional(),
    nationality: z
      .string()
      .min(1, { message: "Nationality is required" })
      .max(50, { message: "Nationality cannot exceed 50 characters" }),

    // Identification
    nicOrPassport: z
      .string()
      .min(1, { message: "NIC or Passport is required" })
      .max(20, { message: "NIC or Passport cannot exceed 20 characters" }),
    tinNumber: z
      .string()
      .optional(),

    // Contact Information
    contactNumber: PhoneSchema,
    email: EmailSchema,
    permanentAddress: z
      .string("permanent address is required")
      .trim()
      .min(1, { message: "Permanent address is required" })
      .transform((val) => val.replace(/[\r\n\t]+/g, " ").replace(/\s{2,}/g, " ").trim()),
    residentialAddress: z
      .string("residential address is required")
      .trim()
      .min(1, { message: "Residential address is required" })
      .transform((val) => val.replace(/[\r\n\t]+/g, " ").replace(/\s{2,}/g, " ").trim()),
    countryOfResidence: z
      .string()
      .min(1, { message: "Country of residence is required" })
      .max(50, { message: "Country of residence cannot exceed 50 characters" }),
    province: z
      .string()
      .optional(),

    // Residency
    isExpat: z.boolean().default(false),
    isPassport: z.boolean().optional(),
    nicPassportSelection: z.enum(["nic", "passport"]).optional(),

    entryType: EntryTypeEnum.optional(),

    // Employment Details
    designationId: z.string("designation is required"),
    
    departmentId: z.string("department is required"),
    
    divisionCode: z
      .string()
      .max(20, { message: "Division code cannot exceed 20 characters" }),
    subdivisionCode: z
      .string()
      .max(20, { message: "Subdivision code cannot exceed 20 characters" })
      .optional(),
    grade: z.string("grade is required"),
    employmentType: EmploymentTypeEnum,
    commencementDate: DateSchema,
    contractEndDate: DateSchema,
    probationPeriod: z
      .string("probation period is required")
      .refine(isValidProbationDays, {
        message: "Probation period cannot exceed 365 days",
      }),
    shiftTime: z
      .string("shift time is required"),
    workLocation: z
      .string("work location is required")
      .max(100, { message: "Work location cannot exceed 100 characters" }),
    workEmail: z
      .string()
      .email({ message: "Invalid work email address" })
      .max(100, { message: "Work email cannot exceed 100 characters" })
      .optional(),

    // Compensation & Payroll
    basicSalary: z.string("basic salary is required"),
    allowances: z
      .array(
        z.object({
          allowanceType: AllowanceTypeEnum,
          amount: z.string().min(1, { message: "Amount is required" }),
          currencyType: z.string().max(10).optional(),
        }),
      )
      .max(10, { message: "Cannot have more than 10 allowances" })
      .optional(),
    epfEtfDeduction: z.string().optional(),
    otherAllowance: z.string().optional(),
    currencyType: z
      .string()
      .max(10, { message: "Currency type cannot exceed 10 characters" })
      .default("USD"),

    // Bank Details
    bankName: z
      .string()
      .max(100, { message: "Bank name cannot exceed 100 characters" })
      .optional(),
    bankAccountNumber: z
      .string()
      .max(50, { message: "Bank account number cannot exceed 50 characters" })
      .optional(),
    accountHolderName: z
      .string()
      .max(100, {
        message: "Account holder name cannot exceed 100 characters",
      })
      .optional(),
    bankBranch: z
      .string()
      .max(100, { message: "Bank branch cannot exceed 100 characters" })
      .optional(),
    bankCode: z.string().optional(), // In Prisma schema but not in validation
    branchCode: z
      .string()
      .max(20, { message: "Branch code cannot exceed 20 characters" })
      .optional(),
    swiftCode: z
      .string()
      .max(20, { message: "SWIFT code cannot exceed 20 characters" })
      .optional(),

    // Current Employment (for applicants)
    currentCompanyName: z
      .string()
      .max(100, {
        message: "Current company name cannot exceed 100 characters",
      })
      .optional(),
    currentHeadOrSupervisor: z
      .string()
      .max(100, {
        message: "Current head or supervisor cannot exceed 100 characters",
      })
      .optional(),
    currentEmploymentPeriod: z
      .string()
      .max(50, {
        message: "Current employment period cannot exceed 50 characters",
      })
      .optional(),
    currentTelephoneNumber: z
      .string()
      .max(20, {
        message: "Current telephone number cannot exceed 20 characters",
      })
      .optional(),
    currentPositionHeld: z
      .string()
      .max(100, {
        message: "Current position held cannot exceed 100 characters",
      })
      .optional(),
    currentSalaryDrawn: z.string().optional(),
    currentReasonOfLeaving: z
      .string()
      .max(200, {
        message: "Current reason of leaving cannot exceed 200 characters",
      })
      .optional(),

    // Health Information
    physicalDisability: z
      .string()
      .min(1, { message: "Physical disability information is required" })
      .max(200, {
        message: "Physical disability cannot exceed 200 characters",
      }),
    majorIllnesses: z
      .string()
      .min(1, { message: "Major illnesses information is required" })
      .max(200, { message: "Major illnesses cannot exceed 200 characters" }),

    // Previous PCB Employment
    pcbDateOfAppointment: DateSchema.optional(),
    pcbPosition: z
      .string()
      .max(100, { message: "PCB position cannot exceed 100 characters" })
      .optional(),
    pcbDivision: z
      .string()
      .max(100, { message: "PCB division cannot exceed 100 characters" })
      .optional(),

    // Document Flags
    policeClearanceCertificate: z.boolean().optional(),
    nicOrPassportDoc: z.boolean().optional(),

    // Relations
    visaImmigration: z
      .array(VisaImmigrationSchema)
      .max(10, { message: "Cannot have more than 10 visa immigration records" })
      .optional()
      .superRefine((items, ctx) => {
        if (!items) return;

        const seen = new Map<string, number>();

        items.forEach((item, index) => {
          const passport = item.passportNumber.trim();

          if (seen.has(passport)) {
            ctx.addIssue({
              code: z.ZodIssueCode.custom,
              message: "Passport number must be unique",
              path: [index, "passportNumber"],
            });
          } else {
            seen.set(passport, index);
          }
        });
      }),
    emergencyContacts: z
      .array(EmergencyContactSchema)
      .max(5, { message: "Cannot have more than 5 emergency contacts" })
      .optional(),
    languageSkills: z
      .array(LanguageSkillSchema)
      .max(10, { message: "Cannot have more than 10 language skills" })
      .optional(),
    computerSkills: z
      .array(ComputerSkillSchema)
      .max(20, { message: "Cannot have more than 20 computer skills" })
      .optional(),
    previousEmployments: z
      .array(PreviousEmploymentSchema)
      .max(10, { message: "Cannot have more than 10 previous employments" })
      .optional(),
    educations: z
      .array(EducationSchema)
      .max(10, { message: "Cannot have more than 10 education entries" })
      .optional(),
    personalReferences: z
      .array(PersonalReferenceSchema)
      .max(5, { message: "Cannot have more than 5 personal references" })
      .optional(),
    variablePays: z
      .array(
        z.object({
          variableType: VariablePayTypeEnum,
          amount: z.string().min(1, { message: "Amount is required" }),
          currencyType: z.string().max(10).optional(),
        }),
      )
      .max(10, { message: "Cannot have more than 10 variable pay entries" })
      .optional(),
  })
  .superRefine((data, ctx) => {
    // If religion is OTHER, otherReligion is required
    if (
      data.religion === "OTHER" &&
      (!data.otherReligion || data.otherReligion.trim() === "")
    ) {
      ctx.addIssue({
        path: ["otherReligion"],
        message: "Please specify your religion",
        code: z.ZodIssueCode.custom,
      });
    }

    // If NOT expat → province is mandatory
    if (!data.isExpat && !data.province) {
      ctx.addIssue({
        path: ["province"],
        message: "Province is required for local candidates",
        code: z.ZodIssueCode.custom,
      });
    }

    // Custom validation for expat candidates
    if (data.isExpat && !data.visaImmigration) {
      ctx.addIssue({
        path: ["visaImmigration"],
        message: "Visa & Immigration details are required for expat candidates",
        code: z.ZodIssueCode.custom,
      });
    }

    // Custom validation for date of birth (must be at least 18 years old)
    const minDate = new Date();
    minDate.setFullYear(minDate.getFullYear() - 18);
    if (data.dateOfBirth > minDate) {
      ctx.addIssue({
        path: ["dateOfBirth"],
        message: "Candidate must be at least 16 years old",
        code: z.ZodIssueCode.custom,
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

          if (visa.dateOfBirth.getTime() !== data.dateOfBirth.getTime()) {
            ctx.addIssue({
              path: ["visaImmigration", index, "dateOfBirth"],
              message: "Date of birth must match candidate DOB",
              code: z.ZodIssueCode.custom,
            });
          }

          // Gender must match Candidate Gender
          if (visa.gender !== data.gender) {
            ctx.addIssue({
              path: ["visaImmigration", index, "gender"],
              message: "Gender must match candidate gender",
              code: z.ZodIssueCode.custom,
            });
          }
        }
      });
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

    // Commencement date cannot be in the past (Asia/Colombo calendar day)
    if (data.commencementDate) {
      const todayKey = toDayKey(new Date());
      if (toDayKey(data.commencementDate) < todayKey) {
        ctx.addIssue({
          path: ["commencementDate"],
          message: "Commencement date cannot be in the past",
          code: z.ZodIssueCode.custom,
        });
      }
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

    // Custom validation for NIC/Passport and TIN number format
    const nicPassportRegex = /^[A-Za-z0-9\-]+$/;
    if (!nicPassportRegex.test(data.nicOrPassport)) {
      ctx.addIssue({
        path: ["nicOrPassport"],
        message:
          "NIC or Passport can only contain letters, numbers, and hyphens",
        code: z.ZodIssueCode.custom,
      });
    }

    // TIN required for local candidates (not expat)
    // if (!data.isExpat) {
    //   if (!data.tinNumber || data.tinNumber.trim() === "") {
    //     ctx.addIssue({
    //       path: ["tinNumber"],
    //       message: "TIN number is required for local candidates",
    //       code: z.ZodIssueCode.custom,
    //     });
    //   }
    // }

    const tinRegex = /^[A-Za-z0-9\-]+$/;
    if (data.tinNumber && !tinRegex.test(data.tinNumber)) {
      ctx.addIssue({
        path: ["tinNumber"],
        message: "TIN number can only contain letters, numbers, and hyphens",
        code: z.ZodIssueCode.custom,
      });
    }
  });

// Export type for TypeScript usage
export type CreateCandidateInput = z.infer<typeof CreateCandidateSchema>;
