// import { PrismaClient } from "@prisma/client";
import { Prisma, Roles } from "../../../../prisma/generated/prisma/client";
import { getPrismaClient, prisma } from "../../../lib/prisma";
import { BaseRepository } from "../../../core/BaseRepository";

export class RolesRepository extends BaseRepository<Roles> {
  /**
   * Create a new role
   */
  async create(data: Prisma.RolesCreateInput): Promise<Roles> {
    return prisma.roles.create({
      data: {
        name: data.name,
        description: data.description,
        displayName : data.displayName,
        isSystemRole: data.isSystemRole,
        id: data.id,
        createdAt: data.createdAt,
        updatedAt: data.updatedAt,
      },
    });
  }

  /**
   * Find a role by ID
   */
  async findById(id: string): Promise<Roles | null> {
    return prisma.roles.findUnique({
      where: { id },
    });
  }

  /**
   * Find a role by name
   */
  async findByName(name: string, tx?: Prisma.TransactionClient): Promise<Roles | null> {
    const client = getPrismaClient(tx);
    return client.roles.findUnique({
      where: { name },
    });
  }

  /**
   * Find all roles with optional filters
   */
  //   async findAll(params?: {
  //     skip?: number;
  //     take?: number;
  //     where?: Prisma.RoleWhereInput;
  //     orderBy?: Prisma.RoleOrderByWithRelationInput;
  //     include?: Prisma.RoleInclude;
  //   }): Promise<Roles[]> {
  //     const { skip, take, where, orderBy, include } = params || {};
  //     return prisma.roles.findMany({
  //       skip,
  //       take,
  //       where,
  //       orderBy,
  //       include,
  //     });
  //   }

  /**
   * Find system roles only
   */
  async findSystemRoles(): Promise<Roles[]> {
    return prisma.roles.findMany({
      where: { isSystemRole: true },
    });
  }

  /**
   * Find custom roles only
   */
  async findCustomRoles(): Promise<Roles[]> {
    return prisma.roles.findMany({
      where: { isSystemRole: false },
    });
  }

  /**
   * Update a role by ID
   */
  async update(id: string, data: Roles): Promise<Roles> {
    return prisma.roles.update({
      where: { id },
      data,
    });
  }

  /**
   * Delete a role by ID
   */
  async delete(id: string): Promise<Roles> {
    return prisma.roles.delete({
      where: { id },
    });
  }

  /**
   * Check if role exists by ID
   */
  async exists(id: string): Promise<boolean> {
    const count = await prisma.roles.count({
      where: { id },
    });
    return count > 0;
  }

  /**
   * Check if role name is taken
   */
  async isNameTaken(name: string, excludeId?: string): Promise<boolean> {
    const count = await prisma.roles.count({
      where: {
        name,
        ...(excludeId && { id: { not: excludeId } }),
      },
    });
    return count > 0;
  }

  /**
   * Count total roles
   */
  //   async count(where?: Prisma.RoleWhereInput): Promise<number> {
  //     return prisma.roles.count({ where });
  //   }

  /**
   * Find role with permissions
   */
  async findByIdWithPermissions(id: string): Promise<Roles | null> {
    return prisma.roles.findUnique({
      where: { id },
      include: {
        rolePermissions: {
          include: {
            permission: true,
          },
        },
      },
    });
  }

  /**
   * Find role with users
   */
  async findByIdWithUsers(id: string): Promise<Roles | null> {
    return prisma.roles.findUnique({
      where: { id },
      include: {
        userRoles: {
          include: {
            user: true,
          },
        },
      },
    });
  }

  /**
   * Find role with all relations
   */
  async findByIdWithRelations(id: string): Promise<Roles | null> {
    return prisma.roles.findUnique({
      where: { id },
      include: {
        rolePermissions: {
          include: {
            permission: true,
          },
        },
        userRoles: {
          include: {
            user: true,
          },
        },
      },
    });
  }

  /**
   * Soft delete check - verify role can be deleted
   */
  async canDelete(
    id: string,
  ): Promise<{ canDelete: boolean; reason?: string }> {
    const role = await prisma.roles.findUnique({
      where: { id },
      include: {
        userRoles: true,
      },
    });

    if (!role) {
      return { canDelete: false, reason: "Role not found" };
    }

    if (role.isSystemRole) {
      return { canDelete: false, reason: "Cannot delete system role" };
    }

    if (role.userRoles.length > 0) {
      return {
        canDelete: false,
        reason: `Role is assigned to ${role.userRoles.length} user(s)`,
      };
    }

    return { canDelete: true };
  }

  async createAll(
    data: {
      name: string;
      description?: string | null;
      isSystemRole?: boolean;
      id?: string;
      createdAt?: Date;
      updatedAt?: Date;
    }[],
  ) {
    return prisma.roles.createMany({ data });
  }

  async createMany(
    data: {
      name: string;
      description?: string | null;
      isSystemRole?: boolean;
      id?: string;
      createdAt?: Date;
      updatedAt?: Date;
    }[],
    tx?: Prisma.TransactionClient,
  ): Promise<Roles[]> {
    const client = getPrismaClient(tx);

    return Promise.all(
      data.map((role) =>
        client.roles.create({
          data: role,
        }),
      ),
    );
  }

  async getAllRoles() {
    return prisma.roles.findMany();
  }

  async getRoles() {
    const roles = await prisma.roles.findMany({
      include: {
        rolePermissions: {
          include: {
            permission: true,
          },
        },
        _count: {
          select: {
            userRoles: true,
          },
        },
      },
    });

    return roles.map((role) => ({
      role: role.name,
      description: role.description,
      modules: role.rolePermissions.map((rp) => rp.permission),
      users: role._count.userRoles,
      roleId: role.id,
    }));
  }

  // Add this new method to your rolesRepository
  async findByIdWithRelation(id: string) {
    return prisma.roles.findUnique({
      where: { id },
      include: {
        rolePermissions: {
          include: {
            permission: true,
          },
          orderBy: {
            permission: { moduleCode: "asc" },
          },
        },
        userRoles: {
          include: {
            user: true,
          },
        },
      },
    });
  }
}
