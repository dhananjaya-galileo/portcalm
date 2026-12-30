import { Prisma, UserRoles } from "../../../../prisma/generated/prisma/client";
import { BaseRepository } from "../../../core/BaseRepository";
import { getPrismaClient, prisma } from "../../../lib/prisma";

export class UserRolesRepository extends BaseRepository<UserRoles> {
  /**
   * Assign a role to a user
   */
  async create(data: {
    userId: string;
    roleId: string;
  }, tx?: Prisma.TransactionClient): Promise<UserRoles> {
    const client = getPrismaClient(tx);
    return client.userRoles.create({
      data,
    });
  }

  /**
   * Assign role using raw IDs (most common use-case)
   */
  async assignRoleToUser(userId: string, roleId: string): Promise<UserRoles> {
    return prisma.userRoles.create({
      data: {
        user: { connect: { id: userId } },
        role: { connect: { id: roleId } },
      },
    });
  }

  /**
   * Get all roles of a user
   */
  async findRolesByUserId(userId: string) {
    return prisma.userRoles.findMany({
      where: { userId },
      include: {
        role: true,
      },
    });
  }

  /**
   * Get all users under a role
   */
  async findUsersByRoleId(roleId: string) {
    return prisma.userRoles.findMany({
      where: { roleId },
      include: {
        user: true,
      },
    });
  }

  /**
   * Check if a user already has a role
   */
  async exists(userId: string, roleId: string): Promise<boolean> {
    const record = await prisma.userRoles.findUnique({
      where: {
        userId_roleId: {
          userId,
          roleId,
        },
      },
    });

    return Boolean(record);
  }

  /**
   * Remove a role from a user
   */
  async removeRoleFromUser(userId: string, roleId: string): Promise<void> {
    await prisma.userRoles.delete({
      where: {
        userId_roleId: {
          userId,
          roleId,
        },
      },
    });
  }

  /**
   * Remove all roles of a user
   */
  async removeAllRolesFromUser(userId: string, tx?: Prisma.TransactionClient): Promise<void> {
    const client = getPrismaClient(tx);
    await client.userRoles.deleteMany({
      where: { userId },
    });
  }

  async findRoleIdByUserId(userId: string, tx?: Prisma.TransactionClient) {
    const client = getPrismaClient(tx);
    return client.userRoles.findUnique({
      where: { userId },
      select: {
        roleId: true,
      },
    });
  }
}
