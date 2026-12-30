import { z } from "zod";

export const UpdateOfferAutoWithdrawSettingsSchema = z.object({
  enabled: z.boolean(),
  withdrawCalendarDays: z.coerce
    .number()
    .int("Auto-withdrawal days must be a whole number")
    .min(1, "Auto-withdrawal days must be at least 1")
    .max(365, "Auto-withdrawal days cannot exceed 365"),
});

export type UpdateOfferAutoWithdrawSettingsInput = z.infer<
  typeof UpdateOfferAutoWithdrawSettingsSchema
>;
