import { prisma } from "../../../lib/prisma";
import { Prisma } from "../../../../prisma/generated/prisma/client";

export class ReportScheduleRepository {
  async findMany(params?: { isActive?: boolean; dueBefore?: Date }) {
    const where: Prisma.ReportScheduleWhereInput = {};
    if (params?.isActive !== undefined) where.isActive = params.isActive;
    if (params?.dueBefore) {
      where.isActive = true;
      where.nextRunAt = { lte: params.dueBefore };
    }

    return prisma.reportSchedule.findMany({
      where,
      orderBy: { createdAt: "desc" },
      include: {
        runs: {
          orderBy: { ranAt: "desc" },
          take: 5,
        },
      },
    });
  }

  async findById(id: string) {
    return prisma.reportSchedule.findUnique({
      where: { id },
      include: {
        runs: {
          orderBy: { ranAt: "desc" },
          take: 20,
        },
      },
    });
  }

  async create(data: Prisma.ReportScheduleCreateInput) {
    return prisma.reportSchedule.create({ data });
  }

  async update(id: string, data: Prisma.ReportScheduleUpdateInput) {
    return prisma.reportSchedule.update({ where: { id }, data });
  }

  async delete(id: string) {
    return prisma.reportSchedule.delete({ where: { id } });
  }

  async findRunById(id: string) {
    return prisma.reportScheduleRun.findUnique({ where: { id } });
  }

  async createRun(data: Prisma.ReportScheduleRunCreateInput) {
    return prisma.reportScheduleRun.create({ data });
  }

  async updateRun(id: string, data: Prisma.ReportScheduleRunUpdateInput) {
    return prisma.reportScheduleRun.update({ where: { id }, data });
  }
}

export const reportScheduleRepository = new ReportScheduleRepository();
