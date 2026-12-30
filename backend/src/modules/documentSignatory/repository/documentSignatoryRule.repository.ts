import { prisma } from "../../../lib/prisma";

export class DocumentSignatoryRuleRepository {
  async findAll(documentName?: string) {
    return prisma.documentSignatoryRule.findMany({
      where: documentName ? { documentName } : undefined,
      orderBy: [{ documentName: "asc" }, { fromSalary: "asc" }],
    });
  }

  async findById(id: string) {
    return prisma.documentSignatoryRule.findUnique({ where: { id } });
  }

  async create(data: {
    documentName: string;
    fromSalary: number;
    toSalary?: number | null;
    currencyType: string;
    signatory: string;
    isActive: boolean;
  }) {
    return prisma.documentSignatoryRule.create({ data });
  }

  async update(
    id: string,
    data: Partial<{
      documentName: string;
      fromSalary: number;
      toSalary: number | null;
      currencyType: string;
      signatory: string;
      isActive: boolean;
    }>,
  ) {
    return prisma.documentSignatoryRule.update({ where: { id }, data });
  }

  async delete(id: string) {
    return prisma.documentSignatoryRule.delete({ where: { id } });
  }
}
