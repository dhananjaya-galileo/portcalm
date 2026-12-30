import { ApprovalAction, OnboardingStatus } from "../../../../prisma/generated/prisma/client";
import { Role } from "../../../config/roles";
import ErrorHandler from "../../../middlewares/errorHandler.middleware";
import { DivisionsRepository } from "../../user/repositories/divisions.repository";
import { CandidateRepository } from "../repositories/candidate.repository";
import { HrbpHeadDataRepository } from "../repositories/hrbpHead.repository";
import { HrbpDataRepository } from "../repositories/hrbpData.repository";
import { DivisionHeadApprovalRepository } from "../../hris/repository/division-head-approval.repository";
import { LeWorkOrderRepository } from "../../visa/repository/leWorkorder.repository";
import { WorkflowRepository } from "../repositories/workflow.repository";
import { toDayKey } from "../utils/healthCheckReport";
import {
  DivisionErStatsCard,
  DivisionHeadStatsCard,
} from "../validators/divisionDashboardStats.schema";
import {
  DayInterval,
  buildAtStepIntervals,
  buildPeriodStats,
  buildReturnedToStepIntervals,
  eventDays,
  idsOnDay,
  toInterval,
  toYearKey,
} from "../utils/dashboardStats.utils";

/** The Division ER's and Division Head's steps in every onboarding / visa workflow. */
const DIVISION_ER_STEP = 0;
const DIVISION_HEAD_STEP = 1;

const FINISHED_STATUSES = new Set<string>([
  OnboardingStatus.APPROVED,
  OnboardingStatus.REJECTED,
  OnboardingStatus.CANCELLED,
]);

type HistoryTx = Awaited<
  ReturnType<WorkflowRepository["getTransactionHistoryForDashboardStats"]>
>[number];
type StatsForm = Awaited<
  ReturnType<WorkflowRepository["getFormsForDashboardStats"]>
>[number];
type StatsEmployee = Awaited<
  ReturnType<CandidateRepository["getEmployeeActivityForDashboardStats"]>
>[number];

/** One record on a card: its candidate id and the days it counts on. */
type CardItem = { id: string; intervals: DayInterval[] };

export type DivisionDashboardStatsQuery = {
  date?: string;
  year?: string;
};

/** Adds a division / sub-division narrowing for users who cover more than one. */
export type ScopedDashboardStatsQuery = DivisionDashboardStatsQuery & {
  divisionCode?: string;
  subdivisionCode?: string;
};

export class DivisionDashboardStatsService {
  private divisionsRepository = new DivisionsRepository();
  private candidateRepository = new CandidateRepository();
  private workflowRepository = new WorkflowRepository();
  private hrbpHeadRepository = new HrbpHeadDataRepository();
  private hrbpRepository = new HrbpDataRepository();
  private approvalRepository = new DivisionHeadApprovalRepository();
  private leWorkOrderRepository = new LeWorkOrderRepository();

  /**
   * Division ER cards per day / month / year:
   *  - received: candidates created that day;
   *  - activeCandidates / awaitingCorrections / inProgress: candidates in that
   *    state on the day — counted on every day they are in it (returned 3 Oct,
   *    corrected 5 Oct → 3, 4 and 5 Oct).
   * Months and years count each candidate once per column.
   */
  async getDivisionErDashboardStats(
    userId: string,
    query: DivisionDashboardStatsQuery,
  ) {
    const { dayKey, yearKey, todayKey } = this.resolvePeriod(query);
    const cards = await this.buildDivisionErCards(userId);
    const intervalsOf = (card: DivisionErStatsCard) =>
      cards[card].map((item) => item.intervals);

    return {
      ...buildPeriodStats(
        {
          received: intervalsOf("received"),
          activeCandidates: intervalsOf("activeCandidates"),
          awaitingCorrections: intervalsOf("awaitingCorrections"),
          inProgress: intervalsOf("inProgress"),
        },
        dayKey,
        yearKey,
        todayKey,
      ),
      lastUpdated: new Date().toISOString(),
    };
  }

  /** Candidates behind one Division ER card on a day — always the same records
   *  the card counts, since both come from `buildDivisionErCards`. */
  async getDivisionErCardCandidateIds(
    userId: string,
    card: string,
    dayKey: string,
  ) {
    const cards = await this.buildDivisionErCards(userId);
    return this.cardIdsOnDay(cards, card, dayKey);
  }

  /** Candidates behind one Division Head card on a day, inside the division /
   *  sub-division selected on the dashboard. */
  async getDivisionHeadCardCandidateIds(
    userId: string,
    card: string,
    dayKey: string,
    scope: Pick<ScopedDashboardStatsQuery, "divisionCode" | "subdivisionCode">,
  ) {
    const { cards } = await this.buildDivisionHeadCards(userId, scope);
    return this.cardIdsOnDay(cards, card, dayKey);
  }

  /** The Division Head's scope narrowed to a division / sub-division; codes
   *  outside it are refused. */
  async getDivisionHeadScope(
    userId: string,
    query: Pick<ScopedDashboardStatsQuery, "divisionCode" | "subdivisionCode">,
  ) {
    const scope =
      await this.divisionsRepository.getDivisionAndSubDivisionCodesByUserId(
        userId,
      );
    const divisions = await this.getDivisionOptions(
      scope.productCodes,
      scope.lobCodes,
    );
    return this.narrowScope(scope, divisions, query);
  }

  /** The card comes from the URL and each role has its own cards. */
  private cardIdsOnDay(
    cards: Record<string, CardItem[]>,
    card: string,
    dayKey: string,
  ) {
    const items = cards[card];
    if (!items) throw new ErrorHandler("Invalid stats card", 400);
    return idsOnDay(items, dayKey);
  }

  /** Every Division ER card as candidate id + the days it is in that state. */
  private async buildDivisionErCards(
    userId: string,
  ): Promise<Record<DivisionErStatsCard, CardItem[]>> {
    const { candidates, forms, historyByForm } = await this.loadScope(userId);
    const [employees, contractApprovedAt] = await Promise.all([
      this.candidateRepository.getEmployeeActivityForDashboardStats(
        candidates.map((c) => c.id),
      ),
      this.getContractApprovedAtForUnfinishedFinalStep(forms, historyByForm),
    ]);
    const formById = new Map(forms.map((f) => [f.id, f]));

    const received: CardItem[] = [];
    const activeCandidates: CardItem[] = employees.map((e) => ({
      id: e.id,
      intervals: [this.buildActiveInterval(e)],
    }));
    const awaitingCorrections: CardItem[] = [];
    const inProgress: CardItem[] = [];

    for (const c of candidates) {
      received.push({
        id: c.id,
        intervals: [toInterval(c.createdAt, c.createdAt)],
      });
      const form = formById.get(c.id);
      if (!form) continue;
      const txs = historyByForm.get(form.id) ?? [];

      const progress = this.buildInProgressInterval(
        form,
        txs,
        c.createdAt,
        contractApprovedAt.get(form.id),
      );
      if (progress) inProgress.push({ id: c.id, intervals: [progress] });

      awaitingCorrections.push({
        id: c.id,
        intervals: buildReturnedToStepIntervals(
          txs,
          DIVISION_ER_STEP,
          Role.DIVISION_ER,
          form,
        ),
      });
    }

    return { received, activeCandidates, awaitingCorrections, inProgress };
  }

  /**
   * Division Head cards per day / month / year:
   *  - received: candidates created;
   *  - pending: waiting at the Division Head step (includes corrections);
   *  - approved / reverted: forms the Division Head approved / returned;
   *  - correctionRequested: sent back to the Division Head by a later role.
   */
  async getDivisionHeadDashboardStats(
    userId: string,
    query: ScopedDashboardStatsQuery,
  ) {
    const { dayKey, yearKey, todayKey } = this.resolvePeriod(query);
    const { cards, divisions } = await this.buildDivisionHeadCards(userId, query);
    const intervalsOf = (card: DivisionHeadStatsCard) =>
      cards[card].map((item) => item.intervals);

    return {
      divisions,
      ...buildPeriodStats(
        {
          received: intervalsOf("received"),
          pending: intervalsOf("pending"),
          approved: intervalsOf("approved"),
          reverted: intervalsOf("reverted"),
          correctionRequested: intervalsOf("correctionRequested"),
        },
        dayKey,
        yearKey,
        todayKey,
      ),
      lastUpdated: new Date().toISOString(),
    };
  }

  /** Every Division Head card as candidate id + the days it counts on. */
  private async buildDivisionHeadCards(
    userId: string,
    query: ScopedDashboardStatsQuery,
  ) {
    const { candidates, forms, historyByForm, divisions } =
      await this.loadScope(userId, query);
    const formById = new Map(forms.map((f) => [f.id, f]));

    const received: CardItem[] = [];
    const pending: CardItem[] = [];
    const approved: CardItem[] = [];
    const reverted: CardItem[] = [];
    const correctionRequested: CardItem[] = [];

    const byDivisionHead = (action: ApprovalAction) => (tx: HistoryTx) =>
      tx.role === Role.DIVISION_HEAD && tx.action === action;

    for (const c of candidates) {
      const id = c.id;
      received.push({ id, intervals: [toInterval(c.createdAt, c.createdAt)] });
      const form = formById.get(c.id);
      if (!form) continue;
      const txs = historyByForm.get(form.id) ?? [];

      pending.push({
        id,
        intervals: buildAtStepIntervals(txs, DIVISION_HEAD_STEP, form),
      });
      approved.push({
        id,
        intervals: eventDays(txs, byDivisionHead(ApprovalAction.APPROVED)),
      });
      reverted.push({
        id,
        intervals: eventDays(txs, byDivisionHead(ApprovalAction.RETURNED)),
      });
      correctionRequested.push({
        id,
        intervals: buildReturnedToStepIntervals(
          txs,
          DIVISION_HEAD_STEP,
          Role.DIVISION_HEAD,
          form,
        ),
      });
    }

    const cards: Record<DivisionHeadStatsCard, CardItem[]> = {
      received,
      pending,
      approved,
      reverted,
      correctionRequested,
    };
    return { cards, divisions };
  }

  /**
   * Active from the day the employee record was created (it is created in the
   * same step that marks the candidate active) through the last working day
   * (`dateOfInactive`). Inactive employees without that date end at the record's
   * last update.
   */
  private buildActiveInterval(employee: StatsEmployee): DayInterval {
    const end =
      employee.activeCarder === false
        ? (employee.dateOfInactive ?? employee.updatedAt)
        : new Date();
    return toInterval(employee.createdAt, end);
  }

  /**
   * From candidate creation until the form leaves IN_PROGRESS. Forms still
   * IN_PROGRESS run until today; finished forms end at their last action.
   * PENDING forms were never in progress and are skipped (matches the live card).
   */
  private buildInProgressInterval(
    form: StatsForm,
    txs: HistoryTx[],
    createdAt: Date,
    contractApprovedAt?: Date,
  ): DayInterval | null {
    if (form.status === OnboardingStatus.IN_PROGRESS) {
      return toInterval(createdAt, new Date());
    }
    if (!FINISHED_STATUSES.has(form.status)) return null;

    const actions = txs.filter((tx) => tx.action !== ApprovalAction.PENDING);
    let endAt = actions.length ? actions[actions.length - 1].actedAt : createdAt;
    if (contractApprovedAt && contractApprovedAt > endAt) endAt = contractApprovedAt;
    return toInterval(createdAt, endAt);
  }

  /**
   * EXPAT forms normally become APPROVED at the last workflow step (with a
   * transaction). The general contract approval can also mark them APPROVED
   * without one; only for those forms is the contract approval date the end.
   */
  private async getContractApprovedAtForUnfinishedFinalStep(
    forms: StatsForm[],
    historyByForm: Map<string, HistoryTx[]>,
  ) {
    const ids = forms
      .filter((f) => {
        if (f.status !== OnboardingStatus.APPROVED) return false;
        const lastStep = Math.max(...f.workflow.steps.map((s) => s.stepOrder));
        return !(historyByForm.get(f.id) ?? []).some(
          (tx) =>
            tx.action === ApprovalAction.APPROVED && tx.stepOrder === lastStep,
        );
      })
      .map((f) => f.id);

    const docs =
      await this.candidateRepository.getGeneralContractApprovedAtByIds(ids);
    const result = new Map<string, Date>();
    for (const d of docs) {
      if (!d.approvedAt) continue;
      const prev = result.get(d.employeeId);
      if (!prev || d.approvedAt > prev) result.set(d.employeeId, d.approvedAt);
    }
    return result;
  }

  /**
   * HRBP Head cards per day / month / year (same scope as the HRBP Head summary):
   *  - received: candidates created that day;
   *  - employees: employee records created that day;
   *  - inProgress: candidates in progress on that day (every day until finished);
   *  - rejected: candidates rejected that day;
   *  - divisionErTasks: candidates waiting at the Division ER step on that day;
   *  - pending: of the candidates created in the period, those whose form is
   *    PENDING now.
   * An optional division / sub-division (inside the user's scope) narrows it.
   */
  async getHrbpHeadDashboardStats(
    userId: string,
    query: ScopedDashboardStatsQuery,
  ) {
    const { dayKey, yearKey, todayKey } = this.resolvePeriod(query);
    const { candidates, employeeRows, divisions } =
      await this.loadHrbpHeadScope(userId, query);
    const { forms, historyByForm } = await this.loadFormsAndHistory(
      candidates.map((c) => c.id),
    );
    const contractApprovedAt =
      await this.getContractApprovedAtForUnfinishedFinalStep(
        forms,
        historyByForm,
      );
    const formById = new Map(forms.map((f) => [f.id, f]));

    const received: DayInterval[][] = [];
    const employees: DayInterval[][] = employeeRows.map((e) => [
      toInterval(e.createdAt, e.createdAt),
    ]);
    const inProgress: DayInterval[][] = [];
    const rejected: DayInterval[][] = [];
    const divisionErTasks: DayInterval[][] = [];
    const pending: DayInterval[][] = [];

    for (const c of candidates) {
      // The HRBP Head lists are built from onboarding forms, so candidates
      // without one are not counted (matches the summary's Total Candidates).
      const form = formById.get(c.id);
      if (!form) continue;
      const createdDay = toInterval(c.createdAt, c.createdAt);
      received.push([createdDay]);
      const txs = historyByForm.get(form.id) ?? [];

      const progress = this.buildInProgressInterval(
        form,
        txs,
        c.createdAt,
        contractApprovedAt.get(form.id),
      );
      if (progress) inProgress.push([progress]);
      rejected.push(this.buildRejectedDays(form, txs));
      divisionErTasks.push(buildAtStepIntervals(txs, DIVISION_ER_STEP, form));
      if (form.status === OnboardingStatus.PENDING) pending.push([createdDay]);
    }

    return {
      divisions,
      ...buildPeriodStats(
        { received, employees, inProgress, rejected, divisionErTasks, pending },
        dayKey,
        yearKey,
        todayKey,
      ),
      lastUpdated: new Date().toISOString(),
    };
  }

  /** Records behind the HRBP Head "Total Candidates" (candidate ids) or "Total
   *  Employees" (employee ids) card on a day, inside the selected division. */
  async getHrbpHeadCardIds(
    userId: string,
    card: string,
    dayKey: string,
    query: Pick<ScopedDashboardStatsQuery, "divisionCode" | "subdivisionCode">,
  ) {
    const { candidates, employeeRows } = await this.loadHrbpHeadScope(
      userId,
      query,
    );
    // Same as the stats: candidates without an onboarding form are not counted.
    const withForm = new Set(
      (
        await this.workflowRepository.getFormsForDashboardStats(
          candidates.map((c) => c.id),
        )
      ).map((f) => f.id),
    );
    const createdOn = (rows: Array<{ id: string; createdAt: Date }>) =>
      rows.map(
        (r): CardItem => ({
          id: r.id,
          intervals: [toInterval(r.createdAt, r.createdAt)],
        }),
      );
    const cards = {
      received: createdOn(candidates.filter((c) => withForm.has(c.id))),
      employees: createdOn(employeeRows),
    };
    return this.cardIdsOnDay(cards, card, dayKey);
  }

  /** HRBP Head scope (narrowed to the selected division / sub-division): its
   *  candidates and employees. */
  private async loadHrbpHeadScope(
    userId: string,
    query: Pick<ScopedDashboardStatsQuery, "divisionCode" | "subdivisionCode">,
  ) {
    const scope =
      await this.hrbpHeadRepository.getDivisionAndSubDivisionCodesByUserId(
        userId,
      );
    const divisions = await this.getDivisionOptions(
      scope.productCodes,
      scope.lobCodes,
    );
    const { productCodes, lobCodes } = this.narrowScope(scope, divisions, query);
    const [candidates, employeeRows] = await Promise.all([
      this.hrbpHeadRepository.getCandidatesForDashboardStats(
        productCodes,
        lobCodes,
      ),
      this.hrbpHeadRepository.getEmployeesForDashboardStats(
        productCodes,
        lobCodes,
      ),
    ]);
    return { candidates, employeeRows, divisions };
  }

  /** The user's divisions with the sub-divisions they cover (filter options). */
  private async getDivisionOptions(productCodes: string[], lobCodes: string[]) {
    const all = await this.divisionsRepository.getDivisionsWithSubdivisions();
    return all
      .filter((d) => productCodes.includes(d.productCode))
      .map((d) => ({
        code: d.productCode,
        name: d.companyName,
        subDivisions: d.subDivisions
          .filter((s) => lobCodes.includes(s.lobCode))
          .map((s) => ({ code: s.lobCode, name: s.lobName })),
      }));
  }

  /**
   * Narrows the user's scope to the selected division / sub-division. With no
   * selection the scope is returned unchanged. Codes outside the scope are
   * refused, so the filter can never widen what the user sees.
   */
  private narrowScope(
    scope: { productCodes: string[]; lobCodes: string[] },
    divisions: Awaited<ReturnType<typeof this.getDivisionOptions>>,
    query: ScopedDashboardStatsQuery,
  ) {
    if (!query.divisionCode && !query.subdivisionCode) return scope;
    const selected = query.divisionCode
      ? divisions.filter((d) => d.code === query.divisionCode)
      : divisions;
    if (query.divisionCode && selected.length === 0) {
      throw new ErrorHandler("Division is not in your scope", 403);
    }
    const subDivisions = selected.flatMap((d) =>
      d.subDivisions.map((s) => ({ ...s, divisionCode: d.code })),
    );
    if (query.subdivisionCode) {
      const sub = subDivisions.find((s) => s.code === query.subdivisionCode);
      if (!sub) {
        throw new ErrorHandler("Sub-division is not in your scope", 403);
      }
      return { productCodes: [sub.divisionCode], lobCodes: [sub.code] };
    }
    return {
      productCodes: selected.map((d) => d.code),
      lobCodes: subDivisions.map((s) => s.code),
    };
  }

  /**
   * HRBP cards per day / month / year (same scope as the HRBP dashboard):
   *  - activeEmployees: employees active on that day (added → last working day);
   *  - openOnboarding: candidates in progress on that day;
   *  - probation: employees whose probation ends that day
   *    (commencement date + probation period in days);
   *  - offers: signed offer letters created that day (latest per candidate);
   *  - pendingReviews / pendingPips / pendingConfirmations: requests still
   *    pending now, by the day they were created.
   */
  async getHrbpDashboardStats(userId: string, query: ScopedDashboardStatsQuery) {
    const { dayKey, yearKey, todayKey } = this.resolvePeriod(query);
    const { cards, divisions } = await this.buildHrbpCards(userId, query);
    const intervalsOf = (card: keyof typeof cards) =>
      cards[card].map((item) => item.intervals);

    return {
      divisions,
      ...buildPeriodStats(
        {
          activeEmployees: intervalsOf("activeEmployees"),
          openOnboarding: intervalsOf("openOnboarding"),
          probation: intervalsOf("probation"),
          offers: intervalsOf("offers"),
          pendingReviews: intervalsOf("pendingReviews"),
          pendingPips: intervalsOf("pendingPips"),
          pendingConfirmations: intervalsOf("pendingConfirmations"),
        },
        dayKey,
        yearKey,
        todayKey,
      ),
      lastUpdated: new Date().toISOString(),
    };
  }

  /** Records behind one HRBP card on a day (employee ids for the employee cards,
   *  candidate ids for the others — the two ids are the same person's). */
  async getHrbpCardIds(
    userId: string,
    card: string,
    dayKey: string,
    scope: Pick<ScopedDashboardStatsQuery, "divisionCode" | "subdivisionCode">,
  ) {
    const { cards } = await this.buildHrbpCards(userId, scope);
    return this.cardIdsOnDay(cards, card, dayKey);
  }

  /** Every HRBP card as record id + the days it counts on. */
  private async buildHrbpCards(
    userId: string,
    query: ScopedDashboardStatsQuery,
  ) {
    const scope =
      await this.hrbpRepository.getDivisionAndSubDivisionCodesByUserId(userId);
    const divisions = await this.getDivisionOptions(
      scope.productCodes,
      scope.lobCodes,
    );
    const { productCodes, lobCodes } = this.narrowScope(scope, divisions, query);
    const [candidates, employeeRows, reviews, pips, confirmations] =
      await Promise.all([
        this.hrbpRepository.getCandidatesForDashboardStats(
          productCodes,
          lobCodes,
        ),
        this.hrbpRepository.getEmployeesForDashboardStats(
          productCodes,
          lobCodes,
        ),
        this.approvalRepository.findPendingReviews(userId, Role.HRBP),
        this.approvalRepository.findPendingPIPs(userId, Role.HRBP),
        this.approvalRepository.findPendingConfirmations(userId, Role.HRBP),
      ]);
    const candidateIds = candidates.map((c) => c.id);
    const [{ forms, historyByForm }, offerLetters] = await Promise.all([
      this.loadFormsAndHistory(candidateIds),
      this.hrbpRepository.getSignedOfferLettersForDashboardStats(candidateIds),
    ]);
    const contractApprovedAt =
      await this.getContractApprovedAtForUnfinishedFinalStep(
        forms,
        historyByForm,
      );
    const formById = new Map(forms.map((f) => [f.id, f]));

    const openOnboarding: CardItem[] = [];
    for (const c of candidates) {
      const form = formById.get(c.id);
      if (!form) continue;
      const progress = this.buildInProgressInterval(
        form,
        historyByForm.get(form.id) ?? [],
        c.createdAt,
        contractApprovedAt.get(form.id),
      );
      if (progress) openOnboarding.push({ id: c.id, intervals: [progress] });
    }

    const probation: CardItem[] = [];
    for (const e of employeeRows) {
      const days = parseInt(e.probationPeriod || "0", 10);
      if (!e.commencementDate || !(days > 0)) continue;
      const end = new Date(e.commencementDate);
      end.setDate(end.getDate() + days);
      probation.push({ id: e.id, intervals: [toInterval(end, end)] });
    }

    // Latest signed offer letter per candidate (rows come newest first).
    const offerDayByCandidate = new Map<string, Date>();
    for (const o of offerLetters) {
      if (o.candidateId && !offerDayByCandidate.has(o.candidateId)) {
        offerDayByCandidate.set(o.candidateId, o.uploadedAt);
      }
    }
    const offers: CardItem[] = [...offerDayByCandidate.entries()].map(
      ([id, d]) => ({ id, intervals: [toInterval(d, d)] }),
    );

    // The approval lists are scoped by the user's sub-divisions; when a
    // division / sub-division is picked, keep only that scope's employees.
    const narrowed = !!(query.divisionCode || query.subdivisionCode);
    const inScope = new Set(employeeRows.map((e) => e.id));
    const createdDays = (
      rows: Array<{
        id: string;
        createdAt: Date;
        employee?: { id?: string } | null;
      }>,
    ): CardItem[] =>
      rows
        .filter((r) => !narrowed || inScope.has(r.employee?.id ?? ""))
        .map((r) => ({
          // Request id — what the approval lists filter by.
          id: r.id,
          intervals: [toInterval(r.createdAt, r.createdAt)],
        }));

    return {
      divisions,
      cards: {
        activeEmployees: employeeRows.map((e): CardItem => ({
          id: e.id,
          intervals: [this.buildActiveInterval(e)],
        })),
        openOnboarding,
        probation,
        offers,
        pendingReviews: createdDays(reviews),
        pendingPips: createdDays(pips),
        pendingConfirmations: createdDays(confirmations),
      },
    };
  }

  /**
   * HR Manager cards per day / month / year (HR Manager sees every division):
   * pending reviews / PIPs / confirmations still pending now, by the day they
   * were created.
   */
  async getHrManagerDashboardStats(
    userId: string,
    query: DivisionDashboardStatsQuery,
  ) {
    const { dayKey, yearKey, todayKey } = this.resolvePeriod(query);
    const cards = await this.buildHrManagerCards(userId);
    const intervalsOf = (card: keyof typeof cards) =>
      cards[card].map((item) => item.intervals);

    return {
      ...buildPeriodStats(
        {
          pendingReviews: intervalsOf("pendingReviews"),
          pendingPips: intervalsOf("pendingPips"),
          pendingConfirmations: intervalsOf("pendingConfirmations"),
        },
        dayKey,
        yearKey,
        todayKey,
      ),
      lastUpdated: new Date().toISOString(),
    };
  }

  /** Requests behind one HR Manager card on a day (review / PIP / confirmation ids). */
  async getHrManagerCardIds(userId: string, card: string, dayKey: string) {
    const cards = await this.buildHrManagerCards(userId);
    return this.cardIdsOnDay(cards, card, dayKey);
  }

  /** Every HR Manager card as request id + the day it was created. */
  private async buildHrManagerCards(userId: string) {
    const [reviews, pips, confirmations] = await Promise.all([
      this.approvalRepository.findPendingReviews(userId, Role.HR_MANAGER),
      this.approvalRepository.findPendingPIPs(userId, Role.HR_MANAGER),
      this.approvalRepository.findPendingConfirmations(userId, Role.HR_MANAGER),
    ]);

    const createdDays = (rows: Array<{ id: string; createdAt: Date }>) =>
      rows.map(
        (r): CardItem => ({
          id: r.id,
          intervals: [toInterval(r.createdAt, r.createdAt)],
        }),
      );

    return {
      pendingReviews: createdDays(reviews),
      pendingPips: createdDays(pips),
      pendingConfirmations: createdDays(confirmations),
    };
  }

  /**
   * POEA Visa Processor cards per day / month / year: EXPAT candidates with entry
   * type POEA (same as the POEA summary).
   */
  async getPoeaDashboardStats(query: DivisionDashboardStatsQuery) {
    return this.buildClearanceRoleStats(
      Role.POEA_VISA_PROCESSOR,
      ["POEA"],
      query,
    );
  }

  /**
   * Visa Reviewer cards per day / month / year: EXPAT candidates with entry type
   * LE or Entry Visa (same as the Visa Reviewer summary).
   */
  async getVisaReviewerDashboardStats(query: DivisionDashboardStatsQuery) {
    return this.buildClearanceRoleStats(
      Role.VISA_REVIEWER,
      ["LE", "ENTRY_VISA"],
      query,
    );
  }

  /** Candidates behind one Visa Reviewer card on a day. */
  async getVisaReviewerCardIds(card: string, dayKey: string) {
    const cards = await this.buildClearanceRoleCards(Role.VISA_REVIEWER, [
      "LE",
      "ENTRY_VISA",
    ]);
    return this.cardIdsOnDay(cards, card, dayKey);
  }

  /**
   * Cards for a visa role whose Pending needs police clearance:
   *  - received: candidates created that day;
   *  - pending: waiting at the role's step on that day, counted only once the
   *    police clearance (own + every dependant's) was approved — the live card
   *    only counts cleared candidates;
   *  - approved / reverted: forms the role approved / returned that day.
   */
  private async buildClearanceRoleStats(
    role: string,
    entryTypes: string[],
    query: DivisionDashboardStatsQuery,
  ) {
    const { dayKey, yearKey, todayKey } = this.resolvePeriod(query);
    const cards = await this.buildClearanceRoleCards(role, entryTypes);
    const intervalsOf = (card: keyof typeof cards) =>
      cards[card].map((item) => item.intervals);

    return {
      ...buildPeriodStats(
        {
          received: intervalsOf("received"),
          pending: intervalsOf("pending"),
          approved: intervalsOf("approved"),
          reverted: intervalsOf("reverted"),
        },
        dayKey,
        yearKey,
        todayKey,
      ),
      lastUpdated: new Date().toISOString(),
    };
  }

  /** Candidates behind one POEA card on a day — the same records
   *  `getPoeaDashboardStats` counts. */
  async getPoeaCardCandidateIds(card: string, dayKey: string) {
    const cards = await this.buildClearanceRoleCards(
      Role.POEA_VISA_PROCESSOR,
      ["POEA"],
    );
    return this.cardIdsOnDay(cards, card, dayKey);
  }

  /** Total / Pending / Approved / Reverted of a clearance role as candidate id +
   *  the days it counts on. */
  private async buildClearanceRoleCards(role: string, entryTypes: string[]) {
    const expatForms =
      await this.workflowRepository.getFormsByCandidateType("EXPAT");
    // POEA's list only shows candidates who have reached its step.
    const reached =
      role === Role.POEA_VISA_PROCESSOR
        ? new Set(
            await this.workflowRepository.getFormsAtOrPassedOrReturnedStepByRole(
              role,
              "EXPAT",
            ),
          )
        : null;
    const candidates = (
      await this.candidateRepository.getCandidatesCreatedAtByIds(
        expatForms.map((f) => f.id),
      )
    ).filter(
      (c) =>
        !!c.entryType &&
        entryTypes.includes(c.entryType) &&
        (!reached || reached.has(c.id)),
    );
    const ids = candidates.map((c) => c.id);
    const [{ forms, historyByForm }, clearedIds, clearedAt] = await Promise.all([
      this.loadFormsAndHistory(ids),
      this.candidateRepository.getCandidateIdsWithApprovedPoliceClearance(ids),
      this.getPoliceClearanceCompletedAt(ids),
    ]);
    const cleared = new Set(clearedIds);
    const formById = new Map(forms.map((f) => [f.id, f]));

    const received: CardItem[] = [];
    const pending: CardItem[] = [];
    const approved: CardItem[] = [];
    const reverted: CardItem[] = [];
    const byRole = (action: ApprovalAction) => (tx: HistoryTx) =>
      tx.role === role && tx.action === action;

    for (const c of candidates) {
      const id = c.id;
      received.push({ id, intervals: [toInterval(c.createdAt, c.createdAt)] });
      const form = formById.get(c.id);
      if (!form) continue;
      const txs = historyByForm.get(form.id) ?? [];
      const step = form.workflow.steps.find((s) => s.role === role)?.stepOrder;
      if (step !== undefined && cleared.has(c.id)) {
        const from = clearedAt.get(c.id);
        const fromKey = from ? toInterval(from, from).start : null;
        pending.push({
          id,
          intervals: buildAtStepIntervals(txs, step, form)
            .map((i) => (fromKey && fromKey > i.start ? { ...i, start: fromKey } : i))
            .filter((i) => i.start <= i.end),
        });
      }
      approved.push({
        id,
        intervals: eventDays(txs, byRole(ApprovalAction.APPROVED)),
      });
      reverted.push({
        id,
        intervals: eventDays(txs, byRole(ApprovalAction.RETURNED)),
      });
    }

    return { received, pending, approved, reverted };
  }

  /**
   * Visa Team cards per day / month / year, over EXPAT candidates with entry type
   * LE, Entry Visa or POEA (same set as the Visa Team summary):
   *  - received: candidates created that day;
   *  - pending: waiting at the Visa Team step on that day. As on the live card, a
   *    form counts until the Visa Team approves it, even if its status is already
   *    APPROVED; rejected / cancelled forms do not count;
   *  - approved / reverted: forms the Visa Team approved / returned that day;
   *  - leWorkorder: LE batches created that day.
   */
  async getVisaTeamDashboardStats(query: DivisionDashboardStatsQuery) {
    const { dayKey, yearKey, todayKey } = this.resolvePeriod(query);
    const cards = await this.buildVisaTeamCards();
    const intervalsOf = (card: keyof typeof cards) =>
      cards[card].map((item) => item.intervals);

    return {
      ...buildPeriodStats(
        {
          received: intervalsOf("received"),
          pending: intervalsOf("pending"),
          approved: intervalsOf("approved"),
          reverted: intervalsOf("reverted"),
          leWorkorder: intervalsOf("leWorkorder"),
        },
        dayKey,
        yearKey,
        todayKey,
      ),
      lastUpdated: new Date().toISOString(),
    };
  }

  /** Records behind one Visa Team card on a day (candidate ids; batch ids for
   *  LE Workorder). */
  async getVisaTeamCardIds(card: string, dayKey: string) {
    const cards = await this.buildVisaTeamCards();
    return this.cardIdsOnDay(cards, card, dayKey);
  }

  /** Every Visa Team card as record id + the days it counts on. */
  private async buildVisaTeamCards() {
    const role = Role.VISA_TEAM;
    const expatForms =
      await this.workflowRepository.getFormsByCandidateType("EXPAT");
    const [allCandidates, batches] = await Promise.all([
      this.candidateRepository.getCandidatesCreatedAtByIds(
        expatForms.map((f) => f.id),
      ),
      this.leWorkOrderRepository.getLeBatchesForDashboardStats(),
    ]);
    const candidates = allCandidates.filter(
      (c) =>
        c.entryType === "LE" ||
        c.entryType === "ENTRY_VISA" ||
        c.entryType === "POEA",
    );
    const { forms, historyByForm } = await this.loadFormsAndHistory(
      candidates.map((c) => c.id),
    );
    const formById = new Map(forms.map((f) => [f.id, f]));

    const received: CardItem[] = [];
    const pending: CardItem[] = [];
    const approved: CardItem[] = [];
    const reverted: CardItem[] = [];
    const byRole = (action: ApprovalAction) => (tx: HistoryTx) =>
      tx.role === role && tx.action === action;

    for (const c of candidates) {
      const id = c.id;
      received.push({ id, intervals: [toInterval(c.createdAt, c.createdAt)] });
      const form = formById.get(c.id);
      if (!form) continue;
      const txs = historyByForm.get(form.id) ?? [];
      const step = form.workflow.steps.find((s) => s.role === role)?.stepOrder;
      if (step !== undefined) {
        const approvedByRole = txs.some(byRole(ApprovalAction.APPROVED));
        const status = approvedByRole
          ? OnboardingStatus.APPROVED
          : form.status === OnboardingStatus.APPROVED
            ? OnboardingStatus.IN_PROGRESS
            : form.status;
        pending.push({
          id,
          intervals: buildAtStepIntervals(txs, step, { ...form, status }),
        });
      }
      approved.push({
        id,
        intervals: eventDays(txs, byRole(ApprovalAction.APPROVED)),
      });
      reverted.push({
        id,
        intervals: eventDays(txs, byRole(ApprovalAction.RETURNED)),
      });
    }

    return {
      received,
      pending,
      approved,
      reverted,
      leWorkorder: batches.map(
        (b): CardItem => ({
          id: b.id,
          intervals: [toInterval(b.createdAt, b.createdAt)],
        }),
      ),
    };
  }


  /**
   * When each candidate's police clearance became complete: the first approval
   * of their own clearance and of every dependant's, whichever came last.
   * Missing approval times leave the candidate out (treated as cleared all along).
   */
  private async getPoliceClearanceCompletedAt(candidateIds: string[]) {
    const { own, dependants, dependantDocs } =
      await this.candidateRepository.getPoliceClearanceApprovalsByCandidateIds(
        candidateIds,
      );
    const firstApproval = new Map<string, Date | null>();
    const note = (key: string, at: Date | null) => {
      const prev = firstApproval.get(key);
      if (prev === null) return;
      if (at === null) firstApproval.set(key, null);
      else if (prev === undefined || at < prev) firstApproval.set(key, at);
    };
    for (const d of own) if (d.candidateId) note(`c:${d.candidateId}`, d.approvedAt);
    for (const d of dependantDocs) {
      if (d.visaImmigrationId) note(`v:${d.visaImmigrationId}`, d.approvedAt);
    }

    const result = new Map<string, Date>();
    for (const id of candidateIds) {
      const keys = [
        `c:${id}`,
        ...dependants.filter((d) => d.candidateId === id).map((d) => `v:${d.id}`),
      ];
      const times = keys.map((k) => firstApproval.get(k));
      if (times.some((t) => !t)) continue;
      result.set(
        id,
        (times as Date[]).reduce((a, b) => (a > b ? a : b)),
      );
    }
    return result;
  }

  /**
   * HR Ops cards per day / month / year (HR Ops sees every division):
   *  - pendingReviews: reviews still pending now, by the day they were created;
   *  - employees: employee records created that day.
   */
  async getHrOpsDashboardStats(
    userId: string,
    query: DivisionDashboardStatsQuery,
  ) {
    const { dayKey, yearKey, todayKey } = this.resolvePeriod(query);
    const cards = await this.buildHrOpsCards(userId);

    return {
      ...buildPeriodStats(
        {
          pendingReviews: cards.pendingReviews.map((item) => item.intervals),
          employees: cards.employees.map((item) => item.intervals),
        },
        dayKey,
        yearKey,
        todayKey,
      ),
      lastUpdated: new Date().toISOString(),
    };
  }

  /** Records behind one HR Ops card on a day (review ids / employee ids). */
  async getHrOpsCardIds(userId: string, card: string, dayKey: string) {
    const cards = await this.buildHrOpsCards(userId);
    return this.cardIdsOnDay(cards, card, dayKey);
  }

  /** HR Ops cards as record id + the day it was created. */
  private async buildHrOpsCards(userId: string) {
    const [reviews, employees] = await Promise.all([
      this.approvalRepository.findPendingReviews(userId, Role.HR_OPS),
      this.candidateRepository.getAllEmployeesForDashboardStats(),
    ]);
    const createdDays = (rows: Array<{ id: string; createdAt: Date }>) =>
      rows.map(
        (r): CardItem => ({
          id: r.id,
          intervals: [toInterval(r.createdAt, r.createdAt)],
        }),
      );
    return {
      pendingReviews: createdDays(reviews),
      employees: createdDays(employees),
    };
  }

  /**
   * Executive dashboard cards per day / month / year, for the user's own role.
   * All Candidates goes by created date. Senior Manager HR only counts candidates
   * who have reached their step (they must not see earlier ones); roles with no
   * workflow step count every form.
   *  - received: candidates created that day;
   *  - pending: waiting at the role's step on that day;
   *  - approved / reverted: forms the role approved / returned that day.
   */
  async getExecutiveDashboardStats(
    role: string,
    query: DivisionDashboardStatsQuery,
  ) {
    return this.buildRoleCardStats(
      role,
      await this.getExecutiveFormIds(role),
      query,
    );
  }

  private async getExecutiveFormIds(role: string): Promise<string[]> {
    return role === Role.SENIOR_MANAGER_HR
      ? this.workflowRepository.getFormsAtOrPassedOrReturnedStepByRole(role)
      : this.workflowRepository.getAllActiveFormIds();
  }

  /** Candidates behind one executive card on a day — the same records
   *  `getExecutiveDashboardStats` counts. */
  async getExecutiveCardCandidateIds(role: string, card: string, dayKey: string) {
    const formIds = await this.getExecutiveFormIds(role);
    const cards = await this.buildRoleCards(role, formIds);
    return this.cardIdsOnDay(cards, card, dayKey);
  }

  /**
   * Onboarding Reviewer / Approver cards per day / month / year, over LOCAL
   * candidates who have reached the role's step: Total Applications goes by their
   * created date, and candidates at an earlier step are not counted.
   */
  async getOnboardingRoleDashboardStats(
    role: string,
    query: DivisionDashboardStatsQuery,
  ) {
    return this.buildRoleCardStats(
      role,
      await this.workflowRepository.getFormsAtOrPassedOrReturnedStepByRole(
        role,
        "LOCAL",
      ),
      query,
    );
  }

  /** Candidates behind one Onboarding Reviewer / Approver card on a day. */
  async getOnboardingRoleCardCandidateIds(
    role: string,
    card: string,
    dayKey: string,
  ) {
    const cards = await this.buildRoleCards(
      role,
      await this.workflowRepository.getFormsAtOrPassedOrReturnedStepByRole(
        role,
        "LOCAL",
      ),
    );
    return this.cardIdsOnDay(cards, card, dayKey);
  }

  /**
   * Visa Team Head cards per day / month / year: EXPAT candidates with entry type
   * LE, Entry Visa or POEA (same as the summary), plus LE batches created that day.
   */
  async getVisaTeamHeadDashboardStats(query: DivisionDashboardStatsQuery) {
    const { formIds, batches } = await this.loadVisaTeamHeadScope();
    return this.buildRoleCardStats(Role.VISA_TEAM_HEAD, formIds, query, {
      leWorkorder: batches.map((b) => [toInterval(b.createdAt, b.createdAt)]),
    });
  }

  /** Records behind one Visa Team / Visa Team Head card on a day (candidate
   *  ids; batch ids for LE Workorder). Other roles have no such cards. */
  async getVisaRoleCardIds(role: string, card: string, dayKey: string) {
    if (role === Role.VISA_TEAM) return this.getVisaTeamCardIds(card, dayKey);
    if (role !== Role.VISA_TEAM_HEAD) return undefined;
    const { formIds, batches } = await this.loadVisaTeamHeadScope();
    const cards = {
      ...(await this.buildRoleCards(Role.VISA_TEAM_HEAD, formIds)),
      leWorkorder: batches.map(
        (b): CardItem => ({
          id: b.id,
          intervals: [toInterval(b.createdAt, b.createdAt)],
        }),
      ),
    };
    return this.cardIdsOnDay(cards, card, dayKey);
  }

  /** Visa Team Head scope: LE / Entry Visa / POEA candidates and all LE batches. */
  private async loadVisaTeamHeadScope() {
    const expatForms =
      await this.workflowRepository.getFormsByCandidateType("EXPAT");
    const [candidates, batches] = await Promise.all([
      this.candidateRepository.getCandidatesCreatedAtByIds(
        expatForms.map((f) => f.id),
      ),
      this.leWorkOrderRepository.getLeBatchesForDashboardStats(),
    ]);
    const formIds = candidates
      .filter(
        (c) =>
          c.entryType === "LE" ||
          c.entryType === "ENTRY_VISA" ||
          c.entryType === "POEA",
      )
      .map((c) => c.id);
    return { formIds, batches };
  }

  /** Visa Approver cards per day / month / year, over all EXPAT candidates. */
  async getVisaApproverDashboardStats(query: DivisionDashboardStatsQuery) {
    const expatForms =
      await this.workflowRepository.getFormsByCandidateType("EXPAT");
    return this.buildRoleCardStats(
      Role.VISA_APPROVER,
      expatForms.map((f) => f.id),
      query,
    );
  }

  /** Candidates behind one Visa Approver card on a day. */
  async getVisaApproverCardIds(card: string, dayKey: string) {
    const expatForms =
      await this.workflowRepository.getFormsByCandidateType("EXPAT");
    const cards = await this.buildRoleCards(
      Role.VISA_APPROVER,
      expatForms.map((f) => f.id),
    );
    return this.cardIdsOnDay(cards, card, dayKey);
  }

  /**
   * Total / Pending / Approved / Reverted cards for a workflow role over the
   * given forms:
   *  - received: candidates created that day;
   *  - pending: waiting at the role's step on that day;
   *  - approved / reverted: forms the role approved / returned that day.
   */
  private async buildRoleCardStats(
    role: string,
    formIds: string[],
    query: DivisionDashboardStatsQuery,
    extraMetrics: Record<string, DayInterval[][]> = {},
  ) {
    const { dayKey, yearKey, todayKey } = this.resolvePeriod(query);
    const cards = await this.buildRoleCards(role, formIds);
    const intervalsOf = (card: keyof typeof cards) =>
      cards[card].map((item) => item.intervals);

    return {
      ...buildPeriodStats(
        {
          received: intervalsOf("received"),
          pending: intervalsOf("pending"),
          approved: intervalsOf("approved"),
          reverted: intervalsOf("reverted"),
          ...extraMetrics,
        },
        dayKey,
        yearKey,
        todayKey,
      ),
      lastUpdated: new Date().toISOString(),
    };
  }

  /** Total / Pending / Approved / Reverted as candidate id + the days it counts on. */
  private async buildRoleCards(role: string, formIds: string[]) {
    const candidates =
      await this.candidateRepository.getCandidatesCreatedAtByIds(formIds);
    const { forms, historyByForm } = await this.loadFormsAndHistory(
      candidates.map((c) => c.id),
    );
    const formById = new Map(forms.map((f) => [f.id, f]));

    const received: CardItem[] = [];
    const pending: CardItem[] = [];
    const approved: CardItem[] = [];
    const reverted: CardItem[] = [];
    const byRole = (action: ApprovalAction) => (tx: HistoryTx) =>
      tx.role === role && tx.action === action;

    for (const c of candidates) {
      const id = c.id;
      received.push({ id, intervals: [toInterval(c.createdAt, c.createdAt)] });
      const form = formById.get(c.id);
      if (!form) continue;
      const txs = historyByForm.get(form.id) ?? [];
      const step = form.workflow.steps.find((s) => s.role === role)?.stepOrder;
      if (step !== undefined) {
        pending.push({ id, intervals: buildAtStepIntervals(txs, step, form) });
      }
      approved.push({
        id,
        intervals: eventDays(txs, byRole(ApprovalAction.APPROVED)),
      });
      reverted.push({
        id,
        intervals: eventDays(txs, byRole(ApprovalAction.RETURNED)),
      });
    }

    return { received, pending, approved, reverted };
  }

  /**
   * Days the candidate was rejected. Some paths (e.g. an HCU result) mark the
   * form REJECTED without a transaction; for those the last recorded action is
   * the closest known date.
   */
  private buildRejectedDays(form: StatsForm, txs: HistoryTx[]): DayInterval[] {
    const days = eventDays(txs, (tx) => tx.action === ApprovalAction.REJECTED);
    if (days.length > 0 || form.status !== OnboardingStatus.REJECTED) return days;
    const actions = txs.filter((tx) => tx.action !== ApprovalAction.PENDING);
    if (actions.length === 0) return days;
    const last = actions[actions.length - 1].actedAt;
    return [toInterval(last, last)];
  }

  private resolvePeriod(query: DivisionDashboardStatsQuery) {
    const todayKey = toDayKey(new Date());
    const dayKey = query.date ?? todayKey;
    const yearKey = query.year ?? toYearKey(todayKey);
    if (dayKey > todayKey) {
      throw new ErrorHandler("Date cannot be in the future", 400);
    }
    return { dayKey, yearKey, todayKey };
  }

  /** Candidates in the user's division scope, their forms and full history. */
  private async loadScope(
    userId: string,
    query: ScopedDashboardStatsQuery = {},
  ) {
    const scope =
      await this.divisionsRepository.getDivisionAndSubDivisionCodesByUserId(
        userId,
      );
    const divisions = await this.getDivisionOptions(
      scope.productCodes,
      scope.lobCodes,
    );
    const { productCodes, lobCodes } = this.narrowScope(scope, divisions, query);
    const candidates =
      await this.candidateRepository.getCandidatesForDashboardStats(
        productCodes,
        lobCodes,
      );
    const { forms, historyByForm } = await this.loadFormsAndHistory(
      candidates.map((c) => c.id),
    );
    return { candidates, forms, historyByForm, divisions };
  }

  /** Onboarding forms (form id == candidate id) and their transaction history. */
  private async loadFormsAndHistory(ids: string[]) {
    const [forms, history] = await Promise.all([
      this.workflowRepository.getFormsForDashboardStats(ids),
      this.workflowRepository.getTransactionHistoryForDashboardStats(ids),
    ]);

    const historyByForm = new Map<string, HistoryTx[]>();
    for (const tx of history) {
      const list = historyByForm.get(tx.formId) ?? [];
      list.push(tx);
      historyByForm.set(tx.formId, list);
    }
    return { forms, historyByForm };
  }
}
