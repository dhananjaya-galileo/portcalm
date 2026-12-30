import { prisma } from "../../../lib/prisma";
import { BaseService } from "../../../core/BaseService";
import { LedgerRepository } from "../../pettyCash/repository/ledger.repository";

export type FinanceHeadDashboardSummary = {
  pettyCash: {
    pendingForApproval: number;
    pending: number;
    issued: number;
    settled: number;
    rejected: number;
    overdue: number;
    totalRequestedThisMonth: number;
    totalSettledThisMonth: number;
    /** Amount (LKR) and count by work order type for this month */
    byWorkOrderType: Array<{ workOrderType: string; count: number; amountLkr: number }>;
  };
  ledgerBalance: number;
  divisionsCount: number;
  fxRate: {
    rate: number;
    date: string;
    fromCurrency: string;
    toCurrency: string;
  } | null;
  trustReceiptsThisMonth: number;
  recentActivity: Array<{
    id: string;
    pettyCashRefNo: string;
    action: string;
    amountLkr: number;
    workOrderType: string;
    actedBy: { id: string; name: string } | null;
    actedAt: string;
  }>;
  lastUpdated: string;
};

export class FinanceHeadDashboardService extends BaseService {
  private ledgerRepo = new LedgerRepository();

  async getDashboardSummary(): Promise<FinanceHeadDashboardSummary> {
    const now = new Date();
    const startOfMonth = new Date(now.getFullYear(), now.getMonth(), 1);

    // Petty cash pending for finance approval: status PENDING and next approval level is FINANCE (level 3)
    const [pendingForFinanceCount, pendingCount, issuedCount, settledCount, rejectedCount, overdueCount, totalRequestedThisMonth, totalSettledThisMonth, byWorkOrderType, trustReceiptsThisMonth, ledgerBalance, divisionsCount, fxRate, recentApprovals] = await Promise.all([
      this.getPettyCashPendingForFinanceCount(),
      prisma.pettyCash.count({ where: { status: "PENDING" } }),
      prisma.pettyCash.count({ where: { status: { in: ["ISSUED", "APPROVED", "SETTLED", "REJECTED", "OVERDUE", "PENDING"] } } }),
      prisma.pettyCash.count({ where: { status: "SETTLED" } }),
      prisma.pettyCash.count({ where: { status: "REJECTED" } }),
      prisma.pettyCash.count({ where: { status: "OVERDUE" } }),
      this.getTotalRequestedThisMonth(startOfMonth),
      this.getTotalSettledThisMonth(startOfMonth),
      this.getPettyCashByWorkOrderType(startOfMonth),
      prisma.pettyCashReceipt.count({
        where: { uploadedAt: { gte: startOfMonth } },
      }),
      this.ledgerRepo.getRunningBalance().then((b) => Number(b)),
      prisma.divisions.count(),
      this.getLatestFxRate(),
      this.getRecentApprovals(10),
    ]);

    return {
      pettyCash: {
        pendingForApproval: pendingForFinanceCount,
        pending: pendingCount,
        issued: issuedCount,
        settled: settledCount,
        rejected: rejectedCount,
        overdue: overdueCount,
        totalRequestedThisMonth: totalRequestedThisMonth,
        totalSettledThisMonth: totalSettledThisMonth,
        byWorkOrderType,
      },
      ledgerBalance,
      divisionsCount,
      fxRate,
      trustReceiptsThisMonth,
      recentActivity: recentApprovals,
      lastUpdated: now.toISOString(),
    };
  }

  async getSidebarStats(): Promise<{ pendingPettyCash: number }> {
    const pendingPettyCash = await this.getPettyCashPendingForFinanceCount();
    return { pendingPettyCash };
  }

  private async getPettyCashPendingForFinanceCount(): Promise<number> {
    // Petty cash with status PENDING where the first pending approval has role FINANCE
    const pendingFinance = await prisma.pettyCashApproval.findMany({
      where: {
        status: "PENDING",
        role: "FINANCE",
        pettyCash: { status: "PENDING" },
      },
      select: { pettyCashId: true },
      distinct: ["pettyCashId"],
    });
    return pendingFinance.length;
  }

  private async getTotalRequestedThisMonth(startOfMonth: Date): Promise<number> {
    const result = await prisma.pettyCash.aggregate({
      where: {
        status: { in: ["PENDING", "ISSUED"] },
        createdAt: { gte: startOfMonth },
      },
      _sum: { amountLkr: true },
    });
    return Number(result._sum.amountLkr ?? 0);
  }

  private async getPettyCashByWorkOrderType(startOfMonth: Date): Promise<Array<{ workOrderType: string; count: number; amountLkr: number }>> {
    const grouped = await prisma.pettyCash.groupBy({
      by: ["workOrderType"],
      where: {
        createdAt: { gte: startOfMonth },
        status: { in: ["PENDING", "ISSUED", "SETTLED"] },
      },
      _count: { id: true },
      _sum: { amountLkr: true },
    });
    return grouped.map((g) => ({
      workOrderType: String(g.workOrderType),
      count: g._count.id,
      amountLkr: Number(g._sum.amountLkr ?? 0),
    }));
  }

  private async getTotalSettledThisMonth(startOfMonth: Date): Promise<number> {
    const result = await prisma.pettyCash.aggregate({
      where: {
        status: "SETTLED",
        settledAt: { gte: startOfMonth },
      },
      _sum: { amountLkr: true },
    });
    return Number(result._sum.amountLkr ?? 0);
  }

  private async getLatestFxRate(): Promise<FinanceHeadDashboardSummary["fxRate"] | null> {
    try {
      const rate = await prisma.fxRate.findFirst({
        orderBy: { date: "desc" },
        where: { date: { lte: new Date() } },
      });
      if (!rate) return null;
      return {
        rate: Number(rate.rate),
        date: rate.date.toISOString(),
        fromCurrency: rate.fromCurrency,
        toCurrency: rate.toCurrency,
      };
    } catch {
      return null;
    }
  }

  private async getRecentApprovals(limit: number): Promise<FinanceHeadDashboardSummary["recentActivity"]> {
    const approvals = await prisma.pettyCashApproval.findMany({
      where: { status: "APPROVED", approvedAt: { not: null } },
      orderBy: { approvedAt: "desc" },
      take: limit,
      include: {
        pettyCash: {
          select: {
            id: true,
            pettyCashRefNo: true,
            amountLkr: true,
            workOrderType: true,
            status: true,
          },
        },
      },
    });

    const userIds = [...new Set(approvals.map((a) => a.approvedBy).filter(Boolean))] as string[];
    const users = userIds.length > 0
      ? await prisma.user.findMany({
        where: { id: { in: userIds } },
        select: { id: true, name: true },
      })
      : [];
    const userMap = Object.fromEntries(users.map((u) => [u.id, u]));

    return approvals
      .filter((a) => a.pettyCash)
      .map((a) => {
        const actedByUser = a.approvedBy ? (userMap[a.approvedBy] ?? null) : null;
        return {
          id: a.id,
          pettyCashRefNo: a.pettyCash!.pettyCashRefNo,
          action: "APPROVED",
          amountLkr: Number(a.pettyCash!.amountLkr),
          workOrderType: String(a.pettyCash!.workOrderType),
          actedBy: actedByUser ? { id: actedByUser.id, name: actedByUser.name ?? "Unknown" } : null,
          actedAt: a.approvedAt!.toISOString(),
        };
      });
  }
}
