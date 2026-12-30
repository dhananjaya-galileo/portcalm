import { Role } from "../../../config/roles";
import { DivisionsRepository } from "../../user/repositories/divisions.repository";
import { ClientServiceRepository } from "../../onboarding/repositories/clientService.repository";
import {
  classifyRenewal,
  RENEWAL_STAGES,
  RENEWAL_STAGE_LABELS,
  type RenewalStage,
} from "../../onboarding/utils/renewalReport";
import { toDayKey } from "../../onboarding/utils/healthCheckReport";
import { getDivisionAndSubdivisionNameMaps } from "../../../utils/division-subdivision.helper";
import type { RenewalTrackerQuery } from "../validators/rvRenewal.schema";
import { ConfigRepository } from "../../config/repository/config.repository";
import { getRvExtensionIneligibilityReason } from "../utils/rvExtensionEligibility";
import { requiredPassportValidityMonths } from "../utils/passportValidity";

// Visa roles track renewals across every division; division roles only their own.
const ALL_DIVISION_ROLES: string[] = [Role.VISA_TEAM_HEAD, Role.VISA_TEAM];

/**
 * One place to follow every upcoming / in-flight RV renewal: expiring RVs not
 * yet submitted, approval status, PCEC / DIE / Visa Team progress, renewed.
 * Stage logic is the shared classifyRenewal (same as the Client Service report).
 */
export class RenewalTrackerService {
  private divisionsRepository = new DivisionsRepository();
  private clientServiceRepository = new ClientServiceRepository();
  private configRepository = new ConfigRepository();

  private async getScope(userId: string, role: string) {
    if (ALL_DIVISION_ROLES.includes(role)) {
      const divisions = await this.divisionsRepository.getDivisionsWithSubdivisions();
      return {
        productCodes: divisions.map((d) => d.productCode).filter((c): c is string => !!c),
        lobCodes: divisions.flatMap((d) => d.subDivisions.map((s) => s.lobCode)),
      };
    }
    return this.divisionsRepository.getDivisionAndSubDivisionCodesByUserId(userId);
  }

  async getTracker(userId: string, role: string, query: RenewalTrackerQuery) {
    const { productCodes, lobCodes } = await this.getScope(userId, role);
    const employees = await this.clientServiceRepository.findRenewalEmployees(productCodes, lobCodes);
    const { divisionMap, subdivisionMap } = await getDivisionAndSubdivisionNameMaps(
      employees.map((e) => e.divisionCode),
      employees.map((e) => e.subdivisionCode),
    );

    const now = new Date();
    const windowWeeks = await this.configRepository.getRvExtensionWindowWeeks();
    const passportRules = await this.configRepository.getPassportValidityRules();
    // Upcoming = RV or contract ending within the configured months (calendar months from today)
    const upcomingMonths = await this.configRepository.getRvUpcomingRenewalMonths();
    const today = new Date(`${toDayKey(now)}T00:00:00Z`);
    const upcomingUntil = new Date(today);
    upcomingUntil.setUTCMonth(upcomingUntil.getUTCMonth() + upcomingMonths);
    const upcomingDays = Math.round((upcomingUntil.getTime() - today.getTime()) / (24 * 60 * 60 * 1000));
    const allRows = employees.map((e) => {
      const self = e.visaImmigration[0];
      const event = e.employeeEvents[0] ?? null;
      const approval = event?.approval ?? null;
      const eventStart = event?.createdAt ?? null;
      // Only PCEC / DIE membership from this renewal cycle counts
      const pcecItem = eventStart
        ? e.pcecRequestItem.find((i) => i.createdAt >= eventStart)
        : undefined;
      const dieItem = eventStart
        ? (e.dieRequestCandidate.find((d) => d.createdAt >= eventStart) ?? null)
        : null;

      const result = classifyRenewal({
        now,
        expiryWindowDays: upcomingDays,
        contractWindowDays: upcomingDays,
        // Renewed employees come back as upcoming when the new RV / contract is due again
        reopenRenewedWhenDue: true,
        currentRv: {
          expiryDate: self?.residenceVisaExpiryDate ?? null,
          issuedDate: self?.residenceVisaIssuedDate ?? null,
        },
        archivedExpiryDate: self?.previousResidenceVisas[0]?.expiryDate ?? null,
        contractEndDate: e.contractEndDate,
        event: event
          ? {
              status: event.status,
              createdAt: event.createdAt,
              pendingRole: approval?.pendingAt.role.name ?? null,
              lastActionAt: approval?.transactions[0]?.actedAt ?? null,
            }
          : null,
        pcec: pcecItem
          ? {
              approved: pcecItem.pcecBatch.isApproved,
              lettersGenerated: pcecItem.pcecBatch.documentKeys.length > 0,
            }
          : null,
        pcecCleared: !!e.isPcecCleared,
        die: dieItem
          ? {
              approved: dieItem.dieRequestBatch.isApproved,
              submitted:
                !!dieItem.dieRequestBatch.requestLetterKey ||
                dieItem.dieRequestBatch.documentKeys.length > 0 ||
                dieItem.dieRequestBatch.status === "CLOSED",
            }
          : null,
      });

      const rejection =
        event?.status === "REJECTED"
          ? approval?.transactions.find((t) => t.action === "REJECTED")
          : undefined;
      // The stage that says who has it now (not the RV expiry flags)
      const stageWith = result.stages.find(
        (s) => !["RV_EXPIRED", "RV_EXPIRING", "RENEWED"].includes(s),
      );
      const currentWith =
        stageWith === "PENDING_OTHER_APPROVAL"
          ? (approval?.pendingAt.role.displayName ?? approval?.pendingAt.role.name ?? null)
          : stageWith
            ? RENEWAL_STAGE_LABELS[stageWith]
            : null;

      return {
        employeeId: e.id,
        name: e.fullName,
        employeeNo: e.employeeNo,
        passportNumber: self?.passportNumber ?? null,
        divisionCode: e.divisionCode ?? "",
        divisionName: divisionMap[e.divisionCode ?? ""] ?? e.divisionCode ?? "",
        subdivisionCode: e.subdivisionCode ?? "",
        subdivisionName: subdivisionMap[e.subdivisionCode ?? ""] ?? e.subdivisionCode ?? "",
        stages: result.stages,
        currentWith,
        // Status of this cycle's renewal request; null when none is in flight or just completed
        approvalStatus:
          event && (result.inProgress || result.stages.includes("RENEWED")) ? event.status : null,
        rvNumber: result.inProgress
          ? (self?.previousResidenceVisas[0]?.visaNumber ?? self?.residenceVisaNumber ?? null)
          : (self?.residenceVisaNumber ?? null),
        rvExpiryDate: result.rvExpiryDate ? toDayKey(result.rvExpiryDate) : null,
        daysToExpiry: result.daysToExpiry,
        contractEndDate: e.contractEndDate ? toDayKey(e.contractEndDate) : null,
        renewalSubmittedDate: result.inProgress && eventStart ? toDayKey(eventStart) : null,
        pcecRequestNo: pcecItem?.pcecBatch.requestNo ?? null,
        correctionReason: rejection?.comment ?? null,
        agingDays: result.agingDays,
        // Same rules as the Extend RV eligibility check; null = can be requested now
        extensionBlockedReason: result.inProgress
          ? "An RV renewal is already in progress"
          : result.stages.includes("RENEWED")
            ? "RV already renewed"
            : getRvExtensionIneligibilityReason({
                now,
                contractEndDate: e.contractEndDate,
                rvExpiryDate: self?.residenceVisaExpiryDate ?? null,
                passportExpiryDate: self?.passportDateExpiry ?? null,
                windowWeeks,
                // No years chosen yet: shortest rule; submit re-checks with the years
                minPassportValidityMonths: requiredPassportValidityMonths(passportRules, 1),
              }),
      };
    });

    // Nothing to track for an employee whose RV is fine and has no renewal.
    // Inactive employees (same rule as the Extend RV button: active carder with an
    // employee no.; query is expat-only) can't get a new request, so they only
    // stay listed while a renewal already raised for them is running.
    const activeIds = new Set(
      employees.filter((e) => e.activeCarder === true && !!e.employeeNo).map((e) => e.id),
    );
    const tracked = allRows.filter(
      (r) => r.stages.length > 0 && (activeIds.has(r.employeeId) || !!r.renewalSubmittedDate),
    );

    // Filter options come from everything in scope, before the filters below
    const divisions = new Map<string, string>();
    const subdivisions = new Map<string, { name: string; divisionCode: string }>();
    for (const r of tracked) {
      if (r.divisionCode) divisions.set(r.divisionCode, r.divisionName);
      if (r.subdivisionCode) {
        subdivisions.set(r.subdivisionCode, { name: r.subdivisionName, divisionCode: r.divisionCode });
      }
    }

    const search = query.search?.toLowerCase();
    const filtered = tracked.filter((r) => {
      if (query.divisionCode && r.divisionCode !== query.divisionCode) return false;
      if (query.subdivisionCode && r.subdivisionCode !== query.subdivisionCode) return false;
      if (search) {
        const haystack = [r.name, r.employeeNo, r.passportNumber];
        if (!haystack.some((v) => v?.toLowerCase().includes(search))) return false;
      }
      return true;
    });

    // Counts per renewal-status option, before that filter is applied
    const isInProgress = (r: (typeof filtered)[number]) => !!r.renewalSubmittedDate;
    // Upcoming: RV or contract ending within the period, no renewal running
    const isUpcoming = (r: (typeof filtered)[number]) =>
      !r.renewalSubmittedDate && !r.stages.includes("RENEWED");
    const progressCounts = {
      all: filtered.length,
      upcoming: filtered.filter(isUpcoming).length,
      inProgress: filtered.filter(isInProgress).length,
    };
    const byProgress =
      query.progress === "IN_PROGRESS"
        ? filtered.filter(isInProgress)
        : query.progress === "UPCOMING"
          ? filtered.filter(isUpcoming)
          : filtered;

    // Stage counts ignore the stage filter so every tab shows its own count
    const totals = Object.fromEntries(RENEWAL_STAGES.map((s) => [s, 0])) as Record<
      RenewalStage,
      number
    >;
    for (const r of byProgress) for (const s of r.stages) totals[s] += 1;

    // Soonest / most overdue expiry first
    const rows = (query.stage ? byProgress.filter((r) => r.stages.includes(query.stage!)) : byProgress).sort(
      (a, b) =>
        (a.daysToExpiry ?? Number.MAX_SAFE_INTEGER) - (b.daysToExpiry ?? Number.MAX_SAFE_INTEGER) ||
        a.name.localeCompare(b.name),
    );

    const totalCount = rows.length;
    const totalPages = Math.max(1, Math.ceil(totalCount / query.limit));
    const page = Math.min(query.page, totalPages);

    return {
      rows: rows.slice((page - 1) * query.limit, page * query.limit),
      totals,
      totalEmployees: byProgress.length,
      progressCounts,
      upcomingMonths,
      filterOptions: {
        divisions: [...divisions.entries()]
          .map(([code, name]) => ({ code, name }))
          .sort((a, b) => a.name.localeCompare(b.name)),
        subdivisions: [...subdivisions.entries()]
          .map(([code, s]) => ({ code, name: s.name, divisionCode: s.divisionCode }))
          .sort((a, b) => a.name.localeCompare(b.name)),
      },
      pagination: { page, limit: query.limit, totalCount, totalPages },
    };
  }
}
