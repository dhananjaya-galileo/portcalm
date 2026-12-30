import { z } from "zod";

const text = (label: string, max: number) =>
  z
    .string({ message: `${label} is required` })
    .trim()
    .min(1, { message: `${label} is required` })
    .max(max, { message: `${label} cannot exceed ${max} characters` });

export const CreateEmbassySchema = z
  .object({
    country: text("Country", 100),
    name: text("Name", 200),
    addressLine1: text("Address line 1", 300),
    addressLine2: z.string().trim().max(300).optional().nullable(),
  })
  .strict();

export const UpdateEmbassySchema = z
  .object({
    country: text("Country", 100).optional(),
    name: text("Name", 200).optional(),
    addressLine1: text("Address line 1", 300).optional(),
    addressLine2: z.string().trim().max(300).optional().nullable(),
    isActive: z.boolean().optional(),
  })
  .strict()
  .refine((v) => Object.keys(v).length > 0, { message: "Nothing to update" });

export const EmbassyIdParamSchema = z.object({ id: z.string().uuid({ message: "Invalid embassy id" }) });

export const ListEmbassyQuerySchema = z.object({
  country: z.string().trim().max(100).optional(),
  includeInactive: z
    .enum(["true", "false"])
    .optional()
    .transform((v) => v === "true"),
});

export type CreateEmbassyInput = z.infer<typeof CreateEmbassySchema>;
export type UpdateEmbassyInput = z.infer<typeof UpdateEmbassySchema>;
