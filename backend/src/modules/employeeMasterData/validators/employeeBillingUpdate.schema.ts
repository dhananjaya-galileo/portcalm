import { z } from "zod";

// Dates stay strings here: updateEmployee re-parses them with UpdateEmployeeSchema.
const dateString = z
  .string()
  .trim()
  .refine((v) => !Number.isNaN(Date.parse(v)), { message: "Invalid date format" });

const nullableText = (max: number) => z.string().trim().max(max).nullable();
const RvApplicationType = z.enum(["FIRST_ISSUANCE", "EXTENSION"]).nullable();

const LeHistoriesSchema = z.array(
  z.object({ id: z.string().min(1).optional(), leIssueDate: dateString }).strict(),
);

/**
 * LEP / RVP data (rules/landingEndorsement.service.ts, rules/residentVisa.service.ts and
 * those reports). HR Data Analyst only. A previous RV without an id is a new record.
 */
const VisaBillingSchema = z
  .object({
    id: z.string().min(1),
    landingEndorsementIssuedDate: dateString.nullable(),
    residenceVisaApplicationType: RvApplicationType,
    residenceVisaIssuedDate: dateString.nullable(),
    residenceVisaPaymentDate: dateString.nullable(),
    residenceVisaValidityPeriod: nullableText(50),
    passportFullName: z.string().trim().min(1).max(150).optional(),
    passportNumber: z.string().trim().min(1).max(50).optional(),
    previousResidenceVisas: z.array(
      z
        .object({
          id: z.string().min(1).optional(),
          visaNumber: z.string().trim().min(1).max(50),
          residenceVisaApplicationType: RvApplicationType,
          issuedDate: dateString,
          expiryDate: dateString,
          visaPaymentDate: dateString.nullable(),
          residenceVisaValidityPeriod: nullableText(50),
        })
        .strict(),
    ),
    leHistories: LeHistoriesSchema,
  })
  .strict();

/**
 * The only employee fields Payroll Analyst / HR Data Analyst may edit: those that drive
 * ONB and HRM billing (rules/onboarding.service.ts, rules/hrManagementFee.service.ts)
 * or appear on those reports. Strict, so any other field is rejected.
 */
export const EmployeeBillingUpdateSchema = z
  .object({
    fullName: z.string().trim().min(1).max(150),
    employeeNo: z.string().trim().min(1).max(50).optional(),
    nicOrPassport: z
      .string()
      .trim()
      .min(1)
      .max(20)
      .regex(/^[A-Za-z0-9\-]+$/, {
        message: "NIC or Passport can only contain letters, numbers, and hyphens",
      }),
    isExpat: z.boolean(),
    divisionCode: z.string().trim().min(1).max(20),
    subdivisionCode: z.string().trim().min(1).max(20),
    commencementDate: dateString,
    joiningDate: dateString.nullable(),
    groupDateOfJoin: dateString.nullable(),
    activeCarder: z.boolean(),
    dateOfInactive: dateString.nullable(),
    healthCheckPassedDate: dateString.nullable().optional(),
    visas: z.array(VisaBillingSchema).max(10).optional(),
  })
  .strict()
  .refine((data) => data.activeCarder || !!data.dateOfInactive, {
    path: ["dateOfInactive"],
    message: "Date of inactive is required for an inactive employee",
  });

// Candidates are only billed for LEP: RVP needs a linked employee (rules/residentVisa.service.ts).
export const CandidateLeHistorySchema = z
  .object({
    visas: z
      .array(
        z
          .object({
            id: z.string().min(1),
            landingEndorsementType: z.enum(["FIRST_ISSUANCE", "REAPPLY"]).nullable(),
            landingEndorsementIssuedDate: dateString.nullable(),
            passportFullName: z.string().trim().min(1).max(150).optional(),
            passportNumber: z.string().trim().min(1).max(50).optional(),
            leHistories: LeHistoriesSchema,
          })
          .strict(),
      )
      .min(1)
      .max(10),
  })
  .strict();

export type EmployeeBillingUpdateInput = z.infer<typeof EmployeeBillingUpdateSchema>;
export type EmployeeVisaBillingInput = EmployeeBillingUpdateInput["visas"];
export type CandidateLeHistoryInput = z.infer<typeof CandidateLeHistorySchema>;
