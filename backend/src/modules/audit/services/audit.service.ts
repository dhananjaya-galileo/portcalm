import AuditLogRepository, { AuditLogQueryOptions } from "../repositories/audit.repository";
import AuditLogPrismaRepository from "../repositories/audit.prisma.repository";
import { ENV } from "../../../config/env";
import { prisma } from "../../../lib/prisma";
import { Logger } from "../../../utils/logger";
import { parseDateBoundary } from "../../../utils/date";
import ErrorHandler from "../../../middlewares/errorHandler.middleware";

const logger = Logger.getInstance();

const repo =
  ENV.AUDIT_LOG_STORAGE === "mongo" ? AuditLogRepository : AuditLogPrismaRepository;

export class AuditService {
  async getLogs(query: {
    page?: string;
    limit?: string;
    entity?: string;
    action?: string;
    userId?: string;
    userEmail?: string;
    role?: string;
    startDate?: string;
    endDate?: string;
    search?: string;
  }) {
    const page = Math.max(1, parseInt(query.page ?? "1") || 1);
    const limit = Math.min(100, Math.max(1, parseInt(query.limit ?? "20") || 20));

    const options: AuditLogQueryOptions = {
      page,
      limit,
      entity: query.entity,
      action: query.action,
      userId: query.userId,
      userEmail: query.userEmail,
      role: query.role,
      startDate: parseDateBoundary(query.startDate, false),
      endDate: parseDateBoundary(query.endDate, true),
      search: query.search,
    };

    const { data, total } = await repo.findWithPagination(options);

    const totalPages = Math.ceil(total / limit);

    return {
      data,
      pagination: {
        total,
        page,
        limit,
        totalPages,
        hasNextPage: page < totalPages,
        hasPrevPage: page > 1,
      },
    };
  }

  async getLogById(id: string) {
    const log = await repo.findById(id);
    if (!log) {
      throw new ErrorHandler("Audit log not found", 404);
    }

    const entityLower = ((log as any).entity ?? "").toLowerCase();
    if (entityLower.includes("session") || entityLower.includes("token")) {
      const data = ((log as any).after ?? (log as any).before) as any;
      const uid = data?.userId ?? data?.user_id ?? null;
      if (uid) {
        const user = await prisma.user.findUnique({
          where: { id: uid },
          select: { name: true, email: true },
        });
        if (user) {
          const logObj = typeof (log as any).toObject === "function"
            ? (log as any).toObject()
            : { ...(log as any) };
          return { ...logObj, resolvedUser: user };
        }
      }
    }

    if (entityLower === "approvaltransaction") {
      const formId = ((log as any).after ?? (log as any).before)?.formId ?? null;
      if (formId) {
        const form = await prisma.onboardingForm.findUnique({
          where: { id: formId },
          select: { id: true, candidateName: true, candidateType: true, status: true },
        });
        if (form) {
          const logObj = typeof (log as any).toObject === "function"
            ? (log as any).toObject()
            : { ...(log as any) };
          return {
            ...logObj,
            resolvedCandidate: {
              id: form.id,
              name: form.candidateName,
              type: form.candidateType,
              status: form.status,
            },
          };
        }
      }
    }

    return log;
  }

  async getDistinctEmails(search?: string): Promise<string[]> {
    return repo.getDistinctEmails(search);
  }

  async getUserTimeline(email: string) {
    // 1. Look up the user in the primary DB
    const user = await prisma.user.findUnique({
      where: { email },
      select: { id: true, email: true, name: true, role: true, isActive: true, createdAt: true },
    });

    logger.info(`getUserTimeline: user=${JSON.stringify(user)}`);

    if (!user) return null;

    // 2. If the user is a candidate or employee, look up the Candidate record by email.
    //    Employee.id === Candidate.id always, so looking up by email covers both roles.
    let candidate: { id: string; fullName: string; email: string; positionAppliedFor: string; divisionCode: string; commencementDate: Date } | null = null;
    if (user.role === "CANDIDATE" || user.role === "EMPLOYEE") {
      candidate = await prisma.candidate.findUnique({
        where: { email, isDeleted: false },
        select: {
          id: true,
          fullName: true,
          email: true,
          positionAppliedFor: true,
          divisionCode: true,
          commencementDate: true,
        },
      });
      if (!candidate)
        candidate = await prisma.employee.findUnique({
          where: { email, isDeleted: false },
          select: {
            id: true,
            fullName: true,
            email: true,
            positionAppliedFor: true,
            divisionCode: true,
            commencementDate: true,
          },
        });
    }

    logger.info(`getUserTimeline: candidate=${JSON.stringify(candidate)}`);

    // 3. Fetch audit logs — by userId OR by entityId (candidate.id covers OnboardingForm etc.)
    const entityIds = candidate ? [candidate.id] : [];
    const auditLogs = await repo.findByUserIdOrEntityIds({ userId: user.id, entityIds, limit: 100 });

    // 4. Fetch approval transactions
    // For candidates: query OnboardingForm ApprovalTransaction where formId = candidate.id
    // For other users: query CandidateApprovalTransaction where actedBy = user.id
    let approvalTransactions: any[];

    if (candidate) {
      const rawTx = await prisma.approvalTransaction.findMany({
        where: { formId: candidate.id },
        orderBy: { actedAt: "desc" },
        take: 50,
        include: {
          form: {
            select: {
              id: true,
              candidateName: true,
              candidateType: true,
              status: true,
              workflow: {
                select: {
                  steps: {
                    select: { stepOrder: true, role: true, conditionField: true, conditionValue: true },
                  },
                },
              },
            },
          },
          user: {
            select: { id: true, name: true, email: true, role: true },
          },
        },
      });

      approvalTransactions = rawTx.map((tx) => {
        const workflowStep = tx.form?.workflow?.steps?.find((s) => s.stepOrder === tx.stepOrder) ?? null;
        return {
          id: tx.id,
          formId: tx.formId,
          stepOrder: tx.stepOrder,
          stepRole: tx.role,
          stepDetails: workflowStep,
          action: tx.action,
          actedBy: tx.actedBy,
          actedByUser: tx.user,
          comment: tx.comment,
          actedAt: tx.actedAt,
          form: tx.form ?? null,
          candidate: {
            id: candidate.id,
            email: candidate.email,
            positionAppliedFor: candidate.positionAppliedFor,
          },
        };
      });
    } else {
      logger.info(`getUserTimeline: fetching approval transactions for user ${user.id}`);
      approvalTransactions = await prisma.approvalTransaction.findMany({
        where: { actedBy: user.id },
        orderBy: { actedAt: "desc" },
        take: 50,
        include: {
          form: {
            select: {
              id: true,
              candidateName: true,
              candidateType: true,
              status: true,
              workflow: {
                select: {
                  steps: {
                    select: { stepOrder: true, role: true, conditionField: true, conditionValue: true },
                  },
                },
              },
            },
          },
        },
      });

      // Enrich transactions with candidate email (formId === Candidate.id by convention)
      const candidateIds = approvalTransactions.map((tx: any) => tx.formId);
      const candidates = await prisma.candidate.findMany({
        where: { id: { in: candidateIds }, isDeleted: false },
        select: { id: true, email: true, positionAppliedFor: true },
      });
      const candidateMap = new Map(candidates.map((c: any) => [c.id, c]));
      approvalTransactions = approvalTransactions.map((tx: any) => ({
        ...tx,
        candidate: candidateMap.get(tx.formId) ?? null,
      }));
    }

    logger.info(`getUserTimeline: approvalTransactions count=${approvalTransactions.length}`);

    // 5. Fetch transfer approval transactions
    // Employee.id === Candidate.id, so employeeId = candidate.id covers both roles.
    let transferApprovals: any[];

    if (candidate) {
      // For candidates/employees: fetch all TransferRequests by employeeId, then include their transactions
      transferApprovals = await prisma.transferRequest.findMany({
        where: { employeeId: candidate.id },
        orderBy: { createdAt: "desc" },
        take: 50,
        include: {
          transactions: {
            orderBy: { actedAt: "desc" },
            include: {
              actedByUser: { select: { id: true, name: true, email: true, role: true } },
            },
          },
        },
      });
    } else {
      // For reviewer roles: fetch TransferApprovalTransactions where actedBy = user.id
      const rawTx = await prisma.transferApprovalTransaction.findMany({
        where: { actedBy: user.id },
        orderBy: { actedAt: "desc" },
        take: 50,
        include: {
          transferRequest: {
            select: {
              id: true,
              employeeId: true,
              fromSubdivisionCode: true,
              toSubdivisionCode: true,
              status: true,
              transferDate: true,
              employee: {
                select: { id: true },
              },
            },
          },
        },
      });

      // Enrich with candidate info using employeeId (Employee.id === Candidate.id)
      const employeeIds = [...new Set(rawTx.map((tx) => tx.transferRequest.employeeId))];
      const relatedCandidates = await prisma.candidate.findMany({
        where: { id: { in: employeeIds }, isDeleted: false },
        select: { id: true, fullName: true, email: true, positionAppliedFor: true },
      });
      const candidateById = new Map(relatedCandidates.map((c) => [c.id, c]));

      transferApprovals = rawTx.map((tx) => ({
        ...tx,
        candidate: candidateById.get(tx.transferRequest.employeeId) ?? null,
      }));
    }

    // 6. Fetch payroll approvals
    // Employee/candidate: fetch their PayrollCycles (via Payroll records) with approval history.
    // Approver roles: fetch PayrollApproval where actorId = user.id.
    let payrollApprovals: any[];

    if (candidate) {
      const payrollRecords = await prisma.payroll.findMany({
        where: { employeeId: candidate.id },
        orderBy: { createdAt: "desc" },
        take: 50,
        select: { cycleId: true },
      });
      logger.info(`getUserTimeline: payrollRecords count=${payrollRecords.length}`);
      const cycleIds = [...new Set(payrollRecords.map((p) => p.cycleId))];
      logger.info(`getUserTimeline: cycleIds=${JSON.stringify(cycleIds)}`);
      payrollApprovals = await prisma.payrollCycle.findMany({
        where: { id: { in: cycleIds } },
        orderBy: { createdAt: "desc" },
        include: {
          approvals: { orderBy: { createdAt: "desc" } },
        },
      });
    } else {
      payrollApprovals = await prisma.payrollApproval.findMany({
        where: { actorId: user.id },
        orderBy: { createdAt: "desc" },
        take: 50,
        include: {
          cycle: {
            select: { id: true, month: true, year: true, subdivisionCode: true, status: true },
          },
        },
      });
    }

    // 7. Fetch EmployeeApprovalTransactions
    // Candidate/employee: by approval.event.employeeId = candidate.id
    // Reviewer: by actedBy = user.id
    let employeeApprovalTransactions: any[];

    if (candidate) {
      employeeApprovalTransactions = await prisma.employeeApprovalTransaction.findMany({
        where: { approval: { event: { employeeId: candidate.id } } },
        orderBy: { actedAt: "desc" },
        take: 50,
        include: {
          approval: {
            include: {
              event: { select: { id: true, eventType: true, status: true, employeeId: true } },
            },
          },
          user: { select: { id: true, name: true, email: true, role: true } },
        },
      });
    } else {
      employeeApprovalTransactions = await prisma.employeeApprovalTransaction.findMany({
        where: { actedBy: user.id },
        orderBy: { actedAt: "desc" },
        take: 50,
        include: {
          approval: {
            include: {
              event: { select: { id: true, eventType: true, status: true, employeeId: true } },
            },
          },
          user: { select: { id: true, name: true, email: true, role: true } },
        },
      });

      // Enrich with candidate info via employeeId
      const empIds = [...new Set(employeeApprovalTransactions.map((tx: any) => tx.approval.event.employeeId))];
      const empCandidates = await prisma.candidate.findMany({
        where: { id: { in: empIds }, isDeleted: false },
        select: { id: true, fullName: true, email: true, positionAppliedFor: true },
      });
      const empCandidateMap = new Map(empCandidates.map((c) => [c.id, c]));
      employeeApprovalTransactions = employeeApprovalTransactions.map((tx: any) => ({
        ...tx,
        candidate: empCandidateMap.get(tx.approval.event.employeeId) ?? null,
      }));
    }

    // 7b. Fetch CandidateApprovalTransactions
    // Candidate: by approval.event.candidateId = candidate.id
    // Reviewer: by actedBy = user.id
    let candidateApprovalTransactions: any[];

    if (candidate) {
      candidateApprovalTransactions = await prisma.candidateApprovalTransaction.findMany({
        where: { approval: { event: { candidateId: candidate.id } } },
        orderBy: { actedAt: "desc" },
        take: 50,
        include: {
          approval: {
            include: {
              event: { select: { id: true, eventType: true, status: true, candidateId: true } },
            },
          },
          user: { select: { id: true, name: true, email: true, role: true } },
        },
      });
    } else {
      candidateApprovalTransactions = await prisma.candidateApprovalTransaction.findMany({
        where: { actedBy: user.id },
        orderBy: { actedAt: "desc" },
        take: 50,
        include: {
          approval: {
            include: {
              event: { select: { id: true, eventType: true, status: true, candidateId: true } },
            },
          },
          user: { select: { id: true, name: true, email: true, role: true } },
        },
      });

      // Enrich with candidate info via candidateId
      const candidateIds = [...new Set(candidateApprovalTransactions.map((tx: any) => tx.approval.event.candidateId))];
      const candidateRecords = await prisma.candidate.findMany({
        where: { id: { in: candidateIds }, isDeleted: false },
        select: { id: true, fullName: true, email: true, positionAppliedFor: true },
      });
      const candidateMap = new Map(candidateRecords.map((c) => [c.id, c]));
      candidateApprovalTransactions = candidateApprovalTransactions.map((tx: any) => ({
        ...tx,
        candidate: candidateMap.get(tx.approval.event.candidateId) ?? null,
      }));
    }

    // 8. Fetch petty cash audit logs — by actor email
    const pettyCashAuditLogs = await prisma.auditLog.findMany({
      where: { actor: user.email },
      orderBy: { createdAt: "desc" },
      take: 50,
    });

    // 8. Fetch petty cash approvals — any user can act as approver (approvedBy / rejectedBy)
    const pettyCashApprovals = await prisma.pettyCashApproval.findMany({
      where: {
        OR: [{ approvedBy: user.id }, { rejectedBy: user.id }],
      },
      orderBy: { updatedAt: "desc" },
      take: 50,
      include: {
        pettyCash: {
          select: {
            id: true,
            pettyCashRefNo: true,
            workOrderType: true,
            amountUsd: true,
            amountLkr: true,
            status: true,
          },
        },
      },
    });

    // 9. Fetch PCEC cover letter approvals
    // For candidates/employees: fetch by candidateId
    // For reviewer roles: fetch by reviewedBy (User UUID)
    let pcecCoverLetterApprovals: any[];

    if (candidate) {
      pcecCoverLetterApprovals = await prisma.pcecCoverLetterApproval.findMany({
        where: { candidateId: candidate.id },
        orderBy: { createdAt: "desc" },
        take: 50,
      });
    } else {
      pcecCoverLetterApprovals = await prisma.pcecCoverLetterApproval.findMany({
        where: { reviewedBy: user.id, candidate: { isDeleted: false } },
        orderBy: { reviewedAt: "desc" },
        take: 50,
        include: {
          candidate: {
            select: { id: true, fullName: true, email: true, positionAppliedFor: true },
          },
        },
      });
    }

    return {
      user,
      candidate,
      auditLogs,
      approvalTransactions,
      employeeApprovalTransactions,
      candidateApprovalTransactions,
      transferApprovals,
      payrollApprovals,
      pettyCashAuditLogs,
      pettyCashApprovals,
      pcecCoverLetterApprovals,
    };
  }

  async getLastLogins(query: {
    page?: string;
    limit?: string;
    search?: string;
    role?: string;
  }) {
    const page = Math.max(1, parseInt(query.page ?? "1") || 1);
    const limit = Math.min(100, Math.max(1, parseInt(query.limit ?? "20") || 20));
    const skip = (page - 1) * limit;

    const where: any = { isDeleted: false };

    if (query.role) where.role = query.role;

    if (query.search?.trim()) {
      const s = query.search.trim();
      where.OR = [
        { name: { contains: s, mode: "insensitive" } },
        { email: { contains: s, mode: "insensitive" } },
        { role: { contains: s, mode: "insensitive" } },
      ];
    }

    const [users, total] = await Promise.all([
      prisma.user.findMany({
        where,
        skip,
        take: limit,
        orderBy: { lastLoginAt: { sort: "desc", nulls: "last" } },
        select: {
          id: true,
          name: true,
          email: true,
          role: true,
          isActive: true,
          lastLoginAt: true,
          createdAt: true,
        },
      }),
      prisma.user.count({ where }),
    ]);

    const totalPages = Math.ceil(total / limit);

    return {
      data: users,
      pagination: {
        total,
        page,
        limit,
        totalPages,
        hasNextPage: page < totalPages,
        hasPrevPage: page > 1,
      },
    };
  }

  async getLoginHistory(query: {
    userId: string;
    page?: string;
    limit?: string;
  }) {
    const page = Math.max(1, parseInt(query.page ?? "1") || 1);
    const limit = Math.min(100, Math.max(1, parseInt(query.limit ?? "20") || 20));
    const skip = (page - 1) * limit;

    const [tokens, total] = await Promise.all([
      prisma.refreshToken.findMany({
        where: { userId: query.userId },
        orderBy: { createdAt: "desc" },
        skip,
        take: limit,
        select: {
          id: true,
          createdAt: true,
          expiresAt: true,
          revokedAt: true,
        },
      }),
      prisma.refreshToken.count({ where: { userId: query.userId } }),
    ]);

    const totalPages = Math.ceil(total / limit);

    return {
      data: tokens,
      pagination: {
        total,
        page,
        limit,
        totalPages,
        hasNextPage: page < totalPages,
        hasPrevPage: page > 1,
      },
    };
  }

  async getStats(query: { startDate?: string; endDate?: string } = {}) {
    const { byAction, byEntity, totalCount, todayCount } = await repo.getStats({
      startDate: parseDateBoundary(query.startDate, false),
      endDate: parseDateBoundary(query.endDate, true),
    });

    return {
      totalCount,
      todayCount,
      byAction: byAction.reduce((acc: Record<string, number>, item: any) => {
        acc[item._id ?? "UNKNOWN"] = item.count;
        return acc;
      }, {}),
      byEntity: byEntity.reduce((acc: Record<string, number>, item: any) => {
        acc[item._id ?? "UNKNOWN"] = item.count;
        return acc;
      }, {}),
    };
  }
}
