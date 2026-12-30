import { BillingCategory } from "../../../../../prisma/generated/prisma/client";
import { BillingCandidate } from "./landingEndorsement.service";
import { Logger } from "../../../../utils/logger";
import { RvBillingDateFieldKey, DEFAULT_RV_BILLING_DATE_FIELD } from "../../config/rvBillingDateFields.config";
import { findBilledRvRecord } from "../../utils/rvBilledRecord.util";

const logger = Logger.getInstance();

/**
 * Rule 2 — Resident Visa Processing
 *
 * Applies to Expatriate employees only.
 * Triggers when the subdivision's configured RV date field (issue date or payment
 * date — see rvBillingDateFields.config.ts) falls within the billing period.
 */
export class ResidentVisaService {
  evaluate(
    employee: any,
    startDate: Date,
    endDate: Date,
    feeStructure: any,
    rvDateField: RvBillingDateFieldKey = DEFAULT_RV_BILLING_DATE_FIELD,
  ): BillingCandidate[] {
    if (!employee.isExpat) return [];

    // Visa date is fetched from the linked Employee's EmployeeVisaImmigration
    // (candidateId === Employee.candidateId, i.e. Employee is linked by UUID)
    const empRecord = employee.employees;
    if (!empRecord) return [];

    const visas: any[] = empRecord.visaImmigration ?? [];
    if (visas.length === 0) return [];

    const feePerPerson = this.resolveAmount(feeStructure);
    const results: BillingCandidate[] = [];

    for (const visa of visas) {
      // Current visa first, then its renewal history — one fee per visa per period.
      const billed = findBilledRvRecord(visa, startDate, endDate, rvDateField);
      if (!billed) continue;

      const relation = visa.relationWithCandidate ?? "SELF";
      logger.info(
        `[RVP] Eligible: candidateId=${employee.id} | employeeId=${empRecord.id} | relation=${relation} | dateField=${rvDateField} | record=${billed.source} | amount=${feePerPerson}`,
      );
      results.push({
        category: BillingCategory.RVP,
        amount: feePerPerson,
        dependentVisaImmigrationId: relation === "SELF" ? "" : visa.id,
      });
    }

    return results;
  }

  private resolveAmount(feeStructure: any): number {
    if (!feeStructure) return 0;
    const visaFees: any[] = feeStructure.expatEmployeeFees?.visaProcessingFees ?? [];

    // Match by name: "Resident Visa" or "RV"
    const fee = visaFees.find(
      (f) =>
        f.name?.toLowerCase().includes("resident") ||
        f.name?.toLowerCase().includes(" rv") ||
        f.name?.toLowerCase() === "rv",
    );

    // Fallback: second item in array (first is assumed to be LEP), else first
    const fallback = visaFees.length > 1 ? visaFees[1] : visaFees[0];
    return Number(fee?.amount ?? fallback?.amount ?? 0);
  }
}
