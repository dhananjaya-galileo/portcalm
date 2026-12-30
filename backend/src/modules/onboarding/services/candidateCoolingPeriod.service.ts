import { Prisma } from "../../../../prisma/generated/prisma/client";
import { BaseService } from "../../../core/BaseService";
import { HTTP_STATUS } from "../../../utils/errorCodes";
import { CandidateCoolingPeriodRepository } from "../repositories/candidateCoolingPeriod.repository";

export class CandidateCoolingPeriodService extends BaseService {
  private coolingPeriodRepository = new CandidateCoolingPeriodRepository();

  /* -------------------------------------------------------------------------- */
  /*                                CREATE                                      */
  /* -------------------------------------------------------------------------- */

  async createCoolingPeriod(data: {
    candidateId?: string;
    email?: string;
    phoneNumber?: string;
    nicOrPassport?: string;
    isPassport?: boolean;
    blockedReason?: string;
    blockedUntil?: Date;
    divisionCode?: string;
    subdivisionCode?: string;
  }) {
    const blockedAt = new Date();
    const blockedUntil =
      data.blockedUntil ??
      new Date(blockedAt.getTime() + 6 * 30 * 24 * 60 * 60 * 1000); // 6 months

    const createData: Prisma.CandidateCoolingPeriodCreateInput = {
      email: data.email,
      phoneNumber: data.phoneNumber,
      nicOrPassport: data.nicOrPassport,
      isPassport: data.isPassport ?? false,
      blockedReason: data.blockedReason,
      blockedAt,
      blockedUntil,
      divisionCode: data.divisionCode,
      subDivisonCode: data.subdivisionCode,
      ...(data.candidateId && {
        candidate: { connect: { id: data.candidateId } },
      }),
    };

    return this.coolingPeriodRepository.create(createData);
  }

  /* -------------------------------------------------------------------------- */
  /*                                READ                                        */
  /* -------------------------------------------------------------------------- */

  async getCoolingPeriodById(id: string) {
    const record = await this.coolingPeriodRepository.findById(id);
    return this.ensureExists(record, "not joined record not found", HTTP_STATUS.NOT_FOUND);
  }

  async getCoolingPeriodsByCandidateId(candidateId: string) {
    return this.coolingPeriodRepository.findByCandidateId(candidateId);
  }

  async getAll(filters?: {
    candidateId?: string;
    email?: string;
    nicOrPassport?: string;
    activeOnly?: boolean;
    divisionCodes?: string[];
    subdivisionCodes?: string[];
  }) {
    return this.coolingPeriodRepository.findAll(filters);
  }

  async checkCandidateIsBlocked(params: {
    email?: string;
    phoneNumber?: string;
    nicOrPassport?: string;
  }): Promise<{ isBlocked: boolean; record: any | null }> {
    let record = null;

    if (params.email) {
      record = await this.coolingPeriodRepository.findActiveByEmail(params.email);
    }

    if (!record && params.phoneNumber) {
      record = await this.coolingPeriodRepository.findActiveByPhone(params.phoneNumber);
    }

    if (!record && params.nicOrPassport) {
      record = await this.coolingPeriodRepository.findActiveByNicOrPassport(params.nicOrPassport);
    }

    return { isBlocked: !!record, record };
  }

  /* -------------------------------------------------------------------------- */
  /*                                UPDATE                                      */
  /* -------------------------------------------------------------------------- */

  async updateCoolingPeriod(
    id: string,
    data: Prisma.CandidateCoolingPeriodUpdateInput,
  ) {
    await this.getCoolingPeriodById(id);
    return this.coolingPeriodRepository.update(id, data);
  }

  /* -------------------------------------------------------------------------- */
  /*                                DELETE                                      */
  /* -------------------------------------------------------------------------- */

  async deleteCoolingPeriod(id: string) {
    await this.getCoolingPeriodById(id);
    return this.coolingPeriodRepository.delete(id);
  }
}
