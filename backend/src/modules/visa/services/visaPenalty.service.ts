import ErrorHandler from "../../../middlewares/errorHandler.middleware";
import { VisaPenalty } from "../../../../prisma/generated/prisma/client";
import { VisaPenaltyRepository } from "../repository/visaPenalty.repository";
import { RvRequestRepository } from "../repository/rvRequest.repository";
import { getDivisionAndSubdivisionNameMaps } from "../../../utils/division-subdivision.helper";
import {
  evaluateVisaPenalty,
  isSameDay,
  penaltyDeadline,
  recordArrivalDate,
  VisaPenaltyTypeValue,
} from "../utils/visaPenaltyRules";
import { isBalancePeriodEmployeeActive } from "../utils/balancePeriod";
import {
  ListVisaPenaltiesQuery,
  ManualVisaPenaltyInput,
  SetBalancePeriodDieSubmissionDateInput,
  SetDieSubmissionDateInput,
  UpdateVisaPenaltyInput,
  WaiveVisaPenaltyInput,
} from "../validators/visaPenalty.schema";
import { Logger } from "../../../utils/logger";

const logger = Logger.getInstance();

type PenaltyPerson = NonNullable<
  Awaited<ReturnType<VisaPenaltyRepository["findVisaImmigrationForPenalty"]>>
>;

/** What a Super Admin may supply when adding a penalty by hand. */
interface ManualPenaltyOptions {
  penaltyType: VisaPenaltyTypeValue;
  arrivalDate?: Date;
  rvExpiryDate?: Date;
}

type PenaltyCalculation = Awaited<ReturnType<VisaPenaltyService["calculate"]>>;

const formatDay = (d: Date) =>
  d.toLocaleDateString("en-GB", { day: "2-digit", month: "short", year: "numeric", timeZone: "Asia/Colombo" });

export class VisaPenaltyService {
  private repository = new VisaPenaltyRepository();
  private rvRequestRepository = new RvRequestRepository();

  /**
   * Gathers one person's dates for the current cycle and runs the rules.
   * Overdue days are counted to the DIE submission date, or to the passport
   * submission (acknowledgement) date while there is no DIE date yet.
   * A manual add fixes the penalty type and may fill an arrival date (RV) or
   * RV expiry (RRV) the record doesn't have; the record always wins.
   */
  private async calculate(vi: PenaltyPerson, passportDieSubmissionDate: Date | null, manual?: ManualPenaltyOptions) {
    const isSelf = vi.relationWithCandidate === "SELF";
    const recordArrival = recordArrivalDate(vi, vi.employee?.arrivalDateTime ?? null);
    const penaltyType =
      manual?.penaltyType ??
      (await this.resolvePenaltyType(vi.employeeId, isSelf, vi.residenceVisaApplicationType));
    if (penaltyType === "BALANCE_PERIOD") {
      return this.calculateBalancePeriod(vi, passportDieSubmissionDate, manual?.rvExpiryDate);
    }

    // On renewal submission the employee's current RV is archived and its
    // expiry cleared, so the expiring RV is the latest archived one, and the
    // renewal cycle starts when it was archived. A manual add may also use the
    // employee's current RV, for renewals the system didn't run.
    const archivedRv = penaltyType === "RRV" ? vi.previousResidenceVisas[0] : undefined;
    const recordRvExpiryDate =
      penaltyType === "RRV"
        ? (archivedRv?.expiryDate ?? (isSelf && !manual ? null : vi.residenceVisaExpiryDate))
        : null;

    const arrivalDate = recordArrival ?? manual?.arrivalDate ?? null;
    const currentRvExpiryDate =
      penaltyType === "RRV" ? (recordRvExpiryDate ?? manual?.rvExpiryDate ?? null) : null;

    const passportAcknowledgementDate =
      await this.repository.findFirstPassportAcknowledgementDate(
        vi.employeeId,
        isSelf ? null : vi.id,
        archivedRv?.createdAt ?? null,
      );

    const countToDate = passportDieSubmissionDate ?? passportAcknowledgementDate;
    const result = countToDate
      ? evaluateVisaPenalty({
          penaltyType,
          arrivalDate,
          passportAcknowledgementDate,
          passportDieSubmissionDate: countToDate,
          currentRvExpiryDate,
        })
      : null;

    return {
      penaltyType,
      arrivalDate,
      currentRvExpiryDate,
      recordArrivalDate: recordArrival,
      recordRvExpiryDate,
      passportAcknowledgementDate,
      result,
      // Keep only this type's inputs: RV → arrival, RRV → expiring RV's expiry
      snapshot: result && {
        arrivalDate: penaltyType === "RV" ? arrivalDate : null,
        passportAcknowledgementDate,
        passportDieSubmissionDate,
        visaExpiryDate: penaltyType === "RRV" ? result.visaExpiryDate : null,
        overdueDays: result.overdueDays,
        suggestedWaiverReason: result.suggestedWaiverReason,
      },
    };
  }

  /**
   * Balance period: the deadline is the 6-month RV's expiry, counted to the
   * balance-period DIE submission date, or to the balance-period passport
   * submission date while there is no DIE date yet. While the balance period
   * is pending (REQUIRED) the current RV is the 6-month one; otherwise a
   * manual add has to give its expiry.
   */
  private calculateBalancePeriod(
    vi: PenaltyPerson,
    balancePeriodDieSubmissionDate: Date | null,
    manualRvExpiryDate?: Date,
  ) {
    const penaltyType = "BALANCE_PERIOD" as const;
    const recordRvExpiryDate = vi.balancePeriodStatus === "REQUIRED" ? vi.residenceVisaExpiryDate : null;
    const currentRvExpiryDate = recordRvExpiryDate ?? manualRvExpiryDate ?? null;
    const passportAcknowledgementDate = vi.balancePeriodPassportSubmissionDate;

    const countToDate = balancePeriodDieSubmissionDate ?? passportAcknowledgementDate;
    const result = countToDate
      ? evaluateVisaPenalty({
          penaltyType,
          arrivalDate: null,
          passportAcknowledgementDate,
          passportDieSubmissionDate: countToDate,
          currentRvExpiryDate,
        })
      : null;

    return {
      penaltyType,
      arrivalDate: null,
      currentRvExpiryDate,
      recordArrivalDate: null,
      recordRvExpiryDate,
      passportAcknowledgementDate,
      result,
      snapshot: result && {
        arrivalDate: null,
        passportAcknowledgementDate,
        passportDieSubmissionDate: balancePeriodDieSubmissionDate,
        visaExpiryDate: result.visaExpiryDate,
        overdueDays: result.overdueDays,
        suggestedWaiverReason: result.suggestedWaiverReason,
      },
    };
  }

  /**
   * Penalty engine at the DIE submission. A penalty already created for this
   * cycle at the passport submission (whatever its status) is kept as it is;
   * only the DIE date is recorded on it. Otherwise works out the penalty to the
   * DIE date. Does nothing until the DIE submission date is known.
   */
  async evaluateForVisaImmigration(
    visaImmigrationId: string,
  ): Promise<{ penalty: VisaPenalty | null; warning: string | null }> {
    const vi = await this.repository.findVisaImmigrationForPenalty(visaImmigrationId);
    if (!vi?.passportDieSubmissionDate) return { penalty: null, warning: null };
    return this.applyAtDieSubmission(
      vi,
      await this.calculate(vi, vi.passportDieSubmissionDate),
      vi.passportDieSubmissionDate,
    );
  }

  /** Penalty engine for the balance period at its DIE submission (see evaluateForVisaImmigration). */
  async evaluateBalancePeriodForVisaImmigration(
    visaImmigrationId: string,
  ): Promise<{ penalty: VisaPenalty | null; warning: string | null }> {
    const vi = await this.repository.findVisaImmigrationForPenalty(visaImmigrationId);
    if (!vi?.balancePeriodDieSubmissionDate) return { penalty: null, warning: null };
    return this.applyAtDieSubmission(
      vi,
      this.calculateBalancePeriod(vi, vi.balancePeriodDieSubmissionDate),
      vi.balancePeriodDieSubmissionDate,
    );
  }

  /**
   * Penalty engine at the passport submission: the passport acknowledgement
   * for RV / RRV, the balance-period passport submission date for
   * BALANCE_PERIOD. Works out the penalty to that date and creates / updates /
   * removes the person's penalty row to match. Skipped once the DIE submission
   * date is in, since the DIE submission then decides.
   *
   * Never throws: a failure is logged so the passport submission itself still
   * goes through, and the DIE submission checks the penalty again.
   */
  async evaluateAtPassportSubmission(
    visaImmigrationId: string,
    balancePeriod = false,
  ): Promise<{ penalty: VisaPenalty | null; warning: string | null }> {
    const none = { penalty: null, warning: null };
    try {
      return await this.repository.withPersonLock(visaImmigrationId, async () => {
        const vi = await this.repository.findVisaImmigrationForPenalty(visaImmigrationId);
        if (!vi) return none;
        if (balancePeriod ? vi.balancePeriodDieSubmissionDate : vi.passportDieSubmissionDate) return none;
        const calc = balancePeriod ? this.calculateBalancePeriod(vi, null) : await this.calculate(vi, null);
        return this.applyCalculation(vi, calc);
      });
    } catch (err) {
      logger.error(`Penalty check at passport submission failed for visa immigration ${visaImmigrationId}`, err);
      return none;
    }
  }

  /** evaluateAtPassportSubmission for the employee's own (SELF) visa record. */
  async evaluateEmployeeAtPassportSubmission(
    employeeId: string,
  ): Promise<{ penalty: VisaPenalty | null; warning: string | null }> {
    try {
      const visaImmigrationId = await this.repository.findSelfVisaImmigrationId(employeeId);
      if (!visaImmigrationId) return { penalty: null, warning: null };
      return await this.evaluateAtPassportSubmission(visaImmigrationId);
    } catch (err) {
      logger.error(`Penalty check at passport submission failed for employee ${employeeId}`, err);
      return { penalty: null, warning: null };
    }
  }

  /**
   * DIE submission: keeps a penalty that already exists for the cycle and only
   * records the DIE date on it; otherwise applies the DIE-date calculation.
   */
  private async applyAtDieSubmission(
    vi: PenaltyPerson,
    calc: PenaltyCalculation,
    dieSubmissionDate: Date,
  ): Promise<{ penalty: VisaPenalty | null; warning: string | null }> {
    if (calc.result) {
      const existing = await this.repository.findPenaltyForCycle(
        vi.id,
        calc.penaltyType,
        calc.result.visaExpiryDate,
      );
      if (existing) {
        const penalty = await this.repository.updatePenalty(existing.id, {
          passportDieSubmissionDate: dieSubmissionDate,
        });
        return { penalty, warning: null };
      }
    }
    return this.applyCalculation(vi, calc);
  }

  /**
   * Creates / updates / removes the person's penalty row for the cycle to
   * match a calculation. A billed penalty is never touched. A hand-edited
   * amount is kept. A penalty that drops to zero is removed unless it was
   * already waived or edited; the returned warning says when a row was kept
   * as is.
   */
  private async applyCalculation(
    vi: PenaltyPerson,
    { penaltyType, result, snapshot }: PenaltyCalculation,
  ): Promise<{ penalty: VisaPenalty | null; warning: string | null }> {
    const none = { penalty: null, warning: null };
    if (!result || !snapshot) return none;

    const existing = await this.repository.findPenaltyForCycle(
      vi.id,
      penaltyType,
      result.visaExpiryDate,
    );

    if (existing?.isBilled) {
      return {
        penalty: existing,
        warning: "This penalty has already been billed, so it was not recalculated.",
      };
    }

    if (result.penaltyAmount === 0) {
      if (!existing) return none;
      if (existing.status === "ACTIVE" && !existing.isAmountOverridden) {
        await this.repository.deletePenalty(existing.id);
        return none;
      }
      return {
        penalty: existing,
        warning: `With this date no penalty applies, but the existing penalty was kept because it was ${
          existing.status === "WAIVED" ? "waived" : "edited by hand"
        }. Please review it on the RV Penalties page.`,
      };
    }

    if (existing) {
      const penalty = await this.repository.updatePenalty(existing.id, {
        ...snapshot,
        ...(!existing.isAmountOverridden && { penaltyAmount: result.penaltyAmount }),
      });
      return { penalty, warning: null };
    }

    const penalty = await this.repository.createPenalty({
      ...snapshot,
      visaImmigrationId: vi.id,
      employeeId: vi.employeeId,
      penaltyType,
      penaltyAmount: result.penaltyAmount,
    });
    return { penalty, warning: null };
  }

  /**
   * Record when the passport was submitted to DIE for this person (employee or
   * dependant) and run the penalty engine. The date can only be saved once.
   */
  async setDieSubmissionDate(visaImmigrationId: string, input: SetDieSubmissionDateInput) {
    const vi = await this.repository.findVisaImmigrationForPenalty(visaImmigrationId);
    if (!vi) throw new ErrorHandler("Visa immigration record not found", 404);

    const isSelf = vi.relationWithCandidate === "SELF";
    const inRequestBatch =
      (await this.repository.isInRvRequestBatch(vi.employeeId, isSelf)) &&
      // After an RV extension the employee's old request belongs to the previous cycle
      !(isSelf && (await this.rvRequestRepository.isRenewalAwaitingRvRequest(vi.employeeId)));
    if (!inRequestBatch) {
      throw new ErrorHandler(
        "The DIE submission date can only be added once an RV request batch has been generated.",
        400,
      );
    }

    return this.repository.withPersonLock(visaImmigrationId, async () => {
      const saved = await this.repository.setDieSubmissionDateIfEmpty(
        visaImmigrationId,
        input.passportDieSubmissionDate,
      );
      if (!saved) {
        throw new ErrorHandler(
          "The DIE submission date has already been saved and cannot be changed.",
          409,
        );
      }
      const { penalty, warning } = await this.evaluateForVisaImmigration(visaImmigrationId);
      return {
        id: visaImmigrationId,
        passportDieSubmissionDate: input.passportDieSubmissionDate,
        penalty,
        warning,
      };
    });
  }

  /**
   * Record when the passport was submitted to DIE for the balance period and
   * run the penalty engine. Only while the balance period is pending, after
   * the balance-period passport submission date. Saved once.
   */
  async setBalancePeriodDieSubmissionDate(
    visaImmigrationId: string,
    input: SetBalancePeriodDieSubmissionDateInput,
  ) {
    const vi = await this.repository.findVisaImmigrationForPenalty(visaImmigrationId);
    if (!vi) throw new ErrorHandler("Visa immigration record not found", 404);
    if (!vi.employee || !isBalancePeriodEmployeeActive(vi.employee)) {
      throw new ErrorHandler("This employee is no longer active.", 400);
    }
    if (vi.balancePeriodStatus !== "REQUIRED") {
      throw new ErrorHandler("The balance period is not pending for this person.", 400);
    }
    if (!vi.residenceVisaExpiryDate) {
      throw new ErrorHandler("This person's RV expiry date is not recorded, so the penalty can't be worked out.", 400);
    }
    if (!vi.balancePeriodPassportSubmissionDate) {
      throw new ErrorHandler("Enter the balance period passport submission date first.", 400);
    }
    const dieDate = input.balancePeriodDieSubmissionDate;
    if (dieDate < vi.balancePeriodPassportSubmissionDate && !isSameDay(dieDate, vi.balancePeriodPassportSubmissionDate)) {
      throw new ErrorHandler("The DIE submission date cannot be before the passport submission date.", 400);
    }

    return this.repository.withPersonLock(visaImmigrationId, async () => {
      const saved = await this.repository.setBalancePeriodDieSubmissionDateIfEmpty(visaImmigrationId, dieDate);
      if (!saved) {
        throw new ErrorHandler(
          "The balance period DIE submission date has already been saved and cannot be changed.",
          409,
        );
      }
      const { penalty, warning } = await this.evaluateBalancePeriodForVisaImmigration(visaImmigrationId);
      return {
        id: visaImmigrationId,
        balancePeriodDieSubmissionDate: dieDate,
        penalty,
        warning,
      };
    });
  }

  /** Super Admin: people to pick from when adding a penalty by hand. */
  async searchPeopleForPenalty(search: string) {
    const employees = await this.repository.searchPeopleForPenalty(search);
    return Promise.all(
      employees.map(async (e) => ({
        id: e.id,
        fullName: e.fullName,
        employeeNo: e.employeeNo,
        divisionCode: e.divisionCode,
        subdivisionCode: e.subdivisionCode,
        // Deleted employees aren't returned; resigned / terminated / discontinued can't get a penalty
        isActive: isBalancePeriodEmployeeActive(e),
        people: await Promise.all(
          e.visaImmigration.map(async (vi) => {
            const isSelf = vi.relationWithCandidate === "SELF";
            return {
              visaImmigrationId: vi.id,
              name: vi.passportFullName,
              relationWithCandidate: vi.relationWithCandidate,
              detectedPenaltyType: await this.resolvePenaltyType(e.id, isSelf, vi.residenceVisaApplicationType),
              arrivalDate: recordArrivalDate(vi, e.arrivalDateTime),
              rvExpiryDate: vi.previousResidenceVisas[0]?.expiryDate ?? vi.residenceVisaExpiryDate,
              passportDieSubmissionDate: vi.passportDieSubmissionDate,
              balancePeriodStatus: vi.balancePeriodStatus,
              // While pending, the current RV is the 6-month one
              balancePeriodRvExpiryDate: vi.balancePeriodStatus === "REQUIRED" ? vi.residenceVisaExpiryDate : null,
              balancePeriodDieSubmissionDate: vi.balancePeriodDieSubmissionDate,
            };
          }),
        ),
      })),
    );
  }

  /**
   * Calculates a manual penalty without saving it, and says why it can't be
   * added (DIE date already recorded, a penalty already exists for the cycle,
   * a needed date is missing, or no penalty applies).
   */
  async previewManualPenalty(input: ManualVisaPenaltyInput) {
    const vi = await this.repository.findVisaImmigrationForPenalty(input.visaImmigrationId);
    if (!vi) throw new ErrorHandler("Visa immigration record not found", 404);
    const { calc: _calc, ...preview } = await this.checkManualPenalty(vi, input);
    return preview;
  }

  private async checkManualPenalty(vi: PenaltyPerson, input: ManualVisaPenaltyInput) {
    const calc = await this.calculate(vi, input.passportDieSubmissionDate, input);
    const preview = {
      penaltyType: calc.penaltyType,
      deadline: calc.result?.visaExpiryDate ?? null,
      arrivalDate: calc.arrivalDate,
      rvExpiryDate: calc.currentRvExpiryDate,
      arrivalDateFromRecord: !!calc.recordArrivalDate,
      rvExpiryDateFromRecord: !!calc.recordRvExpiryDate,
      passportAcknowledgementDate: calc.passportAcknowledgementDate,
      overdueDays: calc.result?.overdueDays ?? null,
      penaltyAmount: calc.result?.penaltyAmount ?? null,
      suggestedWaiverReason: calc.result?.suggestedWaiverReason ?? null,
      existingPenaltyId: null as string | null,
      blockedReason: null as string | null,
    };
    const block = (reason: string, existingPenaltyId: string | null = null) => ({
      ...preview,
      blockedReason: reason,
      existingPenaltyId,
      calc,
    });

    if (!vi.employee || !isBalancePeriodEmployeeActive(vi.employee)) {
      return block("This employee is no longer active (deleted, resigned, terminated or discontinued), so a penalty can't be added.");
    }
    const isBalancePeriod = calc.penaltyType === "BALANCE_PERIOD";
    // Only for people marked for the balance period (pending or already stamped)
    if (isBalancePeriod && vi.balancePeriodStatus === "NOT_REQUIRED") {
      return block("This person is not marked for the balance period, so a Balance Period penalty can't be added.");
    }
    const recordedDieDate = isBalancePeriod ? vi.balancePeriodDieSubmissionDate : vi.passportDieSubmissionDate;
    if (recordedDieDate) {
      const latest = await this.repository.findLatestPenaltyForPerson(vi.id, isBalancePeriod);
      return block(
        `A ${isBalancePeriod ? "balance period " : ""}DIE submission date (${formatDay(recordedDieDate)}) is already recorded for this person, so their penalty has already been worked out.${
          latest ? " Edit the existing penalty instead." : ""
        }`,
        latest?.id ?? null,
      );
    }
    if (!calc.result) {
      return block(
        calc.penaltyType === "RV"
          ? "Enter the arrival date in Sri Lanka. This person's record doesn't have one."
          : isBalancePeriod
            ? "Enter the expiry date of the 6-month RV. It is only taken from the record while the balance period is pending."
            : "Enter the expiry date of the RV being renewed. This person's record doesn't have one.",
      );
    }
    const existing = await this.repository.findPenaltyForCycle(vi.id, calc.penaltyType, calc.result.visaExpiryDate);
    if (existing) {
      return block("This person already has a penalty for this visa cycle. Edit the existing penalty instead.", existing.id);
    }
    if (calc.result.penaltyAmount === 0) {
      return block(
        `No penalty applies: the DIE submission is ${calc.result.overdueDays} day(s) after the deadline, and penalties start from day 8.`,
      );
    }
    return { ...preview, calc };
  }

  /**
   * Super Admin adds a penalty by hand. Records the DIE submission date on the
   * person (it can then no longer be entered from the RV request batch, or for
   * BALANCE_PERIOD from the Balance Period page) and saves the penalty the
   * rules work out.
   */
  async createManualPenalty(input: ManualVisaPenaltyInput, userId: string) {
    return this.repository.withPersonLock(input.visaImmigrationId, async () => {
      const vi = await this.repository.findVisaImmigrationForPenalty(input.visaImmigrationId);
      if (!vi) throw new ErrorHandler("Visa immigration record not found", 404);

      const check = await this.checkManualPenalty(vi, input);
      if (check.blockedReason || !check.calc.result || !check.calc.snapshot) {
        throw new ErrorHandler(check.blockedReason ?? "The penalty could not be calculated.", 409);
      }

      const saved =
        check.calc.penaltyType === "BALANCE_PERIOD"
          ? await this.repository.setBalancePeriodDieSubmissionDateIfEmpty(vi.id, input.passportDieSubmissionDate)
          : await this.repository.setDieSubmissionDateIfEmpty(vi.id, input.passportDieSubmissionDate);
      if (!saved) {
        throw new ErrorHandler("A DIE submission date was recorded for this person in the meantime.", 409);
      }

      return this.repository.createPenalty({
        ...check.calc.snapshot,
        visaImmigrationId: vi.id,
        employeeId: vi.employeeId,
        penaltyType: check.calc.penaltyType,
        penaltyAmount: check.calc.result.penaltyAmount,
        ...(input.status && { status: input.status }),
        ...((input.status === "CHARGED" || input.isBilled !== undefined) && {
          isBilled: input.status === "CHARGED" || !!input.isBilled,
        }),
        ...(input.billedAt && { billedAt: input.billedAt }),
        ...(input.status === "WAIVED" && { remarks: input.remarks, waivedBy: userId, waivedAt: new Date() }),
      });
    });
  }

  async getPenalties(query: ListVisaPenaltiesQuery) {
    const [{ items, totalCount, holderCounts }, orgUnits] = await Promise.all([
      this.repository.findPenaltiesPaginated(query),
      this.repository.findPenaltyOrgUnits(),
    ]);

    const { divisionMap, subdivisionMap } = await getDivisionAndSubdivisionNameMaps(
      [...orgUnits.map((o) => o.divisionCode), ...items.map((p) => p.employee.divisionCode)],
      [...orgUnits.map((o) => o.subdivisionCode), ...items.map((p) => p.employee.subdivisionCode)],
    );

    const divisionCodes = [...new Set(orgUnits.map((o) => o.divisionCode))];
    const subdivisions = new Map<string, string>();
    for (const o of orgUnits) {
      if (o.subdivisionCode) subdivisions.set(o.subdivisionCode, o.divisionCode);
    }

    return {
      items: items.map(({ waivedByUser, ...p }) => ({
        ...p,
        deadline: penaltyDeadline(p.penaltyType, p.arrivalDate, p.visaExpiryDate),
        waivedByName: waivedByUser?.name ?? null,
        divisionName: divisionMap[p.employee.divisionCode] ?? null,
        subdivisionName: p.employee.subdivisionCode
          ? (subdivisionMap[p.employee.subdivisionCode] ?? null)
          : null,
      })),
      holderCounts,
      filterOptions: {
        divisions: divisionCodes
          .map((code) => ({ code, name: divisionMap[code] ?? code }))
          .sort((a, b) => a.name.localeCompare(b.name)),
        subdivisions: [...subdivisions.entries()]
          .map(([code, divisionCode]) => ({ code, name: subdivisionMap[code] ?? code, divisionCode }))
          .sort((a, b) => a.name.localeCompare(b.name)),
      },
      pagination: {
        page: query.page,
        limit: query.limit,
        totalCount,
        totalPages: Math.max(1, Math.ceil(totalCount / query.limit)),
      },
    };
  }

  async getPenaltyDetails(penaltyId: string) {
    const penalty = await this.repository.findPenaltyDetails(penaltyId);
    if (!penalty) throw new ErrorHandler("Penalty not found", 404);

    const isSelf = penalty.visaImmigration.relationWithCandidate === "SELF";
    const [{ divisionMap, subdivisionMap }, rvRequest] = await Promise.all([
      getDivisionAndSubdivisionNameMaps(
        [penalty.employee.divisionCode],
        [penalty.employee.subdivisionCode],
      ),
      // The batch of this penalty's cycle: a later renewal adds newer ones
      this.repository.findLatestRvRequestForPerson(penalty.employeeId, isSelf, penalty.createdAt),
    ]);

    // Show the RVs of this penalty's cycle, not the person's current one. A
    // renewal archives the current RV, so the RV issued in this cycle is the
    // first one archived after the penalty, or still the current one. For RRV,
    // the RV being renewed was archived when the renewal was submitted, before
    // the penalty.
    const { waivedByUser, visaImmigration, ...rest } = penalty;
    const { previousResidenceVisas, ...visaHolder } = visaImmigration;
    const archivedAfter = previousResidenceVisas.find((rv) => rv.createdAt > penalty.createdAt);
    const archivedBefore = previousResidenceVisas.filter((rv) => rv.createdAt <= penalty.createdAt).at(-1);
    const residenceVisa = archivedAfter
      ? { visaNumber: archivedAfter.visaNumber, issuedDate: archivedAfter.issuedDate, expiryDate: archivedAfter.expiryDate }
      : {
          visaNumber: visaImmigration.residenceVisaNumber,
          issuedDate: visaImmigration.residenceVisaIssuedDate,
          expiryDate: visaImmigration.residenceVisaExpiryDate,
        };
    const renewedResidenceVisa =
      penalty.penaltyType === "RRV" && archivedBefore
        ? { visaNumber: archivedBefore.visaNumber, issuedDate: archivedBefore.issuedDate, expiryDate: archivedBefore.expiryDate }
        : null;

    return {
      ...rest,
      visaImmigration: visaHolder,
      ...(penalty.penaltyType === "BALANCE_PERIOD"
        ? this.balancePeriodVisas(penalty.visaExpiryDate, visaImmigration)
        : { residenceVisa, balancePeriodVisa: null }),
      renewedResidenceVisa,
      deadline: penaltyDeadline(penalty.penaltyType, penalty.arrivalDate, penalty.visaExpiryDate),
      waivedByName: waivedByUser?.name ?? null,
      division: {
        code: penalty.employee.divisionCode,
        name: divisionMap[penalty.employee.divisionCode] ?? null,
      },
      subdivision: penalty.employee.subdivisionCode
        ? {
            code: penalty.employee.subdivisionCode,
            name: subdivisionMap[penalty.employee.subdivisionCode] ?? null,
          }
        : null,
      rvRequest: rvRequest
        ? {
            requestNo: rvRequest.rvRequestBatch.requestNo,
            rvBatchNo: rvRequest.rvBatchItem.batch.batchNo,
            batchType: rvRequest.rvBatchItem.batch.batchType,
            purpose: rvRequest.rvBatchItem.batch.purpose,
          }
        : null,
    };
  }

  /**
   * Balance period penalty: the 6-month RV is the one whose expiry is the
   * penalty's deadline. When the balance period is stamped, the 6-month RV is
   * archived with the stamp document linked to it, and the stamp is the next
   * RV. A 6-month RV without that link (still current, or renewed before it
   * was stamped) has no balance visa. If the 6-month RV isn't on the record (a
   * manual add), only its expiry is known.
   */
  private balancePeriodVisas(
    sixMonthExpiry: Date | null,
    visaImmigration: {
      residenceVisaNumber: string | null;
      residenceVisaIssuedDate: Date | null;
      residenceVisaExpiryDate: Date | null;
      previousResidenceVisas: { visaNumber: string; issuedDate: Date; expiryDate: Date; documents: { id: string }[] }[];
    },
  ) {
    const visas = [
      ...visaImmigration.previousResidenceVisas.map(({ visaNumber, issuedDate, expiryDate, documents }) => ({
        visaNumber,
        issuedDate,
        expiryDate,
        balanceStamped: documents.length > 0,
      })),
      {
        visaNumber: visaImmigration.residenceVisaNumber,
        issuedDate: visaImmigration.residenceVisaIssuedDate,
        expiryDate: visaImmigration.residenceVisaExpiryDate,
        balanceStamped: false,
      },
    ];
    const index = sixMonthExpiry
      ? visas.findIndex((v) => v.expiryDate && isSameDay(v.expiryDate, sixMonthExpiry))
      : -1;
    if (index === -1) {
      return {
        residenceVisa: { visaNumber: null, issuedDate: null, expiryDate: sixMonthExpiry },
        balancePeriodVisa: null,
      };
    }
    const { balanceStamped, ...residenceVisa } = visas[index];
    const next = balanceStamped ? visas[index + 1] : undefined;
    return {
      residenceVisa,
      balancePeriodVisa: next ? { visaNumber: next.visaNumber, issuedDate: next.issuedDate, expiryDate: next.expiryDate } : null,
    };
  }

  /**
   * Edit the amount and/or status. Any penalty can be edited, billed ones too.
   * An edited amount is kept on recalculation. Status:
   * - ACTIVE: unbilled, waiver cleared
   * - WAIVED: unbilled, with the reason and who waived it
   * - CHARGED: billed on the given date
   */
  async updatePenalty(penaltyId: string, input: UpdateVisaPenaltyInput, userId: string) {
    const penalty = await this.repository.findPenaltyById(penaltyId);
    if (!penalty) throw new ErrorHandler("Penalty not found", 404);

    const amountChanged = input.penaltyAmount !== undefined && input.penaltyAmount !== penalty.penaltyAmount;
    const statusData =
      input.status === "ACTIVE"
        ? { status: "ACTIVE" as const, isBilled: false, billedAt: null, waivedBy: null, waivedAt: null }
        : input.status === "WAIVED"
          ? {
              status: "WAIVED" as const,
              isBilled: false,
              billedAt: null,
              remarks: input.remarks,
              // Already waived: only the reason changes
              ...(penalty.status !== "WAIVED" && { waivedBy: userId, waivedAt: new Date() }),
            }
          : input.status === "CHARGED"
            ? { status: "CHARGED" as const, isBilled: true, billedAt: input.billedAt, waivedBy: null, waivedAt: null }
            : {};

    if (!amountChanged && !input.status) return penalty;

    return this.repository.updatePenalty(penalty.id, {
      ...(amountChanged && { penaltyAmount: input.penaltyAmount, isAmountOverridden: true }),
      ...statusData,
    });
  }

  async waivePenalty(penaltyId: string, input: WaiveVisaPenaltyInput, userId: string) {
    const penalty = await this.getEditablePenalty(penaltyId);
    if (penalty.status === "WAIVED") {
      throw new ErrorHandler("Penalty is already waived", 409);
    }

    return this.repository.updatePenalty(penalty.id, {
      status: "WAIVED",
      remarks: input.remarks,
      waivedBy: userId,
      waivedAt: new Date(),
    });
  }

  /** Undo a waiver made by mistake. */
  async reactivatePenalty(penaltyId: string) {
    const penalty = await this.getEditablePenalty(penaltyId);
    if (penalty.status === "ACTIVE") {
      throw new ErrorHandler("Penalty is already active", 409);
    }

    return this.repository.updatePenalty(penalty.id, {
      status: "ACTIVE",
      waivedBy: null,
      waivedAt: null,
    });
  }

  private async getEditablePenalty(penaltyId: string) {
    const penalty = await this.repository.findPenaltyById(penaltyId);
    if (!penalty) throw new ErrorHandler("Penalty not found", 404);
    if (penalty.isBilled) {
      throw new ErrorHandler("This penalty has already been billed and cannot be changed", 409);
    }
    return penalty;
  }

  /**
   * RRV when the person's RV batch is a RENEWAL batch. Falls back to the
   * application type for anyone not in an RV batch.
   */
  private async resolvePenaltyType(
    employeeId: string,
    isSelf: boolean,
    residenceVisaApplicationType: string | null,
  ): Promise<VisaPenaltyTypeValue> {
    const purpose = await this.repository.findLatestRvBatchPurpose(
      employeeId,
      isSelf ? "EMPLOYEE" : "DEPENDANT",
    );
    if (purpose) return purpose === "RENEWAL" ? "RRV" : "RV";
    return residenceVisaApplicationType === "EXTENSION" ? "RRV" : "RV";
  }
}
