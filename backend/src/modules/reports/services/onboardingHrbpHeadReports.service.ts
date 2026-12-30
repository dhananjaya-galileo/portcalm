import { HrbpHeadService } from "../../onboarding/services/hrbpHead.service";
import { buildPaginatedReport } from "../utils/reportList";
import type { ParsedReportRequest } from "../utils/parseReportFilters";
import { toScopeFilters } from "../utils/parseReportFilters";

export class OnboardingHrbpHeadReportsService {
  private hrbpHeadService = new HrbpHeadService();

  getTotalEmployeesReport(userId: string, req?: ParsedReportRequest) {
    return buildPaginatedReport(
      () => this.hrbpHeadService.getTotalEmployeesReport(userId, toScopeFilters(req)),
      req,
    );
  }

  getDivisionEmployeesReport(userId: string, req?: ParsedReportRequest) {
    return buildPaginatedReport(
      () =>
        this.hrbpHeadService.getDivisionEmployeesReport(
          userId,
          toScopeFilters(req),
        ),
      req,
    );
  }

  getTotalVisaStampedReport(userId: string, req?: ParsedReportRequest) {
    return buildPaginatedReport(
      () =>
        this.hrbpHeadService.getTotalVisaStampedReport(userId, {
          from: req?.from,
          to: req?.to,
          ...toScopeFilters(req),
        }),
      req,
    );
  }

  getDivisionVisaStampedReport(userId: string, req?: ParsedReportRequest) {
    return buildPaginatedReport(
      () =>
        this.hrbpHeadService.getDivisionVisaStampedReport(userId, {
          from: req?.from,
          to: req?.to,
          ...toScopeFilters(req),
        }),
      req,
    );
  }

  getTotalLandingEndorsementIssuedReport(
    userId: string,
    req?: ParsedReportRequest,
  ) {
    return buildPaginatedReport(
      () =>
        this.hrbpHeadService.getTotalLandingEndorsementIssuedReport(userId, {
          from: req?.from,
          to: req?.to,
          status: req?.status,
          ...toScopeFilters(req),
        }),
      req,
    );
  }

  getDivisionLandingEndorsementIssuedReport(
    userId: string,
    req?: ParsedReportRequest,
  ) {
    return buildPaginatedReport(
      () =>
        this.hrbpHeadService.getDivisionLandingEndorsementIssuedReport(userId, {
          from: req?.from,
          to: req?.to,
          ...toScopeFilters(req),
        }),
      req,
    );
  }

  getTotalApprovedEmployeesReport(userId: string, req?: ParsedReportRequest) {
    return buildPaginatedReport(
      () =>
        this.hrbpHeadService.getTotalApprovedEmployeesReport(userId, {
          from: req?.from,
          to: req?.to,
          employmentStatus: req?.employmentStatus,
          ...toScopeFilters(req),
        }),
      req,
    );
  }

  getDivisionApprovedEmployeesReport(
    userId: string,
    req?: ParsedReportRequest,
  ) {
    return buildPaginatedReport(
      () =>
        this.hrbpHeadService.getDivisionApprovedEmployeesReport(userId, {
          ...toScopeFilters(req),
          employmentStatus: req?.employmentStatus,
        }),
      req,
    );
  }

  getMonthWiseVisaStampedReport(userId: string, req?: ParsedReportRequest) {
    return buildPaginatedReport(
      () =>
        this.hrbpHeadService.getMonthWiseVisaStampedReport(
          userId,
          req?.month,
          toScopeFilters(req),
        ),
      req,
    );
  }

  getTotalLandingEndorsementExpiredReport(
    userId: string,
    req?: ParsedReportRequest,
  ) {
    return buildPaginatedReport(
      () =>
        this.hrbpHeadService.getTotalLandingEndorsementExpiredReport(userId, {
          from: req?.from,
          to: req?.to,
          ...toScopeFilters(req),
        }),
      req,
    );
  }

  getMonthWiseLandingEndorsementExpiredReport(
    userId: string,
    req?: ParsedReportRequest,
  ) {
    return buildPaginatedReport(
      () =>
        this.hrbpHeadService.getMonthWiseLandingEndorsementExpiredReport(
          userId,
          req?.month,
          toScopeFilters(req),
        ),
      req,
    );
  }

  getLandingEndorsementReissuedReport(
    userId: string,
    req?: ParsedReportRequest,
  ) {
    return buildPaginatedReport(
      () =>
        this.hrbpHeadService.getLandingEndorsementReissuedReport(userId, {
          from: req?.from,
          to: req?.to,
          status: req?.status,
          ...toScopeFilters(req),
        }),
      req,
    );
  }

  getDivisionLandingEndorsementReissuedReport(
    userId: string,
    req?: ParsedReportRequest,
  ) {
    return buildPaginatedReport(
      () =>
        this.hrbpHeadService.getDivisionLandingEndorsementReissuedReport(userId, {
          from: req?.from,
          to: req?.to,
          ...toScopeFilters(req),
        }),
      req,
    );
  }

  getDivisionOfferLetterIssuedReport(
    userId: string,
    req?: ParsedReportRequest,
  ) {
    return buildPaginatedReport(
      () =>
        this.hrbpHeadService.getDivisionOfferLetterIssuedReport(userId, {
          from: req?.from,
          to: req?.to,
          joinedStatus: req?.joinedStatus,
          ...toScopeFilters(req),
        }),
      req,
    );
  }

  getDivisionOfferLetterAcceptedReport(
    userId: string,
    req?: ParsedReportRequest,
  ) {
    return buildPaginatedReport(
      () =>
        this.hrbpHeadService.getDivisionOfferLetterAcceptedReport(userId, {
          from: req?.from,
          to: req?.to,
          ...toScopeFilters(req),
        }),
      req,
    );
  }

  getGenderWiseReport(userId: string, req?: ParsedReportRequest) {
    return buildPaginatedReport(
      () =>
        this.hrbpHeadService.getGenderWiseReport(userId, {
          gender: req?.gender,
          ...toScopeFilters(req),
        }),
      req,
    );
  }

  getNationalityWiseReport(userId: string, req?: ParsedReportRequest) {
    return buildPaginatedReport(
      () =>
        this.hrbpHeadService.getNationalityWiseReport(userId, {
          nationality: req?.nationality,
          ...toScopeFilters(req),
        }),
      req,
    );
  }

  getAgeWiseReport(userId: string, req?: ParsedReportRequest) {
    return buildPaginatedReport(
      () =>
        this.hrbpHeadService.getAgeWiseReport(userId, {
          minAge: req?.minAge,
          maxAge: req?.maxAge,
          ...toScopeFilters(req),
        }),
      req,
    );
  }

  getResignationWiseReport(userId: string, req?: ParsedReportRequest) {
    return buildPaginatedReport(
      () =>
        this.hrbpHeadService.getResignationWiseReport(userId, {
          from: req?.from,
          to: req?.to,
          status: req?.status,
          ...toScopeFilters(req),
        }),
      req,
    );
  }

  getContractIssuedReport(userId: string, req?: ParsedReportRequest) {
    return buildPaginatedReport(
      () =>
        this.hrbpHeadService.getContractIssuedReport(userId, {
          from: req?.from,
          to: req?.to,
          contractType: req?.contractType,
          ...toScopeFilters(req),
        }),
      req,
    );
  }

  getContractRenewalIssuedReport(userId: string, req?: ParsedReportRequest) {
    return buildPaginatedReport(
      () =>
        this.hrbpHeadService.getContractRenewalIssuedReport(userId, {
          from: req?.from,
          to: req?.to,
          recommendedAction: req?.recommendedAction,
          ...toScopeFilters(req),
        }),
      req,
    );
  }

  getAuditLogTurnaroundReport(userId: string, req?: ParsedReportRequest) {
    return buildPaginatedReport(
      () =>
        this.hrbpHeadService.getAuditLogTurnaroundReport(userId, {
          division: req?.division,
          task: req?.task,
          submittedFrom: req?.submittedFrom,
          submittedTo: req?.submittedTo,
          completedFrom: req?.completedFrom,
          completedTo: req?.completedTo,
          ...toScopeFilters(req),
        }),
      req,
    );
  }

  getReportsSummary(
    userId: string,
    params?: { from?: string; to?: string; month?: string },
  ) {
    return this.hrbpHeadService.getReportsSummary(userId, params);
  }
}
