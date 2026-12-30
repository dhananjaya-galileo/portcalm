import {
  CreateRolePermissionDto,
  FilterRolePermissionDto,
} from "../dtos/rolePermission.dto";
import {
  Prisma,
  RolePermission,
} from "../../../../prisma/generated/prisma/client";
import { getPrismaClient, prisma } from "../../../lib/prisma";
import { BaseRepository } from "../../../core/BaseRepository";

export class RolePermissionRepository extends BaseRepository<RolePermission> {
  /**
   * Create a new role permission
   */
  async create(data: CreateRolePermissionDto, tx?: Prisma.TransactionClient): Promise<RolePermission> {
    const client = getPrismaClient(tx);
    return await client.rolePermission.create({
      data: {
        roleId: data.roleId,
        permissionId: data.permissionId,
      },
      include: {
        role: true,
        permission: true,
      },
    });
  }

  /**
   * Find role permission by ID
   */
  async findById(id: string): Promise<RolePermission | null> {
    return await prisma.rolePermission.findUnique({
      where: { id },
      include: {
        role: true,
        permission: true,
      },
    });
  }

  /**
   * Find role permission by roleId and permissionId
   */
  async findByRoleAndPermission(
    roleId: string,
    permissionId: string,
  ): Promise<RolePermission | null> {
    return await prisma.rolePermission.findUnique({
      where: {
        roleId_permissionId: {
          roleId,
          permissionId,
        },
      },
      include: {
        role: true,
        permission: true,
      },
    });
  }

  /**
   * Find all role permissions with optional filtering
   */
  async findAll(filter?: FilterRolePermissionDto): Promise<RolePermission[]> {
    const where: Prisma.RolePermissionWhereInput = {};

    if (filter?.roleId) {
      where.roleId = filter.roleId;
    }

    if (filter?.permissionId) {
      where.permissionId = filter.permissionId;
    }

    if (filter?.moduleCode) {
      where.permission = {
        moduleCode: filter.moduleCode,
      };
    }

    if (filter?.action) {
      where.permission = {
        ...where.permission,
        // action: filter.action,
      };
    }

    return await prisma.rolePermission.findMany({
      where,
      include: {
        role: true,
        permission: true,
      },
      orderBy: { permission: { moduleCode: "asc" } },
    });
  }

  /**
   * Find role permissions with pagination
   */
  async findWithPagination(
    page: number = 1,
    limit: number = 10,
    filter?: FilterRolePermissionDto,
  ): Promise<{
    data: RolePermission[];
    total: number;
    page: number;
    totalPages: number;
  }> {
    const where: Prisma.RolePermissionWhereInput = {};

    if (filter?.roleId) {
      where.roleId = filter.roleId;
    }

    if (filter?.permissionId) {
      where.permissionId = filter.permissionId;
    }

    if (filter?.moduleCode || filter?.action) {
      where.permission = {};
      if (filter.moduleCode) {
        where.permission.moduleCode = {
          contains: filter.moduleCode,
          mode: "insensitive",
        };
      }
    }

    const [data, total] = await Promise.all([
      prisma.rolePermission.findMany({
        where,
        skip: (page - 1) * limit,
        take: limit,
        include: {
          role: true,
          permission: true,
        },
        orderBy: { permission: { moduleCode: "asc" } },
      }),
      prisma.rolePermission.count({ where }),
    ]);

    return {
      data,
      total,
      page,
      totalPages: Math.ceil(total / limit),
    };
  }

  /**
   * Get all permissions for a specific role
   */
  async findPermissionsByRole(roleId: string, tx?: Prisma.TransactionClient): Promise<RolePermission[]> {
    const client = getPrismaClient(tx);
    return await client.rolePermission.findMany({
      where: { roleId },
      include: {
        permission: true,
      },
      orderBy: {
        permission: { moduleCode: "asc" },
      },
    });
  }

  /**
   * Get all roles for a specific permission
   */
  async findRolesByPermission(permissionId: string): Promise<RolePermission[]> {
    return await prisma.rolePermission.findMany({
      where: { permissionId },
      include: {
        role: true,
      },
      orderBy: {
        role: { name: "asc" },
      },
    });
  }

  /**
   * Bulk assign permissions to a role
   */
  async bulkAssignPermissions(
    roleId: string,
    permissionIds: string[],
  ): Promise<Prisma.BatchPayload> {
    return await prisma.rolePermission.createMany({
      data: permissionIds.map((permissionId) => ({
        roleId,
        permissionId,
      })),
      skipDuplicates: true,
    });
  }

  /**
   * Bulk assign roles to a permission
   */
  async bulkAssignRoles(
    permissionId: string,
    roleIds: string[],
  ): Promise<Prisma.BatchPayload> {
    return await prisma.rolePermission.createMany({
      data: roleIds.map((roleId) => ({
        roleId,
        permissionId,
      })),
      skipDuplicates: true,
    });
  }

  // Repository method
  async createManyAndReturn(
    mappings: { roleId: string; permissionId: string }[],
    tx?: Prisma.TransactionClient,
  ): Promise<RolePermission[]> {
    const client = getPrismaClient(tx);
    return await client.rolePermission.createManyAndReturn({
      data: mappings,
      skipDuplicates: true,
    });
  }

  /**
   * Remove a role permission by ID
   */
  async delete(id: string): Promise<RolePermission> {
    return await prisma.rolePermission.delete({
      where: { id },
    });
  }

  /**
   * Remove role permission by roleId and permissionId
   */
  async deleteByRoleAndPermission(
    roleId: string,
    permissionId: string,
  ): Promise<RolePermission> {
    return await prisma.rolePermission.delete({
      where: {
        roleId_permissionId: {
          roleId,
          permissionId,
        },
      },
    });
  }

  /**
   * Remove all permissions from a role
   */
  async deleteAllPermissionsFromRole(
    roleId: string,
  ): Promise<Prisma.BatchPayload> {
    return await prisma.rolePermission.deleteMany({
      where: { roleId },
    });
  }

  /**
   * Remove specific permissions from a role
   */
  async deletePermissionsFromRole(
    roleId: string,
    permissionIds: string[],
  ): Promise<Prisma.BatchPayload> {
    return await prisma.rolePermission.deleteMany({
      where: {
        roleId,
        permissionId: { in: permissionIds },
      },
    });
  }

  /**
   * Remove all roles from a permission
   */
  async deleteAllRolesFromPermission(
    permissionId: string,
  ): Promise<Prisma.BatchPayload> {
    return await prisma.rolePermission.deleteMany({
      where: { permissionId },
    });
  }

  /**
   * Check if role permission exists
   */
  async exists(id: string): Promise<boolean> {
    const count = await prisma.rolePermission.count({
      where: { id },
    });
    return count > 0;
  }

  /**
   * Check if role permission exists by roleId and permissionId
   */
  async existsByRoleAndPermission(
    roleId: string,
    permissionId: string,
  ): Promise<boolean> {
    const count = await prisma.rolePermission.count({
      where: {
        roleId,
        permissionId,
      },
    });
    return count > 0;
  }

  /**
   * Check if role has specific permission
   */
  async roleHasPermission(
    roleId: string,
    permissionId: string,
  ): Promise<boolean> {
    return await this.existsByRoleAndPermission(roleId, permissionId);
  }

  /**
   * Check if role has permission for specific module and action
   */
  async roleHasModuleAction(
    roleId: string,
    moduleCode: string,
    _action: string,
  ): Promise<boolean> {
    const count = await prisma.rolePermission.count({
      where: {
        roleId,
        permission: {
          moduleCode,
        },
      },
    });
    return count > 0;
  }

  /**
   * Get permissions count for a role
   */
  async countPermissionsByRole(roleId: string): Promise<number> {
    return await prisma.rolePermission.count({
      where: { roleId },
    });
  }

  /**
   * Get roles count for a permission
   */
  async countRolesByPermission(permissionId: string): Promise<number> {
    return await prisma.rolePermission.count({
      where: { permissionId },
    });
  }

  /**
   * Sync permissions for a role (replaces all existing with new ones)
   */
  async syncRolePermissions(
    roleId: string,
    permissionIds: string[],
  ): Promise<{ deleted: Prisma.BatchPayload; created: Prisma.BatchPayload }> {
    return await prisma.$transaction(async (tx) => {
      // Delete existing permissions
      const deleted = await tx.rolePermission.deleteMany({
        where: { roleId },
      });

      // Create new permissions
      const created = await tx.rolePermission.createMany({
        data: permissionIds.map((permissionId) => ({
          roleId,
          permissionId,
        })),
        skipDuplicates: true,
      });

      return { deleted, created };
    });
  }

  /**
   * Get all permissions grouped by module for a role
   */
  async getPermissionsByModuleForRole(roleId: string): Promise<any> {
    const rolePermissions = await prisma.rolePermission.findMany({
      where: { roleId },
      include: {
        permission: true,
      },
      orderBy: {
        permission: { moduleCode: "asc" },
      },
    });

    // Group by module
    const grouped = rolePermissions.reduce((acc: any, rp) => {
      const module = rp.permission.moduleCode;
      if (!acc[module]) {
        acc[module] = [];
      }
      acc[module].push(rp.permission);
      return acc;
    }, {});

    return grouped;
  }

  /**
   * Count total role permissions
   */
  async count(filter?: FilterRolePermissionDto): Promise<number> {
    const where: Prisma.RolePermissionWhereInput = {};

    if (filter?.roleId) {
      where.roleId = filter.roleId;
    }

    if (filter?.permissionId) {
      where.permissionId = filter.permissionId;
    }

    return await prisma.rolePermission.count({ where });
  }

  async findByRoleAndModuleCode(roleId: string, moduleCode: string) {
    return await prisma.rolePermission.findFirst({
      where: {
        roleId: roleId,
        permission: {
          moduleCode: moduleCode,
        },
      },
      include: {
        permission: true,
      },
    });
  }
}
