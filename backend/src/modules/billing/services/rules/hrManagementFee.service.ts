import { BillingCategory } from "../../../../../prisma/generated/prisma/client";
import { BillingCandidate } from "./landingEndorsement.service";
import { Logger } from "../../../../utils/logger";

const logger = Logger.getInstance();

/**
 * Rule 4 — HR Management Fee
 *
 * Applies to both Local and Expatriate employees.
 * Applies only to entities with a linked Employee record (same source restriction as RVP).
 *
 * Conditions (evaluated in order):
 *   1. joinDate <= 15th day of billing month
 *      (joinDate = joiningDate for all employees, falling back to commencementDate if unset)
 *   2. Active OR (Inactive AND dateOfInactive >= billingPeriodStart)
 *   3. If inactive: dateOfInactive >= payrollCycleStart (not resigned before cycle began)
 *   3b. If inactive: dateOfInactive >= payrollCycleEnd (not resigned mid-cycle)
 *   4. If inactive: final salary not already settled (Discontinuation or prior PAID payroll)
 */
export class HRManagementFeeService {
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
    payrollCycleStart: Date | null = null,
    _isFinalSalarySettled: boolean = false,
    payrollCycleEnd: Date | null = null,
    payrollCycleMap: Map<string, { start: Date | null; end: Date | null }> | null = null,
  ): BillingCandidate[] {
    // HRM only applies to entities with a linked Employee record (RVP-style source restriction).
    const empRecord = employee.employees;
    if (!empRecord) return [];

    // All employees (local and expat) are billed off joiningDate.
    const baseJoinDate: Date = empRecord.joiningDate ?? empRecord.commencementDate;
    // Internal transfers are always billed off their original groupDateOfJoin,
    // which is common across all transfers for the employee.
    const joinDate: Date = empRecord.isInternalTransfer
      ? (empRecord.groupDateOfJoin ?? baseJoinDate)
      : baseJoinDate;

    // 15th day of the billing month in UTC to match how Prisma returns dates from PostgreSQL
    const day15 = new Date(Date.UTC(endDate.getUTCFullYear(), endDate.getUTCMonth(), 15));
    const joinDateUTC = new Date(Date.UTC(joinDate.getUTCFullYear(), joinDate.getUTCMonth(), joinDate.getUTCDate()));

    // Check 1: Employee must have joined on or before the 15th
    if (joinDateUTC > day15) return [];

    const startDateUTC = this.toUTCDateOnly(startDate);
    const resignationDate: Date | null = empRecord.dateOfInactive
      ? this.toUTCDateOnly(empRecord.dateOfInactive)
      : null;
    const payrollCycleStartUTC = payrollCycleStart !== null ? this.toUTCDateOnly(payrollCycleStart) : null;
    payrollCycleEnd !== null ? this.toUTCDateOnly(payrollCycleEnd) : null;

    const isActive = resignationDate === null;
    const isInactiveWithOverlap =
      resignationDate !== null && resignationDate >= startDateUTC;

    // Check 2: Must be active or have resigned within the billing period
    if (!isActive && !isInactiveWithOverlap) return [];

    if (!isActive) {
      // Check 3: Resignation must not be before the payroll cycle start.
      // Payroll cycle dates (e.g. 25 Mar → 24 Apr) may differ from billing period dates.
      // Example: resigned 22 Mar, cycle starts 25 Mar → exclude (left before cycle began).
      if (payrollCycleStartUTC !== null && resignationDate! < payrollCycleStartUTC) {
        logger.info(
          `[HRM] Excluded (resigned before payroll cycle start): employeeId=${employee.id} | resignationDate=${resignationDate!.toISOString()} | payrollCycleStart=${payrollCycleStartUTC.toISOString()}`,
        );
        return [];
      }

      // Check 3b: Exclude if employee resigned mid-cycle (after cycle start but before cycle end).
      // Only employees who stayed through the full payroll cycle end qualify for HRM billing.
      // Example: cycle runs 25 Mar → 24 Apr, resigned 10 Apr → resigned mid-cycle → excluded.
      // if (payrollCycleEndUTC !== null && resignationDate! < payrollCycleEndUTC) {
      //   logger.info(
      //     `[HRM] Excluded (resigned mid-cycle): employeeId=${employee.id} | resignationDate=${resignationDate!.toISOString()} | payrollCycleEnd=${payrollCycleEndUTC.toISOString()}`,
      //   );
      //   return [];
      // }

      // Check 4: Exclude if final salary already settled in a previous payroll cycle
      // (confirmed via EmployeeDiscontinuation.isFinalSalarySettled OR a prior PAID payroll).
      // if (isFinalSalarySettled) {
      //   logger.info(
      //     `[HRM] Excluded (final salary already settled): employeeId=${employee.id}`,
      //   );
      //   return [];
      // }
    }

    const amount = empRecord.isExpat
      ? Number(feeStructure?.expatEmployeeFees?.hrManagement?.amount ?? 0)
      : Number(feeStructure?.localEmployeeFees?.hrManagement?.amount ?? 0);

    // Internal-transfer attribution: walk every recorded transfer (not just the latest)
    // looking for one whose previousInactiveDate is on or after that transfer's OWN
    // "from" subdivision's payroll cycle end date — meaning the employee was still with
    // that subdivision through the whole cycle. Bill the fee there instead of the current one.
    // Using <= (not ===) keeps earlier periods (e.g. Aug when the last day was 20 Sep) with
    // the old subdivision when they are re-run after the transfer.
    let subdivisionCodeOverride: string | null | undefined;
    const transferHistory: { fromSubdivisionCode: string | null; previousInactiveDate: Date | null }[] =
      empRecord.transferHistory ?? [];
    for (const transfer of transferHistory) {
      if (!transfer.fromSubdivisionCode || !transfer.previousInactiveDate) continue;

      const transferPreviousInactiveDate = this.toUTCDateOnly(transfer.previousInactiveDate);
      const fromSubdivisionPayrollCycleEndUTC = payrollCycleMap?.get(transfer.fromSubdivisionCode)?.end
        ? this.toUTCDateOnly(payrollCycleMap.get(transfer.fromSubdivisionCode)!.end!)
        : null;

      if (
        fromSubdivisionPayrollCycleEndUTC !== null &&
        fromSubdivisionPayrollCycleEndUTC.getTime() <= transferPreviousInactiveDate.getTime()
      ) {
        subdivisionCodeOverride = transfer.fromSubdivisionCode;
        logger.info(
          `[HRM] Billed to previous subdivision (internal transfer): employeeId=${empRecord.id} | previousInactiveDate=${transferPreviousInactiveDate.toISOString()} | fromSubdivisionPayrollCycleEnd=${fromSubdivisionPayrollCycleEndUTC.toISOString()} | fromSubdivisionCode=${transfer.fromSubdivisionCode}`,
        );
        break;
      }
    }

    logger.info(
      `[HRM] Eligible: employeeId=${empRecord.id} | joinDate=${joinDate.toISOString()} | active=${isActive} | amount=${amount}`,
    );

    return [{ category: BillingCategory.HRM, amount, dependentVisaImmigrationId: "", subdivisionCode: subdivisionCodeOverride }];
  }
}
