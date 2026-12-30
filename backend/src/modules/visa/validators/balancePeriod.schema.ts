import { z } from "zod";

// Chosen when the RV stamp is uploaded. STAMPED is set by the system once the
// balance period is stamped, never by a form.
export const BalancePeriodStatusInputEnum = z.enum(["NOT_REQUIRED", "REQUIRED"]);

export const ListBalancePeriodQuerySchema = z.object({
  page: z.coerce.number().int().min(1).default(1),
  limit: z.coerce.number().int().min(1).max(100).default(10),
  // Whose visa: the employee's own (SELF) or a dependant's
  holder: z.enum(["EMPLOYEE", "DEPENDANT"]).default("EMPLOYEE"),
  // UPCOMING: RV expiring within 3 months (or overdue), passport not yet sent to DIE.
  // ALL: every pending one. STAMPED: balance period already stamped.
  view: z.enum(["UPCOMING", "ALL", "STAMPED"]).default("UPCOMING"),
  // Name, EPF, NIC/passport no., email or the visa holder's passport
  search: z.string().trim().max(100).optional(),
  divisionCode: z.string().trim().min(1).max(50).optional(),
  subdivisionCode: z.string().trim().min(1).max(50).optional(),
});

export const SetBalancePeriodPassportSubmissionSchema = z
  .object({
    balancePeriodPassportSubmissionDate: z.coerce
      .date({ error: "Passport submission date is invalid" })
      .refine((d) => d.getTime() <= Date.now(), "Passport submission date cannot be in the future"),
  })
  .strict();

// Multipart form fields (the stamp file is "stamp")
export const UploadBalancePeriodStampSchema = z
  .object({
    residenceVisaIssuedDate: z.coerce
      .date({ error: "Issue date is invalid" })
      .refine((d) => d.getTime() <= Date.now(), "Issue date cannot be in the future"),
    residenceVisaExpiryDate: z.coerce.date({ error: "Expiry date is invalid" }),
    // Defaults to the current RV number when DIE keeps it
    residenceVisaNumber: z.string().trim().min(1).max(50).optional(),
  })
  .strict()
  .refine((d) => d.residenceVisaExpiryDate > d.residenceVisaIssuedDate, {
    message: "Expiry date must be after the issue date",
    path: ["residenceVisaExpiryDate"],
  });

export type UploadBalancePeriodStampInput = z.infer<typeof UploadBalancePeriodStampSchema>;
export type ListBalancePeriodQuery = z.infer<typeof ListBalancePeriodQuerySchema>;
export type SetBalancePeriodPassportSubmissionInput = z.infer<typeof SetBalancePeriodPassportSubmissionSchema>;
