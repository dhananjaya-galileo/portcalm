import {
  ModuleRegistry,
  Prisma,
} from "../../../../prisma/generated/prisma/client";
import { prisma } from "../../../lib/prisma";
import { BaseRepository } from "../../../core/BaseRepository";

export class ModuleRegistryRepository extends BaseRepository<ModuleRegistry> {
  async create(
    data: Prisma.ModuleRegistryCreateInput,
  ): Promise<ModuleRegistry> {
    return prisma.moduleRegistry.create({
      data,
    });
  }

  async createBulk(
    data: Prisma.ModuleRegistryCreateManyInput[],
  ): Promise<Prisma.BatchPayload> {
    return prisma.moduleRegistry.createMany({
      data,
    });
  }

  async findById(id: string): Promise<ModuleRegistry | null> {
    return prisma.moduleRegistry.findUnique({
      where: { id },
    });
  }

  async findByCode(code: string): Promise<ModuleRegistry | null> {
    return prisma.moduleRegistry.findUnique({
      where: { code },
    });
  }

  async findByName(name: string): Promise<ModuleRegistry | null> {
    return prisma.moduleRegistry.findUnique({
      where: { name },
    });
  }

  async findAll(filters?: {
    isActive?: boolean;
    skip?: number;
    take?: number;
  }): Promise<ModuleRegistry[]> {
    return prisma.moduleRegistry.findMany({
      where: {
        isActive: filters?.isActive,
      },
      skip: filters?.skip,
      take: filters?.take,
    });
  }

  async update(
    id: string,
    data: Prisma.ModuleRegistryUpdateInput,
  ): Promise<ModuleRegistry> {
    return prisma.moduleRegistry.update({
      where: { id },
      data,
    });
  }

  async delete(id: string): Promise<ModuleRegistry> {
    return prisma.moduleRegistry.delete({
      where: { id },
    });
  }

  async count(filters?: { isActive?: boolean }): Promise<number> {
    return prisma.moduleRegistry.count({
      where: {
        isActive: filters?.isActive,
      },
    });
  }

  async toggleActive(id: string, isActive: boolean): Promise<ModuleRegistry> {
    return prisma.moduleRegistry.update({
      where: { id },
      data: { isActive },
    });
  }

  async exists(code: string): Promise<boolean> {
    const count = await prisma.moduleRegistry.count({
      where: { code },
    });
    return count > 0;
  }
}
