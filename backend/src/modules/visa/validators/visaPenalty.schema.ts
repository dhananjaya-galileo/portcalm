import { z } from "zod";

const PenaltyTypeEnum = z.enum(["RV", "RRV", "BALANCE_PERIOD"]);

export const ListVisaPenaltiesQuerySchema = z
  .object({
    page: z.coerce.number().int().min(1).default(1),
    limit: z.coerce.number().int().min(1).max(100).default(10),
    // Name, EPF, NIC/passport no., email or the visa holder's passport
    search: z.string().trim().max(100).optional(),
    // ACTIVE = still to be cleared, CLEARED = billed to the division
    status: z.enum(["ACTIVE", "CLEARED", "WAIVED"]).optional(),
    penaltyType: PenaltyTypeEnum.optional(),
    // Whose visa: the employee's own (SELF) or a dependant's
    holder: z.enum(["EMPLOYEE", "DEPENDANT"]).optional(),
    divisionCode: z.string().trim().min(1).max(50).optional(),
    subdivisionCode: z.string().trim().min(1).max(50).optional(),
    minAmount: z.coerce.number().min(0).max(100000).optional(),
    maxAmount: z.coerce.number().min(0).max(100000).optional(),
  })
  .refine(
    (q) => q.minAmount === undefined || q.maxAmount === undefined || q.minAmount <= q.maxAmount,
    { message: "Minimum amount cannot be more than the maximum", path: ["minAmount"] },
  );

export const VisaPenaltyIdParamsSchema = z.object({
  penaltyId: z.string().uuid("Invalid penalty id"),
});

// Amount and/or status. Same status rules as adding a penalty: CHARGED needs the billed
// date, WAIVED needs a reason.
export const UpdateVisaPenaltySchema = z
  .object({
    penaltyAmount: z.number().min(0, "Penalty amount cannot be negative").max(100000).optional(),
    status: z.enum(["ACTIVE", "WAIVED", "CHARGED"]).optional(),
    billedAt: z.coerce.date({ error: "Billed at date is invalid" }).optional(),
    remarks: z.string().trim().max(1000).optional(),
  })
  .strict()
  .refine((p) => p.status !== "CHARGED" || p.billedAt, {
    message: "Billed at date is required for a charged penalty",
    path: ["billedAt"],
  })
  .refine((p) => p.status !== "WAIVED" || p.remarks, {
    message: "A reason is required to waive a penalty",
    path: ["remarks"],
  });

export const WaiveVisaPenaltySchema = z
  .object({
    remarks: z.string().trim().min(1, "A reason is required to waive a penalty").max(1000),
  })
  .strict();

export const VisaImmigrationIdParamsSchema = z.object({
  visaImmigrationId: z.string().min(1, "Visa immigration id is required").max(64),
});

const pastDate = (label: string) =>
  z.coerce
    .date({ error: `${label} is invalid` })
    .refine((d) => d.getTime() <= Date.now(), `${label} cannot be in the future`);

export const SetDieSubmissionDateSchema = z
  .object({
    passportDieSubmissionDate: pastDate("DIE submission date"),
  })
  .strict();

export const SetBalancePeriodDieSubmissionDateSchema = z
  .object({
    balancePeriodDieSubmissionDate: pastDate("DIE submission date"),
  })
  .strict();

export const PenaltyPeopleQuerySchema = z.object({
  search: z.string().trim().min(2, "Type at least 2 characters").max(100),
});

/**
 * Super Admin adding a penalty by hand. The system calculates it from these
 * dates. The arrival date (RV) or RV expiry (RRV / BALANCE_PERIOD: the
 * 6-month RV) is only used when the person's record doesn't have one.
 */
export const ManualVisaPenaltySchema = z
  .object({
    visaImmigrationId: z.string().min(1, "Select a person").max(64),
    penaltyType: PenaltyTypeEnum,
    passportDieSubmissionDate: pastDate("DIE submission date"),
    arrivalDate: pastDate("Arrival date").optional(),
    rvExpiryDate: z.coerce.date({ error: "RV expiry date is invalid" }).optional(),
    // Optional starting state. CHARGED always saves as billed and needs the billed date;
    // WAIVED needs a reason, same as waiving an existing penalty.
    status: z.enum(["ACTIVE", "WAIVED", "CHARGED"]).optional(),
    isBilled: z.boolean().optional(),
    billedAt: z.coerce.date({ error: "Billed at date is invalid" }).optional(),
    remarks: z.string().trim().max(1000).optional(),
  })
  .strict()
  .refine((p) => p.status !== "CHARGED" || p.billedAt, {
    message: "Billed at date is required for a charged penalty",
    path: ["billedAt"],
  })
  .refine((p) => p.status !== "WAIVED" || p.remarks, {
    message: "A reason is required to waive a penalty",
    path: ["remarks"],
  });

export type ManualVisaPenaltyInput = z.infer<typeof ManualVisaPenaltySchema>;
export type ListVisaPenaltiesQuery = z.infer<typeof ListVisaPenaltiesQuerySchema>;
export type UpdateVisaPenaltyInput = z.infer<typeof UpdateVisaPenaltySchema>;
export type WaiveVisaPenaltyInput = z.infer<typeof WaiveVisaPenaltySchema>;
export type SetDieSubmissionDateInput = z.infer<typeof SetDieSubmissionDateSchema>;
export type SetBalancePeriodDieSubmissionDateInput = z.infer<typeof SetBalancePeriodDieSubmissionDateSchema>;
