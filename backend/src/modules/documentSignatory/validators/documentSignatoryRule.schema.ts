import { z } from "zod";

const baseFields = {
  documentName: z.string().min(1, "Document name is required").max(150),
  fromSalary: z.number().nonnegative("From salary must be 0 or greater"),
  toSalary: z.number().positive().nullable().optional(),
  currencyType: z.string().min(1).max(10).default("USD"),
  signatory: z.string().min(1, "Signatory is required").max(150),
  isActive: z.boolean().optional().default(true),
};

export const CreateDocumentSignatoryRuleSchema = z
  .object(baseFields)
  .strict()
  .refine(
    (data) => data.toSalary === null || data.toSalary === undefined || data.toSalary > data.fromSalary,
    { message: "To salary must be greater than from salary", path: ["toSalary"] },
  );

export const UpdateDocumentSignatoryRuleSchema = z
  .object({
    documentName: baseFields.documentName.optional(),
    fromSalary: baseFields.fromSalary.optional(),
    toSalary: baseFields.toSalary,
    currencyType: baseFields.currencyType.optional(),
    signatory: baseFields.signatory.optional(),
    isActive: z.boolean().optional(),
  })
  .strict()
  .refine(
    (data) =>
      data.toSalary === null ||
      data.toSalary === undefined ||
      data.fromSalary === undefined ||
      data.toSalary > data.fromSalary,
    { message: "To salary must be greater than from salary", path: ["toSalary"] },
  );

export type CreateDocumentSignatoryRuleInput = z.infer<typeof CreateDocumentSignatoryRuleSchema>;
export type UpdateDocumentSignatoryRuleInput = z.infer<typeof UpdateDocumentSignatoryRuleSchema>;
