import { Request, Response } from "express";
import { UnauthorizedAbsenceService, NoticeStage } from "../services/unauthorized-absence.service";
import { AbsenceContactStatus, AbsenceLetterStatus } from "../../../../prisma/generated/prisma/enums";
import { prisma } from "../../../lib/prisma";
import { Role } from "../../../config/roles";

const stageFromStatus = (status: string): NoticeStage => {
  if (status.startsWith("FIRST_NOTICE")) return "FIRST";
  if (status.startsWith("FINAL_NOTICE")) return "FINAL";
  return "TERMINATION";
};

export class UnauthorizedAbsenceController {
  private service = new UnauthorizedAbsenceService();

  createCase = async (req: Request, res: Response) => {
    const { employeeId, absenceStartDate } = req.body;
    const userEmail = (req as any).user.email;
    const userId = (req as any).user.id;

    // initiatorId is a foreign key into Employee, not User — resolve the Division ER's
    // own employee record the same way BehavioralIssueController does for its initiator.
    let initiatorEmployee = await prisma.employee.findFirst({
      where: {
        OR: [
          { email: { equals: userEmail, mode: "insensitive" } },
          { workEmail: { equals: userEmail, mode: "insensitive" } },
        ],
        isDeleted: false,
      },
    });

    if (!initiatorEmployee) {
      let divisionCode: string | undefined;
      const erSubDiv = await prisma.subDivisions.findFirst({
        where: { divisionErId: userId },
        select: { division: { select: { productCode: true } } },
      });
      divisionCode = erSubDiv?.division?.productCode;

      if (divisionCode) {
        initiatorEmployee = await prisma.employee.findFirst({
          where: { divisionCode, isDeleted: false },
        });
      }

      if (!initiatorEmployee) {
        initiatorEmployee = await prisma.employee.findFirst({ where: { isDeleted: false } });
      }
    }

    if (!initiatorEmployee) {
      return res.status(400).json({
        success: false,
        message: `Access Denied: Logged in user (${userEmail}) does not have an active employee profile linked and no system fallback available. Please contact HR.`,
      });
    }

    const data = await this.service.createCase(employeeId, initiatorEmployee.id, new Date(absenceStartDate), userId);
    return res.status(201).json({ success: true, message: "Unauthorized absence case opened", data });
  };

  recordContactAttempt = async (req: Request, res: Response) => {
    const { caseId } = req.params;
    const { contactStatus, remarks } = req.body;
    const actorId = (req as any).user.id;

    const data = await this.service.recordContactAttempt(caseId, actorId, contactStatus as AbsenceContactStatus, remarks);
    return res.status(200).json({ success: true, message: "Contact attempt recorded", data });
  };

  recordReturnToWork = async (req: Request, res: Response) => {
    const { caseId } = req.params;
    const { returnToWorkDate } = req.body;
    const actorId = (req as any).user.id;

    const data = await this.service.recordReturnToWork(caseId, actorId, new Date(returnToWorkDate));
    return res.status(200).json({ success: true, message: "Case closed — employee returned to work", data });
  };

  divisionHeadApprove = async (req: Request, res: Response) => {
    const { caseId } = req.params;
    const { approved, comment } = req.body;
    const actorId = (req as any).user.id;

    const data = await this.service.divisionHeadApproveNotice(caseId, actorId, approved === true, comment);
    return res.status(200).json({ success: true, message: "Division Head decision recorded", data });
  };

  hrOpsProcess = async (req: Request, res: Response) => {
    const { caseId } = req.params;
    const { stage, reportByDate } = req.body;

    const data = await this.service.hrOpsProcessNotice(caseId, stage as NoticeStage, new Date(reportByDate));
    return res.status(200).json({ success: true, message: "Letter generated and routed for GM approval", data });
  };

  approveLetter = async (req: Request, res: Response) => {
    const { caseId } = req.params;
    const { approved, comment, stage } = req.body;
    const approverId = (req as any).user.id;
    const signatureFile = req.file;

    const data = await this.service.approveNoticeLetter(
      caseId,
      approverId,
      "true" === String(approved) || approved === true,
      stage as NoticeStage,
      comment,
      signatureFile,
    );
    return res.status(200).json({ success: true, message: "Letter approval recorded", data });
  };

  closeRejectedCase = async (req: Request, res: Response) => {
    const { caseId } = req.params;
    const { remark } = req.body;
    const actorId = (req as any).user.id;

    const data = await this.service.closeRejectedCase(caseId, actorId, remark);
    return res.status(200).json({ success: true, message: "Case closed", data });
  };

  recordRegisteredPostDispatch = async (req: Request, res: Response) => {
    const { caseId } = req.params;
    const { dispatchDate, trackingNumber } = req.body;
    const actorId = (req as any).user.id;

    const data = await this.service.recordRegisteredPostDispatch(caseId, actorId, new Date(dispatchDate), trackingNumber);
    return res.status(200).json({ success: true, message: "Registered post dispatch recorded", data });
  };

  getCases = async (req: Request, res: Response) => {
    const { page, limit, status } = req.query;
    const userRole = (req as any).user.role;
    const userId = (req as any).user.id;

    const result = await this.service.getCasesForRole(userId, userRole, {
      page: page ? Number(page) : undefined,
      limit: limit ? Number(limit) : undefined,
      status: status as any,
    });

    return res.status(200).json({ success: true, message: "Cases fetched successfully", data: result.data, pagination: result.pagination });
  };

  getCaseById = async (req: Request, res: Response) => {
    const { caseId } = req.params;
    const userRole = (req as any).user.role;
    const userId = (req as any).user.id;

    const data = await this.service.getCaseById(caseId, userId, userRole);
    if (!data) return res.status(404).json({ success: false, message: "Unauthorized absence case not found" });

    return res.status(200).json({ success: true, message: "Case fetched successfully", data });
  };

  getLetterUrl = async (req: Request, res: Response) => {
    const { caseId } = req.params;
    const userRole = (req as any).user.role;
    const userId = (req as any).user.id;
    const requestedStage = req.query.stage as NoticeStage | undefined;

    const absenceCase = await this.service.getCaseById(caseId, userId, userRole);
    if (!absenceCase) return res.status(404).json({ success: false, message: "Unauthorized absence case not found" });

    const stage = requestedStage ?? stageFromStatus(absenceCase.status);
    const documentKey = this.service.getLetterKeyForStage(absenceCase, stage);
    if (!documentKey) return res.status(404).json({ success: false, message: "Letter not found" });

    // Employees may only view a letter once the GM/authorized officer has actually
    // signed it — not the draft sitting in the DH/HR-Ops/GM approval chain.
    if (userRole === Role.EMPLOYEE) {
      const letterStatus = this.service.getLetterStatusForStage(absenceCase, stage);
      if (letterStatus !== AbsenceLetterStatus.ISSUED) {
        return res.status(403).json({ success: false, message: "This letter is not yet available for viewing" });
      }
    }

    const proxiedUrl = `/file/view?key=${encodeURIComponent(documentKey)}`;
    return res.status(200).json({ success: true, url: proxiedUrl });
  };
}
