import {
  Prisma,
  UsersManagementDb,
} from "../../../../prisma/generated/prisma/client";
import { BaseRepository } from "../../../core/BaseRepository";
import { prisma } from "../../../lib/prisma";

// const prisma = new PrismaClient();

export class PeopleManagementRepository extends BaseRepository<UsersManagementDb> {
  async create(
    data: Prisma.UsersManagementDbCreateInput,
  ): Promise<UsersManagementDb> {
    return prisma.usersManagementDb.create({ data });
  }

  async findAll(options?: {
    skip?: number;
    take?: number;
    isActive?: boolean;
  }): Promise<UsersManagementDb[]> {
    return prisma.usersManagementDb.findMany({
      where: { isActive: options?.isActive },
      skip: options?.skip,
      take: options?.take,
      orderBy: { createdAt: "desc" },
    });
  }

  async findById(id: string): Promise<UsersManagementDb | null> {
    return prisma.usersManagementDb.findUnique({ where: { id } });
  }

  async findByEmail(email: string): Promise<UsersManagementDb | null> {
    return prisma.usersManagementDb.findUnique({ where: { email } });
  }

  async update(
    id: string,
    data: Partial<{
      name: string;
      email: string;
      phone?: string;
      team?: string;
      role: string; // ← Also here: Role, not string
      isActive: boolean;
    }>,
  ): Promise<UsersManagementDb> {
    return prisma.usersManagementDb.update({
      where: { id },
      data,
    });
  }

  async softDelete(id: string): Promise<UsersManagementDb> {
    return prisma.usersManagementDb.update({
      where: { id },
      data: { isActive: false },
    });
  }

  async hardDelete(id: string): Promise<UsersManagementDb> {
    return prisma.usersManagementDb.delete({ where: { id } });
  }
}

export const peopleManagementRepository = new PeopleManagementRepository();
