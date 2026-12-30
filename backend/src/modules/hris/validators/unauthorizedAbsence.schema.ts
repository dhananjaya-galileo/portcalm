import { z } from "zod";

export const CreateUnauthorizedAbsenceCaseSchema = z
  .object({
    employeeId: z.string().uuid("Invalid employee ID"),
    absenceStartDate: z.coerce.date({ message: "Invalid absence start date" }),
  })
  .strict();
export type CreateUnauthorizedAbsenceCaseInput = z.infer<
  typeof CreateUnauthorizedAbsenceCaseSchema
>;

export const RecordContactAttemptSchema = z
  .object({
    contactStatus: z.enum(["REACHED", "NOT_REACHED", "NO_RESPONSE"], {
      message: "Contact status must be REACHED, NOT_REACHED, or NO_RESPONSE",
    }),
    remarks: z.string().trim().min(1, "Remarks are mandatory"),
  })
  .strict();
export type RecordContactAttemptInput = z.infer<typeof RecordContactAttemptSchema>;

export const RecordReturnToWorkSchema = z
  .object({
    returnToWorkDate: z.coerce.date({ message: "Invalid return-to-work date" }),
  })
  .strict();
export type RecordReturnToWorkInput = z.infer<typeof RecordReturnToWorkSchema>;

export const DivisionHeadApproveNoticeSchema = z
  .object({
    approved: z.boolean(),
    comment: z.string().trim().optional(),
  })
  .strict()
  .superRefine((data, ctx) => {
    if (!data.approved && !data.comment) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        path: ["comment"],
        message: "Comment is mandatory when rejecting",
      });
    }
  });
export type DivisionHeadApproveNoticeInput = z.infer<
  typeof DivisionHeadApproveNoticeSchema
>;

export const HrOpsProcessNoticeSchema = z
  .object({
    stage: z.enum(["FIRST", "FINAL", "TERMINATION"], {
      message: "Stage must be FIRST, FINAL, or TERMINATION",
    }),
    reportByDate: z.coerce.date({ message: "Invalid report-by date" }),
  })
  .strict();
export type HrOpsProcessNoticeInput = z.infer<typeof HrOpsProcessNoticeSchema>;

// approve-letter is a multipart route (signature file upload), so `approved`
// arrives as the string "true"/"false" rather than a real boolean.
export const ApproveNoticeLetterSchema = z
  .object({
    approved: z
      .union([z.boolean(), z.enum(["true", "false"])])
      .transform((v) => (typeof v === "boolean" ? v : v === "true")),
    stage: z.enum(["FIRST", "FINAL", "TERMINATION"], {
      message: "Stage must be FIRST, FINAL, or TERMINATION",
    }),
    comment: z.string().trim().optional(),
  })
  .strict()
  .superRefine((data, ctx) => {
    if (!data.approved && !data.comment) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        path: ["comment"],
        message: "Comment is mandatory when rejecting",
      });
    }
  });
export type ApproveNoticeLetterInput = z.infer<typeof ApproveNoticeLetterSchema>;

export const CloseRejectedCaseSchema = z
  .object({
    remark: z.string().trim().min(1, "Remark is mandatory"),
  })
  .strict();
export type CloseRejectedCaseInput = z.infer<typeof CloseRejectedCaseSchema>;

export const RecordRegisteredPostDispatchSchema = z
  .object({
    dispatchDate: z.coerce.date({ message: "Invalid dispatch date" }),
    trackingNumber: z.string().trim().optional(),
  })
  .strict();
export type RecordRegisteredPostDispatchInput = z.infer<
  typeof RecordRegisteredPostDispatchSchema
>;
