import { z } from "zod";

export const SIGNATORY_DOCUMENT_TYPES = [
  "OFFER-LOCAL",
  "CONTRACT-GEN",
  "ALLOW-CONF-HS",
  "TERM",
  "TERM-DET",
] as const;

const SignatoryDocumentItemSchema = z.object({
  id: z.string().uuid("Each document id must be a valid UUID"),
  documentType: z.enum(SIGNATORY_DOCUMENT_TYPES, {
    message: `documentType must be one of: ${SIGNATORY_DOCUMENT_TYPES.join(", ")}`,
  }),
});

export const BulkSignSignatoryDocumentsSchema = z.object({
  items: z
    .string({ error: "items field is required" })
    .transform((val, ctx) => {
      try {
        return JSON.parse(val);
      } catch {
        ctx.addIssue({
          code: z.ZodIssueCode.custom,
          message: "items must be a valid JSON array",
        });
        return z.NEVER;
      }
    })
    .pipe(
      z
        .array(SignatoryDocumentItemSchema, {
          error: "items must be an array",
        })
        .min(1, "At least one document is required")
        .max(50, "Maximum 50 documents can be signed at once")
        .transform((items) => {
          // Remove duplicate id + documentType pairs
          const seen = new Set<string>();
          return items.filter(({ id, documentType }) => {
            const key = `${id}::${documentType}`;
            if (seen.has(key)) return false;
            seen.add(key);
            return true;
          });
        }),
    ),
});

export type BulkSignSignatoryDocumentsDto = z.infer<
  typeof BulkSignSignatoryDocumentsSchema
>;
