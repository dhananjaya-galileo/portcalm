import { prisma } from "../../../lib/prisma";
import { DOCUMENT_TYPES } from "../../../config/documentTypes.config";
import { OPEN_LE_REAPPLY_STATUSES } from "../utils/visaApplicationPipeline";
import { HCU_ELIGIBLE_CANDIDATE } from "../utils/hcuEligibility";

/** A visa record with any health check booking / result on it. */
const HEALTH_CHECK_ACTIVITY = {
  OR: [
    { healthCheckAppointment: { not: null } },
    { healthCheckResultStatus: { not: null } },
    { healthCheckPassedDate: { not: null } },
    { hcuSlotNotAvailable: true },
  ],
};

const HEALTH_CHECK_VISA_SELECT = {
  id: true,
  relationWithCandidate: true,
  passportFullName: true,
  passportNationality: true,
  passportNumber: true,
  healthCheckAppointment: true,
  healthCheckAppointmentTime: true,
  hcuBookedAppointmentTime: true,
  hcuAppointmentConfirm: true,
  hcuSlotNotAvailable: true,
  healthCheckResultStatus: true,
  healthCheckPassedDate: true,
  arrivalDateTime: true,
} as const;

/** Approval state of a Candidate / Employee event, for request pipelines. */
const EVENT_APPROVAL_SELECT = {
  pendingAt: { select: { role: { select: { name: true, displayName: true } } } },
  template: {
    select: { steps: { select: { stepOrder: true, role: { select: { name: true } } } } },
  },
  transactions: {
    orderBy: { actedAt: "desc" as const },
    select: { stepOrder: true, action: true, comment: true, actedAt: true },
  },
};

const DIE_MEMBERSHIP_SELECT = {
  createdAt: true,
  dieRequestBatch: {
    select: { isApproved: true, status: true, requestLetterKey: true, documentKeys: true },
  },
} as const;

const EXIT_EMPLOYEE_SELECT = {
  id: true,
  fullName: true,
  nationality: true,
  employeeNo: true,
  nicOrPassport: true,
  isExpat: true,
  divisionCode: true,
  subdivisionCode: true,
} as const;

/** Employee fields for the PCEC / DIE batch tabs of the visa applications report. */
const PIPELINE_EMPLOYEE_SELECT = {
  id: true,
  fullName: true,
  nationality: true,
  employeeNo: true,
  nicOrPassport: true,
  divisionCode: true,
  subdivisionCode: true,
  visaImmigration: {
    select: {
      relationWithCandidate: true,
      passportFullName: true,
      passportNationality: true,
      passportNumber: true,
    },
  },
} as const;

/** Narrows a Candidate / Employee where clause to nationality variants; no-op when unset. */
function byNationality(nationalities?: string[]) {
  return nationalities?.length
    ? { nationality: { in: nationalities, mode: "insensitive" as const } }
    : {};
}

/**
 * The person's own nationality, or any dependant's passport nationality — for
 * reports that list dependants as rows of their own (rows are then narrowed
 * per row in the service).
 */
function byNationalityOrDependant(nationalities?: string[]) {
  return nationalities?.length
    ? {
        OR: [
          { nationality: { in: nationalities, mode: "insensitive" as const } },
          {
            visaImmigration: {
              some: { passportNationality: { in: nationalities, mode: "insensitive" as const } },
            },
          },
        ],
      }
    : {};
}

/** A visa record's passport nationality, or its employee's nationality. */
function byPassportOrEmployeeNationality(nationalities?: string[]) {
  return nationalities?.length
    ? {
        OR: [
          { passportNationality: { in: nationalities, mode: "insensitive" as const } },
          { employee: { nationality: { in: nationalities, mode: "insensitive" as const } } },
        ],
      }
    : {};
}

const SCOPE_SUB_DIVISION_SELECT = {
  id: true,
  lobCode: true,
  lobName: true,
  division: {
    select: { id: true, companyName: true, productCode: true },
  },
} as const;

export class ClientServiceRepository {
  /** Active sub-divisions explicitly assigned to a Client Service Head / Team user. */
  async getAssignedSubDivisions(userId: string) {
    return prisma.subDivisions.findMany({
      where: {
        isActive: true,
        OR: [
          { clientServiceHeadId: userId },
          { clientServiceTeamId: userId },
          { clientServiceTeamMembers: { some: { userId } } },
        ],
      },
      select: SCOPE_SUB_DIVISION_SELECT,
      orderBy: { lobName: "asc" },
    });
  }

  /** Every active sub-division — the scope of organisation-wide roles (HR Data Analyst). */
  async getAllActiveSubDivisions() {
    return prisma.subDivisions.findMany({
      where: { isActive: true },
      select: SCOPE_SUB_DIVISION_SELECT,
      orderBy: { lobName: "asc" },
    });
  }

  /** Stored nationality values of candidates and employees in scope (raw, not deduplicated). */
  async findDistinctNationalities(productCodes: string[], lobCodes: string[]) {
    const where = {
      isDeleted: false,
      divisionCode: { in: productCodes },
      subdivisionCode: { in: lobCodes },
    };
    // Dependants are filtered by their passport nationality, so list those too.
    const [candidates, employees, candidateDependants, employeeDependants] = await Promise.all([
      prisma.candidate.groupBy({ by: ["nationality"], where }),
      prisma.employee.groupBy({ by: ["nationality"], where }),
      prisma.candidateVisaImmigration.groupBy({
        by: ["passportNationality"],
        where: { relationWithCandidate: { in: ["SPOUSE", "CHILDREN", "DEPENDENT"] }, candidate: where },
      }),
      prisma.employeeVisaImmigration.groupBy({
        by: ["passportNationality"],
        where: { relationWithCandidate: { in: ["SPOUSE", "CHILDREN", "DEPENDENT"] }, employee: where },
      }),
    ]);
    return [
      ...[...candidates, ...employees].map((r) => r.nationality),
      ...[...candidateDependants, ...employeeDependants].map((r) => r.passportNationality),
    ];
  }

  /** Division / sub-division codes of an employee, used to enforce scope. */
  async findEmployeeOrgCodes(employeeId: string) {
    return prisma.employee.findFirst({
      where: { id: employeeId, isDeleted: false },
      select: { divisionCode: true, subdivisionCode: true },
    });
  }

  /** Division / sub-division codes of a candidate, used to enforce scope. */
  async findCandidateOrgCodes(candidateId: string) {
    return prisma.candidate.findFirst({
      where: { id: candidateId, isDeleted: false },
      select: { divisionCode: true, subdivisionCode: true },
    });
  }

  /**
   * Expat candidates in scope with everything the "New Visa Applications"
   * report needs to place them in the visa pipeline: police clearance / PC
   * letter documents, PCEC and DIE batch membership, WO confirmation (PCEC
   * cover letter approval) and LE / EV issue data for self and dependents.
   */
  async findVisaPipelineCandidates(
    productCodes: string[],
    lobCodes: string[],
    nationalities?: string[],
  ) {
    return prisma.candidate.findMany({
      where: {
        isDeleted: false,
        isExpat: true,
        divisionCode: { in: productCodes },
        subdivisionCode: { in: lobCodes },
        ...byNationalityOrDependant(nationalities),
      },
      select: {
        id: true,
        fullName: true,
        nationality: true,
        employeeNo: true,
        nicOrPassport: true,
        divisionCode: true,
        subdivisionCode: true,
        createdAt: true,
        entryType: true,
        isLeVisaIssued: true,
        isEntryVisaIssued: true,
        isRvIssued: true,
        candidateEvents: {
          where: {
            eventType: "LE_REAPPLY",
            status: { in: OPEN_LE_REAPPLY_STATUSES },
          },
          select: { id: true },
          take: 1,
        },
        documents: {
          where: {
            visaImmigrationId: null,
            OR: [
              { documentType: DOCUMENT_TYPES.POLICE_CLEARANCE },
              {
                documentType: DOCUMENT_TYPES.OFFER_LETTER_EXPAT,
                isApproved: true,
              },
              // Division ER's WO "Hold" flags the PCEC cover letter document.
              { documentType: DOCUMENT_TYPES.PCEC_COVER_LETTER, isHold: true },
            ],
          },
          select: { documentType: true, isApproved: true, isHold: true },
        },
        visaImmigration: {
          select: {
            id: true,
            relationWithCandidate: true,
            passportFullName: true,
            passportNationality: true,
            passportNumber: true,
            isLeVisaIssued: true,
            isEntryVisaIssued: true,
            landingEndorsementIssuedDate: true,
            landingEndorsementReissuedDate: true,
            entryVisaIssuedDate: true,
            entryVisaReissuedDate: true,
            arrivalDateToSriLanka: true,
            isHcuCleared: true,
            documents: {
              where: { documentType: DOCUMENT_TYPES.POLICE_CLEARANCE },
              select: { id: true, isApproved: true },
            },
          },
        },
        pcecRequestItems: {
          select: {
            createdAt: true,
            pcecBatch: { select: { status: true, isApproved: true, requestNo: true } },
          },
        },
        dieRequestCandidates: {
          select: {
            createdAt: true,
            dieRequestBatch: { select: { status: true, batchType: true, pcecRefNo: true } },
          },
        },
        pcecCoverLetterApproval: {
          select: { status: true, notes: true },
        },
      },
    });
  }

  /**
   * Employees in scope sitting in an OPEN DEPENDANT or EMPLOYEE DIE batch
   * (a DIE batch stays OPEN until SM HR approves it).
   */
  async findPendingEmployeeDieItems(
    productCodes: string[],
    lobCodes: string[],
    nationalities?: string[],
  ) {
    return prisma.dieRequestCandidate.findMany({
      where: {
        employee: {
          isDeleted: false,
          divisionCode: { in: productCodes },
          subdivisionCode: { in: lobCodes },
          ...byNationality(nationalities),
        },
        dieRequestBatch: {
          status: "OPEN",
          batchType: { in: ["DEPENDANT", "EMPLOYEE"] },
        },
      },
      select: {
        id: true,
        createdAt: true,
        dieRequestBatch: { select: { batchType: true, pcecRefNo: true } },
        employee: { select: PIPELINE_EMPLOYEE_SELECT },
      },
    });
  }

  /**
   * Employees in scope sitting in an OPEN, not-yet-approved DEPENDANT or
   * EMPLOYEE (renewal / restamping) PCEC batch — the employee-side
   * counterpart of the candidate PCEC membership above.
   */
  async findPendingEmployeePcecItems(
    productCodes: string[],
    lobCodes: string[],
    nationalities?: string[],
  ) {
    return prisma.pcecRequestItem.findMany({
      where: {
        employee: {
          isDeleted: false,
          divisionCode: { in: productCodes },
          subdivisionCode: { in: lobCodes },
          ...byNationality(nationalities),
        },
        pcecBatch: {
          status: "OPEN",
          isApproved: false,
          batchType: { in: ["DEPENDANT", "EMPLOYEE"] },
        },
      },
      select: {
        id: true,
        createdAt: true,
        pcecBatch: { select: { batchType: true, purpose: true, requestNo: true } },
        employee: { select: PIPELINE_EMPLOYEE_SELECT },
      },
    });
  }

  /**
   * Dependant visa records of employees in scope who went through dependant
   * onboarding (a DEPENDANT onboarding form or DEPENDANT DIE batch) — the
   * LE / EV holders added after the employee was onboarded. Includes the
   * employee's candidate passports so dependants copied over from onboarding
   * can be told apart.
   */
  async findEmployeeDependantVisaHolders(
    productCodes: string[],
    lobCodes: string[],
    nationalities?: string[],
  ) {
    return prisma.employeeVisaImmigration.findMany({
      where: {
        relationWithCandidate: { in: ["SPOUSE", "CHILDREN", "DEPENDENT"] },
        ...byPassportOrEmployeeNationality(nationalities),
        employee: {
          isDeleted: false,
          divisionCode: { in: productCodes },
          subdivisionCode: { in: lobCodes },
          OR: [
            { linkedOnboardingForms: { some: { applicantType: "DEPENDANT" } } },
            { dieRequestCandidate: { some: { dieRequestBatch: { is: { batchType: "DEPENDANT" } } } } },
          ],
        },
      },
      select: {
        id: true,
        relationWithCandidate: true,
        passportFullName: true,
        passportNationality: true,
        passportNumber: true,
        landingEndorsementIssuedDate: true,
        arrivalDateToSriLanka: true,
        isHcuCleared: true,
        isRvIssued: true,
        residenceVisaIssuedDate: true,
        employee: {
          select: {
            id: true,
            fullName: true,
            nationality: true,
            employeeNo: true,
            divisionCode: true,
            subdivisionCode: true,
            entryType: true,
            candidate: { select: { visaImmigration: { select: { passportNumber: true } } } },
            dieRequestCandidate: {
              orderBy: { createdAt: "desc" },
              select: { createdAt: true, dieRequestBatch: { select: { batchType: true } } },
            },
          },
        },
      },
    });
  }

  /** In-flight dependant onboarding forms for employees in scope. */
  async findDependantPipelineForms(
    productCodes: string[],
    lobCodes: string[],
    nationalities?: string[],
  ) {
    return prisma.onboardingForm.findMany({
      where: {
        applicantType: "DEPENDANT",
        status: { in: ["PENDING", "IN_PROGRESS"] },
        employee: {
          divisionCode: { in: productCodes },
          subdivisionCode: { in: lobCodes },
          ...byNationality(nationalities),
        },
      },
      select: {
        id: true,
        status: true,
        currentStepOrder: true,
        workflow: { select: { steps: { select: { stepOrder: true, role: true } } } },
        transactions: {
          orderBy: { actedAt: "desc" },
          select: { role: true, action: true, comment: true, actedAt: true },
        },
        employee: {
          select: {
            id: true,
            fullName: true,
            nationality: true,
            employeeNo: true,
            nicOrPassport: true,
            divisionCode: true,
            subdivisionCode: true,
            visaImmigration: {
              where: { relationWithCandidate: { in: ["SPOUSE", "CHILDREN", "DEPENDENT"] } },
              select: { passportFullName: true, passportNumber: true },
            },
          },
        },
      },
    });
  }

  /**
   * Candidates in scope (not yet onboarded as employees) with health check
   * activity on any visa record (self or dependent), or sitting in an HCU batch.
   */
  async findHealthCheckCandidates(
    productCodes: string[],
    lobCodes: string[],
    nationalities?: string[],
  ) {
    return prisma.candidate.findMany({
      where: {
        isDeleted: false,
        divisionCode: { in: productCodes },
        subdivisionCode: { in: lobCodes },
        employees: { is: null },
        AND: [
          byNationalityOrDependant(nationalities),
          HCU_ELIGIBLE_CANDIDATE,
          {
            OR: [
              { hcuBatchItems: { some: {} } },
              { hcuSlotNotAvailable: true },
              { visaImmigration: { some: HEALTH_CHECK_ACTIVITY } },
            ],
          },
        ],
      },
      select: {
        id: true,
        fullName: true,
        nationality: true,
        employeeNo: true,
        divisionCode: true,
        subdivisionCode: true,
        hcuAppointmentConfirm: true,
        hcuSlotNotAvailable: true,
        isLeVisaIssued: true,
        arrivalDateTime: true,
        hcuBatchItems: {
          select: { batch: { select: { purpose: true, batchType: true } } },
        },
        visaImmigration: { select: HEALTH_CHECK_VISA_SELECT },
      },
    });
  }

  /**
   * Employees in scope with health check activity (current visa records or
   * an HCU batch), plus archived HC history so completed renewals from past
   * cycles still count in daily / monthly views.
   */
  async findHealthCheckEmployees(
    productCodes: string[],
    lobCodes: string[],
    nationalities?: string[],
  ) {
    return prisma.employee.findMany({
      where: {
        isDeleted: false,
        divisionCode: { in: productCodes },
        subdivisionCode: { in: lobCodes },
        AND: [byNationalityOrDependant(nationalities)],
        OR: [
          { HcuBatchItem: { some: {} } },
          { healthCheckHistories: { some: {} } },
          { hcuSlotNotAvailable: true, isLeVisaIssued: true },
          { visaImmigration: { some: HEALTH_CHECK_ACTIVITY } },
        ],
      },
      select: {
        id: true,
        fullName: true,
        nationality: true,
        employeeNo: true,
        divisionCode: true,
        subdivisionCode: true,
        hcuAppointmentConfirm: true,
        hcuSlotNotAvailable: true,
        isLeVisaIssued: true,
        arrivalDateTime: true,
        HcuBatchItem: {
          orderBy: { createdAt: "desc" },
          take: 1,
          select: { batch: { select: { purpose: true, batchType: true } } },
        },
        visaImmigration: { select: HEALTH_CHECK_VISA_SELECT },
        healthCheckHistories: {
          select: {
            id: true,
            isInitial: true,
            healthCheckAppointment: true,
            healthCheckPassedDate: true,
            healthCheckResultStatus: true,
            visaImmigration: {
              select: {
                relationWithCandidate: true,
                passportFullName: true,
                passportNationality: true,
                passportNumber: true,
              },
            },
          },
        },
      },
    });
  }

  /**
   * Employees in scope with an RV application (RV batch item), with each
   * item's RV request batch, the DIE request letter / RV stamp documents and
   * the RV + passport-handover fields for self and dependents.
   */
  async findRvApplicationEmployees(
    productCodes: string[],
    lobCodes: string[],
    nationalities?: string[],
  ) {
    return prisma.employee.findMany({
      where: {
        isDeleted: false,
        divisionCode: { in: productCodes },
        subdivisionCode: { in: lobCodes },
        ...byNationalityOrDependant(nationalities),
        rvBatchItems: { some: {} },
      },
      select: {
        id: true,
        fullName: true,
        nationality: true,
        employeeNo: true,
        divisionCode: true,
        subdivisionCode: true,
        contractEndDate: true,
        isPassportHandOvered: true,
        isPassportCollected: true,
        rvBatchItems: {
          orderBy: { createdAt: "desc" },
          select: {
            id: true,
            createdAt: true,
            batch: {
              select: { batchNo: true, batchType: true, purpose: true },
            },
            rvRequestItem: {
              select: {
                rvRequestBatch: { select: { requestNo: true, status: true } },
              },
            },
          },
        },
        documents: {
          where: {
            documentType: {
              in: [
                DOCUMENT_TYPES.REQUEST_DIE_RV,
                DOCUMENT_TYPES.REQUEST_DIE_RV_DEPENDANT,
                DOCUMENT_TYPES.RV_STAMP,
              ],
            },
          },
          select: {
            documentType: true,
            isApproved: true,
            contractEndDate: true,
            visaImmigrationId: true,
          },
        },
        visaImmigration: {
          select: {
            id: true,
            relationWithCandidate: true,
            passportFullName: true,
            passportNationality: true,
            passportNumber: true,
            residenceVisaIssuedDate: true,
            residenceVisaNumber: true,
            residenceVisaExpiryDate: true,
            isPassportHandOvered: true,
            isPassportCollected: true,
          },
        },
      },
    });
  }

  /**
   * Active expat employees in scope with an RV on record or a RENEWAL event:
   * current + latest archived RV, their latest RENEWAL event with its
   * approval state, and RENEWAL PCEC / DIE batch membership.
   */
  async findRenewalEmployees(productCodes: string[], lobCodes: string[], nationalities?: string[]) {
    return prisma.employee.findMany({
      where: {
        isDeleted: false,
        isExpat: true,
        divisionCode: { in: productCodes },
        subdivisionCode: { in: lobCodes },
        ...byNationality(nationalities),
        employmentStatus: { notIn: ["RESIGNED", "TERMINATED", "DISCONTINUED"] },
        OR: [
          {
            visaImmigration: {
              some: {
                OR: [{ relationWithCandidate: "SELF" }, { relationWithCandidate: null }],
                residenceVisaExpiryDate: { not: null },
              },
            },
          },
          { employeeEvents: { some: { eventType: "RENEWAL" } } },
        ],
      },
      select: {
        id: true,
        fullName: true,
        nationality: true,
        employeeNo: true,
        nicOrPassport: true,
        divisionCode: true,
        subdivisionCode: true,
        contractEndDate: true,
        isPcecCleared: true,
        activeCarder: true,
        visaImmigration: {
          where: {
            OR: [{ relationWithCandidate: "SELF" }, { relationWithCandidate: null }],
          },
          select: {
            passportNumber: true,
            passportDateExpiry: true,
            residenceVisaNumber: true,
            residenceVisaIssuedDate: true,
            residenceVisaExpiryDate: true,
            residenceVisaValidityPeriod: true,
            previousResidenceVisas: {
              orderBy: { createdAt: "desc" },
              take: 1,
              select: { visaNumber: true, expiryDate: true },
            },
          },
        },
        employeeEvents: {
          where: { eventType: "RENEWAL" },
          orderBy: { createdAt: "desc" },
          take: 1,
          select: {
            status: true,
            createdAt: true,
            approval: {
              select: {
                pendingAt: {
                  select: { role: { select: { name: true, displayName: true } } },
                },
                template: {
                  select: {
                    steps: {
                      select: { stepOrder: true, role: { select: { name: true } } },
                    },
                  },
                },
                transactions: {
                  orderBy: { actedAt: "desc" },
                  select: {
                    stepOrder: true,
                    action: true,
                    comment: true,
                    actedAt: true,
                  },
                },
              },
            },
          },
        },
        pcecRequestItem: {
          where: { pcecBatch: { purpose: "RENEWAL" } },
          orderBy: { createdAt: "desc" },
          select: {
            createdAt: true,
            pcecBatch: {
              select: { isApproved: true, documentKeys: true, requestNo: true },
            },
          },
        },
        dieRequestCandidate: {
          orderBy: { createdAt: "desc" },
          select: {
            createdAt: true,
            dieRequestBatch: {
              select: {
                isApproved: true,
                status: true,
                requestLetterKey: true,
                documentKeys: true,
              },
            },
          },
        },
      },
    });
  }

  /** Expat discontinuations in scope with their visa cancellation batch. */
  async findExpatDiscontinuations(
    productCodes: string[],
    lobCodes: string[],
    nationalities?: string[],
  ) {
    return prisma.employeeDiscontinuation.findMany({
      where: {
        isExpat: true,
        employee: {
          isDeleted: false,
          divisionCode: { in: productCodes },
          subdivisionCode: { in: lobCodes },
          ...byNationality(nationalities),
        },
      },
      select: {
        id: true,
        reason: true,
        lastWorkingDay: true,
        status: true,
        resignationId: true,
        isGmSignedServiceLetter: true,
        gmSignedAt: true,
        createdAt: true,
        employee: {
          select: {
            id: true,
            fullName: true,
            nationality: true,
            employeeNo: true,
            nicOrPassport: true,
            divisionCode: true,
            subdivisionCode: true,
            visaImmigration: {
              where: {
                OR: [{ relationWithCandidate: "SELF" }, { relationWithCandidate: null }],
              },
              take: 1,
              select: { passportNumber: true, residenceVisaNumber: true },
            },
          },
        },
        visaCancellationBatchEmployee: {
          select: {
            batch: {
              select: { batchNumber: true, status: true, createdAt: true, gmApprovedAt: true },
            },
          },
        },
      },
    });
  }

  /**
   * LE reapply requests in scope — every LE_REAPPLY event with its approval
   * state, plus the candidate's LE_REAPPLY LE batch → PCEC items, DIE
   * membership and current LE issue data.
   */
  async findLeReapplyEvents(productCodes: string[], lobCodes: string[], nationalities?: string[]) {
    return prisma.candidateEvent.findMany({
      where: {
        eventType: "LE_REAPPLY",
        candidate: {
          isDeleted: false,
          divisionCode: { in: productCodes },
          subdivisionCode: { in: lobCodes },
          ...byNationality(nationalities),
        },
      },
      orderBy: { createdAt: "desc" },
      select: {
        id: true,
        status: true,
        createdAt: true,
        leReapplyRequest: {
          select: { newCommencementDate: true, newContractEndDate: true },
        },
        approval: {
          select: {
            pendingAt: { select: { role: { select: { name: true, displayName: true } } } },
            template: {
              select: { steps: { select: { stepOrder: true, role: { select: { name: true } } } } },
            },
            transactions: {
              orderBy: { actedAt: "desc" },
              select: { stepOrder: true, action: true, comment: true, actedAt: true },
            },
          },
        },
        candidate: {
          select: {
            id: true,
            fullName: true,
            nationality: true,
            employeeNo: true,
            nicOrPassport: true,
            divisionCode: true,
            subdivisionCode: true,
            isLeVisaIssued: true,
            visaImmigration: {
              where: {
                OR: [{ relationWithCandidate: "SELF" }, { relationWithCandidate: null }],
              },
              take: 1,
              select: { passportNumber: true, landingEndorsementIssuedDate: true },
            },
            leBatchItems: {
              where: { batch: { purpose: "LE_REAPPLY" } },
              orderBy: { createdAt: "desc" },
              select: {
                createdAt: true,
                batch: { select: { batchNo: true } },
                pcecRequestItems: {
                  select: {
                    createdAt: true,
                    pcecBatch: {
                      select: { isApproved: true, documentKeys: true, requestNo: true },
                    },
                  },
                },
              },
            },
            dieRequestCandidates: {
              orderBy: { createdAt: "desc" },
              select: {
                createdAt: true,
                dieRequestBatch: {
                  select: {
                    isApproved: true,
                    status: true,
                    requestLetterKey: true,
                    documentKeys: true,
                  },
                },
              },
            },
          },
        },
      },
    });
  }

  /** Employee re-stamp requests in scope with approval state and RESTAMPING PCEC / DIE membership. */
  async findEmployeeRestampEvents(
    productCodes: string[],
    lobCodes: string[],
    nationalities?: string[],
  ) {
    return prisma.employeeEvent.findMany({
      where: {
        eventType: "RESTAMPING",
        employee: {
          isDeleted: false,
          divisionCode: { in: productCodes },
          subdivisionCode: { in: lobCodes },
          ...byNationality(nationalities),
        },
      },
      orderBy: { createdAt: "desc" },
      select: {
        id: true,
        status: true,
        createdAt: true,
        restampRequests: {
          select: {
            passportNumber: true,
            visaImmigration: { select: { relationWithCandidate: true, passportFullName: true } },
          },
        },
        approval: { select: EVENT_APPROVAL_SELECT },
        employee: {
          select: {
            id: true,
            fullName: true,
            nationality: true,
            employeeNo: true,
            nicOrPassport: true,
            divisionCode: true,
            subdivisionCode: true,
            pcecRequestItem: {
              where: { pcecBatch: { purpose: "RESTAMPING" } },
              select: {
                createdAt: true,
                pcecBatch: { select: { isApproved: true, documentKeys: true, requestNo: true } },
              },
            },
            dieRequestCandidate: { orderBy: { createdAt: "desc" }, select: DIE_MEMBERSHIP_SELECT },
          },
        },
      },
    });
  }

  /** Candidate re-stamp requests in scope with approval state and RESTAMPING LE → PCEC / DIE membership. */
  async findCandidateRestampEvents(
    productCodes: string[],
    lobCodes: string[],
    nationalities?: string[],
  ) {
    return prisma.candidateEvent.findMany({
      where: {
        eventType: "RESTAMPING",
        candidate: {
          isDeleted: false,
          divisionCode: { in: productCodes },
          subdivisionCode: { in: lobCodes },
          ...byNationality(nationalities),
        },
      },
      orderBy: { createdAt: "desc" },
      select: {
        id: true,
        status: true,
        createdAt: true,
        restampRequests: {
          select: {
            passportNumber: true,
            visaImmigration: { select: { relationWithCandidate: true, passportFullName: true } },
          },
        },
        approval: { select: EVENT_APPROVAL_SELECT },
        candidate: {
          select: {
            id: true,
            fullName: true,
            nationality: true,
            employeeNo: true,
            nicOrPassport: true,
            divisionCode: true,
            subdivisionCode: true,
            leBatchItems: {
              where: { batch: { purpose: "RESTAMPING" } },
              select: {
                createdAt: true,
                pcecRequestItems: {
                  select: {
                    createdAt: true,
                    pcecBatch: {
                      select: { isApproved: true, documentKeys: true, requestNo: true },
                    },
                  },
                },
              },
            },
            dieRequestCandidates: {
              orderBy: { createdAt: "desc" },
              select: DIE_MEMBERSHIP_SELECT,
            },
          },
        },
      },
    });
  }

  /** Resignations in scope, with the exit (discontinuation) they led to. */
  async findResignations(productCodes: string[], lobCodes: string[], nationalities?: string[]) {
    return prisma.employeeResignation.findMany({
      where: {
        employee: {
          isDeleted: false,
          divisionCode: { in: productCodes },
          subdivisionCode: { in: lobCodes },
          ...byNationality(nationalities),
        },
      },
      select: {
        id: true,
        status: true,
        reason: true,
        proposedLwd: true,
        confirmedLwd: true,
        createdAt: true,
        updatedAt: true,
        employee: { select: EXIT_EMPLOYEE_SELECT },
        discontinuation: {
          select: { status: true, lastWorkingDay: true, updatedAt: true },
        },
      },
    });
  }

  /** Exits not raised as a resignation (terminations / other discontinuations), in scope. */
  async findTerminations(productCodes: string[], lobCodes: string[], nationalities?: string[]) {
    return prisma.employeeDiscontinuation.findMany({
      where: {
        resignationId: null,
        employee: {
          isDeleted: false,
          divisionCode: { in: productCodes },
          subdivisionCode: { in: lobCodes },
          ...byNationality(nationalities),
        },
      },
      select: {
        id: true,
        status: true,
        reason: true,
        lastWorkingDay: true,
        reviewId: true,
        createdAt: true,
        updatedAt: true,
        employee: { select: EXIT_EMPLOYEE_SELECT },
      },
    });
  }

  /** Candidates in scope for the offer funnel (the onboarding form id is the candidate id). */
  async findOfferFunnelCandidates(
    productCodes: string[],
    lobCodes: string[],
    nationalities?: string[],
  ) {
    return prisma.candidate.findMany({
      where: {
        isDeleted: false,
        divisionCode: { in: productCodes },
        subdivisionCode: { in: lobCodes },
        ...byNationality(nationalities),
      },
      select: {
        id: true,
        fullName: true,
        nationality: true,
        employeeNo: true,
        nicOrPassport: true,
        divisionCode: true,
        subdivisionCode: true,
        isExpat: true,
        positionAppliedFor: true,
        employees: { select: { id: true, createdAt: true } },
      },
    });
  }

  /** Staff and dependent passports of active employees in scope expiring on or before `until`. */
  async findExpiringPassports(
    productCodes: string[],
    lobCodes: string[],
    until: Date,
    nationalities?: string[],
  ) {
    return prisma.employeeVisaImmigration.findMany({
      where: {
        passportDateExpiry: { lte: until },
        ...byPassportOrEmployeeNationality(nationalities),
        employee: {
          isDeleted: false,
          divisionCode: { in: productCodes },
          subdivisionCode: { in: lobCodes },
          employmentStatus: { notIn: ["RESIGNED", "TERMINATED", "DISCONTINUED"] },
        },
      },
      select: {
        id: true,
        relationWithCandidate: true,
        passportFullName: true,
        passportNumber: true,
        passportNationality: true,
        passportDateExpiry: true,
        employee: {
          select: {
            id: true,
            fullName: true,
            nationality: true,
            employeeNo: true,
            divisionCode: true,
            subdivisionCode: true,
            employeeEvents: {
              where: { eventType: "RESTAMPING", status: { in: ["PENDING", "IN_APPROVAL", "APPROVED"] } },
              orderBy: { createdAt: "desc" },
              take: 1,
              select: { status: true, createdAt: true },
            },
          },
        },
      },
    });
  }

  /** Official letter requests in scope. */
  async findOfficialLetterRequests(
    productCodes: string[],
    lobCodes: string[],
    nationalities?: string[],
  ) {
    return prisma.officialLetterRequest.findMany({
      where: {
        divisionCode: { in: productCodes },
        subdivisionCode: { in: lobCodes },
        employee: { isDeleted: false, ...byNationality(nationalities) },
      },
      select: {
        id: true,
        status: true,
        reason: true,
        createdAt: true,
        updatedAt: true,
        divisionCode: true,
        subdivisionCode: true,
        letterType: { select: { name: true } },
        employee: {
          select: { id: true, fullName: true, nationality: true, employeeNo: true, nicOrPassport: true },
        },
      },
    });
  }

  /** Internal transfers into or out of a sub-division in scope. */
  async findTransferRequests(lobCodes: string[], nationalities?: string[]) {
    return prisma.transferRequest.findMany({
      where: {
        employee: { isDeleted: false, ...byNationality(nationalities) },
        OR: [{ fromSubdivisionCode: { in: lobCodes } }, { toSubdivisionCode: { in: lobCodes } }],
      },
      select: {
        id: true,
        status: true,
        stage: true,
        reason: true,
        fromSubdivisionCode: true,
        toSubdivisionCode: true,
        effectiveTransferDate: true,
        createdAt: true,
        updatedAt: true,
        employee: {
          select: {
            id: true,
            fullName: true,
            nationality: true,
            employeeNo: true,
            nicOrPassport: true,
            divisionCode: true,
          },
        },
      },
    });
  }

  /** Divisions in scope with agreement dates and their active sub-divisions. */
  async findDivisionAgreements(productCodes: string[]) {
    return prisma.divisions.findMany({
      where: { productCode: { in: productCodes }, isActive: true },
      select: {
        id: true,
        companyName: true,
        productCode: true,
        ownerName: true,
        signedDate: true,
        agreementValidityPeriod: true,
        subDivisions: {
          where: { isActive: true },
          select: { lobCode: true },
        },
      },
    });
  }

  /**
   * Billing reports for the caller's divisions — sub-division reports in
   * scope plus division-wide ones (subdivisionCode "").
   */
  async findBillingReports(productCodes: string[], lobCodes: string[]) {
    return prisma.billingReport.findMany({
      where: {
        divisionCode: { in: productCodes },
        OR: [{ subdivisionCode: { in: lobCodes } }, { subdivisionCode: "" }],
      },
      select: {
        id: true,
        divisionCode: true,
        subdivisionCode: true,
        billingCategory: true,
        status: true,
        currentStepOrder: true,
        totalAmount: true,
        employeeCount: true,
        submittedAt: true,
        rejectionReason: true,
        createdAt: true,
        updatedAt: true,
        billingPeriod: { select: { billingMonth: true, startDate: true } },
        approvals: {
          orderBy: { approvedAt: "desc" },
          take: 1,
          select: { stepLabel: true, action: true, approverName: true, notes: true, approvedAt: true },
        },
      },
    });
  }

  /** Active billing sign-off steps (all flow types), to label the pending step. */
  async findBillingApprovalSteps() {
    return prisma.billingApprovalFlowStep.findMany({
      where: { isActive: true },
      orderBy: [{ flowType: "asc" }, { order: "asc" }],
      select: { flowType: true, order: true, label: true, allowedRoles: true },
    });
  }

  // ---- Aging threshold rules (a Client Service user's own alert settings) ----

  async findAgingRules(userId: string) {
    return prisma.clientServiceAgingRule.findMany({
      where: { userId },
      orderBy: [{ reportKey: "asc" }, { stageKey: "asc" }],
      select: {
        id: true,
        reportKey: true,
        stageKey: true,
        thresholdDays: true,
        isActive: true,
        lastAlertedAt: true,
      },
    });
  }

  /**
   * Replaces the user's whole rule set (the settings page saves it as one list).
   * A rule for the same report + stage keeps its lastAlertedAt across saves.
   */
  async replaceAgingRules(
    userId: string,
    rules: { reportKey: string; stageKey: string; thresholdDays: number; isActive: boolean }[],
  ) {
    return prisma.$transaction(async (tx) => {
      const existing = await tx.clientServiceAgingRule.findMany({
        where: { userId, lastAlertedAt: { not: null } },
        select: { reportKey: true, stageKey: true, lastAlertedAt: true },
      });
      const lastAlerted = new Map(
        existing.map((r) => [`${r.reportKey}:${r.stageKey}`, r.lastAlertedAt]),
      );

      await tx.clientServiceAgingRule.deleteMany({ where: { userId } });
      await tx.clientServiceAgingRule.createMany({
        data: rules.map((r) => ({
          ...r,
          userId,
          lastAlertedAt: lastAlerted.get(`${r.reportKey}:${r.stageKey}`) ?? null,
        })),
      });
    });
  }

  /** Every active rule, for the daily alert job. */
  async findActiveAgingRules() {
    return prisma.clientServiceAgingRule.findMany({
      where: { isActive: true },
      select: { id: true, userId: true, reportKey: true, stageKey: true, thresholdDays: true },
    });
  }

  async markAgingRulesAlerted(ids: string[], at: Date) {
    if (!ids.length) return;
    await prisma.clientServiceAgingRule.updateMany({
      where: { id: { in: ids } },
      data: { lastAlertedAt: at },
    });
  }

  /** Onboarding forms closed as REJECTED / CANCELLED, with the closing action. */
  async findClosedOnboardingForms() {
    return prisma.onboardingForm.findMany({
      where: { status: { in: ["REJECTED", "CANCELLED"] } },
      select: {
        id: true,
        status: true,
        candidateType: true,
        currentStepOrder: true,
        transactions: {
          where: { action: { in: ["REJECTED", "CANCELLED"] } },
          orderBy: { actedAt: "desc" },
          take: 1,
          select: { role: true, action: true, comment: true, actedAt: true },
        },
      },
    });
  }

  /** Candidates in scope among the given ids (for scoping closed forms). */
  async findCandidatesInScopeByIds(
    ids: string[],
    productCodes: string[],
    lobCodes: string[],
    nationalities?: string[],
  ) {
    if (!ids.length) return [];
    return prisma.candidate.findMany({
      where: {
        id: { in: ids },
        isDeleted: false,
        divisionCode: { in: productCodes },
        subdivisionCode: { in: lobCodes },
        ...byNationality(nationalities),
      },
      select: {
        id: true,
        fullName: true,
        nationality: true,
        employeeNo: true,
        nicOrPassport: true,
        divisionCode: true,
        subdivisionCode: true,
      },
    });
  }

  /** WO confirmations (PCEC cover letters) rejected by the division, in scope. */
  async findRejectedWoConfirmations(
    productCodes: string[],
    lobCodes: string[],
    nationalities?: string[],
  ) {
    return prisma.pcecCoverLetterApproval.findMany({
      where: {
        status: "REJECTED",
        divisionCode: { in: productCodes },
        subdivisionCode: { in: lobCodes },
        candidate: { isDeleted: false, ...byNationality(nationalities) },
      },
      select: {
        notes: true,
        reviewedAt: true,
        updatedAt: true,
        candidate: {
          select: {
            id: true,
            fullName: true,
            nationality: true,
            employeeNo: true,
            nicOrPassport: true,
            isExpat: true,
            divisionCode: true,
            subdivisionCode: true,
          },
        },
      },
    });
  }

  /** Candidate requests (LE reapply, re-stamp) cancelled outright, in scope. */
  async findCancelledCandidateEvents(
    productCodes: string[],
    lobCodes: string[],
    nationalities?: string[],
  ) {
    return prisma.candidateEvent.findMany({
      where: {
        status: "CANCELLED",
        eventType: { in: ["LE_REAPPLY", "RESTAMPING"] },
        candidate: {
          isDeleted: false,
          divisionCode: { in: productCodes },
          subdivisionCode: { in: lobCodes },
          ...byNationality(nationalities),
        },
      },
      select: {
        id: true,
        eventType: true,
        createdAt: true,
        candidate: {
          select: {
            id: true,
            fullName: true,
            nationality: true,
            employeeNo: true,
            nicOrPassport: true,
            isExpat: true,
            divisionCode: true,
            subdivisionCode: true,
          },
        },
        approval: {
          select: {
            transactions: {
              where: { action: "CANCELLED" },
              orderBy: { actedAt: "desc" },
              take: 1,
              select: { comment: true, actedAt: true, user: { select: { role: true } } },
            },
          },
        },
      },
    });
  }

  /** Employee requests (renewal, re-stamp) cancelled outright, in scope. */
  async findCancelledEmployeeEvents(
    productCodes: string[],
    lobCodes: string[],
    nationalities?: string[],
  ) {
    return prisma.employeeEvent.findMany({
      where: {
        status: "CANCELLED",
        eventType: { in: ["RENEWAL", "RESTAMPING"] },
        employee: {
          isDeleted: false,
          divisionCode: { in: productCodes },
          subdivisionCode: { in: lobCodes },
          ...byNationality(nationalities),
        },
      },
      select: {
        id: true,
        eventType: true,
        createdAt: true,
        employee: {
          select: {
            id: true,
            fullName: true,
            nationality: true,
            employeeNo: true,
            nicOrPassport: true,
            isExpat: true,
            divisionCode: true,
            subdivisionCode: true,
          },
        },
        approval: {
          select: {
            transactions: {
              where: { action: "CANCELLED" },
              orderBy: { actedAt: "desc" },
              take: 1,
              select: { comment: true, actedAt: true, user: { select: { role: true } } },
            },
          },
        },
      },
    });
  }

  /**
   * Candidates in the given division / sub-division scope with no police
   * clearance document uploaded at all — either for themself, or for any
   * dependent (spouse/child, linked via visaImmigrationId) attached to their
   * visa record. Deliberately narrower than "not approved": a document that's
   * pending review or was rejected already exists, so it isn't "missing" —
   * only a true absence counts here.
   *
   * `visaImmigration` includes a "SELF" row for the candidate's own visa
   * record (their own document attaches via visaImmigrationId: null, not to
   * that row), so dependent checks exclude it — otherwise every candidate
   * would spuriously look like they have "a dependent missing clearance".
   */
  async findCandidatesWithoutPoliceClearance(
    productCodes: string[],
    lobCodes: string[],
    nationalities?: string[],
  ) {
    return prisma.candidate.findMany({
      where: {
        isDeleted: false,
        divisionCode: { in: productCodes },
        subdivisionCode: { in: lobCodes },
        ...byNationality(nationalities),
        OR: [
          {
            documents: {
              none: {
                documentType: DOCUMENT_TYPES.POLICE_CLEARANCE,
                visaImmigrationId: null,
              },
            },
          },
          {
            visaImmigration: {
              some: {
                relationWithCandidate: { not: "SELF" },
                documents: {
                  none: { documentType: DOCUMENT_TYPES.POLICE_CLEARANCE },
                },
              },
            },
          },
        ],
      },
      select: {
        id: true,
        fullName: true,
        nationality: true,
        email: true,
        contactNumber: true,
        positionAppliedFor: true,
        divisionCode: true,
        subdivisionCode: true,
        isExpat: true,
        documents: {
          where: { documentType: DOCUMENT_TYPES.POLICE_CLEARANCE, visaImmigrationId: null },
          take: 1,
          select: { id: true },
        },
        visaImmigration: {
          where: { relationWithCandidate: { not: "SELF" } },
          select: {
            id: true,
            passportFullName: true,
            passportNationality: true,
            relationWithCandidate: true,
            documents: {
              where: { documentType: DOCUMENT_TYPES.POLICE_CLEARANCE },
              take: 1,
              select: { id: true },
            },
          },
        },
      },
    });
  }
}
