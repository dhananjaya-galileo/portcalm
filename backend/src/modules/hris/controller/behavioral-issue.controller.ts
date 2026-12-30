import { Request, Response } from "express";
import { BehavioralIssueService } from "../services/behavioral-issue.service";
import { Role } from "../../../config/roles";
import { BehavioralInitiatorRole, BehavioralIssueType, BehavioralOutcomeType } from "../../../../prisma/generated/prisma/enums";
import { prisma } from "../../../lib/prisma";

export class BehavioralIssueController {
  private service = new BehavioralIssueService();

  /** Resolve the Employee record for the logged-in user (via linked email) */
  private async resolveEmployee(userEmail: string) {
    return prisma.employee.findFirst({
      where: {
        OR: [
          { email: { equals: userEmail, mode: "insensitive" } },
          { workEmail: { equals: userEmail, mode: "insensitive" } },
        ],
        isDeleted: false,
      },
      select: { id: true },
    });
  }

  createIssue = async (req: Request, res: Response) => {
    // ... existing ... 
    const { employeeId, issueType, description, incidentDate, evidenceKeys, sopReference, explanationDays } = req.body;
    const userRole = (req as any).user.role;
    const userEmail = (req as any).user.email;

    let initiatorRole: BehavioralInitiatorRole;
    if (userRole === Role.DIVISION_HEAD) initiatorRole = BehavioralInitiatorRole.DIVISION_HEAD;
    else if (userRole === Role.DIVISION_ER) initiatorRole = BehavioralInitiatorRole.DIVISION_ER;
    else initiatorRole = BehavioralInitiatorRole.SUPERVISOR;

    let initiatorEmployee = await prisma.employee.findFirst({
      where: {
        OR: [
          { email: { equals: userEmail, mode: 'insensitive' } },
          { workEmail: { equals: userEmail, mode: 'insensitive' } }
        ],
        isDeleted: false
      }
    });

    // 🔄 Fallback for testing/admins: If the user doesn't have an employee profile, 
    // try to find any employee in their division to act as the technical initiator.
    if (!initiatorEmployee && (userRole === Role.DIVISION_ER || userRole === Role.DIVISION_HEAD)) {
      let divisionCode: string | undefined;
      const erSubDiv = await prisma.subDivisions.findFirst({
        where: { OR: [{ divisionErId: (req as any).user.id }, { divisionHeadId: (req as any).user.id }] },
        select: { division: { select: { productCode: true } } }
      });
      divisionCode = erSubDiv?.division?.productCode;

      if (divisionCode) {
        initiatorEmployee = await prisma.employee.findFirst({
          where: { divisionCode, isDeleted: false },
        });
      }

      // 🚨 Absolute fallback: If still no employee found, just use the first one in the DB
      // This is purely to allow the 'Review' process to continue for admins without a profile.
      if (!initiatorEmployee) {
        initiatorEmployee = await prisma.employee.findFirst({
          where: { isDeleted: false },
        });
      }
    }

    if (!initiatorEmployee) {
      return res.status(400).json({ success: false, message: `Access Denied: Logged in user (${userEmail}) does not have an active employee profile linked and no system fallback available. Please contact HR.` });
    }

    const data = await this.service.createIssue({
      employeeId,
      initiatorId: initiatorEmployee.id,
      initiatorRole,
      issueType: issueType as BehavioralIssueType,
      description,
      incidentDate: new Date(incidentDate),
      evidenceKeys,
      sopReference,
      explanationDays,
    });

    return res.status(201).json({ success: true, message: "Behavioral issue raised successfully", data });
  };

  divisionHeadApprove = async (req: Request, res: Response) => {
    const { issueId } = req.params;
    const { approved, comment } = req.body;
    const userId = (req as any).user.id;
    const data = await this.service.divisionHeadApprove(issueId, userId, "true" === String(approved) || approved === true, comment);
    return res.status(200).json({ success: true, message: "Division Head approval recorded", data });
  };

  hrbpReview = async (req: Request, res: Response) => {
    const { issueId } = req.params;
    const { approved, comment, feedbackNotes } = req.body;
    const userId = (req as any).user.id;

    const data = await this.service.hrbpReview(issueId, userId, "true" === String(approved) || approved === true, comment, feedbackNotes);
    return res.status(200).json({ success: true, message: "HRBP review recorded successfully", data });
  };

  recordInvestigation = async (req: Request, res: Response) => {
    const { issueId } = req.params;
    const { notes } = req.body;
    const userId = (req as any).user.id;

    const data = await this.service.recordInvestigation(issueId, userId, notes);
    return res.status(200).json({ success: true, message: "Investigation notes recorded successfully", data });
  };

  finalizeOutcome = async (req: Request, res: Response) => {
    const { 
      issueId 
    } = req.params;
    const { 
      outcome, 
      pipDuration, 
      suspensionStartDate, 
      suspensionEndDate, 
      lastWorkingDate, 
      cessationReason,
      // New suspension fields:
      suspensionDuration,
      suspensionPayStatus,
      preliminaryInvestigationDate,
      investigationSubject,
      statementDate,
      incidentDates,
      misconductDescription,
      suspensionEffectiveStatus,
      suspensionEffectiveDate,
      handoverRecipient
    } = req.body;

    const data = await this.service.finalizeOutcome(
      issueId,
      outcome as BehavioralOutcomeType,
      pipDuration ? Number(pipDuration) : undefined,
      suspensionStartDate ? new Date(suspensionStartDate) : undefined,
      suspensionEndDate ? new Date(suspensionEndDate) : undefined,
      lastWorkingDate ? new Date(lastWorkingDate) : undefined,
      cessationReason,
      // New parameters passed to service:
      suspensionDuration,
      suspensionPayStatus,
      preliminaryInvestigationDate ? new Date(preliminaryInvestigationDate) : undefined,
      investigationSubject,
      statementDate ? new Date(statementDate) : undefined,
      incidentDates,
      misconductDescription,
      suspensionEffectiveStatus,
      suspensionEffectiveDate ? new Date(suspensionEffectiveDate) : undefined,
      handoverRecipient
    );
    return res.status(200).json({ success: true, message: "Outcome finalized successfully", data });
  };

  approveLetter = async (req: Request, res: Response) => {
    const { issueId } = req.params;
    const { approved, comment } = req.body;
    const userId = (req as any).user.id;
    const signatureFile = req.file;

    const data = await this.service.approveLetter(
      issueId,
      userId,
      "true" === String(approved) || approved === true,
      comment,
      signatureFile
    );
    return res.status(200).json({ success: true, message: "Letter approval recorded successfully", data });
  };


  getIssues = async (req: Request, res: Response) => {
    const { page, limit, search, status } = req.query;
    const userRole = (req as any).user.role;
    const userId = (req as any).user.id;

    const result = await this.service.getIssuesForRole(userId, userRole, {
      page: page ? Number(page) : undefined,
      limit: limit ? Number(limit) : undefined,
      search: search as string,
      status: status as any,
    });

    return res.status(200).json({
      success: true,
      message: "Issues fetched successfully",
      data: result.data,
      pagination: result.pagination,
    });
  };

  getIssueById = async (req: Request, res: Response) => {
    const { issueId } = req.params;
    const user = (req as any).user;
    await this.service.assertCanViewIssue(issueId, { id: user.id, role: user.role, email: user.email });
    const data = await this.service.getIssueById(issueId);

    if (!data) return res.status(404).json({ success: false, message: "Behavioral issue not found" });

    return res.status(200).json({ success: true, message: "Issue fetched successfully", data });
  };

  supervisorComment = async (req: Request, res: Response) => {
    const { issueId } = req.params;
    const { approved, comment } = req.body;
    const userId = (req as any).user.id;

    const data = await this.service.supervisorComment(issueId, userId, "true" === String(approved) || approved === true, comment);
    return res.status(200).json({ success: true, message: "Supervisor comment recorded successfully", data });
  };

  employeeAcknowledge = async (req: Request, res: Response) => {
    const { issueId } = req.params;
    const { comment } = req.body;
    const userId = (req as any).user.id;
    const signatureFile = req.file;

    const data = await this.service.employeeAcknowledge(issueId, userId, comment, signatureFile);
    return res.status(200).json({ success: true, message: "Acknowledgement recorded successfully", data });
  };
  // ── CANCEL / WITHDRAW ───────────────────────────────────────────────────────

  /** POST /hris/behavioral-issues/:issueId/cancel-or-withdraw — Supervisor/Division ER/HRBP requests it, Division Head can act on behalf */
  requestCancelOrWithdraw = async (req: Request, res: Response) => {
    const { issueId } = req.params;
    const { reason, type } = req.body;
    const userId = (req as any).user.id;
    const userEmail = (req as any).user.email;
    const userRole = (req as any).user.role;

    const employee = userRole === Role.EMPLOYEE ? await this.resolveEmployee(userEmail) : null;

    const data = await this.service.requestCancelOrWithdraw(
      issueId,
      { userId, employeeId: employee?.id, role: userRole as Role },
      reason,
      type,
    );
    return res.status(200).json({ success: true, message: "Cancel/withdraw request submitted", data });
  };

  /** GET /hris/behavioral-issues/pending-cancel-withdrawals — Division Head sees issues with a pending cancel/withdraw request */
  getPendingCancelWithdrawals = async (req: Request, res: Response) => {
    const userId = (req as any).user.id;
    const userRole = (req as any).user.role;
    const data = await this.service.getPendingCancelWithdrawals({ userId, role: userRole as Role });
    return res.status(200).json({ success: true, data });
  };

  /** PATCH /hris/behavioral-issues/:issueId/cancel-withdraw/approve — Division Head approves a pending cancel/withdraw request */
  approveCancelWithdraw = async (req: Request, res: Response) => {
    const { issueId } = req.params;
    const { comment } = req.body;
    const userId = (req as any).user.id;
    const userRole = (req as any).user.role;

    const data = await this.service.decideCancelWithdraw(issueId, { userId, role: userRole as Role }, "APPROVE", comment);
    return res.status(200).json({ success: true, message: "Cancel/withdraw request approved", data });
  };

  /** PATCH /hris/behavioral-issues/:issueId/cancel-withdraw/reject — Division Head rejects a pending cancel/withdraw request */
  rejectCancelWithdraw = async (req: Request, res: Response) => {
    const { issueId } = req.params;
    const { comment } = req.body;
    const userId = (req as any).user.id;
    const userRole = (req as any).user.role;

    const data = await this.service.decideCancelWithdraw(issueId, { userId, role: userRole as Role }, "REJECT", comment);
    return res.status(200).json({ success: true, message: "Cancel/withdraw request rejected", data });
  };

  getLetterUrl = async (req: Request, res: Response) => {
    const { issueId } = req.params;
    const user = (req as any).user;
    await this.service.assertCanViewIssue(issueId, { id: user.id, role: user.role, email: user.email });

    const issue = await prisma.behavioralIssue.findUnique({
      where: { id: issueId },
      select: { documentFileKey: true, employeeId: true }
    });

    if (!issue || !issue.documentFileKey) {
      return res.status(404).json({ success: false, message: "Letter not found" });
    }

    // Proxy the view through our secure /file/view endpoint
    const proxiedUrl = `/file/view?key=${encodeURIComponent(issue.documentFileKey)}`;
    return res.status(200).json({ success: true, url: proxiedUrl });
  };
}
