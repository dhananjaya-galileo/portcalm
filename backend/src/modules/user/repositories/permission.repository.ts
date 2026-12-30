import {
  CreatePermissionDto,
  UpdatePermissionDto,
  FilterPermissionDto,
} from "../dtos/permission.dto";
import { getPrismaClient, prisma } from "../../../lib/prisma";
import { Permission, Prisma } from "../../../../prisma/generated/prisma/client";
import { BaseRepository } from "../../../core/BaseRepository";

export class PermissionRepository extends BaseRepository<Permission> {
  /**
   * Create a new permission
   */
  async create(data: Prisma.PermissionCreateInput, tx?: Prisma.TransactionClient): Promise<Permission> {
    const client = getPrismaClient(tx);
    return await client.permission.create({
      data: {
        moduleCode: data.moduleCode,
        action: data.action,
        canRead: data.canRead ?? false,
        canWrite: data.canWrite ?? false,
      },
    });
  }

  /**
   * Find permission by ID
   */
  async findById(id: string): Promise<Permission | null> {
    return await prisma.permission.findUnique({
      where: { id },
      include: {
        rolePermissions: true,
      },
    });
  }

  async findByIds(ids: string[]) {
    return prisma.permission.findMany({
      where: {
        id: { in: ids },
      },
    });
  }

  /**
   * Find permission by module code and action
   */
  // async findByModuleAndAction(moduleCode: string, action: string): Promise<Permission | null> {
  //   return await prisma.permission.findUnique({
  //     where: {
  //       moduleCode_action: {
  //         moduleCode,
  //         action,
  //       },
  //     },
  //   });
  // }

  /**
   * Find all permissions with optional filtering
   */
  async findAll(filter?: FilterPermissionDto): Promise<Permission[]> {
    const where: Prisma.PermissionWhereInput = {};

    if (filter?.moduleCode) {
      where.moduleCode = filter.moduleCode;
    }

    if (filter?.action) {
      where.action = filter.action;
    }

    if (filter?.canRead !== undefined) {
      where.canRead = filter.canRead;
    }

    if (filter?.canWrite !== undefined) {
      where.canWrite = filter.canWrite;
    }

    return await prisma.permission.findMany({
      where,
      orderBy: { createdAt: "desc" },
    });
  }

  /**
   * Find permissions with pagination
   */
  async findWithPagination(
    page: number = 1,
    limit: number = 10,
    filter?: FilterPermissionDto,
  ): Promise<{
    data: Permission[];
    total: number;
    page: number;
    totalPages: number;
  }> {
    const where: Prisma.PermissionWhereInput = {};

    if (filter?.moduleCode) {
      where.moduleCode = { contains: filter.moduleCode, mode: "insensitive" };
    }

    if (filter?.action) {
      where.action = { contains: filter.action, mode: "insensitive" };
    }

    if (filter?.canRead !== undefined) {
      where.canRead = filter.canRead;
    }

    if (filter?.canWrite !== undefined) {
      where.canWrite = filter.canWrite;
    }

    const [data, total] = await Promise.all([
      prisma.permission.findMany({
        where,
        skip: (page - 1) * limit,
        take: limit,
        orderBy: { createdAt: "desc" },
      }),
      prisma.permission.count({ where }),
    ]);

    return {
      data,
      total,
      page,
      totalPages: Math.ceil(total / limit),
    };
  }

  /**
   * Find permissions by module code
   */
  async findByModule(moduleCode: string): Promise<Permission[]> {
    return await prisma.permission.findMany({
      where: { moduleCode },
      orderBy: { action: "asc" },
    });
  }

  /**
   * Update permission by ID
   */
  async update(id: string, data: UpdatePermissionDto): Promise<Permission> {
    return await prisma.permission.update({
      where: { id },
      data: {
        ...(data.moduleCode && { moduleCode: data.moduleCode }),
        ...(data.action && { action: data.action }),
        ...(data.canRead !== undefined && { canRead: data.canRead }),
        ...(data.canWrite !== undefined && { canWrite: data.canWrite }),
      },
    });
  }

  async updateByModuleAndAction(
    id: string,
    data: UpdatePermissionDto,
  ): Promise<Permission> {
    return await prisma.permission.update({
      where: { id },
      data: {
        ...(data.canRead !== undefined && { canRead: data.canRead }),
        ...(data.canWrite !== undefined && { canWrite: data.canWrite }),
      },
    });
  }

  /**
   * Delete permission by ID
   */
  async delete(id: string): Promise<Permission> {
    return await prisma.permission.delete({
      where: { id },
    });
  }

  /**
   * Check if permission exists
   */
  async exists(id: string): Promise<boolean> {
    const count = await prisma.permission.count({
      where: { id },
    });
    return count > 0;
  }

  /**
   * Check if permission exists by module and action
   */
  async existsByModuleAndAction(
    moduleCode: string,
    action: string,
  ): Promise<boolean> {
    const count = await prisma.permission.count({
      where: {
        moduleCode,
        action,
      },
    });
    return count > 0;
  }

  /**
   * Bulk create permissions
   */
  async bulkCreate(
    permissions: CreatePermissionDto[],
  ): Promise<Prisma.BatchPayload> {
    return await prisma.permission.createMany({
      data: permissions.map((p) => ({
        moduleCode: p.moduleCode,
        action: p.action,
        canRead: p.canRead ?? false,
        canWrite: p.canWrite ?? false,
      })),
      skipDuplicates: true,
    });
  }

  async createManyAndReturn(
    permissions: CreatePermissionDto[],
    tx?: Prisma.TransactionClient,
  ): Promise<Permission[]> {
    const client = getPrismaClient(tx);
    // Option 1: Use createManyAndReturn (Prisma 5.14+)
    return await client.permission.createManyAndReturn({
      data: permissions.map((p) => ({
        moduleCode: p.moduleCode,
        action: p.action,
        canRead: p.canRead ?? false,
        canWrite: p.canWrite ?? false,
      })),
      skipDuplicates: true,
    });
  }

  /**
   * Get all unique module codes
   */
  async getUniqueModules(): Promise<string[]> {
    const modules = await prisma.permission.findMany({
      select: { moduleCode: true },
      distinct: ["moduleCode"],
      orderBy: { moduleCode: "asc" },
    });
    return modules.map((m) => m.moduleCode);
  }

  /**
   * Count total permissions
   */
  async count(filter?: FilterPermissionDto): Promise<number> {
    const where: Prisma.PermissionWhereInput = {};

    if (filter?.moduleCode) {
      where.moduleCode = filter.moduleCode;
    }

    if (filter?.action) {
      where.action = filter.action;
    }

    return await prisma.permission.count({ where });
  }
}
