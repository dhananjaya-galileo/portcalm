import { z } from "zod";

const dateStringSchema = z
  .string()
  .regex(/^\d{4}-\d{2}-\d{2}/, "Date must be YYYY-MM-DD");

const timeStringSchema = z
  .string()
  .regex(/^\d{2}:\d{2}$/, "Time must be HH:MM (24-hour)");

export const UpdateInductionSettingsSchema = z.object({
  requireReviewerApproval: z.boolean().optional(),
  requireEmployeeAcknowledgment: z.boolean().optional(),
  slotSharingEnabled: z.boolean().optional(),
  defaultMaxSubDivisionsPerSlot: z.number().int().min(1).max(20).optional(),
  advanceBookingWindowDays: z.number().int().min(1).max(365).optional(),
  cancellationCutoffDays: z.number().int().min(0).max(30).optional(),
  day2ReminderWorkingDays: z.number().int().min(1).max(30).optional(),
  day5EscalationWorkingDays: z.number().int().min(1).max(60).optional(),
  weeklyReminderIntervalDays: z.number().int().min(1).max(30).optional(),
  reassignmentResponseWorkingDays: z.number().int().min(1).max(30).optional(),
  refresherPeriodMonths: z.number().int().min(1).max(60).optional(),
});

export const UpsertVenueSchema = z.object({
  name: z.string().trim().min(2).max(160),
  description: z.string().trim().max(500).optional().nullable(),
  isActive: z.boolean().optional(),
  sortOrder: z.number().int().min(0).max(999).optional(),
});

export const CreateHolidaySchema = z.object({
  date: dateStringSchema,
  name: z.string().trim().min(2).max(160),
  type: z.enum(["PUBLIC_HOLIDAY", "POYA_DAY", "OTHER"]).default("PUBLIC_HOLIDAY"),
});

export const BlockDatesSchema = z.object({
  dates: z.array(dateStringSchema).min(1),
  reason: z.string().trim().max(500).optional(),
});

const recipientRoleEnum = z.enum([
  "DIVISION_ER",
  "DIVISION_HEAD",
  "HRBP",
  "HRBP_HEAD",
  "ONBOARDING_REVIEWER",
  "ONBOARDING_HEAD",
  "GM",
  "GENERAL_HR_MANAGER",
  "SUPER_ADMIN",
  "CLIENT_SERVICE_TEAM",
  "CLIENT_SERVICE_HEAD",
  "EMPLOYEE",
]);

const templateEmailListSchema = z
  .array(z.string().trim().email("Invalid email address"))
  .max(20)
  .optional();

export const UpdateTemplateSchema = z
  .object({
    subjectTemplate: z.string().trim().min(1).max(300),
    emailBodyTemplate: z.string().trim().min(1).max(5000),
    inAppTitleTemplate: z.string().trim().min(1).max(200),
    inAppMessageTemplate: z.string().trim().min(1).max(2000),
    toRoles: z.array(recipientRoleEnum).optional(),
    ccRoles: z.array(recipientRoleEnum).optional(),
    toEmails: templateEmailListSchema,
    ccEmails: templateEmailListSchema,
    isActive: z.boolean().optional(),
  })
  .refine(
    (data) => {
      if (data.isActive === false) return true;
      if (data.toRoles === undefined && data.toEmails === undefined) return true;
      return (data.toRoles?.length ?? 0) + (data.toEmails?.length ?? 0) >= 1;
    },
    {
      message: "Select at least one To role or static To email address.",
      path: ["toRoles"],
    },
  );

export const CreateSlotsSchema = z.object({
  dates: z.array(dateStringSchema).min(1),
  timeWindows: z
    .array(
      z.object({
        startTime: timeStringSchema,
        endTime: timeStringSchema,
      }),
    )
    .min(1),
  maxSubDivisions: z.number().int().min(1).max(20).optional().nullable(),
  notes: z.string().trim().max(500).optional().nullable(),
});

export const UpdateSlotSchema = z.object({
  maxSubDivisions: z.number().int().min(1).max(20).optional().nullable(),
  isActive: z.boolean().optional(),
  notes: z.string().trim().max(500).optional().nullable(),
});

export const ManualCreateInductionRequestSchema = z.object({
  targetType: z.enum(["EMPLOYEE", "CANDIDATE"]),
  targetIds: z.array(z.string().min(1)).min(1),
  inductionType: z.enum(["NEW_JOINER", "REFRESHER"]),
  dueDate: dateStringSchema.optional(),
});

export const SubmitInductionBookingSchema = z.object({
  requestIds: z.array(z.string().uuid()).min(1),
  slotId: z.string().uuid(),
  venueId: z.string().uuid().optional().nullable(),
  venueName: z.string().trim().min(1).max(160).optional(),
  remark: z.string().trim().max(500).optional().nullable(),
});

export const ReviewInductionBookingSchema = z.object({
  action: z.enum(["CONFIRM", "REJECT", "ASSIGN_ANOTHER_SLOT"]),
  reason: z.string().trim().max(500).optional(),
  newSlotId: z.string().uuid().optional(),
});

export const RespondReassignmentSchema = z.object({
  action: z.enum(["ACCEPT", "DECLINE_AND_REBOOK"]),
  newSlotId: z.string().uuid().optional(),
  venueId: z.string().uuid().optional().nullable(),
  venueName: z.string().trim().max(160).optional(),
  remark: z.string().trim().max(500).optional().nullable(),
});

export const CancelOrRescheduleSchema = z.object({
  action: z.enum([
    "CANCEL",
    "RESCHEDULE",
    "REQUEST_NOT_COMPLETED_RESCHEDULE",
    "REVIEWER_CANCEL_FOR_APPROVAL",
  ]),
  reason: z.string().trim().min(2).max(500),
  newSlotId: z.string().uuid().optional(),
  venueId: z.string().uuid().optional().nullable(),
  venueName: z.string().trim().max(160).optional(),
  remark: z.string().trim().max(500).optional().nullable(),
});

export const DecideCancellationSchema = z.object({
  decision: z.enum(["APPROVE", "REJECT"]),
  reviewNotes: z.string().trim().max(500).optional(),
});

export const RequestToBookSchema = z.object({
  requestIds: z.array(z.string().uuid()).min(1),
  recipientRoles: z
    .array(
      z.enum(["DIVISION_ER", "DIVISION_HEAD", "HRBP", "HRBP_HEAD"]),
    )
    .optional(),
});

export const ManualReminderSchema = z.object({
  requestIds: z.array(z.string().uuid()).min(1),
  recipientRoles: z
    .array(
      z.enum(["DIVISION_ER", "DIVISION_HEAD", "HRBP", "HRBP_HEAD"]),
    )
    .min(1),
  messageNote: z.string().trim().max(500).optional(),
});

export const CompleteSessionSchema = z.object({
  entries: z
    .array(
      z.object({
        requestId: z.string().uuid(),
        attendanceStatus: z.enum(["ATTENDED", "NO_SHOW"]),
        completionDate: dateStringSchema.optional(),
      }),
    )
    .min(1),
});

export const RecordAcknowledgmentSchema = z.object({
  token: z.string().optional(),
});

export const CustomReportRunSchema = z.object({
  columns: z.array(z.string().min(1)).min(1),
  filters: z
    .object({
      divisionCode: z.string().optional(),
      subdivisionCode: z.string().optional(),
      inductionType: z.enum(["ALL", "NEW_JOINER", "REFRESHER"]).optional(),
      employeeType: z.enum(["ALL", "LOCAL", "EXPAT"]).optional(),
      employeeStatus: z.enum(["ALL", "NOT_COMPLETED", "COMPLETED"]).optional(),
      bookingStatus: z.string().optional(),
      overdueOnly: z.boolean().optional(),
      dateFrom: dateStringSchema.optional(),
      dateTo: dateStringSchema.optional(),
      search: z.string().optional(),
    })
    .optional(),
  format: z.enum(["json", "xlsx", "csv"]).optional(),
  title: z.string().trim().max(120).optional(),
  page: z.number().int().min(1).optional(),
  limit: z.number().int().min(1).max(100).optional(),
});

export const SaveCustomReportSchema = z.object({
  name: z.string().trim().min(1).max(120),
  config: CustomReportRunSchema.omit({ format: true, title: true, page: true, limit: true }),
});
