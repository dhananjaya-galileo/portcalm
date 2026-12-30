import { z } from "zod";
import {
  DateSchema,
  EducationLevelEnum,
  ProficiencyLevelEnum,
  SkillLevelEnum,
} from "./candidate.schema";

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

/* ==================== NESTED SCHEMAS ==================== */

const EmergencyContactSchema = z.object({
  id: z.string().uuid().optional(),
  emergencyContactName: z
    .string()
    .max(100, {
      message: "Emergency contact name cannot exceed 100 characters",
    })
    .optional(),
  emergencyRelationship: z
    .string()
    .max(50, { message: "Emergency relationship cannot exceed 50 characters" })
    .optional(),
  emergencyAddress: z
    .string()
    .max(200, { message: "Emergency address cannot exceed 200 characters" })
    .optional(),
  emergencyEmail: EmailSchema.optional(),
  emergencyOfficeNo: z
    .string()
    .max(20, { message: "Emergency office number cannot exceed 20 characters" })
    .optional(),
  emergencyMobileNo: PhoneSchema.optional(),
});

const LanguageSkillSchema = z.object({
  id: z.string().uuid().optional(),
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

const ComputerSkillSchema = z.object({
  id: z.string().uuid().optional(),
  skillName: z
    .string()
    .min(1, { message: "Skill name is required" })
    .max(100, { message: "Skill name cannot exceed 100 characters" }),
  proficiency: SkillLevelEnum,
});

const EducationSchema = z.object({
  id: z.string().uuid().optional(),
  educationType: EducationLevelEnum,
  institution: z
    .string()
    .min(1, { message: "Institution name is required" })
    .max(100, { message: "Institution cannot exceed 100 characters" }),
  yearFrom: DateSchema,
  yearTo: DateSchema.optional(),
});

const PersonalReferenceSchema = z.object({
  id: z.string().uuid().optional(),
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
  isFormerEmployer: z.boolean().optional(),
});

const PreviousEmploymentSchema = z.object({
  id: z.string().uuid().optional(),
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

/* ==================== MAIN CANDIDATE FORM UPDATE SCHEMA ==================== */

export const CandidateFormUpdateSchema = z
  .object({
    // Emergency Contacts
    emergencyContacts: z
      .array(EmergencyContactSchema)
      .max(5, { message: "Cannot have more than 5 emergency contacts" })
      .optional(),

    // Language Skills
    languageSkills: z
      .array(LanguageSkillSchema)
      .max(10, { message: "Cannot have more than 10 language skills" })
      .optional(),

    // Computer Skills
    computerSkills: z
      .array(ComputerSkillSchema)
      .max(20, { message: "Cannot have more than 20 computer skills" })
      .optional(),

    // Employee Details (Bank)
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

    // Education Qualification
    educations: z
      .array(EducationSchema)
      .max(10, { message: "Cannot have more than 10 education entries" })
      .optional(),

    // Health Declaration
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

    // Personal References
    personalReferences: z
      .array(PersonalReferenceSchema)
      .max(5, { message: "Cannot have more than 5 personal references" })
      .optional(),

    // Previous Employment with Port City BPO
    pcbDateOfAppointment: DateSchema.optional(),
    pcbPosition: z
      .string()
      .max(100, { message: "PCB position cannot exceed 100 characters" })
      .optional(),
    pcbDivision: z
      .string()
      .max(100, { message: "PCB division cannot exceed 100 characters" })
      .optional(),

    // Previous Employments
    previousEmployments: z
      .array(PreviousEmploymentSchema)
      .max(10, { message: "Cannot have more than 10 previous employments" })
      .optional(),
  })
  .superRefine((data, ctx) => {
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
  });

export type CandidateFormUpdateInput = z.infer<
  typeof CandidateFormUpdateSchema
>;
