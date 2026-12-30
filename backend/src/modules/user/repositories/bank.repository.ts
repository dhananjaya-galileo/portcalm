// ============ Bank Repository ============

import {
  Bank,
  BankBranch,
  Prisma,
} from "../../../../prisma/generated/prisma/client";
import { prisma } from "../../../lib/prisma";

class BankRepository {
  async create(data: Prisma.BankCreateInput): Promise<Bank> {
    return prisma.bank.create({ data });
  }

  async findById(id: string): Promise<Bank | null> {
    return prisma.bank.findUnique({ where: { id } });
  }

  async findByCode(code: string): Promise<Bank | null> {
    return prisma.bank.findUnique({ where: { code } });
  }

  async findAll(): Promise<Bank[]> {
    return prisma.bank.findMany({
      orderBy: { name: "asc" },
    });
  }

  async findWithBranches(
    id: string,
  ): Promise<(Bank & { branches: BankBranch[] }) | null> {
    return prisma.bank.findUnique({
      where: { id },
      include: { branches: { orderBy: { name: "asc" } } },
    });
  }

  async findAllWithBranches(): Promise<(Bank & { branches: BankBranch[] })[]> {
    return prisma.bank.findMany({
      include: { branches: { orderBy: { name: "asc" } } },
      orderBy: { name: "asc" },
    });
  }

  async update(id: string, data: Prisma.BankUpdateInput): Promise<Bank> {
    return prisma.bank.update({ where: { id }, data });
  }

  async delete(id: string): Promise<Bank> {
    return prisma.bank.delete({ where: { id } });
  }

  async exists(id: string): Promise<boolean> {
    const count = await prisma.bank.count({ where: { id } });
    return count > 0;
  }

  async existsByCode(code: string): Promise<boolean> {
    const count = await prisma.bank.count({ where: { code } });
    return count > 0;
  }
}

// ============ BankBranch Repository ============

class BankBranchRepository {
  async create(data: {
    name: string;
    code: string;
    swiftCode: string;
    bankId: string;
  }): Promise<BankBranch> {
    return prisma.bankBranch.create({ data });
  }

  async createMany(
    bankId: string,
    branches: { name: string; code: string; swiftCode: string }[],
  ): Promise<Prisma.BatchPayload> {
    return prisma.bankBranch.createMany({
      data: branches.map((branch) => ({ ...branch, bankId })),
    });
  }

  async findById(id: string): Promise<BankBranch | null> {
    return prisma.bankBranch.findUnique({ where: { id } });
  }

  async findByIdWithBank(
    id: string,
  ): Promise<(BankBranch & { bank: Bank }) | null> {
    return prisma.bankBranch.findUnique({
      where: { id },
      include: { bank: true },
    });
  }

  async findByBankIdAndCode(
    bankId: string,
    code: string,
  ): Promise<BankBranch | null> {
    return prisma.bankBranch.findUnique({
      where: { bankId_code: { bankId, code } },
    });
  }

  async findAllByBankId(bankId: string): Promise<BankBranch[]> {
    return prisma.bankBranch.findMany({
      where: { bankId },
      orderBy: { name: "asc" },
    });
  }

  async findAll(): Promise<(BankBranch & { bank: Bank })[]> {
    return prisma.bankBranch.findMany({
      include: { bank: true },
      orderBy: [{ bank: { name: "asc" } }, { name: "asc" }],
    });
  }

  async update(
    id: string,
    data: Prisma.BankBranchUpdateInput,
  ): Promise<BankBranch> {
    return prisma.bankBranch.update({ where: { id }, data });
  }

  async delete(id: string): Promise<BankBranch> {
    return prisma.bankBranch.delete({ where: { id } });
  }

  async deleteAllByBankId(bankId: string): Promise<Prisma.BatchPayload> {
    return prisma.bankBranch.deleteMany({ where: { bankId } });
  }

  async exists(id: string): Promise<boolean> {
    const count = await prisma.bankBranch.count({ where: { id } });
    return count > 0;
  }

  async existsByBankIdAndCode(bankId: string, code: string): Promise<boolean> {
    const count = await prisma.bankBranch.count({
      where: { bankId, code },
    });
    return count > 0;
  }
}

// Export singleton instances
export const bankRepository = new BankRepository();
export const bankBranchRepository = new BankBranchRepository();
