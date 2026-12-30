import { RuleStatus } from "../../../../prisma/generated/prisma/client";
import { BaseService } from "../../../core/BaseService";
import ErrorHandler from "../../../middlewares/errorHandler.middleware";
import { PayrollRepository } from "../repositories/payroll.repository";
import { CreateDivisionRuleInput } from "../dtos/payroll.dto";

export class DivisionRuleService extends BaseService {
  private repository = new PayrollRepository();

  async createRule(input: CreateDivisionRuleInput, createdBy: string) {
    const version = await this.repository.getNextRuleVersion();

    return this.executeInTransaction(async (tx) => {
      const rule = await this.repository.createDivisionRule(
        {
          version,
          status: RuleStatus.ACTIVE,
          effectiveDate: new Date(input.effectiveDate),
          otMultiplier: input.otMultiplier,
          doubleOtMultiplier: input.doubleOtMultiplier,
          phMultiplier: input.phMultiplier,
          edpMultiplier: input.edpMultiplier,
          mercantileMultiplier: input.mercantileMultiplier,
          poyaMultiplier: input.poyaMultiplier,
          offDayMultiplier: input.offDayMultiplier,
          workingDaysPerMonth: input.workingDaysPerMonth,
          workingHoursPerMonth: input.workingHoursPerMonth,
          gracePeriodMinutes: input.gracePeriodMinutes,
          lateDeductionMode: input.lateDeductionMode,
          lateDeductionValue: input.lateDeductionValue,
          earlyDeductionMode: input.earlyDeductionMode,
          earlyDeductionValue: input.earlyDeductionValue,
          epfEmployeeRate: input.epfEmployeeRate,
          epfEmployerRate: input.epfEmployerRate,
          etfEmployerRate: input.etfEmployerRate,
          roundingMode: input.roundingMode,
          createdBy,
        },
        tx,
      );

      await this.repository.supersedePreviousActiveRule(rule.id, tx);

      return rule;
    }, "createRule");
  }

  async getAllRules(params?: { page?: number; limit?: number }) {
    const page = Math.max(1, params?.page ?? 1);
    const limit = Math.min(100, Math.max(5, params?.limit ?? 10));
    const skip = (page - 1) * limit;
    const [items, total] = await Promise.all([
      this.repository.findAllRules({ skip, take: limit }),
      this.repository.countRules(),
    ]);
    return { items, total, page, limit };
  }

  async getRuleById(id: string) {
    const rule = await this.repository.findDivisionRuleById(id);
    if (!rule) throw new ErrorHandler("Rule not found", 404);
    return rule;
  }

  async getActiveRule() {
    const now = new Date();
    const rule = await this.repository.findActiveRule(now);
    if (!rule) throw new ErrorHandler("No active payroll rule found", 404);
    return rule;
  }
}
