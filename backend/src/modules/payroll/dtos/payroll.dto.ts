import { z } from "zod";
import {
  PayrollStatus,
  ApprovalAction,
  DeductionMode,
  ChecklistItem,
} from "../../../../prisma/generated/prisma/client";

/* -------------------------------------------------------------------------- */
/*                        PAYROLL CYCLE SCHEDULE                              */
/* -------------------------------------------------------------------------- */

export const SetCycleScheduleSchema = z.object({
  cycleStartDay: z.number().int().min(1, "Start day must be at least 1").max(31, "Start day must be between 1 and 31"),
  cycleEndDay: z.number().int().min(1, "End day must be at least 1").max(31, "End day must be between 1 and 31"),
  subdivisionCode: z.string().min(1).optional(), // auto-resolved for division roles
});

export type SetCycleScheduleInput = z.infer<typeof SetCycleScheduleSchema>;

/* -------------------------------------------------------------------------- */
/*                              PAYROLL CYCLE                                 */
/* -------------------------------------------------------------------------- */

export const CreateCycleSchema = z.object({
  month: z.number().int().min(1).max(12),
  year: z.number().int().min(2000).max(2100),
  // Optional for DIVISION_HEAD / DIVISION_ER — auto-resolved from their user record
  subdivisionCode: z.string().min(1).optional(),
  // Optional override — falls back to subdivision schedule if omitted
  cycleStartDay: z.number().int().min(1).max(31).optional(),
  cycleEndDay: z.number().int().min(1).max(31).optional(),
});

export const UpdateCycleStatusSchema = z.object({
  status: z.nativeEnum(PayrollStatus),
});

export const UpdateCyclePayPeriodSchema = z.object({
  startDate: z.string().datetime({ message: "startDate must be an ISO datetime string" }),
  endDate: z.string().datetime({ message: "endDate must be an ISO datetime string" }),
});

export type UpdateCyclePayPeriodInput = z.infer<typeof UpdateCyclePayPeriodSchema>;

export type CreateCycleInput = z.infer<typeof CreateCycleSchema>;

/* -------------------------------------------------------------------------- */
/*                            CYCLE APPROVAL                                  */
/* -------------------------------------------------------------------------- */

export const AdvanceCycleSchema = z
  .object({
    action: z.nativeEnum(ApprovalAction),
    comment: z.string().optional(),
  })
  .refine(
    (d) =>
      d.action !== ApprovalAction.REJECTED ||
      (d.comment && d.comment.trim().length > 0),
    { message: "Comment is required when rejecting", path: ["comment"] },
  );

export type AdvanceCycleInput = z.infer<typeof AdvanceCycleSchema>;

/* -------------------------------------------------------------------------- */
/*                            PAYROLL ATTENDANCE                              */
/* -------------------------------------------------------------------------- */

export const AttendanceEntrySchema = z.object({
  employeeId: z.string().uuid(),
  noPayDays: z.number().min(0),
  otHours: z.number().min(0),
  doubleOtHours: z.number().min(0),
  phDays: z.number().int().min(0),
  edpDays: z.number().int().min(0),
  daysPresent: z.number().int().min(0).optional(),
  daysAbsent: z.number().int().min(0).optional(),
  leavePaid: z.number().int().min(0).optional(),
  leaveUnpaid: z.number().int().min(0).optional(),
  lateMinutes: z.number().int().min(0).optional(),
  earlyMinutes: z.number().int().min(0).optional(),
  lateDeductionAmount: z.number().min(0).default(0),
  loanDeduction: z.number().min(0).default(0),
  mercantileDays: z.number().int().min(0).optional(),
  poyaDays: z.number().int().min(0).optional(),
  offDaysWorked: z.number().int().min(0).optional(),
  incentiveAmount: z.number().min(0).default(0),
  variableAllowanceAmount: z.number().min(0).default(0),
  conveyanceAllowanceAmount: z.number().min(0).default(0),
  balanceAnnualLeaveDays: z.number().int().min(0).default(0),
  earnedLeaveDays: z.number().min(0).optional(),
  stampDutyOverride: z.number().min(0).optional(),
  salaryAdjustmentArrears: z.number().min(0).default(0),
  noPayArrears: z.number().min(0).default(0),
});

export const SubmitAttendanceSchema = z.object({
  cycleId: z.string().uuid(),
  attendances: z.array(AttendanceEntrySchema).min(1),
});

export type AttendanceEntry = z.infer<typeof AttendanceEntrySchema>;
export type SubmitAttendanceInput = z.infer<typeof SubmitAttendanceSchema>;

/* -------------------------------------------------------------------------- */
/*                                PAYROLL                                     */
/* -------------------------------------------------------------------------- */

export const EarningSchema = z.object({
  type: z.string().min(1),
  amount: z.string().min(1),
});

export const DeductionSchema = z.object({
  type: z.string().min(1),
  amount: z.string().min(1),
});

export const CreatePayrollSchema = z.object({
  employeeId: z.string().uuid(),
  basicSalary: z.string().min(1),
  grossSalary: z.string().min(1),
  netSalary: z.string().min(1),
  epfEmployee: z.string().min(1),
  epfEmployer: z.string().min(1),
  etfEmployer: z.string().min(1),
  stampDuty: z.string().min(1),
  totalDeduction: z.string().min(1),
  earnings: z.array(EarningSchema).optional(),
  deductions: z.array(DeductionSchema).optional(),
});

export type CreatePayrollInput = z.infer<typeof CreatePayrollSchema>;

/* -------------------------------------------------------------------------- */
/*                           PAYROLL ADJUSTMENT                               */
/* -------------------------------------------------------------------------- */

export const CreateAdjustmentSchema = z.object({
  payrollId: z.string().uuid(),
  field: z.enum([
    "grossSalary",
    "netSalary",
    "basicSalary",
    "epfEmployee",
    "epfEmployer",
    "etfEmployer",
    "stampDuty",
    "totalDeduction",
  ]),
  newValue: z.string().min(1),
  reason: z.string().min(3),
});

export type CreateAdjustmentInput = z.infer<typeof CreateAdjustmentSchema>;

/* -------------------------------------------------------------------------- */
/*                         DIVISION PAYROLL RULE                              */
/* -------------------------------------------------------------------------- */

export const CreateDivisionRuleSchema = z.object({
  effectiveDate: z.string().datetime(),
  otMultiplier: z.number().positive().default(1.5),
  doubleOtMultiplier: z.number().positive().default(2.0),
  phMultiplier: z.number().positive().default(1.5),
  edpMultiplier: z.number().positive().default(2.0),
  mercantileMultiplier: z.number().positive().default(1.5),
  poyaMultiplier: z.number().positive().default(1.5),
  offDayMultiplier: z.number().positive().default(1.0),
  workingDaysPerMonth: z.number().int().positive().default(30),
  workingHoursPerMonth: z.number().int().positive().default(240),
  gracePeriodMinutes: z.number().int().min(0).default(0),
  lateDeductionMode: z.nativeEnum(DeductionMode).default(DeductionMode.NO_DEDUCTION),
  lateDeductionValue: z.number().min(0).default(0),
  earlyDeductionMode: z.nativeEnum(DeductionMode).default(DeductionMode.NO_DEDUCTION),
  earlyDeductionValue: z.number().min(0).default(0),
  epfEmployeeRate: z.number().min(0).max(1).default(0.08),
  epfEmployerRate: z.number().min(0).max(1).default(0.12),
  etfEmployerRate: z.number().min(0).max(1).default(0.03),
  roundingMode: z.enum(["HALF_UP", "FLOOR", "CEIL"]).default("HALF_UP"),
});

export type CreateDivisionRuleInput = z.infer<typeof CreateDivisionRuleSchema>;


/* -------------------------------------------------------------------------- */
/*                              BANK FILE                                     */
/* -------------------------------------------------------------------------- */

export const GenerateBankFileSchema = z.object({
  cycleId: z.string().uuid(),
  bankName: z.string().optional(),
  format: z.enum(["GENERIC", "BOC", "SAMPATH", "HNB", "PEOPLES"]).default("GENERIC"),
});

export type GenerateBankFileInput = z.infer<typeof GenerateBankFileSchema>;

/* -------------------------------------------------------------------------- */
/*                                 ROSTER                                     */
/* -------------------------------------------------------------------------- */

export const UpsertRosterSchema = z.object({
  shiftStartTime: z
    .string()
    .regex(/^\d{2}:\d{2}$/, "shiftStartTime must be HH:MM"),
  shiftEndTime: z
    .string()
    .regex(/^\d{2}:\d{2}$/, "shiftEndTime must be HH:MM"),
  // ISO weekdays 1=Mon … 7=Sun
  workingDays: z
    .array(z.number().int().min(1).max(7))
    .min(1, "At least one working day is required"),
  phTreatment: z.enum(["PAID", "UNPAID", "OT_RATE"]).default("OT_RATE"),
  // Division branding (spec §5.9.1)
  brandName: z.string().optional(),
  logoUrl: z.string().optional(),
});

export type UpsertRosterInput = z.infer<typeof UpsertRosterSchema>;

/* -------------------------------------------------------------------------- */
/*                       ATTENDANCE CSV UPLOAD                                */
/* -------------------------------------------------------------------------- */

export const AttendanceUploadRowSchema = z.object({
  nicOrPassport: z.string().min(1),
  noPayDays: z.number().min(0).default(0),
  otHours: z.number().min(0).default(0),
  doubleOtHours: z.number().min(0).default(0),
  phDays: z.number().int().min(0).default(0),
  edpDays: z.number().int().min(0).default(0),
  daysPresent: z.number().int().min(0).optional(),
  daysAbsent: z.number().int().min(0).optional(),
  leavePaid: z.number().int().min(0).optional(),
  leaveUnpaid: z.number().int().min(0).optional(),
  lateMinutes: z.number().int().min(0).optional(),
  earlyMinutes: z.number().int().min(0).optional(),
  lateDeductionAmount: z.number().min(0).optional(),
  loanDeduction: z.number().min(0).optional(),
  mercantileDays: z.number().int().min(0).optional(),
  poyaDays: z.number().int().min(0).optional(),
  offDaysWorked: z.number().int().min(0).optional(),
  incentiveAmount: z.number().min(0).optional(),
  variableAllowanceAmount: z.number().min(0).optional(),
  conveyanceAllowanceAmount: z.number().min(0).optional(),
  balanceAnnualLeaveDays: z.number().int().min(0).optional(),
  earnedLeaveDays: z.number().min(0).optional(),
  salaryAdjustmentArrears: z.number().min(0).optional(),
  noPayArrears: z.number().min(0).optional(),
});

export type AttendanceUploadRow = z.infer<typeof AttendanceUploadRowSchema>;

/* -------------------------------------------------------------------------- */
/*                        REVIEWER ASSIGNMENT                                 */
/* -------------------------------------------------------------------------- */

export const AssignReviewerSchema = z.object({
  subdivisionCode: z.string().min(1),
  reviewerId: z.string().uuid(),
});

export type AssignReviewerInput = z.infer<typeof AssignReviewerSchema>;

/* -------------------------------------------------------------------------- */
/*                         REVIEW CHECKLIST                                   */
/* -------------------------------------------------------------------------- */

export const UpdateChecklistItemSchema = z
  .object({
    item: z.nativeEnum(ChecklistItem),
    status: z.enum(["VERIFIED", "FLAGGED"]),
    note: z.string().optional(),
  })
  .refine(
    (d) => d.status !== "FLAGGED" || (d.note && d.note.trim().length > 0),
    { message: "Note is required when flagging an item", path: ["note"] },
  );

export type UpdateChecklistItemInput = z.infer<typeof UpdateChecklistItemSchema>;

/* -------------------------------------------------------------------------- */
/*                        PAYROLL EXCEPTION                                   */
/* -------------------------------------------------------------------------- */

export const RaiseExceptionSchema = z.object({
  cycleId: z.string().uuid(),
  employeeId: z.string().uuid(),
  type: z.enum(["DISCREPANCY", "MISSING_PAYROLL"]),
  description: z.string().min(5),
});

export type RaiseExceptionInput = z.infer<typeof RaiseExceptionSchema>;

export const ResolveExceptionSchema = z.object({
  resolutionNote: z.string().min(5),
});

export type ResolveExceptionInput = z.infer<typeof ResolveExceptionSchema>;

/* -------------------------------------------------------------------------- */
/*                    MONTHLY INTERNAL TRANSFERS REPORT                       */
/* -------------------------------------------------------------------------- */

export const MonthlyInternalTransferReportQuerySchema = z.object({
  month: z.coerce.number().int().min(1).max(12),
  year: z.coerce.number().int().min(2000).max(2100),
  divisionId: z.string().optional(),
  subdivisionCode: z.string().optional(),
  status: z.enum(["COMPLETED", "IN_PROGRESS", "ALL"]).default("COMPLETED"),
});

export type MonthlyInternalTransferReportQuery = z.infer<
  typeof MonthlyInternalTransferReportQuerySchema
>;
