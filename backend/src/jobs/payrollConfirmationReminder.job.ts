import cron from "node-cron";
import { prisma } from "../lib/prisma";
import { Logger } from "../utils/logger";
import { emailQueueService } from "../services/queues/emailQueue.service";

const logger = Logger.getInstance();

// Days without acknowledgement before escalating to Payroll Head / HRBP
const ESCALATION_DAYS = 3;

export const runPayrollConfirmationReminder = async (): Promise<void> => {
  logger.info("[PayrollConfirmationReminder] Running...");

  // Find all PAID cycles
  const paidCycles = await prisma.payrollCycle.findMany({
    where: { status: "PAID" },
    select: { id: true, month: true, year: true, subdivisionCode: true },
  });

  if (!paidCycles.length) {
    logger.info("[PayrollConfirmationReminder] No PAID cycles found — nothing to do.");
    return;
  }

  let reminded = 0;
  let escalated = 0;

  for (const cycle of paidCycles) {
    // Fetch all payrolls for the cycle and filter unconfirmed in memory.
    // This avoids a PrismaClientValidationError from the OR/null filter before the confirmedAt migration runs.
    const allPayrolls = await (prisma as any).payroll.findMany({
      where: { cycleId: cycle.id, employee: { isDeleted: false, activeCarder: true } },
      include: {
        employee: { select: { id: true, fullName: true, email: true, employeeNo: true } },
        confirmation: {
          select: { confirmedAt: true, reminderCount: true, reminderSentAt: true, escalatedAt: true },
        },
      },
    });

    const unconfirmed = allPayrolls.filter((p: any) => !p.confirmation?.confirmedAt);

    for (const payroll of unconfirmed) {
      const emp = payroll.employee;
      if (!emp?.email) continue;

      const existing = payroll.confirmation as {
        reminderCount: number;
        reminderSentAt: Date | null;
        escalatedAt: Date | null;
      } | null;

      // Skip if we already sent a reminder in the last 24 hours
      if (existing?.reminderSentAt) {
        const hoursSince =
          (Date.now() - new Date(existing.reminderSentAt).getTime()) / (1000 * 60 * 60);
        if (hoursSince < 24) continue;
      }

      const cycleTimestamp: Date = payroll.updatedAt ?? payroll.createdAt;
      const daysSincePaid = Math.floor(
        (Date.now() - new Date(cycleTimestamp).getTime()) / (1000 * 60 * 60 * 24),
      );

      const shouldEscalate = daysSincePaid >= ESCALATION_DAYS && !existing?.escalatedAt;
      const newReminderCount = (existing?.reminderCount ?? 0) + 1;
      const now = new Date();

      try {
        // Queue reminder email to the employee
        await emailQueueService.queuePayrollConfirmationReminder({
          email: emp.email,
          employeeName: emp.fullName,
          employeeNo: emp.employeeNo,
          month: cycle.month,
          year: cycle.year,
        });

        reminded++;

        // Upsert the reminder tracking record (confirmedAt stays null — employee hasn't confirmed)
        if (existing) {
          await (prisma as any).payrollConfirmation.update({
            where: { payrollId: payroll.id },
            data: {
              reminderSentAt: now,
              reminderCount: newReminderCount,
              ...(shouldEscalate ? { escalatedAt: now } : {}),
            },
          });
        } else {
          await (prisma as any).payrollConfirmation.create({
            data: {
              cycleId: cycle.id,
              payrollId: payroll.id,
              employeeId: emp.id,
              reminderSentAt: now,
              reminderCount: newReminderCount,
              // confirmedAt intentionally omitted — null until the employee confirms
            },
          });
        }

        // Notify the subdivision's HRBP + all Payroll Heads when threshold is crossed
        if (shouldEscalate) {
          const subdivision = await prisma.subDivisions.findUnique({
            where: { lobCode: cycle.subdivisionCode },
            select: {
              hrbp: { select: { email: true, name: true } },
              hrbpHead: { select: { email: true, name: true } },
            },
          });

          const payrollHeads = await prisma.user.findMany({
            where: { role: "PAYROLL_HEAD" },
            select: { email: true, name: true },
          });

          // HRBP and HRBP Head are subdivision-specific; Payroll Head is company-wide
          const notifyUsers = [
            subdivision?.hrbp,
            subdivision?.hrbpHead,
            ...payrollHeads,
          ].filter((u): u is { email: string; name: string } => !!u?.email);

          for (const u of notifyUsers) {
            await emailQueueService.queuePayrollConfirmationEscalation({
              email: u.email,
              recipientName: u.name,
              employeeName: emp.fullName,
              employeeNo: emp.employeeNo,
              month: cycle.month,
              year: cycle.year,
              daysPending: daysSincePaid,
            });
          }

          escalated++;
        }
      } catch (err) {
        logger.error(`[PayrollConfirmationReminder] Failed for payroll ${payroll.id}:`, err);
      }
    }
  }

  logger.info(
    `[PayrollConfirmationReminder] Done — reminded: ${reminded}, escalated: ${escalated}`,
  );
};

// Runs daily at 09:00
export const startPayrollConfirmationReminderCron = (): void => {
  cron.schedule("0 9 * * *", async () => {
    await runPayrollConfirmationReminder();
  });

  logger.info("[PayrollConfirmationReminder] Cron scheduled — runs daily at 09:00");
};
