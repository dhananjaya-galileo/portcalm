import { Prisma } from "../../../../prisma/generated/prisma/client";
import { getPrismaClient } from "../../../lib/prisma";

export class BillingReportVersionRepository {
  async create(data: Prisma.BillingReportVersionUncheckedCreateInput, tx?: Prisma.TransactionClient) {
    return getPrismaClient(tx).billingReportVersion.create({ data });
  }

  async update(
    reportId: string,
    version: number,
    data: Prisma.BillingReportVersionUncheckedUpdateInput,
    tx?: Prisma.TransactionClient,
  ) {
    return getPrismaClient(tx).billingReportVersion.update({
      where: { reportId_version: { reportId, version } },
      data,
    });
  }

  async find(reportId: string, version: number, tx?: Prisma.TransactionClient) {
    return getPrismaClient(tx).billingReportVersion.findUnique({
      where: { reportId_version: { reportId, version } },
    });
  }

  async listSummaries(reportId: string) {
    return getPrismaClient().billingReportVersion.findMany({
      where: { reportId },
      select: {
        version: true,
        previousVersion: true,
        missingRows: true,
        totalAmount: true,
        employeeCount: true,
        createdAt: true,
        updatedAt: true,
      },
      orderBy: { version: "asc" },
    });
  }

  async findHighestVersion(reportId: string, tx?: Prisma.TransactionClient): Promise<number> {
    const result = await getPrismaClient(tx).billingReportVersion.aggregate({
      where: { reportId },
      _max: { version: true },
    });
    return result._max.version ?? 0;
  }

  // Drops versions above `version` that no approval history refers to
  async deleteUnreferencedAbove(reportId: string, version: number, tx?: Prisma.TransactionClient) {
    const client = getPrismaClient(tx);
    const referenced = await client.billingReportApproval.findMany({
      where: { reportId, version: { gt: version } },
      select: { version: true },
      distinct: ["version"],
    });
    return client.billingReportVersion.deleteMany({
      where: { reportId, version: { gt: version, notIn: referenced.map((a) => a.version) } },
    });
  }

  // Live NIC/passport for display — saved version rows never hold it
  async findLiveNicOrPassport(ids: {
    candidateIds: string[];
    employeeIds: string[];
    candidateVisaIds: string[];
    employeeVisaIds: string[];
  }) {
    const client = getPrismaClient();
    const [candidates, employees, candidateVisas, employeeVisas] = await Promise.all([
      client.candidate.findMany({ where: { id: { in: ids.candidateIds } }, select: { id: true, nicOrPassport: true } }),
      client.employee.findMany({ where: { id: { in: ids.employeeIds } }, select: { id: true, nicOrPassport: true } }),
      client.candidateVisaImmigration.findMany({ where: { id: { in: ids.candidateVisaIds } }, select: { id: true, passportNumber: true } }),
      client.employeeVisaImmigration.findMany({ where: { id: { in: ids.employeeVisaIds } }, select: { id: true, passportNumber: true } }),
    ]);
    return {
      candidates: new Map(candidates.map((c) => [c.id, c.nicOrPassport ?? ""])),
      employees: new Map(employees.map((e) => [e.id, e.nicOrPassport ?? ""])),
      candidateVisas: new Map(candidateVisas.map((v) => [v.id, v.passportNumber ?? ""])),
      employeeVisas: new Map(employeeVisas.map((v) => [v.id, v.passportNumber ?? ""])),
    };
  }
}
