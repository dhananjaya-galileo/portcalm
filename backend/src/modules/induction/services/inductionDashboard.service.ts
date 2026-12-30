import {
  EmploymentStatus,
  InductionAcknowledgmentStatus,
  InductionEmployeeStatus,
  InductionType,
} from "../../../../prisma/generated/prisma/client";
import { prisma } from "../../../lib/prisma";
import { addCalendarDays, parseDateOnly, toDateKey } from "../utils/workingDays.util";
import { ActorUser, inductionSetupService } from "./inductionSetup.service";
import { inductionWorkflowService, ResolvedScope } from "./inductionWorkflow.service";

export interface InductionDashboardFilter {
  period?: "DAILY" | "WEEKLY" | "MONTHLY" | "YEARLY";
  dateFrom?: string;
  dateTo?: string;
  divisionCode?: string;
  subdivisionCode?: string;
  employeeType?: "ALL" | "LOCAL" | "EXPAT";
  inductionType?: "ALL" | "NEW_JOINER" | "REFRESHER";
}

export type RefresherBucket = "30" | "60" | "90" | "OVERDUE";
export type DrilldownCategory =
  | "COMPLETED"
  | "NOT_COMPLETED"
  | "OVERDUE"
  | "PENDING_ACK"
  | "SUBDIVISION";

function getBucketKey(date: Date, period: "DAILY" | "WEEKLY" | "MONTHLY" | "YEARLY"): string {
  const y = date.getUTCFullYear();
  const m = String(date.getUTCMonth() + 1).padStart(2, "0");
  const d = String(date.getUTCDate()).padStart(2, "0");

  if (period === "DAILY") return `${y}-${m}-${d}`;
  if (period === "YEARLY") return `${y}`;
  if (period === "MONTHLY") return `${y}-${m}`;

  const copy = new Date(Date.UTC(y, date.getUTCMonth(), date.getUTCDate()));
  const day = copy.getUTCDay();
  const diffToMon = (day + 6) % 7;
  copy.setUTCDate(copy.getUTCDate() - diffToMon);
  return toDateKey(copy);
}

function paginateSlice<T>(items: T[], pageInput?: number, limitInput?: number) {
  const limit = Math.min(100, Math.max(1, Number(limitInput || 10)));
  const total = items.length;
  const totalPages = Math.max(1, Math.ceil(total / limit));
  const page = Math.min(Math.max(1, Number(pageInput || 1)), totalPages);
  const start = (page - 1) * limit;
  return {
    items: items.slice(start, start + limit),
    pagination: { page, limit, total, totalPages },
  };
}

export class InductionDashboardService {
  private buildRequestBaseWhere(
    scope: ResolvedScope,
    filter: InductionDashboardFilter,
  ): { where: any; empty: boolean } {
    const where: any = { isArchivedHistory: false };

    if (!scope.isOrgWide) {
      if (scope.divisionCodes.length === 0) {
        return { where, empty: true };
      }
      if (scope.subdivisionCodes.length > 0) {
        where.divisionCode = { in: scope.divisionCodes };
        where.subdivisionCode = { in: scope.subdivisionCodes };
      } else {
        where.divisionCode = { in: scope.divisionCodes };
      }
    }

    if (scope.isRefresherOnly) {
      where.inductionType = InductionType.REFRESHER;
    } else if (filter.inductionType && filter.inductionType !== "ALL") {
      where.inductionType = filter.inductionType;
    }

    if (filter.divisionCode) {
      if (!scope.isOrgWide && !scope.divisionCodes.includes(filter.divisionCode)) {
        return { where, empty: true };
      }
      where.divisionCode = filter.divisionCode;
    }

    if (filter.subdivisionCode) {
      if (
        !scope.isOrgWide &&
        scope.subdivisionCodes.length > 0 &&
        !scope.subdivisionCodes.includes(filter.subdivisionCode)
      ) {
        return { where, empty: true };
      }
      where.subdivisionCode = filter.subdivisionCode;
    }

    if (filter.employeeType === "LOCAL") where.isExpat = false;
    if (filter.employeeType === "EXPAT") where.isExpat = true;

    return { where, empty: false };
  }

  private async fetchLightweightRequests(
    scope: ResolvedScope,
    filter: InductionDashboardFilter,
  ) {
    const { where, empty } = this.buildRequestBaseWhere(scope, filter);
    if (empty) return [];

    return prisma.inductionRequest.findMany({
      where,
      select: {
        id: true,
        employeeId: true,
        isExpat: true,
        divisionCode: true,
        subdivisionCode: true,
        inductionType: true,
        employeeStatus: true,
        isOverdue: true,
        acknowledgmentStatus: true,
        completionDate: true,
        updatedAt: true,
        dueDate: true,
        bookingStatus: true,
        employee: { select: { fullName: true } },
        candidate: { select: { fullName: true } },
      },
      orderBy: [{ isOverdue: "desc" }, { dueDate: "asc" }, { id: "asc" }],
    });
  }

  private async computeCoverageRows(
    scope: ResolvedScope,
    filter: InductionDashboardFilter,
  ) {
    const [requests, divisions, subDivisions] = await Promise.all([
      this.fetchLightweightRequests(scope, filter),
      prisma.divisions.findMany({
        where: { isActive: true },
        select: { productCode: true, companyName: true },
      }),
      prisma.subDivisions.findMany({
        where: { isActive: true },
        select: {
          lobCode: true,
          lobName: true,
          division: { select: { productCode: true } },
        },
      }),
    ]);

    const fromDate = filter.dateFrom ? parseDateOnly(filter.dateFrom) : null;
    const toDate = filter.dateTo ? parseDateOnly(filter.dateTo) : null;
    const inPeriod = (date: Date | null | undefined): boolean => {
      if (!fromDate && !toDate) return true;
      if (!date) return false;
      const d = parseDateOnly(date);
      if (fromDate && d < fromDate) return false;
      if (toDate && d > toDate) return false;
      return true;
    };

    const completedItems = requests.filter(
      (i) =>
        i.employeeStatus === InductionEmployeeStatus.COMPLETED &&
        inPeriod(i.completionDate ?? i.updatedAt),
    );
    const pendingItems = requests.filter(
      (i) => i.employeeStatus === InductionEmployeeStatus.NOT_COMPLETED,
    );

    const divNameMap = new Map(divisions.map((d) => [d.productCode, d.companyName]));
    const subNameMap = new Map(subDivisions.map((s) => [s.lobCode, s.lobName]));

    const coverageMap = new Map<
      string,
      {
        divisionCode: string;
        divisionName: string;
        subdivisionCode: string;
        subdivisionName: string;
        localDone: number;
        expatDone: number;
        completedTotal: number;
        localPending: number;
        expatPending: number;
        toBeCompleted: number;
        overdue: number;
        completionPercent: number;
        status: "All completed" | "Pending";
      }
    >();

    for (const item of [...completedItems, ...pendingItems]) {
      const subCode = item.subdivisionCode || "__GENERAL__";
      const key = `${item.divisionCode}::${subCode}`;
      const existing = coverageMap.get(key) ?? {
        divisionCode: item.divisionCode,
        divisionName: divNameMap.get(item.divisionCode) ?? item.divisionCode,
        subdivisionCode: subCode,
        subdivisionName: item.subdivisionCode
          ? (subNameMap.get(item.subdivisionCode) ?? item.subdivisionCode)
          : "General",
        localDone: 0,
        expatDone: 0,
        completedTotal: 0,
        localPending: 0,
        expatPending: 0,
        toBeCompleted: 0,
        overdue: 0,
        completionPercent: 100,
        status: "All completed" as const,
      };

      if (item.employeeStatus === InductionEmployeeStatus.COMPLETED) {
        existing.completedTotal += 1;
        if (item.isExpat) existing.expatDone += 1;
        else existing.localDone += 1;
      } else {
        existing.toBeCompleted += 1;
        if (item.isExpat) existing.expatPending += 1;
        else existing.localPending += 1;
        if (item.isOverdue) existing.overdue += 1;
      }

      const total = existing.completedTotal + existing.toBeCompleted;
      existing.completionPercent =
        total > 0 ? Math.round((existing.completedTotal / total) * 100) : 100;
      existing.status = existing.toBeCompleted > 0 ? "Pending" : "All completed";
      coverageMap.set(key, existing);
    }

    const divisionCoverage = [...coverageMap.values()].sort((a, b) => {
      if (a.toBeCompleted !== b.toBeCompleted) {
        return b.toBeCompleted - a.toBeCompleted;
      }
      const divCmp = a.divisionName.localeCompare(b.divisionName);
      return divCmp !== 0 ? divCmp : a.subdivisionName.localeCompare(b.subdivisionName);
    });

    return {
      requests,
      completedItems,
      pendingItems,
      divisionCoverage,
      divisions,
      subDivisions,
      divNameMap,
      subNameMap,
    };
  }

  private async computeUpcomingRefreshersLists(
    scope: ResolvedScope,
    filter: InductionDashboardFilter,
    params: {
      requests: Awaited<ReturnType<InductionDashboardService["fetchLightweightRequests"]>>;
      completedItems: Awaited<ReturnType<InductionDashboardService["fetchLightweightRequests"]>>;
      pendingItems: Awaited<ReturnType<InductionDashboardService["fetchLightweightRequests"]>>;
      divNameMap: Map<string, string>;
      subNameMap: Map<string, string>;
      refresherPeriodMonths: number;
    },
  ) {
    const {
      pendingItems,
      completedItems,
      divNameMap,
      subNameMap,
      refresherPeriodMonths,
    } = params;

    const overdueRefreshers = pendingItems
      .filter((i) => i.inductionType === InductionType.REFRESHER && i.isOverdue)
      .map((i) => ({
        requestId: i.id,
        employeeId: i.employeeId,
        employeeName: i.employee?.fullName ?? i.candidate?.fullName ?? "Employee",
        divisionCode: i.divisionCode,
        divisionName: divNameMap.get(i.divisionCode) ?? i.divisionCode,
        subdivisionCode: i.subdivisionCode,
        subdivisionName: i.subdivisionCode
          ? (subNameMap.get(i.subdivisionCode) ?? i.subdivisionCode)
          : "—",
        localOrExpat: i.isExpat ? "Expat" : "Local",
        dueDate: toDateKey(new Date(i.dueDate)),
        isOverdue: true,
        status: i.bookingStatus,
      }));

    if (!scope.isOrgWide && scope.divisionCodes.length === 0) {
      return {
        overdue: overdueRefreshers,
        due30: [],
        due60: [],
        due90: [],
      };
    }

    const activeEmployees = await prisma.employee.findMany({
      where: {
        isDeleted: false,
        dateOfInactive: null,
        employmentStatus: {
          notIn: [
            EmploymentStatus.RESIGNED,
            EmploymentStatus.TERMINATED,
            EmploymentStatus.DISCONTINUED,
          ],
        },
        ...(scope.isOrgWide
          ? {}
          : scope.subdivisionCodes.length > 0
            ? {
                divisionCode: { in: scope.divisionCodes },
                subdivisionCode: { in: scope.subdivisionCodes },
              }
            : { divisionCode: { in: scope.divisionCodes } }),
        ...(filter.divisionCode ? { divisionCode: filter.divisionCode } : {}),
        ...(filter.subdivisionCode ? { subdivisionCode: filter.subdivisionCode } : {}),
        ...(filter.employeeType === "LOCAL"
          ? { isExpat: false }
          : filter.employeeType === "EXPAT"
            ? { isExpat: true }
            : {}),
      },
      select: {
        id: true,
        fullName: true,
        divisionCode: true,
        subdivisionCode: true,
        isExpat: true,
        joiningDate: true,
        commencementDate: true,
      },
    });

    const now = new Date();
    const curYear = now.getUTCFullYear();
    const curMonth = now.getUTCMonth();
    const refresherPeriod = Math.max(1, refresherPeriodMonths || 12);

    const upcoming30: any[] = [];
    const upcoming60: any[] = [];
    const upcoming90: any[] = [];

    const completedCurrentMonthEmpIds = new Set(
      completedItems
        .filter((i) => i.inductionType === InductionType.REFRESHER && i.employeeId)
        .map((i) => i.employeeId as string),
    );

    for (const emp of activeEmployees) {
      const join = emp.joiningDate ?? emp.commencementDate;
      if (!join) continue;

      for (const offsetMonths of [0, 1, 2]) {
        if (offsetMonths === 0 && completedCurrentMonthEmpIds.has(emp.id)) {
          continue;
        }
        const targetMonthDate = new Date(Date.UTC(curYear, curMonth + offsetMonths, 1));
        const tYear = targetMonthDate.getUTCFullYear();
        const tMonth = targetMonthDate.getUTCMonth();
        const monthsElapsed =
          (tYear - join.getUTCFullYear()) * 12 + (tMonth - join.getUTCMonth());
        if (monthsElapsed <= 0 || monthsElapsed % refresherPeriod !== 0) continue;

        const dueDate = new Date(Date.UTC(tYear, tMonth + 1, 0));
        const row = {
          employeeId: emp.id,
          employeeName: emp.fullName,
          divisionCode: emp.divisionCode,
          divisionName: divNameMap.get(emp.divisionCode) ?? emp.divisionCode,
          subdivisionCode: emp.subdivisionCode,
          subdivisionName: emp.subdivisionCode
            ? (subNameMap.get(emp.subdivisionCode) ?? emp.subdivisionCode)
            : "—",
          localOrExpat: emp.isExpat ? "Expat" : "Local",
          dueDate: toDateKey(dueDate),
          isOverdue: false,
        };

        if (offsetMonths === 0) upcoming30.push(row);
        if (offsetMonths <= 1) upcoming60.push(row);
        if (offsetMonths <= 2) upcoming90.push(row);
      }
    }

    const sortByDueName = (a: any, b: any) =>
      String(a.dueDate).localeCompare(String(b.dueDate)) ||
      String(a.employeeName).localeCompare(String(b.employeeName)) ||
      String(a.employeeId).localeCompare(String(b.employeeId));

    overdueRefreshers.sort(sortByDueName);
    upcoming30.sort(sortByDueName);
    upcoming60.sort(sortByDueName);
    upcoming90.sort(sortByDueName);

    return {
      overdue: overdueRefreshers,
      due30: upcoming30,
      due60: upcoming60,
      due90: upcoming90,
    };
  }

  async getDashboard(
    actor: ActorUser,
    filter: InductionDashboardFilter & {
      coveragePage?: number;
      coverageLimit?: number;
      refresherBucket?: RefresherBucket;
      refresherPage?: number;
      refresherLimit?: number;
    },
  ) {
    const [settings, scope] = await Promise.all([
      inductionSetupService.getSettings(),
      inductionWorkflowService.resolveUserScope(actor),
    ]);

    const {
      requests,
      completedItems,
      pendingItems,
      divisionCoverage,
      divisions,
      subDivisions,
      divNameMap,
      subNameMap,
    } = await this.computeCoverageRows(scope, filter);

    const overdueItems = pendingItems.filter((i) => i.isOverdue);
    const summary = {
      completedTotal: completedItems.length,
      completedLocal: completedItems.filter((i) => !i.isExpat).length,
      completedExpat: completedItems.filter((i) => i.isExpat).length,
      toBeCompletedTotal: pendingItems.length,
      toBeCompletedLocal: pendingItems.filter((i) => !i.isExpat).length,
      toBeCompletedExpat: pendingItems.filter((i) => i.isExpat).length,
      overdueTotal: overdueItems.length,
      pendingAcknowledgmentCount: requests.filter(
        (i) =>
          i.employeeStatus === InductionEmployeeStatus.COMPLETED &&
          i.acknowledgmentStatus === InductionAcknowledgmentStatus.PENDING,
      ).length,
    };

    const period = filter.period || "MONTHLY";
    const trendMap = new Map<
      string,
      { bucket: string; local: number; expat: number; total: number }
    >();
    for (const item of completedItems) {
      const refDate = item.completionDate ?? item.updatedAt;
      const bucket = getBucketKey(new Date(refDate), period);
      const entry = trendMap.get(bucket) ?? { bucket, local: 0, expat: 0, total: 0 };
      if (item.isExpat) entry.expat += 1;
      else entry.local += 1;
      entry.total += 1;
      trendMap.set(bucket, entry);
    }
    const trend = [...trendMap.values()].sort((a, b) => a.bucket.localeCompare(b.bucket));

    const refreshers = await this.computeUpcomingRefreshersLists(scope, filter, {
      requests,
      completedItems,
      pendingItems,
      divNameMap,
      subNameMap,
      refresherPeriodMonths: settings.refresherPeriodMonths,
    });

    const activeBucket: RefresherBucket = filter.refresherBucket || "30";
    const activeRefresherRows =
      activeBucket === "OVERDUE"
        ? refreshers.overdue
        : activeBucket === "60"
          ? refreshers.due60
          : activeBucket === "90"
            ? refreshers.due90
            : refreshers.due30;

    const pagedCoverage = paginateSlice(
      divisionCoverage,
      filter.coveragePage,
      filter.coverageLimit,
    );
    const pagedRefreshers = paginateSlice(
      activeRefresherRows,
      filter.refresherPage,
      filter.refresherLimit,
    );

    const filterOptions = {
      divisions: divisions
        .filter((d) => scope.isOrgWide || scope.divisionCodes.includes(d.productCode))
        .map((d) => ({ code: d.productCode, name: d.companyName }))
        .sort((a, b) => a.name.localeCompare(b.name)),
      subdivisions: subDivisions
        .filter((s) => {
          if (scope.isOrgWide) return true;
          if (scope.subdivisionCodes.length > 0) {
            return scope.subdivisionCodes.includes(s.lobCode);
          }
          return Boolean(
            s.division?.productCode && scope.divisionCodes.includes(s.division.productCode),
          );
        })
        .map((s) => ({
          code: s.lobCode,
          name: s.lobName,
          divisionCode: s.division?.productCode || "",
        }))
        .sort((a, b) => a.name.localeCompare(b.name)),
    };

    return {
      summary,
      divisionCoverage: pagedCoverage.items,
      divisionCoveragePagination: pagedCoverage.pagination,
      trend,
      filterOptions,
      upcomingRefreshers: {
        overdueCount: refreshers.overdue.length,
        due30Count: refreshers.due30.length,
        due60Count: refreshers.due60.length,
        due90Count: refreshers.due90.length,
        activeBucket,
        items: pagedRefreshers.items,
        pagination: pagedRefreshers.pagination,
      },
    };
  }

  async getDashboardCoverage(
    actor: ActorUser,
    filter: InductionDashboardFilter & { page?: number; limit?: number },
  ) {
    const scope = await inductionWorkflowService.resolveUserScope(actor);
    const { divisionCoverage } = await this.computeCoverageRows(scope, filter);
    return paginateSlice(divisionCoverage, filter.page, filter.limit);
  }

  async getUpcomingRefreshers(
    actor: ActorUser,
    filter: InductionDashboardFilter & {
      bucket?: RefresherBucket;
      page?: number;
      limit?: number;
    },
  ) {
    const [settings, scope] = await Promise.all([
      inductionSetupService.getSettings(),
      inductionWorkflowService.resolveUserScope(actor),
    ]);
    const {
      requests,
      completedItems,
      pendingItems,
      divNameMap,
      subNameMap,
    } = await this.computeCoverageRows(scope, filter);

    const refreshers = await this.computeUpcomingRefreshersLists(scope, filter, {
      requests,
      completedItems,
      pendingItems,
      divNameMap,
      subNameMap,
      refresherPeriodMonths: settings.refresherPeriodMonths,
    });

    const bucket: RefresherBucket = filter.bucket || "30";
    const activeRows =
      bucket === "OVERDUE"
        ? refreshers.overdue
        : bucket === "60"
          ? refreshers.due60
          : bucket === "90"
            ? refreshers.due90
            : refreshers.due30;
    const paged = paginateSlice(activeRows, filter.page, filter.limit);

    return {
      bucket,
      counts: {
        overdueCount: refreshers.overdue.length,
        due30Count: refreshers.due30.length,
        due60Count: refreshers.due60.length,
        due90Count: refreshers.due90.length,
      },
      items: paged.items,
      pagination: paged.pagination,
    };
  }

  async getDashboardDrilldown(
    actor: ActorUser,
    filter: InductionDashboardFilter & {
      category: DrilldownCategory;
      targetDivisionCode?: string;
      targetSubdivisionCode?: string;
      search?: string;
      page?: number;
      limit?: number;
    },
  ) {
    const fromDate = filter.dateFrom ? parseDateOnly(filter.dateFrom) : null;
    const toDate = filter.dateTo ? parseDateOnly(filter.dateTo) : null;
    const toDateEndExclusive = toDate ? addCalendarDays(toDate, 1) : null;

    const buildCompletedPeriodCondition = () => {
      if (!fromDate && !toDate) return {};
      const dateCondCompletion: any = {};
      const dateCondUpdated: any = {};
      if (fromDate) {
        dateCondCompletion.gte = fromDate;
        dateCondUpdated.gte = fromDate;
      }
      if (toDate && toDateEndExclusive) {
        dateCondCompletion.lte = toDate;
        dateCondUpdated.lt = toDateEndExclusive;
      }
      return {
        OR: [
          { completionDate: dateCondCompletion },
          { AND: [{ completionDate: null }, { updatedAt: dateCondUpdated }] },
        ],
      };
    };

    const extraAnd: any[] = [];
    let employeeStatus: "COMPLETED" | "NOT_COMPLETED" | "ALL" = "ALL";
    let overdueOnly = false;
    let divisionCode = filter.divisionCode;
    let subdivisionCode = filter.subdivisionCode;

    if (filter.category === "COMPLETED") {
      employeeStatus = "COMPLETED";
      const periodCond = buildCompletedPeriodCondition();
      if (Object.keys(periodCond).length > 0) extraAnd.push(periodCond);
    } else if (filter.category === "NOT_COMPLETED") {
      employeeStatus = "NOT_COMPLETED";
    } else if (filter.category === "OVERDUE") {
      employeeStatus = "NOT_COMPLETED";
      overdueOnly = true;
    } else if (filter.category === "PENDING_ACK") {
      employeeStatus = "COMPLETED";
      extraAnd.push({ acknowledgmentStatus: InductionAcknowledgmentStatus.PENDING });
    } else if (filter.category === "SUBDIVISION") {
      if (filter.targetDivisionCode) {
        divisionCode = filter.targetDivisionCode;
      }
      if (filter.targetSubdivisionCode === "__GENERAL__") {
        extraAnd.push({ subdivisionCode: null });
        subdivisionCode = undefined;
      } else if (filter.targetSubdivisionCode) {
        subdivisionCode = filter.targetSubdivisionCode;
      }
      if (fromDate || toDate) {
        extraAnd.push({
          OR: [
            { employeeStatus: InductionEmployeeStatus.NOT_COMPLETED },
            {
              AND: [
                { employeeStatus: InductionEmployeeStatus.COMPLETED },
                buildCompletedPeriodCondition(),
              ],
            },
          ],
        });
      }
    }

    return inductionWorkflowService.listRequestsPaginated(actor, {
      divisionCode,
      subdivisionCode,
      employeeType: filter.employeeType,
      inductionType: filter.inductionType,
      employeeStatus,
      overdueOnly,
      search: filter.search,
      page: filter.page || 1,
      limit: filter.limit || 15,
      extraAnd,
    });
  }
}

export const inductionDashboardService = new InductionDashboardService();
