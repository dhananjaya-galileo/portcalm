import { prisma } from "../../../lib/prisma";
import { Prisma } from "../../../../prisma/generated/prisma/client";
import { Role } from "../../../config/roles";
import { isAllDivisionsReportRequest } from "../../../context/reportScopeContext";
import { DOCUMENT_TYPES } from "../../../config/documentTypes.config";

export type HrbpEmployeeListFilters = {
  /** Employee record ids (the records behind a dashboard stat card). */
  ids?: string[];
  divisionCode?: string;
  subDivisionCode?: string;
  employmentStatus?: string;
  department?: string;
  designation?: string;
  activeCarder?: boolean;
  isExpat?: boolean;
  search?: string;
  fromDate?: string;
  toDate?: string;
  dateField?: "commencementDate" | "updatedAt";
  employeeNos?: string[];
  employeeIds?: string[];
  /** Nationality variants to match case-insensitively (see nationalityFilterValues). */
  nationalities?: string[];
};

function endOfDay(date: Date) {
  const next = new Date(date);
  next.setHours(23, 59, 59, 999);
  return next;
}

function buildPrismaDateRange(
  fromDate?: string,
  toDate?: string,
): Prisma.DateTimeFilter | undefined {
  const range: Prisma.DateTimeFilter = {};

  if (fromDate) {
    const from = new Date(fromDate);
    if (!Number.isNaN(from.getTime())) {
      range.gte = from;
    }
  }

  if (toDate) {
    const to = new Date(toDate);
    if (!Number.isNaN(to.getTime())) {
      range.lte = endOfDay(to);
    }
  }

  return Object.keys(range).length ? range : undefined;
}

const employeeListSelect = {
  id: true,
  employeeId: true,
  employeeNo: true,
  fullName: true,
  email: true,
  contactNumber: true,
  divisionCode: true,
  subdivisionCode: true,
  employmentStatus: true,
  employmentType: true,
  isExpat: true,
  nationality: true,
  commencementDate: true,
  groupDateOfJoin: true,
  activeCarder: true,
  dateOfInactive: true,
  designation: {
    select: {
      id: true,
      title: true,
      level: true,
    },
  },
  department: {
    select: {
      id: true,
      name: true,
    },
  },
} satisfies Prisma.EmployeeSelect;

export type EmployeeListRow = Prisma.EmployeeGetPayload<{
  select: typeof employeeListSelect;
}>;

const hrMasterEmployeeExportSelect = {
  employeeNo: true,
  hrNo: true,
  groupDateOfJoin: true,
  commencementDate: true,
  probationPeriod: true,
  contractEndDate: true,
  employmentStatus: true,
  reasonForInactive: true,
  dateOfInactive: true,
  divisionCode: true,
  subdivisionCode: true,
  divisionRepresentator: true,
  isExpat: true,
  fullName: true,
  permanentAddress: true,
  residentialAddress: true,
  province: true,
  countryOfResidence: true,
  dateOfBirth: true,
  nicOrPassport: true,
  isPassport: true,
  gender: true,
  maritalStatus: true,
  email: true,
  contactNumber: true,
  workLocation: true,
  basicSalary: true,
  currencyType: true,
  bankAccountNumber: true,
  bankBranch: true,
  branchCode: true,
  oldAccountNumber: true,
  oldBankCode: true,
  oldBranchCode: true,
  remark: true,
  designation: { select: { title: true } },
  emergencyContacts: {
    select: {
      emergencyContactName: true,
      emergencyRelationship: true,
      emergencyMobileNo: true,
    },
    take: 1,
  },
  visaImmigration: {
    where: { relationWithCandidate: "SELF" },
    select: { passportNumber: true },
    take: 1,
  },
} satisfies Prisma.EmployeeSelect;

const hrMasterCandidateExportSelect = {
  id: true,
  employeeNo: true,
  hrNo: true,
  commencementDate: true,
  probationPeriod: true,
  contractEndDate: true,
  divisionCode: true,
  subdivisionCode: true,
  isExpat: true,
  fullName: true,
  permanentAddress: true,
  residentialAddress: true,
  province: true,
  countryOfResidence: true,
  dateOfBirth: true,
  nicOrPassport: true,
  isPassport: true,
  gender: true,
  maritalStatus: true,
  email: true,
  contactNumber: true,
  workLocation: true,
  basicSalary: true,
  currencyType: true,
  bankAccountNumber: true,
  bankBranch: true,
  branchCode: true,
  designation: { select: { title: true } },
  emergencyContacts: {
    select: {
      emergencyContactName: true,
      emergencyRelationship: true,
      emergencyMobileNo: true,
    },
    take: 1,
  },
  visaImmigration: {
    where: { relationWithCandidate: "SELF" },
    select: { passportNumber: true },
    take: 1,
  },
} satisfies Prisma.CandidateSelect;

export class HrbpDataRepository {
  private buildEmployeeListWhere(
    divisionCodes: string[],
    subDivisionCodes?: string[],
    filters?: HrbpEmployeeListFilters,
  ): Prisma.EmployeeWhereInput {
    const where: Prisma.EmployeeWhereInput = {
      divisionCode: filters?.divisionCode
        ? filters.divisionCode
        : { in: divisionCodes },
      isDeleted: false,
    };

    if (filters?.ids) where.id = { in: filters.ids };

    if (filters?.subDivisionCode) {
      where.subdivisionCode = filters.subDivisionCode;
    } else if (subDivisionCodes?.length) {
      where.subdivisionCode = { in: subDivisionCodes };
    }

    if (filters?.activeCarder !== undefined) {
      where.activeCarder = filters.activeCarder;
    }
    if (filters?.isExpat !== undefined) {
      where.isExpat = filters.isExpat;
    }
    if (filters?.employmentStatus) {
      where.employmentStatus = filters.employmentStatus as Prisma.EmployeeWhereInput["employmentStatus"];
    }
    if (filters?.department) {
      where.department = { name: filters.department };
    }
    if (filters?.designation) {
      where.designation = { title: filters.designation };
    }
    if (filters?.search?.trim()) {
      const term = filters.search.trim();
      where.OR = [
        { fullName: { contains: term, mode: "insensitive" } },
        { email: { contains: term, mode: "insensitive" } },
        { nicOrPassport: { contains: term, mode: "insensitive" } },
        { contactNumber: { contains: term, mode: "insensitive" } },
        { employeeId: { contains: term, mode: "insensitive" } },
        { employeeNo: { contains: term, mode: "insensitive" } },
        { designation: { title: { contains: term, mode: "insensitive" } } },
        { department: { name: { contains: term, mode: "insensitive" } } },
      ];
    }

    if (filters?.employeeNos?.length) {
      where.employeeNo = { in: filters.employeeNos };
    }

    if (filters?.employeeIds?.length) {
      where.id = { in: filters.employeeIds };
    }

    const dateRange = buildPrismaDateRange(filters?.fromDate, filters?.toDate);
    if (dateRange) {
      const dateField = filters?.dateField ?? "commencementDate";
      if (dateField === "updatedAt") {
        where.updatedAt = dateRange;
      } else {
        where.commencementDate = dateRange;
      }
    }

    return where;
  }

  async getEmployeesByDivisionPaginated(
    divisionCodes: string[],
    subDivisionCodes: string[] | undefined,
    page: number,
    limit: number,
    filters?: HrbpEmployeeListFilters,
  ) {
    const where = this.buildEmployeeListWhere(
      divisionCodes,
      subDivisionCodes,
      filters,
    );
    const skip = (page - 1) * limit;

    const [items, total] = await Promise.all([
      prisma.employee.findMany({
        where,
        skip,
        take: limit,
        select: employeeListSelect,
        orderBy: { fullName: "asc" },
      }),
      prisma.employee.count({ where }),
    ]);

    return { items, total };
  }

  async getEmployeeListStats(
    divisionCodes: string[],
    subDivisionCodes: string[] | undefined,
    filters?: HrbpEmployeeListFilters,
  ) {
    const where = this.buildEmployeeListWhere(
      divisionCodes,
      subDivisionCodes,
      filters,
    );

    const [total, confirmed, probation, inactive] = await Promise.all([
      prisma.employee.count({ where }),
      prisma.employee.count({
        where: { ...where, employmentStatus: "CONFIRMED" },
      }),
      prisma.employee.count({
        where: { ...where, employmentStatus: "PROBATION" },
      }),
      prisma.employee.count({
        where: { ...where, activeCarder: false },
      }),
    ]);

    return { total, confirmed, probation, inactive };
  }

  async getEmployeeListFilterOptions(
    divisionCodes: string[],
    subDivisionCodes?: string[],
  ) {
    const where = this.buildEmployeeListWhere(divisionCodes, subDivisionCodes);
    const rows = await prisma.employee.findMany({
      where,
      select: {
        divisionCode: true,
        subdivisionCode: true,
        employmentStatus: true,
        department: { select: { name: true } },
        designation: { select: { title: true } },
      },
    });

    return {
      divisions: [
        ...new Set(rows.map((r) => r.divisionCode).filter(Boolean)),
      ].sort() as string[],
      subdivisions: [
        ...new Set(rows.map((r) => r.subdivisionCode).filter(Boolean)),
      ].sort() as string[],
      employmentStatuses: [
        ...new Set(rows.map((r) => r.employmentStatus).filter(Boolean)),
      ].sort() as string[],
      departments: [
        ...new Set(
          rows.map((r) => r.department?.name).filter(Boolean) as string[],
        ),
      ].sort(),
      designations: [
        ...new Set(
          rows.map((r) => r.designation?.title).filter(Boolean) as string[],
        ),
      ].sort(),
    };
  }
  getRejectedOrCancelledCount() {
    return prisma.onboardingForm.count({
      where: {
        candidateType: "LOCAL",
        status: {
          in: ["REJECTED", "CANCELLED"],
        },
      },
    });
  }

  // =======================
  // HRBP Data Access
  // =======================

  async getDivisionAndSubDivisionCodesByUserId(userId: string): Promise<{
    productCodes: string[];
    lobCodes: string[];
  }> {
    // Executive roles (Senior Manager HR/GM/CEO/COO/Super Admin) and the HR
    // Data Analyst (organisation-wide reporting) can see all reports without
    // subdivision restrictions.
    const user = await prisma.user.findUnique({
      where: { id: userId },
      select: { role: true },
    });

    const isExecutive =
      user?.role === Role.SUPER_ADMIN ||
      user?.role === Role.SENIOR_MANAGER_HR ||
      user?.role === Role.GM ||
      user?.role === Role.CEO ||
      user?.role === Role.COO ||
      user?.role === Role.HR_DATA_ANALYST ||
      // Read-only all-divisions report requests (HRBP dashboard reports, see
      // allDivisionsReportScope middleware) take the same all-divisions path.
      isAllDivisionsReportRequest();

    if (isExecutive) {
      const allDivisions = await prisma.divisions.findMany({
        where: { isActive: true },
        select: { productCode: true },
      });
      const productCodes = [
        ...new Set(allDivisions.map((d) => d.productCode).filter(Boolean)),
      ];

      const allSubDivisions = await prisma.subDivisions.findMany({
        where: { isActive: true },
        select: { lobCode: true },
      });
      const lobCodes = [
        ...new Set(allSubDivisions.map((s) => s.lobCode).filter(Boolean)),
      ];

      return { productCodes, lobCodes };
    }

    // 1. Divisions from UserDivisionScope
    const userScopes = await prisma.userDivisionScope.findMany({
      where: { userId },
      include: {
        division: {
          include: {
            subDivisions: true,
          },
        },
      },
    });

    // 2. SubDivisions where user has HR / Client Service roles
    const userSubDivisions = await prisma.subDivisions.findMany({
      where: {
        OR: [
          { hrbpId: userId },
          { hrbpMembers: { some: { userId } } },
          { hrbpHeadId: userId },
          { clientServiceHeadId: userId },
          { clientServiceTeamId: userId },
          { clientServiceTeamMembers: { some: { userId } } },
        ],
        isActive: true,
      },
      include: {
        division: true,
      },
    });

    // 3. Merge divisions
    const allDivisions = [
      ...userScopes.map((scope) => scope.division),
      ...userSubDivisions.map((subDiv) => subDiv.division),
    ];

    // 4. Unique product codes
    const productCodes = [
      ...new Set(allDivisions.map((division) => division.productCode)),
    ];

    // 5. Subdivision scoping
    // HRBP/HRBP-Head should see only their *assigned* subdivisions.
    // If no explicit subdivision assignment exists for this user,
    // fallback to all subDivisions under the divisions from `userDivisionScope`
    // (prevents showing 0 when legacy assignments are used).
    const fallbackSubDivisions = userScopes.flatMap(
      (scope) => scope.division.subDivisions,
    );
    const subDivisionsForLobCodes =
      userSubDivisions.length > 0 ? userSubDivisions : fallbackSubDivisions;

    // 6. Unique active LOB codes
    const lobCodes = [
      ...new Set(
        subDivisionsForLobCodes
          .filter((subDiv) => subDiv.isActive)
          .map((subDiv) => subDiv.lobCode),
      ),
    ];

    return {
      productCodes,
      lobCodes,
    };
  }

  async getAllCandidatesByDivisionAndSubDevonsCode(
    divisionCode: string[],
    subDivisionCode?: string[],
  ) {
    return prisma.candidate.findMany({
      where: {
        isDeleted: false,
        divisionCode: { in: divisionCode },
        subdivisionCode: { in: subDivisionCode },
      },
      select: {
        id: true,
        employeeId: true,
        employeeNo: true,
        fullName: true,
        nameWithInitials: true,
        email: true,
        contactNumber: true,
        nicOrPassport: true,
        positionAppliedFor: true,
        designation: true,
        divisionCode: true,
        subdivisionCode: true,
        employmentType: true,
        contractEndDate: true,
        nationality: true,
        isExpat: true,
        commencementDate: true,
        workLocation: true,
        createdAt: true,
        updatedAt: true,
        divisionErMarkJoined: true,
        onBoardingReviewerConfirmed: true,
        joiningDate: true,
        inductionDate: true,
        inductionBooked: true,
        inductionBookedDate: true,
        inductionCompleted: true,
        isPassportHandOvered: true,
        flightNumber: true,
        departureDateTime: true,
        arrivalDateTime: true,
        // Expat onboarding status: the candidate's own (SELF) health check result
        visaImmigration: {
          where: { relationWithCandidate: "SELF" },
          select: { healthCheckResultStatus: true },
          take: 1,
        },
      },
    });
  }

  /**
   * Candidate fields the Onboarding Status column depends on: Division ER
   * "marked as joined" (local) and the SELF health check result (expat).
   */
  async getOnboardingStatusInputs(candidateId: string) {
    const candidate = await prisma.candidate.findUnique({
      where: { id: candidateId },
      select: {
        divisionErMarkJoined: true,
        visaImmigration: {
          where: { relationWithCandidate: "SELF" },
          select: { healthCheckResultStatus: true },
          take: 1,
        },
      },
    });
    return {
      divisionErMarkJoined: candidate?.divisionErMarkJoined ?? false,
      healthCheckResultStatus:
        candidate?.visaImmigration?.[0]?.healthCheckResultStatus ?? null,
    };
  }

  async getJoinedCandidates(
    divisionCodes: string[],
    subDivisionCodes?: string[],
  ) {
    return prisma.candidate.findMany({
      where: {
        isDeleted: false,
        divisionCode: { in: divisionCodes },
        subdivisionCode: subDivisionCodes
          ? { in: subDivisionCodes }
          : undefined,
        divisionErMarkJoined: true,
      },
      select: {
        id: true,
        employeeId: true,
        employeeNo: true,
        fullName: true,
        email: true,
        nicOrPassport: true,
        contactNumber: true,
        divisionCode: true,
        subdivisionCode: true,
        designation: true,
        employmentType: true,
        isExpat: true,
        commencementDate: true,
        joiningDate: true,
        divisionErMarkJoined: true,
        onBoardingReviewerConfirmed: true,
        updatedAt: true, // assuming this is when marked joined
        joiningConfirmation: {
          select: {
            divisionHeadConfirmed: true,
            hrbpConfirmed: true,
          },
        },
      },
      orderBy: {
        updatedAt: "desc",
      },
    });
  }

  // =======================
  // HRBP Contracts
  // =======================

  async getEmployeesWithContracts(
    divisionCodes: string[],
    subDivisionCodes?: string[],
  ) {
    return prisma.employee.findMany({
      where: {
        isDeleted: false,
        divisionCode: { in: divisionCodes },
        subdivisionCode: subDivisionCodes
          ? { in: subDivisionCodes }
          : undefined,
        employmentType: {
          in: ["PERMANENT", "CONTRACT", "TEMPORARY", "INTERN"],
        },

      },
      select: {
        employeeId: true,
        employeeNo: true,
        fullName: true,
        email: true,
        nicOrPassport: true,
        employmentType: true,
        contractEndDate: true,
      },
      orderBy: {
        contractEndDate: "asc",
      },
    });
  }

  async getDivisionsByProductCodes(productCodes: string[]) {
    return prisma.divisions.findMany({
      where: {
        productCode: {
          in: productCodes,
        },
        isActive: true,
      },
      select: {
        id: true,
        productCode: true,
        companyName: true,
        email: true,
        isActive: true,
        subDivisionId: true,
        // Include count of subDivisions
        _count: {
          select: {
            subDivisions: true,
          },
        },
        subDivisions: {
          select: {
            lobCode: true,
            lobName: true,
            isActive: true,
          },
        },
      },
      orderBy: {
        companyName: "asc",
      },
    });
  }

  async getDivisionById(divisionId: string) {
    return prisma.divisions.findUnique({
      where: {
        id: divisionId,
        isActive: true,
      },
      select: {
        id: true,
        productCode: true,
        companyName: true,
        email: true,
        isActive: true,
        subDivisionId: true,
        phone: true,
        ownerName: true,
        registrationNumber: true,
        address: true,
        countryName: true,
        createdAt: true,
        updatedAt: true,
        subDivisions: {
          where: {
            isActive: true,
          },
          select: {
            id: true,
            divisionId: true,
            lobCode: true,
            lobName: true,
            isActive: true,
            location: true,
            shiftTime: true,
            hrbpId: true,
            hrbpHeadId: true,
            divisionErId: true,
            divisionHeadId: true,
            createdAt: true,
            updatedAt: true,
            // Include user details for each role
            hrbp: {
              select: {
                id: true,
                name: true,
              },
            },
            hrbpHead: {
              select: {
                id: true,
                name: true,
              },
            },
            divisionEr: {
              select: {
                id: true,
                name: true,
              },
            },
            divisionHead: {
              select: {
                id: true,
                name: true,
              },
            },
          },
        },
        // Include user division scopes if needed
        userDivisionScopes: {
          select: {
            id: true,
            userId: true,
            divisionId: true,
            scopeLevel: true,
            createdAt: true,
            updatedAt: true,
            user: {
              select: {
                id: true,
                name: true,
              },
            },
          },
        },
      },
    });
  }

  async getEmployeesWithProbationDetails(
    divisionCodes: string[],
    subDivisionCodes?: string[],
    /** These employees whatever their status now (a stat card on a past date
     *  includes people who have since been confirmed). */
    onlyIds?: string[],
  ) {
    return prisma.employee.findMany({
      where: {
        isDeleted: false,
        divisionCode: { in: divisionCodes },
        subdivisionCode: subDivisionCodes
          ? { in: subDivisionCodes }
          : undefined,
        ...(onlyIds
          ? { id: { in: onlyIds } }
          : { employmentStatus: "PROBATION" }), // ✅ ONLY probation employees
      },
      select: {
        employeeId: true,
        employeeNo: true,
        fullName: true,
        email: true,
        nicOrPassport: true,
        commencementDate: true,
        probationPeriod: true,
        department: {
          select: {
            id: true,
            name: true,
          },
        },
      },
      orderBy: {
        commencementDate: "asc",
      },
    });
  }

  async getEmployeesByDivision(
    divisionCodes: string[],
    subDivisionCodes?: string[],
    activeCarder?: boolean,
  ) {
    return prisma.employee.findMany({
      where: {
        isDeleted: false,
        divisionCode: { in: divisionCodes },
        subdivisionCode: subDivisionCodes
          ? { in: subDivisionCodes }
          : undefined,
        activeCarder: activeCarder !== undefined ? activeCarder : undefined,
      },
      select: {
        id: true,
        employeeId: true,
        employeeNo: true,
        fullName: true,
        email: true,
        contactNumber: true,
        divisionCode: true,
        subdivisionCode: true,
        employmentStatus: true,
        employmentType: true,
        isExpat: true,
        nationality: true,
        commencementDate: true,
        groupDateOfJoin: true,
        activeCarder: true,
        dateOfInactive: true,

        designation: {
          select: {
            id: true,
            title: true,
            level: true,
          },
        },

        department: {
          select: {
            id: true,
            name: true,
          },
        },
      },
      orderBy: {
        fullName: "asc",
      },
    });
  }

  async getEmployeesWithDemographics(
    divisionCodes: string[],
    subDivisionCodes?: string[],
  ) {
    return prisma.employee.findMany({
      where: {
        isDeleted: false,
        divisionCode: { in: divisionCodes },
        subdivisionCode: subDivisionCodes
          ? { in: subDivisionCodes }
          : undefined,
      },
      select: {
        employeeNo: true,
        fullName: true,
        divisionCode: true,
        subdivisionCode: true,
        gender: true,
        nationality: true,
        dateOfBirth: true,
        employmentStatus: true,
      },
      orderBy: {
        fullName: "asc",
      },
    });
  }

  async getResignationsByDivision(
    divisionCodes: string[],
    subDivisionCodes?: string[],
    from?: Date,
    to?: Date,
  ) {
    return prisma.employeeResignation.findMany({
      where: {
        employee: {
          divisionCode: { in: divisionCodes },
          subdivisionCode: subDivisionCodes
            ? { in: subDivisionCodes }
            : undefined,
          isDeleted: false,
        },
        createdAt:
          from || to
            ? {
              ...(from ? { gte: from } : {}),
              ...(to ? { lte: to } : {}),
            }
            : undefined,
      },
      select: {
        reason: true,
        status: true,
        proposedLwd: true,
        confirmedLwd: true,
        effectiveDate: true,
        createdAt: true,
        employee: {
          select: {
            employeeNo: true,
            fullName: true,
            divisionCode: true,
            subdivisionCode: true,
          },
        },
      },
      orderBy: { createdAt: "desc" },
    });
  }

  async getContractDocumentsByDivision(
    divisionCodes: string[],
    subDivisionCodes?: string[],
    from?: Date,
    to?: Date,
  ) {
    return prisma.employeeDocument.findMany({
      where: {
        documentType: {
          in: [
            DOCUMENT_TYPES.GENERAL_EMPLOYMENT_CONTRACT,
            DOCUMENT_TYPES.CENTRAL_TEAM_CONTRACT,
            DOCUMENT_TYPES.CONTRACT_ACKNOWLEDGEMENT,
          ],
        },
        uploadedAt:
          from || to
            ? {
              ...(from ? { gte: from } : {}),
              ...(to ? { lte: to } : {}),
            }
            : undefined,
        employee: {
          divisionCode: { in: divisionCodes },
          subdivisionCode: subDivisionCodes
            ? { in: subDivisionCodes }
            : undefined,
          isDeleted: false,
        },
      },
      select: {
        employeeId: true,
        documentType: true,
        uploadedAt: true,
        employee: {
          select: {
            employeeNo: true,
            fullName: true,
            divisionCode: true,
            subdivisionCode: true,
          },
        },
      },
      orderBy: { uploadedAt: "desc" },
    });
  }

  async getContractRenewalsByDivision(
    divisionCodes: string[],
    subDivisionCodes?: string[],
    from?: Date,
    to?: Date,
  ) {
    return prisma.employeeContractRenewal.findMany({
      where: {
        isFinalDivisionApproved: true,
        finalDivisionApprovedAt:
          from || to
            ? {
              ...(from ? { gte: from } : {}),
              ...(to ? { lte: to } : {}),
            }
            : undefined,
        employee: {
          divisionCode: { in: divisionCodes },
          subdivisionCode: subDivisionCodes
            ? { in: subDivisionCodes }
            : undefined,
          isDeleted: false,
        },
      },
      select: {
        status: true,
        recommendedAction: true,
        isExpatVisaRenewalRequired: true,
        finalDivisionApprovedAt: true,
        employee: {
          select: {
            employeeNo: true,
            fullName: true,
            divisionCode: true,
            subdivisionCode: true,
          },
        },
      },
      orderBy: { finalDivisionApprovedAt: "desc" },
    });
  }

  async getVisaStampedEmployees(
    divisionCodes: string[],
    subDivisionCodes: string[] | undefined,
    fromDate?: Date,
    toDate?: Date,
  ) {
    const residenceVisaIssuedDateFilter: any = {};
    if (fromDate) residenceVisaIssuedDateFilter.gte = fromDate;
    if (toDate) residenceVisaIssuedDateFilter.lte = toDate;
    if (!fromDate && !toDate) residenceVisaIssuedDateFilter.not = null;

    return prisma.employeeVisaImmigration.findMany({
      where: {
        relationWithCandidate: "SELF" as any,
        residenceVisaIssuedDate: residenceVisaIssuedDateFilter,
        employee: {
          divisionCode: { in: divisionCodes },
          ...(subDivisionCodes
            ? { subdivisionCode: { in: subDivisionCodes } }
            : {}),
          isDeleted: false,
        },
      },
      select: {
        residenceVisaIssuedDate: true,
        employee: {
          select: { employeeNo: true, fullName: true, divisionCode: true, isExpat: true },
        },
      },
    }).then((rows) =>
      rows.map((r) => ({
        division: r.employee.divisionCode,
        isExpat: r.employee.isExpat,
        employeeNo: r.employee.employeeNo,
        fullName: r.employee.fullName,
        residenceVisaIssuedDate: r.residenceVisaIssuedDate,
      })),
    );
  }

  async getLandingEndorsementIssuedEmployees(
    divisionCodes: string[],
    subDivisionCodes: string[] | undefined,
    fromDate?: Date,
    toDate?: Date,
    status?: string,
  ) {
    const issuedDateFilter: any = {};
    if (fromDate) issuedDateFilter.gte = fromDate;
    if (toDate) issuedDateFilter.lte = toDate;
    if (!fromDate && !toDate) issuedDateFilter.not = null;

    return prisma.employeeVisaImmigration
      .findMany({
        where: {
          relationWithCandidate: "SELF" as any,
          landingEndorsementIssuedDate: issuedDateFilter,
          employee: {
            divisionCode: { in: divisionCodes },
            ...(subDivisionCodes
              ? { subdivisionCode: { in: subDivisionCodes } }
              : {}),
            ...(status ? { employmentStatus: status as any } : {}),
            isDeleted: false,
          },
        },
        select: {
          landingEndorsementIssuedDate: true,
          employee: {
            select: {
              employeeNo: true,
              fullName: true,
              divisionCode: true,
              employmentStatus: true,
            },
          },
        },
      })
      .then((rows) =>
        rows.map((r) => ({
          employeeNo: r.employee.employeeNo,
          fullName: r.employee.fullName,
          division: r.employee.divisionCode,
          employmentStatus: r.employee.employmentStatus,
          landingEndorsementIssuedDate: r.landingEndorsementIssuedDate,
        })),
      );
  }

  async getLandingEndorsementReissuedEmployees(
    divisionCodes: string[],
    subDivisionCodes: string[] | undefined,
    fromDate?: Date,
    toDate?: Date,
    status?: string,
  ) {
    const reissuedDateFilter: any = {};
    if (fromDate) reissuedDateFilter.gte = fromDate;
    if (toDate) reissuedDateFilter.lte = toDate;
    if (!fromDate && !toDate) reissuedDateFilter.not = null;

    return prisma.employeeVisaImmigration
      .findMany({
        where: {
          relationWithCandidate: "SELF" as any,
          landingEndorsementReissuedDate: reissuedDateFilter,
          employee: {
            divisionCode: { in: divisionCodes },
            ...(subDivisionCodes
              ? { subdivisionCode: { in: subDivisionCodes } }
              : {}),
            ...(status ? { employmentStatus: status as any } : {}),
            isDeleted: false,
          },
        },
        select: {
          landingEndorsementReissuedDate: true,
          employee: {
            select: {
              employeeNo: true,
              fullName: true,
              divisionCode: true,
              employmentStatus: true,
            },
          },
        },
      })
      .then((rows) =>
        rows.map((r) => ({
          employeeNo: r.employee.employeeNo,
          fullName: r.employee.fullName,
          division: r.employee.divisionCode,
          employmentStatus: r.employee.employmentStatus,
          landingEndorsementReissuedDate: r.landingEndorsementReissuedDate,
        })),
      );
  }

  async getAllIssuedLandingEndorsements(
    divisionCodes: string[],
    subDivisionCodes?: string[],
  ) {
    return prisma.employeeVisaImmigration.findMany({
      where: {
        relationWithCandidate: "SELF" as any,
        landingEndorsementIssuedDate: { not: null },
        employee: {
          divisionCode: { in: divisionCodes },
          subdivisionCode: subDivisionCodes ? { in: subDivisionCodes } : undefined,
          isDeleted: false,
        },
      },
      select: {
        landingEndorsementIssuedDate: true,
        employee: {
          select: {
            employeeNo: true,
            fullName: true,
            employmentStatus: true,
            divisionCode: true,
          },
        },
      },
    });
  }

  async getApprovedEmployees(
    divisionCodes: string[],
    subDivisionCodes: string[] | undefined,
    fromDate?: Date,
    toDate?: Date,
    employmentStatus?: string,
  ) {
    const updatedAtFilter: any = {};
    if (fromDate) updatedAtFilter.gte = fromDate;
    if (toDate) updatedAtFilter.lte = toDate;

    return prisma.employee.findMany({
      where: {
        isDeleted: false,
        divisionCode: { in: divisionCodes },
        subdivisionCode: subDivisionCodes ? { in: subDivisionCodes } : undefined,
        OR: [
          { onBoardingReviewerConfirmed: true },
          { activeCarder: true },
        ],
        employmentStatus: employmentStatus
          ? (employmentStatus as any)
          : { in: ["CONFIRMED", "PROBATION"] as any },
        ...(fromDate || toDate ? { updatedAt: updatedAtFilter } : {}),
      },
      select: {
        employeeNo: true,
        fullName: true,
        employmentStatus: true,
        activeCarder: true,
        updatedAt: true,
      },
      orderBy: { fullName: "asc" },
    });
  }

  async getEmployeeDetails(id: string) {
    return prisma.employee.findUnique({
      where: { id, isDeleted: false },
      include: {
        department: true,
        designation: true,

        emergencyContacts: true,
        languageSkills: true,
        computerSkills: true,
        previousEmployments: true,
        educations: true,
        personalReferences: true,
        documents: true,
        allowances: true,
        variablePays: true,

        visaImmigration: {
          include: {
            previousPassports: true,
            previousResidenceVisas: true,
          },
        },
      },
    });
  }

  async getEmployeesForExport(
    divisionCodes: string[],
    subDivisionCodes: string[] | undefined,
    filters?: HrbpEmployeeListFilters,
  ) {
    const where = this.buildEmployeeListWhere(
      divisionCodes,
      subDivisionCodes,
      filters,
    );

    return prisma.employee.findMany({
      where,
      select: hrMasterEmployeeExportSelect,
      orderBy: { fullName: "asc" },
    });
  }

  async getJoinedCandidatesForExport(
    divisionCodes: string[],
    subDivisionCodes: string[] | undefined,
    filters?: {
      search?: string;
      divisionCode?: string;
      subDivisionCode?: string;
      employmentType?: string;
      candidateType?: string;
      fromDate?: string;
      toDate?: string;
      candidateIds?: string[];
    },
  ) {
    const where: Prisma.CandidateWhereInput = {
      isDeleted: false,
      divisionCode: filters?.divisionCode
        ? filters.divisionCode
        : { in: divisionCodes },
      divisionErMarkJoined: true,
    };

    if (filters?.candidateIds?.length) {
      where.id = { in: filters.candidateIds };
    }

    if (filters?.subDivisionCode) {
      where.subdivisionCode = filters.subDivisionCode;
    } else if (subDivisionCodes?.length) {
      where.subdivisionCode = { in: subDivisionCodes };
    }

    if (filters?.employmentType) {
      where.employmentType = filters.employmentType as Prisma.CandidateWhereInput["employmentType"];
    }

    if (filters?.candidateType === "LOCAL") {
      where.isExpat = false;
    } else if (filters?.candidateType === "EXPAT") {
      where.isExpat = true;
    }

    if (filters?.search?.trim()) {
      const term = filters.search.trim();
      where.OR = [
        { fullName: { contains: term, mode: "insensitive" } },
        { email: { contains: term, mode: "insensitive" } },
        { employeeId: { contains: term, mode: "insensitive" } },
        { employeeNo: { contains: term, mode: "insensitive" } },
        { nicOrPassport: { contains: term, mode: "insensitive" } },
        { contactNumber: { contains: term, mode: "insensitive" } },
        { divisionCode: { contains: term, mode: "insensitive" } },
        { subdivisionCode: { contains: term, mode: "insensitive" } },
      ];
    }

    const dateRange = buildPrismaDateRange(filters?.fromDate, filters?.toDate);
    if (dateRange) {
      where.updatedAt = dateRange;
    }

    return prisma.candidate.findMany({
      where,
      select: hrMasterCandidateExportSelect,
      orderBy: { fullName: "asc" },
    });
  }

  async getCandidatesForExportByEmployeeNos(employeeNos: string[]) {
    if (!employeeNos.length) return [];

    return prisma.candidate.findMany({
      where: {
        employeeNo: { in: employeeNos },
        isDeleted: false,
      },
      select: hrMasterCandidateExportSelect,
      orderBy: { fullName: "asc" },
    });
  }

  async getCandidatesForExportByIds(candidateIds: string[]) {
    if (!candidateIds.length) return [];

    return prisma.candidate.findMany({
      where: {
        id: { in: candidateIds },
        isDeleted: false,
      },
      select: hrMasterCandidateExportSelect,
      orderBy: { fullName: "asc" },
    });
  }

  /* ---------------- Dashboard stats (date / month / year counts) ---------------- */

  /** Candidates in scope with their creation time — same filter as
   *  `getAllCandidatesByDivisionAndSubDevonsCode`. */
  async getCandidatesForDashboardStats(
    divisionCodes: string[],
    subDivisionCodes: string[],
  ) {
    return prisma.candidate.findMany({
      where: {
        isDeleted: false,
        divisionCode: { in: divisionCodes },
        subdivisionCode: { in: subDivisionCodes },
      },
      select: { id: true, createdAt: true },
    });
  }

  /** Employees in scope with the dates the dashboard stats need — same filter
   *  as `getEmployeesByDivision`. */
  async getEmployeesForDashboardStats(
    divisionCodes: string[],
    subDivisionCodes: string[],
  ) {
    return prisma.employee.findMany({
      where: {
        isDeleted: false,
        divisionCode: { in: divisionCodes },
        subdivisionCode: { in: subDivisionCodes },
      },
      select: {
        id: true,
        createdAt: true,
        updatedAt: true,
        activeCarder: true,
        dateOfInactive: true,
        commencementDate: true,
        probationPeriod: true,
      },
    });
  }

  /** Signed (approved) offer letters of the given candidates, newest first. */
  async getSignedOfferLettersForDashboardStats(candidateIds: string[]) {
    if (candidateIds.length === 0) return [];
    return prisma.candidateDocument.findMany({
      where: {
        candidateId: { in: candidateIds },
        visaImmigrationId: null,
        isApproved: true,
        documentType: {
          in: [
            DOCUMENT_TYPES.OFFER_LETTER_LOCAL,
            DOCUMENT_TYPES.OFFER_LETTER_EXPAT,
          ],
        },
      },
      orderBy: { uploadedAt: "desc" },
      select: { candidateId: true, uploadedAt: true },
    });
  }
}
