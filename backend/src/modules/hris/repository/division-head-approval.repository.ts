import {
  ApprovalAction,
  PIPStatus,
  ReviewStatus,
  DiscontinuationStatus,
  ResignationStatus,
  AdhocReviewStatus,
} from "../../../../prisma/generated/prisma/enums";
import { Role } from "../../../config/roles";
import { prisma } from "../../../lib/prisma";
import { DOCUMENT_TYPES } from "../../../config/documentTypes.config";

/* -------------------------------------------------------------------------- */
/*                              REUSABLE SELECTS                              */
/* -------------------------------------------------------------------------- */

/** For Employee (PerformanceReview employee/supervisor) - Employee has employeeNo directly */
const employeeVitalSelect = {
  id: true,
  employeeId: true,
  employeeNo: true,
  fullName: true,
  email: true,
  designationId: true,
  departmentId: true,
  grade: true,
  employmentType: true,
  workLocation: true,
  designation: { select: { title: true } },
};

/** For Employee model (EmployeeConfirmation.employee) - Employee has employeeNo directly, no `employees` relation */
const employeeVitalSelectForEmployee = {
  id: true,
  employeeId: true,
  employeeNo: true,
  fullName: true,
  email: true,
  designationId: true,
  departmentId: true,
  grade: true,
  employmentType: true,
  workLocation: true,
  designation: { select: { title: true } },
};

/** Resolve employeeNo from Employee table when Candidate.employeeId = Employee.id */
async function enrichReviewsWithEmployeeNo<
  T extends { employee?: any; supervisor?: any },
>(items: T[]): Promise<T[]> {
  const ids = new Set<string>();
  for (const r of items) {
    if (r?.employee?.employeeId) ids.add(r.employee.employeeId);
    if (r?.supervisor?.employeeId) ids.add(r.supervisor.employeeId);
  }
  if (ids.size === 0) return items;
  const employees = await prisma.employee.findMany({
    where: { id: { in: [...ids] }, isDeleted: false },
    select: { id: true, employeeNo: true },
  });
  const map = new Map(employees.map((e) => [e.id, e.employeeNo]));
  return items.map((r) => {
    const empNo = (c: any) =>
      c?.employeeNo ??
      c?.employees?.employeeNo ??
      (c?.employeeId ? map.get(c.employeeId) : null);
    return {
      ...r,
      employee: r.employee
        ? {
          ...r.employee,
          employeeNo: empNo(r.employee) ?? r.employee.employeeNo,
        }
        : r.employee,
      supervisor: r.supervisor
        ? {
          ...r.supervisor,
          employeeNo: empNo(r.supervisor) ?? r.supervisor.employeeNo,
        }
        : r.supervisor,
    };
  }) as T[];
}

/* -------------------------------------------------------------------------- */
/*                    DIVISION HEAD APPROVAL REPOSITORY                       */
/* -------------------------------------------------------------------------- */

export class DivisionHeadApprovalRepository {
  async getAccessibleSubdivisions(userId: string, role: string): Promise<string[] | null> {
    const restrictedRoles = [Role.DIVISION_HEAD, Role.DIVISION_ER, Role.HRBP, Role.HRBP_HEAD];
    if (!restrictedRoles.includes(role as Role)) return null;

    const subDivs = await prisma.subDivisions.findMany({
      where: {
        OR: [
          { divisionHeadId: userId },
          { divisionErId: userId },
          { hrbpId: userId },
          { hrbpHeadId: userId },
        ],
      },
      select: { lobCode: true },
    });
    return subDivs.map((s) => s.lobCode);
  }

  /* -------------------------- Pending Reviews -------------------------- */
  async findPendingReviews(userId?: string, role?: string) {
    const lobCodes = userId && role ? await this.getAccessibleSubdivisions(userId, role) : null;

    const where: any = {
      status: { in: [ReviewStatus.PENDING_DIVISION_APPROVAL, ReviewStatus.PENDING_DIVISION_FINAL_APPROVAL] },
      cancelWithdrawStatus: { not: "PENDING_APPROVAL" },
      employee: { isDeleted: false },
    };

    if (lobCodes) {
      where.employee = { subdivisionCode: { in: lobCodes } };
    }

    const items = await prisma.performanceReview.findMany({
      where,
      orderBy: {
        createdAt: "desc",
      },
      select: {
        id: true,
        employeeId: true,
        supervisorId: true,
        rating: true,
        remarks: true,
        reviewPeriod: true,
        status: true,
        evaluationData: true,
        createdAt: true,
        employee: {
          select: employeeVitalSelect,
        },
        supervisor: {
          select: {
            id: true,
            fullName: true,
            employeeId: true,
            employeeNo: true,
            email: true,
            designationId: true,
            designation: { select: { title: true } },
          },
        },
      },
    });
    return enrichReviewsWithEmployeeNo(items);
  }

  async findPendingReviewsPaginated(params: {
    page?: number;
    limit?: number;
    search?: string;
    rating?: number;
    reviewPeriod?: string;
    userId?: string;
    role?: string;
    ids?: string[];
  }) {
    const page = Math.max(1, params.page ?? 1);
    const limit = Math.min(50, Math.max(1, params.limit ?? 10));
    const skip = (page - 1) * limit;

    const search = (params.search ?? "").trim().toLowerCase();
    const ratingFilter = params.rating;
    const periodFilter = (params.reviewPeriod ?? "").trim();

    const lobCodes = params.userId && params.role ? await this.getAccessibleSubdivisions(params.userId, params.role) : null;

    const where: any = {
      status: { in: [ReviewStatus.PENDING_DIVISION_APPROVAL, ReviewStatus.PENDING_DIVISION_FINAL_APPROVAL] },
      cancelWithdrawStatus: { not: "PENDING_APPROVAL" },
      employee: { isDeleted: false },
    };

    if (params.ids) where.id = { in: params.ids };

    if (lobCodes) {
      where.employee = { subdivisionCode: { in: lobCodes } };
    }

    if (search) {
      where.OR = [
        { employee: { fullName: { contains: search, mode: "insensitive" } } },
        { employee: { employeeId: { contains: search, mode: "insensitive" } } },
        { employee: { email: { contains: search, mode: "insensitive" } } },
        { employee: { nicOrPassport: { contains: search, mode: "insensitive" } } },
      ];
    }
    if (ratingFilter != null && ratingFilter >= 1 && ratingFilter <= 5) {
      where.rating = ratingFilter;
    }
    if (periodFilter) {
      where.reviewPeriod = { contains: periodFilter, mode: "insensitive" };
    }

    const [items, total] = await Promise.all([
      prisma.performanceReview.findMany({
        where,
        skip,
        take: limit,
        orderBy: { createdAt: "desc" },
        select: {
          id: true,
          employeeId: true,
          supervisorId: true,
          rating: true,
          remarks: true,
          reviewPeriod: true,
          status: true,
          evaluationData: true,
          createdAt: true,
          employee: {
            select: employeeVitalSelect,
          },
          supervisor: {
            select: {
              id: true,
              fullName: true,
              employeeId: true,
              employeeNo: true,
              email: true,
              designationId: true,
              designation: { select: { title: true } },
            },
          },
        },
      }),
      prisma.performanceReview.count({ where }),
    ]);

    const enriched = await enrichReviewsWithEmployeeNo(items);
    return {
      data: enriched,
      pagination: {
        page,
        limit,
        total,
        totalPages: Math.ceil(total / limit),
      },
    };
  }

  /* ---------------------------- Pending PIPs ---------------------------- */
  async findPendingPIPs(userId?: string, role?: string) {
    const lobCodes = userId && role ? await this.getAccessibleSubdivisions(userId, role) : null;
    const where: any = {
      status: PIPStatus.SUCCESS,
      isDivisionApproved: false,
    };

    if (lobCodes) {
      where.employee = { subdivisionCode: { in: lobCodes } };
    }

    return prisma.employeePIP.findMany({
      where,
      orderBy: {
        createdAt: "desc",
      },
      select: {
        id: true,
        employeeId: true,
        supervisorId: true,
        reviewId: true,
        reason: true,
        startDate: true,
        endDate: true,
        durationDays: true,
        status: true,
        createdAt: true,
        employee: {
          select: employeeVitalSelectForEmployee,
        },
      },
    });
  }

  async findPendingPIPsPaginated(params: {
    page?: number;
    limit?: number;
    search?: string;
    userId?: string;
    role?: string;
    ids?: string[];
  }) {
    const page = Math.max(1, params.page ?? 1);
    const limit = Math.min(50, Math.max(1, params.limit ?? 10));
    const skip = (page - 1) * limit;
    const search = (params.search ?? "").trim().toLowerCase();

    const lobCodes = params.userId && params.role ? await this.getAccessibleSubdivisions(params.userId, params.role) : null;

    const where: any = {
      status: PIPStatus.SUCCESS,
      isDivisionApproved: false,
      employee: { isDeleted: false },
    };

    if (params.ids) where.id = { in: params.ids };

    if (lobCodes) {
      where.employee = { subdivisionCode: { in: lobCodes } };
    }

    if (search) {
      where.OR = [
        { employee: { fullName: { contains: search, mode: "insensitive" } } },
        { employee: { employeeId: { contains: search, mode: "insensitive" } } },
        { employee: { email: { contains: search, mode: "insensitive" } } },
        { employee: { nicOrPassport: { contains: search, mode: "insensitive" } } },
      ];
    }

    const [items, total] = await Promise.all([
      prisma.employeePIP.findMany({
        where,
        skip,
        take: limit,
        orderBy: { createdAt: "desc" },
        select: {
          id: true,
          employeeId: true,
          supervisorId: true,
          reviewId: true,
          reason: true,
          startDate: true,
          endDate: true,
          durationDays: true,
          status: true,
          createdAt: true,
          employee: {
            select: employeeVitalSelectForEmployee,
          },
        },
      }),
      prisma.employeePIP.count({ where }),
    ]);

    return {
      data: items,
      pagination: {
        page,
        limit,
        total,
        totalPages: Math.ceil(total / limit),
      },
    };
  }

  /* ----------------------- Pending Confirmations ------------------------ */
  async findPendingConfirmations(userId?: string, role?: string) {
    const lobCodes = userId && role ? await this.getAccessibleSubdivisions(userId, role) : null;
    const where: any = {
      isDivisionApproved: false,
    };

    if (lobCodes) {
      where.employee = { subdivisionCode: { in: lobCodes } };
    }

    return prisma.employeeConfirmation.findMany({
      where,
      orderBy: {
        createdAt: "desc",
      },
      select: {
        id: true,
        employeeId: true,
        supervisorId: true,
        reviewId: true,
        ratingSnapshot: true,
        recommendedStatus: true,
        isSalaryIncrement: true,
        isPromotion: true,
        isDivisionRequestedCorrections: true,
        createdAt: true,
        employee: {
          select: employeeVitalSelectForEmployee,
        },
      },
    });
  }

  async findPendingConfirmationsPaginated(params: {
    page?: number;
    limit?: number;
    search?: string;
    userId?: string;
    role?: string;
    ids?: string[];
  }) {
    const page = Math.max(1, params.page ?? 1);
    const limit = Math.min(50, Math.max(1, params.limit ?? 10));
    const skip = (page - 1) * limit;
    const search = (params.search ?? "").trim().toLowerCase();

    const lobCodes = params.userId && params.role ? await this.getAccessibleSubdivisions(params.userId, params.role) : null;

    const where: any = {
      isDivisionApproved: false,
      employee: { isDeleted: false },
    };

    if (params.ids) where.id = { in: params.ids };

    if (lobCodes) {
      where.employee = { subdivisionCode: { in: lobCodes } };
    }

    if (search) {
      where.OR = [
        { employee: { fullName: { contains: search, mode: "insensitive" } } },
        { employee: { employeeId: { contains: search, mode: "insensitive" } } },
        { employee: { email: { contains: search, mode: "insensitive" } } },
        { employee: { nicOrPassport: { contains: search, mode: "insensitive" } } },
      ];
    }

    const [items, total] = await Promise.all([
      prisma.employeeConfirmation.findMany({
        where,
        skip,
        take: limit,
        orderBy: { createdAt: "desc" },
        select: {
          id: true,
          employeeId: true,
          supervisorId: true,
          reviewId: true,
          ratingSnapshot: true,
          recommendedStatus: true,
          isSalaryIncrement: true,
          isPromotion: true,
          isDivisionRequestedCorrections: true,
          createdAt: true,
          employee: {
            select: employeeVitalSelectForEmployee,
          },
        },
      }),
      prisma.employeeConfirmation.count({ where }),
    ]);

    return {
      data: items,
      pagination: {
        page,
        limit,
        total,
        totalPages: Math.ceil(total / limit),
      },
    };
  }

  /* ----------------------- Sidebar Stats Counts ------------------------ */
  /** Lightweight count-only queries for sidebar badges. Each count is independent
   *  so a failure on one model doesn't bring the whole endpoint down. */
  async getSidebarStatsCounts(userId?: string, role?: string) {
    let pendingReviews = 0;
    let pendingPips = 0;
    let pendingConfirmations = 0;
    let pendingOffers = 0;

    const lobCodes = userId && role ? await this.getAccessibleSubdivisions(userId, role) : null;
    const employeeFilter = lobCodes ? { subdivisionCode: { in: lobCodes }, isDeleted: false } : { isDeleted: false };

    try {
      pendingReviews = await prisma.performanceReview.count({
        where: {
          status: { in: [ReviewStatus.PENDING_DIVISION_APPROVAL, ReviewStatus.PENDING_DIVISION_FINAL_APPROVAL] },
          cancelWithdrawStatus: { not: "PENDING_APPROVAL" },
          employee: employeeFilter,
        },
      });
    } catch {
      pendingReviews = 0;
    }

    try {
      // PIP actions are now handled via Review/Confirmation trackers, so we remove the badge here to avoid confusion.
      pendingPips = 0;
    } catch {
      pendingPips = 0;
    }

    try {
      pendingConfirmations = await prisma.employeeConfirmation.count({
        where: {
          isDivisionApproved: false,
          employee: employeeFilter,
        },
      });
    } catch {
      pendingConfirmations = 0;
    }

    let rvPending = 0;
    try {
      rvPending = await prisma.candidate.count({
        where: {
          isDeleted: false,
          isRvIssued: true,
          subdivisionCode: lobCodes ? { in: lobCodes } : undefined,
          documents: {
            some: {
              OR: [
                { documentType: DOCUMENT_TYPES.REQUEST_DIE_RV },
                { documentType: DOCUMENT_TYPES.REQUEST_DIE_RV_DEPENDANT },
              ],
              isApproved: false,
            },
          },
        },
      });
    } catch {
      rvPending = 0;
    }

    try {
      // Find all step orders where the role is Role.CANDIDATE (the acceptance step)
      const candidateSteps = await prisma.workflowStep.findMany({
        where: { role: Role.CANDIDATE },
        select: { workflowId: true, stepOrder: true },
      });

      if (candidateSteps.length === 0) {
        pendingOffers = 0;
      } else {
        // Find forms currently AT any of these candidate/acceptance steps
        // AND that have been formally approved by the Senior Manager HR
        const matchingForms = await prisma.onboardingForm.findMany({
          where: {
            OR: candidateSteps.map((cs) => ({
              workflowId: cs.workflowId,
              currentStepOrder: cs.stepOrder,
            })),
            transactions: {
              some: {
                role: Role.SENIOR_MANAGER_HR,
                action: ApprovalAction.APPROVED,
              },
            },
          },
          select: { id: true },
        });

        const formIds = matchingForms.map((f) => f.id);

        if (formIds.length === 0) {
          pendingOffers = 0;
        } else {
          // Count only those who have had an offer letter generated AND approved (signed)
          pendingOffers = await prisma.candidate.count({
            where: {
              id: { in: formIds },
              isDeleted: false,
              subdivisionCode: lobCodes ? { in: lobCodes } : undefined,
              documents: {
                some: {
                  documentType: {
                    in: [
                      DOCUMENT_TYPES.OFFER_LETTER_EXPAT,
                      DOCUMENT_TYPES.OFFER_LETTER_LOCAL,
                    ],
                  },
                  isApproved: true, // Specifically check for the signed/approved version
                  visaImmigrationId: null,
                },
              },
            },
          });
        }
      }
    } catch (err) {
      console.error("pendingOffers count error:", err);
      pendingOffers = 0;
    }

    let pendingApplyChanges = 0;
    try {
      pendingApplyChanges = await prisma.employeeConfirmation.count({
        where: {
          isDivisionApproved: true,
          changeLogs: { none: {} },
          employee: employeeFilter,
        },
      });
    } catch {
      pendingApplyChanges = 0;
    }

    let pendingAllowanceLetters = 0;
    try {
      pendingAllowanceLetters = await prisma.performanceReview.count({
        where: {
          type: "CONTRACT_RENEWAL",
          status: "APPROVED_BY_DIVISION",
          allowanceLetter: null,
          employee: employeeFilter,
          contractRenewals: {
            some: {
              recommendedAction: {
                in: ["RENEW", "RENEW_WITH_CHANGES", "EXTEND"],
              },
            },
          },
        },
      });
    } catch {
      pendingAllowanceLetters = 0;
    }

    // Count candidates who accepted their offer but are pending Onboarding Reviewer confirmation
    let offerAccepted = 0;
    try {
      // Find all form IDs where the CANDIDATE role has APPROVED (accepted the offer)
      const acceptedOfferTxs = await prisma.approvalTransaction.findMany({
        where: {
          role: Role.CANDIDATE,
          action: ApprovalAction.APPROVED,
        },
        select: { formId: true },
        distinct: ["formId"],
      });

      const acceptedFormIds = acceptedOfferTxs.map((tx) => tx.formId);

      if (acceptedFormIds.length > 0) {
        offerAccepted = await prisma.candidate.count({
          where: {
            id: { in: acceptedFormIds },
            isDeleted: false,
            divisionErMarkJoined: true,
            onBoardingReviewerConfirmed: false,
            subdivisionCode: lobCodes ? { in: lobCodes } : undefined,
          },
        });
      }
    } catch (err) {
      console.error("offerAccepted count error:", err);
      offerAccepted = 0;
    }

    let pendingServiceLetters = 0;
    try {
      pendingServiceLetters = await prisma.employeeDiscontinuation.count({
        where: {
          status: "PENDING_GM_SIGN_OFF",
          isGmSignedServiceLetter: false,
          employee: employeeFilter,
        },
      });
    } catch {
      pendingServiceLetters = 0;
    }

    let pendingResignationEr = 0;
    let pendingResignationSupervisor = 0;
    let pendingResignationHead = 0;

    try {
      pendingResignationEr = await prisma.employeeResignation.count({
        where: { status: ResignationStatus.PENDING_DIVISION_ER, employee: employeeFilter },
      });
      pendingResignationSupervisor = await prisma.employeeResignation.count({
        where: { status: ResignationStatus.PENDING_SUPERVISOR_APPROVAL, employee: employeeFilter },
      });
      pendingResignationHead = await prisma.employeeResignation.count({
        where: { status: ResignationStatus.PENDING_DIVISION_HEAD_APPROVAL, employee: employeeFilter },
      });
    } catch {
      // stay at 0
    }

    let pendingDiscontinuations = 0;
    try {
      pendingDiscontinuations = await prisma.employeeDiscontinuation.count({
        where: { status: DiscontinuationStatus.PENDING_CHECKLIST, employee: employeeFilter },
      });
    } catch {
      pendingDiscontinuations = 0;
    }

    let pendingAdhocReviews = 0;
    try {
      pendingAdhocReviews = await prisma.adhocReview.count({
        where: {
          status: {
            in: [
              AdhocReviewStatus.PENDING_DIVISION_APPROVAL,
              AdhocReviewStatus.PENDING_DIVISION_FINAL_APPROVAL,
            ],
          },
          employee: employeeFilter,
        },
      });
    } catch {
      pendingAdhocReviews = 0;
    }

    let pendingBehavioralIssues = 0;
    try {
      if (role === Role.DIVISION_HEAD) {
        pendingBehavioralIssues = await prisma.behavioralIssue.count({
          where: {
            status: "PENDING_INITIAL_APPROVAL",
            employee: employeeFilter,
          },
        });
      } else if (role === Role.HRBP || role === Role.HRBP_HEAD) {
        pendingBehavioralIssues = await prisma.behavioralIssue.count({
          where: {
            status: "PENDING_HRBP_REVIEW",
            employee: employeeFilter,
          },
        });
      } else if (role === Role.HR_OPS || role === Role.HR_MANAGER) {
        pendingBehavioralIssues = await prisma.behavioralIssue.count({
          where: {
            status: {
              in: [
                "UNDER_INVESTIGATION",
                "OUTCOME_PENDING",
              ],
            },
            employee: employeeFilter,
          },
        });
      } else if (role === Role.DIVISION_ER) {
        pendingBehavioralIssues = await prisma.behavioralIssue.count({
          where: {
            status: "PENDING_INITIAL_APPROVAL",
            employee: employeeFilter,
          },
        });
      }
    } catch (err) {
      console.error("pendingBehavioralIssues count error:", err);
      pendingBehavioralIssues = 0;
    }

    let pendingUnauthorizedAbsence = 0;
    try {
      if (role === Role.DIVISION_HEAD) {
        pendingUnauthorizedAbsence = await prisma.unauthorizedAbsenceCase.count({
          where: {
            status: { in: ["FIRST_NOTICE_PENDING_DH_APPROVAL", "FINAL_NOTICE_PENDING_DH_APPROVAL"] },
            employee: employeeFilter,
          },
        });
      } else if (role === Role.HR_OPS || role === Role.HR_MANAGER) {
        pendingUnauthorizedAbsence = await prisma.unauthorizedAbsenceCase.count({
          where: {
            status: {
              in: [
                "FIRST_NOTICE_PENDING_HR_PROCESSING",
                "FINAL_NOTICE_PENDING_HR_PROCESSING",
                "TERMINATION_PENDING_HR_PROCESSING",
              ],
            },
            employee: employeeFilter,
          },
        });
      }
    } catch (err) {
      console.error("pendingUnauthorizedAbsence count error:", err);
      pendingUnauthorizedAbsence = 0;
    }

    return {
      pendingReviews,
      pendingPips,
      pendingConfirmations,
      pendingOffers,
      pendingApplyChanges,
      pendingAllowanceLetters,
      offerAccepted,
      pendingServiceLetters,
      pendingResignationEr,
      pendingResignationSupervisor,
      pendingResignationHead,
      pendingDiscontinuations,
      pendingAdhocReviews,
      pendingBehavioralIssues,
      pendingUnauthorizedAbsence,
      pendingLocalContractRenewals: await prisma.performanceReview.count({
        where: {
          type: "CONTRACT_RENEWAL",
          status: "APPROVED_BY_DIVISION",
          employee: { ...employeeFilter, isExpat: false },
        },
      }),
    };
  }
}
