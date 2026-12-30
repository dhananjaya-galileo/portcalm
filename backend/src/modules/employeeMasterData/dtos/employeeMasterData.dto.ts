import { z } from "zod";
import { isValidProbationDays, isContractEndDateWithinMax } from "../../../utils/validator";
import {
  GenderEnum,
  MaritalStatusEnum,
  ReligionEnum,
  EmploymentTypeEnum,
  EntryTypeEnum,
  VariablePayTypeEnum,
  DateSchema,
  DateOfBirth,
  EmergencyContactSchema,
  LanguageSkillSchema,
  ComputerSkillSchema,
  PreviousEmploymentSchema,
  EducationSchema,
  PersonalReferenceSchema,
  VisaImmigrationSchema,
  VisaImmigrationEditSchema,
  PreviousResidenceVisaSchema,
  ResidenceVisaApplicationTypeEnum,
} from "../../onboarding/validators/candidate.schema";

// Only EmployeePreviousResidenceVisa has visaPaymentDate (used by RV billing), so the
// shared candidate schema is extended here rather than changed for every consumer.
// balancePeriodStatus isn't part of the schema: it's chosen when the RV stamp is
// uploaded and moved on by the balance period flow (STAMPED), so an edit that sends
// the loaded row back is stripped of it and can't overwrite it.
const EmployeeVisaImmigrationSchema = VisaImmigrationEditSchema.extend({
  previousResidenceVisas: z
    .array(
      PreviousResidenceVisaSchema.extend({
        visaPaymentDate: DateSchema.optional().nullable(),
        residenceVisaApplicationType: ResidenceVisaApplicationTypeEnum.optional().nullable(),
        residenceVisaValidityPeriod: z.string().max(50).optional().nullable(),
      }),
    )
    .max(10, { message: "Cannot have more than 10 previous residence visas" })
    .optional(),
});

/* ==================== ENUMS ==================== */

export const EmploymentStatusEnum = z.enum(["PROBATION", "CONFIRMED", "PIP", "NOT_CONFIRMED", "RESIGNED", "TERMINATED", "DISCONTINUED"]);

/* ==================== COMMON ==================== */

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

/* ==================== CREATE EMPLOYEE SCHEMA ==================== */

export const CreateEmployeeSchema = z
  .object({
    // Candidate link (required)
    candidateId: z.string().min(1, { message: "Candidate ID is required" }),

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
    employmentStatus: EmploymentStatusEnum.default("PROBATION"),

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
    dateOfBirth: DateOfBirth,
    placeOfBirth: z
      .string()
      .min(1, { message: "Place of birth is required" })
      .max(100, { message: "Place of birth cannot exceed 100 characters" }),
    gender: GenderEnum,
    maritalStatus: MaritalStatusEnum,
    religion: ReligionEnum.optional(),
    nationality: z
      .string()
      .min(1, { message: "Nationality is required" })
      .max(50, { message: "Nationality cannot exceed 50 characters" }),

    // Identification
    nicOrPassport: z
      .string()
      .min(1, { message: "NIC or Passport is required" })
      .max(20, { message: "NIC or Passport cannot exceed 20 characters" }),
    isPassport: z.boolean().default(false),
    tinNumber: z.string().nullable(),

    // Contact Information
    contactNumber: PhoneSchema,
    email: EmailSchema,
    permanentAddress: z
      .string()
      .min(1, { message: "Permanent address is required" })
      .max(1000, { message: "Permanent address cannot exceed 1000 characters" }),
    residentialAddress: z
      .string()
      .min(1, { message: "Residential address is required" })
      .max(1000, {
        message: "Residential address cannot exceed 1000 characters",
      }),
    countryOfResidence: z
      .string()
      .min(1, { message: "Country of residence is required" })
      .max(50, { message: "Country of residence cannot exceed 50 characters" }),
    province: z
      .string()
      .min(1, { message: "Province is required" })
      .max(50, { message: "Province cannot exceed 50 characters" })
      .optional(),

    // Residency
    isExpat: z.boolean().default(false),
    entryType: EntryTypeEnum.optional(),
    activeCarder: z.boolean().optional().default(false),

    // Employment Details
    divisionCode: z
      .string()
      .max(20, { message: "Division code cannot exceed 20 characters" }),
    subdivisionCode: z
      .string()
      .max(20, { message: "Subdivision code cannot exceed 20 characters" })
      .optional(),
    departmentId: z.string("Department is required"),
    designationId: z.string("Designation is required"),
    grade: z.string("Grade is required"),
    employmentType: EmploymentTypeEnum,
    commencementDate: DateSchema,
    joiningDate: DateSchema.optional(),
    contractEndDate: DateSchema,
    probationPeriod: z
      .string("Probation period is required")
      .refine(isValidProbationDays, {
        message: "Probation period cannot exceed 365 days",
      }),
    shiftTime: z.string("Shift time is required"),
    workLocation: z
      .string("Work location is required")
      .max(100, { message: "Work location cannot exceed 100 characters" }),
    workEmail: z
      .string()
      .email({ message: "Invalid work email address" })
      .max(100, { message: "Work email cannot exceed 100 characters" })
      .optional(),

    // Compensation & Payroll
    basicSalary: z.string("Basic salary is required"),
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
    bankCode: z.string().optional(),
    branchCode: z
      .string()
      .max(20, { message: "Branch code cannot exceed 20 characters" })
      .optional(),
    swiftCode: z
      .string()
      .max(20, { message: "SWIFT code cannot exceed 20 characters" })
      .optional(),

    // Current Employment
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
    onBoardingReviewerConfirmed: z.boolean(),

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

    // Visa Status Flags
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
    hcuSlotNotAvailable: z.boolean().optional(),

    // Flight Details
    flightNumber: z.string().max(50).optional(),
    departureDateTime: DateSchema.optional(),
    arrivalDateTime: DateSchema.optional(),
    departureLocation: z.string().max(100).optional(),
    arrivalLocation: z.string().max(100).optional(),

    airMailNumber: z.string().optional(),

    // Relations
    visaImmigration: z
      .array(VisaImmigrationSchema)
      .max(10, { message: "Cannot have more than 10 visa immigration records" })
      .optional(),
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
    allowances: z
      .array(
        z.object({
          allowanceType: z
            .string()
            .min(1, { message: "Allowance type is required" }),
          amount: z.string().min(1, { message: "Amount is required" }),
          currencyType: z.string().max(10).optional(),
        }),
      )
      .max(10, { message: "Cannot have more than 10 allowances" })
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
    documents: z
      .array(
        z.object({
          documentType: z
            .string()
            .min(1, { message: "Document type is required" }),
          fileName: z.string().min(1, { message: "File name is required" }),
          fileKey: z.string().min(1, { message: "File key is required" }),
          fileSize: z.number().optional(),
          mimeType: z.string().optional(),
          notes: z.string().optional(),
        }),
      )
      .optional(),
    inductionCompleted: z.boolean().default(false),
    inductionDate: z.coerce.date().nullable().optional(),
    inductionBooked: z.boolean().default(false),
    inductionBookedDate: z.coerce.date().nullable().optional(),
    inductionBookingNotes: z.string().nullable().optional(),
  })
  .superRefine((data, ctx) => {
    // Province required for non-expat
    if (!data.isExpat && !data.province) {
      ctx.addIssue({
        path: ["province"],
        message: "Province is required for local employees",
        code: z.ZodIssueCode.custom,
      });
    }

    // Visa immigration required for expat
    if (data.isExpat && !data.visaImmigration) {
      ctx.addIssue({
        path: ["visaImmigration"],
        message: "Visa & Immigration details are required for expat employees",
        code: z.ZodIssueCode.custom,
      });
    }

    // Contract end date must be after commencement date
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

    // Education date validation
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

    // NIC/Passport format
    const nicPassportRegex = /^[A-Za-z0-9\-]+$/;
    if (!nicPassportRegex.test(data.nicOrPassport)) {
      ctx.addIssue({
        path: ["nicOrPassport"],
        message:
          "NIC or Passport can only contain letters, numbers, and hyphens",
        code: z.ZodIssueCode.custom,
      });
    }

    // TIN format

    // if (!tinRegex.test(data.tinNumber)) {
    //   ctx.addIssue({
    //     path: ["tinNumber"],
    //     message: "TIN number can only contain letters, numbers, and hyphens",
    //     code: z.ZodIssueCode.custom,
    //   });
    // }

    // Passport number uniqueness in visa immigration
    if (data.visaImmigration && data.visaImmigration.length > 0) {
      const seen = new Map<string, number>();
      data.visaImmigration.forEach((visa, index) => {
        const passport = visa.passportNumber.trim();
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
  });

/* ==================== UPDATE EMPLOYEE SCHEMA ==================== */

export const UpdateEmployeeSchema = z
  .object({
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
      .max(100)
      .optional(),
    howDidYouHear: z.string().max(100).optional(),
    employmentStatus: EmploymentStatusEnum.optional(),

    // Personal Information
    fullName: z.string().min(1).max(150).optional(),
    nameWithInitials: z.string().min(1).max(100).optional(),
    calledName: z.string().min(1).max(100).optional(),
    dateOfBirth: DateOfBirth.optional(),
    placeOfBirth: z.string().min(1).max(100).optional(),
    gender: GenderEnum.optional(),
    maritalStatus: MaritalStatusEnum.optional(),
    religion: ReligionEnum.optional(),
    nationality: z.string().min(1).max(50).optional(),

    // Identification
    nicOrPassport: z.string().min(1).max(20).optional(),
    isPassport: z.boolean().optional(),
    tinNumber: z.string().min(1).max(20).optional(),

    // Contact Information
    contactNumber: PhoneSchema.optional(),
    email: EmailSchema.optional(),
    permanentAddress: z.string().min(1).max(1000).optional(),
    residentialAddress: z.string().min(1).max(1000).optional(),
    countryOfResidence: z.string().min(1).max(50).optional(),
    province: z.string().min(1).max(50).optional(),

    // Residency
    isExpat: z.boolean().optional(),
    entryType: EntryTypeEnum.optional(),
    activeCarder: z.boolean().optional(),

    // Inactive Status
    reasonForInactive: z.string().max(500).optional().nullable(),
    dateOfInactive: DateSchema.optional().nullable(),
    remark: z.string().max(1000).optional().nullable(),

    // Employment Details
    divisionCode: z.string().max(20).optional(),
    subdivisionCode: z.string().max(20).optional(),
    departmentId: z.string().optional(),
    designationId: z.string().optional(),
    grade: z.string().optional(),
    employmentType: EmploymentTypeEnum.optional(),
    commencementDate: DateSchema.optional(),
    joiningDate: DateSchema.optional().nullable(),
    groupDateOfJoin: DateSchema.optional().nullable(),
    contractEndDate: DateSchema.optional(),
    probationPeriod: z
      .string()
      .refine(isValidProbationDays, {
        message: "Probation period cannot exceed 365 days",
      })
      .optional(),
    shiftTime: z.string().optional(),
    workLocation: z.string().max(100).optional(),
    workEmail: z.string().email().max(100).optional(),

    // Compensation & Payroll
    basicSalary: z.string().optional(),
    epfEtfDeduction: z.string().optional(),
    otherAllowance: z.string().optional(),
    currencyType: z.string().max(10).optional(),

    // Bank Details
    bankName: z.string().max(100).optional(),
    bankAccountNumber: z.string().max(50).optional(),
    accountHolderName: z.string().max(100).optional(),
    bankBranch: z.string().max(100).optional(),
    bankCode: z.string().optional(),
    branchCode: z.string().max(20).optional(),
    swiftCode: z.string().max(20).optional(),

    // Current Employment
    currentCompanyName: z.string().max(100).optional(),
    currentHeadOrSupervisor: z.string().max(100).optional(),
    currentEmploymentPeriod: z.string().max(50).optional(),
    currentTelephoneNumber: z.string().max(20).optional(),
    currentPositionHeld: z.string().max(100).optional(),
    currentSalaryDrawn: z.string().optional(),
    currentReasonOfLeaving: z.string().max(200).optional(),

    // Health Information
    physicalDisability: z.string().max(200).optional(),
    majorIllnesses: z.string().max(200).optional(),
    onBoardingReviewerConfirmed: z.boolean().optional(),

    // Previous PCB Employment
    pcbDateOfAppointment: DateSchema.optional(),
    pcbPosition: z.string().max(100).optional(),
    pcbDivision: z.string().max(100).optional(),

    // Document Flags
    policeClearanceCertificate: z.boolean().optional(),
    nicOrPassportDoc: z.boolean().optional(),

    // Visa Status Flags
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
    hcuSlotNotAvailable: z.boolean().optional(),

    // Flight Details
    flightNumber: z.string().max(50).optional(),
    departureDateTime: DateSchema.optional(),
    arrivalDateTime: DateSchema.optional(),
    departureLocation: z.string().max(100).optional(),
    arrivalLocation: z.string().max(100).optional(),

    // Relations (upserted by id when provided; nothing is deleted just for being absent)
    visaImmigration: z.array(EmployeeVisaImmigrationSchema).max(10).optional(),
    // Ids of visaImmigration records (self/dependants) explicitly removed by the user,
    // so the backend deletes exactly those rows instead of any merely absent from the payload.
    removedVisaImmigrationIds: z.array(z.string()).max(10).optional(),
    emergencyContacts: z.array(EmergencyContactSchema).max(5).optional(),
    languageSkills: z.array(LanguageSkillSchema).max(10).optional(),
    computerSkills: z.array(ComputerSkillSchema).max(20).optional(),
    previousEmployments: z.array(PreviousEmploymentSchema).max(10).optional(),
    educations: z.array(EducationSchema).max(10).optional(),
    personalReferences: z.array(PersonalReferenceSchema).max(5).optional(),
    allowances: z
      .array(
        z.object({
          allowanceType: z.string().min(1),
          amount: z.string().min(1),
          currencyType: z.string().max(10).optional(),
        }),
      )
      .max(10)
      .optional(),
    variablePays: z
      .array(
        z.object({
          variableType: VariablePayTypeEnum,
          amount: z.string().min(1),
          currencyType: z.string().max(10).optional(),
        }),
      )
      .max(10)
      .optional(),
  })
  .superRefine((data, ctx) => {
    // Contract end date must be after commencement date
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

    // Education date validation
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

    // NIC/Passport format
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

    // TIN format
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
  });

/* ==================== UPDATE EMPLOYMENT STATUS SCHEMA ==================== */

export const UpdateEmploymentStatusSchema = z.object({
  employmentStatus: EmploymentStatusEnum,
});

/* ==================== TYPES ==================== */

export type CreateEmployeeInput = z.infer<typeof CreateEmployeeSchema>;
export type UpdateEmployeeInput = z.infer<typeof UpdateEmployeeSchema>;
export type UpdateEmploymentStatusInput = z.infer<
  typeof UpdateEmploymentStatusSchema
>;
