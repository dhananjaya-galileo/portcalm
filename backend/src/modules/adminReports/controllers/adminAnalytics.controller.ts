import { Request, Response } from "express";
import { logAudit, ManualAuditOptions } from "../../audit/hooks/manualAuditHook";
import { Logger } from "../../../utils/logger";

const logger = Logger.getInstance();

async function safeAudit(options: ManualAuditOptions): Promise<void> {
  try {
    await logAudit(options);
  } catch (err) {
    logger.warn("Admin report audit log failed (non-blocking)", err);
  }
}
import {
  ADMIN_REPORT_DEFINITIONS,
  AdminReportKey,
} from "../types/adminReports.types";
import { adminAnalyticsService } from "../services/adminAnalytics.service";
import { reportExportService } from "../services/reportExport.service";
import {
  DEFAULT_REPORT_PAGE_SIZE,
  REPORT_PAGE_SIZE_OPTIONS,
} from "../types/adminReports.types";
import {
  AnalyticsQueryInput,
  extractReportFilters,
} from "../validators/adminReports.schema";

export class AdminAnalyticsController {
  getReportCatalog = async (_req: Request, res: Response) => {
    return res.status(200).json({
      success: true,
      data: ADMIN_REPORT_DEFINITIONS,
    });
  };

  getSummary = async (req: Request, res: Response) => {
    const filters = extractReportFilters(req.query as unknown as AnalyticsQueryInput);
    const summary = await adminAnalyticsService.getSummary(filters);

    const user = (req as Request & { user?: { id: string; email: string; role: string } }).user;
    await safeAudit({
      action: "REPORT_GENERATED",
      entity: "AdminAnalyticsSummary",
      after: { filters, summary },
      context: {
        userId: user?.id ?? null,
        userEmail: user?.email ?? null,
        role: user?.role ?? null,
        ipAddress: req.ip ?? null,
        userAgent: req.get("user-agent") ?? null,
        requestPath: req.originalUrl,
        method: req.method,
      },
    });

    return res.status(200).json({ success: true, data: summary });
  };

  getMonthlySummary = async (req: Request, res: Response) => {
    const filters = extractReportFilters(req.query as unknown as AnalyticsQueryInput);
    const summary = await adminAnalyticsService.getMonthlySummary(filters);

    const user = (req as Request & { user?: { id: string; email: string; role: string } }).user;
    await safeAudit({
      action: "REPORT_GENERATED",
      entity: "AdminMonthlyReportSummary",
      after: { filters, summary },
      context: {
        userId: user?.id ?? null,
        userEmail: user?.email ?? null,
        role: user?.role ?? null,
        ipAddress: req.ip ?? null,
        userAgent: req.get("user-agent") ?? null,
        requestPath: req.originalUrl,
        method: req.method,
      },
    });

    return res.status(200).json({ success: true, data: summary });
  };

  getReport = async (req: Request, res: Response) => {
    const reportKey = req.params.reportKey as AdminReportKey;
    const query = req.query as unknown as AnalyticsQueryInput;
    const filters = extractReportFilters(query);
    const page = query.page ?? 1;
    const limit = query.limit ?? DEFAULT_REPORT_PAGE_SIZE;

    const result = await adminAnalyticsService.getReportData(
      reportKey,
      filters,
      page,
      limit,
    );

    const user = (req as Request & { user?: { id: string; email: string; role: string } }).user;
    await safeAudit({
      action: "REPORT_GENERATED",
      entity: "AdminAnalyticsReport",
      entityId: reportKey,
      after: { filters, rowCount: result.pagination.total },
      context: {
        userId: user?.id ?? null,
        userEmail: user?.email ?? null,
        role: user?.role ?? null,
        ipAddress: req.ip ?? null,
        userAgent: req.get("user-agent") ?? null,
        requestPath: req.originalUrl,
        method: req.method,
      },
    });

    return res.status(200).json({ success: true, data: result });
  };

  exportReport = async (req: Request, res: Response) => {
    const reportKey = req.params.reportKey as AdminReportKey;
    const validKeys = new Set(
      ADMIN_REPORT_DEFINITIONS.map((d) => d.key),
    );
    if (!validKeys.has(reportKey)) {
      return res.status(400).json({
        success: false,
        message: `Invalid report key: ${reportKey}`,
      });
    }

    const filters = extractReportFilters(req.query as unknown as AnalyticsQueryInput);

    const { buffer, filename, rowCount } =
      await reportExportService.generateWorkbook([reportKey], filters);

    const user = (req as Request & { user?: { id: string; email: string; role: string } }).user;
    await safeAudit({
      action: "REPORT_EXPORTED",
      entity: "AdminAnalyticsReport",
      entityId: reportKey,
      after: { filters, rowCount, filename },
      context: {
        userId: user?.id ?? null,
        userEmail: user?.email ?? null,
        role: user?.role ?? null,
        ipAddress: req.ip ?? null,
        userAgent: req.get("user-agent") ?? null,
        requestPath: req.originalUrl,
        method: req.method,
      },
    });

    res.setHeader(
      "Content-Type",
      "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
    );
    res.setHeader("Content-Length", buffer.length.toString());
    res.setHeader(
      "Content-Disposition",
      `attachment; filename="${filename}"; filename*=UTF-8''${encodeURIComponent(filename)}`,
    );
    return res.send(buffer);
  };

  getFilterOptions = async (_req: Request, res: Response) => {
    const { prisma } = await import("../../../lib/prisma");

    const [divisions, departments] = await Promise.all([
      prisma.divisions.findMany({
        select: {
          productCode: true,
          companyName: true,
          subDivisions: { select: { lobCode: true } },
        },
        orderBy: { companyName: "asc" },
      }),
      prisma.department.findMany({
        select: { id: true, name: true },
        orderBy: { name: "asc" },
      }),
    ]);

    return res.status(200).json({
      success: true,
      data: {
        divisions: divisions.map((d) => ({
          code: d.productCode,
          name: d.companyName,
          subdivisions: d.subDivisions.map((s) => s.lobCode),
        })),
        departments,
        employeeTypes: ["LOCAL", "EXPAT"],
        statuses: ["ACTIVE", "INACTIVE"],
        pagination: {
          defaultPageSize: DEFAULT_REPORT_PAGE_SIZE,
          pageSizeOptions: [...REPORT_PAGE_SIZE_OPTIONS],
        },
      },
    });
  };
}

export const adminAnalyticsController = new AdminAnalyticsController();
