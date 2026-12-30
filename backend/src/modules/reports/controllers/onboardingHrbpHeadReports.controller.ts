import { Request, Response } from "express";
import { BaseController } from "../../../core/BaseController";
import { UserRequest } from "../../../types/express";
import { OnboardingHrbpHeadReportsService } from "../services/onboardingHrbpHeadReports.service";
import { parseReportRequest } from "../utils/parseReportFilters";

export class OnboardingHrbpHeadReportsController extends BaseController {
  private service = new OnboardingHrbpHeadReportsService();

  getTotalEmployeesReport = async (req: Request, res: Response) => {
    const { id: userId } = (req as UserRequest).user;
    const result = await this.service.getTotalEmployeesReport(
      userId,
      parseReportRequest(req.query as Record<string, unknown>),
    );
    return this.sendSuccess(res, result, "Total employees report fetched successfully");
  };

  getDivisionEmployeesReport = async (req: Request, res: Response) => {
    const { id: userId } = (req as UserRequest).user;
    const result = await this.service.getDivisionEmployeesReport(
      userId,
      parseReportRequest(req.query as Record<string, unknown>),
    );
    return this.sendSuccess(res, result, "Division-wise employees report fetched successfully");
  };

  getTotalVisaStampedReport = async (req: Request, res: Response) => {
    const { id: userId } = (req as UserRequest).user;
    const result = await this.service.getTotalVisaStampedReport(
      userId,
      parseReportRequest(req.query as Record<string, unknown>),
    );
    return this.sendSuccess(res, result, "Total visa stamped report fetched successfully");
  };

  getDivisionVisaStampedReport = async (req: Request, res: Response) => {
    const { id: userId } = (req as UserRequest).user;
    const result = await this.service.getDivisionVisaStampedReport(
      userId,
      parseReportRequest(req.query as Record<string, unknown>),
    );
    return this.sendSuccess(res, result, "Division-wise visa stamped report fetched successfully");
  };

  getTotalLandingEndorsementIssuedReport = async (req: Request, res: Response) => {
    const { id: userId } = (req as UserRequest).user;
    const result = await this.service.getTotalLandingEndorsementIssuedReport(
      userId,
      parseReportRequest(req.query as Record<string, unknown>),
    );
    return this.sendSuccess(res, result, "Total landing endorsement issued report fetched successfully");
  };

  getDivisionLandingEndorsementIssuedReport = async (req: Request, res: Response) => {
    const { id: userId } = (req as UserRequest).user;
    const result = await this.service.getDivisionLandingEndorsementIssuedReport(
      userId,
      parseReportRequest(req.query as Record<string, unknown>),
    );
    return this.sendSuccess(res, result, "Division-wise landing endorsement issued report fetched successfully");
  };

  getTotalApprovedEmployeesReport = async (req: Request, res: Response) => {
    const { id: userId } = (req as UserRequest).user;
    const result = await this.service.getTotalApprovedEmployeesReport(
      userId,
      parseReportRequest(req.query as Record<string, unknown>),
    );
    return this.sendSuccess(res, result, "Total approved employee report fetched successfully");
  };

  getDivisionApprovedEmployeesReport = async (req: Request, res: Response) => {
    const { id: userId } = (req as UserRequest).user;
    const result = await this.service.getDivisionApprovedEmployeesReport(
      userId,
      parseReportRequest(req.query as Record<string, unknown>),
    );
    return this.sendSuccess(res, result, "Division-wise approved employee report fetched successfully");
  };

  getMonthWiseVisaStampedReport = async (req: Request, res: Response) => {
    const { id: userId } = (req as UserRequest).user;
    const result = await this.service.getMonthWiseVisaStampedReport(
      userId,
      parseReportRequest(req.query as Record<string, unknown>),
    );
    return this.sendSuccess(res, result, "Month-wise visa stamped report fetched successfully");
  };

  getTotalLandingEndorsementExpiredReport = async (req: Request, res: Response) => {
    const { id: userId } = (req as UserRequest).user;
    const result = await this.service.getTotalLandingEndorsementExpiredReport(
      userId,
      parseReportRequest(req.query as Record<string, unknown>),
    );
    return this.sendSuccess(res, result, "Total landing endorsement expired report fetched successfully");
  };

  getMonthWiseLandingEndorsementExpiredReport = async (req: Request, res: Response) => {
    const { id: userId } = (req as UserRequest).user;
    const result = await this.service.getMonthWiseLandingEndorsementExpiredReport(
      userId,
      parseReportRequest(req.query as Record<string, unknown>),
    );
    return this.sendSuccess(res, result, "Month-wise landing endorsement expired report fetched successfully");
  };

  getLandingEndorsementReissuedReport = async (req: Request, res: Response) => {
    const { id: userId } = (req as UserRequest).user;
    const result = await this.service.getLandingEndorsementReissuedReport(
      userId,
      parseReportRequest(req.query as Record<string, unknown>),
    );
    return this.sendSuccess(res, result, "Landing endorsement re-issued report fetched successfully");
  };

  getDivisionLandingEndorsementReissuedReport = async (req: Request, res: Response) => {
    const { id: userId } = (req as UserRequest).user;
    const result = await this.service.getDivisionLandingEndorsementReissuedReport(
      userId,
      parseReportRequest(req.query as Record<string, unknown>),
    );
    return this.sendSuccess(res, result, "Division-wise landing endorsement re-issued report fetched successfully");
  };

  getDivisionOfferLetterIssuedReport = async (req: Request, res: Response) => {
    const { id: userId } = (req as UserRequest).user;
    const result = await this.service.getDivisionOfferLetterIssuedReport(
      userId,
      parseReportRequest(req.query as Record<string, unknown>),
    );
    return this.sendSuccess(
      res,
      result,
      "Division-wise offer letter issued report fetched successfully",
    );
  };

  getDivisionOfferLetterAcceptedReport = async (req: Request, res: Response) => {
    const { id: userId } = (req as UserRequest).user;
    const result = await this.service.getDivisionOfferLetterAcceptedReport(
      userId,
      parseReportRequest(req.query as Record<string, unknown>),
    );
    return this.sendSuccess(
      res,
      result,
      "Division-wise offer letter accepted report fetched successfully",
    );
  };

  getGenderWiseReport = async (req: Request, res: Response) => {
    const { id: userId } = (req as UserRequest).user;
    const result = await this.service.getGenderWiseReport(
      userId,
      parseReportRequest(req.query as Record<string, unknown>),
    );
    return this.sendSuccess(res, result, "Gender-wise report fetched successfully");
  };

  getNationalityWiseReport = async (req: Request, res: Response) => {
    const { id: userId } = (req as UserRequest).user;
    const result = await this.service.getNationalityWiseReport(
      userId,
      parseReportRequest(req.query as Record<string, unknown>),
    );
    return this.sendSuccess(res, result, "Nationality-wise report fetched successfully");
  };

  getAgeWiseReport = async (req: Request, res: Response) => {
    const { id: userId } = (req as UserRequest).user;
    const result = await this.service.getAgeWiseReport(
      userId,
      parseReportRequest(req.query as Record<string, unknown>),
    );
    return this.sendSuccess(res, result, "Age-wise report fetched successfully");
  };

  getResignationWiseReport = async (req: Request, res: Response) => {
    const { id: userId } = (req as UserRequest).user;
    const result = await this.service.getResignationWiseReport(
      userId,
      parseReportRequest(req.query as Record<string, unknown>),
    );
    return this.sendSuccess(res, result, "Resignation-wise report fetched successfully");
  };

  getContractIssuedReport = async (req: Request, res: Response) => {
    const { id: userId } = (req as UserRequest).user;
    const result = await this.service.getContractIssuedReport(
      userId,
      parseReportRequest(req.query as Record<string, unknown>),
    );
    return this.sendSuccess(res, result, "Contract issued report fetched successfully");
  };

  getContractRenewalIssuedReport = async (req: Request, res: Response) => {
    const { id: userId } = (req as UserRequest).user;
    const result = await this.service.getContractRenewalIssuedReport(
      userId,
      parseReportRequest(req.query as Record<string, unknown>),
    );
    return this.sendSuccess(res, result, "Contract renewal issued report fetched successfully");
  };

  getAuditLogTurnaroundReport = async (req: Request, res: Response) => {
    const { id: userId } = (req as UserRequest).user;
    const result = await this.service.getAuditLogTurnaroundReport(
      userId,
      parseReportRequest(req.query as Record<string, unknown>),
    );
    return this.sendSuccess(res, result, "Audit log turnaround report fetched successfully");
  };

  getReportsSummary = async (req: Request, res: Response) => {
    const { id: userId } = (req as UserRequest).user;
    const parsed = parseReportRequest(req.query as Record<string, unknown>);
    const result = await this.service.getReportsSummary(userId, {
      from: parsed.from,
      to: parsed.to,
      month: parsed.month,
    });
    return this.sendSuccess(res, result, "Reports summary fetched successfully");
  };
}
