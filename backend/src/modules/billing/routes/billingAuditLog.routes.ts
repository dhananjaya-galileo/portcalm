import { Router } from "express";
import { authenticate } from "../../../middlewares/auth.middleware";
import { requireRole } from "../../../middlewares/role.middleware";
import { validateQuery } from "../../../middlewares/validate.middleware";
import { AsyncErrorHandler } from "../../../middlewares/catchAsyncError.middleware";
import { Role } from "../../../config/roles";
import { ENV } from "../../../config/env";
import { parseDateBoundary } from "../../../utils/date";
import billingAuditLogMongoRepository from "../repository/billingAuditLog.repository";
import billingAuditLogPrismaRepository from "../repository/billingAuditLog.prisma.repository";
import { BillingAuditLogController } from "../controllers/billingAuditLog.controller";
import { ReportSnapshotRowsQuerySchema } from "../validators/billingAuditLog.schema";

const billingAuditLogRepository =
  ENV.AUDIT_LOG_STORAGE === "mongo"
    ? billingAuditLogMongoRepository
    : billingAuditLogPrismaRepository;

const billingAuditLogController = new BillingAuditLogController();

const router = Router();

const ALLOWED_ROLES = [Role.SUPER_ADMIN];

/**
 * GET /billing/audit-logs/stats
 * ?startDate=&endDate=
 */
router.get(
  "/stats",
  authenticate,
  requireRole(ALLOWED_ROLES),
  AsyncErrorHandler.wrap(async (req, res) => {
    const q = req.query as Record<string, string>;
    const data = await billingAuditLogRepository.getStats({
      startDate: parseDateBoundary(q.startDate, false),
      endDate: parseDateBoundary(q.endDate, true),
    });
    res.status(200).json({ success: true, data });
  }),
);

/**
 * GET /billing/audit-logs
 * ?page=&limit=&search=&action=&entity=&billingPeriodId=&divisionCode=&subdivisionCode=&billingCategory=&startDate=&endDate=
 */
router.get(
  "/",
  authenticate,
  requireRole(ALLOWED_ROLES),
  AsyncErrorHandler.wrap(async (req, res) => {
    const q = req.query as Record<string, string>;
    const { data, total } = await billingAuditLogRepository.findWithPagination({
      page: q.page ? Number(q.page) : 1,
      limit: q.limit ? Number(q.limit) : 20,
      search: q.search || undefined,
      action: q.action || undefined,
      entity: q.entity || undefined,
      billingPeriodId: q.billingPeriodId || undefined,
      divisionCode: q.divisionCode || undefined,
      subdivisionCode: q.subdivisionCode || undefined,
      billingCategory: q.billingCategory || undefined,
      candidateId: q.candidateId || undefined,
      employeeId: q.employeeId || undefined,
      startDate: parseDateBoundary(q.startDate, false),
      endDate: parseDateBoundary(q.endDate, true),
    });

    const page = q.page ? Number(q.page) : 1;
    const limit = q.limit ? Number(q.limit) : 20;
    const totalPages = Math.ceil(total / limit);

    res.status(200).json({
      success: true,
      data,
      pagination: {
        total,
        page,
        limit,
        totalPages,
        hasNextPage: page < totalPages,
        hasPrevPage: page > 1,
      },
    });
  }),
);

/**
 * GET /billing/audit-logs/:id/report-snapshot-rows
 * ?tab=employee|dependents&page=&limit=
 * Returns a paginated slice of the employee/dependent rows stored in a REPORT_SNAPSHOT log.
 */
router.get(
  "/:id/report-snapshot-rows",
  authenticate,
  requireRole(ALLOWED_ROLES),
  validateQuery(ReportSnapshotRowsQuerySchema),
  AsyncErrorHandler.wrap(async (req, res) => {
    const data = await billingAuditLogController.getReportSnapshotRows(req, res);
    res.status(200).json(data);
  }),
);

export default router;
