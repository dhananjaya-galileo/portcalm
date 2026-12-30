import { BaseService } from "../../../core/BaseService";
import { Logger } from "../../../utils/logger";
import { getIO } from "../../../socket/socket";
import { ConfigRepository } from "../../config/repository/config.repository";
import { NotificationRepository } from "../../hris/repository/notification.repository";
import { HrbpHeadDataRepository } from "../repositories/hrbpHead.repository";
import { HrbpReportScopeRepository } from "../repositories/hrbpReportScope.repository";
import { EpfTrackingRepository } from "../repositories/epfTracking.repository";
import { getDivisionAndSubdivisionNameMaps } from "../../../utils/division-subdivision.helper";
import { nationalityFilterValues } from "../../../utils/nationalityAliases";
import { buildStageReport } from "../utils/stageReport";
import { exportStageReport } from "../utils/stageReportExport";
import { REPORT_TIMEZONE, toDayKey } from "../utils/healthCheckReport";
import { daysSince } from "../utils/hrbpExtraReport";
import {
  EPF_CONFIG_KEYS,
  EPF_DEFAULT_DUE_DAYS,
  EPF_ITEMS,
  EPF_ITEM_FIELDS,
  EPF_ITEM_LABELS,
  EPF_ITEM_PREVIOUS,
  EPF_PENDING_STAGE,
  EPF_TRACKING_STAGES,
  EPF_TRACKING_STAGE_LABELS,
  EpfItem,
} from "../utils/epfTracking";
import {
  EpfTrackingReportQuery,
  EpfTrackingSettingsInput,
} from "../validators/epfTracking.schema";

const logger = Logger.getInstance();
const DAY_MS = 24 * 60 * 60 * 1000;

type Tracking = {
  isFormSubmitted: boolean;
  formSubmittedAt: Date | null;
  isRegistered: boolean;
  registeredAt: Date | null;
  isBCardUpdated: boolean;
  bCardUpdatedAt: Date | null;
} | null;

type ItemStatus = { done: boolean; doneOn: string | null; dueOn: string };

/** Start of a "YYYY-MM-DD" day in the report timezone (Asia/Colombo, UTC+05:30). */
function dayStart(dayKey: string) {
  return new Date(`${dayKey}T00:00:00+05:30`);
}

/**
 * Done / due state of the three items for one employee.
 *
 * Existing employees (joined before the tracking start date, or no joining
 * date) count as done for every item until an HRBP un-ticks something for
 * them, which creates their tracking row; from then the row decides.
 */
function epfState(
  joiningDate: Date | null,
  tracking: Tracking,
  dueDays: Record<EpfItem, number>,
  start: Date,
): { existing: boolean; items: Record<EpfItem, ItemStatus> } {
  const existing = !joiningDate || new Date(joiningDate) < start;
  const base = joiningDate ? new Date(joiningDate) : start;
  const due = (item: EpfItem) => toDayKey(new Date(base.getTime() + dueDays[item] * DAY_MS));

  if (existing && !tracking) {
    const doneBefore = (item: EpfItem): ItemStatus => ({ done: true, doneOn: null, dueOn: due(item) });
    return {
      existing,
      items: { FORM: doneBefore("FORM"), REGISTERED: doneBefore("REGISTERED"), BCARD: doneBefore("BCARD") },
    };
  }

  const on = (d: Date | null | undefined) => (d ? toDayKey(new Date(d)) : null);
  return {
    existing,
    items: {
      FORM: { done: !!tracking?.isFormSubmitted, doneOn: on(tracking?.formSubmittedAt), dueOn: due("FORM") },
      REGISTERED: { done: !!tracking?.isRegistered, doneOn: on(tracking?.registeredAt), dueOn: due("REGISTERED") },
      BCARD: { done: !!tracking?.isBCardUpdated, doneOn: on(tracking?.bCardUpdatedAt), dueOn: due("BCARD") },
    },
  };
}

/**
 * EPF / ETF tracking for the HRBP dashboard: HRBPs mark EPF form submitted,
 * EPF registered and B Card updated per employee; a pending report; and
 * reminders to the HRBPs of each sub-division until all three are done.
 *
 * Employees who joined on or after the tracking start date are tracked from
 * scratch. Earlier joiners are shown as done (no data is written) unless an
 * HRBP re-opens an item for them. The start date is set automatically to the
 * day the feature is first used.
 */
export class EpfTrackingService extends BaseService {
  private repo = new EpfTrackingRepository();
  private config = new ConfigRepository();
  private scopeRepo = new HrbpHeadDataRepository();
  private hrbpScopeRepo = new HrbpReportScopeRepository();
  private notificationRepo = new NotificationRepository();

  // ---------- Settings ----------

  /** Tracking start date ("YYYY-MM-DD"); set to today the first time it's needed. */
  async getStartDate(): Promise<string> {
    const stored = await this.config.getByKey(EPF_CONFIG_KEYS.START_DATE);
    if (stored?.value) return stored.value;
    const today = toDayKey(new Date());
    await this.config.upsertValue(EPF_CONFIG_KEYS.START_DATE, today);
    logger.info(`[EpfTracking] tracking start date initialised to ${today}`);
    return today;
  }

  async getDueDays(): Promise<Record<EpfItem, number>> {
    const read = async (key: string, fallback: number) => {
      const n = Number((await this.config.getByKey(key))?.value);
      return Number.isInteger(n) && n >= 1 ? n : fallback;
    };
    const [form, registered, bCard] = await Promise.all([
      read(EPF_CONFIG_KEYS.FORM_DAYS, EPF_DEFAULT_DUE_DAYS.FORM),
      read(EPF_CONFIG_KEYS.REGISTERED_DAYS, EPF_DEFAULT_DUE_DAYS.REGISTERED),
      read(EPF_CONFIG_KEYS.BCARD_DAYS, EPF_DEFAULT_DUE_DAYS.BCARD),
    ]);
    return { FORM: form, REGISTERED: registered, BCARD: bCard };
  }

  async getSettings() {
    const [startDate, dueDays] = await Promise.all([this.getStartDate(), this.getDueDays()]);
    return {
      startDate,
      formDays: dueDays.FORM,
      registeredDays: dueDays.REGISTERED,
      bCardDays: dueDays.BCARD,
    };
  }

  async updateSettings(input: EpfTrackingSettingsInput) {
    await Promise.all([
      this.config.upsertValue(EPF_CONFIG_KEYS.FORM_DAYS, String(input.formDays)),
      this.config.upsertValue(EPF_CONFIG_KEYS.REGISTERED_DAYS, String(input.registeredDays)),
      this.config.upsertValue(EPF_CONFIG_KEYS.BCARD_DAYS, String(input.bCardDays)),
    ]);
    return this.getSettings();
  }

  // ---------- Pending report ----------

  /**
   * Tracked employees with their three items. Covers every division on the
   * HRBP report routes; `canEdit` marks the caller's assigned sub-divisions.
   */
  async getReport(
    userId: string,
    query: EpfTrackingReportQuery,
    options: { paginate?: boolean } = {},
  ) {
    const [{ productCodes, lobCodes }, assigned, startDate, dueDays] = await Promise.all([
      this.scopeRepo.getDivisionAndSubDivisionCodesByUserId(userId),
      this.hrbpScopeRepo.getAssignedSubDivisions(userId),
      this.getStartDate(),
      this.getDueDays(),
    ]);
    const assignedLobs = new Set(assigned.map((s) => s.lobCode));

    const employees = await this.repo.findTrackedEmployees({
      productCodes: query.divisionCode
        ? productCodes.filter((c) => c === query.divisionCode)
        : productCodes,
      lobCodes: query.subDivisionCode
        ? lobCodes.filter((c) => c === query.subDivisionCode)
        : lobCodes,
      nationalities: nationalityFilterValues(query.nationality),
      joinedFrom: query.fromDate ? new Date(query.fromDate) : undefined,
      joinedTo: query.toDate ? new Date(query.toDate) : undefined,
    });

    const now = new Date();
    const today = toDayKey(now);
    const start = dayStart(startDate);
    let rows = employees
      .filter((e) => e.subdivisionCode)
      .map((e) => {
        const { existing, items } = epfState(e.joiningDate, e.epfTracking, dueDays, start);
        const pending = EPF_ITEMS.filter((i) => !items[i].done);
        const stages: string[] = pending.length
          ? ["PENDING", ...pending.map((i) => EPF_PENDING_STAGE[i])]
          : ["ALL_COMPLETED"];
        if (pending.some((i) => items[i].dueOn === today)) stages.push("DUE_TODAY");
        if (pending.some((i) => items[i].dueOn < today)) stages.push("OVERDUE");
        if (existing) stages.push("EXISTING_EMPLOYEE");

        return {
          id: e.id,
          name: e.fullName,
          employeeNo: e.employeeId,
          passportNumber: e.nicOrPassport,
          nationality: e.nationality,
          divisionCode: e.divisionCode,
          divisionName: e.divisionCode ?? "",
          subDivisionCode: e.subdivisionCode!,
          subDivisionName: e.subdivisionCode!,
          link: { kind: "employee" as const, id: e.id },
          stages,
          // "Pending since" is the joining date (the start date when unknown).
          agingDays: pending.length ? daysSince(e.joiningDate ?? start, now) : null,
          type: existing ? "EPF / ETF (existing employee)" : "EPF / ETF",
          date: e.joiningDate ? toDayKey(new Date(e.joiningDate)) : null,
          details: EPF_ITEMS.map((i) =>
            items[i].done
              ? items[i].doneOn
                ? `${EPF_ITEM_LABELS[i]}: done ${items[i].doneOn}`
                : `${EPF_ITEM_LABELS[i]}: done (existing employee)`
              : `${EPF_ITEM_LABELS[i]}: pending, due ${items[i].dueOn}`,
          ),
          remark: null,
          items,
          canEdit: assignedLobs.has(e.subdivisionCode!),
        };
      });

    if (query.minPendingDays !== undefined) {
      rows = rows.filter((r) => r.agingDays !== null && r.agingDays >= query.minPendingDays!);
    }

    const { divisionMap, subdivisionMap } = await getDivisionAndSubdivisionNameMaps(
      rows.map((r) => r.divisionCode),
      rows.map((r) => r.subDivisionCode),
    );
    for (const r of rows) {
      r.divisionName = divisionMap[r.divisionCode ?? ""] ?? r.divisionCode ?? "";
      r.subDivisionName = subdivisionMap[r.subDivisionCode] ?? r.subDivisionCode;
    }

    const report = buildStageReport(rows, EPF_TRACKING_STAGES, query, {
      paginate: options.paginate,
      searchText: (r) => r.details,
    });

    return {
      ...report,
      title: "EPF / ETF Tracking",
      dateLabel: "Joining Date",
      timezone: REPORT_TIMEZONE,
      stageKeys: EPF_TRACKING_STAGES,
      stageLabels: EPF_TRACKING_STAGE_LABELS,
      settings: {
        startDate,
        formDays: dueDays.FORM,
        registeredDays: dueDays.REGISTERED,
        bCardDays: dueDays.BCARD,
      },
    };
  }

  async exportReport(userId: string, query: EpfTrackingReportQuery) {
    // The download honours the filters (e.g. only pending / overdue).
    const report = await this.getReport(userId, query, { paginate: false });
    return exportStageReport(report, query.format);
  }

  // ---------- Mark / un-mark ----------

  /**
   * Marks (done = true) or un-marks one item. Only for employees in the
   * caller's assigned sub-divisions. Items are independent; marking one before
   * the usual previous item returns a soft warning.
   *
   * For an existing employee with no tracking row yet (everything shown as
   * done), the first change creates the row with the other items done, so
   * un-ticking one item only re-opens that item.
   */
  async setItem(userId: string, employeeId: string, item: EpfItem, done: boolean) {
    const [employee, assigned, startDate, dueDays] = await Promise.all([
      this.repo.findEmployeeForMarking(employeeId),
      this.hrbpScopeRepo.getAssignedSubDivisions(userId),
      this.getStartDate(),
      this.getDueDays(),
    ]);
    if (!employee) this.throwError("EMPLOYEE_NOT_FOUND", 404);
    if (!assigned.some((s) => s.lobCode === employee.subdivisionCode)) {
      // View-only for divisions outside the caller's assignment.
      this.throwError("NOT_ASSIGNED_TO_THIS_SUB_DIVISION", 403);
    }

    const { existing, items } = epfState(
      employee.joiningDate,
      employee.epfTracking,
      dueDays,
      dayStart(startDate),
    );

    const previous = EPF_ITEM_PREVIOUS[item];
    const warning =
      done && previous && !items[previous].done
        ? `${EPF_ITEM_LABELS[item]} marked before "${EPF_ITEM_LABELS[previous]}".`
        : null;

    const createDefaults: Record<string, boolean> =
      existing && !employee.epfTracking
        ? { isFormSubmitted: true, isRegistered: true, isBCardUpdated: true }
        : {};
    const tracking = await this.repo.setItem(
      employeeId,
      EPF_ITEM_FIELDS[item],
      done,
      userId,
      createDefaults,
    );
    return { employeeId, item, done, tracking, warning };
  }

  // ---------- Reminders ----------

  /**
   * In-app reminders to the primary HRBP and HRBP members of each
   * sub-division (not the HRBP Head): one consolidated message per HRBP.
   * `weekly` lists everything pending; `overdue` only items past their due date.
   */
  async sendReminders(mode: "weekly" | "overdue") {
    const [subDivisions, startDate, dueDays] = await Promise.all([
      this.hrbpScopeRepo.getAllActiveSubDivisions(),
      this.getStartDate(),
      this.getDueDays(),
    ]);
    const employees = await this.repo.findTrackedEmployees({
      productCodes: [...new Set(subDivisions.map((s) => s.division.productCode))],
      lobCodes: subDivisions.map((s) => s.lobCode),
    });

    const today = toDayKey(new Date());
    const start = dayStart(startDate);
    const countBySub = new Map<string, number>();
    for (const e of employees) {
      if (!e.subdivisionCode) continue;
      // Existing employees only count once an HRBP has re-opened an item.
      const { items } = epfState(e.joiningDate, e.epfTracking, dueDays, start);
      const pending = EPF_ITEMS.filter((i) => !items[i].done);
      const counts =
        mode === "weekly" ? pending.length > 0 : pending.some((i) => items[i].dueOn < today);
      if (counts) countBySub.set(e.subdivisionCode, (countBySub.get(e.subdivisionCode) ?? 0) + 1);
    }
    if (!countBySub.size) return 0;

    // Group per HRBP: their sub-divisions with pending employees.
    const hrbpSubs = await this.repo.findHrbpsBySubDivision([...countBySub.keys()]);
    const perUser = new Map<string, { name: string; count: number }[]>();
    for (const s of hrbpSubs) {
      const ids = new Set([s.hrbpId, ...s.hrbpMembers.map((m) => m.userId)].filter(Boolean) as string[]);
      for (const id of ids) {
        const list = perUser.get(id) ?? [];
        list.push({ name: s.lobName, count: countBySub.get(s.lobCode) ?? 0 });
        perUser.set(id, list);
      }
    }

    let sent = 0;
    const io = getIO();
    for (const [userId, subs] of perUser) {
      const total = subs.reduce((sum, s) => sum + s.count, 0);
      try {
        const created = await this.notificationRepo.createForUsers([userId], {
          title:
            mode === "weekly"
              ? `EPF / ETF: ${total} employee${total === 1 ? "" : "s"} pending`
              : `EPF / ETF overdue: ${total} employee${total === 1 ? "" : "s"}`,
          message: subs
            .sort((a, b) => a.name.localeCompare(b.name))
            .map((s) => `${s.name}: ${s.count}`)
            .join("; "),
          type: mode === "weekly" ? "info" : "warning",
          priority: mode === "weekly" ? "medium" : "high",
          isActionRequired: true,
          metadata: {
            event: mode === "weekly" ? "EPF_TRACKING_WEEKLY_DIGEST" : "EPF_TRACKING_OVERDUE",
            redirectUrl: "/hrbp/division-reports/epf-tracking",
          },
        });
        created.forEach((n) => io.to(n.userId).emit("new-notification", n));
        sent += created.length;
      } catch (err) {
        // Best effort: one failed recipient must not stop the others.
        logger.error(`[EpfTracking] reminder to ${userId} failed`, err);
      }
    }
    return sent;
  }
}
