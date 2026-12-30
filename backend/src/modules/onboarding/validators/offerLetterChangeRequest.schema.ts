import { z } from "zod";

export const SubmitOfferLetterChangeRequestSchema = z
  .object({
    changeType: z.enum([
      "DATE_OF_JOINING",
      "DESIGNATION",
      "SALARY",
      "CONTRACT_PERIOD",
      "OTHER",
    ]),
    requestedDetails: z.string().min(1, { message: "Details are required" }),
  })
  .strict();

export const RejectOfferLetterChangeRequestSchema = z
  .object({
    comment: z.string().min(1, { message: "Rejection reason is required" }),
  })
  .strict();

export type SubmitOfferLetterChangeRequestInput = z.infer<
  typeof SubmitOfferLetterChangeRequestSchema
>;

export type RejectOfferLetterChangeRequestInput = z.infer<
  typeof RejectOfferLetterChangeRequestSchema
>;
