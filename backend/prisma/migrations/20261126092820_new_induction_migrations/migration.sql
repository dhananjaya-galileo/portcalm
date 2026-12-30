-- CreateEnum
CREATE TYPE "InductionType" AS ENUM ('NEW_JOINER', 'REFRESHER');

-- CreateEnum
CREATE TYPE "InductionEmployeeStatus" AS ENUM ('NOT_COMPLETED', 'COMPLETED');

-- CreateEnum
CREATE TYPE "InductionBookingStatus" AS ENUM ('NOT_BOOKED', 'BOOKING_REQUESTED', 'PENDING_CONFIRMATION', 'CONFIRMED', 'REASSIGNED', 'PENDING_CANCELLATION_APPROVAL');

-- CreateEnum
CREATE TYPE "InductionAcknowledgmentStatus" AS ENUM ('NOT_APPLICABLE', 'PENDING', 'ACKNOWLEDGED');

-- CreateEnum
CREATE TYPE "InductionAttendanceStatus" AS ENUM ('ATTENDED', 'NO_SHOW');

-- CreateEnum
CREATE TYPE "InductionCancellationType" AS ENUM ('ER_NOT_COMPLETED_RESCHEDULE', 'REVIEWER_CANCELLATION');

-- CreateEnum
CREATE TYPE "InductionCancellationStatus" AS ENUM ('PENDING', 'APPROVED', 'REJECTED');

-- CreateTable
CREATE TABLE "InductionSettings" (
    "id" TEXT NOT NULL DEFAULT 'default',
    "requireReviewerApproval" BOOLEAN NOT NULL DEFAULT true,
    "requireEmployeeAcknowledgment" BOOLEAN NOT NULL DEFAULT true,
    "slotSharingEnabled" BOOLEAN NOT NULL DEFAULT true,
    "defaultMaxSubDivisionsPerSlot" INTEGER NOT NULL DEFAULT 2,
    "advanceBookingWindowDays" INTEGER NOT NULL DEFAULT 14,
    "cancellationCutoffDays" INTEGER NOT NULL DEFAULT 1,
    "day2ReminderWorkingDays" INTEGER NOT NULL DEFAULT 2,
    "day5EscalationWorkingDays" INTEGER NOT NULL DEFAULT 5,
    "weeklyReminderIntervalDays" INTEGER NOT NULL DEFAULT 7,
    "reassignmentResponseWorkingDays" INTEGER NOT NULL DEFAULT 2,
    "refresherPeriodMonths" INTEGER NOT NULL DEFAULT 12,
    "updatedBy" UUID,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "InductionSettings_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "InductionVenue" (
    "id" UUID NOT NULL,
    "name" VARCHAR(160) NOT NULL,
    "description" TEXT,
    "isActive" BOOLEAN NOT NULL DEFAULT true,
    "sortOrder" INTEGER NOT NULL DEFAULT 0,
    "createdBy" UUID,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "InductionVenue_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "InductionHoliday" (
    "id" UUID NOT NULL,
    "date" DATE NOT NULL,
    "name" VARCHAR(160) NOT NULL,
    "type" TEXT NOT NULL DEFAULT 'PUBLIC_HOLIDAY',
    "createdBy" UUID,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "InductionHoliday_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "InductionBlockedDate" (
    "id" UUID NOT NULL,
    "date" DATE NOT NULL,
    "reason" TEXT,
    "createdBy" UUID,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "InductionBlockedDate_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "InductionNotificationTemplate" (
    "id" UUID NOT NULL,
    "eventKey" VARCHAR(80) NOT NULL,
    "label" VARCHAR(160) NOT NULL,
    "subjectTemplate" TEXT NOT NULL,
    "emailBodyTemplate" TEXT NOT NULL,
    "inAppTitleTemplate" TEXT NOT NULL,
    "inAppMessageTemplate" TEXT NOT NULL,
    "isActive" BOOLEAN NOT NULL DEFAULT true,
    "updatedBy" UUID,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "InductionNotificationTemplate_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "InductionSlot" (
    "id" UUID NOT NULL,
    "slotDate" DATE NOT NULL,
    "startTime" VARCHAR(10) NOT NULL,
    "endTime" VARCHAR(10) NOT NULL,
    "maxSubDivisions" INTEGER,
    "isActive" BOOLEAN NOT NULL DEFAULT true,
    "isSessionCompleted" BOOLEAN NOT NULL DEFAULT false,
    "sessionCompletedAt" TIMESTAMP(3),
    "sessionCompletedBy" UUID,
    "notes" TEXT,
    "createdBy" UUID,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "InductionSlot_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "InductionBooking" (
    "id" UUID NOT NULL,
    "slotId" UUID NOT NULL,
    "divisionCode" TEXT NOT NULL,
    "subdivisionCode" TEXT NOT NULL,
    "venueId" UUID,
    "venueName" TEXT NOT NULL,
    "remark" TEXT,
    "bookedById" UUID NOT NULL,
    "bookedByRole" TEXT NOT NULL,
    "status" "InductionBookingStatus" NOT NULL DEFAULT 'PENDING_CONFIRMATION',
    "reviewerDecisionBy" UUID,
    "reviewerDecisionAt" TIMESTAMP(3),
    "reviewerReason" TEXT,
    "reassignedFromSlotId" UUID,
    "reassignedAt" TIMESTAMP(3),
    "reassignmentDeadline" TIMESTAMP(3),
    "erRespondedAt" TIMESTAMP(3),
    "erRespondedBy" UUID,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "InductionBooking_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "InductionRequest" (
    "id" UUID NOT NULL,
    "candidateId" TEXT,
    "employeeId" TEXT,
    "personKey" VARCHAR(100) NOT NULL,
    "cycleKey" VARCHAR(60) NOT NULL,
    "inductionType" "InductionType" NOT NULL,
    "isExpat" BOOLEAN NOT NULL DEFAULT false,
    "divisionCode" TEXT NOT NULL,
    "subdivisionCode" TEXT,
    "hrbpUserId" UUID,
    "hrbpHeadUserId" UUID,
    "triggerDate" TIMESTAMP(3) NOT NULL,
    "dueDate" TIMESTAMP(3) NOT NULL,
    "employeeStatus" "InductionEmployeeStatus" NOT NULL DEFAULT 'NOT_COMPLETED',
    "bookingStatus" "InductionBookingStatus" NOT NULL DEFAULT 'NOT_BOOKED',
    "isOverdue" BOOLEAN NOT NULL DEFAULT false,
    "overdueNotifiedAt" TIMESTAMP(3),
    "bookingId" UUID,
    "proposedSlotId" UUID,
    "requestedToBookAt" TIMESTAMP(3),
    "requestedToBookBy" UUID,
    "day2ReminderSentAt" TIMESTAMP(3),
    "day5EscalationSentAt" TIMESTAMP(3),
    "lastWeeklyReminderSentAt" TIMESTAMP(3),
    "attendanceStatus" "InductionAttendanceStatus",
    "completionDate" TIMESTAMP(3),
    "completedBy" UUID,
    "acknowledgmentStatus" "InductionAcknowledgmentStatus" NOT NULL DEFAULT 'NOT_APPLICABLE',
    "acknowledgedAt" TIMESTAMP(3),
    "acknowledgedBy" UUID,
    "acknowledgedOnBehalf" BOOLEAN NOT NULL DEFAULT false,
    "acknowledgmentToken" TEXT,
    "isManual" BOOLEAN NOT NULL DEFAULT false,
    "isArchivedHistory" BOOLEAN NOT NULL DEFAULT false,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "InductionRequest_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "InductionCancellationRequest" (
    "id" UUID NOT NULL,
    "bookingId" UUID NOT NULL,
    "requestId" UUID,
    "type" "InductionCancellationType" NOT NULL,
    "status" "InductionCancellationStatus" NOT NULL DEFAULT 'PENDING',
    "reason" TEXT NOT NULL,
    "proposedSlotId" UUID,
    "proposedVenueName" TEXT,
    "proposedRemark" TEXT,
    "requestedBy" UUID NOT NULL,
    "requestedByRole" TEXT NOT NULL,
    "reviewedBy" UUID,
    "reviewedAt" TIMESTAMP(3),
    "reviewNotes" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "InductionCancellationRequest_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "InductionAuditLog" (
    "id" UUID NOT NULL,
    "requestId" UUID,
    "bookingId" UUID,
    "slotId" UUID,
    "action" VARCHAR(80) NOT NULL,
    "actorId" UUID,
    "actorName" TEXT,
    "actorRole" TEXT,
    "reason" TEXT,
    "metadata" JSONB,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "InductionAuditLog_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "InductionReminderLog" (
    "id" UUID NOT NULL,
    "requestId" UUID NOT NULL,
    "reminderType" VARCHAR(80) NOT NULL,
    "channel" TEXT NOT NULL DEFAULT 'EMAIL_AND_IN_APP',
    "recipientRoles" TEXT[],
    "recipientEmails" TEXT[],
    "ccEmails" TEXT[],
    "status" TEXT NOT NULL DEFAULT 'SENT',
    "errorMessage" TEXT,
    "triggeredById" UUID,
    "sentAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "InductionReminderLog_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "InductionSavedReport" (
    "id" UUID NOT NULL,
    "userId" UUID NOT NULL,
    "name" VARCHAR(120) NOT NULL,
    "config" JSONB NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "InductionSavedReport_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE UNIQUE INDEX "InductionVenue_name_key" ON "InductionVenue"("name");

-- CreateIndex
CREATE UNIQUE INDEX "InductionHoliday_date_key" ON "InductionHoliday"("date");

-- CreateIndex
CREATE INDEX "InductionHoliday_date_idx" ON "InductionHoliday"("date");

-- CreateIndex
CREATE UNIQUE INDEX "InductionBlockedDate_date_key" ON "InductionBlockedDate"("date");

-- CreateIndex
CREATE INDEX "InductionBlockedDate_date_idx" ON "InductionBlockedDate"("date");

-- CreateIndex
CREATE UNIQUE INDEX "InductionNotificationTemplate_eventKey_key" ON "InductionNotificationTemplate"("eventKey");

-- CreateIndex
CREATE INDEX "InductionSlot_slotDate_isActive_idx" ON "InductionSlot"("slotDate", "isActive");

-- CreateIndex
CREATE UNIQUE INDEX "InductionSlot_slotDate_startTime_endTime_key" ON "InductionSlot"("slotDate", "startTime", "endTime");

-- CreateIndex
CREATE INDEX "InductionBooking_slotId_status_idx" ON "InductionBooking"("slotId", "status");

-- CreateIndex
CREATE INDEX "InductionBooking_divisionCode_subdivisionCode_idx" ON "InductionBooking"("divisionCode", "subdivisionCode");

-- CreateIndex
CREATE INDEX "InductionBooking_status_idx" ON "InductionBooking"("status");

-- CreateIndex
CREATE UNIQUE INDEX "InductionRequest_acknowledgmentToken_key" ON "InductionRequest"("acknowledgmentToken");

-- CreateIndex
CREATE INDEX "InductionRequest_candidateId_idx" ON "InductionRequest"("candidateId");

-- CreateIndex
CREATE INDEX "InductionRequest_employeeId_idx" ON "InductionRequest"("employeeId");

-- CreateIndex
CREATE INDEX "InductionRequest_divisionCode_subdivisionCode_idx" ON "InductionRequest"("divisionCode", "subdivisionCode");

-- CreateIndex
CREATE INDEX "InductionRequest_employeeStatus_bookingStatus_idx" ON "InductionRequest"("employeeStatus", "bookingStatus");

-- CreateIndex
CREATE INDEX "InductionRequest_inductionType_isOverdue_idx" ON "InductionRequest"("inductionType", "isOverdue");

-- CreateIndex
CREATE INDEX "InductionRequest_dueDate_idx" ON "InductionRequest"("dueDate");

-- CreateIndex
CREATE UNIQUE INDEX "InductionRequest_personKey_cycleKey_key" ON "InductionRequest"("personKey", "cycleKey");

-- CreateIndex
CREATE INDEX "InductionCancellationRequest_status_type_idx" ON "InductionCancellationRequest"("status", "type");

-- CreateIndex
CREATE INDEX "InductionCancellationRequest_bookingId_idx" ON "InductionCancellationRequest"("bookingId");

-- CreateIndex
CREATE INDEX "InductionAuditLog_requestId_idx" ON "InductionAuditLog"("requestId");

-- CreateIndex
CREATE INDEX "InductionAuditLog_bookingId_idx" ON "InductionAuditLog"("bookingId");

-- CreateIndex
CREATE INDEX "InductionAuditLog_createdAt_idx" ON "InductionAuditLog"("createdAt");

-- CreateIndex
CREATE INDEX "InductionReminderLog_requestId_reminderType_idx" ON "InductionReminderLog"("requestId", "reminderType");

-- CreateIndex
CREATE INDEX "InductionReminderLog_sentAt_idx" ON "InductionReminderLog"("sentAt");

-- CreateIndex
CREATE INDEX "InductionSavedReport_userId_idx" ON "InductionSavedReport"("userId");

-- CreateIndex
CREATE UNIQUE INDEX "InductionSavedReport_userId_name_key" ON "InductionSavedReport"("userId", "name");

-- AddForeignKey
ALTER TABLE "InductionBooking" ADD CONSTRAINT "InductionBooking_slotId_fkey" FOREIGN KEY ("slotId") REFERENCES "InductionSlot"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "InductionBooking" ADD CONSTRAINT "InductionBooking_venueId_fkey" FOREIGN KEY ("venueId") REFERENCES "InductionVenue"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "InductionRequest" ADD CONSTRAINT "InductionRequest_candidateId_fkey" FOREIGN KEY ("candidateId") REFERENCES "Candidate"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "InductionRequest" ADD CONSTRAINT "InductionRequest_employeeId_fkey" FOREIGN KEY ("employeeId") REFERENCES "Employee"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "InductionRequest" ADD CONSTRAINT "InductionRequest_bookingId_fkey" FOREIGN KEY ("bookingId") REFERENCES "InductionBooking"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "InductionRequest" ADD CONSTRAINT "InductionRequest_proposedSlotId_fkey" FOREIGN KEY ("proposedSlotId") REFERENCES "InductionSlot"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "InductionCancellationRequest" ADD CONSTRAINT "InductionCancellationRequest_bookingId_fkey" FOREIGN KEY ("bookingId") REFERENCES "InductionBooking"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "InductionCancellationRequest" ADD CONSTRAINT "InductionCancellationRequest_requestId_fkey" FOREIGN KEY ("requestId") REFERENCES "InductionRequest"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "InductionCancellationRequest" ADD CONSTRAINT "InductionCancellationRequest_proposedSlotId_fkey" FOREIGN KEY ("proposedSlotId") REFERENCES "InductionSlot"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "InductionAuditLog" ADD CONSTRAINT "InductionAuditLog_requestId_fkey" FOREIGN KEY ("requestId") REFERENCES "InductionRequest"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "InductionReminderLog" ADD CONSTRAINT "InductionReminderLog_requestId_fkey" FOREIGN KEY ("requestId") REFERENCES "InductionRequest"("id") ON DELETE CASCADE ON UPDATE CASCADE;
