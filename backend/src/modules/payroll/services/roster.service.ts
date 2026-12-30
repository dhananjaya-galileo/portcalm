import { BaseService } from "../../../core/BaseService";
import ErrorHandler from "../../../middlewares/errorHandler.middleware";
import { PayrollRepository } from "../repositories/payroll.repository";
import { UpsertRosterInput } from "../dtos/payroll.dto";

export class RosterService extends BaseService {
  private repository = new PayrollRepository();

  async upsertRoster(subdivisionCode: string, input: UpsertRosterInput, userId: string) {
    const existing = await this.repository.findRosterBySubdivision(subdivisionCode);

    return this.repository.upsertRoster(subdivisionCode, {
      shiftStartTime: input.shiftStartTime,
      shiftEndTime: input.shiftEndTime,
      workingDays: input.workingDays,
      phTreatment: input.phTreatment,
      brandName: input.brandName,
      logoUrl: input.logoUrl,
      createdBy: existing ? existing.createdBy : userId,
      updatedBy: existing ? userId : undefined,
    });
  }

  async getRosterBySubdivision(subdivisionCode: string) {
    const roster = await this.repository.findRosterBySubdivision(subdivisionCode);
    if (!roster)
      throw new ErrorHandler(`No roster configured for subdivision ${subdivisionCode}`, 404);
    return roster;
  }
}
