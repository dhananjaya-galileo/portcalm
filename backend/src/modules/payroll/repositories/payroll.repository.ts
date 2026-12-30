import {
  Prisma,
  PayrollStatus,
  RuleStatus,
  ApprovalAction,
} from "../../../../prisma/generated/prisma/client";
import { BaseRepository } from "../../../core/BaseRepository";
import { getPrismaClient, prisma } from "../../../lib/prisma";

export class PayrollRepository extends BaseRepository<any> {
  /* -------------------------------------------------------------------------- */
  /*                              PAYROLL CYCLE                                 */
  /* -------------------------------------------------------------------------- */

  async createCycle(
    data: Prisma.PayrollCycleCreateInput,
    tx?: Prisma.TransactionClient,
  ) {
    const client = getPrismaClient(tx);
    return client.payrollCycle.create({ data });
  }

  async findCycleById(id: string, tx?: Prisma.TransactionClient) {
    const client = getPrismaClient(tx);
    return client.payrollCycle.findUnique({
      where: { id },
      include: {
        payrolls: true,
        attendances: true,
        approvals: true,
        subdivision: { select: { lobCode: true, lobName: true, divisionHeadId: true } },
      },
    });
  }

  async findCycleByMonthYearSubdivision(
    month: number,
    year: number,
    subdivisionCode: string,
    tx?: Prisma.TransactionClient,
  ) {
    const client = getPrismaClient(tx);
    return client.payrollCycle.findUnique({
      where: { month_year_subdivisionCode: { month, year, subdivisionCode } },
    });
  }

  async findCyclePayPeriodsForMonth(month: number, year: number) {
    return prisma.payrollCycle.findMany({
      where: { month, year },
      select: { subdivisionCode: true, startDate: true, endDate: true },
    });
  }

  async findAllCycles(params?: {
    skip?: number;
    take?: number;
    where?: Prisma.PayrollCycleWhereInput;
    orderBy?: Prisma.PayrollCycleOrderByWithRelationInput;
  }) {
    const { skip, take, where, orderBy } = params || {};
    return prisma.payrollCycle.findMany({
      skip,
      take,
      where,
      include: {
        subdivision: { select: { lobCode: true, lobName: true } },
      },
      orderBy: orderBy || [{ year: "desc" }, { month: "desc" }],
    });
  }

  async countCycles(where?: Prisma.PayrollCycleWhereInput) {
    return prisma.payrollCycle.count({ where });
  }

  async updateCycleStatus(
    id: string,
    status: PayrollStatus,
    tx?: Prisma.TransactionClient,
  ) {
    const client = getPrismaClient(tx);
    return client.payrollCycle.update({ where: { id }, data: { status } });
  }

  async updateCyclePayPeriod(id: string, startDate: Date, endDate: Date) {
    return prisma.payrollCycle.update({ where: { id }, data: { startDate, endDate } });
  }

  /* -------------------------------------------------------------------------- */
  /*                          PAYROLL APPROVAL                                  */
  /* -------------------------------------------------------------------------- */

  async createApproval(
    data: {
      cycleId: string;
      stage: PayrollStatus;
      action: ApprovalAction;
      actorId: string;
      comment?: string;
    },
    tx?: Prisma.TransactionClient,
  ) {
    const client = getPrismaClient(tx);
    return client.payrollApproval.create({ data });
  }

  async findApprovalsByCycle(cycleId: string) {
    const approvals = await prisma.payrollApproval.findMany({
      where: { cycleId },
      orderBy: { createdAt: "asc" },
    });

    const enriched = await Promise.all(
      approvals.map(async (a) => {
        let actorName: string | null = null;
        let actorRole: string | null = null;
        if (a.actorId) {
          const user = await prisma.user.findUnique({
            where: { id: a.actorId },
            select: { name: true, role: true },
          });
          actorName = user?.name ?? null;
          actorRole = user?.role ?? null;
        }
        return { ...a, actorName, actorRole };
      }),
    );

    return enriched;
  }

  /* -------------------------------------------------------------------------- */
  /*                           PAYROLL ATTENDANCE                               */
  /* -------------------------------------------------------------------------- */

  async upsertAttendance(
    employeeId: string,
    cycleId: string,
    data: {
      noPayDays: number;
      otHours: number;
      doubleOtHours: number;
      phDays: number;
      edpDays: number;
      daysPresent?: number;
      daysAbsent?: number;
      leavePaid?: number;
      leaveUnpaid?: number;
      lateMinutes?: number;
      earlyMinutes?: number;
      lateDeductionAmount?: number;
      loanDeduction?: number;
      mercantileDays?: number;
      poyaDays?: number;
      offDaysWorked?: number;
      incentiveAmount?: number;
      variableAllowanceAmount?: number;
      conveyanceAllowanceAmount?: number;
      balanceAnnualLeaveDays?: number;
      salaryAdjustmentArrears?: number;
      noPayArrears?: number;
    },
    tx?: Prisma.TransactionClient,
  ) {
    const client = getPrismaClient(tx);
    return client.payrollAttendance.upsert({
      where: { employeeId_cycleId: { employeeId, cycleId } },
      create: {
        ...data,
        employee: { connect: { id: employeeId } },
        cycle: { connect: { id: cycleId } },
      },
      update: { ...data },
    });
  }

  async deleteAttendancesNotInList(
    cycleId: string,
    employeeIds: string[],
    tx?: Prisma.TransactionClient,
  ) {
    const client = getPrismaClient(tx);
    return client.payrollAttendance.deleteMany({
      where: {
        cycleId,
        employeeId: { notIn: employeeIds },
      },
    });
  }

  async findAttendanceByEmployeeAndCycle(
    employeeId: string,
    cycleId: string,
    tx?: Prisma.TransactionClient,
  ) {
    const client = getPrismaClient(tx);
    return client.payrollAttendance.findUnique({
      where: { employeeId_cycleId: { employeeId, cycleId } },
    });
  }

  async findAttendancesByCycle(cycleId: string, tx?: Prisma.TransactionClient) {
    const client = getPrismaClient(tx);
    return client.payrollAttendance.findMany({
      where: { cycleId, employee: { isDeleted: false } },
      include: {
        employee: {
          select: {
            id: true,
            fullName: true,
            employeeId: true,
            employeeNo: true,
            nicOrPassport: true,
            basicSalary: true,
            commencementDate: true,
            dateOfInactive: true,
            shiftTime: true,
            bankAccountNumber: true,
            bankName: true,
            bankBranch: true,
            bankCode: true,
            branchCode: true,
            accountHolderName: true,
            divisionCode: true,
            subdivisionCode: true,
            epfEtfDeduction: true,
            isExpat: true,
            designation: { select: { title: true } },
            allowances: true,
            variablePays: true,
            documents: {
              where: { documentType: { in: ["BS", "BP", "BD"] } },
              select: { id: true, documentType: true, fileKey: true, uploadedAt: true },
            },
          },
        },
      },
    });
  }

  /* -------------------------------------------------------------------------- */
  /*                                PAYROLL                                     */
  /* -------------------------------------------------------------------------- */

  async createPayroll(
    data: Prisma.PayrollCreateInput,
    tx?: Prisma.TransactionClient,
  ) {
    const client = getPrismaClient(tx);
    return client.payroll.create({
      data,
      include: this.defaultPayrollIncludes(),
    });
  }

  async findPayrollById(id: string, tx?: Prisma.TransactionClient) {
    const client = getPrismaClient(tx);
    return client.payroll.findUnique({
      where: { id },
      include: this.defaultPayrollIncludes(),
    });
  }

  async findPayrollByEmployeeAndCycle(
    employeeId: string,
    cycleId: string,
    tx?: Prisma.TransactionClient,
  ) {
    const client = getPrismaClient(tx);
    return client.payroll.findUnique({
      where: { employeeId_cycleId: { employeeId, cycleId } },
      include: this.defaultPayrollIncludes(),
    });
  }

  async findPayrollsByCycle(
    cycleId: string,
    params?: { skip?: number; take?: number },
    tx?: Prisma.TransactionClient,
  ) {
    const client = getPrismaClient(tx);
    return client.payroll.findMany({
      where: { cycleId },
      skip: params?.skip,
      take: params?.take,
      include: this.defaultPayrollIncludes(),
      orderBy: { createdAt: "asc" },
    });
  }

  async findPayrollsByEmployee(
    employeeId: string,
    params?: { skip?: number; take?: number },
  ) {
    return prisma.payroll.findMany({
      where: { employeeId },
      skip: params?.skip,
      take: params?.take,
      include: {
        cycle: true,
        deductions: true,
        earnings: true,
        adjustments: true,
        confirmation: true,
      },
      orderBy: { createdAt: "desc" },
    });
  }

  async updatePayroll(
    id: string,
    data: Prisma.PayrollUpdateInput,
    tx?: Prisma.TransactionClient,
  ) {
    const client = getPrismaClient(tx);
    return client.payroll.update({
      where: { id },
      data,
      include: this.defaultPayrollIncludes(),
    });
  }

  async deletePayroll(id: string, tx?: Prisma.TransactionClient) {
    const client = getPrismaClient(tx);
    return client.payroll.delete({ where: { id } });
  }

  async countPayrollsByCycle(cycleId: string) {
    return prisma.payroll.count({ where: { cycleId } });
  }

  /* -------------------------------------------------------------------------- */
  /*                          PAYROLL ADJUSTMENTS                               */
  /* -------------------------------------------------------------------------- */

  async createAdjustment(
    data: {
      payrollId: string;
      field: string;
      oldValue: string;
      newValue: string;
      reason: string;
      adjustedBy: string;
    },
    tx?: Prisma.TransactionClient,
  ) {
    const client = getPrismaClient(tx);
    return client.payrollAdjustment.create({ data });
  }

  async findAdjustmentsByPayroll(payrollId: string) {
    return prisma.payrollAdjustment.findMany({
      where: { payrollId },
      orderBy: { createdAt: "desc" },
    });
  }

  /* -------------------------------------------------------------------------- */
  /*                          PAYROLL DEDUCTIONS                                */
  /* -------------------------------------------------------------------------- */

  async addManyDeductions(
    deductions: Prisma.PayrollDeductionCreateManyInput[],
    tx?: Prisma.TransactionClient,
  ) {
    const client = getPrismaClient(tx);
    return client.payrollDeduction.createMany({ data: deductions });
  }

  async deleteDeductionsByPayroll(
    payrollId: string,
    tx?: Prisma.TransactionClient,
  ) {
    const client = getPrismaClient(tx);
    return client.payrollDeduction.deleteMany({ where: { payrollId } });
  }

  /* -------------------------------------------------------------------------- */
  /*                           PAYROLL EARNINGS                                 */
  /* -------------------------------------------------------------------------- */

  async addManyEarnings(
    earnings: Prisma.PayrollEarningCreateManyInput[],
    tx?: Prisma.TransactionClient,
  ) {
    const client = getPrismaClient(tx);
    return client.payrollEarning.createMany({ data: earnings });
  }

  async deleteEarningsByPayroll(
    payrollId: string,
    tx?: Prisma.TransactionClient,
  ) {
    const client = getPrismaClient(tx);
    return client.payrollEarning.deleteMany({ where: { payrollId } });
  }

  /* -------------------------------------------------------------------------- */
  /*                         DIVISION PAYROLL RULES                            */
  /* -------------------------------------------------------------------------- */

  async createDivisionRule(
    data: Prisma.DivisionPayrollRuleCreateInput,
    tx?: Prisma.TransactionClient,
  ) {
    const client = getPrismaClient(tx);
    return client.divisionPayrollRule.create({ data });
  }

  async findDivisionRuleById(id: string, tx?: Prisma.TransactionClient) {
    const client = getPrismaClient(tx);
    return client.divisionPayrollRule.findUnique({ where: { id } });
  }

  async findActiveRule(cycleDate: Date, tx?: Prisma.TransactionClient) {
    const client = getPrismaClient(tx);
    return client.divisionPayrollRule.findFirst({
      where: {
        status: RuleStatus.ACTIVE,
        effectiveDate: { lte: cycleDate },
      },
      orderBy: { effectiveDate: "desc" },
    });
  }

  async findAllRules(params?: { skip?: number; take?: number }) {
    return prisma.divisionPayrollRule.findMany({
      skip: params?.skip,
      take: params?.take,
      orderBy: { version: "desc" },
    });
  }

  async countRules() {
    return prisma.divisionPayrollRule.count();
  }

  async getNextRuleVersion(): Promise<number> {
    const latest = await prisma.divisionPayrollRule.findFirst({
      orderBy: { version: "desc" },
      select: { version: true },
    });
    return (latest?.version ?? 0) + 1;
  }

  async supersedePreviousActiveRule(excludeId: string, tx?: Prisma.TransactionClient) {
    const client = getPrismaClient(tx);
    return client.divisionPayrollRule.updateMany({
      where: { status: RuleStatus.ACTIVE, id: { not: excludeId } },
      data: { status: RuleStatus.SUPERSEDED },
    });
  }

  /* -------------------------------------------------------------------------- */
  /*                              BANK FILES                                    */
  /* -------------------------------------------------------------------------- */

  async createBankFile(
    data: {
      cycleId: string;
      fileName: string;
      fileVersion: number;
      bankName?: string;
      generatedBy: string;
      filePath?: string;
    },
    tx?: Prisma.TransactionClient,
  ) {
    const client = getPrismaClient(tx);
    return client.bankFile.create({ data });
  }

  async findBankFilesByCycle(cycleId: string) {
    return prisma.bankFile.findMany({
      where: { cycleId },
      orderBy: { createdAt: "desc" },
    });
  }

  async getNextBankFileVersion(cycleId: string): Promise<number> {
    const latest = await prisma.bankFile.findFirst({
      where: { cycleId },
      orderBy: { fileVersion: "desc" },
      select: { fileVersion: true },
    });
    return (latest?.fileVersion ?? 0) + 1;
  }

  /* -------------------------------------------------------------------------- */
  /*                              REPORTS                                       */
  /* -------------------------------------------------------------------------- */

  async findPayrollsForReport(cycleId: string) {
    return prisma.payroll.findMany({
      where: { cycleId, employee: { isDeleted: false } },
      include: {
        employee: {
          select: {
            id: true,
            fullName: true,
            employeeId: true,
            employeeNo: true,
            basicSalary: true,
            divisionCode: true,
            bankName: true,
            bankCode: true,
            bankBranch: true,
            branchCode: true,
            swiftCode: true,
            bankAccountNumber: true,
            accountHolderName: true,
            permanentAddress: true,
            isExpat: true,
            nicOrPassport: true,
            isPassport: true,
            nameWithInitials: true,
            dateOfBirth: true,
            gender: true,
            maritalStatus: true,
            email: true,
            contactNumber: true,
            residentialAddress: true,
            commencementDate: true,
            probationPeriod: true,
            groupDateOfJoin: true,
            subdivisionCode: true,
            currencyType: true,
            designation: { select: { title: true } },
            allowances: { select: { allowanceType: true, amount: true } },
            resignations: {
              where: { status: "APPROVED" },
              orderBy: { createdAt: "desc" },
              take: 1,
              select: { confirmedLwd: true, proposedLwd: true },
            },
          },
        },
        cycle: {
          include: {
            subdivision: {
              select: { lobCode: true, lobName: true, divisionId: true },
            },
          },
        },
        deductions: true,
        earnings: true,
      },
      orderBy: { createdAt: "asc" },
    });
  }

  async findPayrollsForCompanyReport(divisionId: string, month: number, year: number) {
    return prisma.payroll.findMany({
      where: {
        cycle: {
          month,
          year,
          subdivision: { divisionId },
        },
      },
      include: {
        employee: {
          select: {
            id: true,
            fullName: true,
            employeeId: true,
            employeeNo: true,
            basicSalary: true,
            divisionCode: true,
            bankName: true,
            bankCode: true,
            bankBranch: true,
            branchCode: true,
            swiftCode: true,
            bankAccountNumber: true,
            accountHolderName: true,
            permanentAddress: true,
            isExpat: true,
            nicOrPassport: true,
            isPassport: true,
            nameWithInitials: true,
            dateOfBirth: true,
            gender: true,
            maritalStatus: true,
            email: true,
            contactNumber: true,
            residentialAddress: true,
            commencementDate: true,
            probationPeriod: true,
            groupDateOfJoin: true,
            subdivisionCode: true,
            currencyType: true,
            designation: { select: { title: true } },
            allowances: { select: { allowanceType: true, amount: true } },
            resignations: {
              where: { status: "APPROVED" },
              orderBy: { createdAt: "desc" },
              take: 1,
              select: { confirmedLwd: true, proposedLwd: true },
            },
          },
        },
        cycle: {
          include: {
            subdivision: {
              select: { lobCode: true, lobName: true, divisionId: true },
            },
          },
        },
        deductions: true,
        earnings: true,
      },
      orderBy: { createdAt: "asc" },
    });
  }

  async findExpatHealthCheckCompletion(subdivisionCode: string, fromDate?: Date, toDate?: Date) {
    return prisma.employee.findMany({
      where: {
        isDeleted: false,
        isExpat: true,
        subdivisionCode,
        ...(fromDate || toDate
          ? {
              visaImmigration: {
                some: {
                  relationWithCandidate: "SELF",
                  healthCheckAppointment: {
                    ...(fromDate && { gte: fromDate }),
                    ...(toDate && { lte: toDate }),
                  },
                },
              },
            }
          : {}),
      },
      select: {
        employeeNo: true,
        fullName: true,
        nicOrPassport: true,
        subdivisionCode: true,
        visaImmigration: {
          where: { relationWithCandidate: "SELF" },
          orderBy: { createdAt: "desc" },
          take: 1,
          select: { healthCheckAppointment: true, healthCheckAppointmentTime: true },
        },
      },
      orderBy: { fullName: "asc" },
    });
  }

  async findDiscontinuationsForCycle(cycleId: string) {
    const cycle = await prisma.payrollCycle.findUnique({ where: { id: cycleId } });
    if (!cycle) return [];

    let start: Date;
    let end: Date;
    if (cycle.startDate && cycle.endDate) {
      start = new Date(cycle.startDate);
      end = new Date(cycle.endDate);
    } else {
      start = new Date(cycle.year, cycle.month - 1, 1);
      end = new Date(cycle.year, cycle.month, 0, 23, 59, 59);
    }

    return prisma.employeeDiscontinuation.findMany({
      where: {
        lastWorkingDay: { gte: start, lte: end },
        employee: { subdivisionCode: cycle.subdivisionCode },
      },
      include: {
        employee: {
          select: {
            employeeNo: true,
            fullName: true,
            subdivisionCode: true,
            divisionCode: true,
            reasonForInactive: true,
            designation: { select: { title: true } },
          },
        },
        resignation: { select: { reason: true } },
        review: { select: { id: true } },
      },
      orderBy: [{ employee: { subdivisionCode: "asc" } }, { lastWorkingDay: "asc" }],
    });
  }

  async findAttendancesForReport(cycleId: string) {
    return prisma.payrollAttendance.findMany({
      where: { cycleId, employee: { isDeleted: false } },
      include: {
        employee: {
          select: {
            id: true,
            fullName: true,
            employeeId: true,
            employeeNo: true,
          },
        },
      },
    });
  }

  /* -------------------------------------------------------------------------- */
  /*                                ROSTER                                     */
  /* -------------------------------------------------------------------------- */

  async upsertRoster(
    subdivisionCode: string,
    data: {
      shiftStartTime: string;
      shiftEndTime: string;
      workingDays: number[];
      phTreatment: string;
      brandName?: string;
      logoUrl?: string;
      createdBy: string;
      updatedBy?: string;
    },
    tx?: Prisma.TransactionClient,
  ) {
    const client = getPrismaClient(tx);
    return client.roster.upsert({
      where: { subdivisionCode },
      create: { subdivisionCode, ...data } as any,
      update: { ...data, updatedBy: data.updatedBy ?? data.createdBy } as any,
    });
  }

  async findRosterBySubdivision(subdivisionCode: string) {
    return prisma.roster.findUnique({ where: { subdivisionCode } });
  }

  /* -------------------------------------------------------------------------- */
  /*                        PAYROLL CYCLE SCHEDULE                              */
  /* -------------------------------------------------------------------------- */

  async setSubdivisionCycleDays(
    subdivisionCode: string,
    cycleStartDay: number | null,
    cycleEndDay: number | null,
  ) {
    return prisma.subDivisions.update({
      where: { lobCode: subdivisionCode },
      data: { cycleStartDay, cycleEndDay },
      select: { lobCode: true, lobName: true, cycleStartDay: true, cycleEndDay: true },
    });
  }

  async findSubdivisionCycleDays(subdivisionCode: string) {
    return prisma.subDivisions.findUnique({
      where: { lobCode: subdivisionCode },
      select: { cycleStartDay: true, cycleEndDay: true },
    });
  }

  async findSubdivisionsWithSchedule() {
    return prisma.subDivisions.findMany({
      where: {
        isActive: true,
        cycleStartDay: { not: null },
        cycleEndDay: { not: null },
      },
      select: { lobCode: true, cycleStartDay: true, cycleEndDay: true },
    });
  }

  /* -------------------------------------------------------------------------- */
  /*                             PRIVATE UTILS                                  */
  /* -------------------------------------------------------------------------- */

  private defaultPayrollIncludes() {
    return {
      employee: {
        select: {
          id: true,
          fullName: true,
          employeeId: true,
          employeeNo: true,
          basicSalary: true,
          divisionCode: true,
          bankName: true,
          bankAccountNumber: true,
          bankBranch: true,
          branchCode: true,
          department: {
            select: { name: true },
          },
          designation: {
            select: { title: true },
          },
        },
      },
      cycle: true,
      deductions: true,
      earnings: true,
      adjustments: true,
    };
  }

  /* -------------------------------------------------------------------------- */
  /*                       PAYROLL CONFIRMATION                                 */
  /* -------------------------------------------------------------------------- */

  async createConfirmation(
    data: { cycleId: string; payrollId: string; employeeId: string },
    tx?: Prisma.TransactionClient,
  ) {
    const client = getPrismaClient(tx);
    return (client as any).payrollConfirmation.create({
      data: { ...data, confirmedAt: new Date() },
    });
  }

  async findConfirmationByPayroll(payrollId: string) {
    return (prisma as any).payrollConfirmation.findUnique({ where: { payrollId } });
  }

  async findConfirmationsByCycle(cycleId: string) {
    return (prisma as any).payrollConfirmation.findMany({
      where: { cycleId },
      include: {
        employee: { select: { id: true, fullName: true, employeeNo: true, employeeId: true } },
      },
      orderBy: { confirmedAt: "asc" },
    });
  }

  async upsertConfirmation(
    data: { cycleId: string; payrollId: string; employeeId: string },
    tx?: Prisma.TransactionClient,
  ) {
    const client = getPrismaClient(tx);
    return (client as any).payrollConfirmation.upsert({
      where: { payrollId: data.payrollId },
      update: { confirmedAt: new Date() },
      create: { ...data, confirmedAt: new Date() },
    });
  }

  async updateConfirmationReminder(
    payrollId: string,
    data: { reminderSentAt: Date; reminderCount: number; escalatedAt?: Date },
  ) {
    return (prisma as any).payrollConfirmation.update({ where: { payrollId }, data });
  }

  // Returns payrolls in the cycle where the employee has NOT confirmed yet.
  // Computes in application code so the query works before and after the confirmedAt migration.
  async findUnconfirmedPayrolls(cycleId: string) {
    const all = await (prisma as any).payroll.findMany({
      where: { cycleId, employee: { isDeleted: false } },
      include: {
        employee: {
          select: {
            id: true,
            fullName: true,
            employeeNo: true,
            email: true,
            subdivisionCode: true,
          },
        },
        confirmation: {
          select: { confirmedAt: true, reminderCount: true, reminderSentAt: true, escalatedAt: true },
        },
      },
    });
    // Exclude payrolls where the employee has already confirmed (confirmedAt is set)
    return all.filter((p: any) => !p.confirmation?.confirmedAt);
  }

  /* -------------------------------------------------------------------------- */
  /*                         PAYROLL EXCEPTION                                  */
  /* -------------------------------------------------------------------------- */

  async createException(
    data: {
      cycleId: string;
      employeeId: string;
      type: string;
      description: string;
      raisedBy: string;
    },
    tx?: Prisma.TransactionClient,
  ) {
    const client = getPrismaClient(tx);
    return (client as any).payrollException.create({ data });
  }

  async findExceptionsByCycle(cycleId: string) {
    return (prisma as any).payrollException.findMany({
      where: { cycleId, employee: { isDeleted: false } },
      include: {
        employee: { select: { id: true, fullName: true, employeeNo: true, employeeId: true } },
      },
      orderBy: { createdAt: "asc" },
    });
  }

  async findExceptionById(id: string) {
    return (prisma as any).payrollException.findUnique({ where: { id } });
  }

  async resolveException(
    id: string,
    resolvedBy: string,
    resolution: string,
    tx?: Prisma.TransactionClient,
  ) {
    const client = getPrismaClient(tx);
    return (client as any).payrollException.update({
      where: { id },
      data: { status: "RESOLVED", resolvedBy, resolution, resolvedAt: new Date() },
    });
  }

  async countOpenExceptions(cycleId: string): Promise<number> {
    return (prisma as any).payrollException.count({
      where: { cycleId, status: "OPEN" },
    });
  }

  /* -------------------------------------------------------------------------- */
  /*                        REVIEWER ASSIGNMENT                                 */
  /* -------------------------------------------------------------------------- */

  async upsertReviewerAssignment(
    subdivisionCode: string,
    reviewerId: string,
    assignedBy: string,
    tx?: Prisma.TransactionClient,
  ) {
    const client = getPrismaClient(tx);
    return client.payrollReviewerAssignment.upsert({
      where: { subdivisionCode },
      create: { subdivisionCode, reviewerId, assignedBy },
      update: { reviewerId, assignedBy },
    });
  }

  async findReviewerAssignment(subdivisionCode: string, tx?: Prisma.TransactionClient) {
    const client = getPrismaClient(tx);
    return client.payrollReviewerAssignment.findUnique({ where: { subdivisionCode } });
  }

  /* -------------------------------------------------------------------------- */
  /*                          REVIEW CHECKLIST                                  */
  /* -------------------------------------------------------------------------- */

  async upsertChecklistItem(
    cycleId: string,
    reviewerId: string,
    item: string,
    status: string,
    note?: string,
    tx?: Prisma.TransactionClient,
  ) {
    const client = getPrismaClient(tx);
    const resolvedAt = status !== "PENDING" ? new Date() : null;
    return (client as any).payrollReviewChecklist.upsert({
      where: { cycleId_item: { cycleId, item } },
      create: { cycleId, reviewerId, item, status, note, resolvedAt },
      update: { reviewerId, status, note, resolvedAt },
    });
  }

  async findChecklistByCycle(cycleId: string, tx?: Prisma.TransactionClient) {
    const client = getPrismaClient(tx);
    return (client as any).payrollReviewChecklist.findMany({
      where: { cycleId },
      orderBy: { item: "asc" },
    });
  }

  // Returns true only when every checklist item for the cycle is VERIFIED or FLAGGED (none PENDING)
  async isChecklistComplete(cycleId: string, tx?: Prisma.TransactionClient): Promise<boolean> {
    const client = getPrismaClient(tx);
    const pendingCount = await (client as any).payrollReviewChecklist.count({
      where: { cycleId, status: "PENDING" },
    });
    const totalCount = await (client as any).payrollReviewChecklist.count({
      where: { cycleId },
    });
    // Must have all 6 items AND none pending
    return totalCount === 6 && pendingCount === 0;
  }

  async findIncrementReportData(divisionId: string, month: number, year: number) {
    const subDivisions = await prisma.subDivisions.findMany({
      where: { divisionId },
      select: { lobCode: true, lobName: true },
    });
    const lobCodes = subDivisions.map((s) => s.lobCode);
    const lobNameMap = new Map(subDivisions.map((s) => [s.lobCode, s.lobName]));

    const startDate = new Date(year, month - 1, 1);
    const endDate = new Date(year, month, 0, 23, 59, 59, 999);

    const logs = await prisma.confirmationChangeLog.findMany({
      where: {
        documentType: { in: ["SAL-INC-CONF", "PROB-SAL-INC", "PERF-PROMO"] },
        effectiveDate: { gte: startDate, lte: endDate },
        employee: { subdivisionCode: { in: lobCodes } },
      },
      include: {
        employee: {
          select: {
            employeeNo: true,
            nameWithInitials: true,
            groupDateOfJoin: true,
            subdivisionCode: true,
          },
        },
      },
      orderBy: [{ employee: { subdivisionCode: "asc" } }, { effectiveDate: "asc" }],
    });

    return { logs, lobNameMap };
  }

  async findMonthlyInternalTransfers(params: {
    month: number;
    year: number;
    divisionId?: string;
    subdivisionCode?: string;
    status: "COMPLETED" | "IN_PROGRESS" | "ALL";
  }) {
    const { month, year, divisionId, subdivisionCode, status } = params;
    const startDate = new Date(Date.UTC(year, month - 1, 1, 0, 0, 0, 0));
    const endDate = new Date(Date.UTC(year, month, 0, 23, 59, 59, 999));

    let allowedCodes: string[] | undefined;
    if (subdivisionCode && subdivisionCode !== "__ALL__") {
      allowedCodes = [subdivisionCode];
    } else if (divisionId && divisionId !== "__ALL__") {
      const subdivs = await prisma.subDivisions.findMany({
        where: { divisionId },
        select: { lobCode: true },
      });
      allowedCodes = subdivs.map((s) => s.lobCode);
      if (allowedCodes.length === 0) {
        return {
          transferRequests: [],
          internalTransfers: [],
          subdivisions: [],
          designations: [],
          departments: [],
          users: [],
        };
      }
    }

    const employeeSelect = {
      id: true,
      employeeNo: true,
      employeeId: true,
      fullName: true,
      nicOrPassport: true,
      isPassport: true,
      employmentStatus: true,
      departmentId: true,
      designationId: true,
      divisionCode: true,
      subdivisionCode: true,
      department: { select: { id: true, name: true } },
      designation: {
        select: {
          id: true,
          title: true,
          department: { select: { id: true, name: true } },
        },
      },
      subordinateMappings: {
        orderBy: { createdAt: "desc" as const },
        select: {
          supervisorId: true,
          subdivisionCode: true,
          departmentId: true,
          createdAt: true,
          supervisor: { select: { id: true, name: true } },
        },
      },
    } satisfies Prisma.EmployeeSelect;

    const transferRequestAnd: Prisma.TransferRequestWhereInput[] = [
      {
        OR: [
          { effectiveTransferDate: { gte: startDate, lte: endDate } },
          { effectiveTransferDate: null, transferDate: { gte: startDate, lte: endDate } },
        ],
      },
      { employee: { isDeleted: false } },
    ];

    if (allowedCodes) {
      transferRequestAnd.push({
        OR: [
          { fromSubdivisionCode: { in: allowedCodes } },
          { toSubdivisionCode: { in: allowedCodes } },
        ],
      });
    }

    if (status === "COMPLETED") {
      transferRequestAnd.push({ stage: "COMPLETED" });
    } else if (status === "IN_PROGRESS") {
      transferRequestAnd.push({
        status: "IN_PROGRESS",
        stage: { not: "COMPLETED" },
      });
    } else {
      transferRequestAnd.push({
        status: { notIn: ["REJECTED", "CANCELLED"] },
      });
    }

    const includeHistory = status === "COMPLETED" || status === "ALL";
    const historyAnd: Prisma.EmployeeInternalTransferWhereInput[] = [
      { transferDate: { gte: startDate, lte: endDate } },
      { employee: { isDeleted: false } },
    ];
    if (allowedCodes) {
      historyAnd.push({
        OR: [
          { fromSubdivisionCode: { in: allowedCodes } },
          { toSubdivisionCode: { in: allowedCodes } },
        ],
      });
    }

    const [transferRequests, internalTransfers] = await Promise.all([
      prisma.transferRequest.findMany({
        where: { AND: transferRequestAnd },
        include: {
          employee: { select: employeeSelect },
          moveIn: {
            select: {
              designationId: true,
              departmentId: true,
              reportingManagerUserId: true,
            },
          },
        },
        orderBy: [{ effectiveTransferDate: "asc" }, { createdAt: "asc" }],
      }),
      includeHistory
        ? prisma.employeeInternalTransfer.findMany({
            where: { AND: historyAnd },
            include: {
              employee: { select: employeeSelect },
            },
            orderBy: [{ transferDate: "asc" }, { createdAt: "asc" }],
          })
        : Promise.resolve([]),
    ]);

    const subdivCodes = new Set<string>();
    const designationIds = new Set<string>();
    const departmentIds = new Set<string>();
    const userIds = new Set<string>();

    for (const tr of transferRequests) {
      if (tr.fromSubdivisionCode) subdivCodes.add(tr.fromSubdivisionCode);
      if (tr.toSubdivisionCode) subdivCodes.add(tr.toSubdivisionCode);
      if (tr.employee.subdivisionCode) subdivCodes.add(tr.employee.subdivisionCode);
      if (tr.newDesignationId) designationIds.add(tr.newDesignationId);
      if (tr.moveIn?.designationId) designationIds.add(tr.moveIn.designationId);
      if (tr.moveIn?.departmentId) departmentIds.add(tr.moveIn.departmentId);
      if (tr.moveIn?.reportingManagerUserId) userIds.add(tr.moveIn.reportingManagerUserId);
      for (const m of tr.employee.subordinateMappings) {
        if (m.departmentId) departmentIds.add(m.departmentId);
      }
    }

    for (const h of internalTransfers) {
      if (h.fromSubdivisionCode) subdivCodes.add(h.fromSubdivisionCode);
      if (h.toSubdivisionCode) subdivCodes.add(h.toSubdivisionCode);
      if (h.employee.subdivisionCode) subdivCodes.add(h.employee.subdivisionCode);
      if (h.fromDesignationId) designationIds.add(h.fromDesignationId);
      if (h.toDesignationId) designationIds.add(h.toDesignationId);
      for (const m of h.employee.subordinateMappings) {
        if (m.departmentId) departmentIds.add(m.departmentId);
      }
    }

    const [subdivisions, designations, departments, users] = await Promise.all([
      subdivCodes.size > 0
        ? prisma.subDivisions.findMany({
            where: { lobCode: { in: Array.from(subdivCodes) } },
            select: {
              lobCode: true,
              lobName: true,
              division: { select: { id: true, companyName: true, productCode: true } },
            },
          })
        : Promise.resolve([]),
      designationIds.size > 0
        ? prisma.designation.findMany({
            where: { id: { in: Array.from(designationIds) } },
            select: {
              id: true,
              title: true,
              department: { select: { id: true, name: true } },
            },
          })
        : Promise.resolve([]),
      departmentIds.size > 0
        ? prisma.department.findMany({
            where: { id: { in: Array.from(departmentIds) } },
            select: { id: true, name: true },
          })
        : Promise.resolve([]),
      userIds.size > 0
        ? prisma.user.findMany({
            where: { id: { in: Array.from(userIds) } },
            select: { id: true, name: true },
          })
        : Promise.resolve([]),
    ]);

    return {
      transferRequests,
      internalTransfers,
      subdivisions,
      designations,
      departments,
      users,
    };
  }
}
