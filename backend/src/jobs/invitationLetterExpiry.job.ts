import cron from "node-cron";
import { prisma } from "../lib/prisma";
import { Logger } from "../utils/logger";
import { DOCUMENT_TYPES } from "../config/documentTypes.config";

const logger = Logger.getInstance();

/**
 * Auto-rejects onboarding forms for EXPAT candidates (ENTRY_VISA / POEA)
 * who received an Invitation Letter but failed to upload the Entry Visa
 * Embassy Stamp within 30 calendar days.
 */
export const processInvitationLetterExpiryReject = async () => {
  logger.info("\n🚀 Running invitation letter expiry auto-reject cron...");

  try {
    const systemUser = await prisma.user.findFirst({
      where: { role: "SUPER_ADMIN", isActive: true, isDeleted: false },
      select: { id: true },
    });

    if (!systemUser) {
      logger.error("Invitation letter expiry cron: no SUPER_ADMIN user found");
      return;
    }

    const thirtyDaysAgo = new Date();
    thirtyDaysAgo.setDate(thirtyDaysAgo.getDate() - 30);

    // Find EXPAT ENTRY_VISA / POEA candidates who have an Invitation Letter
    // older than 30 days but still have no Entry Visa Embassy Stamp uploaded.
    const candidates = await prisma.candidate.findMany({
      where: {
        isDeleted: false,
        isExpat: true,
        entryType: { in: ["ENTRY_VISA", "POEA"] },
        documents: {
          some: {
            documentType: DOCUMENT_TYPES.INVITATION_LETTER,
            uploadedAt: { lt: thirtyDaysAgo },
          },
        },
        NOT: {
          documents: {
            some: {
              documentType: DOCUMENT_TYPES.ENTRY_VISA_EMBASSY_STAMP,
            },
          },
        },
      },
      select: { id: true, fullName: true, entryType: true },
    });

    logger.info(`Candidates eligible for auto-reject: ${candidates.length}`);

    for (const candidate of candidates) {
      logger.info(`Candidate: ${candidate.id} | ${candidate.fullName}`);

      // OnboardingForm.id === Candidate.id
      const form = await prisma.onboardingForm.findUnique({
        where: { id: candidate.id },
        select: { id: true, status: true, currentStepOrder: true },
      });

      if (!form) {
        logger.info(`Candidate ${candidate.id}: no onboarding form found – skipping`);
        continue;
      }

      if (form.status === "REJECTED" || form.status === "CANCELLED") {
        logger.info(`Candidate ${candidate.id}: form already ${form.status} – skipping`);
        continue;
      }

      logger.info(
        `Candidate ${candidate.id}: Invitation Letter expired (>30 days) with no Embassy Stamp – auto-rejecting`,
      );

      await prisma.approvalTransaction.create({
        data: {
          formId: form.id,
          stepOrder: form.currentStepOrder,
          role: "SYSTEM",
          action: "REJECTED",
          actedBy: systemUser.id,
          comment:
            "Auto-rejected: Entry Visa with Embassy Stamp was not uploaded within 30 days of Invitation Letter generation.",
        },
      });

      await prisma.onboardingForm.update({
        where: { id: form.id },
        data: { status: "REJECTED" },
      });

      logger.info(`Form ${form.id} auto-rejected`);
    }

    logger.info("Invitation letter expiry cron completed");
  } catch (error) {
    logger.error("Invitation letter expiry cron error", error);
  }
};

/**
 * Start cron scheduler – runs daily at 9 AM
 */
export const startInvitationLetterExpiryCron = () => {
  cron.schedule("0 9 * * *", async () => {
    await processInvitationLetterExpiryReject();
  });

  logger.info(
    "🕒 Invitation Letter Expiry Auto-Reject Cron Scheduled daily at 9 AM",
  );
};
