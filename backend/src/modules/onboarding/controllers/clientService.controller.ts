import { Request, Response } from "express";
import { BaseController } from "../../../core/BaseController";
import { UserRequest } from "../../../types/express";
import { sendHrMasterExcel } from "../utils/hrMasterExportQuery.utils";
import { ClientServiceService } from "../services/clientService.service";
import { ClientServiceOtherRequestsService } from "../services/clientServiceOtherRequests.service";
import { OtherRequestTab } from "../utils/otherRequestsReport";
import { ClientServiceDivisionLevelService } from "../services/clientServiceDivisionLevel.service";
import { DivisionLevelTab } from "../utils/divisionLevelReport";
import { ClientServiceAgingService } from "../services/clientServiceAging.service";
import {
  ClientServiceAgingQuery,
  ClientServiceCancellationsQuery,
  ClientServiceCandidatesQuery,
  ClientServiceDashboardQuery,
  ClientServiceEmployeesQuery,
  ClientServiceDivisionLevelQuery,
  ClientServiceHealthChecksQuery,
  ClientServiceOtherRequestsQuery,
  ClientServicePoliceClearanceQuery,
  ClientServiceRenewalsQuery,
  ClientServiceRvApplicationsQuery,
  ClientServiceVisaApplicationsQuery,
  ClientServiceVisaCancellationsQuery,
} from "../validators/clientService.schema";

export class ClientServiceController extends BaseController {
  private service = new ClientServiceService();
  private otherRequests = new ClientServiceOtherRequestsService();
  private divisionLevel = new ClientServiceDivisionLevelService();
  private aging = new ClientServiceAgingService();

  getScope = async (req: Request, res: Response) => {
    const { id: userId, role } = (req as UserRequest).user;
    const result = await this.service.getAssignedScope(userId, role);
    return this.sendSuccess(res, result, "Assigned scope fetched successfully");
  };

  getDashboardSummary = async (req: Request, res: Response) => {
    const { id: userId } = (req as UserRequest).user;
    const result = await this.service.getDashboardSummary(
      userId,
      req.query as unknown as ClientServiceDashboardQuery,
    );
    return this.sendSuccess(res, result, "Dashboard summary fetched successfully");
  };

  getNationalities = async (req: Request, res: Response) => {
    const { id: userId } = (req as UserRequest).user;
    const result = await this.service.getNationalities(userId);
    return this.sendSuccess(res, result, "Nationalities fetched successfully");
  };

  getDivisions = async (req: Request, res: Response) => {
    const { id: userId } = (req as UserRequest).user;
    const result = await this.service.getDivisions(userId);
    return this.sendSuccess(res, result, "Divisions fetched successfully");
  };

  getEmployees = async (req: Request, res: Response) => {
    const { id: userId } = (req as UserRequest).user;
    const result = await this.service.getEmployees(
      userId,
      req.query as unknown as ClientServiceEmployeesQuery,
    );
    return this.sendSuccess(res, result, "Employees fetched successfully");
  };

  getEmployeeDetails = async (req: Request, res: Response) => {
    const { id: userId } = (req as UserRequest).user;
    const result = await this.service.getEmployeeDetails(userId, req.params.id);
    return this.sendSuccess(res, result, "Employee details fetched successfully");
  };

  getCandidates = async (req: Request, res: Response) => {
    const { id: userId } = (req as UserRequest).user;
    const result = await this.service.getCandidates(
      userId,
      req.query as unknown as ClientServiceCandidatesQuery,
    );
    return this.sendSuccess(res, result, "Candidates fetched successfully");
  };

  getCandidateDetails = async (req: Request, res: Response) => {
    const { id: userId } = (req as UserRequest).user;
    const result = await this.service.getCandidateDetails(userId, req.params.id);
    return this.sendSuccess(res, result, "Candidate details fetched successfully");
  };

  getPoliceClearanceReport = async (req: Request, res: Response) => {
    const { id: userId } = (req as UserRequest).user;
    const result = await this.service.getPoliceClearanceReport(
      userId,
      req.query as unknown as ClientServicePoliceClearanceQuery,
    );
    return this.sendSuccess(res, result, "Police clearance report fetched successfully");
  };

  getVisaApplicationsReport = async (req: Request, res: Response) => {
    const { id: userId } = (req as UserRequest).user;
    const result = await this.service.getVisaApplicationsReport(
      userId,
      req.query as unknown as ClientServiceVisaApplicationsQuery,
    );
    return this.sendSuccess(res, result, "Visa applications report fetched successfully");
  };

  exportVisaApplicationsReport = async (req: Request, res: Response) => {
    const { id: userId } = (req as UserRequest).user;
    const buffer = await this.service.exportVisaApplicationsReport(
      userId,
      req.query as unknown as ClientServiceVisaApplicationsQuery,
    );
    const query = req.query as unknown as ClientServiceVisaApplicationsQuery;
    return sendReportFile(res, buffer, "new_visa_applications", query.format);
  };

  getHealthChecksReport = async (req: Request, res: Response) => {
    const { id: userId } = (req as UserRequest).user;
    const result = await this.service.getHealthChecksReport(
      userId,
      req.query as unknown as ClientServiceHealthChecksQuery,
    );
    return this.sendSuccess(res, result, "Health checks report fetched successfully");
  };

  exportHealthChecksReport = async (req: Request, res: Response) => {
    const { id: userId } = (req as UserRequest).user;
    const query = req.query as unknown as ClientServiceHealthChecksQuery;
    const buffer = await this.service.exportHealthChecksReport(userId, query);
    const filename = `health_checks_${new Date().toISOString().slice(0, 10)}`;
    if (query.format === "pdf") {
      res.setHeader("Content-Type", "application/pdf");
      res.setHeader("Content-Disposition", `attachment; filename="${filename}.pdf"`);
      return res.send(buffer);
    }
    return sendHrMasterExcel(res, buffer, `${filename}.xlsx`);
  };

  getRvApplicationsReport = async (req: Request, res: Response) => {
    const { id: userId } = (req as UserRequest).user;
    const result = await this.service.getRvApplicationsReport(
      userId,
      req.query as unknown as ClientServiceRvApplicationsQuery,
    );
    return this.sendSuccess(res, result, "RV applications report fetched successfully");
  };

  exportRvApplicationsReport = async (req: Request, res: Response) => {
    const { id: userId } = (req as UserRequest).user;
    const query = req.query as unknown as ClientServiceRvApplicationsQuery;
    const buffer = await this.service.exportRvApplicationsReport(userId, query);
    const filename = `rv_applications_${new Date().toISOString().slice(0, 10)}`;
    if (query.format === "pdf") {
      res.setHeader("Content-Type", "application/pdf");
      res.setHeader("Content-Disposition", `attachment; filename="${filename}.pdf"`);
      return res.send(buffer);
    }
    return sendHrMasterExcel(res, buffer, `${filename}.xlsx`);
  };

  getRenewalsReport = async (req: Request, res: Response) => {
    const { id: userId } = (req as UserRequest).user;
    const result = await this.service.getRenewalsReport(
      userId,
      req.query as unknown as ClientServiceRenewalsQuery,
    );
    return this.sendSuccess(res, result, "Renewals report fetched successfully");
  };

  exportRenewalsReport = async (req: Request, res: Response) => {
    const { id: userId } = (req as UserRequest).user;
    const query = req.query as unknown as ClientServiceRenewalsQuery;
    const buffer = await this.service.exportRenewalsReport(userId, query);
    const filename = `rv_renewals_${new Date().toISOString().slice(0, 10)}`;
    if (query.format === "pdf") {
      res.setHeader("Content-Type", "application/pdf");
      res.setHeader("Content-Disposition", `attachment; filename="${filename}.pdf"`);
      return res.send(buffer);
    }
    return sendHrMasterExcel(res, buffer, `${filename}.xlsx`);
  };

  getCancellationsReport = async (req: Request, res: Response) => {
    const { id: userId } = (req as UserRequest).user;
    const result = await this.service.getCancellationsReport(
      userId,
      req.query as unknown as ClientServiceCancellationsQuery,
    );
    return this.sendSuccess(res, result, "Cancellations report fetched successfully");
  };

  exportCancellationsReport = async (req: Request, res: Response) => {
    const { id: userId } = (req as UserRequest).user;
    const query = req.query as unknown as ClientServiceCancellationsQuery;
    const buffer = await this.service.exportCancellationsReport(userId, query);
    const filename = `cancelled_rejected_${new Date().toISOString().slice(0, 10)}`;
    if (query.format === "pdf") {
      res.setHeader("Content-Type", "application/pdf");
      res.setHeader("Content-Disposition", `attachment; filename="${filename}.pdf"`);
      return res.send(buffer);
    }
    return sendHrMasterExcel(res, buffer, `${filename}.xlsx`);
  };

  getVisaCancellationsReport = async (req: Request, res: Response) => {
    const { id: userId } = (req as UserRequest).user;
    const result = await this.service.getVisaCancellationsReport(
      userId,
      req.query as unknown as ClientServiceVisaCancellationsQuery,
    );
    return this.sendSuccess(
      res,
      result,
      "Visa cancellation & LE reapply report fetched successfully",
    );
  };

  exportVisaCancellationsReport = async (req: Request, res: Response) => {
    const { id: userId } = (req as UserRequest).user;
    const query = req.query as unknown as ClientServiceVisaCancellationsQuery;
    const buffer = await this.service.exportVisaCancellationsReport(userId, query);
    const filename = `visa_cancellation_le_reapply_${new Date().toISOString().slice(0, 10)}`;
    if (query.format === "pdf") {
      res.setHeader("Content-Type", "application/pdf");
      res.setHeader("Content-Disposition", `attachment; filename="${filename}.pdf"`);
      return res.send(buffer);
    }
    return sendHrMasterExcel(res, buffer, `${filename}.xlsx`);
  };

  getOtherRequestsReport = async (req: Request, res: Response) => {
    const { id: userId } = (req as UserRequest).user;
    const result = await this.otherRequests.getReport(
      userId,
      req.params.tab as OtherRequestTab,
      req.query as unknown as ClientServiceOtherRequestsQuery,
    );
    return this.sendSuccess(res, result, "Report fetched successfully");
  };

  exportOtherRequestsReport = async (req: Request, res: Response) => {
    const { id: userId } = (req as UserRequest).user;
    const tab = req.params.tab as OtherRequestTab;
    const query = req.query as unknown as ClientServiceOtherRequestsQuery;
    const buffer = await this.otherRequests.exportReport(userId, tab, query);
    const filename = `${tab}_${new Date().toISOString().slice(0, 10)}`;
    if (query.format === "pdf") {
      res.setHeader("Content-Type", "application/pdf");
      res.setHeader("Content-Disposition", `attachment; filename="${filename}.pdf"`);
      return res.send(buffer);
    }
    return sendHrMasterExcel(res, buffer, `${filename}.xlsx`);
  };

  getDivisionLevelReport = async (req: Request, res: Response) => {
    const { id: userId } = (req as UserRequest).user;
    const result = await this.divisionLevel.getReport(
      userId,
      req.params.tab as DivisionLevelTab,
      req.query as unknown as ClientServiceDivisionLevelQuery,
    );
    return this.sendSuccess(res, result, "Report fetched successfully");
  };

  exportDivisionLevelReport = async (req: Request, res: Response) => {
    const { id: userId } = (req as UserRequest).user;
    const tab = req.params.tab as DivisionLevelTab;
    const query = req.query as unknown as ClientServiceDivisionLevelQuery;
    const buffer = await this.divisionLevel.exportReport(userId, tab, query);
    const filename = `division_${tab}_${new Date().toISOString().slice(0, 10)}`;
    if (query.format === "pdf") {
      res.setHeader("Content-Type", "application/pdf");
      res.setHeader("Content-Disposition", `attachment; filename="${filename}.pdf"`);
      return res.send(buffer);
    }
    return sendHrMasterExcel(res, buffer, `${filename}.xlsx`);
  };

  exportPoliceClearanceReport = async (req: Request, res: Response) => {
    const { id: userId } = (req as UserRequest).user;
    const buffer = await this.service.exportPoliceClearanceReport(
      userId,
      req.query as unknown as ClientServicePoliceClearanceQuery,
    );
    const query = req.query as unknown as ClientServicePoliceClearanceQuery;
    return sendReportFile(res, buffer, "missing_police_clearance", query.format);
  };

  exportEmployees = async (req: Request, res: Response) => {
    const { id: userId } = (req as UserRequest).user;
    const query = req.query as unknown as ClientServiceEmployeesQuery;
    const buffer = await this.service.exportEmployees(userId, query);
    return sendReportFile(res, buffer, "employees", query.format);
  };

  exportCandidates = async (req: Request, res: Response) => {
    const { id: userId } = (req as UserRequest).user;
    const query = req.query as unknown as ClientServiceCandidatesQuery;
    const buffer = await this.service.exportCandidates(userId, query);
    return sendReportFile(res, buffer, "candidates", query.format);
  };

  getAgingReport = async (req: Request, res: Response) => {
    const { id: userId } = (req as UserRequest).user;
    const result = await this.aging.getReport(
      userId,
      req.query as unknown as ClientServiceAgingQuery,
    );
    return this.sendSuccess(res, result, "Aging report fetched successfully");
  };

  exportAgingReport = async (req: Request, res: Response) => {
    const { id: userId } = (req as UserRequest).user;
    const query = req.query as unknown as ClientServiceAgingQuery;
    const buffer = await this.aging.exportReport(userId, query);
    return sendReportFile(res, buffer, "pending_aging", query.format);
  };
}

/** Sends a report download as PDF or Excel with a dated filename. */
function sendReportFile(res: Response, buffer: Buffer, prefix: string, format: "xlsx" | "pdf") {
  const filename = `${prefix}_${new Date().toISOString().slice(0, 10)}`;
  if (format === "pdf") {
    res.setHeader("Content-Type", "application/pdf");
    res.setHeader("Content-Disposition", `attachment; filename="${filename}.pdf"`);
    return res.send(buffer);
  }
  return sendHrMasterExcel(res, buffer, `${filename}.xlsx`);
}
