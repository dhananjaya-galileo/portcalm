import { Router } from "express";
import { AsyncErrorHandler } from "../../../middlewares/catchAsyncError.middleware";
import { authenticate } from "../../../middlewares/auth.middleware";
import { requireRole } from "../../../middlewares/role.middleware";
import { allDivisionsReportScope } from "../../../middlewares/allDivisionsReportScope.middleware";
import {
  validateParams,
  validateQuery,
} from "../../../middlewares/validate.middleware";
import { Role } from "../../../config/roles";
import { ClientServiceController } from "../controllers/clientService.controller";
import { HrbpReportsController } from "../controllers/hrbpReports.controller";
import {
  clientServiceAgingQuerySchema,
  clientServiceCancellationsQuerySchema,
  clientServiceCandidatesQuerySchema,
  clientServiceDashboardQuerySchema,
  clientServiceEmployeesQuerySchema,
  clientServiceHealthChecksQuerySchema,
  clientServiceIdParamSchema,
  clientServiceOtherRequestsParamSchema,
  clientServiceOtherRequestsQuerySchema,
  clientServicePoliceClearanceQuerySchema,
  clientServiceRenewalsQuerySchema,
  clientServiceRvApplicationsQuerySchema,
  clientServiceVisaApplicationsQuerySchema,
  clientServiceVisaCancellationsQuerySchema,
} from "../validators/clientService.schema";
import {
  hrbpExtraReportParamSchema,
  hrbpExtraReportQuerySchema,
} from "../validators/hrbpReports.schema";
import { epfTrackingReportQuerySchema } from "../validators/epfTracking.schema";
import { EpfTrackingController } from "../controllers/epfTracking.controller";

const router = Router();
// Shared report endpoints reuse the Client Service controller as-is; the
// allDivisionsReportScope middleware widens their scope to every division.
const reports = new ClientServiceController();
const hrbp = new HrbpReportsController();
const epf = new EpfTrackingController();

router.use(authenticate);
router.use(requireRole([Role.HRBP, Role.HRBP_HEAD]));
router.use(allDivisionsReportScope);

/**
 * ===============================
 * HRBP / HRBP HEAD DASHBOARD REPORTS — READ-ONLY
 * Every division is visible here. Only GET endpoints are exposed (the
 * middleware rejects anything else); actions stay on the HRBP routes, which
 * keep the caller's assigned scope.
 * ===============================
 */

router.get("/scope", AsyncErrorHandler.wrap(hrbp.getScope));

router.get(
  "/dashboard-summary",
  validateQuery(clientServiceDashboardQuerySchema),
  AsyncErrorHandler.wrap(reports.getDashboardSummary),
);

router.get("/nationalities", AsyncErrorHandler.wrap(reports.getNationalities));

router.get("/divisions", AsyncErrorHandler.wrap(reports.getDivisions));

router.get(
  "/employees",
  validateQuery(clientServiceEmployeesQuerySchema),
  AsyncErrorHandler.wrap(reports.getEmployees),
);

// Registered before "/employees/:id" so "export" isn't read as an id.
router.get(
  "/employees/export",
  validateQuery(clientServiceEmployeesQuerySchema),
  AsyncErrorHandler.wrap(reports.exportEmployees),
);

router.get(
  "/employees/:id",
  validateParams(clientServiceIdParamSchema),
  AsyncErrorHandler.wrap(reports.getEmployeeDetails),
);

router.get(
  "/candidates",
  validateQuery(clientServiceCandidatesQuerySchema),
  AsyncErrorHandler.wrap(reports.getCandidates),
);

router.get(
  "/candidates/export",
  validateQuery(clientServiceCandidatesQuerySchema),
  AsyncErrorHandler.wrap(reports.exportCandidates),
);

router.get(
  "/candidates/:id",
  validateParams(clientServiceIdParamSchema),
  AsyncErrorHandler.wrap(reports.getCandidateDetails),
);

router.get(
  "/reports/police-clearance",
  validateQuery(clientServicePoliceClearanceQuerySchema),
  AsyncErrorHandler.wrap(reports.getPoliceClearanceReport),
);

router.get(
  "/reports/police-clearance/export",
  validateQuery(clientServicePoliceClearanceQuerySchema),
  AsyncErrorHandler.wrap(reports.exportPoliceClearanceReport),
);

router.get(
  "/reports/visa-applications",
  validateQuery(clientServiceVisaApplicationsQuerySchema),
  AsyncErrorHandler.wrap(reports.getVisaApplicationsReport),
);

router.get(
  "/reports/visa-applications/export",
  validateQuery(clientServiceVisaApplicationsQuerySchema),
  AsyncErrorHandler.wrap(reports.exportVisaApplicationsReport),
);

router.get(
  "/reports/health-checks",
  validateQuery(clientServiceHealthChecksQuerySchema),
  AsyncErrorHandler.wrap(reports.getHealthChecksReport),
);

router.get(
  "/reports/health-checks/export",
  validateQuery(clientServiceHealthChecksQuerySchema),
  AsyncErrorHandler.wrap(reports.exportHealthChecksReport),
);

router.get(
  "/reports/rv-applications",
  validateQuery(clientServiceRvApplicationsQuerySchema),
  AsyncErrorHandler.wrap(reports.getRvApplicationsReport),
);

router.get(
  "/reports/rv-applications/export",
  validateQuery(clientServiceRvApplicationsQuerySchema),
  AsyncErrorHandler.wrap(reports.exportRvApplicationsReport),
);

router.get(
  "/reports/renewals",
  validateQuery(clientServiceRenewalsQuerySchema),
  AsyncErrorHandler.wrap(reports.getRenewalsReport),
);

router.get(
  "/reports/renewals/export",
  validateQuery(clientServiceRenewalsQuerySchema),
  AsyncErrorHandler.wrap(reports.exportRenewalsReport),
);

router.get(
  "/reports/cancellations",
  validateQuery(clientServiceCancellationsQuerySchema),
  AsyncErrorHandler.wrap(reports.getCancellationsReport),
);

router.get(
  "/reports/cancellations/export",
  validateQuery(clientServiceCancellationsQuerySchema),
  AsyncErrorHandler.wrap(reports.exportCancellationsReport),
);

router.get(
  "/reports/visa-cancellations",
  validateQuery(clientServiceVisaCancellationsQuerySchema),
  AsyncErrorHandler.wrap(reports.getVisaCancellationsReport),
);

router.get(
  "/reports/visa-cancellations/export",
  validateQuery(clientServiceVisaCancellationsQuerySchema),
  AsyncErrorHandler.wrap(reports.exportVisaCancellationsReport),
);

router.get(
  "/reports/other-requests/:tab",
  validateParams(clientServiceOtherRequestsParamSchema),
  validateQuery(clientServiceOtherRequestsQuerySchema),
  AsyncErrorHandler.wrap(reports.getOtherRequestsReport),
);

router.get(
  "/reports/other-requests/:tab/export",
  validateParams(clientServiceOtherRequestsParamSchema),
  validateQuery(clientServiceOtherRequestsQuerySchema),
  AsyncErrorHandler.wrap(reports.exportOtherRequestsReport),
);

// HRBP-only reports: rejoins, offer changes, EPF / ETF contribution and
// claims, expat return air tickets.
router.get(
  "/reports/extra/:tab",
  validateParams(hrbpExtraReportParamSchema),
  validateQuery(hrbpExtraReportQuerySchema),
  AsyncErrorHandler.wrap(hrbp.getExtraReport),
);

router.get(
  "/reports/extra/:tab/export",
  validateParams(hrbpExtraReportParamSchema),
  validateQuery(hrbpExtraReportQuerySchema),
  AsyncErrorHandler.wrap(hrbp.exportExtraReport),
);

// EPF / ETF tracking: pending report (every division; rows in the caller's
// assigned sub-divisions have canEdit = true) and its due-day settings.
// Marking items is on /hrbp-epf (assigned sub-divisions only).
router.get(
  "/epf-tracking",
  validateQuery(epfTrackingReportQuerySchema),
  AsyncErrorHandler.wrap(epf.getReport),
);

router.get(
  "/epf-tracking/export",
  validateQuery(epfTrackingReportQuerySchema),
  AsyncErrorHandler.wrap(epf.exportReport),
);

router.get("/epf-tracking/settings", AsyncErrorHandler.wrap(epf.getSettings));

// Pending aging report: shared aging without billing, plus HRBP-only sources.
router.get(
  "/reports/aging",
  validateQuery(clientServiceAgingQuerySchema),
  AsyncErrorHandler.wrap(hrbp.getAgingReport),
);

router.get(
  "/reports/aging/export",
  validateQuery(clientServiceAgingQuerySchema),
  AsyncErrorHandler.wrap(hrbp.exportAgingReport),
);

// Not exposed here: division-level agreements / billing (not in the HRBP
// requirement).

export default router;
