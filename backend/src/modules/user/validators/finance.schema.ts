import { z } from "zod";

/* ---------------- ENUMS ---------------- */
export const FeePeriodicityEnum = z.enum(["ONE_TIME", "MONTHLY", "ANNUAL"]);
export const CurrencyTypeEnum = z.enum(["USD", "PERCENTAGE"]);
export const FeeCategoryEnum = z.enum(["FIXED", "LOCAL_EMPLOYEE", "EXPAT_EMPLOYEE"]);
export const FeeTypeEnum = z.enum([
  "REGISTRATION",
  "SERVICE_FEE",
  "SECURITY_DEPOSIT",
  "ONBOARDING_FEE",
  "HR_MANAGEMENT",
  "VISA_PROCESSING",
  "CUSTOM",
]);

/* ---------------- FEE ITEM SCHEMA (flat row — matches DB) ---------------- */
export const feeItemSchema = z.object({
  category: FeeCategoryEnum,
  feeType: FeeTypeEnum,
  feeName: z.string().min(1).optional(), // required only when feeType = CUSTOM
  amount: z.number().nonnegative("Amount must be a non-negative number"),
  currencyType: CurrencyTypeEnum,
  periodicity: FeePeriodicityEnum,
  sortOrder: z.number().int().optional(),
});

/* ---------------- SUB SCHEMAS ---------------- */
const DivisionSchema = z.object({
  companyName: z.string().min(1, "Name is required"),
  registrationNumber: z.string().min(1, "Registration number is required"),
  ownerName: z.string().min(1, "Owner name is required"),
  phone: z.string().min(7, "Phone number must be at least 7 characters"),
  email: z.string().email("Invalid email format"),
  productCode: z.string().min(1, "Product code is required").optional(),
  address: z.string().min(1, "Address is required").optional(),
  countryName: z.string("Country name is required"),
  signedDate: z.string().optional(),
  agreementValidityPeriod: z.string().optional(),
});

// Update Company Schema (all fields optional)
const UpdateCompanySchema = z.object({
  companyName: z.string().min(1, "Name is required").optional(),
  registrationNumber: z
    .string()
    .min(1, "Registration number is required")
    .optional(),
  ownerName: z.string().min(1, "Owner name is required").optional(),
  phone: z
    .string()
    .min(7, "Phone number must be at least 7 characters")
    .optional(),
  email: z.string().email("Invalid email format").optional(),
  productCode: z.string().min(1, "Product code is required").optional(),
  address: z.string().min(1, "Address is required").optional(),
  isActive: z.boolean().optional(),
  countryName: z.string("Country name is required"),
  signedDate: z.string().optional(),
  agreementValidityPeriod: z.string().optional(),
});

const locationFieldSchema = z
  .union([z.string(), z.array(z.string())])
  .transform((v) => {
    const arr = Array.isArray(v) ? v : v ? [v] : [];
    return arr.map((s) => s.trim()).filter((s) => s.length > 0);
  })
  .refine((arr) => arr.length > 0, { message: "At least one location is required" })
  .refine((arr) => arr.every((s) => s.length >= 5), {
    message: "Each location must be at least 5 characters",
  });

const SubDivisionSchema = z.object({
  lobName: z.string().min(1, "Subdivision name is required"),
  lobCode: z.string().min(1, "LOB code is required"),
  location: locationFieldSchema,
  hrbpId: z.string().uuid("Invalid HRBP ID format").optional(),
  hrbpHeadId: z.string().uuid("Invalid HRBP Head ID format").optional(),
  divisionHeadId: z.string().uuid("Invalid Division Head ID format").optional(),
  divisionErId: z.string().uuid("Invalid Division ER ID format").optional(),
  shiftTime: z
    .union([z.string(), z.array(z.string())])
    .optional()
    .transform((v) =>
      v === undefined ? undefined : Array.isArray(v) ? v : v ? [v] : []
    ),
});

// Update SubDivision Schema (includes id field for updates)
// shiftTime: optional; API may receive string (client) or array (e.g. from DB); Prisma expects string[]
const UpdateSubDivisionSchema = z.object({
  id: z.string().uuid("Invalid subdivision ID format").optional(), // If present, it's an update
  lobName: z.string().min(1, "Subdivision name is required").optional(),
  lobCode: z.string().min(1, "LOB code is required").optional(),
  location: z
    .union([z.string(), z.array(z.string())])
    .optional()
    .transform((v) => {
      if (v === undefined) return undefined;
      const arr = Array.isArray(v) ? v : v ? [v] : [];
      const trimmed = arr.map((s) => s.trim()).filter((s) => s.length > 0);
      return trimmed.length > 0 ? trimmed : undefined;
    }),
  shiftTime: z
    .union([z.string(), z.array(z.string())])
    .optional()
    .transform((v) =>
      v === undefined ? undefined : Array.isArray(v) ? v : v ? [v] : []
    ),
  hrbpId: z.string().uuid("Invalid HRBP ID format").optional(),
  hrbpHeadId: z.string().uuid("Invalid HRBP Head ID format").optional(),
  divisionHeadId: z.string().uuid("Invalid Division Head ID format").optional(),
  divisionErId: z.string().uuid("Invalid Division ER ID format").optional(),
  isActive: z.boolean().optional(),
});

/* ---------------- MAIN REQUEST BODY ---------------- */
export const createDivisionSchema = z.object({
  company: DivisionSchema,
  subDivisions: z.array(SubDivisionSchema).optional(),
  feeConfiguration: z.array(feeItemSchema).optional(),
});

/** Adds a single sub-division to an existing division (no other division fields). */
export const addSubDivisionSchema = z.object({
  lobName: z.string().trim().min(1, "Subdivision name is required").max(50),
  lobCode: z.string().trim().min(1, "LOB code is required").max(50),
  location: locationFieldSchema,
});

export const addSubDivisionParamSchema = z.object({
  id: z.string().uuid("Invalid division ID format"),
});

export const updateDivisionSchema = z.object({
  company: UpdateCompanySchema.optional(),
  subDivisions: z.array(UpdateSubDivisionSchema).optional(),
  feeConfiguration: z.array(feeItemSchema).optional(),
});

export const updateEmployeeIdRangeSchema = z.object({
  employeeNoStart: z.coerce.number().int().positive("employeeNoStart must be a positive integer"),
  employeeNoEnd: z.coerce.number().int().positive("employeeNoEnd must be a positive integer"),
}).refine((data) => data.employeeNoEnd > data.employeeNoStart, {
  message: "employeeNoEnd must be greater than employeeNoStart",
  path: ["employeeNoEnd"],
});

export const updateSubDivisionShiftTimeSchema = z.object({
  shiftTime: z
    .array(z.string().min(1))
    .min(1, "At least one shift time is required"),
});

/* ---------------- TYPE EXPORT ---------------- */
export type CreateCompanyRequestDto = z.infer<typeof createDivisionSchema>;
