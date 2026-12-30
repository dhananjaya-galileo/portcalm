import { randomUUID } from "crypto";
import { prisma } from "../../../lib/prisma";
import {
  ConfigKey,
  PASSPORT_VALIDITY_KEYS,
  PASSPORT_VALIDITY_MONTHS_DEFAULTS,
} from "../validators/config.schema";

// Starting point matches the legacy per-table requestNumber behavior.
const REQUEST_NUMBER_DEFAULT_START = "12000";
// Unset = the client's standard 6-week RV extension window (0 = no restriction).
const RV_EXTENSION_WINDOW_WEEKS_DEFAULT = 6;
// Unset = upcoming renewals are RVs / contracts ending within the next 3 months.
const RV_UPCOMING_RENEWAL_MONTHS_DEFAULT = 3;
// Unset = batch entry limit default is 10.
const BATCH_ENTRY_LIMIT_DEFAULT = 10;

export class ConfigRepository {
  async getByKey(key: string, tx?: any) {
    const db = tx || prisma;
    return db.systemConfig.findUnique({ where: { key } });
  }

  async upsertValue(key: string, value: string, tx?: any) {
    const db = tx || prisma;
    return db.systemConfig.upsert({
      where: { key },
      update: { value },
      create: { key, value },
    });
  }

  /**
   * Atomically increments a numeric config value and returns the new value.
   * If the key doesn't exist yet, it's created starting at `defaultStart`.
   * Single INSERT ... ON CONFLICT statement — Postgres's own row lock on the
   * conflicting key serializes concurrent callers, no app-level transaction needed.
   */
  async incrementNumeric(key: string, defaultStart: string, tx?: any): Promise<string> {
    const db = tx || prisma;
    const rows = await db.$queryRaw<{ value: string }[]>`
      INSERT INTO "SystemConfig" (id, key, value, "updatedAt")
      VALUES (${randomUUID()}, ${key}, ${defaultStart}, now())
      ON CONFLICT (key) DO UPDATE
        SET value = ((("SystemConfig".value)::integer + 1))::text,
            "updatedAt" = now()
      RETURNING value;
    `;
    return rows[0].value;
  }

  /** Shared sequence used whenever a request letter is generated (candidate or employee). */
  async getNextRequestNo(tx?: any): Promise<string> {
    return this.incrementNumeric(ConfigKey.REQUEST_NUMBER, REQUEST_NUMBER_DEFAULT_START, tx);
  }

  /** Sequence counter used when generating PCEC batches. */
  async getNextPcecBatchNo(tx?: any): Promise<number> {
    const db = tx || prisma;
    const config = await db.systemConfig.findUnique({
      where: { key: ConfigKey.PCEC_BATCH_NUMBER },
    });

    if (config) {
      const nextVal = await this.incrementNumeric(ConfigKey.PCEC_BATCH_NUMBER, config.value, tx);
      return parseInt(nextVal, 10);
    }

    const lastSeq = await this.getLastPcecBatchSeq(tx);
    const startVal = String(lastSeq + 1);
    const nextVal = await this.incrementNumeric(ConfigKey.PCEC_BATCH_NUMBER, startVal, tx);
    return parseInt(nextVal, 10);
  }

  /** Inspects the latest batch in PcecRequestBatch (excluding dependant) to determine the last sequence number. */
  async getLastPcecBatchSeq(tx?: any): Promise<number> {
    const db = tx || prisma;
    const lastBatch = await db.pcecRequestBatch.findFirst({
      where: { batchType: { not: "DEPENDANT" } },
      orderBy: { createdAt: "desc" },
      select: { requestNo: true },
    });

    if (lastBatch?.requestNo) {
      const parts = lastBatch.requestNo.split("/");
      if (parts.length === 3) {
        const lastMainSeq = parseInt(parts[1].replace("B", ""), 10);
        if (!isNaN(lastMainSeq)) return lastMainSeq;
      }
    }
    return 0;
  }

  /** Returns formatted PCEC batch request number (e.g. PCBPO/B001/001). */
  async getNextPcecRequestNo(tx?: any): Promise<string> {
    const batchNo = await this.getNextPcecBatchNo(tx);
    const mainSeqStr = `B${String(batchNo).padStart(3, "0")}`;
    return `PCBPO/${mainSeqStr}/001`;
  }

  /** Sequence counter used when generating Dependant PCEC batches (does not share with Candidate/Employee PCEC batches). */
  async getNextDependantPcecBatchNo(tx?: any): Promise<number> {
    const db = tx || prisma;
    const config = await db.systemConfig.findUnique({
      where: { key: ConfigKey.DEPENDANT_PCEC_BATCH_NUMBER },
    });

    if (config) {
      const nextVal = await this.incrementNumeric(
        ConfigKey.DEPENDANT_PCEC_BATCH_NUMBER,
        config.value,
        tx,
      );
      return parseInt(nextVal, 10);
    }

    const lastSeq = await this.getLastDependantPcecBatchSeq(tx);
    const startVal = String(lastSeq + 1);
    const nextVal = await this.incrementNumeric(
      ConfigKey.DEPENDANT_PCEC_BATCH_NUMBER,
      startVal,
      tx,
    );
    return parseInt(nextVal, 10);
  }

  /** Inspects the latest batch in PcecRequestBatch where batchType is DEPENDANT to determine the last sequence number. */
  async getLastDependantPcecBatchSeq(tx?: any): Promise<number> {
    const db = tx || prisma;
    const lastBatch = await db.pcecRequestBatch.findFirst({
      where: { batchType: "DEPENDANT" },
      orderBy: { createdAt: "desc" },
      select: { requestNo: true },
    });

    if (lastBatch?.requestNo) {
      const parts = lastBatch.requestNo.split("/");
      if (parts.length === 4) {
        // PCBPO/DV/B65/001
        const lastMainSeq = parseInt(parts[2].replace("B", ""), 10);
        if (!isNaN(lastMainSeq)) return lastMainSeq;
      } else if (parts.length === 3) {
        // Fallback in case older batch was PCBPO/B.../001
        const lastMainSeq = parseInt(parts[1].replace("B", ""), 10);
        if (!isNaN(lastMainSeq)) return lastMainSeq;
      }
    }
    return 0;
  }

  /** Returns formatted Dependant PCEC batch request number (e.g. PCBPO/DV/B65/001). */
  async getNextDependantPcecRequestNo(tx?: any): Promise<string> {
    const batchNo = await this.getNextDependantPcecBatchNo(tx);
    return `PCBPO/DV/B${batchNo}/001`;
  }

  /** Sequence counter used when generating Visa Cancellation batches. */
  async getNextVisaCancellationBatchNo(tx?: any): Promise<number> {
    const db = tx || prisma;
    const config = await db.systemConfig.findUnique({
      where: { key: ConfigKey.VISA_CANCELLATION_BATCH_NUMBER },
    });

    if (config) {
      const nextVal = await this.incrementNumeric(
        ConfigKey.VISA_CANCELLATION_BATCH_NUMBER,
        config.value,
        tx,
      );
      return parseInt(nextVal, 10);
    }

    const lastSeq = await this.getLastVisaCancellationBatchSeq(tx);
    const startVal = String(lastSeq + 1);
    const nextVal = await this.incrementNumeric(
      ConfigKey.VISA_CANCELLATION_BATCH_NUMBER,
      startVal,
      tx,
    );
    return parseInt(nextVal, 10);
  }

  /** Inspects the latest batch in VisaCancellationBatch to determine the last sequence number. */
  async getLastVisaCancellationBatchSeq(tx?: any): Promise<number> {
    const db = tx || prisma;
    const lastBatch = await db.visaCancellationBatch.findFirst({
      orderBy: { createdAt: "desc" },
      select: { batchNumber: true },
    });

    if (lastBatch?.batchNumber) {
      const match = lastBatch.batchNumber.match(/BATCH\/(\d+)/);
      if (match) {
        const lastSeq = parseInt(match[1], 10);
        if (!isNaN(lastSeq)) return lastSeq;
      }
    }
    return 0;
  }

  /** Returns formatted Visa Cancellation batch number (e.g. PCBPO/CANCELLATION/BATCH/005). */
  async getNextVisaCancellationBatchNumber(tx?: any): Promise<string> {
    const batchNo = await this.getNextVisaCancellationBatchNo(tx);
    return `PCBPO/CANCELLATION/BATCH/${String(batchNo).padStart(3, "0")}`;
  }

  /** Weeks before RV expiry that an RV extension can be requested; 0 = no restriction. */
  async getRvExtensionWindowWeeks(): Promise<number> {
    const config = await this.getByKey(ConfigKey.RV_EXTENSION_WINDOW_WEEKS);
    const weeks = config ? Number(config.value) : NaN;
    return Number.isInteger(weeks) && weeks >= 0 ? weeks : RV_EXTENSION_WINDOW_WEEKS_DEFAULT;
  }

  /** Months ahead an RV or contract end counts as an upcoming renewal (min 1). */
  async getRvUpcomingRenewalMonths(): Promise<number> {
    const config = await this.getByKey(ConfigKey.RV_UPCOMING_RENEWAL_MONTHS);
    const months = config ? Number(config.value) : NaN;
    return Number.isInteger(months) && months >= 1 ? months : RV_UPCOMING_RENEWAL_MONTHS_DEFAULT;
  }

  /** Minimum passport validity in months per visa length (1-4 years), defaults when unset. */
  async getPassportValidityRules(): Promise<Record<1 | 2 | 3 | 4, number>> {
    const rows = await prisma.systemConfig.findMany({
      where: { key: { in: Object.values(PASSPORT_VALIDITY_KEYS) } },
    });
    const byKey = new Map(rows.map((r) => [r.key, Number(r.value)]));
    const rules = { ...PASSPORT_VALIDITY_MONTHS_DEFAULTS };
    for (const years of [1, 2, 3, 4] as const) {
      const months = byKey.get(PASSPORT_VALIDITY_KEYS[years]);
      if (months !== undefined && Number.isInteger(months) && months >= 1) rules[years] = months;
    }
    return rules;
  }
  /** Batch entry limit (max entries per batch, e.g. DIE and LE batches). Default 10. */
  async getBatchEntryLimit(): Promise<number> {
    const config = await this.getByKey(ConfigKey.BATCH_ENTRY_LIMIT);
    if (!config || !config.value) return BATCH_ENTRY_LIMIT_DEFAULT;
    const parsed = parseInt(config.value, 10);
    return isNaN(parsed) || parsed < 1 ? BATCH_ENTRY_LIMIT_DEFAULT : parsed;
  }
}
