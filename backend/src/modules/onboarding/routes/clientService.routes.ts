import { Router } from "express";
import { AsyncErrorHandler } from "../../../middlewares/catchAsyncError.middleware";
import { authenticate } from "../../../middlewares/auth.middleware";
import { requireRole } from "../../../middlewares/role.middleware";
import {
  validateParams,
  validateQuery,
} from "../../../middlewares/validate.middleware";
import { Role } from "../../../config/roles";
import { ClientServiceController } from "../controllers/clientService.controller";
import {
  clientServiceAgingQuerySchema,
  clientServiceCancellationsQuerySchema,
  clientServiceCandidatesQuerySchema,
  clientServiceDashboardQuerySchema,
  clientServiceEmployeesQuerySchema,
  clientServiceHealthChecksQuerySchema,
  clientServiceDivisionLevelParamSchema,
  clientServiceDivisionLevelQuerySchema,
  clientServiceIdParamSchema,
  clientServiceOtherRequestsParamSchema,
  clientServiceOtherRequestsQuerySchema,
  clientServicePoliceClearanceQuerySchema,
  clientServiceRenewalsQuerySchema,
  clientServiceRvApplicationsQuerySchema,
  clientServiceVisaApplicationsQuerySchema,
  clientServiceVisaCancellationsQuerySchema,
} from "../validators/clientService.schema";

const router = Router();
const controller = new ClientServiceController();

router.use(authenticate);
// HR Data Analyst shares these read-only reports, scoped to every division.
router.use(
  requireRole([Role.CLIENT_SERVICE_HEAD, Role.CLIENT_SERVICE_TEAM, Role.HR_DATA_ANALYST]),
);

/**
 * ===============================
 * CLIENT SERVICE (HEAD / TEAM) — READ-ONLY
 * Only GET endpoints are exposed; never add write routes here.
 * ===============================
 */

router.get("/scope", AsyncErrorHandler.wrap(controller.getScope));

router.get(
  "/dashboard-summary",
  validateQuery(clientServiceDashboardQuerySchema),
  AsyncErrorHandler.wrap(controller.getDashboardSummary),
);

router.get("/nationalities", AsyncErrorHandler.wrap(controller.getNationalities));

router.get("/divisions", AsyncErrorHandler.wrap(controller.getDivisions));

router.get(
  "/employees",
  validateQuery(clientServiceEmployeesQuerySchema),
  AsyncErrorHandler.wrap(controller.getEmployees),
);

// Registered before "/employees/:id" so "export" isn't read as an id.
router.get(
  "/employees/export",
  validateQuery(clientServiceEmployeesQuerySchema),
  AsyncErrorHandler.wrap(controller.exportEmployees),
);

router.get(
  "/employees/:id",
  validateParams(clientServiceIdParamSchema),
  AsyncErrorHandler.wrap(controller.getEmployeeDetails),
);

router.get(
  "/candidates",
  validateQuery(clientServiceCandidatesQuerySchema),
  AsyncErrorHandler.wrap(controller.getCandidates),
);

router.get(
  "/candidates/export",
  validateQuery(clientServiceCandidatesQuerySchema),
  AsyncErrorHandler.wrap(controller.exportCandidates),
);

router.get(
  "/candidates/:id",
  validateParams(clientServiceIdParamSchema),
  AsyncErrorHandler.wrap(controller.getCandidateDetails),
);

router.get(
  "/reports/police-clearance",
  validateQuery(clientServicePoliceClearanceQuerySchema),
  AsyncErrorHandler.wrap(controller.getPoliceClearanceReport),
);

router.get(
  "/reports/police-clearance/export",
  validateQuery(clientServicePoliceClearanceQuerySchema),
  AsyncErrorHandler.wrap(controller.exportPoliceClearanceReport),
);

router.get(
  "/reports/visa-applications",
  validateQuery(clientServiceVisaApplicationsQuerySchema),
  AsyncErrorHandler.wrap(controller.getVisaApplicationsReport),
);

router.get(
  "/reports/visa-applications/export",
  validateQuery(clientServiceVisaApplicationsQuerySchema),
  AsyncErrorHandler.wrap(controller.exportVisaApplicationsReport),
);

router.get(
  "/reports/health-checks",
  validateQuery(clientServiceHealthChecksQuerySchema),
  AsyncErrorHandler.wrap(controller.getHealthChecksReport),
);

router.get(
  "/reports/health-checks/export",
  validateQuery(clientServiceHealthChecksQuerySchema),
  AsyncErrorHandler.wrap(controller.exportHealthChecksReport),
);

router.get(
  "/reports/rv-applications",
  validateQuery(clientServiceRvApplicationsQuerySchema),
  AsyncErrorHandler.wrap(controller.getRvApplicationsReport),
);

router.get(
  "/reports/rv-applications/export",
  validateQuery(clientServiceRvApplicationsQuerySchema),
  AsyncErrorHandler.wrap(controller.exportRvApplicationsReport),
);

router.get(
  "/reports/renewals",
  validateQuery(clientServiceRenewalsQuerySchema),
  AsyncErrorHandler.wrap(controller.getRenewalsReport),
);

router.get(
  "/reports/renewals/export",
  validateQuery(clientServiceRenewalsQuerySchema),
  AsyncErrorHandler.wrap(controller.exportRenewalsReport),
);

router.get(
  "/reports/cancellations",
  validateQuery(clientServiceCancellationsQuerySchema),
  AsyncErrorHandler.wrap(controller.getCancellationsReport),
);

router.get(
  "/reports/cancellations/export",
  validateQuery(clientServiceCancellationsQuerySchema),
  AsyncErrorHandler.wrap(controller.exportCancellationsReport),
);

router.get(
  "/reports/visa-cancellations",
  validateQuery(clientServiceVisaCancellationsQuerySchema),
  AsyncErrorHandler.wrap(controller.getVisaCancellationsReport),
);

router.get(
  "/reports/visa-cancellations/export",
  validateQuery(clientServiceVisaCancellationsQuerySchema),
  AsyncErrorHandler.wrap(controller.exportVisaCancellationsReport),
);

router.get(
  "/reports/other-requests/:tab",
  validateParams(clientServiceOtherRequestsParamSchema),
  validateQuery(clientServiceOtherRequestsQuerySchema),
  AsyncErrorHandler.wrap(controller.getOtherRequestsReport),
);

router.get(
  "/reports/other-requests/:tab/export",
  validateParams(clientServiceOtherRequestsParamSchema),
  validateQuery(clientServiceOtherRequestsQuerySchema),
  AsyncErrorHandler.wrap(controller.exportOtherRequestsReport),
);

router.get(
  "/reports/division-level/:tab",
  validateParams(clientServiceDivisionLevelParamSchema),
  validateQuery(clientServiceDivisionLevelQuerySchema),
  AsyncErrorHandler.wrap(controller.getDivisionLevelReport),
);

router.get(
  "/reports/division-level/:tab/export",
  validateParams(clientServiceDivisionLevelParamSchema),
  validateQuery(clientServiceDivisionLevelQuerySchema),
  AsyncErrorHandler.wrap(controller.exportDivisionLevelReport),
);

router.get(
  "/reports/aging",
  validateQuery(clientServiceAgingQuerySchema),
  AsyncErrorHandler.wrap(controller.getAgingReport),
);

router.get(
  "/reports/aging/export",
  validateQuery(clientServiceAgingQuerySchema),
  AsyncErrorHandler.wrap(controller.exportAgingReport),
);

export default router;
