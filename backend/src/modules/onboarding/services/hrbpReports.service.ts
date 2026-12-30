import { BaseService } from "../../../core/BaseService";
import { HrbpReportScopeRepository } from "../repositories/hrbpReportScope.repository";

/**
 * HRBP / HRBP Head dashboard reports.
 *
 * The reports themselves reuse the Client Service report services unchanged:
 * the HRBP report routes run under `allDivisionsReportScope`, so those
 * services see every active division. This service only adds what is
 * HRBP-specific, starting with which sub-divisions are the caller's own
 * (editable) and which are view-only.
 */
export class HrbpReportsService extends BaseService {
  private scopeRepo = new HrbpReportScopeRepository();

  /** Every active sub-division, flagged with whether it is assigned to the caller. */
  async getScope(userId: string) {
    const [assigned, all] = await Promise.all([
      this.scopeRepo.getAssignedSubDivisions(userId),
      this.scopeRepo.getAllActiveSubDivisions(),
    ]);
    const assignedIds = new Set(assigned.map((s) => s.id));

    return all.map((s) => ({
      subDivisionId: s.id,
      subDivisionCode: s.lobCode,
      subDivisionName: s.lobName,
      divisionId: s.division.id,
      divisionCode: s.division.productCode,
      divisionName: s.division.companyName,
      isAssigned: assignedIds.has(s.id),
    }));
  }
}
