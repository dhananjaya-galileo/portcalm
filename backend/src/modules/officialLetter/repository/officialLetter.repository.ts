import { prisma } from "../../../lib/prisma";
import {
  CancelWithdrawStatus,
  CancelWithdrawType,
  OfficialLetterStatus,
} from "../../../../prisma/generated/prisma/client";

/** Statuses in which a request is finished: nothing more can be cancelled or generated. */
const CLOSED_STATUSES = [
  OfficialLetterStatus.COMPLETED,
  OfficialLetterStatus.CANCELLED,
  OfficialLetterStatus.REJECTED,
];

/**
 * General HR Manager stands in for Senior Manager HR / GM when they are
 * unavailable, so their approval queue also covers letters configured for
 * those roles. Everyone else only ever sees/approves their own role.
 */
const BACKUP_APPROVER_ROLES: Record<string, string[]> = {
  GENERAL_HR_MANAGER: ["SENIOR_MANAGER_HR", "GM"],
};

export function approverRolesFor(role: string): string[] {
  return [role, ...(BACKUP_APPROVER_ROLES[role] ?? [])];
}

export class OfficialLetterRepository {
  /* -------------------------------------------------------------------------- */
  /*                           LETTER TYPES                                     */
  /* -------------------------------------------------------------------------- */

  async createLetterType(data: {
    name: string;
    code: string;
    allowedRoles?: string[];
    approverRole?: string | null;
  }) {
    return prisma.officialLetterType.create({ data });
  }

  async findAllLetterTypes(onlyActive = false) {
    return prisma.officialLetterType.findMany({
      where: onlyActive ? { isActive: true } : undefined,
      orderBy: { name: "asc" },
    });
  }

  /** Returns only letter types this role is allowed to request */
  async findLetterTypesForRole(role: string, onlyActive = true) {
    return prisma.officialLetterType.findMany({
      where: {
        ...(onlyActive ? { isActive: true } : {}),
        allowedRoles: { has: role },
      },
      orderBy: { name: "asc" },
    });
  }

  async findLetterTypeById(id: string) {
    return prisma.officialLetterType.findUnique({ where: { id } });
  }

  async updateLetterType(id: string, data: { name?: string; code?: string; isActive?: boolean }) {
    return prisma.officialLetterType.update({ where: { id }, data });
  }

  async updateLetterTypeRoles(id: string, allowedRoles: string[]) {
    return prisma.officialLetterType.update({ where: { id }, data: { allowedRoles } });
  }

  async updateLetterTypeApprover(id: string, approverRole: string | null) {
    return prisma.officialLetterType.update({ where: { id }, data: { approverRole } });
  }

  /* -------------------------------------------------------------------------- */
  /*                           REQUESTS                                         */
  /* -------------------------------------------------------------------------- */

  async createRequest(data: {
    employeeId: string;
    divisionCode: string;
    subdivisionCode: string;
    letterTypeId: string;
    reason?: string;
    initiatedBy?: string;
    initiatedByRole?: string;
  }) {
    return prisma.officialLetterRequest.create({
      data: { ...data, status: "PENDING_GENERATION" },
      include: { letterType: true, employee: { select: { fullName: true, employeeId: true } } },
    });
  }

  async findRequestById(id: string) {
    return prisma.officialLetterRequest.findUnique({
      where: { id },
      include: { letterType: true, employee: { select: { fullName: true, employeeId: true } } },
    });
  }

  async findMyRequests(employeeId: string) {
    const rows = await prisma.officialLetterRequest.findMany({
      where: { employeeId },
      include: {
        letterType: true,
        employee: { select: { fullName: true, employeeId: true, employeeNo: true } },
      },
      orderBy: { createdAt: "desc" },
    });
    return this.attachCancelNames(rows);
  }

  /* ── Division ER — view only ── */

  async findAllByDivision(divisionCode: string, subdivisionCodes: string[]) {
    const rows = await prisma.officialLetterRequest.findMany({
      where: {
        divisionCode,
        subdivisionCode: { in: subdivisionCodes },
        employee: { isDeleted: false },
      },
      include: {
        letterType: true,
        employee: { select: { fullName: true, employeeId: true, employeeNo: true } },
      },
      orderBy: { createdAt: "desc" },
    });
    return this.attachCancelNames(rows);
  }

  /* ── HRBP — view only ── */

  async findAllByHrbpScope(divisionCodes: string[], subdivisionCodes: string[]) {
    const rows = await prisma.officialLetterRequest.findMany({
      where: {
        divisionCode: { in: divisionCodes },
        subdivisionCode: { in: subdivisionCodes },
        employee: { isDeleted: false },
      },
      include: {
        letterType: true,
        employee: { select: { fullName: true, employeeId: true, employeeNo: true } },
      },
      orderBy: { createdAt: "desc" },
    });
    return this.attachCancelNames(rows);
  }

  /* ── HR Ops ── */

  async findPendingGeneration() {
    return prisma.officialLetterRequest.findMany({
      where: {
        status: "PENDING_GENERATION",
        // a pending cancellation takes the request out of the HR Ops queue
        cancelWithdrawStatus: CancelWithdrawStatus.NONE,
        employee: { isDeleted: false },
      },
      include: {
        letterType: true,
        employee: { select: { fullName: true, employeeId: true, employeeNo: true } },
      },
      orderBy: { createdAt: "asc" },
    });
  }

  async findAllForHrOps() {
    const rows = await prisma.officialLetterRequest.findMany({
      where: { employee: { isDeleted: false } },
      include: {
        letterType: true,
        employee: { select: { fullName: true, employeeId: true, employeeNo: true } },
      },
      orderBy: { createdAt: "desc" },
    });
    return this.attachCancelNames(rows);
  }

  async uploadLetter(
    id: string,
    data: {
      fileKey: string;
      fileName: string;
      fileSize?: number;
      mimeType?: string;
      uploadedBy: string;
      uploadedAt: Date;
      status?: OfficialLetterStatus;
    },
  ) {
    const { status = OfficialLetterStatus.COMPLETED, ...rest } = data;
    return prisma.officialLetterRequest.update({
      where: { id, employee: { isDeleted: false } },
      data: { ...rest, status },
      include: { letterType: true, employee: { select: { fullName: true, employeeId: true } } },
    });
  }

  async findPendingApprovalForRole(approverRole: string) {
    return prisma.officialLetterRequest.findMany({
      where: {
        status: OfficialLetterStatus.PENDING_APPROVAL,
        cancelWithdrawStatus: CancelWithdrawStatus.NONE,
        letterType: { approverRole: { in: approverRolesFor(approverRole) } },
      },
      include: {
        letterType: true,
        employee: { select: { fullName: true, employeeId: true, employeeNo: true } },
      },
      orderBy: { createdAt: "asc" },
    });
  }

  async findAllForApproverRole(approverRole: string) {
    const rows = await prisma.officialLetterRequest.findMany({
      where: {
        letterType: { approverRole: { in: approverRolesFor(approverRole) } },
        OR: [
          {
            status: {
              in: [OfficialLetterStatus.PENDING_APPROVAL, OfficialLetterStatus.COMPLETED],
            },
          },
          // only rejections made by this approver group, not HR Ops rejections at generation
          {
            status: OfficialLetterStatus.REJECTED,
            rejectedByRole: { in: approverRolesFor(approverRole) },
          },
        ],
      },
      include: {
        letterType: true,
        employee: { select: { fullName: true, employeeId: true, employeeNo: true } },
      },
      orderBy: { createdAt: "desc" },
    });
    return this.attachCancelNames(rows);
  }

  async approveRequest(id: string, approvedBy: string) {
    return prisma.officialLetterRequest.update({
      where: { id },
      data: { status: "COMPLETED", approvedBy, approvedAt: new Date() },
      include: { letterType: true, employee: { select: { fullName: true, employeeId: true } } },
    });
  }

  /**
   * Conditional update so two users cannot act on the same request twice.
   * Returns the number of rows changed (0 = someone else already actioned it).
   */
  async rejectRequest(
    id: string,
    from: OfficialLetterStatus,
    data: { rejectedBy: string; rejectedByRole: string; rejectionReason: string },
  ) {
    const result = await prisma.officialLetterRequest.updateMany({
      where: { id, status: from },
      data: { ...data, status: OfficialLetterStatus.REJECTED, rejectedAt: new Date() },
    });
    return result.count;
  }

  /* ── Cancel / withdraw ── */

  /**
   * Conditional update (open request, no cancellation already pending).
   * `immediate` cancels at once (Division Head raising it). Returns rows changed.
   */
  async requestCancel(
    id: string,
    data: {
      type: CancelWithdrawType;
      reason: string;
      actorId: string;
      actorRole: string;
      immediate: boolean;
    },
  ) {
    const now = new Date();
    const base = {
      cancelWithdrawType: data.type,
      cancelWithdrawReason: data.reason,
      cancelWithdrawRequestedById: data.actorId,
      cancelWithdrawRequestedByRole: data.actorRole,
      cancelWithdrawRequestedAt: now,
    };
    const result = await prisma.officialLetterRequest.updateMany({
      where: { id, status: { notIn: CLOSED_STATUSES }, cancelWithdrawStatus: CancelWithdrawStatus.NONE },
      data: data.immediate
        ? {
            ...base,
            status: OfficialLetterStatus.CANCELLED,
            cancelWithdrawDecisionById: data.actorId,
            cancelWithdrawDecisionAt: now,
            cancelWithdrawDecisionComment: "Auto-approved (raised by Division Head)",
          }
        : { ...base, cancelWithdrawStatus: CancelWithdrawStatus.PENDING_APPROVAL },
    });
    return result.count;
  }

  /** Conditional update (a cancellation is pending on an open request). Returns rows changed. */
  async decideCancel(
    id: string,
    data: { approve: boolean; actorId: string; comment: string },
  ) {
    const result = await prisma.officialLetterRequest.updateMany({
      where: {
        id,
        status: { notIn: CLOSED_STATUSES },
        cancelWithdrawStatus: CancelWithdrawStatus.PENDING_APPROVAL,
      },
      data: {
        ...(data.approve ? { status: OfficialLetterStatus.CANCELLED } : {}),
        cancelWithdrawStatus: CancelWithdrawStatus.NONE,
        cancelWithdrawDecisionById: data.actorId,
        cancelWithdrawDecisionAt: new Date(),
        cancelWithdrawDecisionComment: data.comment,
      },
    });
    return result.count;
  }

  /** Pending and decided (cancelled) requests in the Division Head's scope, with user names. */
  async findCancelRequestsForDivision(divisionCodes: string[], lobCodes: string[]) {
    const rows = await prisma.officialLetterRequest.findMany({
      where: {
        divisionCode: { in: divisionCodes },
        subdivisionCode: { in: lobCodes },
        employee: { isDeleted: false },
        OR: [
          { cancelWithdrawStatus: CancelWithdrawStatus.PENDING_APPROVAL },
          { status: OfficialLetterStatus.CANCELLED },
        ],
      },
      include: {
        letterType: true,
        employee: { select: { fullName: true, employeeId: true, employeeNo: true } },
      },
      orderBy: { updatedAt: "desc" },
    });
    return this.attachCancelNames(rows);
  }

  /** Adds the names of whoever requested and whoever decided a cancel / withdraw, for display. */
  private async attachCancelNames<
    T extends { cancelWithdrawRequestedById: string | null; cancelWithdrawDecisionById: string | null },
  >(rows: T[]) {
    const userIds = [
      ...new Set(
        rows.flatMap((r) => [r.cancelWithdrawRequestedById, r.cancelWithdrawDecisionById]).filter((v): v is string => !!v),
      ),
    ];
    const users = userIds.length
      ? await prisma.user.findMany({ where: { id: { in: userIds } }, select: { id: true, name: true } })
      : [];
    const names = new Map(users.map((u) => [u.id, u.name]));
    return rows.map((r) => ({
      ...r,
      cancelWithdrawRequestedByName: r.cancelWithdrawRequestedById ? names.get(r.cancelWithdrawRequestedById) ?? null : null,
      cancelWithdrawDecisionByName: r.cancelWithdrawDecisionById ? names.get(r.cancelWithdrawDecisionById) ?? null : null,
    }));
  }

  /* ── Employee acknowledgement ── */

  async acknowledge(id: string) {
    return prisma.officialLetterRequest.update({
      where: { id },
      data: { isAcknowledged: true, acknowledgedAt: new Date() },
      include: { letterType: true, employee: { select: { fullName: true, employeeId: true } } },
    });
  }
}
