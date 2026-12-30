import { Request, Response } from "express";
import { BaseController } from "../../../core/BaseController";
import { UserRequest } from "../../../types/express";
import { RehireComplianceService } from "../services/rehireCompliance.service";

export class RehireComplianceController extends BaseController {
  private service = new RehireComplianceService();

  // === Previous Division Head ===

  getPreviousDivisionHeadPendingApprovals = async (req: Request, res: Response) => {
    const { id: userId } = (req as UserRequest).user;
    const tab = (req.query.tab as "pending" | "approved" | "rejected") || "pending";
    const result = await this.service.getPreviousDivisionHeadPendingApprovals(userId, tab);
    return this.sendSuccess(res, result, "Previous Division Head approvals fetched successfully");
  };

  getPreviousDivisionHeadCandidateDetail = async (req: Request, res: Response) => {
    const { candidateId } = req.params;
    const result = await this.service.getPreviousDivisionHeadCandidateDetail(candidateId);
    return this.sendSuccess(res, result, "Candidate detail fetched successfully");
  };

  approvePreviousDivisionHead = async (req: Request, res: Response) => {
    const approvedBy = (req as UserRequest).user;
    const { candidateId } = req.params;
    const { comment } = req.body;
    const result = await this.service.approvePreviousDivisionHead(candidateId, approvedBy, comment);
    return this.sendSuccess(res, result, "Candidate approved by Previous Division Head");
  };

  rejectPreviousDivisionHead = async (req: Request, res: Response) => {
    const rejectedBy = (req as UserRequest).user;
    const { candidateId } = req.params;
    const { comment } = req.body;
    const result = await this.service.rejectPreviousDivisionHead(candidateId, rejectedBy, comment);
    return this.sendSuccess(res, result, "Candidate rejected by Previous Division Head");
  };

  // === Reopen chain ===

  getReopenEligibleCandidates = async (req: Request, res: Response) => {
    const { id, role } = (req as UserRequest).user;
    const result = await this.service.getReopenEligibleCandidates({ id, role });
    return this.sendSuccess(res, result, "Reopen-eligible candidates fetched successfully");
  };

  initiateReopen = async (req: Request, res: Response) => {
    const actedBy = (req as UserRequest).user;
    const { candidateId } = req.params;
    const result = await this.service.initiateReopen(candidateId, actedBy);
    return this.sendSuccess(res, result, "Rehire request reopened successfully");
  };

  getReopenHistory = async (req: Request, res: Response) => {
    const { id, role } = (req as UserRequest).user;
    const result = await this.service.getReopenHistoryCandidates({ id, role });
    return this.sendSuccess(res, result, "Reopen history fetched successfully");
  };

  getReopenPendingApprovals = async (req: Request, res: Response) => {
    const { role } = (req as UserRequest).user;
    const tab = (req.query.tab as "pending" | "approved" | "rejected") || "pending";
    const result = await this.service.getReopenPendingApprovals(role, tab);
    return this.sendSuccess(res, result, "Reopen approvals fetched successfully");
  };

  getReopenCandidateDetail = async (req: Request, res: Response) => {
    const { candidateId } = req.params;
    const result = await this.service.getReopenCandidateDetail(candidateId);
    return this.sendSuccess(res, result, "Candidate detail fetched successfully");
  };

  getReopenCandidateWorkflow = async (req: Request, res: Response) => {
    const { candidateId } = req.params;
    const result = await this.service.getReopenCandidateWorkflow(candidateId);
    return this.sendSuccess(res, result, "Candidate workflow fetched successfully");
  };

  approveReopenStage = async (req: Request, res: Response) => {
    const approvedBy = (req as UserRequest).user;
    const { candidateId } = req.params;
    const { comment } = req.body;
    const result = await this.service.approveReopenStage(candidateId, approvedBy, comment);
    return this.sendSuccess(res, result, "Reopen stage approved successfully");
  };

  rejectReopenStage = async (req: Request, res: Response) => {
    const rejectedBy = (req as UserRequest).user;
    const { candidateId } = req.params;
    const { comment } = req.body;
    const result = await this.service.rejectReopenStage(candidateId, rejectedBy, comment);
    return this.sendSuccess(res, result, "Reopen stage rejected successfully");
  };

  // === Exemption requests ===

  requestExemption = async (req: Request, res: Response) => {
    const { id: requestedBy } = (req as UserRequest).user;
    const { employeeId, exemptionType, reason } = req.body;
    const result = await this.service.requestExemption(employeeId, exemptionType, reason, requestedBy);
    return this.sendSuccess(res, result, "Exemption request submitted successfully", 201);
  };

  listExemptionRequests = async (req: Request, res: Response) => {
    const { role } = (req as UserRequest).user;
    const result = await this.service.listExemptionRequestsForRole(role);
    return this.sendSuccess(res, result, "Exemption requests fetched successfully");
  };

  approveExemptionStage = async (req: Request, res: Response) => {
    const approvedBy = (req as UserRequest).user;
    const { id } = req.params;
    const { comment } = req.body;
    const result = await this.service.approveExemptionStage(id, approvedBy, comment);
    return this.sendSuccess(res, result, "Exemption stage approved successfully");
  };

  rejectExemptionStage = async (req: Request, res: Response) => {
    const rejectedBy = (req as UserRequest).user;
    const { id } = req.params;
    const { comment } = req.body;
    const result = await this.service.rejectExemptionStage(id, rejectedBy, comment);
    return this.sendSuccess(res, result, "Exemption stage rejected successfully");
  };

  // === Exemption approval flow config (Super Admin) ===

  getExemptionFlowSteps = async (_req: Request, res: Response) => {
    const result = await this.service.getExemptionFlowSteps();
    return this.sendSuccess(res, result, "Exemption approval flow fetched successfully");
  };

  replaceExemptionFlow = async (req: Request, res: Response) => {
    const { steps } = req.body;
    const result = await this.service.replaceExemptionFlow(steps);
    return this.sendSuccess(res, result, "Exemption approval flow saved successfully");
  };

  createExemptionFlowStep = async (req: Request, res: Response) => {
    const result = await this.service.createExemptionFlowStep(req.body);
    return this.sendSuccess(res, result, "Exemption flow step created successfully", 201);
  };

  updateExemptionFlowStep = async (req: Request, res: Response) => {
    const { id } = req.params;
    const result = await this.service.updateExemptionFlowStep(id, req.body);
    return this.sendSuccess(res, result, "Exemption flow step updated successfully");
  };

  deleteExemptionFlowStep = async (req: Request, res: Response) => {
    const { id } = req.params;
    await this.service.deleteExemptionFlowStep(id);
    return this.sendSuccess(res, null, "Exemption flow step deleted successfully");
  };

  // === Full history (GM-HR / GM / HR_MANAGER only) ===

  getFullRehireHistoryForEmployee = async (req: Request, res: Response) => {
    const { employeeId } = req.params;
    const result = await this.service.getFullRehireHistoryForEmployee(employeeId);
    return this.sendSuccess(res, result, "Rehire history fetched successfully");
  };
}
