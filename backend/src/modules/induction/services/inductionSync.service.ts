import {
  EmployeeStatus,
  EmploymentStatus,
  InductionAcknowledgmentStatus,
  InductionBookingStatus,
  InductionEmployeeStatus,
  InductionType,
} from "../../../../prisma/generated/prisma/client";
import { prisma } from "../../../lib/prisma";
import ErrorHandler from "../../../middlewares/errorHandler.middleware";
import {
  addWorkingDays,
  endOfMonthUtc,
  parseDateOnly,
  startOfMonthUtc,
  todayDateOnly,
} from "../utils/workingDays.util";
import { ActorUser, inductionSetupService } from "./inductionSetup.service";

const INACTIVE_EMPLOYMENT_STATUSES: EmploymentStatus[] = [
  EmploymentStatus.RESIGNED,
  EmploymentStatus.TERMINATED,
  EmploymentStatus.DISCONTINUED,
];

function isEmployeeActive(emp: {
  isDeleted: boolean;
  dateOfInactive: Date | null;
  employmentStatus: EmploymentStatus;
}): boolean {
  return (
    !emp.isDeleted &&
    emp.dateOfInactive === null &&
    !INACTIVE_EMPLOYMENT_STATUSES.includes(emp.employmentStatus)
  );
}

export class InductionSyncService {
  private lastSyncAt = 0;
  private syncInFlight: Promise<{
    newJoinersCreated: number;
    refreshersCreated: number;
    overdueUpdated: number;
    archivedLeft: number;
  }> | null = null;

  async syncIfStale(maxAgeMs = 60_000) {
    if (this.syncInFlight) return this.syncInFlight;
    if (Date.now() - this.lastSyncAt < maxAgeMs) {
      return {
        newJoinersCreated: 0,
        refreshersCreated: 0,
        overdueUpdated: 0,
        archivedLeft: 0,
      };
    }
    this.syncInFlight = this.syncAllPendingInductions().finally(() => {
      this.syncInFlight = null;
    });
    return this.syncInFlight;
  }

  private async getSubDivisionLookup() {
    const subs = await prisma.subDivisions.findMany({
      select: {
        lobCode: true,
        hrbpId: true,
        hrbpHeadId: true,
      },
    });
    return new Map(subs.map((s) => [s.lobCode, s]));
  }

  /**
   * Synchronizes:
   * 1. Local New Joiners (HRBP confirmed joining)
   * 2. Expat New Joiners (HCU cleared)
   * 3. Annual Refreshers (employees in their joining anniversary month)
   * 4. Excludes/archives requests for employees who have left the company.
   */
  async syncAllPendingInductions(now = new Date()): Promise<{
    newJoinersCreated: number;
    refreshersCreated: number;
    overdueUpdated: number;
    archivedLeft: number;
  }> {
    const [settings, holidayKeys, subDivMap] = await Promise.all([
      inductionSetupService.getSettings(),
      inductionSetupService.getHolidayKeySet(),
      this.getSubDivisionLookup(),
    ]);

    let newJoinersCreated = 0;
    let refreshersCreated = 0;
    let archivedLeft = 0;

    // 1. Archive/exclude any open requests whose employee has left the company
    const inactiveEmployees = await prisma.employee.findMany({
      where: {
        OR: [
          { isDeleted: true },
          { dateOfInactive: { not: null } },
          { employmentStatus: { in: INACTIVE_EMPLOYMENT_STATUSES } },
        ],
      },
      select: { id: true, candidateId: true },
    });

    if (inactiveEmployees.length > 0) {
      const inactiveEmpIds = inactiveEmployees.map((e) => e.id);
      const inactiveCandIds = inactiveEmployees
        .map((e) => e.candidateId)
        .filter((id): id is string => Boolean(id));

      const res = await prisma.inductionRequest.updateMany({
        where: {
          isArchivedHistory: false,
          OR: [
            { employeeId: { in: inactiveEmpIds } },
            ...(inactiveCandIds.length
              ? [{ candidateId: { in: inactiveCandIds } }]
              : []),
          ],
        },
        data: { isArchivedHistory: true },
      });
      archivedLeft = res.count;
    }

    // 2. Sync New Joiners (Local: hrbpConfirmed; Expat: isHcuCleared)
    const eligibleCandidates = await prisma.candidate.findMany({
      where: {
        isDeleted: false,
        OR: [
          {
            isExpat: false,
            joiningConfirmation: { hrbpConfirmed: true },
          },
          {
            isExpat: true,
            isHcuCleared: true,
          },
        ],
      },
      include: {
        joiningConfirmation: true,
        employees: {
          select: {
            id: true,
            isDeleted: true,
            dateOfInactive: true,
            employmentStatus: true,
            inductionCompleted: true,
            inductionDate: true,
          },
        },
        visaImmigration: {
          where: {
            OR: [
              { relationWithCandidate: "SELF" },
              { relationWithCandidate: null },
            ],
          },
          take: 1,
          select: { healthCheckPassedDate: true },
        },
      },
    });

    const existingNewJoiners = await prisma.inductionRequest.findMany({
      where: { cycleKey: "NEW_JOINER" },
      select: { personKey: true, candidateId: true, employeeId: true },
    });
    const existingNewJoinerKeys = new Set(
      existingNewJoiners.map((r) => r.personKey),
    );
    const existingCandSet = new Set(
      existingNewJoiners.map((r) => r.candidateId).filter(Boolean),
    );

    for (const cand of eligibleCandidates) {
      if (cand.employees && !isEmployeeActive(cand.employees)) {
        continue;
      }
      const personKey = cand.employees
        ? `EMP:${cand.employees.id}`
        : `CAND:${cand.id}`;
      if (
        existingNewJoinerKeys.has(personKey) ||
        existingCandSet.has(cand.id)
      ) {
        continue;
      }

      const triggerDate = cand.isExpat
        ? (cand.visaImmigration[0]?.healthCheckPassedDate ?? cand.updatedAt)
        : (cand.joiningConfirmation?.hrbpConfirmedAt ??
            cand.joiningDate ??
            cand.commencementDate ??
            cand.updatedAt);

      const dueDate = addWorkingDays(triggerDate, 7, holidayKeys);
      const subInfo = cand.subdivisionCode
        ? subDivMap.get(cand.subdivisionCode)
        : undefined;

      const alreadyCompleted =
        Boolean(cand.inductionCompleted) ||
        Boolean(cand.employees?.inductionCompleted);

      await prisma.inductionRequest.create({
        data: {
          candidateId: cand.id,
          employeeId: cand.employees?.id ?? null,
          personKey,
          cycleKey: "NEW_JOINER",
          inductionType: InductionType.NEW_JOINER,
          isExpat: cand.isExpat,
          divisionCode: cand.divisionCode,
          subdivisionCode: cand.subdivisionCode ?? null,
          hrbpUserId: subInfo?.hrbpId ?? null,
          hrbpHeadUserId: subInfo?.hrbpHeadId ?? null,
          triggerDate,
          dueDate,
          employeeStatus: alreadyCompleted
            ? InductionEmployeeStatus.COMPLETED
            : InductionEmployeeStatus.NOT_COMPLETED,
          bookingStatus: InductionBookingStatus.NOT_BOOKED,
          completionDate: alreadyCompleted
            ? (cand.employees?.inductionDate ?? cand.inductionDate ?? triggerDate)
            : null,
          acknowledgmentStatus: alreadyCompleted
            ? InductionAcknowledgmentStatus.ACKNOWLEDGED
            : InductionAcknowledgmentStatus.NOT_APPLICABLE,
          isOverdue: !alreadyCompleted && todayDateOnly() > parseDateOnly(dueDate),
        },
      });

      existingNewJoinerKeys.add(personKey);
      newJoinersCreated += 1;
    }

    // 3. Sync Annual Refreshers (employees in their joining anniversary month)
    const activeEmployees = await prisma.employee.findMany({
      where: {
        isDeleted: false,
        dateOfInactive: null,
        employmentStatus: { notIn: INACTIVE_EMPLOYMENT_STATUSES },
      },
      select: {
        id: true,
        candidateId: true,
        isExpat: true,
        divisionCode: true,
        subdivisionCode: true,
        joiningDate: true,
        commencementDate: true,
        inductionCompleted: true,
        inductionDate: true,
      },
    });

    const curYear = now.getUTCFullYear();
    const curMonth = now.getUTCMonth(); // 0-indexed
    const cycleKey = `REFRESHER:${curYear}-${String(curMonth + 1).padStart(2, "0")}`;
    const refresherMonths = Math.max(1, settings.refresherPeriodMonths || 12);

    const existingRefreshers = await prisma.inductionRequest.findMany({
      where: { cycleKey },
      select: { personKey: true },
    });
    const existingRefresherSet = new Set(
      existingRefreshers.map((r) => r.personKey),
    );

    // Also skip employees who currently have an active NEW_JOINER created this month/year
    const openNewJoiners = await prisma.inductionRequest.findMany({
      where: {
        inductionType: InductionType.NEW_JOINER,
        employeeStatus: InductionEmployeeStatus.NOT_COMPLETED,
        isArchivedHistory: false,
      },
      select: { employeeId: true, candidateId: true },
    });
    const pendingNewJoinerEmpIds = new Set(
      openNewJoiners.map((r) => r.employeeId).filter(Boolean),
    );

    const triggerDate = startOfMonthUtc(curYear, curMonth);
    const dueDate = endOfMonthUtc(curYear, curMonth);

    for (const emp of activeEmployees) {
      const baseJoinDate = emp.joiningDate ?? emp.commencementDate;
      if (!baseJoinDate) continue;

      const joinYear = baseJoinDate.getUTCFullYear();
      const joinMonth = baseJoinDate.getUTCMonth();
      const monthsElapsed = (curYear - joinYear) * 12 + (curMonth - joinMonth);

      if (monthsElapsed <= 0 || monthsElapsed % refresherMonths !== 0) {
        continue;
      }

      if (pendingNewJoinerEmpIds.has(emp.id)) {
        continue;
      }

      const personKey = `EMP:${emp.id}`;
      if (existingRefresherSet.has(personKey)) {
        continue;
      }

      // If they just completed induction within the last 28 days, don't duplicate
      const recentlyCompleted =
        emp.inductionCompleted &&
        emp.inductionDate &&
        emp.inductionDate.getUTCFullYear() === curYear &&
        emp.inductionDate.getUTCMonth() === curMonth;
      if (recentlyCompleted) continue;

      const subInfo = emp.subdivisionCode
        ? subDivMap.get(emp.subdivisionCode)
        : undefined;

      await prisma.inductionRequest.create({
        data: {
          candidateId: emp.candidateId ?? null,
          employeeId: emp.id,
          personKey,
          cycleKey,
          inductionType: InductionType.REFRESHER,
          isExpat: emp.isExpat,
          divisionCode: emp.divisionCode,
          subdivisionCode: emp.subdivisionCode ?? null,
          hrbpUserId: subInfo?.hrbpId ?? null,
          hrbpHeadUserId: subInfo?.hrbpHeadId ?? null,
          triggerDate,
          dueDate,
          employeeStatus: InductionEmployeeStatus.NOT_COMPLETED,
          bookingStatus: InductionBookingStatus.NOT_BOOKED,
          acknowledgmentStatus: InductionAcknowledgmentStatus.NOT_APPLICABLE,
          isOverdue: false,
        },
      });

      existingRefresherSet.add(personKey);
      refreshersCreated += 1;
    }

    // 4. Refresh overdue flags on all active NOT_COMPLETED requests
    const todayEnd = todayDateOnly();
    const overdueRes = await prisma.inductionRequest.updateMany({
      where: {
        employeeStatus: InductionEmployeeStatus.NOT_COMPLETED,
        isArchivedHistory: false,
        isOverdue: false,
        dueDate: { lt: todayEnd },
      },
      data: { isOverdue: true },
    });

    this.lastSyncAt = Date.now();
    return {
      newJoinersCreated,
      refreshersCreated,
      overdueUpdated: overdueRes.count,
      archivedLeft,
    };
  }

  /**
   * Ensures a single candidate is synced immediately when HRBP confirms joining
   * or when HCU is cleared.
   */
  async syncCandidateById(candidateId: string): Promise<void> {
    const candidate = await prisma.candidate.findUnique({
      where: { id: candidateId },
      include: {
        joiningConfirmation: true,
        employees: {
          select: {
            id: true,
            isDeleted: true,
            dateOfInactive: true,
            employmentStatus: true,
            inductionCompleted: true,
            inductionDate: true,
          },
        },
        visaImmigration: {
          where: {
            OR: [
              { relationWithCandidate: "SELF" },
              { relationWithCandidate: null },
            ],
          },
          take: 1,
          select: { healthCheckPassedDate: true },
        },
      },
    });

    if (!candidate || candidate.isDeleted) return;
    if (candidate.employees && !isEmployeeActive(candidate.employees)) return;

    const isEligible = candidate.isExpat
      ? Boolean(candidate.isHcuCleared)
      : Boolean(candidate.joiningConfirmation?.hrbpConfirmed);
    if (!isEligible) return;

    const personKey = candidate.employees
      ? `EMP:${candidate.employees.id}`
      : `CAND:${candidate.id}`;

    const existing = await prisma.inductionRequest.findFirst({
      where: {
        OR: [{ personKey, cycleKey: "NEW_JOINER" }, { candidateId, cycleKey: "NEW_JOINER" }],
      },
    });
    if (existing) return;

    const [holidayKeys, subDivMap] = await Promise.all([
      inductionSetupService.getHolidayKeySet(),
      this.getSubDivisionLookup(),
    ]);

    const triggerDate = candidate.isExpat
      ? (candidate.visaImmigration[0]?.healthCheckPassedDate ?? candidate.updatedAt)
      : (candidate.joiningConfirmation?.hrbpConfirmedAt ??
          candidate.joiningDate ??
          candidate.commencementDate ??
          candidate.updatedAt);
    const dueDate = addWorkingDays(triggerDate, 7, holidayKeys);
    const subInfo = candidate.subdivisionCode
      ? subDivMap.get(candidate.subdivisionCode)
      : undefined;

    await prisma.inductionRequest.create({
      data: {
        candidateId: candidate.id,
        employeeId: candidate.employees?.id ?? null,
        personKey,
        cycleKey: "NEW_JOINER",
        inductionType: InductionType.NEW_JOINER,
        isExpat: candidate.isExpat,
        divisionCode: candidate.divisionCode,
        subdivisionCode: candidate.subdivisionCode ?? null,
        hrbpUserId: subInfo?.hrbpId ?? null,
        hrbpHeadUserId: subInfo?.hrbpHeadId ?? null,
        triggerDate,
        dueDate,
        employeeStatus: InductionEmployeeStatus.NOT_COMPLETED,
        bookingStatus: InductionBookingStatus.NOT_BOOKED,
        acknowledgmentStatus: InductionAcknowledgmentStatus.NOT_APPLICABLE,
      },
    });
  }

  /**
   * Manual addition of induction requests by ER, Division Head, HRBP, HRBP Head, or Onboarding Reviewer.
   */
  async manualCreateRequests(
    payload: {
      targetType: "EMPLOYEE" | "CANDIDATE";
      targetIds: string[];
      inductionType: "NEW_JOINER" | "REFRESHER";
      dueDate?: string;
    },
    actor: ActorUser,
  ) {
    const [holidayKeys, subDivMap] = await Promise.all([
      inductionSetupService.getHolidayKeySet(),
      this.getSubDivisionLookup(),
    ]);

    const now = new Date();
    const cycleKey =
      payload.inductionType === "NEW_JOINER"
        ? "NEW_JOINER"
        : `REFRESHER:${now.getUTCFullYear()}-${String(now.getUTCMonth() + 1).padStart(2, "0")}`;

    const created: any[] = [];

    for (const targetId of payload.targetIds) {
      let candidateId: string | null = null;
      let employeeId: string | null = null;
      let personKey: string;
      let isExpat = false;
      let divisionCode: string;
      let subdivisionCode: string | null = null;

      if (payload.targetType === "EMPLOYEE") {
        const emp = await prisma.employee.findFirst({
          where: {
            OR: [
              { id: targetId },
              { employeeId: targetId },
              { employeeNo: targetId },
              { nicOrPassport: targetId },
            ],
          },
        });
        if (!emp || !isEmployeeActive(emp)) {
          throw new ErrorHandler(`Active employee not found: ${targetId}`, 404);
        }
        employeeId = emp.id;
        candidateId = emp.candidateId ?? null;
        personKey = `EMP:${emp.id}`;
        isExpat = emp.isExpat;
        divisionCode = emp.divisionCode;
        subdivisionCode = emp.subdivisionCode ?? null;
      } else {
        const cand = await prisma.candidate.findFirst({
          where: {
            OR: [
              { id: targetId },
              { employeeId: targetId },
              { employeeNo: targetId },
              { nicOrPassport: targetId },
            ],
          },
          include: { employees: { select: { id: true, isDeleted: true, dateOfInactive: true, employmentStatus: true } } },
        });
        if (!cand || cand.isDeleted) {
          throw new ErrorHandler(`Candidate not found: ${targetId}`, 404);
        }
        if (cand.employees && !isEmployeeActive(cand.employees)) {
          throw new ErrorHandler(`Candidate's employee record is inactive: ${targetId}`, 400);
        }
        candidateId = cand.id;
        employeeId = cand.employees?.id ?? null;
        personKey = employeeId ? `EMP:${employeeId}` : `CAND:${cand.id}`;
        isExpat = cand.isExpat;
        divisionCode = cand.divisionCode;
        subdivisionCode = cand.subdivisionCode ?? null;
      }

      const existing = await prisma.inductionRequest.findUnique({
        where: { personKey_cycleKey: { personKey, cycleKey } },
      });
      if (existing) {
        created.push(existing);
        continue;
      }

      const dueDate = payload.dueDate
        ? parseDateOnly(payload.dueDate)
        : payload.inductionType === "NEW_JOINER"
          ? addWorkingDays(now, 7, holidayKeys)
          : endOfMonthUtc(now.getUTCFullYear(), now.getUTCMonth());

      const subInfo = subdivisionCode ? subDivMap.get(subdivisionCode) : undefined;

      const reqRow = await prisma.inductionRequest.create({
        data: {
          candidateId,
          employeeId,
          personKey,
          cycleKey,
          inductionType:
            payload.inductionType === "NEW_JOINER"
              ? InductionType.NEW_JOINER
              : InductionType.REFRESHER,
          isExpat,
          divisionCode,
          subdivisionCode,
          hrbpUserId: subInfo?.hrbpId ?? null,
          hrbpHeadUserId: subInfo?.hrbpHeadId ?? null,
          triggerDate: now,
          dueDate,
          employeeStatus: InductionEmployeeStatus.NOT_COMPLETED,
          bookingStatus: InductionBookingStatus.NOT_BOOKED,
          acknowledgmentStatus: InductionAcknowledgmentStatus.NOT_APPLICABLE,
          isManual: true,
        },
      });

      await prisma.inductionAuditLog.create({
        data: {
          requestId: reqRow.id,
          action: "MANUAL_ADD",
          actorId: actor.id,
          actorName: actor.name ?? actor.email ?? undefined,
          actorRole: actor.role,
          reason: `Manually added (${payload.inductionType})`,
        },
      });

      created.push(reqRow);
    }

    return created;
  }
}

export const inductionSyncService = new InductionSyncService();
