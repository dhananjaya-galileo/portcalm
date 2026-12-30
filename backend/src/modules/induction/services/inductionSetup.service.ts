import { InductionBookingStatus } from "../../../../prisma/generated/prisma/client";
import { Role } from "../../../config/roles";
import { prisma } from "../../../lib/prisma";
import ErrorHandler from "../../../middlewares/errorHandler.middleware";
import {
  DEFAULT_INDUCTION_TEMPLATES,
  DEFAULT_INDUCTION_VENUES,
} from "../constants/induction.constants";
import { parseDateOnly, toDateKey } from "../utils/workingDays.util";
import { inductionNotificationService } from "./inductionNotification.service";

export interface ActorUser {
  id: string;
  role: string;
  name?: string | null;
  email?: string | null;
}

export class InductionSetupService {
  private seeded = false;

  async ensureDefaults(): Promise<void> {
    if (this.seeded) return;

    await prisma.inductionSettings.upsert({
      where: { id: "default" },
      create: { id: "default" },
      update: {},
    });

    const venueCount = await prisma.inductionVenue.count();
    if (venueCount === 0) {
      await prisma.inductionVenue.createMany({
        data: DEFAULT_INDUCTION_VENUES,
        skipDuplicates: true,
      });
    }

    for (const tpl of DEFAULT_INDUCTION_TEMPLATES) {
      const existing = await prisma.inductionNotificationTemplate.findUnique({
        where: { eventKey: tpl.eventKey },
        select: { toRoles: true, ccRoles: true, toEmails: true, ccEmails: true },
      });
      if (!existing) {
        await prisma.inductionNotificationTemplate.create({ data: tpl });
      } else if (
        existing.toRoles.length === 0 &&
        existing.ccRoles.length === 0 &&
        existing.toEmails.length === 0 &&
        existing.ccEmails.length === 0
      ) {
        await prisma.inductionNotificationTemplate.update({
          where: { eventKey: tpl.eventKey },
          data: {
            toRoles: tpl.toRoles,
            ccRoles: tpl.ccRoles,
          },
        });
      }
    }

    this.seeded = true;
  }

  async getSettings() {
    await this.ensureDefaults();
    return prisma.inductionSettings.findUniqueOrThrow({
      where: { id: "default" },
    });
  }

  async updateSettings(
    payload: {
      requireReviewerApproval?: boolean;
      requireEmployeeAcknowledgment?: boolean;
      slotSharingEnabled?: boolean;
      defaultMaxSubDivisionsPerSlot?: number;
      advanceBookingWindowDays?: number;
      cancellationCutoffDays?: number;
      day2ReminderWorkingDays?: number;
      day5EscalationWorkingDays?: number;
      weeklyReminderIntervalDays?: number;
      reassignmentResponseWorkingDays?: number;
      refresherPeriodMonths?: number;
    },
    actor: ActorUser,
  ) {
    await this.ensureDefaults();

    if (
      payload.refresherPeriodMonths !== undefined &&
      actor.role !== Role.ONBOARDING_HEAD
    ) {
      const existing = await prisma.inductionSettings.findUnique({
        where: { id: "default" },
        select: { refresherPeriodMonths: true },
      });
      if (
        existing &&
        existing.refresherPeriodMonths !== payload.refresherPeriodMonths
      ) {
        throw new ErrorHandler(
          "Only the Onboarding Head can change the refresher period.",
          403,
        );
      }
    }

    const updated = await prisma.inductionSettings.update({
      where: { id: "default" },
      data: {
        ...payload,
        updatedBy: actor.id,
      },
    });

    await prisma.inductionAuditLog.create({
      data: {
        action: "CONFIG_UPDATED",
        actorId: actor.id,
        actorName: actor.name ?? actor.email ?? undefined,
        actorRole: actor.role,
        reason: "Updated induction workflow & timing configuration",
        metadata: payload as any,
      },
    });

    return updated;
  }

  // ─── Venues ──────────────────────────────────────────────────────────────────

  async listVenues(includeInactive = false) {
    await this.ensureDefaults();
    return prisma.inductionVenue.findMany({
      where: includeInactive ? {} : { isActive: true },
      orderBy: [{ sortOrder: "asc" }, { name: "asc" }],
    });
  }

  async createVenue(
    payload: {
      name: string;
      description?: string | null;
      isActive?: boolean;
      sortOrder?: number;
    },
    actor: ActorUser,
  ) {
    await this.ensureDefaults();
    const existing = await prisma.inductionVenue.findUnique({
      where: { name: payload.name },
    });
    if (existing) {
      throw new ErrorHandler("A venue with this name already exists.", 409);
    }
    return prisma.inductionVenue.create({
      data: {
        name: payload.name,
        description: payload.description ?? null,
        isActive: payload.isActive ?? true,
        sortOrder: payload.sortOrder ?? 0,
        createdBy: actor.id,
      },
    });
  }

  async updateVenue(
    id: string,
    payload: {
      name?: string;
      description?: string | null;
      isActive?: boolean;
      sortOrder?: number;
    },
  ) {
    const venue = await prisma.inductionVenue.findUnique({ where: { id } });
    if (!venue) throw new ErrorHandler("Venue not found.", 404);

    return prisma.inductionVenue.update({
      where: { id },
      data: payload,
    });
  }

  async deleteVenue(id: string) {
    const venue = await prisma.inductionVenue.findUnique({ where: { id } });
    if (!venue) throw new ErrorHandler("Venue not found.", 404);

    return prisma.inductionVenue.update({
      where: { id },
      data: { isActive: false },
    });
  }

  // ─── Holidays ────────────────────────────────────────────────────────────────

  async listHolidays() {
    return prisma.inductionHoliday.findMany({
      orderBy: { date: "asc" },
    });
  }

  async getHolidayKeySet(): Promise<Set<string>> {
    const holidays = await prisma.inductionHoliday.findMany({
      select: { date: true },
    });
    return new Set(holidays.map((h) => toDateKey(h.date)));
  }

  async createHoliday(
    payload: { date: string; name: string; type: string },
    actor: ActorUser,
  ) {
    const date = parseDateOnly(payload.date);
    return prisma.inductionHoliday.upsert({
      where: { date },
      create: {
        date,
        name: payload.name,
        type: payload.type,
        createdBy: actor.id,
      },
      update: {
        name: payload.name,
        type: payload.type,
      },
    });
  }

  async deleteHoliday(id: string) {
    return prisma.inductionHoliday.delete({ where: { id } });
  }

  // ─── Blocked Dates ───────────────────────────────────────────────────────────

  async listBlockedDates() {
    return prisma.inductionBlockedDate.findMany({
      orderBy: { date: "asc" },
    });
  }

  /**
   * Blocks one or more dates. If existing pending/confirmed/reassigned bookings
   * fall on those dates, they automatically return to Not booked and ER + HRBP
   * are notified to rebook (no auto-reassign).
   */
  async blockDates(
    payload: { dates: string[]; reason?: string },
    actor: ActorUser,
  ) {
    const parsedDates = payload.dates.map((d) => parseDateOnly(d));
    const reason = payload.reason?.trim() || "Date blocked by Onboarding Admin";

    const affectedBookingsToNotify: {
      bookingId: string;
      divisionCode: string;
      subdivisionCode: string;
      slotDateLabel: string;
      slotTimeLabel: string;
      employeeNames: string[];
      requestIds: string[];
    }[] = [];

    await prisma.$transaction(async (tx) => {
      for (const date of parsedDates) {
        await tx.inductionBlockedDate.upsert({
          where: { date },
          create: { date, reason, createdBy: actor.id },
          update: { reason },
        });
      }

      // Deactivate slots on blocked dates
      await tx.inductionSlot.updateMany({
        where: { slotDate: { in: parsedDates } },
        data: { isActive: false },
      });

      // Find active bookings on blocked dates
      const affectedBookings = await tx.inductionBooking.findMany({
        where: {
          slot: { slotDate: { in: parsedDates } },
          status: {
            in: [
              InductionBookingStatus.PENDING_CONFIRMATION,
              InductionBookingStatus.CONFIRMED,
              InductionBookingStatus.REASSIGNED,
              InductionBookingStatus.PENDING_CANCELLATION_APPROVAL,
            ],
          },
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

      for (const booking of affectedBookings) {
        const requestIds = booking.requests.map((r) => r.id);
        const employeeNames = booking.requests.map(
          (r) =>
            r.employee?.fullName ?? r.candidate?.fullName ?? "Employee",
        );

        await tx.inductionBooking.update({
          where: { id: booking.id },
          data: {
            status: InductionBookingStatus.NOT_BOOKED,
            reviewerReason: `Date blocked: ${reason}`,
          },
        });

        if (requestIds.length > 0) {
          await tx.inductionRequest.updateMany({
            where: { id: { in: requestIds } },
            data: {
              bookingStatus: InductionBookingStatus.NOT_BOOKED,
              bookingId: null,
              proposedSlotId: null,
            },
          });

          await tx.inductionAuditLog.createMany({
            data: requestIds.map((requestId) => ({
              requestId,
              bookingId: booking.id,
              slotId: booking.slotId,
              action: "BLOCKED_DATE_CANCELLED",
              actorId: actor.id,
              actorName: actor.name ?? actor.email ?? undefined,
              actorRole: actor.role,
              reason,
            })),
          });
        }

        affectedBookingsToNotify.push({
          bookingId: booking.id,
          divisionCode: booking.divisionCode,
          subdivisionCode: booking.subdivisionCode,
          slotDateLabel: toDateKey(booking.slot.slotDate),
          slotTimeLabel: `${booking.slot.startTime}–${booking.slot.endTime}`,
          employeeNames,
          requestIds,
        });
      }
    });

    for (const item of affectedBookingsToNotify) {
      await inductionNotificationService.dispatch({
        eventKey: "BLOCKED_DATE_REBOOK",
        divisionCode: item.divisionCode,
        subdivisionCode: item.subdivisionCode,
        toRoles: [Role.DIVISION_ER, Role.HRBP],
        ccRoles: [Role.DIVISION_HEAD],
          variables: {
            slotDate: item.slotDateLabel,
            slotTime: item.slotTimeLabel,
            reason,
            reasonSentence: reason ? ` Reason: ${reason}.` : "",
            employeeCount: item.employeeNames.length,
            employeeNames: item.employeeNames.join(", "),
            subdivisionName: item.subdivisionCode,
          },
        redirectUrl: "/division-er/induction",
        requestIdsToLog: item.requestIds,
        reminderType: "BLOCKED_DATE_NOTICE",
        triggeredById: actor.id,
      });
    }

    return {
      blockedCount: parsedDates.length,
      cancelledBookingsCount: affectedBookingsToNotify.length,
    };
  }

  async unblockDate(id: string) {
    const record = await prisma.inductionBlockedDate.delete({ where: { id } });
    await prisma.inductionSlot.updateMany({
      where: { slotDate: record.date, isSessionCompleted: false },
      data: { isActive: true },
    });
    return record;
  }

  // ─── Notification Templates ──────────────────────────────────────────────────

  async listTemplates() {
    await this.ensureDefaults();
    return prisma.inductionNotificationTemplate.findMany({
      orderBy: { label: "asc" },
    });
  }

  async updateTemplate(
    eventKey: string,
    payload: {
      subjectTemplate: string;
      emailBodyTemplate: string;
      inAppTitleTemplate: string;
      inAppMessageTemplate: string;
      toRoles?: string[];
      ccRoles?: string[];
      toEmails?: string[];
      ccEmails?: string[];
      isActive?: boolean;
    },
    actor: ActorUser,
  ) {
    await this.ensureDefaults();
    const existing = await prisma.inductionNotificationTemplate.findUnique({
      where: { eventKey },
    });
    if (!existing) {
      throw new ErrorHandler("Notification template not found.", 404);
    }

    const normalizeList = (items?: string[]) =>
      items === undefined
        ? undefined
        : [...new Set(items.map((x) => x.trim()).filter(Boolean))];
    const normalizeEmails = (items?: string[]) =>
      items === undefined
        ? undefined
        : [...new Set(items.map((x) => x.trim().toLowerCase()).filter(Boolean))];

    const toRoles = normalizeList(payload.toRoles);
    const ccRolesClean = normalizeList(payload.ccRoles)?.filter(
      (r) => !(toRoles ?? existing.toRoles).includes(r),
    );
    const toEmails = normalizeEmails(payload.toEmails);
    const ccEmailsClean = normalizeEmails(payload.ccEmails)?.filter(
      (e) => !(toEmails ?? existing.toEmails).includes(e),
    );

    const updated = await prisma.inductionNotificationTemplate.update({
      where: { eventKey },
      data: {
        subjectTemplate: payload.subjectTemplate,
        emailBodyTemplate: payload.emailBodyTemplate,
        inAppTitleTemplate: payload.inAppTitleTemplate,
        inAppMessageTemplate: payload.inAppMessageTemplate,
        ...(toRoles !== undefined ? { toRoles } : {}),
        ...(ccRolesClean !== undefined ? { ccRoles: ccRolesClean } : {}),
        ...(toEmails !== undefined ? { toEmails } : {}),
        ...(ccEmailsClean !== undefined ? { ccEmails: ccEmailsClean } : {}),
        ...(payload.isActive !== undefined ? { isActive: payload.isActive } : {}),
        updatedBy: actor.id,
      },
    });

    await prisma.inductionAuditLog.create({
      data: {
        action: "TEMPLATE_UPDATED",
        actorId: actor.id,
        actorName: actor.name ?? actor.email ?? undefined,
        actorRole: actor.role,
        reason: `Updated notification template & recipients for ${eventKey}`,
        metadata: {
          eventKey,
          toRoles: updated.toRoles,
          ccRoles: updated.ccRoles,
          toEmails: updated.toEmails,
          ccEmails: updated.ccEmails,
        },
      },
    });

    return updated;
  }

  // ─── Time Slots ──────────────────────────────────────────────────────────────

  async listSlots(params?: {
    dateFrom?: string;
    dateTo?: string;
    includeInactive?: boolean;
    page?: number;
    limit?: number;
  }) {
    const where: any = {};
    if (!params?.includeInactive) {
      where.isActive = true;
    }
    if (params?.dateFrom || params?.dateTo) {
      where.slotDate = {};
      if (params.dateFrom) where.slotDate.gte = parseDateOnly(params.dateFrom);
      if (params.dateTo) where.slotDate.lte = parseDateOnly(params.dateTo);
    }

    const includeConfig = {
      bookings: {
        where: {
          status: {
            in: [
              InductionBookingStatus.PENDING_CONFIRMATION,
              InductionBookingStatus.CONFIRMED,
              InductionBookingStatus.REASSIGNED,
              InductionBookingStatus.PENDING_CANCELLATION_APPROVAL,
            ],
          },
        },
        select: {
          id: true,
          divisionCode: true,
          subdivisionCode: true,
          status: true,
          venueName: true,
          _count: { select: { requests: true } },
        },
      },
    };

    if (params?.page || params?.limit) {
      const limit = Math.min(100, Math.max(1, Number(params.limit || 20)));
      const total = await prisma.inductionSlot.count({ where });
      const totalPages = Math.max(1, Math.ceil(total / limit));
      const page = Math.min(Math.max(1, Number(params.page || 1)), totalPages);
      const items = await prisma.inductionSlot.findMany({
        where,
        include: includeConfig,
        orderBy: [{ slotDate: "asc" }, { startTime: "asc" }, { id: "asc" }],
        skip: (page - 1) * limit,
        take: limit,
      });
      return { items, pagination: { page, limit, total, totalPages } };
    }

    return prisma.inductionSlot.findMany({
      where,
      include: includeConfig,
      orderBy: [{ slotDate: "asc" }, { startTime: "asc" }],
    });
  }

  async createSlots(
    payload: {
      dates: string[];
      timeWindows: { startTime: string; endTime: string }[];
      maxSubDivisions?: number | null;
      notes?: string | null;
    },
    actor: ActorUser,
  ) {
    const blocked = await prisma.inductionBlockedDate.findMany({
      select: { date: true },
    });
    const blockedSet = new Set(blocked.map((b) => toDateKey(b.date)));

    const created: any[] = [];
    const skippedBlocked: string[] = [];

    for (const dateStr of payload.dates) {
      const slotDate = parseDateOnly(dateStr);
      const dateKey = toDateKey(slotDate);
      if (blockedSet.has(dateKey)) {
        skippedBlocked.push(dateKey);
        continue;
      }

      for (const win of payload.timeWindows) {
        if (win.startTime >= win.endTime) {
          throw new ErrorHandler(
            `Start time (${win.startTime}) must be before end time (${win.endTime}).`,
            400,
          );
        }

        const slot = await prisma.inductionSlot.upsert({
          where: {
            slotDate_startTime_endTime: {
              slotDate,
              startTime: win.startTime,
              endTime: win.endTime,
            },
          },
          create: {
            slotDate,
            startTime: win.startTime,
            endTime: win.endTime,
            maxSubDivisions: payload.maxSubDivisions ?? null,
            notes: payload.notes ?? null,
            isActive: true,
            createdBy: actor.id,
          },
          update: {
            isActive: true,
            maxSubDivisions: payload.maxSubDivisions ?? undefined,
            notes: payload.notes ?? undefined,
          },
        });
        created.push(slot);
      }
    }

    return { createdCount: created.length, skippedBlocked, slots: created };
  }

  async updateSlot(
    id: string,
    payload: {
      maxSubDivisions?: number | null;
      isActive?: boolean;
      notes?: string | null;
    },
  ) {
    const slot = await prisma.inductionSlot.findUnique({ where: { id } });
    if (!slot) throw new ErrorHandler("Slot not found.", 404);

    return prisma.inductionSlot.update({
      where: { id },
      data: payload,
    });
  }

  async deleteSlot(id: string) {
    const activeBookingCount = await prisma.inductionBooking.count({
      where: {
        slotId: id,
        status: {
          in: [
            InductionBookingStatus.PENDING_CONFIRMATION,
            InductionBookingStatus.CONFIRMED,
            InductionBookingStatus.REASSIGNED,
            InductionBookingStatus.PENDING_CANCELLATION_APPROVAL,
          ],
        },
      },
    });
    if (activeBookingCount > 0) {
      throw new ErrorHandler(
        "Cannot delete a slot that has active bookings. Block the date or cancel bookings first.",
        400,
      );
    }

    return prisma.inductionSlot.delete({ where: { id } });
  }
}

export const inductionSetupService = new InductionSetupService();
