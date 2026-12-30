import cron from "node-cron";
import { prisma } from "../lib/prisma";
import { Logger } from "../utils/logger";
import { emailQueueService } from "../services/queues/emailQueue.service";
import { DivisionsRepository } from "../modules/user/repositories/divisions.repository";
import { UserRepository } from "../modules/user/repositories/user.repository";
import { Role } from "../config/roles";

const logger = Logger.getInstance();
const divisionsRepository = new DivisionsRepository();
const userRepository = new UserRepository();

const REMINDER_WEEKS = [6, 4];

/**
 * Main visa renewal reminder processing logic.
 *
 * Checks all SELF EmployeeVisaImmigration records whose residenceVisaExpiryDate
 * falls exactly 6 or 4 weeks from today. Skips anyone still waiting for the
 * balance period: their 6-month RV gets the balance period restamp reminder
 * instead (balancePeriodReminder.job.ts). Sends reminder emails to the employee,
 * all subdivision users (Division ER, Division Head, HRBP, HRBP Head) and the
 * Visa Team / Visa Team Head.
 */
export const processVisaRenewalReminders = async () => {
  logger.info("Running visa renewal reminder cron...");

  const today = new Date();
  today.setHours(0, 0, 0, 0);

  try {
    const visaTeamEmails = (
      await userRepository.findActiveContactsByRoles([Role.VISA_TEAM, Role.VISA_TEAM_HEAD])
    )
      .map((u) => u.email)
      .filter((e): e is string => Boolean(e));

    for (const weeks of REMINDER_WEEKS) {
      const targetDate = new Date(today);
      targetDate.setDate(targetDate.getDate() + weeks * 7);
      const targetDateEnd = new Date(targetDate);
      targetDateEnd.setHours(23, 59, 59, 999);

      // Joined against User (matched by email, no direct FK) — requires an
      // active account on top of activeCarder; excludes employees with no
      // User row at all too. A pending balance period (6-month RV) gets the
      // balance period restamp reminder instead.
      const records = await prisma.$queryRaw<
        Array<{ fullName: string; email: string; subdivisionCode: string | null }>
      >`
        SELECT e."fullName", e.email, e."subdivisionCode"
        FROM "EmployeeVisaImmigration" evi
        JOIN "Employee" e ON e.id = evi."employeeId"
        JOIN "User" u ON u.email = e.email
        WHERE evi."relationWithCandidate" = 'SELF'
          AND evi."balancePeriodStatus" <> 'REQUIRED'
          AND evi."residenceVisaExpiryDate" >= ${targetDate}
          AND evi."residenceVisaExpiryDate" <= ${targetDateEnd}
          AND e."isDeleted" = false
          AND e."activeCarder" = true
          AND u."isActive" = true
      `;

      logger.info(
        `Found ${records.length} employee(s) with visa expiring in ${weeks} weeks`,
      );

      for (const employee of records) {
        const recipientEmails: string[] = [];

        if (employee.email) {
          recipientEmails.push(employee.email);
        }

        if (employee.subdivisionCode) {
          const subdivisionEmails =
            await divisionsRepository.getAllSubdivisionEmailsByLobCode(
              employee.subdivisionCode,
            );

          if (subdivisionEmails) {
            const extras = [
              subdivisionEmails.divisionErEmail,
              subdivisionEmails.divisionHeadEmail,
              subdivisionEmails.hrbpEmail,
              subdivisionEmails.hrbpHeadEmail,
            ].filter((e): e is string => Boolean(e));

            recipientEmails.push(...extras);
          }
        }

        recipientEmails.push(...visaTeamEmails);

        if (recipientEmails.length === 0) continue;

        const uniqueEmails = [...new Set(recipientEmails)];

        logger.info(
          `Queuing visa renewal reminder for ${employee.fullName} (${weeks} weeks) to ${uniqueEmails.join(", ")}`,
        );

        await emailQueueService.queueVisaRenewalReminder({
          email: uniqueEmails,
          employeeName: employee.fullName,
          weeksRemaining: weeks,
        });
      }
    }

    logger.info("Visa renewal reminder cron completed");
  } catch (error) {
    logger.error("Visa renewal reminder cron error", error);
  }
};

/**
 * Start cron scheduler - runs daily at 9 AM
 */
export const startVisaRenewalReminderCron = () => {
  cron.schedule("0 9 * * *", async () => {
    await processVisaRenewalReminders();
  });

  logger.info("Visa Renewal Reminder Cron Scheduled daily at 9 AM");
};
