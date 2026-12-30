import { prisma } from "../lib/prisma";

/**
 * Serializes a find-or-create sequence (e.g. "find today's open batch for this
 * division/subdivision, else create one") under a Postgres transaction-scoped advisory
 * lock keyed by `lockKey`. Without this, concurrent callers racing the same key can each
 * see "nothing open yet" at the same time and each create their own row.
 *
 * The lock is held for the lifetime of the transaction `fn` runs in and is released
 * automatically on commit/rollback — never leaked even if the process crashes mid-transaction.
 */
export async function withAdvisoryLock<T>(
  lockKey: string,
  fn: (tx: any) => Promise<T>,
): Promise<T> {
  return prisma.$transaction(
    async (tx) => {
      await tx.$executeRaw`SELECT pg_advisory_xact_lock(hashtext(${lockKey}))`;
      return fn(tx);
    },
    { timeout: 30000 },
  );
}
