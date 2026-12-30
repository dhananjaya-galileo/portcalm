import cron from "node-cron";
import { prisma } from "../lib/prisma";
import { Logger } from "../utils/logger";
import { emailQueueService } from "../services/queues/emailQueue.service";
import {
  generateArrivalConfirmationReminderEmail,
  generateArrivalNotConfirmedEmail,
} from "../templates/arrivalLetterEmails";
import { arrivalLetterRepository } from "../modules/arrivalLetter/repositories/arrivalLetter.repository";
import { AppNotificationService } from "../modules/onboarding/services/onboarding.notification.service";
import { Role } from "../config/roles";
import { ENV } from "../config/env";

const logger = Logger.getInstance();
const appNotificationService = new AppNotificationService();

export const processArrivalConfirmationReminders = async () => {
  logger.info("Running Arrival Confirmation Reminders & Status Sync Cron...");

  const now = new Date();
  const todayRange = arrivalLetterRepository.getDateRange(now);

  const yesterday = new Date(now.getTime() - 24 * 60 * 60 * 1000);
  const yesterdayRange = arrivalLetterRepository.getDateRange(yesterday);

  try {
    // 1. Remind on Arrival Date (Day 0)
    const arrivingToday = await arrivalLetterRepository.findArrivingPersonsForDate(now);
    for (const person of arrivingToday) {
      if ((person as any).arrivalStatus === "ARRIVED") continue;

      // Find Division ER email for person's subdivision
      let erEmails: string[] = [];
      if (person.subdivisionCode) {
        const sd = await prisma.subDivisions.findFirst({
          where: { lobCode: person.subdivisionCode },
          include: { divisionEr: true },
        });
        if (sd?.divisionEr?.email) erEmails.push(sd.divisionEr.email);
      }

      if (erEmails.length > 0) {
        const emailContent = generateArrivalConfirmationReminderEmail({
          personName: person.fullName,
          arrivalDate: person.arrivalDate.toISOString().split("T")[0],
          flightNumber: person.flightNumber,
          arrivalTime: person.arrivalTime,
          actionUrl: `${process.env.APP_FRONTEND_URL || ""}/division-er/le-arrival-hcu`,
          isOverdue: false,
        });

        await emailQueueService.queueArrivalConfirmationReminder({
          to: erEmails,
          subject: emailContent.subject,
          html: emailContent.html,
          text: emailContent.text,
          isOverdue: false,
        });

        logger.info(`Arrival confirmation reminder queued for ${person.fullName} to ${erEmails.join(", ")}`);
      }
    }

    // 2. Overdue Reminders & Flip to ARRIVAL_NOT_CONFIRMED for yesterday / past
    const arrivingYesterday = await arrivalLetterRepository.findArrivingPersonsForDate(yesterday);
    for (const person of arrivingYesterday) {
      // If still not marked Arrived, flag as ARRIVAL_NOT_CONFIRMED and notify
      await arrivalLetterRepository.markPersonArrivalNotConfirmed(person.id, person.applicantType);

      let erEmails: string[] = [];
      if (person.subdivisionCode) {
        const sd = await prisma.subDivisions.findFirst({
          where: { lobCode: person.subdivisionCode },
          include: { divisionEr: true },
        });
        if (sd?.divisionEr?.email) erEmails.push(sd.divisionEr.email);
      }

      if (erEmails.length > 0) {
        // Send Overdue Reminder / Arrival Not Confirmed Email
        const emailContent = generateArrivalNotConfirmedEmail({
          personName: person.fullName,
          arrivalDate: person.arrivalDate.toISOString().split("T")[0],
          flightNumber: person.flightNumber,
          actionUrl: `${process.env.APP_FRONTEND_URL || ""}/division-er/le-arrival-hcu`,
        });

        await emailQueueService.queueArrivalConfirmationReminder({
          to: erEmails,
          subject: emailContent.subject,
          html: emailContent.html,
          text: emailContent.text,
          isOverdue: true,
        });

        logger.info(`Arrival Not Confirmed email queued for ${person.fullName} to ${erEmails.join(", ")}`);
      }

      // In-app notification to Visa Team
      await appNotificationService.notifyRole(Role.VISA_TEAM, {
        title: "Arrival Not Confirmed",
        message: `${person.fullName} was scheduled to arrive on ${person.arrivalDate.toISOString().split("T")[0]}, but arrival was not confirmed by Division ER.`,
        candidateId: person.id,
        event: "ARRIVAL_NOT_CONFIRMED",
        redirectUrl: `/visa/team/hcu-booking`,
      });
    }

    logger.info("Arrival Confirmation Reminders & Status Sync Cron finished successfully.");
  } catch (error) {
    logger.error("Arrival Confirmation Reminders Cron Error:", error);
  }
};

export const startArrivalConfirmationReminderCron = () => {
  // Run daily at 09:00 UTC (2:30 PM Sri Lanka)
  cron.schedule("0 9 * * *", async () => {
    await processArrivalConfirmationReminders();
  });

  logger.info("Arrival Confirmation Reminder Cron scheduled daily at 09:00 UTC");
};
