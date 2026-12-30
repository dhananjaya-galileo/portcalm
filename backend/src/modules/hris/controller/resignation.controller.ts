import { Request, Response } from "express";
import { ResignationService } from "../services/resignation.service";
import { z } from "zod";
import { UserRequest } from "../../../types/express";
import { prisma } from "../../../lib/prisma";
import ErrorHandler from "../../../middlewares/errorHandler.middleware";

export class ResignationController {
    private service = new ResignationService();

    submitResignation = async (req: Request, _res: Response) => {
        const { employeeId } = req.params;
        const schema = z.object({
            reason: z.string().min(10, "Reason must be at least 10 characters"),
            proposedLwd: z.string().datetime(),
        });

        const { reason, proposedLwd } = schema.parse(req.body);
        const resignationFile = req.file;

        const user = (req as UserRequest).user;
        const data = await this.service.submitResignation(
            employeeId,
            reason,
            new Date(proposedLwd),
            resignationFile,
            { id: user.id, role: user.role, email: user.email }
        );

        return {
            success: true,
            data,
        };
    };

    getEmployeeResignations = async (req: Request, _res: Response) => {
        const { employeeId } = req.params;
        const user = (req as UserRequest).user;
        const data = await this.service.getEmployeeResignations(employeeId, { id: user.id, role: user.role, email: user.email });

        return {
            success: true,
            data,
        };
    };

    divisionErReview = async (req: Request, _res: Response) => {
        const { resignationId } = req.params;
        const user = (req as UserRequest).user;
        const reviewerId = user?.id;

        if (!reviewerId) {
            throw new ErrorHandler("Unauthorized", 403);
        }

        const data = await this.service.divisionErReview(resignationId, reviewerId, { id: user.id, role: user.role, email: user.email });

        return {
            success: true,
            data,
        };
    };

    supervisorReview = async (req: Request, _res: Response) => {
        const { resignationId } = req.params;
        const user = (req as UserRequest).user;
        const supervisorId = user?.id;

        if (!supervisorId) {
            throw new ErrorHandler("Unauthorized", 403);
        }

        const schema = z.object({
            action: z.enum(["APPROVE", "REJECT"]),
            confirmedLwd: z.string().datetime().optional(),
            effectiveDate: z.string().datetime().optional(),
            comment: z.string().optional(),
        });

        const { action, confirmedLwd, effectiveDate, comment } = schema.parse(req.body);

        if (action === "APPROVE" && !confirmedLwd) {
            throw new ErrorHandler("Confirmed Last Working Day is required to approve.", 400);
        }

        const lwdDate = confirmedLwd ? new Date(confirmedLwd) : new Date();
        const effDate = effectiveDate ? new Date(effectiveDate) : lwdDate;

        const data = await this.service.supervisorReview(
            resignationId,
            supervisorId,
            action,
            lwdDate,
            effDate,
            comment,
            { id: user.id, role: user.role, email: user.email }
        );

        return {
            success: true,
            data,
        };
    };

    divisionHeadReview = async (req: Request, _res: Response) => {
        const { resignationId } = req.params;
        const user = (req as UserRequest).user;
        const divisionHeadId = user?.id;

        if (!divisionHeadId) {
            throw new ErrorHandler("Unauthorized", 403);
        }

        const schema = z.object({
            action: z.enum(["APPROVE", "REJECT"]),
            comment: z.string().optional(),
        });

        const { action, comment } = schema.parse(req.body);

        const data = await this.service.divisionHeadApproval(
            resignationId,
            divisionHeadId,
            action,
            comment,
            { id: user.id, role: user.role, email: user.email }
        );

        return {
            success: true,
            data,
        };
    };

    getPendingDivisionEr = async (req: Request, _res: Response) => {
        const user = (req as UserRequest).user;
        if (!user?.id) throw new ErrorHandler("Unauthorized", 403);
        const { page, limit, search } = req.query;
        const res = await this.service.getPendingDivisionErRequests(user.id, {
            page: page ? Number(page) : undefined,
            limit: limit ? Number(limit) : undefined,
            search: search as string,
        });

        if ("data" in res) {
            return { success: true, data: res.data, pagination: res.pagination };
        }
        return { success: true, data: res };
    };

    getDivisionEr = async (req: Request, _res: Response) => {
        const user = (req as UserRequest).user;
        if (!user?.id) throw new ErrorHandler("Unauthorized", 403);
        const { page, limit, search } = req.query;
        const res = await this.service.getDivisionErRequests(user.id, {
            page: page ? Number(page) : undefined,
            limit: limit ? Number(limit) : undefined,
            search: search as string,
        });

        if ("data" in res) {
            return { success: true, data: res.data, pagination: res.pagination };
        }
        return { success: true, data: res };
    };

    getPendingSupervisor = async (req: Request, _res: Response) => {
        const user = (req as UserRequest).user;
        if (!user?.id) throw new ErrorHandler("Unauthorized", 403);
        const { page, limit, search } = req.query;
        const res = await this.service.getPendingSupervisorRequests(user.id, {
            page: page ? Number(page) : undefined,
            limit: limit ? Number(limit) : undefined,
            search: search as string,
        });

        if ("data" in res) {
            return { success: true, data: res.data, pagination: res.pagination };
        }
        return { success: true, data: res };
    };

    getSupervisor = async (req: Request, _res: Response) => {
        const user = (req as UserRequest).user;
        if (!user?.id) throw new ErrorHandler("Unauthorized", 403);
        const { page, limit, search } = req.query;
        const res = await this.service.getSupervisorRequests(user.id, {
            page: page ? Number(page) : undefined,
            limit: limit ? Number(limit) : undefined,
            search: search as string,
        });

        if ("data" in res) {
            return { success: true, data: res.data, pagination: res.pagination };
        }
        return { success: true, data: res };
    };

    getPendingDivisionHead = async (req: Request, _res: Response) => {
        const user = (req as UserRequest).user;
        if (!user?.id) throw new ErrorHandler("Unauthorized", 403);
        const { page, limit, search } = req.query;
        const res = await this.service.getPendingDivisionHeadRequests(user.id, {
            page: page ? Number(page) : undefined,
            limit: limit ? Number(limit) : undefined,
            search: search as string,
        });

        if ("data" in res) {
            return { success: true, data: res.data, pagination: res.pagination };
        }
        return { success: true, data: res };
    };

    getDivisionHead = async (req: Request, _res: Response) => {
        const user = (req as UserRequest).user;
        if (!user?.id) throw new ErrorHandler("Unauthorized", 403);
        const { page, limit, search } = req.query;
        const res = await this.service.getDivisionHeadRequests(user.id, {
            page: page ? Number(page) : undefined,
            limit: limit ? Number(limit) : undefined,
            search: search as string,
        });

        if ("data" in res) {
            return { success: true, data: res.data, pagination: res.pagination };
        }
        return { success: true, data: res };
    };

    getResignationFile = async (req: Request, res: Response) => {
        const { resignationId } = req.params;
        const user = (req as UserRequest).user;
        const { buffer, contentType } = await this.service.getResignationFile(resignationId, { id: user.id, role: user.role, email: user.email });
        res.setHeader("Content-Type", contentType || "application/pdf");
        res.setHeader("Content-Disposition", "inline");
        res.send(buffer);
    };

    // ── CANCEL / WITHDRAW ───────────────────────────────────────────────────────

    /** POST /resignations/:id/cancel-or-withdraw — Employee/Supervisor requests it; Division Head/Division ER/HRBP/HR Ops/HR Manager can act on behalf */
    cancelOrWithdraw = async (req: Request, _res: Response) => {
        const { id } = req.params;
        const schema = z.object({
            reason: z.string().min(1),
            type: z.enum(["CANCEL", "WITHDRAW"]).optional().default("CANCEL"),
        });
        const { reason, type } = schema.parse(req.body);
        const user = (req as UserRequest).user;

        let employeeId: string | undefined;
        if (user.role === "EMPLOYEE") {
            const employee = await prisma.employee.findFirst({
                where: { OR: [{ employeeId: user.id }, { email: user.email }], isDeleted: false },
                select: { id: true },
            });
            if (!employee) throw new ErrorHandler("User is not associated with any employee record", 400);
            employeeId = employee.id;
        }

        const data = await this.service.requestCancelOrWithdraw(
            id,
            { userId: user.id, employeeId, role: user.role as any },
            reason,
            type,
        );
        return { success: true, message: "Cancel/withdraw request submitted", data };
    };

    /** GET /resignations/cancel-withdrawals — Division Head sees pending + decided cancel/withdraw requests, paginated */
    getCancelWithdrawals = async (req: Request, _res: Response) => {
        const user = (req as UserRequest).user;
        const { page, limit, search } = req.query;

        const result = await this.service.getCancelWithdrawals(
            { userId: user.id, role: user.role as any },
            {
                page: page ? Number(page) : undefined,
                limit: limit ? Number(limit) : undefined,
                search: search as string,
            },
        );

        return {
            success: true,
            data: result.data,
            pagination: { page: result.page, limit: result.limit, total: result.total, totalPages: result.totalPages },
            pendingCount: result.pendingCount,
        };
    };

    /** PATCH /resignations/:id/cancel-withdraw/approve — Division Head approves a pending request */
    approveCancelWithdraw = async (req: Request, _res: Response) => {
        const { id } = req.params;
        const { comment } = req.body;
        const user = (req as UserRequest).user;

        const data = await this.service.decideCancelWithdraw(
            id,
            { userId: user.id, role: user.role as any },
            "APPROVE",
            comment,
        );
        return { success: true, message: "Cancel/withdraw request approved", data };
    };

    /** PATCH /resignations/:id/cancel-withdraw/reject — Division Head rejects a pending request */
    rejectCancelWithdraw = async (req: Request, _res: Response) => {
        const { id } = req.params;
        const { comment } = req.body;
        const user = (req as UserRequest).user;

        const data = await this.service.decideCancelWithdraw(
            id,
            { userId: user.id, role: user.role as any },
            "REJECT",
            comment,
        );
        return { success: true, message: "Cancel/withdraw request rejected", data };
    };
}