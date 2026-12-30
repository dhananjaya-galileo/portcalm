import { prisma } from "../../../lib/prisma";
import { Prisma } from "../../../../prisma/generated/prisma/client";
import type { HrbpEmployeeListFilters } from "./hrbpData.repository";
import { Role } from "../../../config/roles";
import { isAllDivisionsReportRequest } from "../../../context/reportScopeContext";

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

export class HrbpHeadDataRepository {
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
        { employeeId: { contains: term, mode: "insensitive" } },
        { employeeNo: { contains: term, mode: "insensitive" } },
        { nicOrPassport: { contains: term, mode: "insensitive" } },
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

    if (filters?.nationalities?.length) {
      where.nationality = { in: filters.nationalities, mode: "insensitive" };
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
        fullName: true,
        email: true,
        contactNumber: true,
        designation: true,
        divisionCode: true,
        subdivisionCode: true,
        employmentType: true,
        commencementDate: true,
        updatedAt: true, // when marked joined (if no separate field)
      },
      orderBy: {
        updatedAt: "desc",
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
    nationalities?: string[],
  ) {
    return prisma.candidate.findMany({
      where: {
        isDeleted: false,
        divisionCode: { in: divisionCode },
        subdivisionCode: { in: subDivisionCode },
        nationality: nationalities?.length
          ? { in: nationalities, mode: "insensitive" }
          : undefined,
      },
      select: {
        id: true,
        employeeId: true,
        employeeNo: true,
        fullName: true,
        nameWithInitials: true,
        email: true,
        nicOrPassport: true,
        contactNumber: true,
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
        employmentType: true,
        contractEndDate: true,
      },
      orderBy: {
        contractEndDate: "asc",
      },
    });
  }

  async getEmployeesByDivision(
    divisionCodes: string[],
    subDivisionCodes?: string[],
    activeCarder?: boolean,
    nationalities?: string[],
  ) {
    return prisma.employee.findMany({
      where: {
        isDeleted: false,
        divisionCode: { in: divisionCodes },
        subdivisionCode: subDivisionCodes
          ? { in: subDivisionCodes }
          : undefined,
        activeCarder: activeCarder !== undefined ? activeCarder : undefined,
        nationality: nationalities?.length
          ? { in: nationalities, mode: "insensitive" }
          : undefined,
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

    return prisma.employeeVisaImmigration
      .findMany({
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
      })
      .then((rows) =>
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

  async getEmployeesWithProbationDetails(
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
        employmentStatus: "PROBATION",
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

  /** Employees in scope with their creation time — same filter as
   *  `getEmployeesByDivision`. */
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
      select: { id: true, createdAt: true },
    });
  }
}
