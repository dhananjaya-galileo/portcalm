// backend/src/modules/user/repositories/user.repository.ts

// admin.repository.ts
import { getPrismaClient, prisma } from "../../../lib/prisma";
import { Role } from "../../../config/roles";
import { BaseRepository } from "../../../core/BaseRepository";
import { User, Prisma } from "../../../../prisma/generated/prisma/client";
import { UserTag } from "../../../../prisma/generated/prisma/enums";

export class UserRepository extends BaseRepository<User> {
  // Check if super admin exists
  async countSuperAdmins(): Promise<number> {
    return prisma.user.count({
      where: {
        role: Role.SUPER_ADMIN,
        isDeleted: false,
        isActive: true,
      },
    });
  }
  async countHrbpHeads(): Promise<number> {
    return prisma.user.count({
      where: {
        role: Role.HRBP_HEAD,
        isDeleted: false,
        isActive: true,
      },
    });
  }

  // Find first super admin
  async findFirstSuperAdmin() {
    return prisma.user.findFirst({
      where: {
        role: Role.SUPER_ADMIN,
        isDeleted: false,
      },
    });
  }

  // Ids of active (non-deleted) users holding any of the given roles
  async findActiveIdsByRoles(roles: string[]): Promise<string[]> {
    const users = await prisma.user.findMany({
      where: {
        role: { in: roles },
        isActive: true,
        isDeleted: false,
      },
      select: { id: true },
    });
    return users.map((u) => u.id);
  }

  // Ids and emails of active (non-deleted) users holding any of the given roles
  async findActiveContactsByRoles(roles: string[]): Promise<{ id: string; email: string | null }[]> {
    return prisma.user.findMany({
      where: { role: { in: roles }, isActive: true, isDeleted: false },
      select: { id: true, email: true },
    });
  }

  // Id, email and name of active (non-deleted) users holding any of the given roles
  async findActiveNamedContactsByRoles(roles: string[]) {
    if (roles.length === 0) return [];
    return prisma.user.findMany({
      where: { role: { in: roles }, isActive: true, isDeleted: false },
      select: { id: true, email: true, name: true },
    });
  }

  // Id, email and name of the given users, skipping inactive/deleted ones
  async findActiveNamedContactsByIds(ids: string[]) {
    if (ids.length === 0) return [];
    return prisma.user.findMany({
      where: { id: { in: ids }, isActive: true, isDeleted: false },
      select: { id: true, email: true, name: true },
    });
  }

  // Id, email, name and role of the given users, skipping inactive/deleted ones
  async findActiveUserSummariesByIds(ids: string[]) {
    if (ids.length === 0) return [];
    return prisma.user.findMany({
      where: { id: { in: ids }, isActive: true, isDeleted: false },
      select: { id: true, email: true, name: true, role: true },
      orderBy: { name: "asc" },
    });
  }

  // Active users matching a name/email/role search, for user pickers
  async searchActiveUserSummaries(search: string | undefined, limit: number) {
    const s = search?.trim();
    return prisma.user.findMany({
      where: {
        isActive: true,
        isDeleted: false,
        ...(s && {
          OR: [
            { name: { contains: s, mode: "insensitive" } },
            { email: { contains: s, mode: "insensitive" } },
            { role: { contains: s, mode: "insensitive" } },
          ],
        }),
      },
      select: { id: true, email: true, name: true, role: true },
      orderBy: { name: "asc" },
      take: limit,
    });
  }

  // Find user by email
  async findByEmail(email: string, tx?: Prisma.TransactionClient) {
    const client = getPrismaClient(tx);
    return client.user.findUnique({
      where: { email: email },
    });
  }

  // Check if email exists (returns only id)
  async emailExists(
    email: string,
    tx?: Prisma.TransactionClient,
  ): Promise<boolean> {
    const client = getPrismaClient(tx);
    const user = await client.user.findUnique({
      where: { email: email },
      select: { id: true },
    });
    return !!user;
  }

  // Create user
  async create(data: Prisma.UserCreateInput, tx?: Prisma.TransactionClient) {
    const client = getPrismaClient(tx);
    return await client.user.create({
      data,
    });
  }

  // Find user by id
  async findById(id: string) {
    return prisma.user.findUnique({
      where: { id },
      omit: { passwordHash: true },
    });
  }

  // Find the role displayName for a user via userRoles → roles
  async findUserRoleDisplayName(userId: string): Promise<string | null> {
    const userRole = await prisma.userRoles.findUnique({
      where: { userId },
      select: { role: { select: { displayName: true, name: true } } },
    });
    const role = userRole?.role;
    if (!role) return null;
    return role.name === 'SENIOR_MANAGER_HR' ? 'General Manager – Operations' : role.displayName;
  }

  // Internal role name (e.g. SUPER_ADMIN) for a user, or null when none is assigned.
  async findUserRoleName(userId: string): Promise<string | null> {
    const userRole = await prisma.userRoles.findUnique({
      where: { userId },
      select: { role: { select: { name: true } } },
    });
    return userRole?.role?.name ?? null;
  }

  // Update user
  async update(
    id: string,
    data: {
      name?: string;
      email?: string;
      phone?: string;
      role?: Role;
      divisionId?: number;
      isActive?: boolean;
      isAccepted?: boolean;
      passwordHash?: string;
      team?: string;
      tags?: UserTag[];
    },
    tx?: Prisma.TransactionClient,
  ) {
    const client = getPrismaClient(tx);
    return client.user.update({
      where: { id },
      data,
    });
  }

  // Soft delete user
  async softDelete(id: string) {
    return prisma.user.update({
      where: { id },
      data: {
        isDeleted: true,
        isActive: false,
      },
    });
  }

  // Find all users with filters
  async findAll(filters?: {
    role?: Role;
    isActive?: boolean;
    isDeleted?: boolean;
    divisionId?: number;
  }) {
    return prisma.user.findMany({
      where: {
        ...filters,
      },
      select: {
        id: true,
        name: true,
        email: true,
        phone: true,
        role: true,
        // divisionId: true,
        isActive: true,
        isDeleted: true,
        createdAt: true,
        updatedAt: true,
      },
    });
  }

  // Count users with filters
  async count(filters?: {
    role?: Role;
    isActive?: boolean;
    isDeleted?: boolean;
    divisionId?: number;
  }): Promise<number> {
    return prisma.user.count({
      where: {
        ...filters,
      },
    });
  }

  async updateUserLastLogin(id: string, isAccepted?: boolean, tx?: Prisma.TransactionClient) {
    const client = getPrismaClient(tx);
    return client.user.update({
      where: { id },
      data: {
        lastLoginAt: new Date(),
        ...(isAccepted !== undefined && { isAccepted }),
      },
    });
  }

  async findUniqueByEmail(email: string, tx?: Prisma.TransactionClient) {
    const client = getPrismaClient(tx);
    return client.user.findUnique({
      where: { email: email },
    });
  }

  async findByEmailAndUpdateIsAccepted(email: string, tx?: Prisma.TransactionClient) {
    const client = getPrismaClient(tx);
    return client.user.update({
      where: { email: email },
      data: {
        isAccepted: true,
      },
    });
  }

  // Resolve which of the given emails have a User account with one of the
  // given roles (e.g. EMPLOYEE/CANDIDATE portal logins) — non-deleted only.
  async findByEmailsAndRoles(emails: string[], roles: string[]) {
    if (emails.length === 0) return [];
    return prisma.user.findMany({
      where: {
        email: { in: emails, mode: "insensitive" },
        role: { in: roles },
        isDeleted: false,
      },
      select: { id: true, role: true, email: true },
    });
  }

  async updateTagsByIds(ids: string[], tags: UserTag[]) {
    if (ids.length === 0) return { count: 0 };
    return prisma.user.updateMany({
      where: { id: { in: ids } },
      data: { tags },
    });
  }

  // UserRepository - Add this method
  async findByIds(ids: string[]) {
    return prisma.user.findMany({
      where: {
        id: { in: ids },
      },
      select: { id: true }, // Only select ID for efficiency
    });
  }

  // Resolve the current role for a set of user ids — used to check which role
  // actually approved something, since approvedBy columns store only a user id.
  async findRolesByIds(ids: string[]) {
    if (ids.length === 0) return [];
    return prisma.user.findMany({
      where: { id: { in: ids } },
      select: { id: true, role: true },
    });
  }

  async getAllUsers(params?: {
    search?: string;
    role?: string;
    isActive?: boolean;
    status?: "active" | "inactive" | "pending";
    page?: number;
    limit?: number;
  }) {
    const page = Math.max(1, params?.page ?? 1);
    const limit = Math.min(100, Math.max(1, params?.limit ?? 20));
    const skip = (page - 1) * limit;

    const where: Prisma.UserWhereInput = { isDeleted: false };

    if (params?.role) where.role = params.role;

    // Status filter: active (accepted + active), inactive (disabled), pending (invited but not accepted)
    if (params?.status === "active") {
      where.isActive = true;
      where.isAccepted = true;
    } else if (params?.status === "inactive") {
      where.isActive = false;
    } else if (params?.status === "pending") {
      where.isInvited = true;
      where.isAccepted = false;
    } else if (params?.isActive !== undefined) {
      where.isActive = params.isActive;
    }

    if (params?.search?.trim()) {
      const s = params.search.trim();
      where.OR = [
        { name: { contains: s, mode: "insensitive" } },
        { email: { contains: s, mode: "insensitive" } },
        { phone: { contains: s, mode: "insensitive" } },
        { role: { contains: s, mode: "insensitive" } },
        { team: { contains: s, mode: "insensitive" } },
      ];
    }

    const [users, total] = await Promise.all([
      prisma.user.findMany({
        where,
        skip,
        take: limit,
        orderBy: { createdAt: "desc" },
        omit: { passwordHash: true },
      }),
      prisma.user.count({ where }),
    ]);

    return {
      data: users,
      pagination: {
        total,
        page,
        limit,
        totalPages: Math.ceil(total / limit),
      },
    };
  }

  /**
   * Update user email
   * @param userId - User ID
   * @param newEmail - New email address
   * @param tx - Transaction client (optional)
   * @returns Updated user
   */
  async updateUserEmail(
    userId: string,
    newEmail: string,
    tx?: Prisma.TransactionClient,
  ): Promise<User> {
    const client = getPrismaClient(tx);

    return client.user.update({
      where: { id: userId },
      data: { email: newEmail },
    });
  }

  /**
   * Find all users with a specific email (to check for duplicates)
   * @param email - Email to search
   * @returns Array of users with that email
   */
  async findAllByEmail(
    email: string,
  ): Promise<{ id: string; name: string | null; role: string }[]> {
    return prisma.user.findMany({
      where: {
        email: email,
        isDeleted: false,
      },
      select: {
        id: true,
        name: true,
        role: true,
      },
    });
  }

  /**
   * Check if user is linked to any subdivisions as HR roles
   * @param userId - User ID to check
   * @returns Object with isLinked boolean, roles array, and subdivision details
   */
  async checkUserLinkedToSubDivisions(userId: string): Promise<{
    isLinked: boolean;
    roles: string[];
    subDivisions: { id: string; lobName: string }[];
  }> {
    const subDivisions = await prisma.subDivisions.findMany({
      where: {
        OR: [
          { hrbpId: userId },
          { hrbpHeadId: userId },
          { divisionErId: userId },
          { divisionHeadId: userId },
        ],
        // isDeleted: false,
      },
      select: {
        id: true,
        lobName: true,
        hrbpId: true,
        hrbpHeadId: true,
        divisionErId: true,
        divisionHeadId: true,
      },
    });

    if (subDivisions.length === 0) {
      return { isLinked: false, roles: [], subDivisions: [] };
    }

    const roles = new Set<string>();
    for (const sub of subDivisions) {
      if (sub.hrbpId === userId) roles.add("HRBP");
      if (sub.hrbpHeadId === userId) roles.add("HRBP Head");
      if (sub.divisionErId === userId) roles.add("Division ER");
      if (sub.divisionHeadId === userId) roles.add("Division Head");
    }

    return {
      isLinked: true,
      roles: Array.from(roles),
      subDivisions: subDivisions.map((s) => ({ id: s.id, lobName: s.lobName })),
    };
  }

  /**
   * Check if email exists in User table (excluding a specific user if needed)
   */
  async findUserByEmail(email: string, tx?: Prisma.TransactionClient) {
    const client = getPrismaClient(tx);
    return client.user.findFirst({
      where: { email: { equals: email, mode: "insensitive" } },
      select: { id: true, email: true },
    });
  }

  // async assignSupervisorToUsers(
  //   supervisorId: string,
  //   subordinateIds: string[],
  //   departmentId: string,
  //   divisionCode: string,
  //   subdivisionCode: string,
  //   tx?: Prisma.TransactionClient,
  // ) {
  //   const client = tx || prisma;

  //   // Prepare mapping records
  //   const mappings = subordinateIds.map((candidateId) => ({
  //     supervisorId,
  //     subordinateId: candidateId,
  //     departmentId,
  //     divisionCode,
  //     subdivisionCode,
  //   }));

  //   await client.supervisorMapping.createMany({
  //     data: mappings,
  //     skipDuplicates: true,
  //   });

  //   return {
  //     assignedCount: mappings.length,
  //   };
  // }
  async assignSupervisorToEmployees(
    supervisorId: string,
    subordinateIds: string[],
    departmentId: string,
    divisionCode: string,
    subdivisionCode: string,
    tx?: Prisma.TransactionClient,
  ) {
    const client = getPrismaClient(tx);

    const mappings = subordinateIds.map((employeeId) => ({
      supervisorId,
      subordinateId: employeeId,
      departmentId,
      divisionCode,
      subdivisionCode,
    }));

    await client.supervisorMapping.createMany({
      data: mappings,
      skipDuplicates: true,
    });

    return {
      assignedCount: mappings.length,
    };
  }
}

export const adminRepository = new UserRepository();
