import { z } from "zod";

export const GenerateArrivalLetterSchema = z.object({
  arrivalDate: z.string().regex(/^\d{4}-\d{2}-\d{2}$/, "Invalid date format (YYYY-MM-DD)"),
  isUrgent: z.boolean().optional().default(false),
});

export const ApproveArrivalLetterSchema = z.object({
  signatureUrl: z.string().optional(),
  comment: z.string().optional(),
});

export const SendArrivalLetterToDieSchema = z.object({
  recipientEmails: z.array(z.string().email()).optional(),
  ccEmails: z.array(z.string().email()).optional(),
});

export const MarkArrivedSchema = z.object({
  scope: z.enum(["CANDIDATE", "EMPLOYEE", "DEPENDANT"]),
  arrivalDateTime: z.string().optional(),
  actualArrivalDate: z.string().optional(),
});

export const UpdateArrivalLetterSettingSchema = z.object({
  dieRecipientEmails: z.array(z.string().email()).optional(),
  internalCcEmails: z.array(z.string().email()).optional(),
  dailyCutoffTime: z.string().regex(/^\d{2}:\d{2}$/, "Format must be HH:mm").optional(),
  leadDaysForGeneration: z.number().int().min(1).max(30).optional(),
  leExpiringWarningDays: z.number().int().min(1).max(30).optional(),
  letterAddress: z.string().optional(),
  signatoryName: z.string().optional(),
  signatoryTitle: z.string().optional(),
  signatoryPhone: z.string().optional(),
  hrHotline: z.string().optional(),
  visaOpsContact: z.string().optional(),
  ccLine: z.string().optional(),
  approverRoleId: z.string().optional().nullable(),
});

