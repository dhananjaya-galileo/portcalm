import { z } from "zod";

export const ListEmployeeChangeRequestsSchema = z.object({
  status: z.enum(["PENDING", "REVIEWED"]).optional(),
  page: z.coerce.number().int().min(1).optional(),
  limit: z.coerce.number().int().min(1).max(100).optional(),
});

export const ApproveEmployeeChangeRequestSchema = z.object({
  comment: z.string().trim().max(1000).optional(),
});

export const RejectEmployeeChangeRequestSchema = z.object({
  comment: z
    .string({ message: "A reason is required to reject" })
    .trim()
    .min(1, { message: "A reason is required to reject" })
    .max(1000),
});
