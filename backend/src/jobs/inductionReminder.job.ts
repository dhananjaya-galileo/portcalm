import cron from "node-cron";
import {
  InductionBookingStatus,
  InductionEmployeeStatus,
  InductionType,
} from "../../prisma/generated/prisma/client";
import { Role } from "../config/roles";
import { prisma } from "../lib/prisma";
import { Logger } from "../utils/logger";
import { inductionNotificationService } from "../modules/induction/services/inductionNotification.service";
import { inductionSetupService } from "../modules/induction/services/inductionSetup.service";
import { inductionSyncService } from "../modules/induction/services/inductionSync.service";
import {
  countWorkingDaysBetween,
  todayDateOnly,
  toDateKey,
} from "../modules/induction/utils/workingDays.util";

const logger = Logger.getInstance();

export async function processInductionRemindersAndSync() {
  const syncResult = await inductionSyncService.syncAllPendingInductions();
  const [settings, holidayKeys] = await Promise.all([
    inductionSetupService.getSettings(),
    inductionSetupService.getHolidayKeySet(),
  ]);

  const now = new Date();
  const today = todayDateOnly();

  // 1. Reassignment 2-working-day timeout -> release proposed slot, revert to Not booked
  const expiredReassignments = await prisma.inductionBooking.findMany({
    where: {
      status: InductionBookingStatus.REASSIGNED,
      reassignmentDeadline: { lt: today },
    },
    include: {
      slot: true,
      requests: {
        include: {
          employee: { select: { fullName: true } },
          candidate: { select: { fullName: true } },
        },
      },
    },
  });

  let expiredReassignmentsCount = 0;
  for (const booking of expiredReassignments) {
    const reqIds = booking.requests.map((r) => r.id);
    const empNames = booking.requests.map(
      (r) => r.employee?.fullName ?? r.candidate?.fullName ?? "Employee",
    );

    await prisma.$transaction(async (tx) => {
      await tx.inductionBooking.update({
        where: { id: booking.id },
        data: {
          status: InductionBookingStatus.NOT_BOOKED,
          reviewerReason: "Reassignment expired (no ER response)",
        },
      });
      if (reqIds.length > 0) {
        await tx.inductionRequest.updateMany({
          where: { id: { in: reqIds } },
          data: {
            bookingStatus: InductionBookingStatus.NOT_BOOKED,
            bookingId: null,
            proposedSlotId: null,
          },
        });
        await tx.inductionAuditLog.createMany({
          data: reqIds.map((requestId) => ({
            requestId,
            bookingId: booking.id,
            slotId: booking.slotId,
            action: "REASSIGNMENT_EXPIRED",
            reason: `No response within ${settings.reassignmentResponseWorkingDays} working days`,
          })),
        });
      }
    });

    await inductionNotificationService.dispatch({
      eventKey: "REASSIGNMENT_EXPIRED",
      divisionCode: booking.divisionCode,
      subdivisionCode: booking.subdivisionCode,
      toRoles: [Role.DIVISION_ER, Role.DIVISION_HEAD, Role.HRBP],
      variables: {
        subdivisionName: booking.subdivisionCode,
        slotDate: toDateKey(booking.slot.slotDate),
        slotTime: `${booking.slot.startTime}–${booking.slot.endTime}`,
        employeeNames: empNames.join(", "),
        reassignmentWindow: settings.reassignmentResponseWorkingDays,
      },
      redirectUrl: "/division-er/induction",
      requestIdsToLog: reqIds,
      reminderType: "REASSIGNMENT_EXPIRY",
      isCron: true,
    });

    expiredReassignmentsCount += 1;
  }

  // 2. Process reminders & escalations for all active NOT_COMPLETED requests
  const pendingRequests = await prisma.inductionRequest.findMany({
    where: {
      isArchivedHistory: false,
      employeeStatus: InductionEmployeeStatus.NOT_COMPLETED,
    },
    include: {
      employee: { select: { fullName: true } },
      candidate: { select: { fullName: true } },
    },
  });

  let overdueAlertsSent = 0;
  let day2Sent = 0;
  let day5Sent = 0;
  let weeklySent = 0;
  const weeklyGroups = new Map<
    string,
    { divisionCode: string; subdivisionCode?: string; requestIds: string[] }
  >();

  for (const r of pendingRequests) {
    const empName = r.employee?.fullName ?? r.candidate?.fullName ?? "Employee";
    const inductionLabel =
      r.inductionType === InductionType.NEW_JOINER ? "New Joiner" : "Refresher";
    const baseVars = {
      employeeName: empName,
      inductionType: inductionLabel,
      divisionName: r.divisionCode,
      subdivisionName: r.subdivisionCode || r.divisionCode,
      bookingStatus: r.bookingStatus,
      dueDate: toDateKey(r.dueDate),
      day2WorkingDays: settings.day2ReminderWorkingDays,
    };

    const isUnbooked =
      r.bookingStatus === InductionBookingStatus.NOT_BOOKED ||
      r.bookingStatus === InductionBookingStatus.BOOKING_REQUESTED;

    // A. Day 7 / Month-End Overdue Alert (auto-notifies ER/Head & HRBP/Head to raise booking)
    if (r.isOverdue && !r.overdueNotifiedAt) {
      await inductionNotificationService.dispatch({
        eventKey: "OVERDUE_ALERT",
        divisionCode: r.divisionCode,
        subdivisionCode: r.subdivisionCode ?? undefined,
        toRoles: [Role.DIVISION_ER, Role.DIVISION_HEAD, Role.HRBP, Role.HRBP_HEAD],
        variables: baseVars,
        redirectUrl: "/division-er/induction",
        requestIdsToLog: [r.id],
        reminderType: "OVERDUE_ALERT",
        isCron: true,
      });
      await prisma.inductionRequest.update({
        where: { id: r.id },
        data: { overdueNotifiedAt: now },
      });
      overdueAlertsSent += 1;
    }

    // B. Day 2 & Day 5 stop once booked
    if (isUnbooked) {
      const refStart = r.requestedToBookAt ?? r.triggerDate;
      const elapsedWorkingDays = countWorkingDaysBetween(
        refStart,
        today,
        holidayKeys,
      );

      if (
        !r.day2ReminderSentAt &&
        elapsedWorkingDays >= settings.day2ReminderWorkingDays
      ) {
        await inductionNotificationService.dispatch({
          eventKey: "DAY2_REMINDER",
          divisionCode: r.divisionCode,
          subdivisionCode: r.subdivisionCode ?? undefined,
          toRoles: [Role.DIVISION_ER, Role.DIVISION_HEAD, Role.HRBP],
          variables: baseVars,
          redirectUrl: "/division-er/induction",
          requestIdsToLog: [r.id],
          reminderType: "DAY2_REMINDER",
          isCron: true,
        });
        await prisma.inductionRequest.update({
          where: { id: r.id },
          data: { day2ReminderSentAt: now },
        });
        day2Sent += 1;
      }

      if (
        !r.day5EscalationSentAt &&
        (elapsedWorkingDays >= settings.day5EscalationWorkingDays || r.isOverdue)
      ) {
        await inductionNotificationService.dispatch({
          eventKey: "DAY5_ESCALATION",
          divisionCode: r.divisionCode,
          subdivisionCode: r.subdivisionCode ?? undefined,
          toRoles: [Role.HRBP_HEAD, Role.DIVISION_HEAD],
          ccRoles: [Role.ONBOARDING_HEAD],
          variables: {
            ...baseVars,
            elapsedWorkingDays: Math.max(
              elapsedWorkingDays,
              settings.day5EscalationWorkingDays,
            ),
          },
          redirectUrl: "/hrbp-head",
          requestIdsToLog: [r.id],
          reminderType: "DAY5_ESCALATION",
          isCron: true,
        });
        await prisma.inductionRequest.update({
          where: { id: r.id },
          data: { day5EscalationSentAt: now },
        });
        day5Sent += 1;
      }
    }

    // C. Collect weekly reminders grouped per division/sub-division
    const lastWeeklyRef = r.lastWeeklyReminderSentAt ?? r.triggerDate;
    const daysSinceWeekly = Math.floor(
      (now.getTime() - lastWeeklyRef.getTime()) / (1000 * 60 * 60 * 24),
    );
    if (daysSinceWeekly >= settings.weeklyReminderIntervalDays) {
      const subCode = r.subdivisionCode ?? undefined;
      const groupKey = `${r.divisionCode}::${subCode || ""}`;
      const existing = weeklyGroups.get(groupKey) ?? {
        divisionCode: r.divisionCode,
        subdivisionCode: subCode,
        requestIds: [],
      };
      existing.requestIds.push(r.id);
      weeklyGroups.set(groupKey, existing);
    }
  }

  for (const group of weeklyGroups.values()) {
    await inductionNotificationService.dispatch({
      eventKey: "WEEKLY_REMINDER",
      divisionCode: group.divisionCode,
      subdivisionCode: group.subdivisionCode,
      toRoles: [Role.DIVISION_ER, Role.HRBP],
      ccRoles: [Role.ONBOARDING_REVIEWER, Role.ONBOARDING_HEAD],
      variables: {
        divisionName: group.divisionCode,
        subdivisionName: group.subdivisionCode || group.divisionCode,
      },
      redirectUrl: "/division-er/induction",
      requestIdsToLog: group.requestIds,
      reminderType: "WEEKLY_REMINDER",
      isCron: true,
    });
    await prisma.inductionRequest.updateMany({
      where: { id: { in: group.requestIds } },
      data: { lastWeeklyReminderSentAt: now },
    });
    weeklySent += group.requestIds.length;
  }

  return {
    ...syncResult,
    expiredReassignmentsCount,
    overdueAlertsSent,
    day2Sent,
    day5Sent,
    weeklySent,
  };
}

export function startInductionReminderCron() {
  // Runs daily at 08:30 AM server time
  cron.schedule("30 8 * * *", async () => {
    logger.info("[InductionJob] Running daily induction sync & reminders...");
    try {
      const result = await processInductionRemindersAndSync();
      logger.info("[InductionJob] Completed:", result);
    } catch (err) {
      logger.error("[InductionJob] Error during induction cron:", err);
    }
  });
  logger.info("[InductionJob] Induction cron scheduled — daily at 08:30");
}
