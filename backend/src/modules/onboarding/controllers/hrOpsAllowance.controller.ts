import { Request, Response } from "express";
import { BaseController } from "../../../core/BaseController";
import ErrorHandler from "../../../middlewares/errorHandler.middleware";
import { ContractAllowanceService } from "../../hris/services/contract-allowance.service";
import { DocumentSignatoryRuleRepository } from "../../documentSignatory/repository/documentSignatoryRule.repository";
import { prisma } from "../../../lib/prisma";
import { DOCUMENT_TYPES } from "../../../config/documentTypes.config";
import { EmployeeMasterDataRepository } from "../../employeeMasterData/repository/employeeMasterData.repository";
import { HrOpsAllowanceService } from "../services/hrOpsAllowance.service";
import { UserRequest } from "../../../types/express";

function resolveSignatoryRule(
  rules: {
    documentName: string;
    fromSalary: unknown;
    toSalary: unknown;
    signatory: string;
    isActive: boolean;
  }[],
  documentType: string,
  combinedTotal: number,
) {
  return rules.find(
    (r) =>
      r.isActive &&
      r.documentName === documentType &&
      combinedTotal >= Number(r.fromSalary) &&
      (r.toSalary === null || combinedTotal <= Number(r.toSalary)),
  );
}

export class HrOpsAllowanceController extends BaseController {
  private contractAllowanceService = new ContractAllowanceService();
  private signatoryRuleRepo = new DocumentSignatoryRuleRepository();
  private employeeMasterDataRepository = new EmployeeMasterDataRepository();
  private allowanceService = new HrOpsAllowanceService();

  getPendingAllowanceReviews = async (req: Request, res: Response) => {
    const { search } = req.query;
    const searchLower = typeof search === "string" ? search.trim().toLowerCase() : "";

    const where: any = {
      isDeleted: false,
      divisionErMarkJoined: true,
      allowances: { some: {} },
    };

    if (searchLower) {
      where.OR = [
        { fullName: { contains: searchLower, mode: "insensitive" } },
        { email: { contains: searchLower, mode: "insensitive" } },
        { id: { equals: searchLower } },
        { employees: { employeeNo: { contains: searchLower, mode: "insensitive" } } },
        { employees: { employeeId: { contains: searchLower, mode: "insensitive" } } },
      ];
    }

    const candidates = await prisma.candidate.findMany({
      where,
      include: {
        allowances: true,
        designation: true,
        department: true,
        employees: {
          select: {
            id: true,
            employeeId: true,
            employeeNo: true,
            basicSalary: true,
            documents: {
              where: {
                documentType: DOCUMENT_TYPES.CONFIRM_ALLOWANCE_ENTITLEMENT,
              },
            },
          },
        },
      },
      orderBy: { updatedAt: "desc" },
    });

    const rules = await this.signatoryRuleRepo.findAll();

    const openRejections = await this.allowanceService.getOpenRejectionsByCandidate(
      candidates.map((c) => c.id),
    );

    const rows = candidates.map((c) => {
      const totalAllowance = c.allowances.reduce(
        (sum, a) => sum + (Number((a as any).amount) || 0),
        0,
      );
      const basicSalary = Number((c.employees as any)?.basicSalary) || 0;
      const combinedTotal = basicSalary + totalAllowance;

      const matchedRule = resolveSignatoryRule(
        rules,
        DOCUMENT_TYPES.CONFIRM_ALLOWANCE_ENTITLEMENT,
        combinedTotal,
      );

      return {
        candidateId: c.id,
        fullName: c.fullName,
        email: c.email,
        employeeId: (c.employees as any)?.id || null,
        employeeNo: (c.employees as any)?.employeeNo || null,
        designation: c.designation?.title || "—",
        department: c.department?.name || "—",
        allowances: c.allowances.map((a) => ({
          type: (a as any).allowanceType,
          amount: Number((a as any).amount),
        })),
        totalAllowance,
        basicSalary,
        combinedTotal,
        approverSignatory: matchedRule?.signatory || null,
        documentFileKey: (c.employees as any)?.documents?.find(
          (d: any) => d.documentType === DOCUMENT_TYPES.CONFIRM_ALLOWANCE_ENTITLEMENT,
        )?.fileKey || null,
        documentFileName: (c.employees as any)?.documents?.find(
          (d: any) => d.documentType === DOCUMENT_TYPES.CONFIRM_ALLOWANCE_ENTITLEMENT,
        )?.fileName || null,
        openRejection: openRejections.get(c.id)
          ? {
              reason: openRejections.get(c.id)!.reason,
              rejectedByRole: openRejections.get(c.id)!.rejectedByRole,
              rejectedAt: openRejections.get(c.id)!.rejectedAt,
            }
          : null,
      };
    });

    return this.sendSuccess(res, rows, "Pending allowance reviews fetched");
  };

  confirmAllowanceReview = async (req: Request, res: Response) => {
    const { candidateId } = req.params;

    if (!candidateId) {
      throw new ErrorHandler("Candidate ID is required", 400);
    }

    await this.allowanceService.assertNoOpenRejection(candidateId);

    const candidate = await prisma.candidate.findUnique({
      where: { id: candidateId, isDeleted: false },
      include: { allowances: true, employees: true },
    });

    if (!candidate) {
      throw new ErrorHandler("Candidate not found", 404);
    }

    if (!candidate.allowances || candidate.allowances.length === 0) {
      return this.sendSuccess(
        res,
        { generated: false },
        "No allowance details submitted for this candidate — nothing to generate.",
      );
    }

    const employee = candidate.employees;
    if (!employee) {
      return this.sendSuccess(
        res,
        { generated: false },
        "Employee record not yet created — please wait for the onboarding reviewer to complete the process.",
      );
    }

    const allowances = candidate.allowances;
    const basicSalary = Number((employee as any).basicSalary) || 0;
    const totalAllowance = allowances.reduce(
      (sum, a) => sum + (Number((a as any).amount) || 0),
      0,
    );

    const existingDoc = await this.employeeMasterDataRepository.findDocumentByDocTypeAndEmployeeId(
      DOCUMENT_TYPES.CONFIRM_ALLOWANCE_ENTITLEMENT,
      employee.id,
    );

    if (existingDoc) {
      return this.sendSuccess(
        res,
        {
          generated: false,
          alreadyExists: true,
          employeeId: employee.id,
          documentFileKey: existingDoc.fileKey,
          fileName: existingDoc.fileName,
          isApproved: existingDoc.isApproved,
        },
        "Allowance letter already generated for this employee.",
      );
    }

    const allowanceType = allowances[0]?.allowanceType || "ALLOWANCE";

    await this.contractAllowanceService.generateAllowanceLetterForOnboarding(
      employee.id,
      {
        allowanceType,
        allowanceAmount: totalAllowance,
        effectiveDate: new Date().toISOString(),
      },
    );

    const newDoc = await this.employeeMasterDataRepository.findDocumentByDocTypeAndEmployeeId(
      DOCUMENT_TYPES.CONFIRM_ALLOWANCE_ENTITLEMENT,
      employee.id,
    );

    return this.sendSuccess(
      res,
      {
        generated: true,
        employeeId: employee.id,
        totalSalaryAllowance: basicSalary + totalAllowance,
        documentFileKey: newDoc?.fileKey || null,
        fileName: newDoc?.fileName || null,
        isApproved: newDoc?.isApproved || false,
      },
      "Allowance letter generated and routed to the configured approver.",
    );
  };

  rejectAllowanceReview = async (req: Request, res: Response) => {
    const { candidateId } = req.params;
    const { id, role } = (req as UserRequest).user;
    if (!candidateId) throw new ErrorHandler("Candidate ID is required", 400);
    const data = await this.allowanceService.rejectAllowanceReview(
      candidateId,
      { id, role: role ?? "" },
      req.body.reason,
    );
    return this.sendSuccess(res, data, "Allowance review rejected");
  };

  getAllowanceRejections = async (req: Request, res: Response) => {
    const { id, role } = (req as UserRequest).user;
    const data = await this.allowanceService.getOpenRejectionsForScope({ id, role: role ?? "" });
    return this.sendSuccess(res, data, "Open allowance rejections fetched");
  };

  resubmitAllowanceReview = async (req: Request, res: Response) => {
    const { candidateId } = req.params;
    const { id, role } = (req as UserRequest).user;
    if (!candidateId) throw new ErrorHandler("Candidate ID is required", 400);
    const data = await this.allowanceService.resubmitAllowanceReview(candidateId, {
      id,
      role: role ?? "",
    });
    return this.sendSuccess(res, data, "Allowance review resubmitted to HR Ops");
  };
}
