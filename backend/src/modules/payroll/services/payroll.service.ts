import {
  Prisma,
  PayrollStatus,
  ApprovalAction,
  DeductionMode,
  DivisionPayrollRule,
  ChecklistItem,
} from "../../../../prisma/generated/prisma/client";
import { prisma } from "../../../lib/prisma";
import { BaseService } from "../../../core/BaseService";
import ErrorHandler from "../../../middlewares/errorHandler.middleware";
import { PayrollRepository } from "../repositories/payroll.repository";
import { AttendanceEntry, AttendanceUploadRow, MonthlyInternalTransferReportQuery } from "../dtos/payroll.dto";
import { Role } from "../../../config/roles";
import PDFDocument from "pdfkit";
import ExcelJS from "exceljs";
import { BankFileService } from "./bankFile.service";
import { Logger } from "../../../utils/logger";
import { computePayrollDates, calcProRateFactor } from "../../../utils/date";
import { formatAddress } from "../../../utils/address.util";
import {
  generateHealthCheckCompletionExcel,
  HealthCheckCompletionRow,
} from "./healthCheckCompletionExport.service";
import {
  generateInternalTransfersExcel,
  InternalTransferReportRow,
} from "./internalTransferReportExport.service";

const logger = Logger.getInstance();

/* -------------------------------------------------------------------------- */
/*                              APPROVAL FLOW MAP                             */
/* -------------------------------------------------------------------------- */

// Maps current status → { nextStatus, roles that can advance }
// Special cases handled in advanceCycle():
//   - DRAFT + DIVISION_HEAD → skips ATTENDANCE_REVIEW → goes directly to PAYROLL_PROCESSING
//   - ATTENDANCE_REVIEW rejection → DRAFT (not PAYROLL_PROCESSING)
//   - All other rejections → PAYROLL_PROCESSING
//   - PAYROLL_PROCESSING advance requires: assigned reviewer + all checklist items resolved
//   - DIVISION_HEAD stages require actor to be the specific subdivision's Division Head
const STAGE_TRANSITIONS: Record<
  PayrollStatus,
  { next: PayrollStatus | null; roles: Role[] }
> = {
  [PayrollStatus.DRAFT]: {
    next: PayrollStatus.ATTENDANCE_REVIEW,
    roles: [Role.DIVISION_ER, Role.DIVISION_HEAD, Role.SUPER_ADMIN],
  },
  [PayrollStatus.ATTENDANCE_REVIEW]: {
    next: PayrollStatus.PAYROLL_PROCESSING,
    roles: [Role.DIVISION_HEAD, Role.SUPER_ADMIN],
  },
  [PayrollStatus.PAYROLL_PROCESSING]: {
    next: PayrollStatus.DIVISION_HEAD_REVIEW,
    roles: [Role.PAYROLL_ANALYST, Role.SUPER_ADMIN],
  },
  [PayrollStatus.DIVISION_HEAD_REVIEW]: {
    next: PayrollStatus.PAYROLL_HEAD_REVIEW,
    roles: [Role.DIVISION_HEAD, Role.SUPER_ADMIN],
  },
  [PayrollStatus.PAYROLL_HEAD_REVIEW]: {
    next: PayrollStatus.SENIOR_MANAGER_REVIEW,
    roles: [Role.PAYROLL_HEAD, Role.SUPER_ADMIN],
  },
  [PayrollStatus.SENIOR_MANAGER_REVIEW]: {
    next: PayrollStatus.FINANCE_CONTROLLER_REVIEW,
    roles: [Role.SENIOR_MANAGER_HR, Role.GENERAL_HR_MANAGER, Role.SUPER_ADMIN],
  },
  [PayrollStatus.FINANCE_CONTROLLER_REVIEW]: {
    next: PayrollStatus.CEO_REVIEW,
    roles: [Role.FINANCE_CONTROLLER, Role.SUPER_ADMIN],
  },
  [PayrollStatus.CEO_REVIEW]: {
    next: PayrollStatus.APPROVED,
    roles: [Role.CEO, Role.SUPER_ADMIN],
  },
  [PayrollStatus.APPROVED]: {
    next: null,
    roles: [],
  },
  [PayrollStatus.PAID]: {
    next: null,
    roles: [],
  },
};

/* -------------------------------------------------------------------------- */
/*                              DEFAULT CONSTANTS                              */
/* -------------------------------------------------------------------------- */

const DEFAULTS = {
  EPF_EMPLOYEE_RATE: 0.08,
  EPF_EMPLOYER_RATE: 0.12,
  ETF_EMPLOYER_RATE: 0.03,
  STAMP_DUTY_AMOUNT: 0.8,
  STAMP_DUTY_THRESHOLD: 80,
  WORKING_HOURS_PER_MONTH: 240,
  WORKING_DAYS_PER_MONTH: 30,
  OT_MULTIPLIER: 1.5,
  DOUBLE_OT_MULTIPLIER: 2.0,
  PH_MULTIPLIER: 1.5,
  EDP_MULTIPLIER: 2.0,
  MERCANTILE_MULTIPLIER: 1.5,
  POYA_MULTIPLIER: 1.5,
  OFF_DAY_MULTIPLIER: 1.0,
  GRACE_PERIOD_MINUTES: 0,
  LATE_DEDUCTION_MODE: DeductionMode.NO_DEDUCTION,
  LATE_DEDUCTION_VALUE: 0,
  EARLY_DEDUCTION_MODE: DeductionMode.NO_DEDUCTION,
  EARLY_DEDUCTION_VALUE: 0,
};

/* -------------------------------------------------------------------------- */
/*                           CALCULATION HELPERS                              */
/* -------------------------------------------------------------------------- */

function applyRounding(value: number, mode: string): number {
  if (mode === "FLOOR") return Math.floor(value * 100) / 100;
  if (mode === "CEIL") return Math.ceil(value * 100) / 100;
  return Math.round(value * 100) / 100; // HALF_UP default
}

function calcLateDeduction(
  _basicSalary: number,
  lateMinutes: number,
  gracePeriodMinutes: number,
  mode: DeductionMode,
  value: number,
): number {
  if (mode === DeductionMode.NO_DEDUCTION) return 0;
  if (lateMinutes <= gracePeriodMinutes) return 0;
  if (mode === DeductionMode.FIXED) return value;
  if (mode === DeductionMode.PER_MINUTE) return lateMinutes * value;
  return 0;
}

function calcPayroll(
  basicSalary: number,
  attendance: {
    noPayDays: number;
    otHours: number;
    doubleOtHours: number;
    phDays: number;
    edpDays: number;
    lateMinutes?: number;
    earlyMinutes?: number;
    lateDeductionAmount?: number;
    loanDeduction?: number;
    mercantileDays?: number;
    poyaDays?: number;
    offDaysWorked?: number;
    incentiveAmount?: number;
    variableAllowanceAmount?: number;
    balanceAnnualLeaveDays?: number;
    earnedLeaveDays?: number;
    stampDutyOverride?: number | null;
  },
  totalAllowances: number,
  rule?: DivisionPayrollRule | null,
  proRateFactor = 1,
  conveyanceAllowance = 0,
) {
  // Apply pro-rate to base salary and allowances only.
  // OT, PH, EDP, and late/early deductions are based on actual hours/days worked — not pro-rated.
  basicSalary = basicSalary * proRateFactor;
  totalAllowances = totalAllowances * proRateFactor;
  const conveyancePay        = conveyanceAllowance * proRateFactor;
  const conveyanceAdjustment = conveyancePay - conveyanceAllowance;
  const workingDays = rule?.workingDaysPerMonth ?? DEFAULTS.WORKING_DAYS_PER_MONTH;
  const workingHours = rule?.workingHoursPerMonth ?? DEFAULTS.WORKING_HOURS_PER_MONTH;
  const otMult = rule?.otMultiplier ?? DEFAULTS.OT_MULTIPLIER;
  const doubleOtMult = rule?.doubleOtMultiplier ?? DEFAULTS.DOUBLE_OT_MULTIPLIER;
  const phMult = rule?.phMultiplier ?? DEFAULTS.PH_MULTIPLIER;
  const edpMult = rule?.edpMultiplier ?? DEFAULTS.EDP_MULTIPLIER;
  const mercantileMult = (rule as any)?.mercantileMultiplier ?? DEFAULTS.MERCANTILE_MULTIPLIER;
  const poyaMult = (rule as any)?.poyaMultiplier ?? DEFAULTS.POYA_MULTIPLIER;
  const offDayMult = (rule as any)?.offDayMultiplier ?? DEFAULTS.OFF_DAY_MULTIPLIER;
  const roundingMode = rule?.roundingMode ?? "HALF_UP";
  const epfEmployeeRate = rule?.epfEmployeeRate ?? DEFAULTS.EPF_EMPLOYEE_RATE;
  const epfEmployerRate = rule?.epfEmployerRate ?? DEFAULTS.EPF_EMPLOYER_RATE;
  const etfEmployerRate = rule?.etfEmployerRate ?? DEFAULTS.ETF_EMPLOYER_RATE;

  const noPayDeduction = (basicSalary / workingDays) * attendance.noPayDays;
  const otPay = (basicSalary / workingHours) * otMult * attendance.otHours;
  const doubleOtPay = (basicSalary / workingHours) * doubleOtMult * attendance.doubleOtHours;
  const phPay = (basicSalary / workingDays) * phMult * attendance.phDays;
  const edpPay = (basicSalary / workingDays) * edpMult * attendance.edpDays;
  const mercantilePay = (basicSalary / workingDays) * mercantileMult * (attendance.mercantileDays ?? 0);
  const poyaPay = (basicSalary / workingDays) * poyaMult * (attendance.poyaDays ?? 0);
  const offDayPay = (basicSalary / workingDays) * offDayMult * (attendance.offDaysWorked ?? 0);
  const incentivePay = attendance.incentiveAmount ?? 0;
  const variableAllowancePay = attendance.variableAllowanceAmount ?? 0;
  const annualLeaveEncashment = (basicSalary / workingDays) * (attendance.balanceAnnualLeaveDays ?? 0);
  const earnLeavePayment = (basicSalary / workingDays) * (attendance.earnedLeaveDays ?? 0);

  const lateDeduction = attendance.lateDeductionAmount ?? 0;

  const earlyDeduction = calcLateDeduction(
    basicSalary,
    attendance.earlyMinutes ?? 0,
    rule?.gracePeriodMinutes ?? DEFAULTS.GRACE_PERIOD_MINUTES,
    rule?.earlyDeductionMode ?? DEFAULTS.EARLY_DEDUCTION_MODE,
    rule?.earlyDeductionValue ?? DEFAULTS.EARLY_DEDUCTION_VALUE,
  );

  const grossSalary =
    basicSalary +
    otPay +
    doubleOtPay +
    phPay +
    edpPay +
    mercantilePay +
    poyaPay +
    offDayPay +
    incentivePay +
    variableAllowancePay +
    annualLeaveEncashment +
    earnLeavePayment +
    totalAllowances +
    conveyancePay -
    noPayDeduction -
    lateDeduction -
    earlyDeduction;

  const epfBase = Math.max(0, basicSalary - noPayDeduction);
  const epfEmployee = epfBase * epfEmployeeRate;
  const epfEmployer = epfBase * epfEmployerRate;
  const etfEmployer = epfBase * etfEmployerRate;
  const stampDuty = attendance.stampDutyOverride != null
    ? attendance.stampDutyOverride
    : (grossSalary > DEFAULTS.STAMP_DUTY_THRESHOLD ? DEFAULTS.STAMP_DUTY_AMOUNT : 0);
  const loanDed = attendance.loanDeduction ?? 0;
  const totalDeduction = epfEmployee + stampDuty + lateDeduction + earlyDeduction + loanDed;
  const netSalary = grossSalary - epfEmployee - stampDuty - loanDed;

  const r = (n: number) => applyRounding(n, roundingMode);

  return {
    grossSalary: r(grossSalary),
    epfEmployee: r(epfEmployee),
    epfEmployer: r(epfEmployer),
    etfEmployer: r(etfEmployer),
    stampDuty: r(stampDuty),
    totalDeduction: r(totalDeduction),
    netSalary: r(netSalary),
    breakdown: {
      noPayDeduction: r(noPayDeduction),
      otPay: r(otPay),
      doubleOtPay: r(doubleOtPay),
      phPay: r(phPay),
      edpPay: r(edpPay),
      mercantilePay: r(mercantilePay),
      poyaPay: r(poyaPay),
      offDayPay: r(offDayPay),
      incentivePay: r(incentivePay),
      variableAllowancePay: r(variableAllowancePay),
      annualLeaveEncashment: r(annualLeaveEncashment),
      earnLeavePayment: r(earnLeavePayment),
      lateDeduction: r(lateDeduction),
      earlyDeduction: r(earlyDeduction),
      loanDeduction: r(loanDed),
      conveyancePay: r(conveyancePay),
      conveyanceAdjustment: r(conveyanceAdjustment),
    },
  };
}

function round2(n: number) {
  return Math.round(n * 100) / 100;
}

/* -------------------------------------------------------------------------- */
/*                            PAYROLL SERVICE                                 */
/* -------------------------------------------------------------------------- */

export class PayrollService extends BaseService {
  private repository = new PayrollRepository();

  /* -------------------------------------------------------------------------- */
  /*                              PAYROLL CYCLE                                 */
  /* -------------------------------------------------------------------------- */

  async createCycle(month: number, year: number, subdivisionCode: string, overrideStartDay?: number, overrideEndDay?: number) {
    const existing = await this.repository.findCycleByMonthYearSubdivision(month, year, subdivisionCode);
    if (existing) {
      throw new ErrorHandler(
        `Payroll cycle for ${month}/${year} already exists for subdivision ${subdivisionCode}`,
        409,
      );
    }

    const sub = await prisma.subDivisions.findUnique({
      where: { lobCode: subdivisionCode },
      select: { cycleStartDay: true, cycleEndDay: true },
    });

    const startDay = overrideStartDay ?? sub?.cycleStartDay;
    const endDay = overrideEndDay ?? sub?.cycleEndDay;

    const { startDate, endDate } = computePayrollDates(
      month,
      year,
      startDay,
      endDay,
    );

    return this.repository.createCycle({
      month,
      year,
      cycleStartDay: startDay,
      cycleEndDay: endDay,
      startDate,
      endDate,
      subdivision: { connect: { lobCode: subdivisionCode } },
    });
  }

  async getCycleById(id: string) {
    const cycle = await this.repository.findCycleById(id);
    if (!cycle) throw new ErrorHandler("Payroll cycle not found", 404);
    return cycle;
  }

  async updateCyclePayPeriod(id: string, startDate: string, endDate: string) {
    const cycle = await this.repository.findCycleById(id);
    if (!cycle) throw new ErrorHandler("Payroll cycle not found", 404);
    if (cycle.status !== "DRAFT") throw new ErrorHandler("Pay period can only be edited while the cycle is in Draft status", 403);
    return this.repository.updateCyclePayPeriod(id, new Date(startDate), new Date(endDate));
  }

  async listCycles(params?: {
    page?: number;
    limit?: number;
    status?: PayrollStatus;
    month?: number;
    year?: number;
    subdivisionCode?: string;
    subdivisionCodes?: string[];
  }) {
    const page = Math.max(1, params?.page ?? 1);
    const limit = Math.min(100, Math.max(5, params?.limit ?? 10));
    const skip = (page - 1) * limit;

    const where: Prisma.PayrollCycleWhereInput = {};
    if (params?.status) where.status = params.status;
    if (params?.month) where.month = params.month;
    if (params?.year) where.year = params.year;
    if (params?.subdivisionCodes?.length) {
      where.subdivisionCode = { in: params.subdivisionCodes };
    } else if (params?.subdivisionCode) {
      where.subdivisionCode = params.subdivisionCode;
    }

    const [items, totalCount] = await Promise.all([
      this.repository.findAllCycles({ skip, take: limit, where }),
      this.repository.countCycles(where),
    ]);

    return {
      items,
      totalCount,
      page,
      limit,
      totalPages: Math.ceil(totalCount / limit),
    };
  }

  async getCycleStartDate(month: number, year: number, subdivisionCode?: string): Promise<Date | null> {
    const result = await this.listCycles({ page: 1, limit: 1, month, year, subdivisionCode });
    if (result.items[0]?.startDate) {
      const d = result.items[0].startDate;
      // Normalize to UTC midnight so split("T")[0] on the frontend gives the correct date
      return new Date(Date.UTC(d.getFullYear(), d.getMonth(), d.getDate()));
    }

    // No DB record yet — compute from subdivision's cycle day setting
    if (subdivisionCode) {
      const sub = await this.repository.findSubdivisionCycleDays(subdivisionCode);
      if (sub?.cycleStartDay) {
        const { startDate: d } = computePayrollDates(month, year, sub.cycleStartDay, sub.cycleEndDay);
        // Normalize to UTC midnight so split("T")[0] on the frontend gives the correct date
        return new Date(Date.UTC(d.getFullYear(), d.getMonth(), d.getDate()));
      }
    }
    return null;
  }

  /* -------------------------------------------------------------------------- */
  /*                        6-STAGE APPROVAL WORKFLOW                          */
  /* -------------------------------------------------------------------------- */

  async advanceCycle(
    id: string,
    actorId: string,
    actorRole: Role,
    action: ApprovalAction,
    comment?: string,
  ) {
    const cycle = await this.repository.findCycleById(id);
    if (!cycle) throw new ErrorHandler("Payroll cycle not found", 404);
    if (cycle.status === PayrollStatus.PAID)
      throw new ErrorHandler("Cycle is already PAID", 400);

    const transition = STAGE_TRANSITIONS[cycle.status];
    if (!transition.roles.includes(actorRole))
      throw new ErrorHandler(
        `Your role (${actorRole}) is not allowed to act on the current stage (${cycle.status})`,
        403,
      );

    const subdivisionDivisionHeadId = (cycle as any).subdivision?.divisionHeadId;

    // Guard: stages that require the actor to be THIS subdivision's Division Head specifically
    const divisionHeadGatedStages: PayrollStatus[] = [
      PayrollStatus.DRAFT,
      PayrollStatus.ATTENDANCE_REVIEW,
      PayrollStatus.DIVISION_HEAD_REVIEW,
    ];
    if (divisionHeadGatedStages.includes(cycle.status) && actorRole === Role.DIVISION_HEAD) {
      if (!subdivisionDivisionHeadId || subdivisionDivisionHeadId !== actorId) {
        throw new ErrorHandler(
          "Only the Division Head of this subdivision can act at this stage",
          403,
        );
      }
    }

    // Guard: PAYROLL_PROCESSING — only the assigned reviewer for this subdivision can advance
    if (cycle.status === PayrollStatus.PAYROLL_PROCESSING && actorRole === Role.PAYROLL_ANALYST) {
      const assignment = await this.repository.findReviewerAssignment(cycle.subdivisionCode);
      if (!assignment || assignment.reviewerId !== actorId) {
        throw new ErrorHandler(
          "You are not the assigned for this subdivision",
          403,
        );
      }
      // Gate: all 6 checklist items must be VERIFIED or FLAGGED before advancing
      if (action === ApprovalAction.APPROVED) {
        const isComplete = await this.repository.isChecklistComplete(id);
        if (!isComplete) {
          throw new ErrorHandler(
            "All 6 checklist items must be VERIFIED or FLAGGED before submitting for review",
            400,
          );
        }
        // Gate: no open exceptions allowed before advancing
        const openExceptions = await this.repository.countOpenExceptions(id);
        if (openExceptions > 0) {
          throw new ErrorHandler(
            `Cannot advance — ${openExceptions} open exception(s) must be resolved first`,
            400,
          );
        }
      }
    }

    const shouldGenerateBankFile =
      cycle.status === PayrollStatus.CEO_REVIEW && action === ApprovalAction.APPROVED;

    const updated = await this.executeInTransaction(async (tx) => {
      await this.repository.createApproval(
        { cycleId: id, stage: cycle.status, action, actorId, comment },
        tx,
      );

      if (action === ApprovalAction.REJECTED) {
        if (cycle.status === PayrollStatus.DRAFT) {
          throw new ErrorHandler("Cannot reject a cycle that is in Draft status", 400);
        }
        // ATTENDANCE_REVIEW rejection → DRAFT (Division HR must fix attendance)
        // PAYROLL_PROCESSING rejection → DRAFT (Division ER corrects)
        // FINANCE_CONTROLLER_REVIEW rejection → PAYROLL_PROCESSING (payroll analyst re-reviews; if they reject → DRAFT)
        // All other rejections → PAYROLL_PROCESSING (must re-work payroll)
        const rejectedTo =
          cycle.status === PayrollStatus.ATTENDANCE_REVIEW ||
            cycle.status === PayrollStatus.PAYROLL_PROCESSING
            ? PayrollStatus.DRAFT
            : PayrollStatus.PAYROLL_PROCESSING;
        return this.repository.updateCycleStatus(id, rejectedTo, tx);
      }

      // DIVISION_HEAD advancing a DRAFT cycle skips ATTENDANCE_REVIEW and goes directly
      // to PAYROLL_PROCESSING (they submitted attendance themselves, no separate review needed)
      if (cycle.status === PayrollStatus.DRAFT && actorRole === Role.DIVISION_HEAD) {
        return this.repository.updateCycleStatus(id, PayrollStatus.PAYROLL_PROCESSING, tx);
      }

      const nextStatus = transition.next!;
      return this.repository.updateCycleStatus(id, nextStatus, tx);
    }, "advanceCycle");

    // Auto-generate bank file AFTER transaction commits so the cycle status is visible
    if (shouldGenerateBankFile) {
      const bankFileService = new BankFileService();
      await bankFileService.generateBankFile(id, actorId, "SAMPATH", "SAMPATH");
    }

    return updated;
  }

  async markAsPaid(id: string) {
    const cycle = await this.repository.findCycleById(id);
    if (!cycle) throw new ErrorHandler("Payroll cycle not found", 404);
    if (cycle.status !== PayrollStatus.APPROVED)
      throw new ErrorHandler("Only APPROVED cycles can be marked as paid", 400);
    return this.repository.updateCycleStatus(id, PayrollStatus.PAID);
  }

  async listActiveSubdivisions() {
    return prisma.subDivisions.findMany({
      where: { isActive: true },
      select: {
        id: true, lobCode: true, lobName: true, divisionId: true, shiftTime: true,
        division: { select: { companyName: true, productCode: true } },
      },
      orderBy: { lobCode: "asc" },
    });
  }

  // Returns the subdivision that a DIVISION_HEAD or DIVISION_ER belongs to
  async getUserSubdivision(userId: string) {
    return prisma.subDivisions.findFirst({
      where: {
        isActive: true,
        OR: [{ divisionHeadId: userId }, { divisionErId: userId }],
      },
      select: { id: true, lobCode: true, lobName: true },
    });
  }

  async getUserSubdivisions(userId: string) {
    return prisma.subDivisions.findMany({
      where: {
        isActive: true,
        OR: [{ divisionHeadId: userId }, { divisionErId: userId }],
      },
      select: { id: true, lobCode: true, lobName: true },
    });
  }

  async getCycleApprovals(cycleId: string) {
    const cycle = await this.repository.findCycleById(cycleId);
    if (!cycle) throw new ErrorHandler("Payroll cycle not found", 404);
    return this.repository.findApprovalsByCycle(cycleId);
  }

  /* -------------------------------------------------------------------------- */
  /*                        PAYROLL CYCLE SCHEDULE                              */
  /* -------------------------------------------------------------------------- */

  async setCycleSchedule(subdivisionCode: string, cycleStartDay: number, cycleEndDay: number) {
    const result = await this.repository.setSubdivisionCycleDays(subdivisionCode, cycleStartDay, cycleEndDay);

    // Auto-create this month's cycle immediately if it doesn't exist yet
    const now = new Date();
    const currentMonth = now.getMonth() + 1;
    const currentYear = now.getFullYear();
    const existing = await this.repository.findCycleByMonthYearSubdivision(currentMonth, currentYear, subdivisionCode);
    if (!existing) {
      const { startDate, endDate } = computePayrollDates(currentMonth, currentYear, cycleStartDay, cycleEndDay);
      await this.repository.createCycle({
        month: currentMonth,
        year: currentYear,
        cycleStartDay,
        cycleEndDay,
        startDate,
        endDate,
        subdivision: { connect: { lobCode: subdivisionCode } },
      });
    }

    return result;
  }

  async getCycleSchedule(subdivisionCode: string) {
    return prisma.subDivisions.findUnique({
      where: { lobCode: subdivisionCode },
      select: { lobCode: true, lobName: true, cycleStartDay: true, cycleEndDay: true },
    });
  }

  async removeCycleSchedule(subdivisionCode: string) {
    return this.repository.setSubdivisionCycleDays(subdivisionCode, null, null);
  }

  /* -------------------------------------------------------------------------- */
  /*                           PAYROLL ATTENDANCE                               */
  /* -------------------------------------------------------------------------- */

  async submitAttendance(cycleId: string, attendances: AttendanceEntry[]) {
    const cycle = await this.repository.findCycleById(cycleId);
    if (!cycle) throw new ErrorHandler("Payroll cycle not found", 404);
    if (
      cycle.status !== PayrollStatus.DRAFT &&
      cycle.status !== PayrollStatus.PAYROLL_PROCESSING
    )
      throw new ErrorHandler("Cannot modify attendance for this cycle stage", 400);

    const results = await Promise.all(
      attendances.map(({ employeeId, ...data }) =>
        this.repository.upsertAttendance(employeeId, cycleId, data),
      ),
    );

    // Auto-calculate payroll immediately after attendance is saved
    try {
      await this.calculatePayroll(cycleId);
    } catch (err) {
      logger.warn(`[submitAttendance] Auto-calculation skipped for cycle ${cycleId}: ${(err as Error).message}`);
    }

    return results;
  }

  async getAttendancesByCycle(cycleId: string) {
    const cycle = await this.repository.findCycleById(cycleId);
    if (!cycle) throw new ErrorHandler("Payroll cycle not found", 404);
    return this.repository.findAttendancesByCycle(cycleId);
  }

  /**
   * Returns every employee who should appear in this cycle's attendance sheet.
   * Applies the same date-range filter used by validateAttendance and uploadAttendanceCsv:
   *   - commencementDate <= cycleEndDate  (no future joiners)
   *   - dateOfInactive IS NULL OR dateOfInactive >= cycleStartDate  (no pre-cycle leavers)
   * Each record includes a pre-computed proRateFactor so the UI can flag partial-month employees.
   */
  async getEmployeesForCycle(cycleId: string) {
    const cycle = await this.repository.findCycleById(cycleId);
    if (!cycle) throw new ErrorHandler("Payroll cycle not found", 404);

    const employees = await prisma.employee.findMany({
      where: {
        isDeleted: false,
        subdivisionCode: cycle.subdivisionCode,
        ...(cycle.endDate ? { commencementDate: { lte: cycle.endDate } } : {}),
        OR: cycle.startDate
          ? [{ dateOfInactive: null }, { dateOfInactive: { gte: cycle.startDate } }]
          : [{ dateOfInactive: null }],
      },
      select: {
        id: true,
        employeeId: true,
        employeeNo: true,
        fullName: true,
        nicOrPassport: true,
        basicSalary: true,
        commencementDate: true,
        dateOfInactive: true,
        shiftTime: true,
        bankAccountNumber: true,
        bankName: true,
        bankCode: true,
        branchCode: true,
        accountHolderName: true,
      },
      orderBy: { fullName: "asc" },
    });

    return employees.map((e) => ({
      ...e,
      proRateFactor:
        cycle.startDate && cycle.endDate
          ? calcProRateFactor(cycle.startDate, cycle.endDate, e.commencementDate, e.dateOfInactive)
          : 1,
    }));
  }

  /* -------------------------------------------------------------------------- */
  /*                        PAYROLL CALCULATION ENGINE                         */
  /* -------------------------------------------------------------------------- */

  async calculatePayroll(cycleId: string) {
    const cycle = await this.repository.findCycleById(cycleId);
    if (!cycle) throw new ErrorHandler("Payroll cycle not found", 404);
    if (
      cycle.status !== PayrollStatus.DRAFT &&
      cycle.status !== PayrollStatus.PAYROLL_PROCESSING
    )
      throw new ErrorHandler("Payroll can only be calculated for DRAFT or PAYROLL_PROCESSING cycles", 400);

    const attendances = await this.repository.findAttendancesByCycle(cycleId);
    if (!attendances.length)
      throw new ErrorHandler("No attendance records found for this cycle", 400);

    // Determine cycle date for rule lookup (1st of the cycle month)
    const cycleDate = new Date(cycle.year, cycle.month - 1, 1);

    return this.executeInTransaction(async (tx) => {
      const results = [];

      // Global rule applies to all divisions — fetch once for the whole cycle
      const globalRule = await this.repository.findActiveRule(cycleDate, tx);

      for (const att of attendances) {
        const employee = att.employee as any;
        const basicSalary = parseFloat(employee.basicSalary ?? "0");

        const employeeAllowances = (employee.allowances ?? []) as Array<{ allowanceType: string; amount: string }>;
        const fixedConveyance = employeeAllowances
          .filter(a => a.allowanceType.toLowerCase().includes("conveyance"))
          .reduce((sum, a) => sum + parseFloat(a.amount ?? "0"), 0);
        const attConveyance = (att as any).conveyanceAllowanceAmount ?? 0;
        const conveyanceAllowance = fixedConveyance > 0 ? fixedConveyance : attConveyance;
        const fixedOtherAllowances = employeeAllowances
          .filter(a => !a.allowanceType.toLowerCase().includes("conveyance"))
          .reduce((sum, a) => sum + parseFloat(a.amount ?? "0"), 0);
        const employeeVariablePays = (employee.variablePays ?? []) as Array<{ variableType: string; amount: string }>;
        const fixedIncentive = employeeVariablePays
          .filter(v => v.variableType === "INCENTIVE")
          .reduce((sum, v) => sum + parseFloat(v.amount ?? "0"), 0);
        const attIncentive = (att as any).incentiveAmount ?? 0;
        const incentiveAmount = fixedIncentive > 0 ? fixedIncentive : attIncentive;
        const fixedVariableAllowance = employeeVariablePays
          .filter(v => v.variableType !== "INCENTIVE")
          .reduce((sum, v) => sum + parseFloat(v.amount ?? "0"), 0);
        const attVariableAllowance = (att as any).variableAllowanceAmount ?? 0;
        const variableAllowanceAmount = fixedVariableAllowance > 0 ? fixedVariableAllowance : attVariableAllowance;
        const rule = globalRule;

        const proRateFactor = (cycle.startDate && cycle.endDate)
          ? calcProRateFactor(
            cycle.startDate,
            cycle.endDate,
            employee.commencementDate ?? null,
            employee.dateOfInactive ?? null,
          )
          : 1;

        const computed = calcPayroll(
          basicSalary,
          {
            noPayDays: att.noPayDays,
            otHours: att.otHours,
            doubleOtHours: att.doubleOtHours,
            phDays: att.phDays,
            edpDays: att.edpDays,
            lateDeductionAmount: (att as any).lateDeductionAmount ?? 0,
            earlyMinutes: att.earlyMinutes ?? 0,
            loanDeduction: att.loanDeduction ?? 0,
            mercantileDays: (att as any).mercantileDays ?? 0,
            poyaDays: (att as any).poyaDays ?? 0,
            offDaysWorked: (att as any).offDaysWorked ?? 0,
            incentiveAmount: incentiveAmount,
            variableAllowanceAmount: variableAllowanceAmount,
            balanceAnnualLeaveDays: (att as any).balanceAnnualLeaveDays ?? 0,
            earnedLeaveDays: (att as any).earnedLeaveDays ?? 0,
            stampDutyOverride: (att as any).stampDutyOverride ?? null,
          },
          fixedOtherAllowances,
          rule,
          proRateFactor,
          conveyanceAllowance,
        );

        // Build earnings breakdown
        const earnings: Prisma.PayrollEarningCreateManyInput[] = [
          { payrollId: "", type: "BASIC_SALARY", amount: String(basicSalary) },
          { payrollId: "", type: "OT", amount: String(computed.breakdown.otPay) },
          { payrollId: "", type: "DOUBLE_OT", amount: String(computed.breakdown.doubleOtPay) },
          { payrollId: "", type: "PUBLIC_HOLIDAY", amount: String(computed.breakdown.phPay) },
          { payrollId: "", type: "EDP", amount: String(computed.breakdown.edpPay) },
          { payrollId: "", type: "MERCANTILE_DAY", amount: String(computed.breakdown.mercantilePay) },
          { payrollId: "", type: "POYA_DAY", amount: String(computed.breakdown.poyaPay) },
          { payrollId: "", type: "OFF_DAY", amount: String(computed.breakdown.offDayPay) },
          { payrollId: "", type: "INCENTIVE", amount: String(computed.breakdown.incentivePay) },
          { payrollId: "", type: "VARIABLE_ALLOWANCE", amount: String(computed.breakdown.variableAllowancePay) },
          { payrollId: "", type: "ANNUAL_LEAVE_ENCASHMENT", amount: String(computed.breakdown.annualLeaveEncashment) },
          { payrollId: "", type: "EARN_LEAVE_PAYMENT", amount: String(computed.breakdown.earnLeavePayment) },
          { payrollId: "", type: "CONVEYANCE_ALLOWANCE", amount: String(conveyanceAllowance) },
          { payrollId: "", type: "CONVEYANCE_ALLOWANCE_ADJUSTMENT", amount: String(computed.breakdown.conveyanceAdjustment) },
        ].filter((e) => parseFloat(e.amount) !== 0);

        // Build deductions breakdown
        const deductions: Prisma.PayrollDeductionCreateManyInput[] = [
          { payrollId: "", type: "NO_PAY", amount: String(computed.breakdown.noPayDeduction) },
          { payrollId: "", type: "EPF_EMPLOYEE", amount: String(computed.epfEmployee) },
          { payrollId: "", type: "STAMP_DUTY", amount: String(computed.stampDuty) },
          { payrollId: "", type: "LATE_DEDUCTION", amount: String(computed.breakdown.lateDeduction) },
          { payrollId: "", type: "EARLY_DEDUCTION", amount: String(computed.breakdown.earlyDeduction) },
          { payrollId: "", type: "LOAN_DEDUCTION", amount: String(computed.breakdown.loanDeduction) },
        ].filter((d) => parseFloat(d.amount) !== 0);

        // Upsert payroll record
        const existing = await tx.payroll.findUnique({
          where: { employeeId_cycleId: { employeeId: att.employeeId, cycleId } },
        });

        let payrollId: string;

        if (existing) {
          await tx.payrollEarning.deleteMany({ where: { payrollId: existing.id } });
          await tx.payrollDeduction.deleteMany({ where: { payrollId: existing.id } });
          await tx.payroll.update({
            where: { id: existing.id },
            data: {
              basicSalary: String(basicSalary),
              proRateFactor,
              grossSalary: String(computed.grossSalary),
              netSalary: String(computed.netSalary),
              epfEmployee: String(computed.epfEmployee),
              epfEmployer: String(computed.epfEmployer),
              etfEmployer: String(computed.etfEmployer),
              stampDuty: String(computed.stampDuty),
              totalDeduction: String(computed.totalDeduction),
              ruleId: rule?.id ?? null,
            },
          });
          payrollId = existing.id;
        } else {
          const created = await tx.payroll.create({
            data: {
              employee: { connect: { id: att.employeeId } },
              cycle: { connect: { id: cycleId } },
              basicSalary: String(basicSalary),
              proRateFactor,
              grossSalary: String(computed.grossSalary),
              netSalary: String(computed.netSalary),
              epfEmployee: String(computed.epfEmployee),
              epfEmployer: String(computed.epfEmployer),
              etfEmployer: String(computed.etfEmployer),
              stampDuty: String(computed.stampDuty),
              totalDeduction: String(computed.totalDeduction),
              ...(rule ? { rule: { connect: { id: rule.id } } } : {}),
            },
          });
          payrollId = created.id;
        }

        if (earnings.length) {
          await tx.payrollEarning.createMany({
            data: earnings.map((e) => ({ ...e, payrollId })),
          });
        }
        if (deductions.length) {
          await tx.payrollDeduction.createMany({
            data: deductions.map((d) => ({ ...d, payrollId })),
          });
        }

        results.push({ employeeId: att.employeeId, payrollId, ruleId: rule?.id ?? null, ...computed });
      }

      return results;
    }, "calculatePayroll");
  }

  async recalculateForEmployee(employeeId: string) {
    const employee = await prisma.employee.findUnique({
      where: { id: employeeId },
      select: { subdivisionCode: true },
    });
    if (!employee?.subdivisionCode) return { recalculated: 0 };

    const cycles = await prisma.payrollCycle.findMany({
      where: {
        subdivisionCode: employee.subdivisionCode,
        status: { in: [PayrollStatus.DRAFT, PayrollStatus.PAYROLL_PROCESSING] },
      },
      select: { id: true },
    });

    let recalculated = 0;
    for (const cycle of cycles) {
      const hasAttendance = await prisma.payrollAttendance.findFirst({
        where: { cycleId: cycle.id, employeeId },
        select: { id: true },
      });
      if (!hasAttendance) continue;
      try {
        await this.calculatePayroll(cycle.id);
        recalculated++;
      } catch {
        // skip cycles where calculation cannot run (e.g. wrong status)
      }
    }
    return { recalculated };
  }

  /* -------------------------------------------------------------------------- */
  /*                           PAYROLL CRUD                                     */
  /* -------------------------------------------------------------------------- */

  async getPayrollById(id: string) {
    const payroll = await this.repository.findPayrollById(id);
    if (!payroll) throw new ErrorHandler("Payroll not found", 404);
    return payroll;
  }

  async getPayrollByEmployeeAndCycle(employeeId: string, cycleId: string) {
    const payroll = await this.repository.findPayrollByEmployeeAndCycle(employeeId, cycleId);
    if (!payroll) throw new ErrorHandler("Payroll not found", 404);
    return payroll;
  }

  async getPayrollsByCycle(
    cycleId: string,
    params?: { page?: number; limit?: number },
  ) {
    const cycle = await this.repository.findCycleById(cycleId);
    if (!cycle) throw new ErrorHandler("Payroll cycle not found", 404);

    const page = Math.max(1, params?.page ?? 1);
    const limit = Math.min(100, Math.max(5, params?.limit ?? 10));
    const skip = (page - 1) * limit;

    const [items, totalCount] = await Promise.all([
      this.repository.findPayrollsByCycle(cycleId, { skip, take: limit }),
      this.repository.countPayrollsByCycle(cycleId),
    ]);

    return { items, totalCount, page, limit, totalPages: Math.ceil(totalCount / limit) };
  }

  async getPayslipByEmployee(
    employeeId: string,
    params?: { page?: number; limit?: number },
  ) {
    const page = Math.max(1, params?.page ?? 1);
    const limit = Math.min(100, Math.max(5, params?.limit ?? 10));
    const skip = (page - 1) * limit;
    return this.repository.findPayrollsByEmployee(employeeId, { skip, take: limit });
  }

  async deletePayroll(id: string) {
    const payroll = await this.repository.findPayrollById(id);
    if (!payroll) throw new ErrorHandler("Payroll not found", 404);

    const cycle = await this.repository.findCycleById((payroll as any).cycle?.id);
    if (cycle?.status !== PayrollStatus.DRAFT)
      throw new ErrorHandler("Cannot delete payroll from a non-DRAFT cycle", 400);

    return this.repository.deletePayroll(id);
  }

  /* -------------------------------------------------------------------------- */
  /*                           PAYROLL ADJUSTMENTS                              */
  /* -------------------------------------------------------------------------- */

  async createAdjustment(
    payrollId: string,
    field: string,
    newValue: string,
    reason: string,
    adjustedBy: string,
  ) {
    const payroll = await this.repository.findPayrollById(payrollId);
    if (!payroll) throw new ErrorHandler("Payroll not found", 404);

    const cycle = await this.repository.findCycleById((payroll as any).cycle?.id);
    if (cycle?.status === PayrollStatus.PAID)
      throw new ErrorHandler("Cannot adjust a PAID payroll", 400);

    const oldValue = (payroll as any)[field];
    if (oldValue === undefined)
      throw new ErrorHandler(`Field "${field}" does not exist on payroll`, 400);

    return this.executeInTransaction(async (tx) => {
      // Log the adjustment
      await this.repository.createAdjustment(
        { payrollId, field, oldValue: String(oldValue), newValue, reason, adjustedBy },
        tx,
      );
      // Apply the update
      return (tx as any).payroll.update({
        where: { id: payrollId },
        data: { [field]: newValue },
      });
    }, "createAdjustment");
  }

  async getAdjustmentsByPayroll(payrollId: string) {
    const payroll = await this.repository.findPayrollById(payrollId);
    if (!payroll) throw new ErrorHandler("Payroll not found", 404);
    return this.repository.findAdjustmentsByPayroll(payrollId);
  }

  /* -------------------------------------------------------------------------- */
  /*                      ATTENDANCE PRE-RUN VALIDATION                        */
  /* -------------------------------------------------------------------------- */

  async validateAttendance(cycleId: string) {
    const cycle = await this.repository.findCycleById(cycleId);
    if (!cycle) throw new ErrorHandler("Payroll cycle not found", 404);

    // Fetch roster for the subdivision (spec §5.4.3)
    const roster = await this.repository.findRosterBySubdivision(cycle.subdivisionCode);

    // Calculate expected working days for the cycle month based on roster.workingDays[]
    let expectedWorkingDays: number | null = null;
    if (roster && Array.isArray((roster as any).workingDays)) {
      const workingIsoWeekdays: number[] = (roster as any).workingDays;
      const year = cycle.year;
      const month = cycle.month; // 1-based
      const daysInMonth = new Date(year, month, 0).getDate();
      expectedWorkingDays = 0;
      for (let d = 1; d <= daysInMonth; d++) {
        // getDay() returns 0=Sun…6=Sat; convert to ISO 1=Mon…7=Sun
        const dow = new Date(year, month - 1, d).getDay();
        const iso = dow === 0 ? 7 : dow;
        if (workingIsoWeekdays.includes(iso)) expectedWorkingDays++;
      }
    }

    // Employees who were active at any point during this cycle's pay period.
    // Excludes: joiners whose commencementDate is after cycleEnd (future joiners).
    // Excludes: resigned employees whose dateOfInactive is before cycleStart (left before period started).
    const employees = await prisma.employee.findMany({
      where: {
        isDeleted: false,
        subdivisionCode: cycle.subdivisionCode,
        ...(cycle.endDate ? { commencementDate: { lte: cycle.endDate } } : {}),
        OR: cycle.startDate
          ? [{ dateOfInactive: null }, { dateOfInactive: { gte: cycle.startDate } }]
          : [{ dateOfInactive: null }],
      },
      select: { id: true, employeeId: true, employeeNo: true, fullName: true },
    });

    const attendances = await this.repository.findAttendancesByCycle(cycleId);
    const attendedIds = new Set(attendances.map((a) => a.employeeId));
    const missing = employees.filter((e) => !attendedIds.has(e.id));

    const flagged: { employeeId: string; issue: string }[] = [];

    for (const a of attendances) {
      // Basic sanity — noPayDays cannot exceed calendar days
      if (a.noPayDays > 31) {
        flagged.push({
          employeeId: a.employeeId,
          issue: `noPayDays (${a.noPayDays}) exceeds maximum possible days`,
        });
      }

      // Roster-based check: daysPresent cannot exceed expected working days
      if (expectedWorkingDays !== null && a.daysPresent != null) {
        if (a.daysPresent > expectedWorkingDays) {
          flagged.push({
            employeeId: a.employeeId,
            issue: `daysPresent (${a.daysPresent}) exceeds expected working days (${expectedWorkingDays}) per roster`,
          });
        }
      }

      // Roster-based check: total accounted days should not exceed expected working days
      if (expectedWorkingDays !== null) {
        const totalAccounted =
          (a.daysAbsent ?? 0) +
          (a.leavePaid ?? 0) +
          (a.leaveUnpaid ?? 0);
        if (totalAccounted > 0 && totalAccounted > expectedWorkingDays) {
          flagged.push({
            employeeId: a.employeeId,
            issue: `Total accounted days (absent + leave = ${totalAccounted}) exceeds expected working days (${expectedWorkingDays})`,
          });
        }
      }

    }

    // Group flags per employee → { employeeId -> string[] }
    const flagMap = new Map<string, string[]>();
    for (const f of flagged) {
      if (!flagMap.has(f.employeeId)) flagMap.set(f.employeeId, []);
      const existing = flagMap.get(f.employeeId)!;
      if (!existing.includes(f.issue)) existing.push(f.issue);
    }

    // Build attendance lookup for employeeNo / fullName
    const empById = new Map(employees.map((e) => [e.id, e]));

    const issues = Array.from(flagMap.entries()).map(([employeeId, issueList]) => {
      const emp = empById.get(employeeId);
      return {
        employeeId,
        employeeNo: emp?.employeeNo ?? "",
        fullName: emp?.fullName ?? "",
        issues: issueList,
      };
    });

    return {
      valid: missing.length === 0 && issues.length === 0,
      totalEmployees: employees.length,
      attendanceSubmitted: attendances.length,
      expectedWorkingDays,
      issues,
      missingEmployees: missing.map((e) => e.fullName),
    };
  }

  /* -------------------------------------------------------------------------- */
  /*                      ATTENDANCE CSV / EXCEL UPLOAD                        */
  /* -------------------------------------------------------------------------- */

  async uploadAttendanceCsv(cycleId: string, fileBuffer: Buffer, mimetype: string) {
    const cycle = await this.repository.findCycleById(cycleId);
    if (!cycle) throw new ErrorHandler("Payroll cycle not found", 404);
    if (cycle.status !== PayrollStatus.DRAFT)
      throw new ErrorHandler("Cannot modify attendance for a non-DRAFT cycle", 400);

    const workbook = new ExcelJS.Workbook();

    if (mimetype === "text/csv" || mimetype === "application/csv") {
      const { Readable } = await import("stream");
      const stream = Readable.from(fileBuffer.toString());
      await workbook.csv.read(stream);
    } else {
      await workbook.xlsx.load(fileBuffer as any);
    }

    const worksheet = workbook.worksheets[0];
    if (!worksheet) throw new ErrorHandler("Empty file — no worksheet found", 400);

    // Build header → column-index map (case-insensitive, strip non-alphanumeric)
    const normalizeHeader = (h: string) => h.toLowerCase().replace(/[^a-z0-9]/g, "");
    const headerRow = worksheet.getRow(1);
    const colMap: Record<string, number> = {};
    headerRow.eachCell((cell, colNumber) => {
      colMap[normalizeHeader(String(cell.value ?? ""))] = colNumber;
    });

    const required = ["nicorpassport", "nicpassport"];
    const nicCol = required.find((k) => colMap[k]);
    if (!nicCol) throw new ErrorHandler(`Missing required column: NICOrPassport`, 400);

    const getNum = (row: ExcelJS.Row, key: string): number => {
      const col = colMap[key];
      if (!col) return 0;
      return parseFloat(String(row.getCell(col).value ?? "0")) || 0;
    };

    // Normalize any time string to 24-hr HH:MM (handles "09:00 AM", "6:00 PM", "14:30", ISO dates)
    

    // Returns the first alias found in colMap (handles different header wordings)
    const getColKey = (...aliases: string[]): string | undefined =>
      aliases.find((k) => colMap[k]);

    const doubleOtKey            = getColKey("doubleothours", "doubleot");
    const lateKey                = getColKey("lateminutes", "latemins", "late");
    const lateDeductionAmtKey    = getColKey("latedeductionamount", "latedeductionamount", "latededuction", "latedamt");
    const earlyKey               = getColKey("earlyminutes", "earlyoutmins", "earlyout", "earlymins");
    const mercantileKey          = getColKey("mercantiledays", "mercantile");
    const poyaKey                = getColKey("poyadays", "poya");
    const offDaysKey             = getColKey("offdaysworked", "offdays");
    const incentiveKey           = getColKey("incentivevariable", "incentiveamount", "incentive");
    const variableAllowanceKey   = getColKey("allowancevariable", "variableallowanceamount", "variableallowance");
    const conveyanceAllowanceKey = getColKey("conveyanceallowance", "conveyanceallowanceamount", "conveyance");
    const balanceLeaveKey        = getColKey("balanceannualleavdays", "balanceleavdays", "balanceleavedays", "annualleavbalance", "leavebalance");
    const earnedLeaveKey         = getColKey("earnedleavedays", "earnleavedays", "earnedleave", "earnleave");

    const rows: AttendanceUploadRow[] = [];
    worksheet.eachRow((row, rowNumber) => {
      if (rowNumber === 1) return; // skip header
      const nicOrPassport = String(row.getCell(colMap[nicCol]).value ?? "").trim();
      if (!nicOrPassport) return;
      rows.push({
        nicOrPassport,
        noPayDays: getNum(row, "nopayday") || getNum(row, "nopaydays"),
        otHours: getNum(row, "othours"),
        doubleOtHours: doubleOtKey ? getNum(row, doubleOtKey) : 0,
        phDays: Math.round(getNum(row, "phdays")),
        edpDays: Math.round(getNum(row, "edpdays")),
        daysPresent: colMap["dayspresent"] ? Math.round(getNum(row, "dayspresent")) : undefined,
        daysAbsent: colMap["daysabsent"] ? Math.round(getNum(row, "daysabsent")) : undefined,
        leavePaid: colMap["leavepaid"] ? Math.round(getNum(row, "leavepaid")) : undefined,
        leaveUnpaid: colMap["leaveunpaid"] ? Math.round(getNum(row, "leaveunpaid")) : undefined,
        lateMinutes: lateKey ? Math.round(getNum(row, lateKey)) : undefined,
        lateDeductionAmount: lateDeductionAmtKey ? getNum(row, lateDeductionAmtKey) : undefined,
        earlyMinutes: earlyKey ? Math.round(getNum(row, earlyKey)) : undefined,
        loanDeduction: colMap["loandeduction"] ? getNum(row, "loandeduction") : undefined,
        mercantileDays: mercantileKey ? Math.round(getNum(row, mercantileKey)) : undefined,
        poyaDays: poyaKey ? Math.round(getNum(row, poyaKey)) : undefined,
        offDaysWorked: offDaysKey ? Math.round(getNum(row, offDaysKey)) : undefined,
        incentiveAmount: incentiveKey ? getNum(row, incentiveKey) : undefined,
        variableAllowanceAmount: variableAllowanceKey ? getNum(row, variableAllowanceKey) : undefined,
        conveyanceAllowanceAmount: conveyanceAllowanceKey ? getNum(row, conveyanceAllowanceKey) : undefined,
        balanceAnnualLeaveDays: balanceLeaveKey ? Math.round(getNum(row, balanceLeaveKey)) : undefined,
        earnedLeaveDays: earnedLeaveKey ? getNum(row, earnedLeaveKey) : undefined,
      });
    });

    if (!rows.length) throw new ErrorHandler("No data rows found in the uploaded file", 400);

    // Resolve nicOrPassport → employee details (no DB write yet).
    // Only match employees who were active during this cycle's pay period.
    const employees = await prisma.employee.findMany({
      where: {
        isDeleted: false,
        nicOrPassport: { in: rows.map((r) => r.nicOrPassport) },
        subdivisionCode: cycle.subdivisionCode,
        ...(cycle.endDate ? { commencementDate: { lte: cycle.endDate } } : {}),
        OR: cycle.startDate
          ? [{ dateOfInactive: null }, { dateOfInactive: { gte: cycle.startDate } }]
          : [{ dateOfInactive: null }],
      },
      select: {
        id: true,
        nicOrPassport: true,
        employeeNo: true,
        fullName: true,
        shiftTime: true,
        bankAccountNumber: true,
        bankCode: true,
        branchCode: true,
        accountHolderName: true,
        bankName: true,
      },
    });

    const empMap = new Map(employees.map((e) => [e.nicOrPassport, e]));

    const notFound = rows
      .filter((r) => !empMap.has(r.nicOrPassport))
      .map((r) => r.nicOrPassport);

    const matched = rows
      .filter((r) => empMap.has(r.nicOrPassport))
      .map(({ nicOrPassport, ...data }) => {
        const emp = empMap.get(nicOrPassport)!;
        return {
          employeeId: emp.id,
          employeeNo: emp.employeeNo,
          fullName: emp.fullName,
          nicOrPassport: emp.nicOrPassport,
          shiftTime: emp.shiftTime,
          bankAccountNumber: emp.bankAccountNumber,
          bankCode: emp.bankCode,
          branchCode: emp.branchCode,
          accountHolderName: emp.accountHolderName,
          bankName: emp.bankName,
          ...data,
        };
      });

    if (matched.length === 0 && notFound.length > 0) {
      throw new ErrorHandler(
        `None of the ${notFound.length} NIC/Passport number(s) in the file match employees in subdivision "${cycle.subdivisionCode}". ` +
        `Please check that the NIC/Passport numbers are correct and belong to this subdivision. ` +
        `Unrecognised numbers: ${notFound.slice(0, 5).join(", ")}${notFound.length > 5 ? ` … and ${notFound.length - 5} more` : ""}.`,
        422,
      );
    }

    return {
      parsed: matched,
      skippedNicOrPassports: notFound,
    };
  }

  /* -------------------------------------------------------------------------- */
  /*                         PAYSLIP PDF GENERATION                            */
  /* -------------------------------------------------------------------------- */

  async generatePayslipPdf(payrollId: string): Promise<Buffer> {
    const payroll = await this.repository.findPayrollById(payrollId);
    if (!payroll) throw new ErrorHandler("Payroll not found", 404);

    const emp = (payroll as any).employee;
    const cycle = (payroll as any).cycle;
    const earnings: { type: string; amount: string }[] = (payroll as any).earnings ?? [];
    const deductions: { type: string; amount: string }[] = (payroll as any).deductions ?? [];

    const monthNames = [
      "JANUARY", "FEBRUARY", "MARCH", "APRIL", "MAY", "JUNE",
      "JULY", "AUGUST", "SEPTEMBER", "OCTOBER", "NOVEMBER", "DECEMBER",
    ];
    const monthLabel = `${monthNames[(cycle?.month ?? 1) - 1]} ${cycle?.year ?? ""}`;

    const earningLabels: Record<string, string> = {
      BASIC_SALARY: "BASIC SALARY",
      OT: "OVER TIME",
      DOUBLE_OT: "DOUBLE OT",
      PUBLIC_HOLIDAY: "PH / OT",
      EDP: "EDP INCENTIVE",
      MERCANTILE_DAY: "MERCANTILE DAY",
      POYA_DAY: "POYA DAY",
      OFF_DAY: "OFF DAY WORKED",
      INCENTIVE: "POSITION BONUS",
      VARIABLE_ALLOWANCE: "ATTENDANCE ALLOWANCE",
      ANNUAL_LEAVE_ENCASHMENT: "ANNUAL LEAVE ENCASHMENT",
      EARN_LEAVE_PAYMENT: "EARNED LEAVE PAYMENT",
      CONVEYANCE_ALLOWANCE: "CONVEYANCE ALLOWANCE",
      CONVEYANCE_ALLOWANCE_ADJUSTMENT: "CONVEYANCE ADJUSTMENT",
    };

    const deductionLabels: Record<string, string> = {
      EPF_EMPLOYEE: "E.P.F. EMPLOYEE CONTRIBUTION",
      STAMP_DUTY: "STAMP DUTY",
      NO_PAY: "NO PAY DEDUCTION",
      LOAN: "LOAN DEDUCTION",
      LATE_DEDUCTION: "LATE DEDUCTION",
    };

    const fmt = (n: number) =>
      n.toFixed(2).replace(/\B(?=(\d{3})+(?!\d))/g, ",");

    return new Promise((resolve, reject) => {
      const doc = new PDFDocument({ margin: 40, size: "A4" });
      const buffers: Uint8Array[] = [];
      doc.on("data", (chunk: Uint8Array) => buffers.push(chunk));
      doc.on("end", () => resolve(Buffer.concat(buffers)));
      doc.on("error", reject);

      /* ---- Layout constants ---- */
      const L = 40;
      const R = 555;
      const TW = R - L;

      // Table columns: label | LKR | USD
      const C1 = L,   W1 = 255;
      const C2 = C1 + W1, W2 = 130;
      const C3 = C2 + W2, W3 = R - C3;
      const RH = 17;

      /* ---- Helper: draw one bordered table row ---- */
      function drawRow(
        texts: [string, string, string],
        opts: { bold?: boolean } = {},
      ) {
        doc.lineWidth(0.5).strokeColor("#000000");
        doc.moveTo(C1, cy).lineTo(R, cy).stroke();
        doc.moveTo(C1, cy + RH).lineTo(R, cy + RH).stroke();
        doc.moveTo(C1, cy).lineTo(C1, cy + RH).stroke();
        doc.moveTo(C2, cy).lineTo(C2, cy + RH).stroke();
        doc.moveTo(C3, cy).lineTo(C3, cy + RH).stroke();
        doc.moveTo(R, cy).lineTo(R, cy + RH).stroke();

        const ty = cy + 5;
        doc
          .font(opts.bold ? "Helvetica-Bold" : "Helvetica")
          .fontSize(8.5)
          .fillColor("#000000");
        doc.text(texts[0], C1 + 5, ty, { lineBreak: false });
        if (texts[1])
          doc.text(texts[1], C2 + 2, ty, { width: W2 - 4, align: "right", lineBreak: false });
        if (texts[2])
          doc.text(texts[2], C3 + 2, ty, { width: W3 - 4, align: "right", lineBreak: false });

        cy += RH;
      }

      let cy = 40;

      /* ---- Header ---- */
      doc
        .font("Helvetica-Bold")
        .fontSize(14)
        .fillColor("#00008B")
        .text("PORT CITY BPO (PVT) LTD", L, cy, { width: TW, align: "center" });
      cy = doc.y + 2;
      doc
        .font("Helvetica")
        .fontSize(9.5)
        .fillColor("#00008B")
        .text("2nd Floor, Aitken Spence Tower", L, cy, { width: TW, align: "center" });
      cy = doc.y + 2;
      doc.text("# 315, Vauxhall Street, Colombo 02,", L, cy, { width: TW, align: "center" });
      cy = doc.y + 10;
      doc
        .font("Helvetica-Bold")
        .fontSize(11)
        .fillColor("#00008B")
        .text(`PAY ADVICE FOR THE MONTH OF ${monthLabel}`, L, cy, { width: TW, align: "center" });
      cy = doc.y + 12;

      /* ---- Employee info grid ---- */
      const halfW = TW / 2;
      const lX1 = L, vX1 = L + 105;
      const lX2 = L + halfW + 5, vX2 = L + halfW + 110;

      doc.font("Helvetica-Bold").fontSize(8.5).fillColor("#000000");
      doc.text("EMPLOYEE CODE", lX1, cy, { lineBreak: false });
      doc.font("Helvetica").text(emp?.employeeNo ?? emp?.employeeId ?? "—", vX1, cy, { lineBreak: false });
      doc.font("Helvetica-Bold").text("DEPARTMENT", lX2, cy, { lineBreak: false });
      doc.font("Helvetica").text(emp?.department?.name ?? "—", vX2, cy, { lineBreak: false });

      cy += 14;
      doc.font("Helvetica-Bold").fontSize(8.5);
      doc.text("NAME", lX1, cy, { lineBreak: false });
      doc.font("Helvetica").text(emp?.fullName ?? "—", vX1, cy, { lineBreak: false });
      doc.font("Helvetica-Bold").text("DESIGNATION", lX2, cy, { lineBreak: false });
      doc.font("Helvetica").text(emp?.designation?.title ?? "—", vX2, cy, { lineBreak: false });

      cy += 18;

      /* ---- Earnings table ---- */
      drawRow(["EARNINGS", "AMOUNT IN LKR", "AMOUNT IN USD"], { bold: true });

      let totalEarningsUsd = 0;
      for (const e of earnings) {
        const label = earningLabels[e.type] ?? e.type.replace(/_/g, " ");
        const usd = parseFloat(e.amount);
        totalEarningsUsd += usd;
        drawRow([label, "0.00", fmt(usd)]);
      }
      drawRow(["", "0.00", fmt(totalEarningsUsd)], { bold: true });

      /* ---- Deductions section ---- */
      drawRow(["DEDUCTIONS", "", ""], { bold: true });

      let totalDeductionsUsd = 0;
      for (const d of deductions) {
        const label = deductionLabels[d.type] ?? d.type.replace(/_/g, " ");
        const usd = parseFloat(d.amount);
        totalDeductionsUsd += usd;
        drawRow([label, "0.00", fmt(usd)]);
      }
      drawRow(["", "0.00", fmt(totalDeductionsUsd)], { bold: true });

      /* ---- Summary section ---- */
      drawRow(["SUMMARY", "", ""], { bold: true });

      const grossPayUsd = parseFloat(payroll.grossSalary);
      const totalDedUsd = parseFloat(payroll.totalDeduction);
      const netSalaryUsd = parseFloat(payroll.netSalary);

      drawRow(["GROSS PAY", "0.00", fmt(grossPayUsd)]);
      drawRow(["GROSS DEDUCTION", "0.00", fmt(totalDedUsd)]);
      drawRow(["NET SALARY", "0.00", fmt(netSalaryUsd)], { bold: true });

      /* ---- P/FUND SUMMARY ---- */
      drawRow(["P/FUND SUMMARY", "", ""], { bold: true });

      const basicUsd = parseFloat(payroll.basicSalary);
      const epfEmployerUsd = parseFloat(payroll.epfEmployer);
      const etfEmployerUsd = parseFloat(payroll.etfEmployer);

      drawRow(["TOTAL FOR P.F.", "0.00", fmt(basicUsd)]);
      drawRow(["P.F. EMPLOYER'S CONTRIBUTION", "0.00", fmt(epfEmployerUsd)]);
      drawRow(["E.T.F. CONTRIBUTION", "0.00", fmt(etfEmployerUsd)]);

      /* ---- Footer: bank details ---- */
      cy += 12;
      doc.font("Helvetica").fontSize(8.5).fillColor("#000000");
      doc.text(
        "YOUR NET SALARY HAS BEEN CREDITED TO THE FOLLOWING BANK A/C.",
        L, cy, { lineBreak: false },
      );

      cy += 14;
      const bankName = emp?.bankName ?? "";
      const bankBranch = emp?.bankBranch ?? emp?.branchCode ?? "";
      const bankAccount = emp?.bankAccountNumber ?? "0";
      const netUsdStr = fmt(netSalaryUsd);

      doc.font("Helvetica-Bold").text("BANK NAME :", L, cy, { lineBreak: false });
      doc.font("Helvetica").text(bankName, L + 72, cy, { lineBreak: false });
      doc.font("Helvetica-Bold").text("BRANCH :", L + halfW + 5, cy, { lineBreak: false });
      doc.font("Helvetica").text(bankBranch, L + halfW + 65, cy, { lineBreak: false });

      cy += 14;
      doc.font("Helvetica-Bold").text("A/C No. :", L, cy, { lineBreak: false });
      doc.font("Helvetica").text(bankAccount, L + 72, cy, { lineBreak: false });
      doc.font("Helvetica-Bold").text("Amount :", L + halfW + 5, cy, { lineBreak: false });
      doc.font("Helvetica").text(`${netUsdStr} (USD) : ${netUsdStr}`, L + halfW + 65, cy, { lineBreak: false });

      doc.end();
    });
  }

  /* -------------------------------------------------------------------------- */
  /*                        PAYROLL SHEET (PDF)                                */
  /* -------------------------------------------------------------------------- */

  // Generates a division payroll sheet for all employees in the cycle.
  // Used by approvers at every stage of the approval chain.
  async generatePayrollSheet(cycleId: string): Promise<Buffer> {
    const cycle = await this.repository.findCycleById(cycleId);
    if (!cycle) throw new ErrorHandler("Payroll cycle not found", 404);

    const payrolls = await this.repository.findPayrollsForReport(cycleId);
    if (!payrolls.length)
      throw new ErrorHandler("No payroll records found — run calculation first", 400);

    const roster = await this.repository.findRosterBySubdivision(cycle.subdivisionCode);
    const brandName: string = (roster as any)?.brandName ?? "Port City BPO";

    const monthNames = [
      "January", "February", "March", "April", "May", "June",
      "July", "August", "September", "October", "November", "December",
    ];
    const monthLabel = `${monthNames[cycle.month - 1]} ${cycle.year}`;
    const subdivision = (cycle as any).subdivision;

    return new Promise((resolve, reject) => {
      const doc = new PDFDocument({ margin: 40, size: "A4", layout: "landscape" });
      const buffers: Uint8Array[] = [];

      doc.on("data", (chunk: Uint8Array) => buffers.push(chunk));
      doc.on("end", () => resolve(Buffer.concat(buffers)));
      doc.on("error", reject);

      const pageW = doc.page.width - 80;

      /* ── Header ── */
      doc.font("Helvetica-Bold").fontSize(16)
        .text(brandName, 40, 40, { align: "center", width: pageW });
      doc.font("Helvetica-Bold").fontSize(12)
        .text(`PAYROLL SHEET — ${monthLabel}`, { align: "center", width: pageW });
      doc.font("Helvetica").fontSize(9)
        .text(`Division: ${subdivision?.lobName ?? cycle.subdivisionCode}   |   Status: ${cycle.status}   |   Generated: ${new Date().toLocaleDateString()}`,
          { align: "center", width: pageW });
      doc.moveDown(0.5);
      doc.moveTo(40, doc.y).lineTo(40 + pageW, doc.y).stroke();
      doc.moveDown(0.4);

      /* ── Column definitions ── */
      const cols = [
        { label: "No",              width: 22 },
        { label: "Emp No",          width: 40 },
        { label: "Name",            width: 88 },
        { label: "NIC/Passport",    width: 70 },
        { label: "DOJ",             width: 52 },
        { label: "Local/\nExpat",   width: 50 },
        { label: "Basic",           width: 55 },
        { label: "AL\nEncash.",     width: 50 },
        { label: "Gross",           width: 55 },
        { label: "EPF\nEmp",        width: 45 },
        { label: "EPF\nEmployer",   width: 45 },
        { label: "ETF",             width: 38 },
        { label: "Stamp\nDuty",     width: 45 },
        { label: "Deductions",      width: 52 },
        { label: "Net",             width: 54 },
      ];

      const headerH = 24;
      const tableTop = doc.y;
      let x = 40;

      // Header row
      doc.font("Helvetica-Bold").fontSize(7.5);
      for (const col of cols) {
        doc.rect(x, tableTop, col.width, headerH).fillAndStroke("#334155", "#334155");
        doc.fillColor("white").text(col.label, x + 2, tableTop + 5, { width: col.width - 4, align: "center", lineBreak: true });
        x += col.width;
      }
      doc.fillColor("black");

      let rowY = tableTop + headerH;
      let rowNum = 0;

      // Totals accumulators
      let totBasic = 0, totAlEnc = 0, totGross = 0, totEpfEmp = 0, totEpfEmpr = 0;
      let totEtf = 0, totStamp = 0, totDed = 0, totNet = 0;

      for (const p of payrolls) {
        const emp = p.employee as any;
        const basic = parseFloat(p.basicSalary);
        const gross = parseFloat(p.grossSalary);
        const epfEmp = parseFloat(p.epfEmployee);
        const epfEmpr= parseFloat(p.epfEmployer);
        const etf    = parseFloat(p.etfEmployer);
        const stamp  = parseFloat(p.stampDuty);
        const ded    = parseFloat(p.totalDeduction);
        const net    = parseFloat(p.netSalary);
        const alEnc  = parseFloat(
          (p.earnings as any[]).find((e: any) => e.type === "ANNUAL_LEAVE_ENCASHMENT")?.amount ?? "0"
        );

        totBasic += basic; totAlEnc += alEnc; totGross += gross; totEpfEmp += epfEmp;
        totEpfEmpr += epfEmpr; totEtf += etf; totStamp += stamp;
        totDed += ded; totNet += net;

        const rowH = 14;
        const bgColor = rowNum % 2 === 0 ? "white" : "#f1f5f9";

        const doj = emp?.commencementDate
          ? new Date(emp.commencementDate).toLocaleDateString("en-GB")
          : "—";

        const cells = [
          String(rowNum + 1),
          emp?.employeeNo ?? "",
          emp?.fullName ?? "",
          emp?.nicOrPassport ?? "—",
          doj,
          emp?.isExpat ? "Expat" : "Local",
          basic.toFixed(2),
          alEnc.toFixed(2),
          gross.toFixed(2),
          epfEmp.toFixed(2),
          epfEmpr.toFixed(2),
          etf.toFixed(2),
          stamp.toFixed(2),
          ded.toFixed(2),
          net.toFixed(2),
        ];

        x = 40;
        doc.font("Helvetica").fontSize(7);
        for (let i = 0; i < cols.length; i++) {
          const col = cols[i];
          doc.rect(x, rowY, col.width, rowH).fillAndStroke(bgColor, "#cbd5e1");
          doc.fillColor("black").text(cells[i], x + 2, rowY + 3, {
            width: col.width - 4,
            align: i <= 5 ? "left" : "right",
            ellipsis: true,
          });
          x += col.width;
        }

        rowY += rowH;
        rowNum++;

        // Page break if needed
        if (rowY > doc.page.height - 80) {
          doc.addPage({ layout: "landscape" });
          rowY = 40;
        }
      }

      /* ── Totals row ── */
      doc.moveDown(0.3);
      const totCells = [
        "", "", "TOTALS", "", "", "",
        totBasic.toFixed(2), totAlEnc.toFixed(2), totGross.toFixed(2),
        totEpfEmp.toFixed(2), totEpfEmpr.toFixed(2),
        totEtf.toFixed(2), totStamp.toFixed(2),
        totDed.toFixed(2), totNet.toFixed(2),
      ];
      x = 40;
      doc.font("Helvetica-Bold").fontSize(7.5);
      for (let i = 0; i < cols.length; i++) {
        const col = cols[i];
        doc.rect(x, rowY, col.width, 16).fillAndStroke("#1e293b", "#1e293b");
        doc.fillColor("white").text(totCells[i], x + 2, rowY + 4, {
          width: col.width - 4,
          align: i <= 5 ? "left" : "right",
        });
        x += col.width;
      }
      doc.fillColor("black");
      rowY += 20;

      /* ── Summary ── */
      doc.moveDown(1.5);
      doc.font("Helvetica").fontSize(8)
        .text(`Total Employees: ${payrolls.length}   |   Total Gross: ${totGross.toFixed(2)}   |   Total Net: ${totNet.toFixed(2)}`, 40, rowY + 10);

      /* ── Signature blocks ── */
      doc.moveDown(2);
      const sigY = doc.y + 10;
      const sigLabels = ["Division Head", "Payroll Head", "Senior Manager", "Finance Controller", "CEO"];
      const sigW = pageW / sigLabels.length;
      sigLabels.forEach((label, i) => {
        const sx = 40 + i * sigW;
        doc.moveTo(sx + 10, sigY + 30).lineTo(sx + sigW - 10, sigY + 30).stroke();
        doc.font("Helvetica").fontSize(7).text(label, sx, sigY + 33, { width: sigW, align: "center" });
      });

      doc.end();
    });
  }

  /* -------------------------------------------------------------------------- */
  /*                        PAYROLL SHEET — EXCEL EXPORT                       */
  /* -------------------------------------------------------------------------- */

  async generatePayrollSheetExcel(cycleId: string): Promise<Buffer> {
    const cycle = await this.repository.findCycleById(cycleId);
    if (!cycle) throw new ErrorHandler("Payroll cycle not found", 404);

    const payrolls = await this.repository.findPayrollsForReport(cycleId);
    if (!payrolls.length)
      throw new ErrorHandler("No payroll records found — run calculation first", 400);

    const roster = await this.repository.findRosterBySubdivision(cycle.subdivisionCode);
    const brandName: string = (roster as any)?.brandName ?? "Port City BPO";

    const monthNames = [
      "January", "February", "March", "April", "May", "June",
      "July", "August", "September", "October", "November", "December",
    ];
    const monthLabel = `${monthNames[cycle.month - 1]} ${cycle.year}`;
    const subdivision = (cycle as any).subdivision;

    const workbook = new ExcelJS.Workbook();
    workbook.creator = brandName;
    workbook.created = new Date();

    const sheet = workbook.addWorksheet("Payroll Sheet");

    /* ── Title rows ── */
    sheet.mergeCells("A1:L1");
    sheet.getCell("A1").value = brandName;
    sheet.getCell("A1").font = { bold: true, size: 14 };
    sheet.getCell("A1").alignment = { horizontal: "center" };

    sheet.mergeCells("A2:L2");
    sheet.getCell("A2").value = `PAYROLL SHEET — ${monthLabel}`;
    sheet.getCell("A2").font = { bold: true, size: 12 };
    sheet.getCell("A2").alignment = { horizontal: "center" };

    sheet.mergeCells("A3:L3");
    sheet.getCell("A3").value =
      `Division: ${subdivision?.lobName ?? cycle.subdivisionCode}   |   Status: ${cycle.status}   |   Generated: ${new Date().toLocaleDateString()}`;
    sheet.getCell("A3").font = { size: 9, italic: true };
    sheet.getCell("A3").alignment = { horizontal: "center" };

    sheet.addRow([]);

    /* ── Header row ── */
    const headerRow = sheet.addRow([
      "No", "Emp No", "Name",
      "Basic (USD)", "AL Encashment", "Gross (USD)",
      "EPF Employee", "EPF Employer", "ETF",
      "Stamp Duty", "Total Deductions", "Net (USD)",
    ]);
    headerRow.eachCell((cell) => {
      cell.font = { bold: true, color: { argb: "FFFFFFFF" } };
      cell.fill = { type: "pattern", pattern: "solid", fgColor: { argb: "FF334155" } };
      cell.alignment = { horizontal: "center", vertical: "middle" };
      cell.border = {
        top: { style: "thin" }, bottom: { style: "thin" },
        left: { style: "thin" }, right: { style: "thin" },
      };
    });
    headerRow.height = 18;

    /* ── Column widths ── */
    sheet.getColumn(1).width = 6;
    sheet.getColumn(2).width = 12;
    sheet.getColumn(3).width = 28;
    sheet.getColumn(4).width = 16;
    sheet.getColumn(5).width = 18;
    sheet.getColumn(6).width = 16;
    sheet.getColumn(7).width = 14;
    sheet.getColumn(8).width = 14;
    sheet.getColumn(9).width = 12;
    sheet.getColumn(10).width = 14;
    sheet.getColumn(11).width = 18;
    sheet.getColumn(12).width = 16;

    /* ── Data rows ── */
    let totBasic = 0, totAlEnc = 0, totGross = 0, totEpfEmp = 0, totEpfEmpr = 0;
    let totEtf = 0, totStamp = 0, totDed = 0, totNet = 0;

    payrolls.forEach((p, idx) => {
      const emp = p.employee as any;
      const basic = parseFloat(p.basicSalary as unknown as string);
      const gross = parseFloat(p.grossSalary as unknown as string);
      const epfEmp = parseFloat(p.epfEmployee as unknown as string);
      const epfEmpr = parseFloat(p.epfEmployer as unknown as string);
      const etf     = parseFloat(p.etfEmployer as unknown as string);
      const stamp   = parseFloat(p.stampDuty as unknown as string);
      const ded     = parseFloat(p.totalDeduction as unknown as string);
      const net     = parseFloat(p.netSalary as unknown as string);
      const alEnc   = parseFloat(
        (p.earnings as any[]).find((e: any) => e.type === "ANNUAL_LEAVE_ENCASHMENT")?.amount ?? "0"
      );

      totBasic += basic; totAlEnc += alEnc; totGross += gross; totEpfEmp += epfEmp;
      totEpfEmpr += epfEmpr; totEtf += etf; totStamp += stamp;
      totDed += ded; totNet += net;

      const row = sheet.addRow([
        idx + 1,
        emp?.employeeNo ?? "",
        emp?.fullName ?? "",
        basic, alEnc, gross, epfEmp, epfEmpr, etf, stamp, ded, net,
      ]);

      const bgColor = idx % 2 === 0 ? "FFFFFFFF" : "FFF1F5F9";
      row.eachCell({ includeEmpty: true }, (cell, colNumber) => {
        cell.fill = { type: "pattern", pattern: "solid", fgColor: { argb: bgColor } };
        cell.border = {
          top: { style: "thin", color: { argb: "FFCBD5E1" } },
          bottom: { style: "thin", color: { argb: "FFCBD5E1" } },
          left: { style: "thin", color: { argb: "FFCBD5E1" } },
          right: { style: "thin", color: { argb: "FFCBD5E1" } },
        };
        if (colNumber <= 3) {
          cell.alignment = { horizontal: "left", vertical: "middle" };
        } else {
          cell.numFmt = "#,##0.00";
          cell.alignment = { horizontal: "right", vertical: "middle" };
          // Highlight AL Encashment column (col 5) for visibility
          if (colNumber === 5 && alEnc > 0) {
            cell.font = { bold: true };
          }
        }
      });
    });

    /* ── Totals row ── */
    const totalsRow = sheet.addRow([
      "", "", "TOTALS",
      totBasic, totAlEnc, totGross, totEpfEmp, totEpfEmpr, totEtf, totStamp, totDed, totNet,
    ]);
    totalsRow.eachCell({ includeEmpty: true }, (cell, colNumber) => {
      cell.font = { bold: true, color: { argb: "FFFFFFFF" } };
      cell.fill = { type: "pattern", pattern: "solid", fgColor: { argb: "FF1E293B" } };
      cell.border = {
        top: { style: "thin" }, bottom: { style: "thin" },
        left: { style: "thin" }, right: { style: "thin" },
      };
      if (colNumber > 3) {
        cell.numFmt = "#,##0.00";
        cell.alignment = { horizontal: "right", vertical: "middle" };
      }
    });
    totalsRow.height = 18;

    /* ── Summary row ── */
    sheet.addRow([]);
    const summaryRow = sheet.addRow([
      `Total Employees: ${payrolls.length}`,
      "", "", "", "", "", "", "", "", "",
      `Total Gross: USD ${totGross.toFixed(2)}`,
      `Total Net: USD ${totNet.toFixed(2)}`,
    ]);
    summaryRow.getCell(1).font = { italic: true, size: 9 };
    summaryRow.getCell(11).font = { italic: true, size: 9 };
    summaryRow.getCell(12).font = { italic: true, size: 9 };

    const buffer = await workbook.xlsx.writeBuffer();
    return Buffer.from(buffer);
  }

  /* -------------------------------------------------------------------------- */
  /*                      ESS — RESOLVE EMPLOYEE BY USER EMAIL                 */
  /* -------------------------------------------------------------------------- */

  // Looks up the Employee record that belongs to the authenticated user.
  // Used to enforce "own records only" for ESS access (spec §5.9.2).
  async resolveEmployeeIdByUserEmail(userEmail: string): Promise<string> {
    const employee = await prisma.employee.findUnique({
      where: { email: userEmail, isDeleted: false },
      select: { id: true },
    });
    if (!employee)
      throw new ErrorHandler("No employee record found for the current user", 404);
    return employee.id;
  }

  /* -------------------------------------------------------------------------- */
  /*                       HRIS CHANGE-AFTER-CUTOFF DETECTION                  */
  /* -------------------------------------------------------------------------- */

  async detectHrisChanges(cycleId: string) {
    const cycle = await this.repository.findCycleById(cycleId);
    if (!cycle) throw new ErrorHandler("Payroll cycle not found", 404);

    const attendances = await this.repository.findAttendancesByCycle(cycleId);
    const employeeIds = attendances.map((a) => a.employeeId);

    // Fetch current HRIS values
    const employees = await prisma.employee.findMany({
      where: { id: { in: employeeIds }, isDeleted: false },
      select: {
        id: true,
        employeeId: true,
        employeeNo: true,
        fullName: true,
        basicSalary: true,
        bankName: true,
        bankAccountNumber: true,
        accountHolderName: true,
        updatedAt: true,
      },
    });

    // Flag employees whose HRIS record was updated AFTER the cycle was created
    const cycleCreatedAt = cycle.createdAt;
    const changedEmployees = employees
      .filter((e) => (e as any).updatedAt > cycleCreatedAt)
      .map((e) => ({
        employeeId: e.id,
        employeeNo: e.employeeNo,
        fullName: e.fullName,
        updatedAt: (e as any).updatedAt,
        warning: "Employee HRIS record was updated after this payroll cycle was created. Please review before advancing.",
      }));

    return {
      cycleId,
      cycleCreatedAt,
      changesDetected: changedEmployees.length > 0,
      changedEmployees,
    };
  }

  /* -------------------------------------------------------------------------- */
  /*                          COMPLIANCE REPORTS                                */
  /* -------------------------------------------------------------------------- */

  async getHealthCheckCompletionPreview(
    subdivisionCode: string,
    fromDate?: string,
    toDate?: string,
  ) {
    const employees = await this.repository.findExpatHealthCheckCompletion(
      subdivisionCode,
      fromDate ? new Date(fromDate) : undefined,
      toDate ? new Date(toDate) : undefined,
    );

    return employees.map((emp) => {
      const visa = (emp as any).visaImmigration?.[0];
      return {
        subdivision: emp.subdivisionCode ?? "",
        employeeNo: emp.employeeNo ?? "",
        fullName: emp.fullName ?? "",
        nicOrPassport: emp.nicOrPassport ?? "",
        appointmentDate: visa?.healthCheckAppointment
          ? new Date(visa.healthCheckAppointment).toLocaleDateString("en-GB")
          : "—",
        appointmentTime: visa?.healthCheckAppointmentTime ?? "—",
      };
    });
  }

  async exportHealthCheckCompletionReport(subdivisionCode: string, fromDate?: string, toDate?: string) {
    const employees = await this.repository.findExpatHealthCheckCompletion(
      subdivisionCode,
      fromDate ? new Date(fromDate) : undefined,
      toDate ? new Date(toDate) : undefined,
    );

    const rows: HealthCheckCompletionRow[] = employees.map((emp) => {
      const visa = (emp as any).visaImmigration?.[0];
      return {
        subdivision: emp.subdivisionCode ?? "",
        employeeNo: emp.employeeNo ?? "",
        fullName: emp.fullName ?? "",
        nicOrPassport: emp.nicOrPassport ?? "",
        appointmentDate: visa?.healthCheckAppointment
          ? new Date(visa.healthCheckAppointment).toLocaleDateString("en-GB")
          : "—",
        appointmentTime: visa?.healthCheckAppointmentTime ?? "—",
      };
    });

    const buffer = await generateHealthCheckCompletionExcel(rows, "Health Check Completion");
    const dateStamp = new Date().toISOString().slice(0, 10);
    return {
      buffer,
      filename: `Health_Check_Completion_${subdivisionCode}_${dateStamp}.xlsx`,
    };
  }

  async getReport(
    cycleId: string,
    type: "EPF" | "ETF" | "NoPay" | "Summary" | "HeadCount" | "BankFile" | "BankPaymentSummary" | "VarFixedPayInputs" | "ExpatLocal" | "NewRecruitment" | "Resignation",
  ) {
    const cycle = await this.repository.findCycleById(cycleId);
    if (!cycle) throw new ErrorHandler("Payroll cycle not found", 404);

    const payrolls = await this.repository.findPayrollsForReport(cycleId);

    switch (type) {
      case "EPF":
        return payrolls.map((p) => {
          const emp = p.employee as any;
          const resignation = emp.resignations?.[0];
          return {
            employeeId: emp.employeeId,
            employeeNo: emp.employeeNo,
            fullName: emp.fullName,
            basicSalary: p.basicSalary,
            epfEmployee: p.epfEmployee,
            epfEmployer: p.epfEmployer,
            totalEpf: String(round2(parseFloat(p.epfEmployee) + parseFloat(p.epfEmployer))),
            isExpat: emp.isExpat ?? false,
            resignationDate: resignation ? (resignation.confirmedLwd ?? resignation.proposedLwd) : null,
          };
        });

      case "ETF":
        return payrolls.map((p) => {
          const emp = p.employee as any;
          const resignation = emp.resignations?.[0];
          return {
            employeeId: emp.employeeId,
            employeeNo: emp.employeeNo,
            fullName: emp.fullName,
            basicSalary: p.basicSalary,
            etfEmployer: p.etfEmployer,
            isExpat: emp.isExpat ?? false,
            resignationDate: resignation ? (resignation.confirmedLwd ?? resignation.proposedLwd) : null,
          };
        });

      case "NoPay":
        return payrolls.map((p) => {
          const emp = p.employee as any;
          const resignation = emp.resignations?.[0];
          const noPayDeduction = p.deductions.find((d) => d.type === "NO_PAY");
          return {
            employeeId: emp.employeeId,
            employeeNo: emp.employeeNo,
            fullName: emp.fullName,
            noPayAmount: noPayDeduction?.amount ?? "0",
            isExpat: emp.isExpat ?? false,
            resignationDate: resignation ? (resignation.confirmedLwd ?? resignation.proposedLwd) : null,
          };
        });

      case "BankFile": {
        const rows = payrolls.map((p) => {
          const emp = p.employee as any;
          return {
            division: emp.subdivisionCode ?? emp.divisionCode,
            employeeNo: emp.employeeNo,
            fullName: emp.fullName,
            nicOrPassport: emp.nicOrPassport,
            address: formatAddress(emp.permanentAddress),
            bankName: emp.bankName,
            bankCode: emp.bankCode,
            branchName: emp.bankBranch,
            branchCode: emp.branchCode,
            swiftCode: emp.swiftCode,
            accountNo: emp.bankAccountNumber,
          };
        });
        rows.sort((a, b) => a.division.localeCompare(b.division));
        return rows;
      }

      case "HeadCount": {
        const rows = payrolls.map((p) => {
          const emp = p.employee as any;
          const cycleSubdiv = (p.cycle as any)?.subdivision;
          const resignation = emp.resignations?.[0];
          return {
            division: cycleSubdiv?.lobName ?? emp.subdivisionCode ?? emp.divisionCode,
            employeeNo: emp.employeeNo,
            fullName: emp.fullName,
            nicOrPassport: emp.nicOrPassport,
            isExpat: emp.isExpat ?? false,
            groupDateOfJoin: emp.groupDateOfJoin ?? null,
            resignationDate: resignation ? (resignation.confirmedLwd ?? resignation.proposedLwd) : null,
          };
        });
        rows.sort((a, b) => a.division.localeCompare(b.division));
        return rows;
      }

      case "ExpatLocal": {
        const divMap = new Map<string, { expat: number; local: number }>();
        for (const p of payrolls) {
          const emp = p.employee as any;
          const division = emp.subdivisionCode ?? emp.divisionCode ?? "Unknown";
          const acc = divMap.get(division) ?? { expat: 0, local: 0 };
          emp.isExpat ? acc.expat++ : acc.local++;
          divMap.set(division, acc);
        }
        return Array.from(divMap.entries())
          .sort(([a], [b]) => a.localeCompare(b))
          .map(([division, d]) => ({
            division,
            expatCount: d.expat,
            localCount: d.local,
            totalCount: d.expat + d.local,
          }));
      }

      case "VarFixedPayInputs": {
        const EARNING_LABELS: Record<string, { label: string; kind: "Fixed" | "Variable" }> = {
          BASIC_SALARY:                    { label: "Basic Salary",                       kind: "Fixed"    },
          CONVEYANCE_ALLOWANCE:            { label: "Conveyance Allowance",               kind: "Fixed"    },
          OT:                              { label: "OT Pay",                             kind: "Variable" },
          DOUBLE_OT:                       { label: "Double OT Pay",                      kind: "Variable" },
          PUBLIC_HOLIDAY:                  { label: "Public Holiday Pay",                 kind: "Variable" },
          EDP:                             { label: "EDP Pay",                            kind: "Variable" },
          MERCANTILE_DAY:                  { label: "Mercantile Day Pay",                 kind: "Variable" },
          POYA_DAY:                        { label: "Poya Day Pay",                       kind: "Variable" },
          OFF_DAY:                         { label: "Off Day Pay",                        kind: "Variable" },
          INCENTIVE:                       { label: "Incentive",                          kind: "Variable" },
          VARIABLE_ALLOWANCE:              { label: "Variable Allowance",                 kind: "Variable" },
          ANNUAL_LEAVE_ENCASHMENT:         { label: "Annual Leave Encashment",            kind: "Variable" },
          EARN_LEAVE_PAYMENT:              { label: "Earned Leave Payment",               kind: "Variable" },
          CONVEYANCE_ALLOWANCE_ADJUSTMENT: { label: "Conveyance Allowance Adjustment",    kind: "Variable" },
        };

        const itemMap = new Map<string, { label: string; kind: "Fixed" | "Variable"; count: number; total: number }>();

        for (const p of payrolls) {
          for (const e of (p.earnings as any[])) {
            const amt = parseFloat(e.amount ?? "0");
            if (amt === 0) continue;
            const meta = EARNING_LABELS[e.type] ?? { label: e.type.replace(/_/g, " "), kind: "Variable" as const };
            const existing = itemMap.get(e.type);
            if (existing) {
              existing.count += 1;
              existing.total += amt;
            } else {
              itemMap.set(e.type, { label: meta.label, kind: meta.kind, count: 1, total: amt });
            }
          }
        }

        const ORDER = [
          "BASIC_SALARY", "CONVEYANCE_ALLOWANCE",
          "OT", "DOUBLE_OT", "PUBLIC_HOLIDAY", "EDP", "MERCANTILE_DAY", "POYA_DAY", "OFF_DAY",
          "INCENTIVE", "VARIABLE_ALLOWANCE", "ANNUAL_LEAVE_ENCASHMENT", "EARN_LEAVE_PAYMENT", "CONVEYANCE_ALLOWANCE_ADJUSTMENT",
        ];

        const rows = ORDER
          .filter((k) => itemMap.has(k))
          .map((k) => ({ type: k, ...itemMap.get(k)! }));

        for (const [k, v] of itemMap) {
          if (!ORDER.includes(k)) rows.push({ type: k, ...v });
        }

        return rows.map((r) => ({
          payItem: r.label,
          kind: r.kind,
          headCount: r.count,
          amount: String(round2(r.total)),
        }));
      }

      case "Resignation": {
        const discontinuations = await this.repository.findDiscontinuationsForCycle(cycleId);
        const rows = discontinuations.map((d) => {
          const emp = d.employee as any;
          const inactivationType = d.resignationId
            ? "Resignation"
            : d.reviewId
              ? "Termination"
              : "VOP";
          const reason =
            (d.resignationId && (d as any).resignation?.reason)
            || d.reason
            || emp?.reasonForInactive
            || null;
          return {
            division: (cycle as any).subdivision?.lobName ?? emp?.subdivisionCode ?? emp?.divisionCode ?? "Unknown",
            employeeNo: emp?.employeeNo ?? null,
            fullName: emp?.fullName ?? null,
            designation: emp?.designation?.title ?? null,
            dateOfResignation: d.lastWorkingDay ? new Date(d.lastWorkingDay).toISOString() : null,
            inactivationType,
            reason: reason ?? null,
          };
        });
        rows.sort((a, b) => a.division.localeCompare(b.division));
        return rows;
      }

      case "NewRecruitment": {
        const cycleStart = cycle.startDate ? new Date(cycle.startDate) : null;
        const cycleEnd = cycle.endDate ? new Date(cycle.endDate) : null;
        const newJoiners = payrolls.filter((p) => {
          const joinDate = (p.employee as any).commencementDate;
          if (!joinDate || !cycleStart || !cycleEnd) return false;
          const d = new Date(joinDate);
          return d >= cycleStart && d <= cycleEnd;
        });
        const rows = newJoiners.map((p) => {
          const emp = p.employee as any;
          const allowances: Array<{ allowanceType: string; amount: string }> = emp.allowances ?? [];
          const attendanceAllowance = allowances
            .filter((a) => a.allowanceType.toLowerCase().includes("attendance"))
            .reduce((s, a) => s + parseFloat(a.amount ?? "0"), 0);
          const conveyanceAllowance = allowances
            .filter((a) => a.allowanceType.toLowerCase().includes("conveyance"))
            .reduce((s, a) => s + parseFloat(a.amount ?? "0"), 0);
          const otherAllowances = allowances
            .filter((a) => !a.allowanceType.toLowerCase().includes("attendance") && !a.allowanceType.toLowerCase().includes("conveyance"))
            .map((a) => `${a.allowanceType}: ${a.amount}`)
            .join("; ");

          let probationEndDate: string | null = null;
          if (emp.commencementDate && emp.probationPeriod) {
            const days = parseInt(emp.probationPeriod, 10);
            if (!isNaN(days)) {
              const d = new Date(emp.commencementDate);
              d.setDate(d.getDate() + days);
              probationEndDate = d.toISOString();
            }
          }

          const cycleSubdiv = (p.cycle as any)?.subdivision;
          return {
            division: cycleSubdiv?.lobName ?? emp.subdivisionCode ?? emp.divisionCode ?? "Unknown",
            employeeNo: emp.employeeNo,
            nameWithInitials: emp.nameWithInitials ?? null,
            fullName: emp.fullName,
            permanentAddress: emp.permanentAddress ? formatAddress(emp.permanentAddress) : null,
            residentialAddress: emp.residentialAddress ? formatAddress(emp.residentialAddress) : null,
            dateOfBirth: emp.dateOfBirth ? new Date(emp.dateOfBirth).toISOString() : null,
            nicNumber: emp.isPassport ? null : emp.nicOrPassport,
            passportNumber: emp.isPassport ? emp.nicOrPassport : null,
            gender: emp.gender ?? null,
            civilStatus: emp.maritalStatus ?? null,
            email: emp.email ?? null,
            mobileNumber: emp.contactNumber ?? null,
            dateOfJoin: emp.commencementDate ? new Date(emp.commencementDate).toISOString() : null,
            probationEndDate,
            designation: emp.designation?.title ?? null,
            basicSalary: p.basicSalary,
            attendanceAllowancePerDay: String(round2(attendanceAllowance)),
            conveyanceAllowanceFixed: String(round2(conveyanceAllowance)),
            otherAllowances: otherAllowances || null,
          };
        });
        rows.sort((a, b) => a.division.localeCompare(b.division));
        return rows;
      }

      case "BankPaymentSummary": {
        const hasAccount = (emp: any) =>
          !!(emp.bankAccountNumber && emp.bankAccountNumber.trim() !== "") &&
          !!(emp.bankCode && emp.bankCode.trim() !== "") &&
          !!(emp.branchCode && emp.branchCode.trim() !== "");
        const isSampath = (emp: any) =>
          (emp.bankName ?? "").toLowerCase().includes("sampath");

        const usdBankRows = payrolls.filter(
          (p) => (p.employee as any).currencyType === "USD" && hasAccount(p.employee),
        );
        const lkrBankRows = payrolls.filter(
          (p) => (p.employee as any).currencyType === "LKR" && hasAccount(p.employee),
        );
        const usdSampathRows = usdBankRows.filter((p) => isSampath(p.employee));
        const usdOtherRows = usdBankRows.filter((p) => !isSampath(p.employee));
        const cashRows = payrolls.filter((p) => !hasAccount(p.employee));
        const zeroSalaryRows = payrolls.filter(
          (p) => parseFloat(p.netSalary) === 0,
        );
        const allBankRows = [...usdBankRows, ...lkrBankRows];

        const sumNet = (rows: typeof payrolls) =>
          String(round2(rows.reduce((s, p) => s + parseFloat(p.netSalary), 0)));

        return {
          usd: { total: sumNet(usdBankRows), count: usdBankRows.length },
          lkr: { total: sumNet(lkrBankRows), count: lkrBankRows.length },
          usdSampath: { total: sumNet(usdSampathRows), count: usdSampathRows.length },
          usdOther: { total: sumNet(usdOtherRows), count: usdOtherRows.length },
          cashMode: { total: sumNet(cashRows), count: cashRows.length },
          zeroSalaryCount: zeroSalaryRows.length,
          totalBankTransfers: { total: sumNet(allBankRows), count: allBankRows.length },
        };
      }

      case "Summary":
      default: {
        type DivAcc = {
          headCount: number; basicSalary: number; conveyanceAllowance: number;
          conveyanceAdj: number; noPay: number; phOt: number; salaryAdjustment: number;
          overTime: number; edpIncentive: number; additionalDayPayment: number;
          epfEmployee: number; stampDuty: number; grossSalary: number;
          totalDeduction: number; netSalary: number; epfEmployer: number; etfEmployer: number;
        };

        const divMap = new Map<string, DivAcc>();

        for (const p of payrolls) {
          const emp = p.employee as any;
          const division = emp.subdivisionCode ?? emp.divisionCode ?? "Unknown";

          const earning = (type: string) =>
            parseFloat((p.earnings as any[]).find((e: any) => e.type === type)?.amount ?? "0");
          const deduction = (type: string) =>
            parseFloat((p.deductions as any[]).find((d: any) => d.type === type)?.amount ?? "0");

          const acc: DivAcc = divMap.get(division) ?? {
            headCount: 0, basicSalary: 0, conveyanceAllowance: 0, conveyanceAdj: 0,
            noPay: 0, phOt: 0, salaryAdjustment: 0, overTime: 0, edpIncentive: 0,
            additionalDayPayment: 0, epfEmployee: 0, stampDuty: 0, grossSalary: 0,
            totalDeduction: 0, netSalary: 0, epfEmployer: 0, etfEmployer: 0,
          };

          acc.headCount              += 1;
          acc.basicSalary            += parseFloat(p.basicSalary);
          acc.conveyanceAllowance    += earning("CONVEYANCE_ALLOWANCE");
          acc.conveyanceAdj          += earning("CONVEYANCE_ALLOWANCE_ADJUSTMENT");
          acc.noPay                  += deduction("NO_PAY");
          acc.phOt                   += earning("PUBLIC_HOLIDAY");
          acc.salaryAdjustment       += earning("ANNUAL_LEAVE_ENCASHMENT") + earning("VARIABLE_ALLOWANCE");
          acc.overTime               += earning("OT") + earning("DOUBLE_OT");
          acc.edpIncentive           += earning("EDP") + earning("INCENTIVE");
          acc.additionalDayPayment   += earning("EARN_LEAVE_PAYMENT") + earning("MERCANTILE_DAY") + earning("POYA_DAY") + earning("OFF_DAY");
          acc.epfEmployee            += parseFloat(p.epfEmployee);
          acc.stampDuty              += deduction("STAMP_DUTY");
          acc.grossSalary            += parseFloat(p.grossSalary);
          acc.totalDeduction         += parseFloat(p.totalDeduction);
          acc.netSalary              += parseFloat(p.netSalary);
          acc.epfEmployer            += parseFloat(p.epfEmployer);
          acc.etfEmployer            += parseFloat(p.etfEmployer);
          divMap.set(division, acc);
        }

        const s2 = (n: number) => String(round2(n));
        const divisions = Array.from(divMap.entries())
          .sort(([a], [b]) => a.localeCompare(b))
          .map(([division, d]) => ({
            division,
            headCount:            d.headCount,
            basicSalary:          s2(d.basicSalary),
            conveyanceAllowance:  s2(d.conveyanceAllowance),
            conveyanceAdj:        s2(d.conveyanceAdj),
            noPay:                s2(d.noPay),
            phOt:                 s2(d.phOt),
            salaryAdjustment:     s2(d.salaryAdjustment),
            overTime:             s2(d.overTime),
            edpIncentive:         s2(d.edpIncentive),
            additionalDayPayment: s2(d.additionalDayPayment),
            epfEmployee:          s2(d.epfEmployee),
            stampDuty:            s2(d.stampDuty),
            grossSalary:          s2(d.grossSalary),
            totalDeduction:       s2(d.totalDeduction),
            netSalary:            s2(d.netSalary),
            totalEpf:             s2(d.epfEmployee + d.epfEmployer),
            epfEmployer:          s2(d.epfEmployer),
            etfEmployer:          s2(d.etfEmployer),
          }));

        const sumCol = (key: keyof (typeof divisions)[0]) =>
          s2(divisions.reduce((acc, r) => acc + parseFloat(String(r[key])), 0));

        return {
          cycle: { id: cycle.id, month: cycle.month, year: cycle.year, status: cycle.status },
          divisions,
          totals: {
            headCount:            divisions.reduce((s, r) => s + r.headCount, 0),
            basicSalary:          sumCol("basicSalary"),
            conveyanceAllowance:  sumCol("conveyanceAllowance"),
            conveyanceAdj:        sumCol("conveyanceAdj"),
            noPay:                sumCol("noPay"),
            phOt:                 sumCol("phOt"),
            salaryAdjustment:     sumCol("salaryAdjustment"),
            overTime:             sumCol("overTime"),
            edpIncentive:         sumCol("edpIncentive"),
            additionalDayPayment: sumCol("additionalDayPayment"),
            epfEmployee:          sumCol("epfEmployee"),
            stampDuty:            sumCol("stampDuty"),
            grossSalary:          sumCol("grossSalary"),
            totalDeduction:       sumCol("totalDeduction"),
            netSalary:            sumCol("netSalary"),
            totalEpf:             sumCol("totalEpf"),
            epfEmployer:          sumCol("epfEmployer"),
            etfEmployer:          sumCol("etfEmployer"),
          },
        };
      }
    }
  }

  /* -------------------------------------------------------------------------- */
  /*                     COMPANY-WIDE COMPLIANCE REPORTS                       */
  /* -------------------------------------------------------------------------- */

  async getCompanyReport(
    divisionId: string,
    month: number,
    year: number,
    type: "EPF" | "ETF" | "NoPay" | "HeadCount" | "BankFile" | "BankPaymentSummary" | "VarFixedPayInputs" | "ExpatLocal" | "NewRecruitment" | "Summary" | "IncrementReport",
  ) {
    if (type === "IncrementReport") {
      const { logs, lobNameMap } = await this.repository.findIncrementReportData(divisionId, month, year);
      const rows = logs.map((log) => {
        const emp = log.employee as any;
        return {
          division: lobNameMap.get(emp.subdivisionCode ?? "") ?? emp.subdivisionCode ?? "Unknown",
          epfNo: emp.employeeNo ?? null,
          nameWithInitials: emp.nameWithInitials ?? null,
          groupJoinDate: emp.groupDateOfJoin ? new Date(emp.groupDateOfJoin).toISOString() : null,
          previousDesignation: log.previousDesignationTitle ?? null,
          revisedDesignation: log.newDesignationTitle ?? null,
          previousBasic: log.previousSalary,
          incrementAmount: String(log.salaryIncrementAmount ?? "0"),
          revisedBasic: log.newSalary,
          effectiveDate: log.effectiveDate ? new Date(log.effectiveDate).toISOString() : null,
        };
      });
      rows.sort((a, b) => a.division.localeCompare(b.division));
      return rows;
    }

    const payrolls = await this.repository.findPayrollsForCompanyReport(divisionId, month, year);

    switch (type) {
      case "EPF":
        return payrolls.map((p) => {
          const emp = p.employee as any;
          const resignation = emp.resignations?.[0];
          return {
            employeeId: emp.employeeId,
            employeeNo: emp.employeeNo,
            fullName: emp.fullName,
            basicSalary: p.basicSalary,
            epfEmployee: p.epfEmployee,
            epfEmployer: p.epfEmployer,
            totalEpf: String(round2(parseFloat(p.epfEmployee) + parseFloat(p.epfEmployer))),
            isExpat: emp.isExpat ?? false,
            resignationDate: resignation ? (resignation.confirmedLwd ?? resignation.proposedLwd) : null,
          };
        });

      case "ETF":
        return payrolls.map((p) => {
          const emp = p.employee as any;
          const resignation = emp.resignations?.[0];
          return {
            employeeId: emp.employeeId,
            employeeNo: emp.employeeNo,
            fullName: emp.fullName,
            basicSalary: p.basicSalary,
            etfEmployer: p.etfEmployer,
            isExpat: emp.isExpat ?? false,
            resignationDate: resignation ? (resignation.confirmedLwd ?? resignation.proposedLwd) : null,
          };
        });

      case "NoPay":
        return payrolls.map((p) => {
          const emp = p.employee as any;
          const resignation = emp.resignations?.[0];
          const noPayDeduction = p.deductions.find((d) => d.type === "NO_PAY");
          return {
            employeeId: emp.employeeId,
            employeeNo: emp.employeeNo,
            fullName: emp.fullName,
            noPayAmount: noPayDeduction?.amount ?? "0",
            isExpat: emp.isExpat ?? false,
            resignationDate: resignation ? (resignation.confirmedLwd ?? resignation.proposedLwd) : null,
          };
        });

      case "HeadCount": {
        const rows = payrolls.map((p) => {
          const emp = p.employee as any;
          const cycleSubdiv = (p.cycle as any)?.subdivision;
          const resignation = emp.resignations?.[0];
          return {
            division: cycleSubdiv?.lobName ?? emp.subdivisionCode ?? emp.divisionCode,
            employeeNo: emp.employeeNo,
            fullName: emp.fullName,
            nicOrPassport: emp.nicOrPassport,
            isExpat: emp.isExpat ?? false,
            groupDateOfJoin: emp.groupDateOfJoin ?? null,
            resignationDate: resignation ? (resignation.confirmedLwd ?? resignation.proposedLwd) : null,
          };
        });
        rows.sort((a, b) => a.division.localeCompare(b.division));
        return rows;
      }

      case "ExpatLocal": {
        const divMap = new Map<string, { expat: number; local: number }>();
        for (const p of payrolls) {
          const emp = p.employee as any;
          const cycleSubdiv = (p.cycle as any)?.subdivision;
          const division = cycleSubdiv?.lobName ?? emp.subdivisionCode ?? emp.divisionCode ?? "Unknown";
          const acc = divMap.get(division) ?? { expat: 0, local: 0 };
          emp.isExpat ? acc.expat++ : acc.local++;
          divMap.set(division, acc);
        }
        return Array.from(divMap.entries())
          .sort(([a], [b]) => a.localeCompare(b))
          .map(([division, d]) => ({
            division,
            expatCount: d.expat,
            localCount: d.local,
            totalCount: d.expat + d.local,
          }));
      }

      case "NewRecruitment": {
        const newJoiners = payrolls.filter((p) => {
          const joinDate = (p.employee as any).commencementDate;
          const cycleStart = (p.cycle as any)?.startDate ? new Date((p.cycle as any).startDate) : null;
          const cycleEnd = (p.cycle as any)?.endDate ? new Date((p.cycle as any).endDate) : null;
          if (!joinDate || !cycleStart || !cycleEnd) return false;
          const d = new Date(joinDate);
          return d >= cycleStart && d <= cycleEnd;
        });
        const rows = newJoiners.map((p) => {
          const emp = p.employee as any;
          const cycleSubdiv = (p.cycle as any)?.subdivision;
          const allowances: Array<{ allowanceType: string; amount: string }> = emp.allowances ?? [];
          const attendanceAllowance = allowances
            .filter((a) => a.allowanceType.toLowerCase().includes("attendance"))
            .reduce((s, a) => s + parseFloat(a.amount ?? "0"), 0);
          const conveyanceAllowance = allowances
            .filter((a) => a.allowanceType.toLowerCase().includes("conveyance"))
            .reduce((s, a) => s + parseFloat(a.amount ?? "0"), 0);
          const otherAllowances = allowances
            .filter((a) => !a.allowanceType.toLowerCase().includes("attendance") && !a.allowanceType.toLowerCase().includes("conveyance"))
            .map((a) => `${a.allowanceType}: ${a.amount}`)
            .join("; ");

          let probationEndDate: string | null = null;
          if (emp.commencementDate && emp.probationPeriod) {
            const days = parseInt(emp.probationPeriod, 10);
            if (!isNaN(days)) {
              const d = new Date(emp.commencementDate);
              d.setDate(d.getDate() + days);
              probationEndDate = d.toISOString();
            }
          }

          return {
            division: cycleSubdiv?.lobName ?? emp.subdivisionCode ?? emp.divisionCode ?? "Unknown",
            employeeNo: emp.employeeNo,
            nameWithInitials: emp.nameWithInitials ?? null,
            fullName: emp.fullName,
            permanentAddress: emp.permanentAddress ? formatAddress(emp.permanentAddress) : null,
            residentialAddress: emp.residentialAddress ? formatAddress(emp.residentialAddress) : null,
            dateOfBirth: emp.dateOfBirth ? new Date(emp.dateOfBirth).toISOString() : null,
            nicNumber: emp.isPassport ? null : emp.nicOrPassport,
            passportNumber: emp.isPassport ? emp.nicOrPassport : null,
            gender: emp.gender ?? null,
            civilStatus: emp.maritalStatus ?? null,
            email: emp.email ?? null,
            mobileNumber: emp.contactNumber ?? null,
            dateOfJoin: emp.commencementDate ? new Date(emp.commencementDate).toISOString() : null,
            probationEndDate,
            designation: emp.designation?.title ?? null,
            basicSalary: p.basicSalary,
            attendanceAllowancePerDay: String(round2(attendanceAllowance)),
            conveyanceAllowanceFixed: String(round2(conveyanceAllowance)),
            otherAllowances: otherAllowances || null,
          };
        });
        rows.sort((a, b) => a.division.localeCompare(b.division));
        return rows;
      }

      case "BankPaymentSummary": {
        const hasAccount = (emp: any) =>
          !!(emp.bankAccountNumber && emp.bankAccountNumber.trim() !== "") &&
          !!(emp.bankCode && emp.bankCode.trim() !== "") &&
          !!(emp.branchCode && emp.branchCode.trim() !== "");
        const isSampath = (emp: any) =>
          (emp.bankName ?? "").toLowerCase().includes("sampath");

        const usdBankRows = payrolls.filter(
          (p) => (p.employee as any).currencyType === "USD" && hasAccount(p.employee),
        );
        const lkrBankRows = payrolls.filter(
          (p) => (p.employee as any).currencyType === "LKR" && hasAccount(p.employee),
        );
        const usdSampathRows = usdBankRows.filter((p) => isSampath(p.employee));
        const usdOtherRows = usdBankRows.filter((p) => !isSampath(p.employee));
        const cashRows = payrolls.filter((p) => !hasAccount(p.employee));
        const zeroSalaryRows = payrolls.filter((p) => parseFloat(p.netSalary) === 0);
        const allBankRows = [...usdBankRows, ...lkrBankRows];
        const sumNet = (rows: typeof payrolls) =>
          String(round2(rows.reduce((s, p) => s + parseFloat(p.netSalary), 0)));

        return {
          usd: { total: sumNet(usdBankRows), count: usdBankRows.length },
          lkr: { total: sumNet(lkrBankRows), count: lkrBankRows.length },
          usdSampath: { total: sumNet(usdSampathRows), count: usdSampathRows.length },
          usdOther: { total: sumNet(usdOtherRows), count: usdOtherRows.length },
          cashMode: { total: sumNet(cashRows), count: cashRows.length },
          zeroSalaryCount: zeroSalaryRows.length,
          totalBankTransfers: { total: sumNet(allBankRows), count: allBankRows.length },
        };
      }

      case "Summary":
      default: {
        type DivAcc = {
          headCount: number; basicSalary: number; conveyanceAllowance: number;
          conveyanceAdj: number; noPay: number; phOt: number; salaryAdjustment: number;
          overTime: number; edpIncentive: number; additionalDayPayment: number;
          epfEmployee: number; stampDuty: number; grossSalary: number;
          totalDeduction: number; netSalary: number; epfEmployer: number; etfEmployer: number;
        };

        const divMap = new Map<string, DivAcc>();
        for (const p of payrolls) {
          const emp = p.employee as any;
          const cycleSubdiv = (p.cycle as any)?.subdivision;
          const division = cycleSubdiv?.lobName ?? emp.subdivisionCode ?? emp.divisionCode ?? "Unknown";
          const earning = (t: string) =>
            parseFloat((p.earnings as any[]).find((e: any) => e.type === t)?.amount ?? "0");
          const deduction = (t: string) =>
            parseFloat((p.deductions as any[]).find((d: any) => d.type === t)?.amount ?? "0");
          const acc: DivAcc = divMap.get(division) ?? {
            headCount: 0, basicSalary: 0, conveyanceAllowance: 0, conveyanceAdj: 0,
            noPay: 0, phOt: 0, salaryAdjustment: 0, overTime: 0, edpIncentive: 0,
            additionalDayPayment: 0, epfEmployee: 0, stampDuty: 0, grossSalary: 0,
            totalDeduction: 0, netSalary: 0, epfEmployer: 0, etfEmployer: 0,
          };
          acc.headCount              += 1;
          acc.basicSalary            += parseFloat(p.basicSalary);
          acc.conveyanceAllowance    += earning("CONVEYANCE_ALLOWANCE");
          acc.conveyanceAdj          += earning("CONVEYANCE_ALLOWANCE_ADJUSTMENT");
          acc.noPay                  += deduction("NO_PAY");
          acc.phOt                   += earning("PUBLIC_HOLIDAY");
          acc.salaryAdjustment       += earning("ANNUAL_LEAVE_ENCASHMENT") + earning("VARIABLE_ALLOWANCE");
          acc.overTime               += earning("OT") + earning("DOUBLE_OT");
          acc.edpIncentive           += earning("EDP") + earning("INCENTIVE");
          acc.additionalDayPayment   += earning("EARN_LEAVE_PAYMENT") + earning("MERCANTILE_DAY") + earning("POYA_DAY") + earning("OFF_DAY");
          acc.epfEmployee            += parseFloat(p.epfEmployee);
          acc.stampDuty              += deduction("STAMP_DUTY");
          acc.grossSalary            += parseFloat(p.grossSalary);
          acc.totalDeduction         += parseFloat(p.totalDeduction);
          acc.netSalary              += parseFloat(p.netSalary);
          acc.epfEmployer            += parseFloat(p.epfEmployer);
          acc.etfEmployer            += parseFloat(p.etfEmployer);
          divMap.set(division, acc);
        }

        const s2 = (n: number) => String(round2(n));
        const divisions = Array.from(divMap.entries())
          .sort(([a], [b]) => a.localeCompare(b))
          .map(([division, d]) => ({
            division,
            headCount:            d.headCount,
            basicSalary:          s2(d.basicSalary),
            conveyanceAllowance:  s2(d.conveyanceAllowance),
            conveyanceAdj:        s2(d.conveyanceAdj),
            noPay:                s2(d.noPay),
            phOt:                 s2(d.phOt),
            salaryAdjustment:     s2(d.salaryAdjustment),
            overTime:             s2(d.overTime),
            edpIncentive:         s2(d.edpIncentive),
            additionalDayPayment: s2(d.additionalDayPayment),
            epfEmployee:          s2(d.epfEmployee),
            stampDuty:            s2(d.stampDuty),
            grossSalary:          s2(d.grossSalary),
            totalDeduction:       s2(d.totalDeduction),
            netSalary:            s2(d.netSalary),
            totalEpf:             s2(d.epfEmployee + d.epfEmployer),
            epfEmployer:          s2(d.epfEmployer),
            etfEmployer:          s2(d.etfEmployer),
          }));

        const sumCol = (key: keyof (typeof divisions)[0]) =>
          s2(divisions.reduce((acc, r) => acc + parseFloat(String(r[key])), 0));

        return {
          divisions,
          totals: {
            headCount:            divisions.reduce((s, r) => s + r.headCount, 0),
            basicSalary:          sumCol("basicSalary"),
            conveyanceAllowance:  sumCol("conveyanceAllowance"),
            conveyanceAdj:        sumCol("conveyanceAdj"),
            noPay:                sumCol("noPay"),
            phOt:                 sumCol("phOt"),
            salaryAdjustment:     sumCol("salaryAdjustment"),
            overTime:             sumCol("overTime"),
            edpIncentive:         sumCol("edpIncentive"),
            additionalDayPayment: sumCol("additionalDayPayment"),
            epfEmployee:          sumCol("epfEmployee"),
            stampDuty:            sumCol("stampDuty"),
            grossSalary:          sumCol("grossSalary"),
            totalDeduction:       sumCol("totalDeduction"),
            netSalary:            sumCol("netSalary"),
            totalEpf:             sumCol("totalEpf"),
            epfEmployer:          sumCol("epfEmployer"),
            etfEmployer:          sumCol("etfEmployer"),
          },
        };
      }
    }
  }

  /* -------------------------------------------------------------------------- */
  /*                       PAYROLL CONFIRMATION                                 */
  /* -------------------------------------------------------------------------- */

  async confirmPayroll(payrollId: string, userId: string) {
    const payroll = await this.repository.findPayrollById(payrollId);
    if (!payroll) throw new ErrorHandler("Payroll not found", 404);

    const cycle = await this.repository.findCycleById((payroll as any).cycleId);
    if (cycle?.status !== PayrollStatus.PAID)
      throw new ErrorHandler("Payroll can only be confirmed after the cycle is PAID", 400);

    // Verify this employee owns this payroll
    const employeeId = await this.resolveEmployeeIdByUserEmail(
      await prisma.user.findUnique({ where: { id: userId }, select: { email: true } }).then((u) => u?.email ?? ""),
    );
    if ((payroll as any).employeeId !== employeeId)
      throw new ErrorHandler("You can only confirm your own payroll", 403);

    const existing = await this.repository.findConfirmationByPayroll(payrollId);
    if (existing?.confirmedAt) throw new ErrorHandler("Payroll already confirmed", 409);

    return this.repository.upsertConfirmation({
      cycleId: (payroll as any).cycleId,
      payrollId,
      employeeId,
    });
  }

  async getConfirmationStatus(cycleId: string) {
    const cycle = await this.repository.findCycleById(cycleId);
    if (!cycle) throw new ErrorHandler("Payroll cycle not found", 404);

    const [allPayrolls, confirmed, unconfirmedPayrolls] = await Promise.all([
      this.repository.countPayrollsByCycle(cycleId),
      this.repository.findConfirmationsByCycle(cycleId),
      this.repository.findUnconfirmedPayrolls(cycleId),
    ]);

    // Resolve subdivision name for display
    const subdivision = (cycle as any).subdivisionCode
      ? await prisma.subDivisions.findUnique({
        where: { lobCode: (cycle as any).subdivisionCode },
        select: { lobCode: true, lobName: true },
      })
      : null;

    const unconfirmed = unconfirmedPayrolls.map((p: any) => ({
      payrollId: p.id,
      employeeId: p.employee?.id,
      employeeName: p.employee?.fullName,
      employeeNo: p.employee?.employeeNo,
      email: p.employee?.email,
      subdivisionCode: (cycle as any).subdivisionCode ?? p.employee?.subdivisionCode,
      subdivisionName: subdivision?.lobName ?? null,
      reminderCount: p.confirmation?.reminderCount ?? 0,
      reminderSentAt: p.confirmation?.reminderSentAt ?? null,
      escalatedAt: p.confirmation?.escalatedAt ?? null,
    }));

    return {
      cycleId,
      subdivisionCode: (cycle as any).subdivisionCode ?? null,
      subdivisionName: subdivision?.lobName ?? null,
      totalPayrolls: allPayrolls,
      confirmedCount: confirmed.length,
      pendingCount: unconfirmed.length,
      confirmations: confirmed,
      unconfirmed,
    };
  }

  /* -------------------------------------------------------------------------- */
  /*                         PAYROLL EXCEPTION                                  */
  /* -------------------------------------------------------------------------- */

  async raiseException(
    cycleId: string,
    employeeId: string,
    type: string,
    description: string,
    raisedBy: string,
  ) {
    const cycle = await this.repository.findCycleById(cycleId);
    if (!cycle) throw new ErrorHandler("Payroll cycle not found", 404);

    return this.repository.createException({ cycleId, employeeId, type, description, raisedBy });
  }

  async getExceptionsByCycle(cycleId: string) {
    const cycle = await this.repository.findCycleById(cycleId);
    if (!cycle) throw new ErrorHandler("Payroll cycle not found", 404);
    return this.repository.findExceptionsByCycle(cycleId);
  }

  async resolveException(id: string, resolvedBy: string, resolution: string) {
    const exception = await this.repository.findExceptionById(id);
    if (!exception) throw new ErrorHandler("Exception not found", 404);
    if (exception.status === "RESOLVED")
      throw new ErrorHandler("Exception is already resolved", 400);
    return this.repository.resolveException(id, resolvedBy, resolution);
  }

  /* -------------------------------------------------------------------------- */
  /*                        REVIEWER ASSIGNMENT                                 */
  /* -------------------------------------------------------------------------- */

  async assignReviewer(subdivisionCode: string, reviewerId: string, assignedBy: string) {
    const reviewer = await prisma.user.findUnique({
      where: { id: reviewerId },
      select: { id: true, name: true, role: true },
    });
    if (!reviewer) throw new ErrorHandler("Reviewer user not found", 404);
    if (reviewer.role !== Role.PAYROLL_ANALYST)
      throw new ErrorHandler("The specified user does not have the PAYROLL_ANALYST role", 400);

    return this.repository.upsertReviewerAssignment(subdivisionCode, reviewerId, assignedBy);
  }

  async getReviewerAssignment(subdivisionCode: string) {
    const assignment = await this.repository.findReviewerAssignment(subdivisionCode);
    if (!assignment) throw new ErrorHandler("No reviewer assigned for this subdivision", 404);

    const reviewer = await prisma.user.findUnique({
      where: { id: assignment.reviewerId },
      select: { id: true, name: true, role: true },
    });

    return { ...assignment, reviewer };
  }

  /* -------------------------------------------------------------------------- */
  /*                          REVIEW CHECKLIST                                  */
  /* -------------------------------------------------------------------------- */

  async updateChecklistItem(
    cycleId: string,
    reviewerId: string,
    item: ChecklistItem,
    status: "VERIFIED" | "FLAGGED",
    note?: string,
  ) {
    const cycle = await this.repository.findCycleById(cycleId);
    if (!cycle) throw new ErrorHandler("Payroll cycle not found", 404);
    if (cycle.status !== PayrollStatus.PAYROLL_PROCESSING)
      throw new ErrorHandler("Checklist can only be updated during PAYROLL_PROCESSING stage", 400);

    const assignment = await this.repository.findReviewerAssignment(cycle.subdivisionCode);
    if (!assignment || assignment.reviewerId !== reviewerId)
      throw new ErrorHandler("You are not the assigned for this subdivision", 403);

    return this.repository.upsertChecklistItem(cycleId, reviewerId, item, status, note);
  }

  async getChecklist(cycleId: string) {
    const cycle = await this.repository.findCycleById(cycleId);
    if (!cycle) throw new ErrorHandler("Payroll cycle not found", 404);

    const items = await this.repository.findChecklistByCycle(cycleId);
    const isComplete = items.length === 6 && items.every((i: any) => i.status !== "PENDING");

    return { cycleId, isComplete, items };
  }

  async listUsersByRole(role: string) {
    return prisma.user.findMany({
      where: { role },
      select: { id: true, name: true, email: true },
      orderBy: { name: "asc" },
    });
  }

  async getSidebarStats() {
    const pendingDiscontinuations = await prisma.employeeDiscontinuation.count({
      where: {
        status: "PENDING_CHECKLIST",
        OR: [
          { isFinalSalarySettled: false },
          { isEpfEtfClaimed: false },
        ],
      },
    });

    return {
      pendingDiscontinuations,
    };
  }

  /* -------------------------------------------------------------------------- */
  /*                    MONTHLY INTERNAL TRANSFERS REPORT                       */
  /* -------------------------------------------------------------------------- */

  private formatIsoDate(value: Date | string | null | undefined): string {
    if (!value) return "";
    const d = new Date(value);
    if (Number.isNaN(d.getTime())) return "";
    return d.toISOString().slice(0, 10);
  }

  private formatEnumLabel(value: string | null | undefined): string {
    if (!value) return "";
    return value
      .toLowerCase()
      .split("_")
      .map((part) => part.charAt(0).toUpperCase() + part.slice(1))
      .join(" ");
  }

  private resolveTransferType(
    fromSub?: { division: { id: string; companyName: string } },
    toSub?: { division: { id: string; companyName: string } },
  ): string {
    if (!fromSub?.division?.id || !toSub?.division?.id) return "";
    return fromSub.division.id === toSub.division.id ? "Intra-Division" : "Inter-Division";
  }

  private async buildMonthlyInternalTransferRows(
    query: MonthlyInternalTransferReportQuery,
  ): Promise<InternalTransferReportRow[]> {
    const {
      transferRequests,
      internalTransfers,
      subdivisions,
      designations,
      departments,
      users,
    } = await this.repository.findMonthlyInternalTransfers(query);

    const subdivMap = new Map(subdivisions.map((s) => [s.lobCode, s]));
    const desigMap = new Map(designations.map((d) => [d.id, d]));
    const deptMap = new Map(departments.map((d) => [d.id, d.name]));
    const userMap = new Map(users.map((u) => [u.id, u.name]));

    const makeMatchKey = (
      employeeId: string,
      fromSub: string | null | undefined,
      toSub: string | null | undefined,
      dateVal: Date | null | undefined,
    ) => `${employeeId}|${fromSub ?? ""}|${toSub ?? ""}|${this.formatIsoDate(dateVal)}`;

    const historyByExactKey = new Map<string, (typeof internalTransfers)[number]>();
    const historyByPairKey = new Map<string, (typeof internalTransfers)[number]>();
    for (const hist of internalTransfers) {
      const exactKey = makeMatchKey(
        hist.employeeId,
        hist.fromSubdivisionCode,
        hist.toSubdivisionCode,
        hist.transferDate,
      );
      if (!historyByExactKey.has(exactKey)) historyByExactKey.set(exactKey, hist);

      const pairKey = `${hist.employeeId}|${hist.fromSubdivisionCode ?? ""}|${hist.toSubdivisionCode ?? ""}`;
      if (!historyByPairKey.has(pairKey)) historyByPairKey.set(pairKey, hist);
    }

    const matchedHistoryIds = new Set<string>();
    const rows: InternalTransferReportRow[] = [];

    for (const tr of transferRequests) {
      const emp = tr.employee;
      const effectiveDt = tr.effectiveTransferDate ?? tr.transferDate;
      const isCompleted = tr.stage === "COMPLETED";

      const exactKey = makeMatchKey(
        tr.employeeId,
        tr.fromSubdivisionCode,
        tr.toSubdivisionCode,
        effectiveDt,
      );
      const pairKey = `${tr.employeeId}|${tr.fromSubdivisionCode}|${tr.toSubdivisionCode}`;
      const matchedHist =
        historyByExactKey.get(exactKey) ??
        (isCompleted ? historyByPairKey.get(pairKey) : undefined);
      if (matchedHist) matchedHistoryIds.add(matchedHist.id);

      const fromSub = subdivMap.get(tr.fromSubdivisionCode);
      const toSub = subdivMap.get(tr.toSubdivisionCode);

      const fromMapping = emp.subordinateMappings.find(
        (m) => m.subdivisionCode === tr.fromSubdivisionCode,
      );
      const toMapping = emp.subordinateMappings.find(
        (m) => m.subdivisionCode === tr.toSubdivisionCode,
      );

      const fromDesig = matchedHist?.fromDesignationId
        ? desigMap.get(matchedHist.fromDesignationId)
        : !isCompleted
          ? emp.designation
          : undefined;

      const toDesigId = tr.moveIn?.designationId ?? tr.newDesignationId ?? matchedHist?.toDesignationId;
      const toDesig = toDesigId ? desigMap.get(toDesigId) : undefined;

      const currentDepartment = isCompleted
        ? (fromMapping?.departmentId ? deptMap.get(fromMapping.departmentId) : undefined) ??
          fromDesig?.department?.name ??
          ""
        : emp.department?.name ??
          (fromMapping?.departmentId ? deptMap.get(fromMapping.departmentId) : undefined) ??
          fromDesig?.department?.name ??
          "";

      const currentDesignation = fromDesig?.title ?? "";

      const currentReportingManager =
        fromMapping?.supervisor?.name ??
        (!isCompleted ? emp.subordinateMappings[0]?.supervisor?.name : undefined) ??
        "";

      const newDepartment =
        (tr.moveIn?.departmentId ? deptMap.get(tr.moveIn.departmentId) : undefined) ??
        toDesig?.department?.name ??
        (isCompleted && emp.subdivisionCode === tr.toSubdivisionCode ? emp.department?.name : undefined) ??
        "";

      const newDesignation =
        toDesig?.title ??
        (isCompleted && emp.subdivisionCode === tr.toSubdivisionCode ? emp.designation?.title : undefined) ??
        "";

      const newReportingManager =
        (tr.moveIn?.reportingManagerUserId
          ? userMap.get(tr.moveIn.reportingManagerUserId)
          : undefined) ??
        toMapping?.supervisor?.name ??
        "";

      rows.push({
        id: tr.id,
        source: "TRANSFER_REQUEST",
        status: isCompleted ? "Completed" : "In Progress",
        employeeNo: emp.employeeNo ?? emp.employeeId ?? "",
        fullName: emp.fullName ?? "",
        nicOrPassport: emp.nicOrPassport ?? "",
        employmentStatus: this.formatEnumLabel(emp.employmentStatus),
        currentDivision: fromSub?.division?.companyName ?? "",
        currentClientLob: fromSub?.lobName ?? "",
        currentSubdivision: fromSub?.lobCode ?? tr.fromSubdivisionCode ?? "",
        currentDepartment,
        currentDesignation,
        currentReportingManager,
        newDivision: toSub?.division?.companyName ?? "",
        newClientLob: toSub?.lobName ?? "",
        newSubdivision: toSub?.lobCode ?? tr.toSubdivisionCode ?? "",
        newDepartment,
        newDesignation,
        newReportingManager,
        effectiveDate: this.formatIsoDate(effectiveDt),
        requestDate: this.formatIsoDate(tr.createdAt),
        reason: tr.reason ?? tr.remarks ?? matchedHist?.remarks ?? "",
        transferType: this.resolveTransferType(fromSub, toSub),
      });
    }

    for (const hist of internalTransfers) {
      if (matchedHistoryIds.has(hist.id)) continue;

      const emp = hist.employee;
      const fromSub = hist.fromSubdivisionCode ? subdivMap.get(hist.fromSubdivisionCode) : undefined;
      const toSub = hist.toSubdivisionCode ? subdivMap.get(hist.toSubdivisionCode) : undefined;

      const fromMapping = hist.fromSubdivisionCode
        ? emp.subordinateMappings.find((m) => m.subdivisionCode === hist.fromSubdivisionCode)
        : undefined;
      const toMapping = hist.toSubdivisionCode
        ? emp.subordinateMappings.find((m) => m.subdivisionCode === hist.toSubdivisionCode)
        : undefined;

      const fromDesig = hist.fromDesignationId ? desigMap.get(hist.fromDesignationId) : undefined;
      const toDesig = hist.toDesignationId ? desigMap.get(hist.toDesignationId) : undefined;

      const currentDepartment =
        (fromMapping?.departmentId ? deptMap.get(fromMapping.departmentId) : undefined) ??
        fromDesig?.department?.name ??
        "";

      const newDepartment =
        toDesig?.department?.name ??
        (toMapping?.departmentId ? deptMap.get(toMapping.departmentId) : undefined) ??
        (hist.toSubdivisionCode && emp.subdivisionCode === hist.toSubdivisionCode
          ? emp.department?.name
          : undefined) ??
        "";

      rows.push({
        id: hist.id,
        source: "TRANSFER_HISTORY",
        status: "Completed",
        employeeNo: emp.employeeNo ?? hist.employeeNo ?? emp.employeeId ?? "",
        fullName: emp.fullName ?? "",
        nicOrPassport: emp.nicOrPassport ?? "",
        employmentStatus: this.formatEnumLabel(emp.employmentStatus),
        currentDivision: fromSub?.division?.companyName ?? "",
        currentClientLob: fromSub?.lobName ?? "",
        currentSubdivision: fromSub?.lobCode ?? hist.fromSubdivisionCode ?? "",
        currentDepartment,
        currentDesignation: fromDesig?.title ?? "",
        currentReportingManager: fromMapping?.supervisor?.name ?? "",
        newDivision: toSub?.division?.companyName ?? "",
        newClientLob: toSub?.lobName ?? "",
        newSubdivision: toSub?.lobCode ?? hist.toSubdivisionCode ?? "",
        newDepartment,
        newDesignation:
          toDesig?.title ??
          (hist.toSubdivisionCode && emp.subdivisionCode === hist.toSubdivisionCode
            ? emp.designation?.title
            : undefined) ??
          "",
        newReportingManager: toMapping?.supervisor?.name ?? "",
        effectiveDate: this.formatIsoDate(hist.transferDate),
        requestDate: this.formatIsoDate(hist.createdAt),
        reason: hist.remarks ?? "",
        transferType: this.resolveTransferType(fromSub, toSub),
      });
    }

    rows.sort((a, b) => {
      const dateCmp = a.effectiveDate.localeCompare(b.effectiveDate);
      if (dateCmp !== 0) return dateCmp;
      return a.employeeNo.localeCompare(b.employeeNo);
    });

    return rows;
  }

  async getMonthlyInternalTransfersPreview(query: MonthlyInternalTransferReportQuery) {
    return this.buildMonthlyInternalTransferRows(query);
  }

  async exportMonthlyInternalTransfersReport(query: MonthlyInternalTransferReportQuery) {
    const rows = await this.buildMonthlyInternalTransferRows(query);
    const buffer = await generateInternalTransfersExcel(rows, "Internal Transfers");
    const monthPadded = String(query.month).padStart(2, "0");
    const scopePart =
      query.subdivisionCode && query.subdivisionCode !== "__ALL__"
        ? query.subdivisionCode
        : "All";
    const filename = `Internal_Transfers_${query.year}_${monthPadded}_${scopePart}.xlsx`;
    return { buffer, filename };
  }
}
