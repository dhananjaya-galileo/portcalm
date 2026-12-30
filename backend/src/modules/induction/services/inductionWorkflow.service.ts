import { randomUUID } from "crypto";
import {
  InductionAcknowledgmentStatus,
  InductionAttendanceStatus,
  InductionBookingStatus,
  InductionCancellationStatus,
  InductionCancellationType,
  InductionEmployeeStatus,
  InductionType,
  Prisma,
} from "../../../../prisma/generated/prisma/client";
import { ENV } from "../../../config/env";
import { Role } from "../../../config/roles";
import { prisma } from "../../../lib/prisma";
import ErrorHandler from "../../../middlewares/errorHandler.middleware";
import { DivisionsRepository } from "../../user/repositories/divisions.repository";
import {
  addCalendarDays,
  addWorkingDays,
  hasSessionPassed,
  isWeekend,
  isWithinCancellationCutoff,
  parseDateOnly,
  todayDateOnly,
  toDateKey,
} from "../utils/workingDays.util";
import { inductionNotificationService } from "./inductionNotification.service";
import { ActorUser, inductionSetupService } from "./inductionSetup.service";

export interface ResolvedScope {
  isOrgWide: boolean;
  divisionCodes: string[];
  subdivisionCodes: string[];
  isRefresherOnly: boolean;
  isReadOnly: boolean;
}

const ACTIVE_BOOKING_STATUSES: InductionBookingStatus[] = [
  InductionBookingStatus.PENDING_CONFIRMATION,
  InductionBookingStatus.CONFIRMED,
  InductionBookingStatus.REASSIGNED,
  InductionBookingStatus.PENDING_CANCELLATION_APPROVAL,
];

const INDUCTION_REQUEST_INCLUDE = {
  candidate: {
    select: {
      id: true,
      employeeId: true,
      employeeNo: true,
      fullName: true,
      email: true,
      contactNumber: true,
      nicOrPassport: true,
      nationality: true,
      joiningDate: true,
      commencementDate: true,
      positionAppliedFor: true,
      workLocation: true,
      department: { select: { name: true } },
      designation: { select: { title: true } },
    },
  },
  employee: {
    select: {
      id: true,
      employeeId: true,
      employeeNo: true,
      fullName: true,
      email: true,
      contactNumber: true,
      nicOrPassport: true,
      nationality: true,
      joiningDate: true,
      commencementDate: true,
      positionAppliedFor: true,
      workLocation: true,
      employmentType: true,
      employmentStatus: true,
      department: { select: { name: true } },
      designation: { select: { title: true } },
    },
  },
  booking: {
    include: {
      slot: true,
      cancellationRequests: {
        where: { status: InductionCancellationStatus.PENDING },
        take: 1,
        include: { proposedSlot: true },
      },
    },
  },
  proposedSlot: true,
  reminderLogs: {
    orderBy: { sentAt: "desc" as const },
    take: 10,
  },
} satisfies Prisma.InductionRequestInclude;

type InductionRequestRowPayload = Prisma.InductionRequestGetPayload<{
  include: typeof INDUCTION_REQUEST_INCLUDE;
}>;

export class InductionWorkflowService {
  private divisionRepo = new DivisionsRepository();

  async resolveUserScope(actor: ActorUser): Promise<ResolvedScope> {
    const role = actor.role as Role;

    if (
      role === Role.ONBOARDING_HEAD ||
      role === Role.ONBOARDING_REVIEWER ||
      role === Role.SUPER_ADMIN
    ) {
      return {
        isOrgWide: true,
        divisionCodes: [],
        subdivisionCodes: [],
        isRefresherOnly: false,
        isReadOnly: false,
      };
    }

    if (role === Role.GM || role === Role.GENERAL_HR_MANAGER) {
      return {
        isOrgWide: true,
        divisionCodes: [],
        subdivisionCodes: [],
        isRefresherOnly: false,
        isReadOnly: true,
      };
    }

    if (role === Role.DIVISION_ER) {
      const { productCodes, lobCodes } =
        await this.divisionRepo.getErSubdivisionScope(actor.id);
      return {
        isOrgWide: false,
        divisionCodes: productCodes,
        subdivisionCodes: lobCodes,
        isRefresherOnly: false,
        isReadOnly: false,
      };
    }

    if (role === Role.HRBP || role === Role.HRBP_HEAD) {
      const subs = await prisma.subDivisions.findMany({
        where: {
          isActive: true,
          ...(role === Role.HRBP
            ? { hrbpId: actor.id }
            : { hrbpHeadId: actor.id }),
        },
        include: { division: true },
      });
      if (subs.length > 0) {
        return {
          isOrgWide: false,
          divisionCodes: [
            ...new Set(subs.map((s) => s.division?.productCode).filter(Boolean) as string[]),
          ],
          subdivisionCodes: [...new Set(subs.map((s) => s.lobCode))],
          isRefresherOnly: false,
          isReadOnly: false,
        };
      }
      const fallback = await this.divisionRepo.getDivisionAndSubDivisionCodesByUserId(actor.id);
      return {
        isOrgWide: false,
        divisionCodes: fallback.productCodes,
        subdivisionCodes: fallback.lobCodes,
        isRefresherOnly: false,
        isReadOnly: false,
      };
    }

    if (role === Role.CLIENT_SERVICE_TEAM || role === Role.CLIENT_SERVICE_HEAD) {
      const subs = await prisma.subDivisions.findMany({
        where: {
          isActive: true,
          OR: [
            { clientServiceHeadId: actor.id },
            { clientServiceTeamId: actor.id },
            { clientServiceTeamMembers: { some: { userId: actor.id } } },
          ],
        },
        include: { division: true },
      });
      return {
        isOrgWide: false,
        divisionCodes: [
          ...new Set(subs.map((s) => s.division?.productCode).filter(Boolean) as string[]),
        ],
        subdivisionCodes: [...new Set(subs.map((s) => s.lobCode))],
        // PP-955: Client Service sees new joiners as well as refreshers (read only).
        isRefresherOnly: false,
        isReadOnly: true,
      };
    }

    // Division Head & any other division-scoped role
    const { productCodes, lobCodes } =
      await this.divisionRepo.getDivisionAndSubDivisionCodesByUserId(actor.id);
    return {
      isOrgWide: false,
      divisionCodes: productCodes,
      subdivisionCodes: lobCodes,
      isRefresherOnly: false,
      isReadOnly: false,
    };
  }

  private buildScopeWhere(scope: ResolvedScope) {
    if (scope.isOrgWide) return {};
    if (scope.subdivisionCodes.length > 0) {
      return {
        divisionCode: { in: scope.divisionCodes },
        subdivisionCode: { in: scope.subdivisionCodes },
      };
    }
    if (scope.divisionCodes.length > 0) {
      return { divisionCode: { in: scope.divisionCodes } };
    }
    // No division or sub-division assigned: match nothing. (A fake id string is not a valid
    // UUID and made the database answer with an error, which came back as a 500.)
    return { id: { in: [] as string[] } };
  }

  private async getEnrichmentMaps() {
    const [divisions, subDivisions, users] = await Promise.all([
      prisma.divisions.findMany({
        select: { productCode: true, companyName: true },
      }),
      prisma.subDivisions.findMany({
        select: {
          lobCode: true,
          lobName: true,
          hrbpId: true,
          hrbpHeadId: true,
        },
      }),
      prisma.user.findMany({
        select: { id: true, name: true, email: true },
      }),
    ]);

    const divisionMap = new Map(
      divisions.map((d) => [d.productCode, d.companyName]),
    );
    const subDivisionMap = new Map(subDivisions.map((s) => [s.lobCode, s]));
    const userMap = new Map(users.map((u) => [u.id, u]));

    return { divisionMap, subDivisionMap, userMap };
  }

  // ─── List Requests ───────────────────────────────────────────────────────────

  private buildRequestWhere(
    scope: ResolvedScope,
    query?: {
      inductionType?: "NEW_JOINER" | "REFRESHER" | "ALL";
      employeeStatus?: "NOT_COMPLETED" | "COMPLETED" | "ALL";
      bookingStatus?: string;
      divisionCode?: string;
      subdivisionCode?: string;
      employeeType?: "LOCAL" | "EXPAT" | "ALL";
      overdueOnly?: boolean;
      search?: string;
    },
  ): { where: any; empty: boolean } {
    const scopeWhere = this.buildScopeWhere(scope);
    const where: any = {
      isArchivedHistory: false,
      ...scopeWhere,
    };

    // Nothing assigned to this user: no rows, no query.
    if (
      !scope.isOrgWide &&
      scope.subdivisionCodes.length === 0 &&
      scope.divisionCodes.length === 0
    ) {
      return { where, empty: true };
    }

    if (scope.isRefresherOnly) {
      where.inductionType = InductionType.REFRESHER;
    } else if (query?.inductionType && query.inductionType !== "ALL") {
      where.inductionType = query.inductionType as InductionType;
    }

    if (query?.employeeStatus && query.employeeStatus !== "ALL") {
      where.employeeStatus = query.employeeStatus as InductionEmployeeStatus;
    }

    if (query?.bookingStatus && query.bookingStatus !== "ALL") {
      if (query.bookingStatus === "UNBOOKED") {
        where.bookingStatus = {
          in: [
            InductionBookingStatus.NOT_BOOKED,
            InductionBookingStatus.BOOKING_REQUESTED,
          ],
        };
      } else {
        where.bookingStatus = query.bookingStatus as InductionBookingStatus;
      }
    }

    if (query?.divisionCode) {
      if (!scope.isOrgWide && !scope.divisionCodes.includes(query.divisionCode)) {
        return { where, empty: true };
      }
      where.divisionCode = query.divisionCode;
    }

    if (query?.subdivisionCode) {
      if (
        !scope.isOrgWide &&
        scope.subdivisionCodes.length > 0 &&
        !scope.subdivisionCodes.includes(query.subdivisionCode)
      ) {
        return { where, empty: true };
      }
      where.subdivisionCode = query.subdivisionCode;
    }

    if (query?.employeeType === "LOCAL") where.isExpat = false;
    if (query?.employeeType === "EXPAT") where.isExpat = true;
    if (query?.overdueOnly) where.isOverdue = true;

    const searchTerm = query?.search?.trim();
    if (searchTerm) {
      const personSearch = {
        OR: [
          { fullName: { contains: searchTerm, mode: "insensitive" } },
          { email: { contains: searchTerm, mode: "insensitive" } },
          { nicOrPassport: { contains: searchTerm, mode: "insensitive" } },
          { employeeNo: { contains: searchTerm, mode: "insensitive" } },
          { employeeId: { contains: searchTerm, mode: "insensitive" } },
        ],
      };
      where.AND = [
        ...(Array.isArray(where.AND) ? where.AND : []),
        {
          OR: [{ employee: personSearch }, { candidate: personSearch }],
        },
      ];
    }

    return { where, empty: false };
  }

  private mapRequestRows(
    rows: InductionRequestRowPayload[],
    maps: Awaited<ReturnType<InductionWorkflowService["getEnrichmentMaps"]>>,
  ) {
    return rows.map((r) => {
      const person = r.employee ?? r.candidate;
      const sub = r.subdivisionCode
        ? maps.subDivisionMap.get(r.subdivisionCode)
        : undefined;
      const hrbpUser =
        r.hrbpUserId || sub?.hrbpId
          ? maps.userMap.get((r.hrbpUserId || sub?.hrbpId) as string)
          : undefined;
      const hrbpHeadUser =
        r.hrbpHeadUserId || sub?.hrbpHeadId
          ? maps.userMap.get((r.hrbpHeadUserId || sub?.hrbpHeadId) as string)
          : undefined;

      return {
        ...r,
        employeeName: person?.fullName ?? "Unknown",
        email: person?.email ?? "",
        contactNumber: person?.contactNumber ?? "",
        employeeNo: person?.employeeNo ?? null,
        employeeIdCode: person?.employeeId ?? null,
        nicOrPassport: person?.nicOrPassport ?? "",
        nationality: person?.nationality ?? "",
        joiningDate: person?.joiningDate ?? person?.commencementDate ?? null,
        designation:
          person?.designation?.title ?? person?.positionAppliedFor ?? "",
        department: person?.department?.name ?? "",
        workLocation: person?.workLocation ?? "",
        divisionName: maps.divisionMap.get(r.divisionCode) ?? r.divisionCode,
        subdivisionName: sub?.lobName ?? r.subdivisionCode ?? "—",
        hrbpName: hrbpUser?.name || hrbpUser?.email || "—",
        hrbpHeadName: hrbpHeadUser?.name || hrbpHeadUser?.email || "—",
        localOrExpat: r.isExpat ? "Expat" : "Local",
        lastReminderAt: r.reminderLogs[0]?.sentAt ?? null,
        lastReminderType: r.reminderLogs[0]?.reminderType ?? null,
      };
    });
  }

  private readonly requestInclude = INDUCTION_REQUEST_INCLUDE;

  async listRequests(
    actor: ActorUser,
    query?: {
      inductionType?: "NEW_JOINER" | "REFRESHER" | "ALL";
      employeeStatus?: "NOT_COMPLETED" | "COMPLETED" | "ALL";
      bookingStatus?: string;
      divisionCode?: string;
      subdivisionCode?: string;
      employeeType?: "LOCAL" | "EXPAT" | "ALL";
      overdueOnly?: boolean;
      search?: string;
    },
  ) {
    const scope = await this.resolveUserScope(actor);
    const { where, empty } = this.buildRequestWhere(scope, query);
    if (empty) return [];

    const [rows, maps] = await Promise.all([
      prisma.inductionRequest.findMany({
        where,
        include: this.requestInclude,
        orderBy: [{ isOverdue: "desc" }, { dueDate: "asc" }, { id: "asc" }],
      }),
      this.getEnrichmentMaps(),
    ]);

    return this.mapRequestRows(rows, maps);
  }

  async listRequestsPaginated(
    actor: ActorUser,
    query: {
      inductionType?: "NEW_JOINER" | "REFRESHER" | "ALL";
      employeeStatus?: "NOT_COMPLETED" | "COMPLETED" | "ALL";
      bookingStatus?: string;
      divisionCode?: string;
      subdivisionCode?: string;
      employeeType?: "LOCAL" | "EXPAT" | "ALL";
      overdueOnly?: boolean;
      search?: string;
      page?: number;
      limit?: number;
      extraAnd?: any[];
    },
  ) {
    const page = Math.max(1, Number(query.page || 1));
    const limit = Math.min(100, Math.max(1, Number(query.limit || 20)));
    const scope = await this.resolveUserScope(actor);
    const { where, empty } = this.buildRequestWhere(scope, query);

    if (empty) {
      return {
        items: [],
        pagination: { page, limit, total: 0, totalPages: 1 },
      };
    }

    if (query.extraAnd?.length) {
      where.AND = [
        ...(Array.isArray(where.AND) ? where.AND : []),
        ...query.extraAnd,
      ];
    }

    const total = await prisma.inductionRequest.count({ where });
    const totalPages = Math.max(1, Math.ceil(total / limit));
    const safePage = Math.min(page, totalPages);

    const [rows, maps] = await Promise.all([
      prisma.inductionRequest.findMany({
        where,
        include: this.requestInclude,
        orderBy: [{ isOverdue: "desc" }, { dueDate: "asc" }, { id: "asc" }],
        skip: (safePage - 1) * limit,
        take: limit,
      }),
      this.getEnrichmentMaps(),
    ]);

    return {
      items: this.mapRequestRows(rows, maps),
      pagination: { page: safePage, limit, total, totalPages },
    };
  }

  // ─── Available Slots Calendar (Privacy-Preserving) ───────────────────────────

  async getAvailableSlotsForBooking(
    actor: ActorUser,
    params?: { dateFrom?: string; dateTo?: string },
  ) {
    const [settings, scope, holidays, blockedDates] = await Promise.all([
      inductionSetupService.getSettings(),
      this.resolveUserScope(actor),
      prisma.inductionHoliday.findMany({ orderBy: { date: "asc" } }),
      prisma.inductionBlockedDate.findMany({ orderBy: { date: "asc" } }),
    ]);

    const today = todayDateOnly();
    const maxWindowDate = addCalendarDays(today, settings.advanceBookingWindowDays);

    const fromDate = params?.dateFrom ? parseDateOnly(params.dateFrom) : today;
    const rawTo = params?.dateTo ? parseDateOnly(params.dateTo) : maxWindowDate;
    // Enforce booking window for non-onboarding roles
    const toDate =
      scope.isOrgWide || rawTo <= maxWindowDate ? rawTo : maxWindowDate;

    const slots = await prisma.inductionSlot.findMany({
      where: {
        isActive: true,
        isSessionCompleted: false,
        slotDate: {
          gte: fromDate < today ? today : fromDate,
          lte: toDate,
        },
      },
      include: {
        bookings: {
          where: { status: { in: ACTIVE_BOOKING_STATUSES } },
          select: {
            id: true,
            divisionCode: true,
            subdivisionCode: true,
            status: true,
          },
        },
      },
      orderBy: [{ slotDate: "asc" }, { startTime: "asc" }],
    });

    const holidayMap = new Map(
      holidays.map((h) => [toDateKey(h.date), h]),
    );
    const blockedMap = new Map(
      blockedDates.map((b) => [toDateKey(b.date), b]),
    );

    const slotList = slots.map((slot) => {
      const dateKey = toDateKey(slot.slotDate);
      const holiday = holidayMap.get(dateKey);
      const blocked = blockedMap.get(dateKey);
      const maxCap = settings.slotSharingEnabled
        ? (slot.maxSubDivisions ?? settings.defaultMaxSubDivisionsPerSlot)
        : 1;

      const distinctBookedSubDivs = new Set(
        slot.bookings.map((b) => b.subdivisionCode || b.divisionCode),
      );
      const occupiedCount = distinctBookedSubDivs.size;
      const bookedByUserScope =
        !scope.isOrgWide &&
        slot.bookings.some(
          (b) =>
            scope.subdivisionCodes.includes(b.subdivisionCode) ||
            (scope.subdivisionCodes.length === 0 &&
              scope.divisionCodes.includes(b.divisionCode)),
        );

      const isAvailable =
        !holiday &&
        !blocked &&
        !isWeekend(slot.slotDate) &&
        (occupiedCount < maxCap || bookedByUserScope);

      // Privacy rule: divisions/sub-divisions see ONLY availability, never who else booked.
      return {
        id: slot.id,
        slotDate: dateKey,
        startTime: slot.startTime,
        endTime: slot.endTime,
        isAvailable,
        remainingSubDivisions: Math.max(0, maxCap - occupiedCount),
        maxSubDivisions: maxCap,
        bookedByMyTeam: bookedByUserScope,
        blockedReason: blocked?.reason ?? null,
        holidayName: holiday?.name ?? null,
        // Only Onboarding Head/Reviewer see full booking counts
        ...(scope.isOrgWide ? { occupiedSubDivisionsCount: occupiedCount } : {}),
      };
    });

    return {
      advanceBookingWindowDays: settings.advanceBookingWindowDays,
      cancellationCutoffDays: settings.cancellationCutoffDays,
      holidays: holidays.map((h) => ({
        date: toDateKey(h.date),
        name: h.name,
        type: h.type,
      })),
      blockedDates: blockedDates.map((b) => ({
        date: toDateKey(b.date),
        reason: b.reason,
      })),
      slots: slotList,
    };
  }

  // ─── Shared Slot Validation Helper ──────────────────────────────────────────

  private async validateTargetSlotForSubDivisions(
    slotId: string,
    subDivisionCodes: string[],
    isOrgWide: boolean,
  ) {
    const [settings, holidayKeys, slot] = await Promise.all([
      inductionSetupService.getSettings(),
      inductionSetupService.getHolidayKeySet(),
      prisma.inductionSlot.findUnique({
        where: { id: slotId },
        include: {
          bookings: { where: { status: { in: ACTIVE_BOOKING_STATUSES } } },
        },
      }),
    ]);

    if (!slot || !slot.isActive || slot.isSessionCompleted) {
      throw new ErrorHandler("Selected slot is not available.", 400);
    }

    const slotDateKey = toDateKey(slot.slotDate);
    const blocked = await prisma.inductionBlockedDate.findUnique({
      where: { date: slot.slotDate },
    });
    if (blocked) {
      throw new ErrorHandler(`Date ${slotDateKey} is blocked.`, 400);
    }
    if (isWeekend(slot.slotDate) || holidayKeys.has(slotDateKey)) {
      throw new ErrorHandler(`Date ${slotDateKey} is a weekend or holiday.`, 400);
    }

    const today = todayDateOnly();
    const maxAllowedDate = addCalendarDays(today, settings.advanceBookingWindowDays);
    if (slot.slotDate < today || (!isOrgWide && slot.slotDate > maxAllowedDate)) {
      throw new ErrorHandler(
        `Bookings can only be made up to ${settings.advanceBookingWindowDays} days in advance.`,
        400,
      );
    }

    const maxCap = settings.slotSharingEnabled
      ? (slot.maxSubDivisions ?? settings.defaultMaxSubDivisionsPerSlot)
      : 1;
    const occupied = new Set(
      slot.bookings.map((b) => b.subdivisionCode || b.divisionCode),
    );
    const additionalNeeded = subDivisionCodes.filter((c) => !occupied.has(c)).length;
    if (occupied.size + additionalNeeded > maxCap) {
      throw new ErrorHandler(
        `This time slot has reached its maximum sharing limit (${maxCap} sub-division(s)).`,
        409,
      );
    }

    return { settings, holidayKeys, slot, slotDateKey };
  }

  // ─── Submit Booking ──────────────────────────────────────────────────────────

  async submitBooking(
    payload: {
      requestIds: string[];
      slotId: string;
      venueId?: string | null;
      venueName?: string;
      remark?: string | null;
    },
    actor: ActorUser,
  ) {
    const [settings, scope, holidayKeys] = await Promise.all([
      inductionSetupService.getSettings(),
      this.resolveUserScope(actor),
      inductionSetupService.getHolidayKeySet(),
    ]);

    if (scope.isReadOnly) {
      throw new ErrorHandler("Your role has view-only access.", 403);
    }

    const slot = await prisma.inductionSlot.findUnique({
      where: { id: payload.slotId },
      include: {
        bookings: {
          where: { status: { in: ACTIVE_BOOKING_STATUSES } },
        },
      },
    });
    if (!slot || !slot.isActive || slot.isSessionCompleted) {
      throw new ErrorHandler("Selected slot is not available.", 400);
    }

    const slotDateKey = toDateKey(slot.slotDate);
    const blocked = await prisma.inductionBlockedDate.findUnique({
      where: { date: slot.slotDate },
    });
    if (blocked) {
      throw new ErrorHandler(`Date ${slotDateKey} is blocked.`, 400);
    }
    if (isWeekend(slot.slotDate) || holidayKeys.has(slotDateKey)) {
      throw new ErrorHandler(`Date ${slotDateKey} is a weekend or holiday.`, 400);
    }

    const today = todayDateOnly();
    const maxAllowedDate = addCalendarDays(today, settings.advanceBookingWindowDays);
    if (slot.slotDate < today || (!scope.isOrgWide && slot.slotDate > maxAllowedDate)) {
      throw new ErrorHandler(
        `Bookings can only be made up to ${settings.advanceBookingWindowDays} days in advance.`,
        400,
      );
    }

    let resolvedVenueName = payload.venueName?.trim() || "";
    if (payload.venueId) {
      const venue = await prisma.inductionVenue.findUnique({
        where: { id: payload.venueId },
      });
      if (!venue || !venue.isActive) {
        throw new ErrorHandler("Selected venue is not available.", 400);
      }
      resolvedVenueName = venue.name;
    }
    if (!resolvedVenueName) {
      throw new ErrorHandler("Venue is required.", 400);
    }

    const requests = await prisma.inductionRequest.findMany({
      where: {
        id: { in: payload.requestIds },
        isArchivedHistory: false,
      },
      include: {
        employee: { select: { fullName: true } },
        candidate: { select: { fullName: true } },
      },
    });

    if (requests.length !== payload.requestIds.length) {
      throw new ErrorHandler("One or more induction requests were not found.", 404);
    }

    for (const r of requests) {
      if (r.employeeStatus === InductionEmployeeStatus.COMPLETED) {
        throw new ErrorHandler("Cannot book an already completed induction.", 400);
      }
      if (
        r.bookingStatus !== InductionBookingStatus.NOT_BOOKED &&
        r.bookingStatus !== InductionBookingStatus.BOOKING_REQUESTED
      ) {
        throw new ErrorHandler(
          "One or more selected employees already have an active booking.",
          400,
        );
      }
      if (!scope.isOrgWide) {
        const subAllowed =
          scope.subdivisionCodes.length > 0
            ? Boolean(r.subdivisionCode && scope.subdivisionCodes.includes(r.subdivisionCode))
            : scope.divisionCodes.includes(r.divisionCode);
        if (!subAllowed) {
          throw new ErrorHandler("You can only book employees in your assigned scope.", 403);
        }
      }
    }

    // Group requests by sub-division (so each sub-division counts as 1 team on the slot)
    const groupedBySubDiv = new Map<string, typeof requests>();
    for (const r of requests) {
      const key = `${r.divisionCode}::${r.subdivisionCode || r.divisionCode}`;
      const list = groupedBySubDiv.get(key) ?? [];
      list.push(r);
      groupedBySubDiv.set(key, list);
    }

    const maxCap = settings.slotSharingEnabled
      ? (slot.maxSubDivisions ?? settings.defaultMaxSubDivisionsPerSlot)
      : 1;
    const alreadyBookedSubDivs = new Set(
      slot.bookings.map((b) => b.subdivisionCode || b.divisionCode),
    );

    const newSubDivsNeeded = [...groupedBySubDiv.keys()].filter((k) => {
      const subCode = k.split("::")[1];
      return !alreadyBookedSubDivs.has(subCode);
    });

    if (alreadyBookedSubDivs.size + newSubDivsNeeded.length > maxCap) {
      throw new ErrorHandler(
        `This time slot has reached its maximum sharing limit (${maxCap} sub-division(s)).`,
        409,
      );
    }

    const nextStatus = settings.requireReviewerApproval
      ? InductionBookingStatus.PENDING_CONFIRMATION
      : InductionBookingStatus.CONFIRMED;

    const createdBookings: {
      bookingId: string;
      divisionCode: string;
      subdivisionCode: string;
      employeeNames: string[];
      requestIds: string[];
    }[] = [];

    await prisma.$transaction(async (tx) => {
      for (const [groupKey, groupRequests] of groupedBySubDiv.entries()) {
        const [divisionCode, subdivisionCode] = groupKey.split("::");
        const booking = await tx.inductionBooking.create({
          data: {
            slotId: slot.id,
            divisionCode,
            subdivisionCode,
            venueId: payload.venueId ?? null,
            venueName: resolvedVenueName,
            remark: payload.remark?.trim() || null,
            bookedById: actor.id,
            bookedByRole: actor.role,
            status: nextStatus,
          },
        });

        const reqIds = groupRequests.map((r) => r.id);
        await tx.inductionRequest.updateMany({
          where: { id: { in: reqIds } },
          data: {
            bookingId: booking.id,
            bookingStatus: nextStatus,
            proposedSlotId: null,
          },
        });

        await tx.inductionAuditLog.createMany({
          data: reqIds.map((requestId) => ({
            requestId,
            bookingId: booking.id,
            slotId: slot.id,
            action: "BOOKED",
            actorId: actor.id,
            actorName: actor.name ?? actor.email ?? undefined,
            actorRole: actor.role,
            reason: payload.remark?.trim() || null,
            metadata: {
              slotDate: slotDateKey,
              startTime: slot.startTime,
              endTime: slot.endTime,
              venueName: resolvedVenueName,
              status: nextStatus,
            },
          })),
        });

        createdBookings.push({
          bookingId: booking.id,
          divisionCode,
          subdivisionCode,
          employeeNames: groupRequests.map(
            (r) => r.employee?.fullName ?? r.candidate?.fullName ?? "Employee",
          ),
          requestIds: reqIds,
        });
      }
    });

    const eventKey =
      nextStatus === InductionBookingStatus.PENDING_CONFIRMATION
        ? "BOOKING_SUBMITTED"
        : "BOOKING_CONFIRMED";

    for (const item of createdBookings) {
      await inductionNotificationService.dispatch({
        eventKey,
        divisionCode: item.divisionCode,
        subdivisionCode: item.subdivisionCode,
        toRoles: [
          Role.DIVISION_ER,
          Role.DIVISION_HEAD,
          Role.HRBP,
          Role.ONBOARDING_REVIEWER,
          Role.ONBOARDING_HEAD,
        ],
        variables: {
          divisionName: item.divisionCode,
          subdivisionName: item.subdivisionCode,
          slotDate: slotDateKey,
          slotTime: `${slot.startTime}–${slot.endTime}`,
          venueName: resolvedVenueName,
          employeeCount: item.employeeNames.length,
          employeeNames: item.employeeNames.join(", "),
          remarkBlock: payload.remark ? ` Remark: ${payload.remark}.` : "",
          actorName: actor.name || actor.email || actor.role,
        },
        redirectUrl: "/onboarding/induction",
        requestIdsToLog: item.requestIds,
        reminderType: eventKey,
        triggeredById: actor.id,
      });
    }

    return {
      status: nextStatus,
      bookingsCount: createdBookings.length,
      bookingIds: createdBookings.map((b) => b.bookingId),
    };
  }

  // ─── Reviewer Review (Confirm / Reject / Assign Another Slot) ───────────────

  async reviewBooking(
    bookingId: string,
    payload: {
      action: "CONFIRM" | "REJECT" | "ASSIGN_ANOTHER_SLOT";
      reason?: string;
      newSlotId?: string;
    },
    actor: ActorUser,
  ) {
    const booking = await prisma.inductionBooking.findUnique({
      where: { id: bookingId },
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
    if (!booking) throw new ErrorHandler("Booking not found.", 404);

    if (
      booking.status !== InductionBookingStatus.PENDING_CONFIRMATION &&
      booking.status !== InductionBookingStatus.REASSIGNED
    ) {
      throw new ErrorHandler(
        "Only pending confirmation bookings can be reviewed.",
        400,
      );
    }

    const requestIds = booking.requests.map((r) => r.id);
    const employeeNames = booking.requests.map(
      (r) => r.employee?.fullName ?? r.candidate?.fullName ?? "Employee",
    );

    if (payload.action === "CONFIRM") {
      await prisma.$transaction(async (tx) => {
        await tx.inductionBooking.update({
          where: { id: booking.id },
          data: {
            status: InductionBookingStatus.CONFIRMED,
            reviewerDecisionBy: actor.id,
            reviewerDecisionAt: new Date(),
            reviewerReason: payload.reason ?? null,
          },
        });
        await tx.inductionRequest.updateMany({
          where: { id: { in: requestIds } },
          data: {
            bookingStatus: InductionBookingStatus.CONFIRMED,
            proposedSlotId: null,
          },
        });
        await tx.inductionAuditLog.createMany({
          data: requestIds.map((requestId) => ({
            requestId,
            bookingId: booking.id,
            slotId: booking.slotId,
            action: "CONFIRMED",
            actorId: actor.id,
            actorName: actor.name ?? actor.email ?? undefined,
            actorRole: actor.role,
            reason: payload.reason ?? null,
          })),
        });
      });

      await inductionNotificationService.dispatch({
        eventKey: "BOOKING_CONFIRMED",
        divisionCode: booking.divisionCode,
        subdivisionCode: booking.subdivisionCode,
        toRoles: [Role.DIVISION_ER, Role.DIVISION_HEAD, Role.HRBP],
        variables: {
          divisionName: booking.divisionCode,
          subdivisionName: booking.subdivisionCode,
          slotDate: toDateKey(booking.slot.slotDate),
          slotTime: `${booking.slot.startTime}–${booking.slot.endTime}`,
          venueName: booking.venueName,
          employeeCount: employeeNames.length,
          employeeNames: employeeNames.join(", "),
          actorName: actor.name || actor.email || actor.role,
        },
        redirectUrl: "/division-er/induction",
        requestIdsToLog: requestIds,
        reminderType: "BOOKING_CONFIRMED",
        triggeredById: actor.id,
      });

      return { status: InductionBookingStatus.CONFIRMED };
    }

    if (payload.action === "REJECT") {
      if (!payload.reason?.trim()) {
        throw new ErrorHandler("Rejection reason is required.", 400);
      }

      await prisma.$transaction(async (tx) => {
        await tx.inductionBooking.update({
          where: { id: booking.id },
          data: {
            status: InductionBookingStatus.NOT_BOOKED,
            reviewerDecisionBy: actor.id,
            reviewerDecisionAt: new Date(),
            reviewerReason: payload.reason!.trim(),
          },
        });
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
            action: "REJECTED",
            actorId: actor.id,
            actorName: actor.name ?? actor.email ?? undefined,
            actorRole: actor.role,
            reason: payload.reason!.trim(),
          })),
        });
      });

      await inductionNotificationService.dispatch({
        eventKey: "BOOKING_REJECTED",
        divisionCode: booking.divisionCode,
        subdivisionCode: booking.subdivisionCode,
        toRoles: [Role.DIVISION_ER, Role.HRBP],
        ccRoles: [Role.DIVISION_HEAD],
        variables: {
          subdivisionName: booking.subdivisionCode,
          slotDate: toDateKey(booking.slot.slotDate),
          slotTime: `${booking.slot.startTime}–${booking.slot.endTime}`,
          employeeCount: employeeNames.length,
          employeeNames: employeeNames.join(", "),
          reason: payload.reason!.trim(),
          actorName: actor.name || actor.email || actor.role,
        },
        redirectUrl: "/division-er/induction",
        requestIdsToLog: requestIds,
        reminderType: "BOOKING_REJECTED",
        triggeredById: actor.id,
      });

      return { status: InductionBookingStatus.NOT_BOOKED };
    }

    // ASSIGN_ANOTHER_SLOT
    if (!payload.reason?.trim()) {
      throw new ErrorHandler("Reason is required when assigning another slot.", 400);
    }
    if (!payload.newSlotId) {
      throw new ErrorHandler("Please choose an alternative slot.", 400);
    }

    const [settings, holidayKeys, newSlot] = await Promise.all([
      inductionSetupService.getSettings(),
      inductionSetupService.getHolidayKeySet(),
      prisma.inductionSlot.findUnique({
        where: { id: payload.newSlotId },
        include: {
          bookings: { where: { status: { in: ACTIVE_BOOKING_STATUSES } } },
        },
      }),
    ]);

    if (!newSlot || !newSlot.isActive || newSlot.isSessionCompleted) {
      throw new ErrorHandler("Proposed alternative slot is not available.", 400);
    }

    const maxCap = settings.slotSharingEnabled
      ? (newSlot.maxSubDivisions ?? settings.defaultMaxSubDivisionsPerSlot)
      : 1;
    const occupied = new Set(
      newSlot.bookings.map((b) => b.subdivisionCode || b.divisionCode),
    );
    if (!occupied.has(booking.subdivisionCode) && occupied.size >= maxCap) {
      throw new ErrorHandler("Proposed slot has no remaining capacity.", 409);
    }

    const deadline = addWorkingDays(
      new Date(),
      settings.reassignmentResponseWorkingDays,
      holidayKeys,
    );

    await prisma.$transaction(async (tx) => {
      await tx.inductionBooking.update({
        where: { id: booking.id },
        data: {
          status: InductionBookingStatus.REASSIGNED,
          reassignedFromSlotId: booking.slotId,
          slotId: newSlot.id,
          reassignedAt: new Date(),
          reassignmentDeadline: deadline,
          reviewerDecisionBy: actor.id,
          reviewerDecisionAt: new Date(),
          reviewerReason: payload.reason!.trim(),
        },
      });
      await tx.inductionRequest.updateMany({
        where: { id: { in: requestIds } },
        data: {
          bookingStatus: InductionBookingStatus.REASSIGNED,
          proposedSlotId: newSlot.id,
        },
      });
      await tx.inductionAuditLog.createMany({
        data: requestIds.map((requestId) => ({
          requestId,
          bookingId: booking.id,
          slotId: newSlot.id,
          action: "REASSIGNED",
          actorId: actor.id,
          actorName: actor.name ?? actor.email ?? undefined,
          actorRole: actor.role,
          reason: payload.reason!.trim(),
          metadata: {
            oldSlotId: booking.slotId,
            newSlotId: newSlot.id,
            reassignmentDeadline: toDateKey(deadline),
          },
        })),
      });
    });

    await inductionNotificationService.dispatch({
      eventKey: "SLOT_REASSIGNED",
      divisionCode: booking.divisionCode,
      subdivisionCode: booking.subdivisionCode,
      toRoles: [Role.DIVISION_ER, Role.DIVISION_HEAD, Role.HRBP],
      variables: {
        subdivisionName: booking.subdivisionCode,
        slotDate: toDateKey(newSlot.slotDate),
        slotTime: `${newSlot.startTime}–${newSlot.endTime}`,
        venueName: booking.venueName,
        employeeCount: employeeNames.length,
        employeeNames: employeeNames.join(", "),
        reason: payload.reason!.trim(),
        reassignmentWindow: settings.reassignmentResponseWorkingDays,
      },
      redirectUrl: "/division-er/induction",
      requestIdsToLog: requestIds,
      reminderType: "SLOT_REASSIGNED",
      triggeredById: actor.id,
    });

    return {
      status: InductionBookingStatus.REASSIGNED,
      reassignmentDeadline: deadline,
    };
  }

  // ─── ER / Division Head Response to Reassignment ─────────────────────────────

  async respondToReassignment(
    bookingId: string,
    payload: {
      action: "ACCEPT" | "DECLINE_AND_REBOOK";
      newSlotId?: string;
      venueId?: string | null;
      venueName?: string;
      remark?: string | null;
    },
    actor: ActorUser,
  ) {
    const booking = await prisma.inductionBooking.findUnique({
      where: { id: bookingId },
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
    if (!booking) throw new ErrorHandler("Booking not found.", 404);
    if (booking.status !== InductionBookingStatus.REASSIGNED) {
      throw new ErrorHandler("This booking is not awaiting reassignment acceptance.", 400);
    }

    const requestIds = booking.requests.map((r) => r.id);
    const employeeNames = booking.requests.map(
      (r) => r.employee?.fullName ?? r.candidate?.fullName ?? "Employee",
    );

    if (payload.action === "ACCEPT") {
      await prisma.$transaction(async (tx) => {
        await tx.inductionBooking.update({
          where: { id: booking.id },
          data: {
            status: InductionBookingStatus.CONFIRMED,
            erRespondedAt: new Date(),
            erRespondedBy: actor.id,
          },
        });
        await tx.inductionRequest.updateMany({
          where: { id: { in: requestIds } },
          data: {
            bookingStatus: InductionBookingStatus.CONFIRMED,
            proposedSlotId: null,
          },
        });
        await tx.inductionAuditLog.createMany({
          data: requestIds.map((requestId) => ({
            requestId,
            bookingId: booking.id,
            slotId: booking.slotId,
            action: "ER_ACCEPTED",
            actorId: actor.id,
            actorName: actor.name ?? actor.email ?? undefined,
            actorRole: actor.role,
          })),
        });
      });

      await inductionNotificationService.dispatch({
        eventKey: "BOOKING_CONFIRMED",
        divisionCode: booking.divisionCode,
        subdivisionCode: booking.subdivisionCode,
        toRoles: [Role.ONBOARDING_REVIEWER, Role.ONBOARDING_HEAD, Role.HRBP],
        variables: {
          divisionName: booking.divisionCode,
          subdivisionName: booking.subdivisionCode,
          slotDate: toDateKey(booking.slot.slotDate),
          slotTime: `${booking.slot.startTime}–${booking.slot.endTime}`,
          venueName: booking.venueName,
          employeeCount: employeeNames.length,
          employeeNames: employeeNames.join(", "),
          actorName: actor.name || actor.email || actor.role,
        },
        redirectUrl: "/onboarding/induction",
        requestIdsToLog: requestIds,
        reminderType: "ER_ACCEPTED",
        triggeredById: actor.id,
      });

      return { status: InductionBookingStatus.CONFIRMED };
    }

    // DECLINE_AND_REBOOK -> ER picks another slot -> returns to PENDING_CONFIRMATION
    if (!payload.newSlotId) {
      throw new ErrorHandler("Please pick a new available slot when declining.", 400);
    }

    const settings = await inductionSetupService.getSettings();
    const newSlot = await prisma.inductionSlot.findUnique({
      where: { id: payload.newSlotId },
      include: {
        bookings: { where: { status: { in: ACTIVE_BOOKING_STATUSES } } },
      },
    });
    if (!newSlot || !newSlot.isActive || newSlot.isSessionCompleted) {
      throw new ErrorHandler("Selected slot is unavailable.", 400);
    }

    const maxCap = settings.slotSharingEnabled
      ? (newSlot.maxSubDivisions ?? settings.defaultMaxSubDivisionsPerSlot)
      : 1;
    const occupied = new Set(
      newSlot.bookings.map((b) => b.subdivisionCode || b.divisionCode),
    );
    if (!occupied.has(booking.subdivisionCode) && occupied.size >= maxCap) {
      throw new ErrorHandler("Selected slot has reached capacity.", 409);
    }

    const nextStatus = settings.requireReviewerApproval
      ? InductionBookingStatus.PENDING_CONFIRMATION
      : InductionBookingStatus.CONFIRMED;

    await prisma.$transaction(async (tx) => {
      await tx.inductionBooking.update({
        where: { id: booking.id },
        data: {
          slotId: newSlot.id,
          venueId: payload.venueId ?? booking.venueId,
          venueName: payload.venueName?.trim() || booking.venueName,
          remark: payload.remark ?? booking.remark,
          status: nextStatus,
          erRespondedAt: new Date(),
          erRespondedBy: actor.id,
          reassignmentDeadline: null,
        },
      });
      await tx.inductionRequest.updateMany({
        where: { id: { in: requestIds } },
        data: {
          bookingStatus: nextStatus,
          proposedSlotId: null,
        },
      });
      await tx.inductionAuditLog.createMany({
        data: requestIds.map((requestId) => ({
          requestId,
          bookingId: booking.id,
          slotId: newSlot.id,
          action: "ER_DECLINED",
          actorId: actor.id,
          actorName: actor.name ?? actor.email ?? undefined,
          actorRole: actor.role,
          reason: "Declined reassigned slot and picked a new slot",
        })),
      });
    });

    await inductionNotificationService.dispatch({
      eventKey: "BOOKING_SUBMITTED",
      divisionCode: booking.divisionCode,
      subdivisionCode: booking.subdivisionCode,
      toRoles: [Role.ONBOARDING_REVIEWER, Role.ONBOARDING_HEAD, Role.HRBP],
      variables: {
        divisionName: booking.divisionCode,
        subdivisionName: booking.subdivisionCode,
        slotDate: toDateKey(newSlot.slotDate),
        slotTime: `${newSlot.startTime}–${newSlot.endTime}`,
        venueName: payload.venueName?.trim() || booking.venueName,
        employeeCount: employeeNames.length,
        employeeNames: employeeNames.join(", "),
        remarkBlock: "",
        actorName: actor.name || actor.email || actor.role,
      },
      redirectUrl: "/onboarding/induction",
      requestIdsToLog: requestIds,
      reminderType: "ER_DECLINED_REBOOK",
      triggeredById: actor.id,
    });

    return { status: nextStatus };
  }

  // ─── Cancel / Reschedule / Approval Workflows ────────────────────────────────

  async cancelOrReschedule(
    bookingId: string,
    payload: {
      action:
        | "CANCEL"
        | "RESCHEDULE"
        | "REQUEST_NOT_COMPLETED_RESCHEDULE"
        | "REVIEWER_CANCEL_FOR_APPROVAL";
      reason: string;
      newSlotId?: string;
      venueId?: string | null;
      venueName?: string;
      remark?: string | null;
    },
    actor: ActorUser,
  ) {
    const [settings, booking] = await Promise.all([
      inductionSetupService.getSettings(),
      prisma.inductionBooking.findUnique({
        where: { id: bookingId },
        include: {
          slot: true,
          requests: {
            include: {
              employee: { select: { fullName: true } },
              candidate: { select: { fullName: true } },
            },
          },
        },
      }),
    ]);

    if (!booking) throw new ErrorHandler("Booking not found.", 404);
    const requestIds = booking.requests.map((r) => r.id);
    const employeeNames = booking.requests.map(
      (r) => r.employee?.fullName ?? r.candidate?.fullName ?? "Employee",
    );

    const insideCutoff = isWithinCancellationCutoff(
      booking.slot.slotDate,
      booking.slot.startTime,
      settings.cancellationCutoffDays,
    );
    const sessionPassed = hasSessionPassed(
      booking.slot.slotDate,
      booking.slot.startTime,
    );

    // 1. Direct Cancel or Reschedule (must be before cut-off for non-onboarding roles)
    if (payload.action === "CANCEL" || payload.action === "RESCHEDULE") {
      const isOnboardingAdmin =
        actor.role === Role.ONBOARDING_REVIEWER ||
        actor.role === Role.ONBOARDING_HEAD;

      if (!isOnboardingAdmin && (insideCutoff || sessionPassed)) {
        throw new ErrorHandler(
          `Direct cancel/reschedule is only allowed at least ${settings.cancellationCutoffDays} day(s) before the session. Submit a reschedule approval request instead.`,
          400,
        );
      }

      if (payload.action === "CANCEL") {
        await prisma.$transaction(async (tx) => {
          await tx.inductionBooking.update({
            where: { id: booking.id },
            data: {
              status: InductionBookingStatus.NOT_BOOKED,
              reviewerReason: payload.reason,
            },
          });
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
              action: "CANCELLED",
              actorId: actor.id,
              actorName: actor.name ?? actor.email ?? undefined,
              actorRole: actor.role,
              reason: payload.reason,
            })),
          });
        });

        await inductionNotificationService.dispatch({
          eventKey: "BOOKING_CANCELLED",
          divisionCode: booking.divisionCode,
          subdivisionCode: booking.subdivisionCode,
          toRoles: [
            Role.DIVISION_ER,
            Role.HRBP,
            Role.ONBOARDING_REVIEWER,
          ],
          variables: {
            subdivisionName: booking.subdivisionCode,
            slotDate: toDateKey(booking.slot.slotDate),
            slotTime: `${booking.slot.startTime}–${booking.slot.endTime}`,
            employeeCount: employeeNames.length,
            employeeNames: employeeNames.join(", "),
            reason: payload.reason,
            actionTitle: "Cancelled",
            actionOutcome: "cancelled",
            reasonSentence: payload.reason ? ` Reason: ${payload.reason}.` : "",
            actorName: actor.name || actor.email || actor.role,
          },
          redirectUrl: "/division-er/induction",
          requestIdsToLog: requestIds,
          reminderType: "BOOKING_CANCELLED",
          triggeredById: actor.id,
        });

        return { status: InductionBookingStatus.NOT_BOOKED };
      }

      // Direct RESCHEDULE
      if (!payload.newSlotId) {
        throw new ErrorHandler("New slot is required for rescheduling.", 400);
      }
      const { slot: newSlot } = await this.validateTargetSlotForSubDivisions(
        payload.newSlotId,
        [booking.subdivisionCode || booking.divisionCode],
        isOnboardingAdmin,
      );
      const nextStatus = settings.requireReviewerApproval
        ? InductionBookingStatus.PENDING_CONFIRMATION
        : InductionBookingStatus.CONFIRMED;

      await prisma.$transaction(async (tx) => {
        await tx.inductionBooking.update({
          where: { id: booking.id },
          data: {
            slotId: newSlot.id,
            venueId: payload.venueId ?? booking.venueId,
            venueName: payload.venueName?.trim() || booking.venueName,
            remark: payload.remark ?? booking.remark,
            status: nextStatus,
          },
        });
        await tx.inductionRequest.updateMany({
          where: { id: { in: requestIds } },
          data: { bookingStatus: nextStatus },
        });
        await tx.inductionAuditLog.createMany({
          data: requestIds.map((requestId) => ({
            requestId,
            bookingId: booking.id,
            slotId: newSlot.id,
            action: "RESCHEDULED",
            actorId: actor.id,
            actorName: actor.name ?? actor.email ?? undefined,
            actorRole: actor.role,
            reason: payload.reason,
          })),
        });
      });

      const newSlotDateKey = toDateKey(newSlot.slotDate);
      const newSlotTimeLabel = `${newSlot.startTime}–${newSlot.endTime}`;
      await inductionNotificationService.dispatch({
        eventKey: "BOOKING_CANCELLED",
        divisionCode: booking.divisionCode,
        subdivisionCode: booking.subdivisionCode,
        toRoles: [
          Role.DIVISION_ER,
          Role.HRBP,
          Role.ONBOARDING_REVIEWER,
        ],
        variables: {
          subdivisionName: booking.subdivisionCode,
          slotDate: toDateKey(booking.slot.slotDate),
          slotTime: newSlotTimeLabel,
          employeeCount: employeeNames.length,
          employeeNames: employeeNames.join(", "),
          reason: payload.reason,
          actionTitle: "Rescheduled",
          actionOutcome: `rescheduled to ${newSlotDateKey} (${newSlotTimeLabel})`,
          reasonSentence: payload.reason ? ` Reason: ${payload.reason}.` : "",
          actorName: actor.name || actor.email || actor.role,
        },
        redirectUrl: "/division-er/induction",
        requestIdsToLog: requestIds,
        reminderType: "BOOKING_RESCHEDULED",
        triggeredById: actor.id,
      });

      return { status: nextStatus };
    }

    // 2. Booked, but not completed by one or both parties -> ER/Head/HRBP requests cancellation + proposes new slot -> Onboarding Head approval
    // 3. Cancellation initiated by Onboarding Reviewer -> goes to Onboarding Head for approval
    const cancelType =
      payload.action === "REVIEWER_CANCEL_FOR_APPROVAL"
        ? InductionCancellationType.REVIEWER_CANCELLATION
        : InductionCancellationType.ER_NOT_COMPLETED_RESCHEDULE;

    if (
      cancelType === InductionCancellationType.ER_NOT_COMPLETED_RESCHEDULE &&
      !payload.newSlotId
    ) {
      throw new ErrorHandler(
        "Please propose a new time slot for reschedule approval.",
        400,
      );
    }

    const cancelReq = await prisma.$transaction(async (tx) => {
      const created = await tx.inductionCancellationRequest.create({
        data: {
          bookingId: booking.id,
          requestId: requestIds[0] ?? null,
          type: cancelType,
          status: InductionCancellationStatus.PENDING,
          reason: payload.reason,
          proposedSlotId: payload.newSlotId ?? null,
          proposedVenueName: payload.venueName?.trim() || null,
          proposedRemark: payload.remark?.trim() || null,
          requestedBy: actor.id,
          requestedByRole: actor.role,
        },
      });

      await tx.inductionBooking.update({
        where: { id: booking.id },
        data: { status: InductionBookingStatus.PENDING_CANCELLATION_APPROVAL },
      });
      await tx.inductionRequest.updateMany({
        where: { id: { in: requestIds } },
        data: { bookingStatus: InductionBookingStatus.PENDING_CANCELLATION_APPROVAL },
      });
      await tx.inductionAuditLog.createMany({
        data: requestIds.map((requestId) => ({
          requestId,
          bookingId: booking.id,
          slotId: booking.slotId,
          action: "CANCELLATION_REQUESTED",
          actorId: actor.id,
          actorName: actor.name ?? actor.email ?? undefined,
          actorRole: actor.role,
          reason: payload.reason,
          metadata: { type: cancelType, cancellationRequestId: created.id },
        })),
      });

      return created;
    });

    await inductionNotificationService.dispatch({
      eventKey: "CANCELLATION_APPROVAL_REQUESTED",
      divisionCode: booking.divisionCode,
      subdivisionCode: booking.subdivisionCode,
      toRoles: [Role.ONBOARDING_HEAD],
      variables: {
        subdivisionName: booking.subdivisionCode,
        slotDate: toDateKey(booking.slot.slotDate),
        slotTime: `${booking.slot.startTime}–${booking.slot.endTime}`,
        employeeNames: employeeNames.join(", "),
        requestKindTitle:
          cancelType === InductionCancellationType.REVIEWER_CANCELLATION
            ? "Cancellation"
            : "Reschedule",
        requestKindLower:
          cancelType === InductionCancellationType.REVIEWER_CANCELLATION
            ? "cancellation"
            : "reschedule",
        requestType:
          cancelType === InductionCancellationType.REVIEWER_CANCELLATION
            ? "Reviewer-initiated cancellation"
            : "Reschedule request (not completed)",
        reason: payload.reason,
        actorName: actor.name || actor.email || actor.role,
      },
      redirectUrl: "/onboarding/induction",
      requestIdsToLog: requestIds,
      reminderType: "CANCELLATION_APPROVAL_REQUESTED",
      triggeredById: actor.id,
    });

    return cancelReq;
  }

  async listPendingCancellationRequests() {
    const [rows, maps] = await Promise.all([
      prisma.inductionCancellationRequest.findMany({
        where: { status: InductionCancellationStatus.PENDING },
        include: {
          booking: {
            include: {
              slot: true,
              requests: {
                include: {
                  employee: {
                    select: {
                      id: true,
                      employeeId: true,
                      employeeNo: true,
                      fullName: true,
                      email: true,
                      contactNumber: true,
                      nicOrPassport: true,
                      nationality: true,
                      positionAppliedFor: true,
                      department: { select: { name: true } },
                      designation: { select: { title: true } },
                    },
                  },
                  candidate: {
                    select: {
                      id: true,
                      employeeId: true,
                      employeeNo: true,
                      fullName: true,
                      email: true,
                      contactNumber: true,
                      nicOrPassport: true,
                      nationality: true,
                      positionAppliedFor: true,
                      department: { select: { name: true } },
                      designation: { select: { title: true } },
                    },
                  },
                },
              },
            },
          },
          proposedSlot: true,
        },
        orderBy: { createdAt: "desc" },
      }),
      this.getEnrichmentMaps(),
    ]);

    return rows.map((c) => {
      const divCode = c.booking?.divisionCode ?? "";
      const subCode = c.booking?.subdivisionCode ?? "";
      const sub = subCode ? maps.subDivisionMap.get(subCode) : undefined;
      const requester = c.requestedBy ? maps.userMap.get(c.requestedBy) : undefined;

      const enrichedRequests = (c.booking?.requests ?? []).map((r) => {
        const person = r.employee ?? r.candidate;
        return {
          ...r,
          employeeName: person?.fullName ?? "Unknown",
          email: person?.email ?? "",
          contactNumber: person?.contactNumber ?? "",
          employeeNo: person?.employeeNo ?? null,
          employeeIdCode: person?.employeeId ?? null,
          nicOrPassport: person?.nicOrPassport ?? "",
          nationality: person?.nationality ?? "",
          designation:
            person?.designation?.title ?? person?.positionAppliedFor ?? "",
          department: person?.department?.name ?? "",
          localOrExpat: r.isExpat ? "Expat" : "Local",
          recordKind: r.employee ? "Employee" : "Candidate",
        };
      });

      return {
        ...c,
        divisionName: maps.divisionMap.get(divCode) ?? divCode,
        subdivisionName: sub?.lobName ?? subCode ?? "—",
        requestedByName: requester?.name || requester?.email || null,
        booking: c.booking
          ? {
              ...c.booking,
              requests: enrichedRequests,
            }
          : null,
      };
    });
  }

  async decideCancellationRequest(
    cancellationId: string,
    payload: { decision: "APPROVE" | "REJECT"; reviewNotes?: string },
    actor: ActorUser,
  ) {
    if (actor.role !== Role.ONBOARDING_HEAD && actor.role !== Role.SUPER_ADMIN) {
      throw new ErrorHandler(
        "Only the Onboarding Head can approve or reject cancellation requests.",
        403,
      );
    }

    const cancelReq = await prisma.inductionCancellationRequest.findUnique({
      where: { id: cancellationId },
      include: {
        booking: {
          include: {
            slot: true,
            requests: {
              include: {
                employee: { select: { fullName: true } },
                candidate: { select: { fullName: true } },
              },
            },
          },
        },
        proposedSlot: true,
      },
    });
    if (!cancelReq) throw new ErrorHandler("Cancellation request not found.", 404);
    if (cancelReq.status !== InductionCancellationStatus.PENDING) {
      throw new ErrorHandler("Cancellation request has already been processed.", 400);
    }

    const booking = cancelReq.booking;
    const requestIds = booking.requests.map((r) => r.id);
    const employeeNames = booking.requests.map(
      (r) => r.employee?.fullName ?? r.candidate?.fullName ?? "Employee",
    );

    const requesterUser = cancelReq.requestedBy
      ? await prisma.user.findUnique({
          where: { id: cancelReq.requestedBy },
          select: { id: true, name: true, email: true },
        })
      : null;
    const requesterName =
      requesterUser?.name || requesterUser?.email || "Requester";
    const headName = actor.name || actor.email || "Onboarding Head";
    const isRescheduleReq =
      cancelReq.type === InductionCancellationType.ER_NOT_COMPLETED_RESCHEDULE;
    const requestKindTitle = isRescheduleReq ? "Reschedule" : "Cancellation";
    const requestKindLower = isRescheduleReq ? "reschedule" : "cancellation";

    if (payload.decision === "REJECT") {
      // Rejected: existing booking stays CONFIRMED
      await prisma.$transaction(async (tx) => {
        await tx.inductionCancellationRequest.update({
          where: { id: cancelReq.id },
          data: {
            status: InductionCancellationStatus.REJECTED,
            reviewedBy: actor.id,
            reviewedAt: new Date(),
            reviewNotes: payload.reviewNotes ?? null,
          },
        });
        await tx.inductionBooking.update({
          where: { id: booking.id },
          data: { status: InductionBookingStatus.CONFIRMED },
        });
        await tx.inductionRequest.updateMany({
          where: { id: { in: requestIds } },
          data: { bookingStatus: InductionBookingStatus.CONFIRMED },
        });
        await tx.inductionAuditLog.createMany({
          data: requestIds.map((requestId) => ({
            requestId,
            bookingId: booking.id,
            slotId: booking.slotId,
            action: "CANCELLATION_REJECTED",
            actorId: actor.id,
            actorName: actor.name ?? actor.email ?? undefined,
            actorRole: actor.role,
            reason: payload.reviewNotes ?? "Cancellation rejected — booking remains Confirmed",
          })),
        });
      });

      await inductionNotificationService.dispatch({
        eventKey: "CANCELLATION_APPROVAL_DECISION",
        divisionCode: booking.divisionCode,
        subdivisionCode: booking.subdivisionCode,
        toRoles: [Role.DIVISION_ER, Role.HRBP, Role.ONBOARDING_REVIEWER],
        extraToUserIds: requesterUser ? [requesterUser.id] : [],
        extraToEmails: requesterUser?.email ? [requesterUser.email] : [],
        variables: {
          decision: "rejected (booking stays Confirmed)",
          decisionTitle: "Rejected",
          decisionLower: "rejected",
          requestKindTitle,
          requestKindLower,
          requesterName,
          headName,
          subdivisionName: booking.subdivisionCode,
          slotDate: toDateKey(booking.slot.slotDate),
          slotTime: `${booking.slot.startTime}–${booking.slot.endTime}`,
          employeeNames: employeeNames.join(", "),
          reason: payload.reviewNotes || "No remarks",
          commentsSentence: payload.reviewNotes?.trim()
            ? ` Comments: ${payload.reviewNotes.trim()}.`
            : "",
        },
        redirectUrl: "/division-er/induction",
        requestIdsToLog: requestIds,
        reminderType: "CANCELLATION_DECISION",
        triggeredById: actor.id,
      });

      return { status: InductionCancellationStatus.REJECTED, bookingStatus: InductionBookingStatus.CONFIRMED };
    }

    // APPROVED
    const isRescheduleWithNewSlot =
      cancelReq.type === InductionCancellationType.ER_NOT_COMPLETED_RESCHEDULE &&
      Boolean(cancelReq.proposedSlotId);

    if (isRescheduleWithNewSlot && cancelReq.proposedSlotId) {
      await this.validateTargetSlotForSubDivisions(
        cancelReq.proposedSlotId,
        [booking.subdivisionCode || booking.divisionCode],
        true,
      );
    }

    const newBookingStatus = isRescheduleWithNewSlot
      ? InductionBookingStatus.CONFIRMED
      : InductionBookingStatus.NOT_BOOKED;

    await prisma.$transaction(async (tx) => {
      await tx.inductionCancellationRequest.update({
        where: { id: cancelReq.id },
        data: {
          status: InductionCancellationStatus.APPROVED,
          reviewedBy: actor.id,
          reviewedAt: new Date(),
          reviewNotes: payload.reviewNotes ?? null,
        },
      });

      if (isRescheduleWithNewSlot && cancelReq.proposedSlotId) {
        await tx.inductionBooking.update({
          where: { id: booking.id },
          data: {
            slotId: cancelReq.proposedSlotId,
            venueName: cancelReq.proposedVenueName || booking.venueName,
            remark: cancelReq.proposedRemark ?? booking.remark,
            status: InductionBookingStatus.CONFIRMED,
            reviewerDecisionBy: actor.id,
            reviewerDecisionAt: new Date(),
          },
        });
        await tx.inductionRequest.updateMany({
          where: { id: { in: requestIds } },
          data: { bookingStatus: InductionBookingStatus.CONFIRMED },
        });
      } else {
        await tx.inductionBooking.update({
          where: { id: booking.id },
          data: { status: InductionBookingStatus.NOT_BOOKED },
        });
        await tx.inductionRequest.updateMany({
          where: { id: { in: requestIds } },
          data: {
            bookingStatus: InductionBookingStatus.NOT_BOOKED,
            bookingId: null,
            proposedSlotId: null,
          },
        });
      }

      await tx.inductionAuditLog.createMany({
        data: requestIds.map((requestId) => ({
          requestId,
          bookingId: booking.id,
          slotId: cancelReq.proposedSlotId ?? booking.slotId,
          action: "CANCELLATION_APPROVED",
          actorId: actor.id,
          actorName: actor.name ?? actor.email ?? undefined,
          actorRole: actor.role,
          reason: payload.reviewNotes ?? "Cancellation approved by Onboarding Head",
        })),
      });
    });

    await inductionNotificationService.dispatch({
      eventKey: "CANCELLATION_APPROVAL_DECISION",
      divisionCode: booking.divisionCode,
      subdivisionCode: booking.subdivisionCode,
      toRoles: [Role.DIVISION_ER, Role.HRBP, Role.ONBOARDING_REVIEWER],
      extraToUserIds: requesterUser ? [requesterUser.id] : [],
      extraToEmails: requesterUser?.email ? [requesterUser.email] : [],
      variables: {
        decision: isRescheduleWithNewSlot
          ? "approved (moved to proposed new slot)"
          : "approved (booking cancelled — ready to rebook)",
        decisionTitle: "Approved",
        decisionLower: "approved",
        requestKindTitle,
        requestKindLower,
        requesterName,
        headName,
        subdivisionName: booking.subdivisionCode,
        slotDate: toDateKey(
          cancelReq.proposedSlot?.slotDate ?? booking.slot.slotDate,
        ),
        slotTime: cancelReq.proposedSlot
          ? `${cancelReq.proposedSlot.startTime}–${cancelReq.proposedSlot.endTime}`
          : `${booking.slot.startTime}–${booking.slot.endTime}`,
        employeeNames: employeeNames.join(", "),
        reason: payload.reviewNotes || "Approved",
        commentsSentence: payload.reviewNotes?.trim()
          ? ` Comments: ${payload.reviewNotes.trim()}.`
          : "",
      },
      redirectUrl: "/division-er/induction",
      requestIdsToLog: requestIds,
      reminderType: "CANCELLATION_DECISION",
      triggeredById: actor.id,
    });

    return {
      status: InductionCancellationStatus.APPROVED,
      bookingStatus: newBookingStatus,
    };
  }

  // ─── Request to Book & Manual Reminders ──────────────────────────────────────

  async sendRequestToBook(
    payload: {
      requestIds: string[];
      recipientRoles?: ("DIVISION_ER" | "DIVISION_HEAD" | "HRBP" | "HRBP_HEAD")[];
    },
    actor: ActorUser,
  ) {
    const requests = await prisma.inductionRequest.findMany({
      where: {
        id: { in: payload.requestIds },
        isArchivedHistory: false,
        employeeStatus: InductionEmployeeStatus.NOT_COMPLETED,
      },
      include: {
        employee: { select: { fullName: true } },
        candidate: { select: { fullName: true } },
      },
    });
    if (requests.length === 0) {
      throw new ErrorHandler("No eligible pending induction requests found.", 404);
    }

    const notBookedIds = requests
      .filter((r) => r.bookingStatus === InductionBookingStatus.NOT_BOOKED)
      .map((r) => r.id);

    if (notBookedIds.length > 0) {
      await prisma.inductionRequest.updateMany({
        where: { id: { in: notBookedIds } },
        data: {
          bookingStatus: InductionBookingStatus.BOOKING_REQUESTED,
          requestedToBookAt: new Date(),
          requestedToBookBy: actor.id,
        },
      });
    }

    await prisma.inductionAuditLog.createMany({
      data: requests.map((r) => ({
        requestId: r.id,
        action: "REQUEST_TO_BOOK",
        actorId: actor.id,
        actorName: actor.name ?? actor.email ?? undefined,
        actorRole: actor.role,
      })),
    });

    const targetRoles = (
      payload.recipientRoles?.length
        ? payload.recipientRoles
        : ["DIVISION_ER", "DIVISION_HEAD", "HRBP"]
    ).map((r) => r as Role);

    for (const r of requests) {
      const empName = r.employee?.fullName ?? r.candidate?.fullName ?? "Employee";
      await inductionNotificationService.dispatch({
        eventKey: "REQUEST_TO_BOOK",
        divisionCode: r.divisionCode,
        subdivisionCode: r.subdivisionCode ?? undefined,
        toRoles: targetRoles,
        overrideRecipients: Boolean(payload.recipientRoles?.length),
        variables: {
          employeeName: empName,
          inductionType:
            r.inductionType === InductionType.NEW_JOINER
              ? "New Joiner"
              : "Refresher",
          divisionName: r.divisionCode,
          subdivisionName: r.subdivisionCode || r.divisionCode,
          dueDate: toDateKey(r.dueDate),
        },
        redirectUrl: "/division-er/induction",
        requestIdsToLog: [r.id],
        reminderType: "REQUEST_TO_BOOK",
        triggeredById: actor.id,
      });
    }

    return { updatedCount: requests.length };
  }

  async sendManualReminder(
    payload: {
      requestIds: string[];
      recipientRoles: ("DIVISION_ER" | "DIVISION_HEAD" | "HRBP" | "HRBP_HEAD")[];
      messageNote?: string;
    },
    actor: ActorUser,
  ) {
    const requests = await prisma.inductionRequest.findMany({
      where: {
        id: { in: payload.requestIds },
        isArchivedHistory: false,
        employeeStatus: InductionEmployeeStatus.NOT_COMPLETED,
      },
      include: {
        employee: { select: { fullName: true } },
        candidate: { select: { fullName: true } },
      },
    });
    if (requests.length === 0) {
      throw new ErrorHandler("No eligible pending requests found.", 404);
    }

    const toRoles = payload.recipientRoles.map((r) => r as Role);

    for (const r of requests) {
      const empName = r.employee?.fullName ?? r.candidate?.fullName ?? "Employee";
      await inductionNotificationService.dispatch({
        eventKey: "MANUAL_REMINDER",
        divisionCode: r.divisionCode,
        subdivisionCode: r.subdivisionCode ?? undefined,
        toRoles,
        overrideRecipients: true,
        variables: {
          employeeName: empName,
          inductionType:
            r.inductionType === InductionType.NEW_JOINER
              ? "New Joiner"
              : "Refresher",
          divisionName: r.divisionCode,
          subdivisionName: r.subdivisionCode || r.divisionCode,
          bookingStatus: r.bookingStatus,
          dueDate: toDateKey(r.dueDate),
          reason:
            payload.messageNote?.trim() ||
            `please ensure induction booking/completion is arranged for ${empName} (${r.subdivisionCode || r.divisionCode}).`,
        },
        redirectUrl: "/division-er/induction",
        requestIdsToLog: [r.id],
        reminderType: "MANUAL_REMINDER",
        triggeredById: actor.id,
      });
    }

    return { sentCount: requests.length };
  }

  // ─── Session Roster & Completion ─────────────────────────────────────────────

  async getSessionRoster(slotId: string) {
    const slot = await prisma.inductionSlot.findUnique({
      where: { id: slotId },
      include: {
        bookings: {
          where: {
            status: {
              in: [
                InductionBookingStatus.CONFIRMED,
                InductionBookingStatus.PENDING_CONFIRMATION,
                InductionBookingStatus.PENDING_CANCELLATION_APPROVAL,
              ],
            },
          },
          include: {
            requests: {
              include: {
                employee: {
                  select: {
                    id: true,
                    employeeNo: true,
                    fullName: true,
                    email: true,
                    nicOrPassport: true,
                  },
                },
                candidate: {
                  select: {
                    id: true,
                    employeeNo: true,
                    fullName: true,
                    email: true,
                    nicOrPassport: true,
                  },
                },
              },
            },
          },
        },
      },
    });
    if (!slot) throw new ErrorHandler("Session slot not found.", 404);

    return slot;
  }

  async completeSession(
    slotId: string,
    payload: {
      entries: {
        requestId: string;
        attendanceStatus: "ATTENDED" | "NO_SHOW";
        completionDate?: string;
      }[];
    },
    actor: ActorUser,
  ) {
    const [settings, slot] = await Promise.all([
      inductionSetupService.getSettings(),
      prisma.inductionSlot.findUnique({ where: { id: slotId } }),
    ]);
    if (!slot) throw new ErrorHandler("Session slot not found.", 404);

    const requestIds = payload.entries.map((e) => e.requestId);
    const requests = await prisma.inductionRequest.findMany({
      where: { id: { in: requestIds } },
      include: {
        employee: { select: { id: true, fullName: true, email: true } },
        candidate: { select: { id: true, fullName: true, email: true } },
      },
    });
    const reqMap = new Map(requests.map((r) => [r.id, r]));

    const attendedToNotify: {
      request: (typeof requests)[number];
      completionDate: Date;
      token: string | null;
    }[] = [];
    const noShowToNotify: (typeof requests)[number][] = [];

    await prisma.$transaction(async (tx) => {
      for (const entry of payload.entries) {
        const reqRow = reqMap.get(entry.requestId);
        if (!reqRow) continue;

        if (entry.attendanceStatus === "ATTENDED") {
          const completionDate = entry.completionDate
            ? parseDateOnly(entry.completionDate)
            : slot.slotDate;
          const ackRequired = settings.requireEmployeeAcknowledgment;
          const ackToken = ackRequired ? randomUUID() : null;

          await tx.inductionRequest.update({
            where: { id: reqRow.id },
            data: {
              attendanceStatus: InductionAttendanceStatus.ATTENDED,
              employeeStatus: InductionEmployeeStatus.COMPLETED,
              bookingStatus: InductionBookingStatus.CONFIRMED,
              isOverdue: false,
              completionDate,
              completedBy: actor.id,
              acknowledgmentStatus: ackRequired
                ? InductionAcknowledgmentStatus.PENDING
                : InductionAcknowledgmentStatus.NOT_APPLICABLE,
              acknowledgmentToken: ackToken,
            },
          });

          // Sync backward-compatible flags on Candidate & Employee
          if (reqRow.candidateId) {
            await tx.candidate
              .update({
                where: { id: reqRow.candidateId },
                data: {
                  inductionCompleted: true,
                  inductionDate: completionDate,
                  inductionBooked: true,
                  inductionBookedDate: slot.slotDate,
                },
              })
              .catch(() => undefined);
          }
          if (reqRow.employeeId) {
            await tx.employee
              .update({
                where: { id: reqRow.employeeId },
                data: {
                  inductionCompleted: true,
                  inductionDate: completionDate,
                  inductionBooked: true,
                  inductionBookedDate: slot.slotDate,
                },
              })
              .catch(() => undefined);
          }

          await tx.inductionAuditLog.create({
            data: {
              requestId: reqRow.id,
              bookingId: reqRow.bookingId,
              slotId,
              action: "ATTENDED",
              actorId: actor.id,
              actorName: actor.name ?? actor.email ?? undefined,
              actorRole: actor.role,
              metadata: { completionDate: toDateKey(completionDate) },
            },
          });

          attendedToNotify.push({
            request: reqRow,
            completionDate,
            token: ackToken,
          });
        } else {
          // NO_SHOW -> Back to Not booked, nudge ER and HRBP
          await tx.inductionRequest.update({
            where: { id: reqRow.id },
            data: {
              attendanceStatus: InductionAttendanceStatus.NO_SHOW,
              employeeStatus: InductionEmployeeStatus.NOT_COMPLETED,
              bookingStatus: InductionBookingStatus.NOT_BOOKED,
              bookingId: null,
              proposedSlotId: null,
            },
          });

          await tx.inductionAuditLog.create({
            data: {
              requestId: reqRow.id,
              bookingId: reqRow.bookingId,
              slotId,
              action: "NO_SHOW",
              actorId: actor.id,
              actorName: actor.name ?? actor.email ?? undefined,
              actorRole: actor.role,
              reason: "Marked No-show on session day",
            },
          });

          noShowToNotify.push(reqRow);
        }
      }

      // Mark session completed if all attached requests are resolved
      const remainingUnmarked = await tx.inductionRequest.count({
        where: {
          booking: { slotId },
          employeeStatus: InductionEmployeeStatus.NOT_COMPLETED,
          bookingStatus: InductionBookingStatus.CONFIRMED,
        },
      });
      if (remainingUnmarked === 0) {
        await tx.inductionSlot.update({
          where: { id: slotId },
          data: {
            isSessionCompleted: true,
            sessionCompletedAt: new Date(),
            sessionCompletedBy: actor.id,
          },
        });
      }
    });

    // Notify Attended (for Acknowledgment)
    for (const item of attendedToNotify) {
      const person = item.request.employee ?? item.request.candidate;
      const ackLink = item.token
        ? `${ENV.FRONTEND_URL.replace(/\/+$/, "")}/induction/acknowledge/${item.token}`
        : `${ENV.FRONTEND_URL.replace(/\/+$/, "")}/onboarding/induction`;

      await inductionNotificationService.dispatch({
        eventKey: "SESSION_COMPLETED_ACK",
        divisionCode: item.request.divisionCode,
        subdivisionCode: item.request.subdivisionCode ?? undefined,
        toRoles: ["EMPLOYEE", Role.DIVISION_ER, Role.HRBP],
        ccRoles: [Role.DIVISION_HEAD],
        variables: {
          employeeName: person?.fullName ?? "Employee",
          inductionType:
            item.request.inductionType === InductionType.NEW_JOINER
              ? "New Joiner"
              : "Refresher",
          slotDate: toDateKey(slot.slotDate),
          completionDate: toDateKey(item.completionDate),
          acknowledgmentLink: ackLink,
        },
        redirectUrl: item.token
          ? `/induction/acknowledge/${item.token}`
          : "/division-er/induction",
        requestIdsToLog: [item.request.id],
        reminderType: "SESSION_COMPLETED_ACK",
        triggeredById: actor.id,
      });
    }

    // Notify No-show nudge
    for (const reqRow of noShowToNotify) {
      const person = reqRow.employee ?? reqRow.candidate;
      await inductionNotificationService.dispatch({
        eventKey: "NO_SHOW_NUDGE",
        divisionCode: reqRow.divisionCode,
        subdivisionCode: reqRow.subdivisionCode ?? undefined,
        toRoles: [Role.DIVISION_ER, Role.HRBP],
        variables: {
          employeeName: person?.fullName ?? "Employee",
          divisionName: reqRow.divisionCode,
          subdivisionName: reqRow.subdivisionCode || reqRow.divisionCode,
          slotDate: toDateKey(slot.slotDate),
          slotTime: `${slot.startTime}–${slot.endTime}`,
        },
        redirectUrl: "/division-er/induction",
        requestIdsToLog: [reqRow.id],
        reminderType: "NO_SHOW_NUDGE",
        triggeredById: actor.id,
      });
    }

    return {
      attendedCount: attendedToNotify.length,
      noShowCount: noShowToNotify.length,
    };
  }

  // ─── Employee Acknowledgment (Self-Service + On-Behalf) ──────────────────────

  async getAcknowledgmentByToken(token: string) {
    const reqRow = await prisma.inductionRequest.findUnique({
      where: { acknowledgmentToken: token },
      include: {
        employee: { select: { fullName: true, employeeNo: true, email: true } },
        candidate: { select: { fullName: true, employeeNo: true, email: true } },
      },
    });
    if (!reqRow) {
      throw new ErrorHandler("Invalid or expired acknowledgment link.", 404);
    }

    const person = reqRow.employee ?? reqRow.candidate;
    return {
      id: reqRow.id,
      employeeName: person?.fullName ?? "Employee",
      employeeNo: person?.employeeNo ?? null,
      inductionType: reqRow.inductionType,
      completionDate: reqRow.completionDate,
      acknowledgmentStatus: reqRow.acknowledgmentStatus,
      acknowledgedAt: reqRow.acknowledgedAt,
    };
  }

  async recordAcknowledgmentByToken(token: string) {
    const reqRow = await prisma.inductionRequest.findUnique({
      where: { acknowledgmentToken: token },
    });
    if (!reqRow) {
      throw new ErrorHandler("Invalid or expired acknowledgment link.", 404);
    }
    if (reqRow.employeeStatus !== InductionEmployeeStatus.COMPLETED) {
      throw new ErrorHandler("Induction must be completed before acknowledgment.", 400);
    }
    if (reqRow.acknowledgmentStatus === InductionAcknowledgmentStatus.ACKNOWLEDGED) {
      return reqRow;
    }

    const updated = await prisma.inductionRequest.update({
      where: { id: reqRow.id },
      data: {
        acknowledgmentStatus: InductionAcknowledgmentStatus.ACKNOWLEDGED,
        acknowledgedAt: new Date(),
        acknowledgedOnBehalf: false,
      },
    });

    await prisma.inductionAuditLog.create({
      data: {
        requestId: reqRow.id,
        action: "ACKNOWLEDGED",
        actorRole: "EMPLOYEE_SELF",
        reason: "Employee acknowledged via self-service link",
      },
    });

    return updated;
  }

  async recordAcknowledgment(requestId: string, actor: ActorUser) {
    const reqRow = await prisma.inductionRequest.findUnique({
      where: { id: requestId },
      include: {
        employee: { select: { email: true } },
        candidate: { select: { email: true } },
      },
    });
    if (!reqRow) throw new ErrorHandler("Induction request not found.", 404);
    if (reqRow.employeeStatus !== InductionEmployeeStatus.COMPLETED) {
      throw new ErrorHandler("Induction must be marked Completed first.", 400);
    }

    const isSelf =
      actor.role === Role.EMPLOYEE ||
      actor.role === Role.CANDIDATE ||
      (actor.email &&
        (actor.email === reqRow.employee?.email ||
          actor.email === reqRow.candidate?.email));

    const updated = await prisma.inductionRequest.update({
      where: { id: reqRow.id },
      data: {
        acknowledgmentStatus: InductionAcknowledgmentStatus.ACKNOWLEDGED,
        acknowledgedAt: new Date(),
        acknowledgedBy: actor.id,
        acknowledgedOnBehalf: !isSelf,
      },
    });

    await prisma.inductionAuditLog.create({
      data: {
        requestId: reqRow.id,
        action: "ACKNOWLEDGED",
        actorId: actor.id,
        actorName: actor.name ?? actor.email ?? undefined,
        actorRole: actor.role,
        reason: isSelf
          ? "Employee acknowledged completion"
          : `Acknowledged on employee's behalf by ${actor.role}`,
      },
    });

    return updated;
  }

  // ─── Audit & Reminder Logs ───────────────────────────────────────────────────

  async getAuditTrail(
    actor: ActorUser,
    params?: {
      requestId?: string;
      auditPage?: number;
      auditLimit?: number;
      reminderPage?: number;
      reminderLimit?: number;
    },
  ) {
    const scope = await this.resolveUserScope(actor);
    const scopeWhere = this.buildScopeWhere(scope);

    const auditWhere = params?.requestId
      ? { requestId: params.requestId }
      : { request: scopeWhere };
    const reminderWhere = params?.requestId
      ? { requestId: params.requestId }
      : { request: scopeWhere };

    const auditLimit = Math.min(100, Math.max(1, Number(params?.auditLimit || 20)));
    const reminderLimit = Math.min(100, Math.max(1, Number(params?.reminderLimit || 20)));

    const [auditTotal, reminderTotal] = await Promise.all([
      prisma.inductionAuditLog.count({ where: auditWhere }),
      prisma.inductionReminderLog.count({ where: reminderWhere }),
    ]);

    const auditTotalPages = Math.max(1, Math.ceil(auditTotal / auditLimit));
    const reminderTotalPages = Math.max(1, Math.ceil(reminderTotal / reminderLimit));
    const auditPage = Math.min(Math.max(1, Number(params?.auditPage || 1)), auditTotalPages);
    const reminderPage = Math.min(
      Math.max(1, Number(params?.reminderPage || 1)),
      reminderTotalPages,
    );

    const [auditLogs, reminderLogs] = await Promise.all([
      prisma.inductionAuditLog.findMany({
        where: auditWhere,
        include: {
          request: {
            select: {
              id: true,
              divisionCode: true,
              subdivisionCode: true,
              inductionType: true,
              employee: { select: { fullName: true } },
              candidate: { select: { fullName: true } },
            },
          },
        },
        orderBy: [{ createdAt: "desc" }, { id: "desc" }],
        skip: (auditPage - 1) * auditLimit,
        take: auditLimit,
      }),
      prisma.inductionReminderLog.findMany({
        where: reminderWhere,
        include: {
          request: {
            select: {
              id: true,
              divisionCode: true,
              subdivisionCode: true,
              inductionType: true,
              employee: { select: { fullName: true } },
              candidate: { select: { fullName: true } },
            },
          },
        },
        orderBy: [{ sentAt: "desc" }, { id: "desc" }],
        skip: (reminderPage - 1) * reminderLimit,
        take: reminderLimit,
      }),
    ]);

    return {
      auditLogs,
      reminderLogs,
      auditPagination: {
        page: auditPage,
        limit: auditLimit,
        total: auditTotal,
        totalPages: auditTotalPages,
      },
      reminderPagination: {
        page: reminderPage,
        limit: reminderLimit,
        total: reminderTotal,
        totalPages: reminderTotalPages,
      },
    };
  }
}

export const inductionWorkflowService = new InductionWorkflowService();
