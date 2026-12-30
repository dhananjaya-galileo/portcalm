-- AlterTable
ALTER TABLE "BehavioralIssue" ADD COLUMN     "handoverRecipient" TEXT,
ADD COLUMN     "incidentDates" TEXT,
ADD COLUMN     "investigationSubject" TEXT,
ADD COLUMN     "misconductDescription" TEXT,
ADD COLUMN     "preliminaryInvestigationDate" TIMESTAMP(3),
ADD COLUMN     "statementDate" TIMESTAMP(3),
ADD COLUMN     "suspensionDuration" TEXT,
ADD COLUMN     "suspensionEffectiveDate" TIMESTAMP(3),
ADD COLUMN     "suspensionEffectiveStatus" TEXT,
ADD COLUMN     "suspensionPayStatus" TEXT;
