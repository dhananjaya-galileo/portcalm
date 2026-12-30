-- CreateEnum
CREATE TYPE "UnauthorizedAbsenceStatus" AS ENUM ('CONTACT_PENDING', 'CONTACT_ATTEMPTED', 'FIRST_NOTICE_PENDING_DH_APPROVAL', 'FIRST_NOTICE_PENDING_HR_PROCESSING', 'FIRST_NOTICE_PENDING_GM_APPROVAL', 'FIRST_NOTICE_ISSUED', 'FINAL_NOTICE_PENDING_DH_APPROVAL', 'FINAL_NOTICE_PENDING_HR_PROCESSING', 'FINAL_NOTICE_PENDING_GM_APPROVAL', 'FINAL_NOTICE_ISSUED', 'REGISTERED_POST_SENT', 'TERMINATION_PENDING_HR_PROCESSING', 'TERMINATION_PENDING_GM_APPROVAL', 'CLOSED_RETURNED_TO_WORK', 'CLOSED_TERMINATED');

-- CreateEnum
CREATE TYPE "AbsenceContactStatus" AS ENUM ('REACHED', 'NOT_REACHED', 'NO_RESPONSE');

-- CreateEnum
CREATE TYPE "AbsenceLetterStatus" AS ENUM ('PENDING_GM_APPROVAL', 'GM_APPROVED', 'GM_REJECTED', 'ISSUED');


-- CreateTable
CREATE TABLE "UnauthorizedAbsenceCase" (
    "id" TEXT NOT NULL,
    "employeeId" TEXT NOT NULL,
    "initiatorId" TEXT NOT NULL,
    "absenceStartDate" TIMESTAMP(3) NOT NULL,
    "caseOpenedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "status" "UnauthorizedAbsenceStatus" NOT NULL DEFAULT 'CONTACT_PENDING',
    "contactStatus" "AbsenceContactStatus",
    "contactRemarks" TEXT,
    "contactAttemptedAt" TIMESTAMP(3),
    "contactAttemptedBy" TEXT,
    "contactReminderSentAt" TIMESTAMP(3),
    "returnToWorkDate" TIMESTAMP(3),
    "closedBy" TEXT,
    "closedAt" TIMESTAMP(3),
    "firstNoticeTriggeredAt" TIMESTAMP(3),
    "firstNoticeDivisionHeadId" TEXT,
    "firstNoticeDHApprovedAt" TIMESTAMP(3),
    "firstNoticeDHComment" TEXT,
    "firstNoticeDocumentKey" TEXT,
    "firstNoticeLetterStatus" "AbsenceLetterStatus",
    "firstNoticeGmId" TEXT,
    "firstNoticeGmActedAt" TIMESTAMP(3),
    "firstNoticeGmComment" TEXT,
    "firstNoticeIssuedAt" TIMESTAMP(3),
    "firstNoticeReportByDate" TIMESTAMP(3),
    "finalNoticeTriggeredAt" TIMESTAMP(3),
    "finalNoticeDivisionHeadId" TEXT,
    "finalNoticeDHApprovedAt" TIMESTAMP(3),
    "finalNoticeDHComment" TEXT,
    "finalNoticeDocumentKey" TEXT,
    "finalNoticeLetterStatus" "AbsenceLetterStatus",
    "finalNoticeGmId" TEXT,
    "finalNoticeGmActedAt" TIMESTAMP(3),
    "finalNoticeGmComment" TEXT,
    "finalNoticeIssuedAt" TIMESTAMP(3),
    "finalNoticeReportByDate" TIMESTAMP(3),
    "registeredPostDispatchDate" TIMESTAMP(3),
    "registeredPostTrackingNumber" TEXT,
    "registeredPostRecordedBy" TEXT,
    "terminationTriggeredAt" TIMESTAMP(3),
    "terminationDocumentKey" TEXT,
    "terminationLetterStatus" "AbsenceLetterStatus",
    "terminationGmId" TEXT,
    "terminationGmActedAt" TIMESTAMP(3),
    "terminationReportByDate" TIMESTAMP(3),
    "lastWorkingDate" TIMESTAMP(3),
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "UnauthorizedAbsenceCase_pkey" PRIMARY KEY ("id")
);


-- CreateIndex
CREATE INDEX "UnauthorizedAbsenceCase_employeeId_idx" ON "UnauthorizedAbsenceCase"("employeeId");

-- CreateIndex
CREATE INDEX "UnauthorizedAbsenceCase_status_idx" ON "UnauthorizedAbsenceCase"("status");


-- AddForeignKey
ALTER TABLE "UnauthorizedAbsenceCase" ADD CONSTRAINT "UnauthorizedAbsenceCase_employeeId_fkey" FOREIGN KEY ("employeeId") REFERENCES "Employee"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "UnauthorizedAbsenceCase" ADD CONSTRAINT "UnauthorizedAbsenceCase_initiatorId_fkey" FOREIGN KEY ("initiatorId") REFERENCES "Employee"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

