import {
  ApprovalAction,
  OnboardingStatus,
  Prisma,
  TransferStage,
  TransferMoveOutStatus,
  TransferMoveInStatus,
} from "../../../../prisma/generated/prisma/client";
import { getPrismaClient, prisma } from "../../../lib/prisma";
import ErrorHandler from "../../../middlewares/errorHandler.middleware";

export class TransferRepository {
  /* =====================================================
     TRANSFER REQUEST
  ====================================================== */

  createTransferRequest(
    data: {
      employeeId: string;
      fromSubdivisionCode: string;
      toSubdivisionCode: string;
      initiatedBy: string;
      remarks?: string;
      effectiveTransferDate?: Date;
      reason?: string;
      newDesignationId?: string;
      newBasicSalary?: string;
      newGrade?: string;
    },
    tx?: Prisma.TransactionClient,
  ) {
    const client = getPrismaClient(tx);
    return client.transferRequest.create({
      data: {
        ...data,
        currentStepOrder: 1,
        status: OnboardingStatus.IN_PROGRESS,
      },
    });
  }

  getTransferRequestById(id: string, tx?: Prisma.TransactionClient) {
    const client = getPrismaClient(tx);
    return client.transferRequest.findUnique({
      where: { id },
      include: {
        employee: {
          select: {
            id: true,
            fullName: true,
            employeeNo: true,
            employeeId: true,
            divisionCode: true,
            subdivisionCode: true,
            designationId: true,
            basicSalary: true,
            grade: true,
            groupDateOfJoin: true,
            joiningDate: true,
            commencementDate: true,
            isExpat: true,
            department: { select: { id: true, name: true } },
            designation: { select: { id: true, title: true, level: true } },
            allowances: { select: { allowanceType: true, amount: true, currencyType: true } },
          },
        },
        transactions: {
          orderBy: { actedAt: "asc" },
          include: { actedByUser: { select: { id: true, name: true } } },
        },
        moveOut: true,
        moveIn: true,
      },
    });
  }

  updateTransferRequest(
    id: string,
    data: {
      currentStepOrder?: number;
      status?: OnboardingStatus;
      newDesignationId?: string;
      newBasicSalary?: string;
      newGrade?: string;
      transferDate?: Date;
      transferLetterUrl?: string;
      effectiveTransferDate?: Date;
      reason?: string;
      stage?: TransferStage;
      letterFileKey?: string;
      letterGeneratedBy?: string;
      letterGeneratedAt?: Date;
      letterApprovedBy?: string;
      letterApprovedAt?: Date;
    },
    tx?: Prisma.TransactionClient,
  ) {
    const client = getPrismaClient(tx);
    return client.transferRequest.update({ where: { id }, data });
  }

  /* =====================================================
     INTERNAL TRANSFER LETTER — settings (Super Admin)
  ====================================================== */

  async getLetterSettings() {
    const existing = await prisma.internalTransferLetterSettings.findFirst({
      orderBy: { createdAt: "asc" },
    });
    if (existing) return existing;
    return prisma.internalTransferLetterSettings.create({ data: { approverRole: "GM" } });
  }

  async updateLetterSettings(approverRole: string, updatedBy: string) {
    const existing = await this.getLetterSettings();
    return prisma.internalTransferLetterSettings.update({
      where: { id: existing.id },
      data: { approverRole, updatedBy },
    });
  }

  /* =====================================================
     INTERNAL TRANSFER LETTER — generation / approval queues
  ====================================================== */

  getPendingLetterGeneration() {
    return prisma.transferRequest.findMany({
      where: { stage: TransferStage.AWAITING_LETTER_GENERATION },
      include: {
        employee: { select: { id: true, fullName: true, employeeNo: true } },
      },
      orderBy: { updatedAt: "desc" },
    });
  }

  getPendingFinalApproval() {
    return prisma.transferRequest.findMany({
      where: { stage: TransferStage.AWAITING_FINAL_APPROVAL, status: OnboardingStatus.APPROVED },
      include: {
        employee: { select: { id: true, fullName: true, employeeNo: true } },
      },
      orderBy: { updatedAt: "desc" },
    });
  }

  /** History for the final approver — letters they've already approved or rejected */
  getFinalApprovalHistory() {
    return prisma.transferRequest.findMany({
      where: {
        OR: [
          { letterApprovedAt: { not: null } },
          { stage: TransferStage.AWAITING_FINAL_APPROVAL, status: OnboardingStatus.REJECTED },
        ],
      },
      include: {
        employee: { select: { id: true, fullName: true, employeeNo: true } },
        transactions: {
          where: { role: "FINAL_APPROVER" },
          orderBy: { actedAt: "desc" },
          include: { actedByUser: { select: { id: true, name: true, role: true } } },
        },
      },
      orderBy: { updatedAt: "desc" },
    });
  }

  /** Bulk-resolve name + role for a set of user ids — used to attribute plain
   * `*By` uuid columns (letterGeneratedBy/letterApprovedBy, TransferMoveOut's
   * submittedBy/approvedBy, TransferMoveIn's submittedBy) that aren't Prisma
   * relations, plus older TransferRequest rows that predate the
   * FINAL_APPROVER transaction log. */
  async getUsersByIds(userIds: string[]) {
    if (userIds.length === 0) return new Map<string, { name: string | null; role: string }>();
    const users = await prisma.user.findMany({
      where: { id: { in: userIds } },
      select: { id: true, name: true, role: true },
    });
    return new Map(users.map((u) => [u.id, { name: u.name, role: u.role }]));
  }

  getAllLetters() {
    return prisma.transferRequest.findMany({
      where: { letterGeneratedAt: { not: null } },
      include: {
        employee: { select: { id: true, fullName: true, employeeNo: true } },
      },
      orderBy: { updatedAt: "desc" },
    });
  }

  getEmployeeLetterFields(employeeId: string, tx?: Prisma.TransactionClient) {
    const client = getPrismaClient(tx);
    return client.employee.findUnique({
      where: { id: employeeId, isDeleted: false },
      select: {
        id: true,
        fullName: true,
        gender: true,
        commencementDate: true,
        contractEndDate: true,
        workLocation: true,
        permanentAddress: true,
        residentialAddress: true,
      },
    });
  }

  createEmployeeDocument(
    data: {
      employeeId: string;
      documentType: string;
      fileName: string;
      fileKey: string;
      fileSize?: number;
      mimeType?: string;
      isApproved?: boolean;
      approvedBy?: string;
      approvedAt?: Date;
    },
    tx?: Prisma.TransactionClient,
  ) {
    const client = getPrismaClient(tx);
    return client.employeeDocument.create({ data });
  }

  /* =====================================================
     SCOPED QUERIES (by subdivision)
  ====================================================== */

  /** Pending transfers for Old HRBP Head — scoped to fromSubdivisionCode */
  getPendingForHrbpHead(fromSubdivisionCodes: string[]) {
    return prisma.transferRequest.findMany({
      where: {
        fromSubdivisionCode: { in: fromSubdivisionCodes },
        currentStepOrder: 1,
        status: OnboardingStatus.IN_PROGRESS,
      },
      include: {
        employee: { select: { id: true, fullName: true, employeeNo: true, divisionCode: true } },
        transactions: { orderBy: { actedAt: "asc" } },
      },
      orderBy: { createdAt: "desc" },
    });
  }

  /** History for HRBP Head — transfers they've already acted on (no longer pending) */
  getHrbpHeadHistory(fromSubdivisionCodes: string[]) {
    return prisma.transferRequest.findMany({
      where: {
        fromSubdivisionCode: { in: fromSubdivisionCodes },
        status: { in: [OnboardingStatus.APPROVED, OnboardingStatus.REJECTED, OnboardingStatus.CANCELLED] },
      },
      include: {
        employee: { select: { id: true, fullName: true, employeeNo: true, divisionCode: true } },
        transactions: { orderBy: { actedAt: "asc" } },
      },
      orderBy: { updatedAt: "desc" },
    });
  }

  /** All transfers (all statuses) for a subdivision — used by Division ER list */
  getAllBySubdivision(subdivisionCodes: string[], field: "fromSubdivisionCode" | "toSubdivisionCode") {
    return prisma.transferRequest.findMany({
      where: { [field]: { in: subdivisionCodes } },
      include: {
        employee: { select: { id: true, fullName: true, employeeNo: true } },
        transactions: { orderBy: { actedAt: "asc" } },
      },
      orderBy: { createdAt: "desc" },
    });
  }

  /** History (approved/rejected/cancelled) for a subdivision — used by HRBP history tab */
  getHistoryBySubdivision(subdivisionCodes: string[], field: "fromSubdivisionCode" | "toSubdivisionCode") {
    return prisma.transferRequest.findMany({
      where: {
        [field]: { in: subdivisionCodes },
        status: { in: [OnboardingStatus.APPROVED, OnboardingStatus.REJECTED, OnboardingStatus.CANCELLED] },
      },
      include: {
        employee: { select: { id: true, fullName: true, employeeNo: true } },
        transactions: { orderBy: { actedAt: "asc" } },
      },
      orderBy: { updatedAt: "desc" },
    });
  }

  /* =====================================================
     APPROVAL TRANSACTIONS
  ====================================================== */

  createApprovalTransaction(
    data: {
      transferRequestId: string;
      stepOrder: number;
      role: string;
      action: ApprovalAction;
      actedBy: string;
      comment?: string;
    },
    tx?: Prisma.TransactionClient,
  ) {
    const client = getPrismaClient(tx);
    return client.transferApprovalTransaction.create({ data });
  }

  /* =====================================================
     EMPLOYEE NO / ID GENERATION
  ====================================================== */

  /**
   * Generates the next employeeNo and employeeId for a given subdivision,
   * using the same logic as onboarding (lobCode-paddedNumber).
   */
  async generateEmployeeIdentifiers(
    toSubdivisionCode: string,
    tx?: Prisma.TransactionClient,
  ): Promise<{ employeeNo: string; employeeId: string }> {
    const client = getPrismaClient(tx);

    const subdivision = await client.subDivisions.findUnique({
      where: { lobCode: toSubdivisionCode },
      select: { lobCode: true, employeeNoStart: true, employeeNoEnd: true },
    });

    if (!subdivision) {
      throw new ErrorHandler(`Subdivision "${toSubdivisionCode}" not found`, 404);
    }

    if (subdivision.employeeNoStart === null || subdivision.employeeNoStart === undefined) {
      throw new ErrorHandler(
        `No employee ID range configured for subdivision "${toSubdivisionCode}". Please set employeeNoStart and employeeNoEnd before approving a transfer.`,
       400);
    }

    const start = subdivision.employeeNoStart;
    const end = subdivision.employeeNoEnd;

    const result = await client.$queryRaw<{ employeeNo: string }[]>`
      SELECT "employeeNo"
      FROM "Employee"
      WHERE "subdivisionCode" = ${toSubdivisionCode}
        AND "employeeNo" IS NOT NULL
        AND "employeeNo" ~ '^([A-Za-z0-9]+-)?[0-9]+$'
      ORDER BY CAST(SUBSTRING("employeeNo" FROM '[0-9]+$') AS BIGINT) DESC
      LIMIT 1
    `;

    let nextNumber = start;
    if (result.length > 0 && result[0].employeeNo) {
      const match = result[0].employeeNo.match(/(\d+)$/);
      const lastNum = match ? parseInt(match[1], 10) : 0;
      if (lastNum >= start) {
        nextNumber = lastNum + 1;
      }
    }

    const padLength = end ? String(end).length : 2;
    const paddedNumber = String(nextNumber).padStart(padLength, "0");
    const fullId = `${subdivision.lobCode}-${paddedNumber}`;

    if (end !== null && end !== undefined && nextNumber > end) {
      // Range exceeded — use full compound string for both
      return { employeeNo: fullId, employeeId: fullId };
    }

    return { employeeNo: paddedNumber, employeeId: fullId };
  }

  /* =====================================================
     EMPLOYEE UPDATE (on final approval)
  ====================================================== */

  updateEmployeeAfterTransfer(
    employeeId: string,
    data: {
      subdivisionCode: string;
      divisionCode: string;
      employeeNo?: string;
      employeeId?: string;
      designationId?: string;
      basicSalary?: string;
      grade?: string;
      departmentId?: string;
      shiftTime?: string;
      joiningDate?: Date;
      groupDateOfJoin?: Date;
      activeCarder?: boolean;
      dateOfInactive?: Date | null;
      reasonForInactive?: string | null;
    },
    tx?: Prisma.TransactionClient,
  ) {
    const client = getPrismaClient(tx);
    return client.employee.update({ where: { id: employeeId }, data });
  }

  /** Fresh employee record (scalars + designation) used to sync the new division to CALM. */
  getEmployeeForCalmSync(employeeId: string) {
    return prisma.employee.findUnique({
      where: { id: employeeId },
      include: { designation: { select: { title: true } } },
    });
  }

  updateEmployeeAfterMoveOut(
    employeeId: string,
    data: {
      activeCarder: boolean;
      reasonForInactive: string;
      dateOfInactive: Date;
    },
    tx?: Prisma.TransactionClient,
  ) {
    const client = getPrismaClient(tx);
    return client.employee.update({ where: { id: employeeId }, data });
  }

  upsertSupervisorMapping(
    data: {
      supervisorId: string;
      subordinateId: string;
      divisionCode: string;
      subdivisionCode: string;
      departmentId: string;
    },
    tx?: Prisma.TransactionClient,
  ) {
    const client = getPrismaClient(tx);
    return client.supervisorMapping.upsert({
      where: { supervisorId_subordinateId: { supervisorId: data.supervisorId, subordinateId: data.subordinateId } },
      create: data,
      update: {
        divisionCode: data.divisionCode,
        subdivisionCode: data.subdivisionCode,
        departmentId: data.departmentId,
      },
    });
  }

  async replaceEmployeeAllowances(
    employeeId: string,
    allowances: { allowanceType: string; amount: string; currencyType?: string }[],
    tx?: Prisma.TransactionClient,
  ) {
    const client = getPrismaClient(tx);
    await client.employeeAllowance.deleteMany({ where: { employeeId } });
    if (allowances.length === 0) return;
    await client.employeeAllowance.createMany({
      data: allowances.map((a) => ({
        employeeId,
        allowanceType: a.allowanceType,
        amount: a.amount,
        currencyType: a.currencyType ?? "USD",
      })),
    });
  }

  /**
   * Fetches the parent Division's productCode for a given subdivision lobCode.
   * Used during transfer to keep Employee.divisionCode in sync with the new subdivision.
   */
  async getDivisionCodeBySubdivision(
    lobCode: string,
    tx?: Prisma.TransactionClient,
  ): Promise<string> {
    const client = getPrismaClient(tx);
    const subdivision = await client.subDivisions.findUnique({
      where: { lobCode },
      select: { division: { select: { productCode: true } } },
    });
    if (!subdivision) throw new ErrorHandler(`Subdivision "${lobCode}" not found`, 404);
    return subdivision.division.productCode;
  }

  createInternalTransferRecord(
    data: {
      employeeId: string;
      employeeNo: string;
      groupDateOfJoin: Date;
      fromSubdivisionCode: string;
      toSubdivisionCode: string;
      fromDesignationId?: string;
      toDesignationId?: string;
      transferDate: Date;
      remarks?: string;
      previousInactiveDate?: Date;
    },
    tx?: Prisma.TransactionClient,
  ) {
    const client = getPrismaClient(tx);
    return client.employeeInternalTransfer.create({ data });
  }

  /* =====================================================
     MOVE-OUT (current/old division)
  ====================================================== */

  createMoveOut(transferRequestId: string, tx?: Prisma.TransactionClient) {
    const client = getPrismaClient(tx);
    return client.transferMoveOut.create({ data: { transferRequestId } });
  }

  getMoveOutByTransferId(transferRequestId: string, tx?: Prisma.TransactionClient) {
    const client = getPrismaClient(tx);
    return client.transferMoveOut.findUnique({ where: { transferRequestId } });
  }

  updateMoveOut(
    transferRequestId: string,
    data: {
      lastWorkingDate?: Date;
      isSalaryAllowancesVerified?: boolean;
      isReimbursementsCleared?: boolean;
      isAssetsReturned?: boolean;
      isPipApplicable?: boolean;
      isPipCompleted?: boolean;
      isDisciplinaryCasesReviewed?: boolean;
      isOutstandingTasksCompleted?: boolean;
      remarks?: string;
      status?: TransferMoveOutStatus;
      submittedBy?: string;
      submittedAt?: Date;
      approvedBy?: string;
      approvedAt?: Date;
      approvalComment?: string;
    },
    tx?: Prisma.TransactionClient,
  ) {
    const client = getPrismaClient(tx);
    return client.transferMoveOut.update({ where: { transferRequestId }, data });
  }

  /** Transfers whose old-side checklist still needs to be filled/submitted */
  getPendingMoveOutChecklist(fromSubdivisionCodes: string[]) {
    return prisma.transferRequest.findMany({
      where: {
        fromSubdivisionCode: { in: fromSubdivisionCodes },
        stage: TransferStage.AWAITING_MOVE_OUT,
      },
      include: {
        employee: { select: { id: true, fullName: true, employeeNo: true } },
        moveOut: true,
      },
      orderBy: { updatedAt: "desc" },
    });
  }

  /** Transfers whose old-side Division Head needs to approve the submitted checklist */
  getPendingMoveOutApproval(fromSubdivisionCodes: string[]) {
    return prisma.transferRequest.findMany({
      where: {
        fromSubdivisionCode: { in: fromSubdivisionCodes },
        moveOut: { status: TransferMoveOutStatus.PENDING_OLD_DIVISION_HEAD_APPROVAL },
      },
      include: {
        employee: { select: { id: true, fullName: true, employeeNo: true } },
        moveOut: true,
      },
      orderBy: { updatedAt: "desc" },
    });
  }

  /** Move-Out checklists already submitted at least once for a subdivision (no longer awaiting first submission) */
  getMoveOutHistory(fromSubdivisionCodes: string[]) {
    return prisma.transferRequest.findMany({
      where: {
        fromSubdivisionCode: { in: fromSubdivisionCodes },
        moveOut: { submittedAt: { not: null } },
      },
      include: {
        employee: { select: { id: true, fullName: true, employeeNo: true } },
        moveOut: true,
      },
      orderBy: { updatedAt: "desc" },
    });
  }

  /* =====================================================
     MOVE-IN (new division)
  ====================================================== */

  createMoveIn(transferRequestId: string, tx?: Prisma.TransactionClient) {
    const client = getPrismaClient(tx);
    return client.transferMoveIn.create({ data: { transferRequestId } });
  }

  getMoveInByTransferId(transferRequestId: string, tx?: Prisma.TransactionClient) {
    const client = getPrismaClient(tx);
    return client.transferMoveIn.findUnique({ where: { transferRequestId } });
  }

  updateMoveIn(
    transferRequestId: string,
    data: {
      joiningDate?: Date;
      designationId?: string;
      reportingManagerUserId?: string;
      shiftTime?: string;
      departmentId?: string;
      revisedBasicSalary?: string;
      revisedGrade?: string;
      otherInfo?: string;
      revisedAllowances?: Prisma.InputJsonValue;
      status?: TransferMoveInStatus;
      submittedBy?: string;
      submittedAt?: Date;
    },
    tx?: Prisma.TransactionClient,
  ) {
    const client = getPrismaClient(tx);
    return client.transferMoveIn.update({ where: { transferRequestId }, data });
  }

  /** Transfers whose new-side Move-In form still needs to be submitted */
  getPendingMoveIn(toSubdivisionCodes: string[]) {
    return prisma.transferRequest.findMany({
      where: {
        toSubdivisionCode: { in: toSubdivisionCodes },
        stage: TransferStage.AWAITING_MOVE_IN,
      },
      include: {
        employee: { select: { id: true, fullName: true, employeeNo: true } },
        moveIn: true,
      },
      orderBy: { updatedAt: "desc" },
    });
  }

  /** Move-In forms already submitted at least once for a subdivision (no longer awaiting first submission) */
  getMoveInHistory(toSubdivisionCodes: string[]) {
    return prisma.transferRequest.findMany({
      where: {
        toSubdivisionCode: { in: toSubdivisionCodes },
        moveIn: { submittedAt: { not: null } },
      },
      include: {
        employee: { select: { id: true, fullName: true, employeeNo: true } },
        moveIn: true,
      },
      orderBy: { updatedAt: "desc" },
    });
  }

  /** Transfers submitted for Move-In with a future effective date, due for activation */
  getTransfersDueForActivation(asOf: Date) {
    return prisma.transferRequest.findMany({
      where: {
        stage: TransferStage.AWAITING_ACTIVATION,
        effectiveTransferDate: { lte: asOf },
      },
      select: { id: true },
    });
  }

  /* =====================================================
     SUBDIVISION LOOKUP
  ====================================================== */

  getSubdivisionCodesByUserId(userId: string) {
    return prisma.subDivisions.findMany({
      where: {
        OR: [
          { hrbpId: userId },
          { hrbpHeadId: userId },
          { divisionHeadId: userId },
          { divisionErId: userId },
        ],
      },
      select: { lobCode: true, lobName: true },
      orderBy: { lobCode: "asc" },
    });
  }

  getSubdivisionByCode(lobCode: string) {
    return prisma.subDivisions.findUnique({
      where: { lobCode },
      select: { lobCode: true, lobName: true, shiftTime: true },
    });
  }

  /**
   * The pending step-1 approval transaction's `actedBy` is just a placeholder
   * (set to the initiator, to satisfy the non-null FK) until someone actually
   * acts — it is not the assigned HRBP Head. This resolves who that is, so
   * the details page can show a name instead of only the role label.
   */
  getSubdivisionHrbpHead(lobCode: string) {
    return prisma.subDivisions.findUnique({
      where: { lobCode },
      select: { hrbpHead: { select: { id: true, name: true } } },
    });
  }

  /**
   * Resolves the Division Head assigned to a subdivision — used so the
   * Move-Out checklist page can show who the submitted checklist is
   * pending with (or was approved by).
   */
  getSubdivisionDivisionHead(lobCode: string) {
    return prisma.subDivisions.findUnique({
      where: { lobCode },
      select: { divisionHead: { select: { id: true, name: true } } },
    });
  }

  /**
   * Resolves TransferRequest.newDesignationId (a plain string field, not a
   * Prisma relation) to its title/level and owning department — used to show
   * "Requested Department/Designation" on the transfer details page.
   */
  getDesignationById(id: string) {
    return prisma.designation.findUnique({
      where: { id },
      select: {
        id: true,
        title: true,
        level: true,
        department: { select: { id: true, name: true } },
      },
    });
  }
}
