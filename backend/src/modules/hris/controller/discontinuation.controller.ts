import { Request, Response } from "express";
import { DiscontinuationService } from "../services/discontinuation.service";
import { prisma } from "../../../lib/prisma";
import { emitSidebarStatsUpdate } from "../../../socket/socket";
import { Role } from "../../../config/roles";
import { PayrollService } from "../../payroll/services/payroll.service";
import { DivisionHeadApprovalService } from "../services/division-head-approval.service";
import { HrisAccessService } from "../services/hris-access.service";

const service = new DiscontinuationService();
const access = new HrisAccessService();

export class DiscontinuationController {
  getAll = async (req: Request, res: Response) => {
    try {
      const page = req.query.page ? parseInt(req.query.page as string) : undefined;
      const limit = req.query.limit ? parseInt(req.query.limit as string) : undefined;
      const search = req.query.search as string | undefined;
      const status = req.query.status as string | undefined;
      const isServiceLetterGenerated = req.query.isServiceLetterGenerated === "true" ? true : (req.query.isServiceLetterGenerated === "false" ? false : undefined);

      const user = (req as any).user;
      const lobCodes = await access.subdivisionScope(user);

      const where: any = {};
      if (search) {
        where.employee = {
          isDeleted: false,
          ...(lobCodes ? { subdivisionCode: { in: lobCodes } } : {}),
          OR: [
            { fullName: { contains: search, mode: "insensitive" } },
            { employeeId: { contains: search, mode: "insensitive" } },
            { employeeNo: { contains: search, mode: "insensitive" } },
            { email: { contains: search, mode: "insensitive" } },
            { nicOrPassport: { contains: search, mode: "insensitive" } },
          ],
        };
      } else {
        where.employee = { isDeleted: false, ...(lobCodes ? { subdivisionCode: { in: lobCodes } } : {}) };
      }
      if (status) {
        where.status = status;
      }
      if (isServiceLetterGenerated !== undefined) {
        where.isServiceLetterGenerated = isServiceLetterGenerated;
      }

      let data;
      let total = 0;

      if (page && limit) {
        const skip = (page - 1) * limit;
        [data, total] = await Promise.all([
          prisma.employeeDiscontinuation.findMany({
            where,
            include: {
              employee: {
                include: {
                  designation: { select: { title: true } },
                  department: { select: { name: true } },
                },
              },
              resignation: true,
            },
            orderBy: { createdAt: "desc" },
            skip,
            take: limit,
          }),
          prisma.employeeDiscontinuation.count({ where }),
        ]);

        return res.json({
          success: true,
          data,
          pagination: {
            total,
            page,
            limit,
            totalPages: Math.ceil(total / limit),
          },
        });
      } else {
        data = await prisma.employeeDiscontinuation.findMany({
          where,
          include: {
            employee: {
              include: {
                designation: { select: { title: true } },
                department: { select: { name: true } },
              },
            },
            resignation: true,
          },
          orderBy: { createdAt: "desc" },
        });
        res.json({ success: true, data });
      }
    } catch (error: any) {
      res.status(500).json({ success: false, message: error.message });
    }
  }

  getDivisionErPending = async (req: Request, res: Response) => {
    try {
      const page = req.query.page ? parseInt(req.query.page as string) : 1;
      const limit = req.query.limit ? parseInt(req.query.limit as string) : 10;
      const search = req.query.search as string | undefined;

      const lobCodes = await access.subdivisionScope((req as any).user);
      const { data, total } = await service.getDivisionErPending({ page, limit, search, lobCodes });

      res.json({
        success: true,
        data,
        pagination: { total, page, limit, totalPages: Math.ceil(total / limit) },
      });
    } catch (error: any) {
      res.status(500).json({ success: false, message: error.message });
    }
  };

  getDivisionErHistory = async (req: Request, res: Response) => {
    try {
      const page = req.query.page ? parseInt(req.query.page as string) : 1;
      const limit = req.query.limit ? parseInt(req.query.limit as string) : 10;
      const search = req.query.search as string | undefined;

      const lobCodes = await access.subdivisionScope((req as any).user);
      const { data, total } = await service.getDivisionErHistory({ page, limit, search, lobCodes });

      res.json({
        success: true,
        data,
        pagination: { total, page, limit, totalPages: Math.ceil(total / limit) },
      });
    } catch (error: any) {
      res.status(500).json({ success: false, message: error.message });
    }
  };

  getById = async (req: Request, res: Response) => {
    try {
      const { id } = req.params;
      const lobCodes = await access.subdivisionScope((req as any).user);
      const data = await prisma.employeeDiscontinuation.findUnique({
        where: { id, employee: { isDeleted: false, ...(lobCodes ? { subdivisionCode: { in: lobCodes } } : {}) } },
        include: {
          employee: {
            include: {
              designation: { select: { title: true } },
              department: { select: { name: true } },
            },
          },
          resignation: true,
        },
      });
      res.json({ success: true, data });
    } catch (error: any) {
      res.status(500).json({ success: false, message: error.message });
    }
  };

  updateChecklist = async (req: Request, res: Response) => {
    try {
      const { id } = req.params;
      const updates = req.body;
      const user = (req as any).user;
      const data = await service.updateChecklist(id, updates, user.role);

      // Broadcast sidebar stats updates
      console.log("[DiscontinuationController] Broadcasting stats...");
      await this.broadcastStats();
      console.log("[DiscontinuationController] Stats broadcast complete.");

      res.json({ success: true, data });
    } catch (error: any) {
      res.status(500).json({ success: false, message: error.message });
    }
  };

  generateLetter = async (req: Request, res: Response) => {
    try {
      const { id } = req.params;
      const data = await service.generateServiceLetter(id);
      res.json({ success: true, data });
    } catch (error: any) {
      res.status(500).json({ success: false, message: error.message });
    }
  }

  finalize = async (req: Request, res: Response) => {
    try {
      const { id } = req.params;
      const data = await service.finalizeDiscontinuation(id);

      // Broadcast sidebar stats updates
      this.broadcastStats();

      res.json({ success: true, data });
    } catch (error: any) {
      res.status(500).json({ success: false, message: error.message });
    }
  }

  approveLetter = async (req: Request, res: Response) => {
    try {
      const { id } = req.params;
      const user = (req as any).user;
      const signatureFile = req.file;

      // JWT token only carries id/role/email — fetch real fullName from DB
      const gmUser = await prisma.user.findUnique({
        where: { id: user.id },
        select: { name: true, email: true },
      });
      const gmName = gmUser?.name || gmUser?.email || user.email || "General Manager";

      const data = await service.approveServiceLetter(
        id,
        { id: user.id, name: gmName },
        signatureFile,
        user.role,
      );

      // Broadcast sidebar stats updates
      this.broadcastStats();

      res.json({ success: true, data });
    } catch (error: any) {
      res.status(500).json({ success: false, message: error.message });
    }
  }

  downloadServiceLetter = async (req: Request, res: Response) => {
    try {
      const { id } = req.params;
      const user = (req as any).user;

      const { stream, filename, contentType } = await service.getServiceLetterPdf(id, user.role, { id: user.id, role: user.role, email: user.email });

      res.setHeader("Content-Type", contentType || "application/pdf");
      res.setHeader("Content-Disposition", `inline; filename="${filename}"`);

      stream.pipe(res);
    } catch (error: any) {
      res.status(403).json({ success: false, message: error.message });
    }
  }

  private broadcastStats = async () => {
    try {
      const payrollService = new PayrollService();
      const hrisService = new DivisionHeadApprovalService();

      const payrollStats = await payrollService.getSidebarStats();
      emitSidebarStatsUpdate([Role.PAYROLL_HEAD], payrollStats);

      const hrisStats = await hrisService.getSidebarStats();
      emitSidebarStatsUpdate([Role.HR_OPS], hrisStats);
    } catch (err: any) {
      console.error("Error broadcasting stats:", err.message);
    }
  };
}