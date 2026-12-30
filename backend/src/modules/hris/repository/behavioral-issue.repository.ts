import { BehavioralIssueStatus } from "../../../../prisma/generated/prisma/enums";
import { prisma } from "../../../lib/prisma";

export class BehavioralIssueRepository {
  private readonly include = {
    employee: { select: { id: true, fullName: true, email: true, subdivisionCode: true } },
    cancelWithdrawRequestedBy: {
      select: { id: true, name: true, email: true, role: true },
    },
    cancelWithdrawDecisionBy: {
      select: { id: true, name: true, email: true, role: true },
    },
  };

  async findById(id: string) {
    return prisma.behavioralIssue.findUnique({
      where: { id },
      include: this.include,
    });
  }

  /** All behavioral issues with a cancel/withdraw request awaiting Division Head approval, scoped to the acting Division Head's own cases/subdivisions */
  async findPendingCancelWithdrawals(scope?: { userId: string; lobCodes: string[] }) {
    return prisma.behavioralIssue.findMany({
      where: {
        cancelWithdrawStatus: "PENDING_APPROVAL",
        ...(scope
          ? {
              OR: [
                { divisionHeadId: scope.userId },
                { employee: { subdivisionCode: { in: scope.lobCodes } } },
              ],
            }
          : {}),
      },
      include: this.include,
      orderBy: { cancelWithdrawRequestedAt: "desc" },
    });
  }

  async updateStatus(
    id: string,
    status: BehavioralIssueStatus,
    cancelWithdrawFields: Record<string, unknown>,
  ) {
    return prisma.behavioralIssue.update({
      where: { id },
      data: { status, ...cancelWithdrawFields },
      include: this.include,
    });
  }
}
