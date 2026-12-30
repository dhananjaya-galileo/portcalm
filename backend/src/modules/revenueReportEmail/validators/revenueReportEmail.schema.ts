import { z } from "zod";

export const updateRevenueReportEmailSettingSchema = z.object({
  isActive: z.boolean(),
  // Capped at 28 so the cut-off exists in every month
  cutoffDay: z.number().int().min(1).max(28),
  sendTime: z.string().regex(/^([01]\d|2[0-3]):[0-5]\d$/, "Send time must be HH:mm"),
  stakeholderUserIds: z.array(z.string().uuid()).min(1, "Select at least one stakeholder").max(100),
});

export type UpdateRevenueReportEmailSettingInput = z.infer<typeof updateRevenueReportEmailSettingSchema>;

export const searchStakeholderUsersQuerySchema = z.object({
  search: z.string().trim().max(100).optional(),
});
