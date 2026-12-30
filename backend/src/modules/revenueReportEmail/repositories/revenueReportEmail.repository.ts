import { prisma } from "../../../lib/prisma";
import { Prisma } from "../../../../prisma/generated/prisma/client";
import { RevenueReportEmailTrigger } from "../../../../prisma/generated/prisma/enums";

export const SETTING_ID = "default";

export class RevenueReportEmailRepository {
  async findSetting() {
    return prisma.revenueReportEmailSetting.findUnique({ where: { id: SETTING_ID } });
  }

  async createSetting(data: Omit<Prisma.RevenueReportEmailSettingCreateInput, "id">) {
    return prisma.revenueReportEmailSetting.upsert({
      where: { id: SETTING_ID },
      create: { ...data, id: SETTING_ID },
      update: {},
    });
  }

  async updateSetting(data: Prisma.RevenueReportEmailSettingUpdateInput) {
    return prisma.revenueReportEmailSetting.update({ where: { id: SETTING_ID }, data });
  }

  async createRun(data: Prisma.RevenueReportEmailRunCreateInput) {
    return prisma.revenueReportEmailRun.create({ data });
  }

  async updateRun(id: string, data: Prisma.RevenueReportEmailRunUpdateInput) {
    return prisma.revenueReportEmailRun.update({ where: { id }, data });
  }

  async findRecentRuns(limit: number) {
    return prisma.revenueReportEmailRun.findMany({ orderBy: { ranAt: "desc" }, take: limit });
  }

  async findScheduledRunsForMonth(reportMonth: string) {
    return prisma.revenueReportEmailRun.findMany({
      where: { reportMonth, trigger: RevenueReportEmailTrigger.SCHEDULED },
      select: { status: true },
    });
  }
}

export const revenueReportEmailRepository = new RevenueReportEmailRepository();
