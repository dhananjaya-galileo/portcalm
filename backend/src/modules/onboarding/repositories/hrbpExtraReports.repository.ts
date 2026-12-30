import { prisma } from "../../../lib/prisma";

/** Narrows a Candidate / Employee where clause to nationality variants; no-op when unset. */
function nationalityWhere(nationalities?: string[]) {
  return nationalities?.length
    ? { nationality: { in: nationalities, mode: "insensitive" as const } }
    : {};
}

/** Division / sub-division / nationality filter shared by Candidate and Employee. */
function orgWhere(productCodes: string[], lobCodes: string[], nationalities?: string[]) {
  return {
    divisionCode: { in: productCodes },
    subdivisionCode: { in: lobCodes },
    ...nationalityWhere(nationalities),
  };
}

const PERSON_SELECT = {
  id: true,
  employeeId: true,
  fullName: true,
  nicOrPassport: true,
  nationality: true,
  divisionCode: true,
  subdivisionCode: true,
} as const;

/** Read-only queries behind the HRBP-only dashboard reports. */
export class HrbpExtraReportsRepository {
  /** Rejoin onboarding forms (form id = candidate id) with their latest action. */
  async findRejoinForms() {
    return prisma.onboardingForm.findMany({
      where: { isRejoin: true },
      select: {
        id: true,
        candidateName: true,
        status: true,
        currentStepOrder: true,
        isRehireRestricted: true,
        previousSubdivisionCode: true,
        transactions: {
          orderBy: { actedAt: "desc" },
          take: 1,
          select: { actedAt: true, action: true, role: true, comment: true },
        },
      },
    });
  }

  async findCandidatesByIds(
    ids: string[],
    productCodes: string[],
    lobCodes: string[],
    nationalities?: string[],
  ) {
    return prisma.candidate.findMany({
      where: { id: { in: ids }, isDeleted: false, ...orgWhere(productCodes, lobCodes, nationalities) },
      select: PERSON_SELECT,
    });
  }

  /** Offer-letter change requests raised after the offer was issued. */
  async findOfferChangeRequests(productCodes: string[], lobCodes: string[], nationalities?: string[]) {
    return prisma.candidateEvent.findMany({
      where: {
        eventType: "OFFER_LETTER_CHANGE_REQUEST",
        candidate: { isDeleted: false, ...orgWhere(productCodes, lobCodes, nationalities) },
      },
      select: {
        id: true,
        status: true,
        createdAt: true,
        candidate: { select: PERSON_SELECT },
        offerLetterChangeRequest: { select: { changeType: true, requestedDetails: true } },
        approval: {
          select: {
            pendingAt: { select: { role: { select: { name: true, displayName: true } } } },
            transactions: {
              orderBy: { actedAt: "desc" },
              take: 1,
              select: { actedAt: true, action: true, comment: true },
            },
          },
        },
      },
    });
  }

  /** Candidates with their uploaded documents and dependants (visa records). */
  async findCandidatesWithDocuments(
    productCodes: string[],
    lobCodes: string[],
    nationalities?: string[],
  ) {
    return prisma.candidate.findMany({
      where: { isDeleted: false, ...orgWhere(productCodes, lobCodes, nationalities) },
      select: {
        ...PERSON_SELECT,
        isExpat: true,
        joiningDate: true,
        visaImmigration: {
          where: { relationWithCandidate: { in: ["SPOUSE", "CHILDREN", "DEPENDENT"] } },
          select: { id: true, relationWithCandidate: true, passportFullName: true },
        },
        documents: { select: { documentType: true, visaImmigrationId: true } },
      },
    });
  }

  /** In-service employees with their uploaded documents and dependants. */
  async findEmployeesWithDocuments(
    productCodes: string[],
    lobCodes: string[],
    nationalities?: string[],
  ) {
    return prisma.employee.findMany({
      where: {
        isDeleted: false,
        employmentStatus: { notIn: ["RESIGNED", "TERMINATED", "DISCONTINUED"] },
        ...orgWhere(productCodes, lobCodes, nationalities),
      },
      select: {
        ...PERSON_SELECT,
        candidateId: true,
        isExpat: true,
        joiningDate: true,
        visaImmigration: {
          where: { relationWithCandidate: { in: ["SPOUSE", "CHILDREN", "DEPENDENT"] } },
          select: { id: true, relationWithCandidate: true, passportFullName: true },
        },
        documents: { select: { documentType: true, visaImmigrationId: true } },
      },
    });
  }

  /** Onboarding forms (form id = candidate id): status and applicant type. */
  async findOnboardingForms(candidateIds: string[]) {
    return prisma.onboardingForm.findMany({
      where: { id: { in: candidateIds } },
      select: { id: true, status: true, applicantType: true },
    });
  }

  /** Candidate ids (of those given) that already became employees, in any status. */
  async findConvertedCandidateIds(candidateIds: string[]) {
    const rows = await prisma.employee.findMany({
      where: { candidateId: { in: candidateIds } },
      select: { candidateId: true },
    });
    return new Set(rows.map((r) => r.candidateId as string));
  }

  /** Candidate ids (of those given) that accepted their offer letter. */
  async findCandidateIdsWithAcceptedOffer(candidateIds: string[]) {
    const rows = await prisma.approvalTransaction.findMany({
      where: { formId: { in: candidateIds }, role: "CANDIDATE", action: "APPROVED" },
      distinct: ["formId"],
      select: { formId: true },
    });
    return new Set(rows.map((r) => r.formId));
  }

  /** Employee profile / contract update and visa transfer requests. */
  async findEmployeeGeneralRequests(
    productCodes: string[],
    lobCodes: string[],
    nationalities?: string[],
  ) {
    return prisma.employeeEvent.findMany({
      where: {
        eventType: { in: ["CONTRACT_UPDATE", "VISA_TRANSFER"] },
        employee: { isDeleted: false, ...orgWhere(productCodes, lobCodes, nationalities) },
      },
      select: {
        id: true,
        eventType: true,
        status: true,
        createdAt: true,
        employee: { select: PERSON_SELECT },
        approval: {
          select: {
            pendingAt: { select: { role: { select: { name: true, displayName: true } } } },
            transactions: {
              orderBy: { actedAt: "desc" },
              take: 1,
              select: { actedAt: true, action: true, comment: true },
            },
          },
        },
      },
    });
  }

  /** Candidate re-onboarding and profile / contract / document-review requests. */
  async findCandidateGeneralRequests(
    productCodes: string[],
    lobCodes: string[],
    nationalities?: string[],
  ) {
    return prisma.candidateEvent.findMany({
      where: {
        eventType: { in: ["RE_ONBOARDING", "PROFILE_UPDATE", "CONTRACT_UPDATE", "DOCUMENT_REVIEW"] },
        candidate: { isDeleted: false, ...orgWhere(productCodes, lobCodes, nationalities) },
      },
      select: {
        id: true,
        eventType: true,
        status: true,
        createdAt: true,
        candidate: { select: PERSON_SELECT },
        reOnboardingRequest: { select: { reason: true } },
        approval: {
          select: {
            pendingAt: { select: { role: { select: { name: true, displayName: true } } } },
            transactions: {
              orderBy: { actedAt: "desc" },
              take: 1,
              select: { actedAt: true, action: true, comment: true },
            },
          },
        },
      },
    });
  }

  /** Employees still in service (EPF / ETF contribution population). */
  async findActiveEmployees(productCodes: string[], lobCodes: string[], nationalities?: string[]) {
    return prisma.employee.findMany({
      where: {
        isDeleted: false,
        employmentStatus: { notIn: ["RESIGNED", "TERMINATED", "DISCONTINUED"] },
        ...orgWhere(productCodes, lobCodes, nationalities),
      },
      select: { ...PERSON_SELECT, joiningDate: true },
    });
  }

  /** Payroll cycles of one month for the given sub-divisions. */
  async findPayrollCycles(month: number, year: number, lobCodes: string[]) {
    return prisma.payrollCycle.findMany({
      where: { month, year, subdivisionCode: { in: lobCodes } },
      select: { id: true, subdivisionCode: true, status: true },
    });
  }

  /** Sub-divisions that have ever run payroll in Sonar. */
  async findSubDivisionsWithPayroll(lobCodes: string[]) {
    const rows = await prisma.payrollCycle.findMany({
      where: { subdivisionCode: { in: lobCodes } },
      distinct: ["subdivisionCode"],
      select: { subdivisionCode: true },
    });
    return rows.map((r) => r.subdivisionCode);
  }

  async findPayrollsByCycles(cycleIds: string[]) {
    return prisma.payroll.findMany({
      where: { cycleId: { in: cycleIds } },
      select: {
        employeeId: true,
        cycleId: true,
        epfEmployee: true,
        epfEmployer: true,
        etfEmployer: true,
      },
    });
  }

  /** Exit records (resignation / termination) with their checklist fields. */
  async findDiscontinuations(
    productCodes: string[],
    lobCodes: string[],
    nationalities?: string[],
    options: { expatOnly?: boolean } = {},
  ) {
    return prisma.employeeDiscontinuation.findMany({
      where: {
        ...(options.expatOnly ? { isExpat: true } : {}),
        // Exited employees may be soft-deleted, so isDeleted is not filtered.
        employee: orgWhere(productCodes, lobCodes, nationalities),
      },
      select: {
        id: true,
        lastWorkingDay: true,
        reason: true,
        status: true,
        isExpat: true,
        isEpfEtfClaimed: true,
        isEpfClaimSubmitted: true,
        isReturnTicketSubmitted: true,
        returnTravelDate: true,
        resignationId: true,
        employee: { select: PERSON_SELECT },
      },
    });
  }
}
