import cron from "node-cron";
import { prisma } from "../lib/prisma";
import { Logger } from "../utils/logger";
import { NotificationService } from "../modules/hris/services/notification.service";

const logger = Logger.getInstance();
const notificationService = new NotificationService();

/**
 * Get notification template based on remaining days
 */
function getNotificationMessage(
  employeeName: string,
  daysRemaining: number,
  isExpat: boolean
) {
  const baseTitle = isExpat ? "Contract & Visa Renewal Reminder" : "Contract Renewal Reminder";
  const baseMsg = isExpat ? `Contract and Visa for ${employeeName} ends in` : `Contract for ${employeeName} ends in`;

  if (daysRemaining === 42) {
    return {
      title: `${baseTitle} (6 Weeks)`,
      message: `${baseMsg} 6 weeks.`,
      type: "urgent",
      priority: "high",
      reminderType: "6_WEEK",
    };
  }

  if (daysRemaining === 28) {
    return {
      title: `${baseTitle} (4 Weeks)`,
      message: `${baseMsg} 4 weeks.`,
      type: "warning",
      priority: "medium",
      reminderType: "4_WEEK",
    };
  }

  return null;
}

/**
 * Main contract renewal processing logic
 */
export const processContractRenewalNotifications = async () => {
  logger.info("Running contract renewal cron...");
  const today = new Date();
  today.setHours(0, 0, 0, 0);

  try {
    // Fetch only CONTRACT, active employees whose linked User account
    // (matched by email, no direct FK) isn't deactivated — filtered in SQL
    // rather than fetching then excluding in JS.
    const employees = await prisma.$queryRaw<
      Array<{
        id: string;
        fullName: string;
        contractEndDate: Date | null;
        isExpat: boolean;
        divisionCode: string;
      }>
    >`
      SELECT e.id, e."fullName", e."contractEndDate", e."isExpat", e."divisionCode"
      FROM "Employee" e
      LEFT JOIN "User" u ON u.email = e.email
      WHERE e."employmentType" = 'CONTRACT'
        AND e."activeCarder" = true
        AND e."isDeleted" = false
        AND u."isActive" = true
    `;

    logger.info(`Employees with CONTRACT: ${employees.length}`);

    for (const employee of employees) {
      if (!employee.contractEndDate) continue;

      const endDate = new Date(employee.contractEndDate);
      endDate.setHours(0, 0, 0, 0);

      const diffDays = Math.ceil(
        (endDate.getTime() - today.getTime()) / (1000 * 60 * 60 * 24)
      );

      // Only trigger reminder days (42 & 28)
      if (![42, 28].includes(diffDays)) continue;

      logger.info(`Reminder day matched for ${employee.fullName} (${diffDays} days remaining)`);

      const template = getNotificationMessage(
        employee.fullName,
        diffDays,
        employee.isExpat
      );

      if (!template) continue;

      // Find HRBP and Supervisor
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

      // Find Supervisor ID from SupervisorMapping or employeeMasterData if applicable
      // In this system, supervisors are often Candidates linked to the employee
      const mapping = await prisma.supervisorMapping.findFirst({
        where: { subordinateId: employee.id },
        select: { supervisorId: true },
      });

      const userIds = [
        subdivision?.hrbpId,
        subdivision?.hrbpHeadId,
        subdivision?.divisionErId,
        mapping?.supervisorId,
      ].filter((id): id is string => Boolean(id));

      if (userIds.length === 0) continue;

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
          contractEndDate: endDate.toISOString(),
          isExpat: employee.isExpat,
        },
      });

      logger.info(`Notification sent for ${employee.fullName}`);
    }

    logger.info("Contract renewal cron completed");
  } catch (error) {
    logger.error("Contract renewal cron error", error);
  }
};

/**
 * Start cron scheduler
 */
export const startContractRenewalCron = () => {
  cron.schedule("0 9 * * *", async () => {
    // cron.schedule("*/10 * * * * *", async () => {
    await processContractRenewalNotifications();
  });

  logger.info("Contract Renewal Cron Scheduled daily at 9:00 AM");
};
