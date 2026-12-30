import { z } from "zod";

const isoDateString = z
  .string("Date is required")
  .refine((val) => !isNaN(Date.parse(val)), {
    message: "Must be a valid date (e.g. 2026-03-01 or 2026-03-01T00:00:00.000Z)",
  })
  .transform((val) => new Date(val));

const billingMonthString = z
  .string("billingMonth is required")
  .regex(/^\d{4}-(0[1-9]|1[0-2])$/, {
    message: "billingMonth must be in YYYY-MM format (e.g. 2026-03)",
  });

export const CreateBillingPeriodSchema = z
  .object({
    startDate: isoDateString,
    endDate: isoDateString,
    billingMonth: billingMonthString,
  })
  .strict()
  .refine((data) => data.endDate > data.startDate, {
    message: "endDate must be after startDate",
    path: ["endDate"],
  });

export const UpdateBillingPeriodSchema = z
  .object({
    startDate: isoDateString.optional(),
    endDate: isoDateString.optional(),
    billingMonth: billingMonthString.optional(),
  })
  .strict()
  .refine(
    (data) => {
      if (data.startDate && data.endDate) {
        return data.endDate > data.startDate;
      }
      return true;
    },
    {
      message: "endDate must be after startDate",
      path: ["endDate"],
    },
  );

export type CreateBillingPeriodInput = z.infer<typeof CreateBillingPeriodSchema>;
export type UpdateBillingPeriodInput = z.infer<typeof UpdateBillingPeriodSchema>;
