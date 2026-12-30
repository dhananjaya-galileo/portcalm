import { prisma } from "../../../lib/prisma";
import { RvBillingDateFieldKey } from "../config/rvBillingDateFields.config";

export class SubDivisionRvBillingConfigRepository {
  // One row per subdivision, resolved as of a given period's end date.
  // Called once per billing run — never per entity.
  async findEffectiveForPeriod(
    subdivisionCodes: string[],
    asOfDate: Date,
  ): Promise<Map<string, RvBillingDateFieldKey>> {
    if (subdivisionCodes.length === 0) return new Map();

    const rows = await prisma.subDivisionRvBillingConfig.findMany({
      where: {
        subdivisionCode: { in: subdivisionCodes },
        effectiveFrom: { lte: asOfDate },
        OR: [{ effectiveTo: null }, { effectiveTo: { gt: asOfDate } }],
      },
    });

    return new Map(rows.map((r) => [r.subdivisionCode, r.rvBillingDateField as RvBillingDateFieldKey]));
  }

  async getHistory(subdivisionCode: string) {
    return prisma.subDivisionRvBillingConfig.findMany({
      where: { subdivisionCode },
      orderBy: { effectiveFrom: "desc" },
    });
  }

  async findCurrent(subdivisionCode: string) {
    return prisma.subDivisionRvBillingConfig.findFirst({
      where: { subdivisionCode, effectiveTo: null },
    });
  }

  // Closes the currently-open row (if any) and opens a new one, atomically.
  async setEffectiveFrom(
    subdivisionCode: string,
    rvBillingDateField: RvBillingDateFieldKey,
    effectiveFrom: Date,
    changedBy: string | null,
  ) {
    return prisma.$transaction(async (tx) => {
      await tx.subDivisionRvBillingConfig.updateMany({
        where: { subdivisionCode, effectiveTo: null },
        data: { effectiveTo: effectiveFrom },
      });

      return tx.subDivisionRvBillingConfig.create({
        data: { subdivisionCode, rvBillingDateField, effectiveFrom, changedBy },
      });
    });
  }
}
