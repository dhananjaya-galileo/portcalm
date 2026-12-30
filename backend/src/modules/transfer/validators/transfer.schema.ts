import { z } from "zod";

export const initiateTransferSchema = z.object({
  employeeId: z.string().uuid("Invalid employee ID"),
  fromSubdivisionCode: z.string().min(1, "From subdivision code is required"),
  toSubdivisionCode: z.string().min(1, "To subdivision code is required"),
  remarks: z.string().optional(),
  effectiveTransferDate: z.coerce.date({ error: "Effective transfer date is required" }),
  reason: z.string().min(1, "Reason for transfer is required"),
  newDesignationId: z.string().uuid("Invalid designation ID").optional(),
  newBasicSalary: z.string().optional(),
  newGrade: z.string().optional(),
});

export const moveOutChecklistSchema = z.object({
  lastWorkingDate: z.coerce.date(),
  isSalaryAllowancesVerified: z.boolean(),
  isReimbursementsCleared: z.boolean(),
  isAssetsReturned: z.boolean(),
  isPipApplicable: z.boolean(),
  isPipCompleted: z.boolean(),
  isDisciplinaryCasesReviewed: z.boolean(),
  isOutstandingTasksCompleted: z.boolean(),
  remarks: z.string().optional(),
});

export const moveInFormSchema = z.object({
  joiningDate: z.coerce.date().optional(),
  designationId: z.string().uuid("Invalid designation ID").optional(),
  reportingManagerUserId: z.string().uuid("Invalid reporting manager").optional(),
  shiftTime: z.string().optional(),
  departmentId: z.string().uuid("Invalid department ID").optional(),
  revisedBasicSalary: z.string().optional(),
  revisedGrade: z.string().optional(),
  otherInfo: z.string().optional(),
  revisedAllowances: z
    .array(
      z.object({
        allowanceType: z.string().min(1),
        amount: z.string().min(1),
        currencyType: z.string().optional(),
      }),
    )
    .optional(),
});

export const approveTransferSchema = z.object({
  comment: z.string().optional(),
});

export const rejectTransferSchema = z.object({
  comment: z.string().min(1, "Comment is required for rejection"),
});

export const updateLetterSettingsSchema = z.object({
  approverRole: z.enum(["GM", "CEO", "COO", "SENIOR_MANAGER_HR", "GENERAL_HR_MANAGER"]),
});
