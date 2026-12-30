import {
  Divisions,
  DivisionsFeeStructure,
  Prisma,
  SubDivisions,
  UserDivisionScope,
} from "../../../../prisma/generated/prisma/client";
import { getPrismaClient, prisma } from "../../../lib/prisma";
import { DivisionWithRole } from "../dtos/divisions.dto";
import ErrorHandler from "../../../middlewares/errorHandler.middleware";
import { Role } from "../../../config/roles";

// Roles whose data access comes only from their division / subdivision assignments.
// Many callers treat an empty scope as "no filter", so one of these users with
// nothing assigned must be refused rather than handed every division's data.
const DIVISION_SCOPED_ROLES: string[] = [
  Role.DIVISION_ER,
  Role.DIVISION_HEAD,
  Role.HRBP,
  Role.HRBP_HEAD,
];

export class DivisionsRepository {
  getDivisionsByProductCodes(_productCodes: string[]) {
    throw new Error("Method not implemented.");
  }
  // private prisma: PrismaClient;

  // constructor(prismaClient?: PrismaClient) {
  //   prisma = prismaClient || new PrismaClient();
  // }

  // =======================
  // Divisions
  // =======================
  async createDivision(
    data: Prisma.DivisionsCreateInput,
    tx?: Prisma.TransactionClient,
  ): Promise<Divisions> {
    const client = getPrismaClient(tx);
    return client.divisions.create({ data });
  }

  async getDivisionByCode(divisionCode: string) {
    return prisma.divisions.findUnique({
      where: {
        productCode: divisionCode,
      },
    });
  }

  async ownerEmailExists(email: string, tx?: Prisma.TransactionClient) {
    const client = getPrismaClient(tx);
    return client.divisions.findUnique({
      where: {
        email,
      },
    });
  }

  async productCodeExists(productCode: string) {
    return prisma.divisions.findUnique({
      where: {
        productCode,
      },
    });
  }

  async phoneExists(phone: string) {
    return prisma.divisions.findUnique({
      where: {
        phone,
      },
    });
  }

  async registrationNumberExists(registrationNumber: string) {
    return prisma.divisions.findUnique({
      where: {
        registrationNumber,
      },
    });
  }

  async getDivisionById(
    id: string,
    tx?: Prisma.TransactionClient,
  ): Promise<Divisions | null> {
    const client = getPrismaClient(tx);
    return client.divisions.findUnique({
      where: { id },
      // include: {
      //   // childDivisions: true, // Corporate hierarchy
      //   subDivisions: true, // LOB details
      //   userDivisionScopes: true,
      //   feeStructure: true,
      // },
      include: {
        subDivisions: {
          include: {
            hrbp: {
              select: {
                id: true,
                name: true, // Adjust field name based on your User model
              },
            },
            hrbpHead: {
              select: {
                id: true,
                name: true, // Adjust field name based on your User model
              },
            },
            clientServiceHead: {
              select: {
                id: true,
                name: true,
              },
            },
            clientServiceTeam: {
              select: {
                id: true,
                name: true,
              },
            },
            clientServiceTeamMembers: {
              orderBy: { createdAt: "asc" },
              select: {
                userId: true,
                user: { select: { id: true, name: true } },
              },
            },
            // Additional HRBPs (hrbpId above is the primary HRBP).
            hrbpMembers: {
              orderBy: { createdAt: "asc" },
              select: {
                userId: true,
                user: { select: { id: true, name: true } },
              },
            },
            divisionEr: {
              select: {
                id: true,
                name: true, // Adjust field name based on your User model
              },
            },
            divisionHead: {
              select: {
                id: true,
                name: true, // Adjust field name based on your User model
              },
            },
          },
        },
        userDivisionScopes: {
          include: {
            user: {
              select: {
                id: true,
                name: true, // Adjust field name based on your User model
              },
            },
          },
        },
        feeStructure: true,
      },
    });
  }

  async updateDivision(
    id: string,
    // data: Partial<Divisions>,
    data: Prisma.DivisionsUpdateInput,
    tx?: Prisma.TransactionClient,
  ): Promise<Divisions> {
    const client = getPrismaClient(tx);
    return client.divisions.update({
      where: { id },
      data,
    });
  }

  async deleteDivision(id: string): Promise<Divisions> {
    return prisma.divisions.delete({ where: { id } });
  }

  async listDivisions(params: {
    skip?: number;
    take?: number;
    search?: string;
    isActive?: boolean;
    hasSubDivisions?: boolean;
  } = {}): Promise<{ data: Divisions[]; total: number }> {
    const { skip = 0, take = 10, search, isActive, hasSubDivisions } = params;

    const where: Prisma.DivisionsWhereInput = {};

    if (search) {
      where.OR = [
        { companyName: { contains: search, mode: "insensitive" } },
        { productCode: { contains: search, mode: "insensitive" } },
        { registrationNumber: { contains: search, mode: "insensitive" } },
        { email: { contains: search, mode: "insensitive" } },
        { ownerName: { contains: search, mode: "insensitive" } },
        { subDivisions: { some: { lobCode: { contains: search, mode: "insensitive" } } } },
        { subDivisions: { some: { lobName: { contains: search, mode: "insensitive" } } } },
      ];
    }

    if (isActive !== undefined) {
      where.isActive = isActive;
    }

    if (hasSubDivisions !== undefined) {
      where.subDivisions = hasSubDivisions ? { some: {} } : { none: {} };
    }

    const [data, total] = await Promise.all([
      prisma.divisions.findMany({
        where,
        skip,
        take,
        include: {
          subDivisions: true,
          userDivisionScopes: {
            include: {
              user: {
                select: {
                  id: true,
                  name: true,
                },
              },
            },
          },
        },
        orderBy: { createdAt: "desc" },
      }),
      prisma.divisions.count({ where }),
    ]);

    return { data, total };
  }

  // =======================
  // SubDivisions
  // =======================
  async createSubDivision(
    data: Prisma.SubDivisionsCreateInput,
    tx?: Prisma.TransactionClient,
  ): Promise<SubDivisions> {
    console.log(data);
    const client = getPrismaClient(tx);
    return client.subDivisions.create({ data });
  }

  async getSubDivisionById(id: string): Promise<SubDivisions | null> {
    return prisma.subDivisions.findUnique({ where: { id } });
  }

  // Name plus the Division Head / Division ER contacts of a subdivision, by lobCode
  async getSubDivisionApproverContacts(lobCode: string) {
    const contact = { select: { id: true, email: true, name: true, isActive: true, isDeleted: true } };
    return prisma.subDivisions.findUnique({
      where: { lobCode },
      select: { lobName: true, divisionHead: contact, divisionEr: contact },
    });
  }

  async updateSubDivision(
    id: string,
    data: Prisma.SubDivisionsUpdateInput,
    tx?: Prisma.TransactionClient,
  ): Promise<SubDivisions> {
    const client = getPrismaClient(tx);
    return client.subDivisions.update({ where: { id }, data });
  }

  async deleteSubDivision(id: string): Promise<SubDivisions> {
    return prisma.subDivisions.delete({ where: { id } });
  }

  async listSubDivisionsByDivision(
    divisionId: string,
  ): Promise<SubDivisions[]> {
    return prisma.subDivisions.findMany({
      where: { divisionId },
      orderBy: { createdAt: "desc" },
    });
  }

  async listAllSubDivisionsWithRange(excludeId: string): Promise<Pick<SubDivisions, "id" | "lobName" | "lobCode" | "employeeNoStart" | "employeeNoEnd">[]> {
    return prisma.subDivisions.findMany({
      where: {
        id: { not: excludeId },
        employeeNoStart: { not: null },
        employeeNoEnd: { not: null },
      },
      select: {
        id: true,
        lobName: true,
        lobCode: true,
        employeeNoStart: true,
        employeeNoEnd: true,
      },
    });
  }

  async lobCodeExists(lobCode: string) {
    return prisma.subDivisions.findUnique({
      where: {
        lobCode,
      },
    });
  }

  // =======================
  // DivisionsFeeStructure
  // =======================
  async createFeeStructure(
    data: Prisma.DivisionsFeeStructureCreateInput,
    tx?: Prisma.TransactionClient,
  ): Promise<DivisionsFeeStructure> {
    const client = getPrismaClient(tx);
    return client.divisionsFeeStructure.create({ data });
  }

  async getFeeStructureById(id: string): Promise<DivisionsFeeStructure | null> {
    return prisma.divisionsFeeStructure.findUnique({ where: { id } });
  }

  async updateFeeStructure(
    id: string,
    data: Prisma.DivisionsFeeStructureCreateInput,
    tx?: Prisma.TransactionClient,
  ): Promise<DivisionsFeeStructure> {
    const client = getPrismaClient(tx);
    return client.divisionsFeeStructure.update({ where: { id }, data });
  }

  async deleteFeeStructure(id: string): Promise<DivisionsFeeStructure> {
    return prisma.divisionsFeeStructure.delete({ where: { id } });
  }

  // =======================
  // UserDivisionScope
  // =======================
  async createUserDivisionScope(
    data: Prisma.UserDivisionScopeCreateInput,
    tx?: Prisma.TransactionClient,
    // data: {
    //   userId: string;
    //   divisionId: string;
    //   scopeLevel: string;
    // },
  ): Promise<UserDivisionScope> {
    const client = getPrismaClient(tx);
    return client.userDivisionScope.create({ data });
  }

  async getUserDivisionScope(
    userId: string,
    divisionId: string,
    scopeLevel: string,
  ): Promise<UserDivisionScope | null> {
    return prisma.userDivisionScope.findUnique({
      where: {
        userId_divisionId_scopeLevel: { userId, divisionId, scopeLevel },
      },
    });
  }

  async updateUserDivisionScope(
    id: string,
    data: Partial<UserDivisionScope>,
  ): Promise<UserDivisionScope> {
    return prisma.userDivisionScope.update({ where: { id }, data });
  }

  async deleteUserDivisionScope(id: string): Promise<UserDivisionScope> {
    return prisma.userDivisionScope.delete({ where: { id } });
  }

  async listUserDivisionScopesByUser(
    userId: string,
  ): Promise<UserDivisionScope[]> {
    return prisma.userDivisionScope.findMany({ where: { userId } });
  }

  async getAllDivisionOnlyNameAndId() {
    return prisma.divisions.findMany({
      select: {
        id: true,
        companyName: true,
      },
    });
  }

  /** For super admin filter dropdown: id, companyName, productCode (divisionCode). */
  async getDivisionsForFilter() {
    return prisma.divisions.findMany({
      where: { isActive: true },
      select: {
        id: true,
        companyName: true,
        productCode: true,
      },
      orderBy: { companyName: "asc" },
    });
  }

  /** All active divisions with their subdivisions for filter dropdowns. */
  async getDivisionsWithSubdivisions({ activeSubdivisionsOnly = false } = {}) {
    return prisma.divisions.findMany({
      where: { isActive: true },
      select: {
        id: true,
        companyName: true,
        productCode: true,
        subDivisions: {
          ...(activeSubdivisionsOnly && { where: { isActive: true } }),
          select: {
            id: true,
            lobCode: true,
            lobName: true,
          },
          orderBy: { lobCode: "asc" },
        },
      },
      orderBy: { companyName: "asc" },
    });
  }

  async hasUserAccess(
    userId: string,
    tx?: Prisma.TransactionClient,
  ): Promise<boolean> {
    const client = getPrismaClient(tx);
    const result = await client.$queryRaw<[{ exists: boolean }]>`
    SELECT EXISTS (
      SELECT 1 FROM "UserDivisionScope" 
      WHERE "userId" = ${userId}::uuid
      
      UNION ALL
      
      SELECT 1 FROM "SubDivisions"
      WHERE "divisionErId" = ${userId}::uuid 
         OR "divisionHeadId" = ${userId}::uuid
      LIMIT 1
    ) as exists
  `;

    console.log(result);

    return result[0].exists;
  }

  // DivisionsRepository - Add this method
  async lobCodesExist(lobCodes: string[]) {
    return prisma.subDivisions.findMany({
      where: {
        lobCode: { in: lobCodes },
      },
      select: { lobCode: true },
    });
  }

  async getUsersByRole(role: string) {
    return prisma.user.findMany({
      where: {
        role,
      },
      select: {
        id: true,
        name: true,
        role: true,
      },
    });
  }

  async getUsersByRoleForSeniorManagerHr(
    role: string,
    tx?: Prisma.TransactionClient,
  ) {
    const client = getPrismaClient(tx);
    // Base query: all users for the given role
    const users = await client.user.findMany({
      where: { role },
      select: {
        id: true,
        name: true,
        role: true,
      },
    });

    // For roles other than DIVISION_HEAD / DIVISION_ER, return as-is
    if (role !== "DIVISION_HEAD" && role !== "DIVISION_ER") {
      return users;
    }

    // Find all subdivisions that already have a Division Head / Division ER
    const existing = await client.subDivisions.findMany({
      where: {
        OR: [
          role === "DIVISION_HEAD"
            ? { divisionHeadId: { not: null } }
            : { divisionErId: { not: null } },
        ],
      },
      select: {
        divisionHeadId: true,
        divisionErId: true,
      },
    });

    const takenIds = new Set<string>();
    for (const sd of existing) {
      if (role === "DIVISION_HEAD" && sd.divisionHeadId) {
        takenIds.add(sd.divisionHeadId);
      }
      if (role === "DIVISION_ER" && sd.divisionErId) {
        takenIds.add(sd.divisionErId);
      }
    }

    // Return only users who are not already assigned anywhere
    return users.filter((u) => !takenIds.has(u.id));
  }

  // Add this to DivisionsRepository
  async getDivisionByIdMinimal(
    id: string,
    tx?: Prisma.TransactionClient,
  ): Promise<{ id: string; feeStructureId: string | null } | null> {
    const client = getPrismaClient(tx);
    return client.divisions
      .findUnique({
        where: { id },
        select: {
          id: true,
          feeStructure: {
            select: {
              id: true,
            },
            take: 1,
          },
        },
      })
      .then((result) => {
        if (!result) return null;
        return {
          id: result.id,
          feeStructureId: result.feeStructure?.[0]?.id ?? null,
        };
      });
  }

  // Add these methods to DivisionsRepository

  /**
   * Check if email exists for divisions other than the specified one
   * @param email - Email to check
   * @param excludeDivisionId - Division ID to exclude from the check
   * @returns true if email exists in another division, false otherwise
   */
  async emailExistsForOtherDivisions(
    email: string,
    excludeDivisionId: string,
    tx?: Prisma.TransactionClient,
  ): Promise<boolean> {
    const client = getPrismaClient(tx);

    const existingDivision = await client.divisions.findFirst({
      where: {
        email: email,
        id: {
          not: excludeDivisionId, // Exclude the current division being updated
        },
      },
      select: {
        id: true,
      },
    });

    return existingDivision !== null;
  }

  /**
   * Check if phone exists for divisions other than the specified one
   * @param phone - Phone to check
   * @param excludeDivisionId - Division ID to exclude from the check
   * @returns true if phone exists in another division, false otherwise
   */
  async phoneExistsForOtherDivisions(
    phone: string,
    excludeDivisionId: string,
    tx?: Prisma.TransactionClient,
  ): Promise<boolean> {
    const client = getPrismaClient(tx);

    const existingDivision = await client.divisions.findFirst({
      where: {
        phone: phone,
        id: {
          not: excludeDivisionId,
        },
      },
      select: {
        id: true,
      },
    });

    return existingDivision !== null;
  }

  /**
   * Check if product code exists for divisions other than the specified one
   * @param productCode - Product code to check
   * @param excludeDivisionId - Division ID to exclude from the check
   * @returns true if product code exists in another division, false otherwise
   */
  async productCodeExistsForOtherDivisions(
    productCode: string,
    excludeDivisionId: string,
    tx?: Prisma.TransactionClient,
  ): Promise<boolean> {
    const client = getPrismaClient(tx);

    const existingDivision = await client.divisions.findFirst({
      where: {
        productCode: productCode,
        id: {
          not: excludeDivisionId,
        },
      },
      select: {
        id: true,
      },
    });

    return existingDivision !== null;
  }

  /**
   * Check if registration number exists for divisions other than the specified one
   * @param registrationNumber - Registration number to check
   * @param excludeDivisionId - Division ID to exclude from the check
   * @returns true if registration number exists in another division, false otherwise
   */
  async registrationNumberExistsForOtherDivisions(
    registrationNumber: string,
    excludeDivisionId: string,
    tx?: Prisma.TransactionClient,
  ): Promise<boolean> {
    const client = getPrismaClient(tx);

    const existingDivision = await client.divisions.findFirst({
      where: {
        registrationNumber: registrationNumber,
        id: {
          not: excludeDivisionId,
        },
      },
      select: {
        id: true,
      },
    });

    return existingDivision !== null;
  }

  /**
   * Batch check all unique fields at once for better performance
   * @param checks - Object containing fields to check
   * @param excludeDivisionId - Division ID to exclude from checks
   * @returns Object with boolean results for each field checked
   */
  async checkUniqueFieldsForOtherDivisions(
    checks: {
      email?: string;
      phone?: string;
      productCode?: string;
      registrationNumber?: string;
    },
    excludeDivisionId: string,
    tx?: Prisma.TransactionClient,
  ): Promise<{
    emailExists: boolean;
    phoneExists: boolean;
    productCodeExists: boolean;
    registrationNumberExists: boolean;
  }> {
    const client = getPrismaClient(tx);

    // Build OR conditions for all fields to check
    const orConditions: Prisma.DivisionsWhereInput[] = [];

    if (checks.email) {
      orConditions.push({ email: checks.email });
    }
    if (checks.phone) {
      orConditions.push({ phone: checks.phone });
    }
    if (checks.productCode) {
      orConditions.push({ productCode: checks.productCode });
    }
    if (checks.registrationNumber) {
      orConditions.push({ registrationNumber: checks.registrationNumber });
    }

    // If no fields to check, return all false
    if (orConditions.length === 0) {
      return {
        emailExists: false,
        phoneExists: false,
        productCodeExists: false,
        registrationNumberExists: false,
      };
    }

    // Single query to check all fields
    const existingDivisions = await client.divisions.findMany({
      where: {
        AND: [
          {
            id: {
              not: excludeDivisionId,
            },
          },
          {
            OR: orConditions,
          },
        ],
      },
      select: {
        email: true,
        phone: true,
        productCode: true,
        registrationNumber: true,
      },
    });

    // Check which fields matched
    return {
      emailExists: checks.email
        ? existingDivisions.some((d) => d.email === checks.email)
        : false,
      phoneExists: checks.phone
        ? existingDivisions.some((d) => d.phone === checks.phone)
        : false,
      productCodeExists: checks.productCode
        ? existingDivisions.some((d) => d.productCode === checks.productCode)
        : false,
      registrationNumberExists: checks.registrationNumber
        ? existingDivisions.some(
          (d) => d.registrationNumber === checks.registrationNumber,
        )
        : false,
    };
  }

  // =======================
  // SubDivision LOB Code Validation Methods
  // =======================

  /**
   * Check if a single lobCode exists in other subdivisions
   * @param lobCode - LOB code to check
   * @param excludeSubDivisionId - SubDivision ID to exclude from check (optional, for updates)
   * @returns true if lobCode exists elsewhere, false otherwise
   */
  async lobCodeExistsInOtherSubDivisions(
    lobCode: string,
    excludeSubDivisionId?: string,
    tx?: Prisma.TransactionClient,
  ): Promise<boolean> {
    const client = getPrismaClient(tx);

    const whereClause: Prisma.SubDivisionsWhereInput = {
      lobCode: lobCode,
    };

    // If updating an existing subdivision, exclude it from the check
    if (excludeSubDivisionId) {
      whereClause.id = {
        not: excludeSubDivisionId,
      };
    }

    const existingSubDivision = await client.subDivisions.findFirst({
      where: whereClause,
      select: {
        id: true,
      },
    });

    return existingSubDivision !== null;
  }

  /**
   * Batch check multiple lobCodes at once
   * @param lobCodes - Array of LOB codes to check
   * @param excludeSubDivisionIds - Array of SubDivision IDs to exclude (optional)
   * @returns Array of lobCodes that already exist
   */
  async checkMultipleLobCodes(
    lobCodes: string[],
    excludeSubDivisionIds?: string[],
    tx?: Prisma.TransactionClient,
  ): Promise<string[]> {
    const client = getPrismaClient(tx);

    if (lobCodes.length === 0) {
      return [];
    }

    const whereClause: Prisma.SubDivisionsWhereInput = {
      lobCode: {
        in: lobCodes,
      },
    };

    // Exclude specific subdivisions if provided
    if (excludeSubDivisionIds && excludeSubDivisionIds.length > 0) {
      whereClause.id = {
        notIn: excludeSubDivisionIds,
      };
    }

    const existingSubDivisions = await client.subDivisions.findMany({
      where: whereClause,
      select: {
        lobCode: true,
      },
    });

    return existingSubDivisions.map((sd) => sd.lobCode);
  }

  async validateSubDivisionLobCodes(
    lobCodes: string[],
    currentDivisionId: string,
    tx?: Prisma.TransactionClient,
  ): Promise<{
    hasConflicts: boolean;
    conflicts: Array<{
      lobCode: string;
      divisionId: string;
      subDivisionName: string;
    }>;
  }> {
    const client = getPrismaClient(tx);

    if (lobCodes.length === 0) {
      return { hasConflicts: false, conflicts: [] };
    }

    // Find subdivisions with these lobCodes in OTHER divisions
    const existingSubDivisions = await client.subDivisions.findMany({
      where: {
        lobCode: {
          in: lobCodes,
        },
        divisionId: {
          not: currentDivisionId, // Exclude current division
        },
      },
      select: {
        lobCode: true,
        lobName: true,
        divisionId: true,
      },
    });

    const conflicts = existingSubDivisions.map((existing) => ({
      lobCode: existing.lobCode,
      divisionId: existing.divisionId,
      subDivisionName: existing.lobName,
    }));

    return {
      hasConflicts: conflicts.length > 0,
      conflicts,
    };
  }

  async getUserDivisionsWithRoles(
    userId: string,
    tx?: Prisma.TransactionClient,
  ): Promise<DivisionWithRole[]> {
    const client = getPrismaClient(tx);

    const divisions = await client.$queryRaw<any[]>`
    SELECT DISTINCT 
      d.id,
      d."companyName" as companyName,
      d."productCode",
      d."agreementValidityPeriod",
      d."isActive",
      CASE 
        WHEN uds."userId" IS NOT NULL THEN 'COMPANY_DIVISION_HEAD'
        WHEN sd."divisionErId" = ${userId}::uuid THEN 'SUB_DIVISION_ER'
        WHEN sd."divisionHeadId" = ${userId}::uuid THEN 'SUB_DIVISION_HEAD'
      END as userDetails,
      sd."id" as "id",
      sd."lobCode",
      sd."lobName",
      sd."location",
      sd."shiftTime",
      sd."isActive",
      sd."hrbpId",
      sd."hrbpHeadId",
      sd."divisionErId",
      sd."divisionHeadId"
    FROM "Divisions" d
    LEFT JOIN "UserDivisionScope" uds ON d.id = uds."divisionId" AND uds."userId" = ${userId}::uuid
    LEFT JOIN "SubDivisions" sd ON d.id = sd."divisionId" 
      AND (sd."divisionErId" = ${userId}::uuid OR sd."divisionHeadId" = ${userId}::uuid)
    WHERE uds."userId" = ${userId}::uuid
       OR sd."divisionErId" = ${userId}::uuid
       OR sd."divisionHeadId" = ${userId}::uuid
    ORDER BY d.id, sd.id
  `;

    // Group subdivisions by division
    const groupedDivisions = divisions.reduce((acc, row) => {
      const divisionId = row.id;

      // Find existing division in accumulator
      let division = acc.find((d: any) => d.id === divisionId);

      // If division doesn't exist, create it
      if (!division) {
        division = {
          id: row.id,
          name: row.companyName,
          productCode: row.productCode,
          agreementValidityPeriod: row.agreementValidityPeriod ?? null,
          isActive: row.isActive,
          userDetails: row.userdetails,
          subdivisions: [],
        };
        acc.push(division);
      }

      // Add subdivision if it exists
      if (row.id) {
        division.subdivisions.push({
          id: row.id,
          lobCode: row.lobCode,
          lobName: row.lobName,
          location: row.location,
          shiftTime: row.shiftTime,
          isActive: row.isActive,
          hrbpId: row.hrbpId,
          hrbpHeadId: row.hrbpHeadId,
          divisionErId: row.divisionErId,
          divisionHeadId: row.divisionHeadId,
        });
      }

      return acc;
    }, [] as DivisionWithRole[]);

    return groupedDivisions;
  }

  async getDivisionAndSubDivisionCodesByUserId(userId: string): Promise<{
    productCodes: string[];
    lobCodes: string[];
  }> {
    // Get divisions from UserDivisionScope
    const userScopes = await prisma.userDivisionScope.findMany({
      where: {
        userId,
      },
      include: {
        division: {
          include: {
            subDivisions: true,
          },
        },
      },
    });

    // Get subdivisions where user is HRBP, HRBP Head, Division ER, or Division Head
    const userSubDivisions = await prisma.subDivisions.findMany({
      where: {
        OR: [
          { hrbpId: userId },
          { hrbpHeadId: userId },
          { divisionErId: userId },
          { divisionHeadId: userId },
        ],
        isActive: true,
      },
      include: {
        division: true,
      },
    });

    // Combine all divisions (exclude null – e.g. orphaned scope or subdivision)
    const allDivisions = [
      ...userScopes.map((scope) => scope.division).filter(Boolean),
      ...userSubDivisions
        .map((subDiv) => subDiv.division)
        .filter((d): d is NonNullable<typeof d> => d != null),
    ];

    // Extract unique product codes (exclude null/undefined)
    const productCodes = [
      ...new Set(
        allDivisions
          .map((division) => division?.productCode)
          .filter((c): c is string => typeof c === "string" && c.length > 0),
      ),
    ];

    // Combine all subdivisions
    const allSubDivisions = [
      ...userScopes.flatMap((scope) => scope.division?.subDivisions ?? []),
      ...userSubDivisions,
    ];

    // Extract unique LOB codes (only active ones, exclude null/undefined)
    const lobCodes = [
      ...new Set(
        allSubDivisions
          .filter((subDiv) => subDiv?.isActive)
          .map((subDiv) => subDiv?.lobCode)
          .filter((c): c is string => typeof c === "string" && c.length > 0),
      ),
    ];

    if (productCodes.length === 0) {
      const user = await prisma.user.findUnique({
        where: { id: userId },
        select: { role: true },
      });
      if (user && DIVISION_SCOPED_ROLES.includes(user.role as string)) {
        throw new ErrorHandler(
          "No division is assigned to your account. Please contact your administrator.",
          403,
        );
      }
    }

    return {
      productCodes,
      lobCodes,
    };
  }

  /** Returns the division product codes and subdivision lob codes for
   *  subdivisions where the user is directly assigned as Division ER.
   *  Unlike getDivisionAndSubDivisionCodesByUserId, this does NOT fall back
   *  to all subdivisions in the division — only the user's own assignments. */
  async getErSubdivisionScope(userId: string): Promise<{
    productCodes: string[];
    lobCodes: string[];
  }> {
    const subs = await prisma.subDivisions.findMany({
      where: { divisionErId: userId, isActive: true },
      include: { division: true },
    });

    const productCodes = [
      ...new Set(
        subs
          .map((s) => s.division?.productCode)
          .filter((c): c is string => typeof c === "string" && c.length > 0),
      ),
    ];

    const lobCodes = [
      ...new Set(
        subs
          .map((s) => s.lobCode)
          .filter((c): c is string => typeof c === "string" && c.length > 0),
      ),
    ];

    return { productCodes, lobCodes };
  }

  async findByProductCode(
    productCode: string,
    tx?: Prisma.TransactionClient,
  ): Promise<Divisions | null> {
    const client = getPrismaClient(tx);
    return await client.divisions.findUnique({
      where: {
        productCode,
      },
    });
  }

  // =======================
  // SubDivision Division ER Validation Methods
  // =======================

  /**
   * Check if a divisionHeadId is already assigned to another subdivision
   * @param divisionHeadId - User ID to check
   * @param excludeSubDivisionId - SubDivision ID to exclude from check (optional, for updates)
   * @returns true if user is already assigned as division ER head elsewhere
   */
  async isdivisionHeadAssignedElsewhere(
    divisionHeadId: string,
    excludeSubDivisionId?: string,
    tx?: Prisma.TransactionClient,
  ): Promise<boolean> {
    const client = getPrismaClient(tx);

    const whereClause: Prisma.SubDivisionsWhereInput = {
      divisionHeadId: divisionHeadId,
    };

    if (excludeSubDivisionId) {
      whereClause.id = {
        not: excludeSubDivisionId,
      };
    }

    const existingAssignment = await client.subDivisions.findFirst({
      where: whereClause,
      select: {
        id: true,
        lobName: true,
        lobCode: true,
      },
    });

    return existingAssignment !== null;
  }

  /**
   * Check if a divisionErId is already assigned to another subdivision
   * @param divisionErId - User ID to check
   * @param excludeSubDivisionId - SubDivision ID to exclude from check (optional, for updates)
   * @returns true if user is already assigned as division ER elsewhere
   */
  async isdivisionErAssignedElsewhere(
    divisionErId: string,
    excludeSubDivisionId?: string,
    tx?: Prisma.TransactionClient,
  ): Promise<boolean> {
    const client = getPrismaClient(tx);

    const whereClause: Prisma.SubDivisionsWhereInput = {
      divisionErId: divisionErId,
    };

    if (excludeSubDivisionId) {
      whereClause.id = {
        not: excludeSubDivisionId,
      };
    }

    const existingAssignment = await client.subDivisions.findFirst({
      where: whereClause,
      select: {
        id: true,
        lobName: true,
        lobCode: true,
      },
    });

    return existingAssignment !== null;
  }

  /**
   * Batch check multiple division ER assignments at once
   * @param assignments - Object containing arrays of user IDs to check
   * @param excludeSubDivisionIds - Array of SubDivision IDs to exclude (optional)
   * @returns Object with arrays of user IDs that are already assigned
   */
  async checkdivisionErAssignments(
    assignments: {
      divisionHeadIds?: string[];
      divisionErIds?: string[];
    },
    excludeSubDivisionIds?: string[],
    tx?: Prisma.TransactionClient,
  ): Promise<{
    conflictingdivisionHeads: Array<{
      userId: string;
      lobCode: string;
      lobName: string;
    }>;
    conflictingdivisionErs: Array<{
      userId: string;
      lobCode: string;
      lobName: string;
    }>;
  }> {
    const client = getPrismaClient(tx);

    const orConditions: Prisma.SubDivisionsWhereInput[] = [];

    // Build OR conditions for division HR heads
    if (assignments.divisionHeadIds && assignments.divisionHeadIds.length > 0) {
      orConditions.push({
        divisionHeadId: {
          in: assignments.divisionHeadIds,
        },
      });
    }

    // Build OR conditions for division HRs
    if (assignments.divisionErIds && assignments.divisionErIds.length > 0) {
      orConditions.push({
        divisionErId: {
          in: assignments.divisionErIds,
        },
      });
    }

    // If nothing to check, return empty conflicts
    if (orConditions.length === 0) {
      return {
        conflictingdivisionHeads: [],
        conflictingdivisionErs: [],
      };
    }

    const whereClause: Prisma.SubDivisionsWhereInput = {
      OR: orConditions,
    };

    // Exclude specific subdivisions if provided
    if (excludeSubDivisionIds && excludeSubDivisionIds.length > 0) {
      whereClause.id = {
        notIn: excludeSubDivisionIds,
      };
    }

    const existingAssignments = await client.subDivisions.findMany({
      where: whereClause,
      select: {
        divisionHeadId: true,
        divisionErId: true,
        lobCode: true,
        lobName: true,
      },
    });

    // Separate conflicts by role
    const conflictingdivisionHeads = existingAssignments
      .filter(
        (a) =>
          a.divisionHeadId &&
          assignments.divisionHeadIds?.includes(a.divisionHeadId),
      )
      .map((a) => ({
        userId: a.divisionHeadId!,
        lobCode: a.lobCode,
        lobName: a.lobName,
      }));

    const conflictingdivisionErs = existingAssignments
      .filter(
        (a) =>
          a.divisionErId && assignments.divisionErIds?.includes(a.divisionErId),
      )
      .map((a) => ({
        userId: a.divisionErId!,
        lobCode: a.lobCode,
        lobName: a.lobName,
      }));

    return {
      conflictingdivisionHeads,
      conflictingdivisionErs,
    };
  }
  /**
   * Get user division scope by division ID and scope level
   * @param divisionId - Division ID
   * @param scopeLevel - Scope level (e.g., DIVISION_HEAD)
   * @param tx - Transaction client (optional)
   * @returns UserDivisionScope or null
   */
  async getUserDivisionScopeByDivision(
    divisionId: string,
    scopeLevel: string,
    tx?: Prisma.TransactionClient,
  ): Promise<UserDivisionScope | null> {
    const client = getPrismaClient(tx);

    return client.userDivisionScope.findFirst({
      where: {
        divisionId,
        scopeLevel,
      },
    });
  }

  async getAllDivisions() {
    return prisma.divisions.findMany();
  }

  // Add this method to DivisionsRepository class

  /**
   * Bulk update subdivisions with HRBP, Division ER assignments and shift times
   * @param updates - Array of subdivision updates
   * @param tx - Transaction client (optional)
   * @returns Array of updated subdivisions
   */
  async bulkUpdateSubDivisions(
    updates: Array<{
      id: string;
      hrbpId?: string | null;
      hrbpHeadId?: string | null;
      clientServiceHeadId?: string | null;
      clientServiceTeamId?: string | null;
      /** Full Client Service Team list; replaces the members and clears the legacy single field. */
      clientServiceTeamIds?: string[] | null;
      /** Full HRBP list; replaces the HRBP members (hrbpId stays the primary HRBP). */
      hrbpIds?: string[] | null;
      divisionErId?: string | null;
      divisionHeadId?: string | null;
      shiftTime?: string[];
    }>,
    tx?: Prisma.TransactionClient,
  ): Promise<SubDivisions[]> {
    const client = getPrismaClient(tx);

    const updatePromises = updates.map((update) => {
      const updateData: Prisma.SubDivisionsUpdateInput = {};

      // Only include fields that are explicitly provided (including null for clearing)
      if (update.hrbpId !== undefined) {
        updateData.hrbp = update.hrbpId
          ? { connect: { id: update.hrbpId } }
          : { disconnect: true };
      }

      if (update.hrbpIds !== undefined) {
        // The member list is the full HRBP list (primary included).
        const hrbpIds = [...new Set(update.hrbpIds ?? [])];
        updateData.hrbpMembers = {
          deleteMany: {},
          create: hrbpIds.map((userId) => ({ user: { connect: { id: userId } } })),
        };
      }

      if (update.hrbpHeadId !== undefined) {
        updateData.hrbpHead = update.hrbpHeadId
          ? { connect: { id: update.hrbpHeadId } }
          : { disconnect: true };
      }

      if (update.clientServiceHeadId !== undefined) {
        updateData.clientServiceHead = update.clientServiceHeadId
          ? { connect: { id: update.clientServiceHeadId } }
          : { disconnect: true };
      }

      if (update.clientServiceTeamIds !== undefined) {
        // The member list is now the source of truth for the team.
        const teamIds = [...new Set(update.clientServiceTeamIds ?? [])];
        updateData.clientServiceTeam = { disconnect: true };
        updateData.clientServiceTeamMembers = {
          deleteMany: {},
          create: teamIds.map((userId) => ({ user: { connect: { id: userId } } })),
        };
      } else if (update.clientServiceTeamId !== undefined) {
        updateData.clientServiceTeam = update.clientServiceTeamId
          ? { connect: { id: update.clientServiceTeamId } }
          : { disconnect: true };
      }

      if (update.divisionErId !== undefined) {
        updateData.divisionEr = update.divisionErId
          ? { connect: { id: update.divisionErId } }
          : { disconnect: true };
      }

      if (update.divisionHeadId !== undefined) {
        updateData.divisionHead = update.divisionHeadId
          ? { connect: { id: update.divisionHeadId } }
          : { disconnect: true };
      }

      if (update.shiftTime !== undefined) {
        updateData.shiftTime = update.shiftTime;
      }

      return client.subDivisions.update({
        where: { id: update.id },
        data: updateData,
      });
    });

    return Promise.all(updatePromises);
  }

  /**
   * Get subdivisions by IDs with basic info for validation
   * @param ids - Array of subdivision IDs
   * @param tx - Transaction client (optional)
   * @returns Array of subdivisions with basic info
   */
  async getSubDivisionsByDivisionProductCode(
    productCode: string,
  ): Promise<Array<{ id: string; lobCode: string; lobName: string }>> {
    return prisma.subDivisions.findMany({
      where: {
        division: { productCode },
        isActive: true,
      },
      select: { id: true, lobCode: true, lobName: true },
      orderBy: { lobName: "asc" },
    });
  }

  async getSubDivisionsByIds(
    ids: string[],
    tx?: Prisma.TransactionClient,
  ): Promise<Array<{ id: string; lobCode: string; divisionId: string }>> {
    const client = getPrismaClient(tx);

    return client.subDivisions.findMany({
      where: {
        id: { in: ids },
      },
      select: {
        id: true,
        lobCode: true,
        divisionId: true,
      },
    });
  }

  /**
   * Validate user IDs exist in the system
   * @param userIds - Array of user IDs to validate
   * @param tx - Transaction client (optional)
   * @returns Array of valid user IDs
   */
  async validateUserIds(
    userIds: string[],
    tx?: Prisma.TransactionClient,
  ): Promise<string[]> {
    const client = getPrismaClient(tx);

    const users = await client.user.findMany({
      where: {
        id: { in: userIds },
      },
      select: {
        id: true,
      },
    });

    return users.map((u) => u.id);
  }

  async getDivisionEmailById(
    id: string,
    tx?: Prisma.TransactionClient,
  ): Promise<string | null> {
    const client = getPrismaClient(tx);
    const division = await client.divisions.findUnique({
      where: { id },
      select: { email: true },
    });
    return division?.email ?? null;
  }

  async getSubDivisionByLobCode(
    lobCode: string,
    tx?: Prisma.TransactionClient,
  ): Promise<{
    id: string;
    lobCode: string;
    lobName: string;
    location: string[];
    shiftTime: string[];
    isActive: boolean;
    divisionId: string;
  } | null> {
    const client = getPrismaClient(tx);

    return client.subDivisions.findUnique({
      where: { lobCode },
      select: {
        id: true,
        lobCode: true,
        lobName: true,
        location: true,
        shiftTime: true,
        isActive: true,
        divisionId: true,
      },
    });
  }

  async getSubDivisionByDivisionErId(userId: string): Promise<{
    id: string;
    lobCode: string;
    lobName: string;
    employeeNoStart: number | null;
    employeeNoEnd: number | null;
  } | null> {
    return prisma.subDivisions.findFirst({
      where: { divisionErId: userId },
      select: {
        id: true,
        lobCode: true,
        lobName: true,
        employeeNoStart: true,
        employeeNoEnd: true,
      },
    });
  }

  async getAllSubdivisionEmailsByLobCode(
    lobCode: string,
    tx?: Prisma.TransactionClient,
  ): Promise<{
    lobCode: string;
    hrbpEmail: string | null;
    hrbpHeadEmail: string | null;
    divisionErEmail: string | null;
    divisionHeadEmail: string | null;
  } | null> {
    const client = getPrismaClient(tx);

    const subDivision = await client.subDivisions.findUnique({
      where: { lobCode },
      select: {
        lobCode: true,

        hrbp: {
          select: {
            id: true,
            name: true,
            email: true,
          },
        },

        hrbpHead: {
          select: {
            id: true,
            name: true,
            email: true,
          },
        },

        divisionEr: {
          select: {
            id: true,
            name: true,
            email: true,
          },
        },

        divisionHead: {
          select: {
            id: true,
            name: true,
            email: true,
          },
        },
      },
    });

    if (!subDivision) return null;

    return {
      lobCode: subDivision.lobCode,
      hrbpEmail: subDivision.hrbp?.email ?? null,
      hrbpHeadEmail: subDivision.hrbpHead?.email ?? null,
      divisionErEmail: subDivision.divisionEr?.email ?? null,
      divisionHeadEmail: subDivision.divisionHead?.email ?? null,
    };
  }

  /**
   * Division ER, Division Head, HRBP and HRBP Head of a subdivision, as user
   * ids and emails (for notifications plus email).
   */
  async getSubdivisionContactsByLobCode(
    lobCode: string,
  ): Promise<{ id: string; email: string }[]> {
    const subDivision = await prisma.subDivisions.findUnique({
      where: { lobCode },
      select: {
        hrbp: { select: { id: true, email: true } },
        hrbpHead: { select: { id: true, email: true } },
        divisionEr: { select: { id: true, email: true } },
        divisionHead: { select: { id: true, email: true } },
      },
    });
    if (!subDivision) return [];
    return [subDivision.divisionEr, subDivision.divisionHead, subDivision.hrbp, subDivision.hrbpHead].filter(
      (u): u is { id: string; email: string } => Boolean(u),
    );
  }

  async getDivisionScopeByHrbpId(hrbpUserId: string): Promise<{
    productCodes: string[];
    lobCodes: string[];
  }> {
    // Find ALL subdivisions where this user is HRBP or HRBP Head (across all divisions)
    const subdivisions = await prisma.subDivisions.findMany({
      where: { OR: [{ hrbpId: hrbpUserId }, { hrbpHeadId: hrbpUserId }] },
      select: { divisionId: true },
    });

    if (!subdivisions.length) return { productCodes: [], lobCodes: [] };

    const divisionIds = [...new Set(subdivisions.map((s) => s.divisionId))];

    // Get all active subdivisions from every division this HRBP belongs to
    const divisions = await prisma.divisions.findMany({
      where: { id: { in: divisionIds } },
      select: {
        productCode: true,
        subDivisions: { where: { isActive: true }, select: { lobCode: true } },
      },
    });

    const productCodes = divisions.map((d) => d.productCode).filter(Boolean) as string[];
    const lobCodes = divisions
      .flatMap((d) => d.subDivisions.map((s) => s.lobCode))
      .filter(Boolean) as string[];

    return { productCodes, lobCodes };
  }

  async getCompanyEmailByProductCode(
    productCode: string,
    tx?: Prisma.TransactionClient,
  ): Promise<{
    productCode: string;
    divisionHeadEmail: string | null;
  } | null> {
    const client = getPrismaClient(tx);

    const division = await client.divisions.findUnique({
      where: { productCode },
      select: {
        productCode: true,
        email: true,
      },
    });

    if (!division) return null;

    return {
      productCode: division.productCode,
      divisionHeadEmail: division.email ?? null,
    };
  }

  /**
   * Active divisions with both agreement fields set, plus the Client Service
   * Head / Team assigned to their active sub-divisions (for expiry alerts).
   */
  async findDivisionsWithAgreementDates() {
    return prisma.divisions.findMany({
      where: {
        isActive: true,
        signedDate: { not: null },
        agreementValidityPeriod: { not: null },
      },
      select: {
        companyName: true,
        productCode: true,
        signedDate: true,
        agreementValidityPeriod: true,
        subDivisions: {
          where: { isActive: true },
          select: {
            clientServiceHeadId: true,
            clientServiceTeamId: true,
            clientServiceTeamMembers: { select: { userId: true } },
          },
        },
      },
    });
  }
}
