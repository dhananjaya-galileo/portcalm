import { z } from "zod";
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
  VisaImmigrationEditSchema,
} from "../../onboarding/validators/candidate.schema";

/* ==================== COMMON ==================== */

const EmailSchema = z
  .string()
  .email({ message: "Invalid email address" })
  .max(100, { message: "Email cannot exceed 100 characters" });

const PhoneSchema = z
  .string()
  .min(7, { message: "Phone number must be at least 7 digits" })
  .max(20, { message: "Phone number cannot exceed 20 digits" })
  .regex(/^[0-9+\-\s()]+$/, {
    message:
      "Phone number can only contain numbers, spaces, +, -, and parentheses",
  });

/* ==================== UPDATE CANDIDATE SCHEMA (Super Admin) ==================== */

export const UpdateCandidateByAdminSchema = z
  .object({
    // Employee/HR Identifiers
    employeeId: z.string().max(50).optional(),
    employeeNo: z.string().max(50).optional(),
    hrNo: z.string().max(50).optional(),

    // Position & Application Info
    positionAppliedFor: z.string().min(1).max(100).optional(),
    howDidYouHear: z.string().max(100).optional(),

    // Personal Information
    fullName: z.string().min(1).max(150).optional(),
    nameWithInitials: z.string().min(1).max(100).optional(),
    calledName: z.string().min(1).max(100).optional(),
    dateOfBirth: DateOfBirth.optional(),
    placeOfBirth: z.string().min(1).max(100).optional(),
    gender: GenderEnum.optional(),
    maritalStatus: MaritalStatusEnum.optional(),
    religion: ReligionEnum.optional(),
    otherReligion: z.string().max(50).optional(),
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

    // Employment Details
    divisionCode: z.string().max(20).optional(),
    subdivisionCode: z.string().max(20).optional(),
    departmentId: z.string().optional(),
    designationId: z.string().optional(),
    grade: z.string().optional(),
    employmentType: EmploymentTypeEnum.optional(),
    commencementDate: DateSchema.optional(),
    joiningDate: DateSchema.optional().nullable(),
    contractEndDate: DateSchema.optional(),
    probationPeriod: z.string().max(365).optional(),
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

    // Previous PCB Employment
    pcbDateOfAppointment: DateSchema.optional(),
    pcbPosition: z.string().max(100).optional(),
    pcbDivision: z.string().max(100).optional(),

    // Document Flags
    policeClearanceCertificate: z.boolean().optional(),
    nicOrPassportDoc: z.boolean().optional(),

    // Flight Details
    flightNumber: z.string().max(50).optional(),
    departureDateTime: DateSchema.optional(),
    arrivalDateTime: DateSchema.optional(),
    departureLocation: z.string().max(100).optional(),
    arrivalLocation: z.string().max(100).optional(),

    // Relations (upserted by id when provided; nothing is deleted just for being absent)
    visaImmigration: z.array(VisaImmigrationEditSchema).max(10).optional(),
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

export type UpdateCandidateByAdminInput = z.infer<
  typeof UpdateCandidateByAdminSchema
>;
