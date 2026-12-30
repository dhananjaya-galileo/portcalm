import { BillingCategory } from "../../../../../prisma/generated/prisma/client";
import { Logger } from "../../../../utils/logger";
import { findBilledLeDate } from "../../utils/leBilledDate.util";

const logger = Logger.getInstance();

export interface BillingCandidate {
  category: BillingCategory;
  amount: number;
  // "" = the entity's own (SELF) charge; set = a specific dependent's own charge,
  // billed independently of whether the entity's own visa qualifies this period.
  // Never null — Postgres unique indexes treat NULL as distinct from NULL, which
  // would silently break the uniqueness guarantee for ordinary SELF rows.
  dependentVisaImmigrationId: string;
  // Overrides which subdivision this candidate is billed against. Undefined = bill
  // against the entity's own (current) subdivisionCode, the default for every rule
  // except HRM's internal-transfer attribution (see hrManagementFee.service.ts).
  subdivisionCode?: string | null;
}

/**
 * Rule 1 — Landing Endorsement Processing
 *
 * Applies to Expatriate employees only.
 * Triggers when landingEndorsementIssuedDate falls within the billing period.
 */
export class LandingEndorsementService {
  // Strips the time-of-day component so comparisons across dates from different
  // sources (Prisma DateTime columns, period boundaries) are consistent.
  private toUTCDateOnly(date: Date): Date {
    return new Date(Date.UTC(date.getUTCFullYear(), date.getUTCMonth(), date.getUTCDate()));
  }

  evaluate(
    employee: any,
    startDate: Date,
    endDate: Date,
    feeStructure: any,
  ): BillingCandidate[] {
    if (!employee.isExpat) return [];

    const visas: any[] = employee.visaImmigration ?? [];
    if (visas.length === 0) return [];

    const startDateUTC = this.toUTCDateOnly(startDate);
    const endDateUTC = this.toUTCDateOnly(endDate);
    const feePerPerson = this.resolveAmount(feeStructure);
    const results: BillingCandidate[] = [];

    for (const visa of visas) {
      // One fee per visa per period — current LE date or a re-endorsement history date
      // (see utils/leBilledDate.util.ts).
      const leDate = findBilledLeDate(visa, startDateUTC, endDateUTC);
      if (!leDate) continue;

      const relation = visa.relationWithCandidate ?? "SELF";
      logger.info(
        `[LEP] Eligible: employeeId=${employee.id} | relation=${relation} | leDate=${this.toUTCDateOnly(leDate).toISOString()} | amount=${feePerPerson}`,
      );
      results.push({
        category: BillingCategory.LEP,
        amount: feePerPerson,
        dependentVisaImmigrationId: relation === "SELF" ? "" : visa.id,
      });
    }

    return results;
  }

  private resolveAmount(feeStructure: any): number {
    if (!feeStructure) return 0;
    const visaFees: any[] = feeStructure.expatEmployeeFees?.visaProcessingFees ?? [];

    // Match by name: "Landing Endorsement" or "LE"
    const fee = visaFees.find(
      (f) =>
        f.name?.toLowerCase().includes("landing") ||
        f.name?.toLowerCase().includes(" le") ||
        f.name?.toLowerCase() === "le",
    );

    return Number(fee?.amount ?? visaFees[0]?.amount ?? 0);
  }
}
