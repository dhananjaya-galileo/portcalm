import { z } from "zod";
import { RV_BILLING_DATE_FIELD_KEYS } from "../config/rvBillingDateFields.config";

export const SetRvBillingDateFieldSchema = z
  .object({
    rvBillingDateField: z.enum(RV_BILLING_DATE_FIELD_KEYS as [string, ...string[]], {
      error: `rvBillingDateField must be one of: ${RV_BILLING_DATE_FIELD_KEYS.join(", ")}`,
    }),
    effectiveFromBillingPeriodId: z
      .string()
      .uuid("effectiveFromBillingPeriodId must reference a real billing period"),
  })
  .strict();

export type SetRvBillingDateFieldInput = z.infer<typeof SetRvBillingDateFieldSchema>;
