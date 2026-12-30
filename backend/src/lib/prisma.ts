import "dotenv/config";
import { PrismaPg } from '@prisma/adapter-pg'
import { Prisma, PrismaClient } from '../../prisma/generated/prisma/client'
import { PrismaAuditExtension } from "../modules/audit/hooks/prismaAuditHook";

const connectionString = `${process.env.DATABASE_URL_POSTGRES}`

const adapter = new PrismaPg({ connectionString })
const prisma = new PrismaClient({ adapter })

const auditExtendedPrisma = new PrismaAuditExtension(prisma).extend();

// export { prisma }
export { auditExtendedPrisma as prisma };

/** Resolves an optional transaction client without TS2321 stack-depth errors on extended clients. */
export function getPrismaClient(tx?: Prisma.TransactionClient): typeof auditExtendedPrisma {
  if (tx) {
    return tx as unknown as typeof auditExtendedPrisma;
  }
  return auditExtendedPrisma;
}
