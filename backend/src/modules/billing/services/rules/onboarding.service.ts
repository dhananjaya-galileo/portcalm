import { BillingCategory } from "../../../../../prisma/generated/prisma/client";
import { BillingCandidate } from "./landingEndorsement.service";
import { Logger } from "../../../../utils/logger";

const logger = Logger.getInstance();

/**
 * Rule 3 — Onboarding Processing Fee
 *
 * Applies only to entities with a linked Employee record (same source restriction as RVP).
 *
 * LOCAL employees:  triggers 29 days after joiningDate (falling back to commencementDate) falls within billing period.
 * EXPAT employees:  triggers when healthCheckPassedDate falls within billing period.
 *      (healthCheckPassedDate = oldest EmployeeHealthCheckHistory record if history
 *       exists, otherwise the visa's current healthCheckPassedDate)
 *
 * Note: Local employees are billed even if they later become inactive (the 29-day
 * eligible date is computed from joinDate regardless of current status).
 */
export class OnboardingService {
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
    // Onboarding only applies to entities with a linked Employee record (RVP-style source restriction).
    const empRecord = employee.employees;
    if (!empRecord) return [];

    return empRecord.isExpat
      ? this.evaluateExpat(empRecord, startDate, endDate, feeStructure)
      : this.evaluateLocal(empRecord, startDate, endDate, feeStructure);
  }

  private evaluateLocal(
    empRecord: any,
    startDate: Date,
    endDate: Date,
    feeStructure: any,
  ): BillingCandidate[] {
    const baseJoinDate: Date = (empRecord.joiningDate ?? empRecord.commencementDate);
    // Internal transfers are always billed off their original groupDateOfJoin.
    const joinDate: Date = empRecord.isInternalTransfer
      ? (empRecord.groupDateOfJoin ?? baseJoinDate)
      : baseJoinDate;
    const startDateUTC = this.toUTCDateOnly(startDate);
    const endDateUTC = this.toUTCDateOnly(endDate);

    // Eligible date = JoinDate + 29 days (computed in UTC to stay purified)
    const eligibleDate = this.toUTCDateOnly(joinDate);
    eligibleDate.setUTCDate(eligibleDate.getUTCDate() + 29);

    if (eligibleDate < startDateUTC || eligibleDate > endDateUTC) return [];

    // If inactive, only bill if they actually completed 29 days before going inactive
    const dateOfInactiveUTC = empRecord.dateOfInactive ? this.toUTCDateOnly(empRecord.dateOfInactive) : null;
    if (dateOfInactiveUTC && dateOfInactiveUTC < eligibleDate) return [];

    const amount = Number(
      feeStructure?.localEmployeeFees?.onboardingFee?.amount ?? 0,
    );

    logger.info(
      `[ONB-Local] Eligible: employeeId=${empRecord.id} | eligibleDate=${eligibleDate.toISOString()} | amount=${amount}`,
    );

    return [{ category: BillingCategory.ONB, amount, dependentVisaImmigrationId: "" }];
  }

  private evaluateExpat(
    empRecord: any,
    startDate: Date,
    endDate: Date,
    feeStructure: any,
  ): BillingCandidate[] {
    const visas: any[] = empRecord.visaImmigration ?? [];
    const visa = visas.find((v) => (v.relationWithCandidate ?? "SELF") === "SELF");
    if (!visa) return [];

    // Prefer the oldest recorded health-check-passed date; fall back to the
    // visa's current healthCheckPassedDate if no history was ever recorded.
    const oldestHistoryDate: Date | null = visa.healthCheckHistories?.[0]?.healthCheckPassedDate ?? null;
    const hcDate: Date | null = oldestHistoryDate ?? visa.healthCheckPassedDate ?? null;
    if (!hcDate) return [];

    const startDateUTC = this.toUTCDateOnly(startDate);
    const endDateUTC = this.toUTCDateOnly(endDate);
    const hcDateUTC = this.toUTCDateOnly(hcDate);

    if (hcDateUTC < startDateUTC || hcDateUTC > endDateUTC) return [];

    const amount = Number(
      feeStructure?.expatEmployeeFees?.onboardingFee?.amount ?? 0,
    );

    logger.info(
      `[ONB-Expat] Eligible: employeeId=${empRecord.id} | hcDate=${hcDateUTC.toISOString()} | amount=${amount}`,
    );

    return [{ category: BillingCategory.ONB, amount, dependentVisaImmigrationId: "" }];
  }
}