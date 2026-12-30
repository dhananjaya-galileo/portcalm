import cron from "node-cron";
import { prisma } from "../lib/prisma";
import { Logger } from "../utils/logger";
import { NotificationService } from "../modules/hris/services/notification.service";

const logger = Logger.getInstance();
const notificationService = new NotificationService();

/**
 * Calculate probation end date
 */
function calculateProbationEndDate(
  commencementDate: Date,
  probationDays: number,
): Date {
  const endDate = new Date(commencementDate);
  endDate.setDate(endDate.getDate() + probationDays);
  return endDate;
}

/**
 * Get notification template based on remaining days
 */
function getNotificationMessage(
  employeeName: string,
  daysRemaining: number,
  _endDate: Date,
) {
  if (daysRemaining === 42) {
    return {
      title: "Probation Reminder (6 Weeks)",
      message: `Probation for ${employeeName} ends in 6 weeks.`,
      type: "urgent",
      priority: "high",
      reminderType: "6_WEEK",
    };
  }

  if (daysRemaining === 28) {
    return {
      title: "Probation Reminder (4 Weeks)",
      message: `Probation for ${employeeName} ends in 4 weeks.`,
      type: "warning",
      priority: "medium",
      reminderType: "4_WEEK",
    };
  }

  return null;
}

/**
 * Main probation processing logic
 */
export const processProbationNotifications = async () => {
  logger.info("Running probation cron...");
  const today = new Date();
  today.setHours(0, 0, 0, 0);

  try {
    // Fetch only probation employees
    const employees = await prisma.employee.findMany({
      where: {
        isDeleted: false,
        activeCarder: true,
        employmentStatus: "PROBATION",
      },
    });

    // logger.info(`Employees in PROBATION: ${employees.length}`);

    for (const employee of employees) {
      if (!employee.commencementDate || !employee.probationPeriod) {
        logger.info(
          `Employee ${employee.id}: missing commencementDate or probationPeriod — skipping`,
        );
        continue;
      }

      const probationDays = Number(employee.probationPeriod);

      // if (isNaN(probationDays)) {
      //   logger.info(`Employee ${employee.id}: invalid probationPeriod — skipping`);
      //   continue;
      // }

      const endDate = calculateProbationEndDate(
        employee.commencementDate,
        probationDays,
      );

      const diffDays = Math.ceil(
        (endDate.getTime() - today.getTime()) / (1000 * 60 * 60 * 24),
      );

      // Only trigger reminder days (42 & 28)
      if (![42, 28].includes(diffDays)) continue;

      logger.info(
        `Reminder day matched for ${employee.fullName} (${diffDays} days remaining, end: ${endDate.toISOString()})`,
      );

      const template = getNotificationMessage(
        employee.fullName,
        diffDays,
        endDate,
      );

      if (!template) continue;

      const subdivision = await prisma.subDivisions.findFirst({
        where: {
          division: { productCode: employee.divisionCode },
        },
        select: {
          hrbpId: true,
          hrbpHeadId: true,
          divisionErId: true,
        },
      });

      if (!subdivision) {
        logger.info(`Employee ${employee.id}: no subdivision found — skipping`);
        continue;
      }

      // Fetch assigned supervisors
      const supervisors = await prisma.supervisorMapping.findMany({
        where: { subordinateId: employee.id },
        select: { supervisorId: true },
      });

      const supervisorIds = supervisors.map((s) => s.supervisorId);

      const userIds = [
        ...supervisorIds,
        subdivision.hrbpId,
        subdivision.hrbpHeadId,
        subdivision.divisionErId,
      ].filter((id): id is string => Boolean(id));

      if (userIds.length === 0) {
        logger.info(
          `Employee ${employee.id}: no valid users to notify — skipping`,
        );
        continue;
      }

      await notificationService.createForUsers(userIds, {
        title: template.title,
        message: template.message,
        type: template.type,
        priority: template.priority,
        isActionRequired: true,
        employeeId: employee.id,
        candidateName: employee.fullName,
        metadata: {
          reminderType: template.reminderType,
          probationEndDate: endDate.toISOString(),
        },
      });

      logger.info(`Notification sent for ${employee.fullName}`);
    }

    logger.info("Probation cron completed");
  } catch (error) {
    logger.error("Probation cron error", error);
  }
};

/**
 * Start cron scheduler
 */
export const startProbationCron = () => {
  cron.schedule("0 9 * * *", async () => {
    await processProbationNotifications();
  });

  logger.info("Probation Cron Scheduled daily at 9am");
};
