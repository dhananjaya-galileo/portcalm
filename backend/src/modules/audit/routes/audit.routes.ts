import { Router } from "express";
import { authenticate } from "../../../middlewares/auth.middleware";
import { requireRole } from "../../../middlewares/role.middleware";
import { AsyncErrorHandler } from "../../../middlewares/catchAsyncError.middleware";
import { Role } from "../../../config/roles";
import { AuditController } from "../controllers/audit.controller";

const router = Router();
const auditController = new AuditController();

const AUDIT_ALLOWED_ROLES = [
  Role.SUPER_ADMIN,
  Role.HR_MANAGER,
  Role.SENIOR_MANAGER_HR,
  Role.GENERAL_HR_MANAGER,
  Role.CEO,
  Role.COO,
  Role.GM,
  Role.GENERAL_HR_MANAGER,
];

/**
 * GET /api/v1/audit-logs/stats
 * Summary statistics: total logs, today's count, breakdown by action & entity
 */
router.get(
  "/stats",
  authenticate,
  requireRole(AUDIT_ALLOWED_ROLES),
  AsyncErrorHandler.wrap(async (req, res) => {
    const data = await auditController.getStats(req, res);
    res.status(200).json(data);
  }),
);

/**
 * GET /api/v1/audit-logs
 * Paginated list with optional filters:
 *   ?page=1&limit=20&entity=User&action=CREATE&userEmail=...&role=...&startDate=...&endDate=...&search=...
 */
router.get(
  "/",
  authenticate,
  requireRole(AUDIT_ALLOWED_ROLES),
  AsyncErrorHandler.wrap(async (req, res) => {
    const data = await auditController.getLogs(req, res);
    res.status(200).json(data);
  }),
);

/**
 * GET /api/v1/audit-logs/emails
 * Distinct performer emails (supports ?search=... for filtering)
 */
router.get(
  "/emails",
  authenticate,
  requireRole(AUDIT_ALLOWED_ROLES),
  AsyncErrorHandler.wrap(async (req, res) => {
    const data = await auditController.getEmails(req, res);
    res.status(200).json(data);
  }),
);

/**
 * GET /api/v1/audit-logs/user-timeline?email=...
 * Full activity timeline for a user: their audit logs + approval transactions.
 * Resolves candidate.id from email so onboarding-form entity logs are included.
 */
router.get(
  "/user-timeline",
  authenticate,
  requireRole(AUDIT_ALLOWED_ROLES),
  AsyncErrorHandler.wrap(async (req, res) => {
    const data = await auditController.getUserTimeline(req, res);
    res.status(200).json(data);
  }),
);

/**
 * GET /api/v1/audit-logs/last-logins
 * Paginated list of users with their last login timestamps
 *   ?page=1&limit=20&search=...&role=...
 */
router.get(
  "/last-logins",
  authenticate,
  requireRole(AUDIT_ALLOWED_ROLES),
  AsyncErrorHandler.wrap(async (req, res) => {
    const data = await auditController.getLastLogins(req, res);
    res.status(200).json(data);
  }),
);

/**
 * GET /api/v1/audit-logs/login-history?userId=...&page=1&limit=20
 * Paginated login history for a specific user, sourced from RefreshToken records
 */
router.get(
  "/login-history",
  authenticate,
  requireRole(AUDIT_ALLOWED_ROLES),
  AsyncErrorHandler.wrap(async (req, res) => {
    const data = await auditController.getLoginHistory(req, res);
    res.status(200).json(data);
  }),
);

/**
 * GET /api/v1/audit-logs/email-logs
 * Cursor-paginated Brevo transactional email event log (delivered/opened/bounced/etc.),
 * fetched live from Brevo's own API — not stored in our DB. Restricted to events sent
 * from this app's own Brevo sender (ENV.BREVO_SENDER_EMAIL), since the Brevo account is
 * shared with other systems. Use `nextOffset` from the previous response as `offset` to
 * fetch the next page.
 *   ?offset=0&limit=20&email=...&event=delivered&startDate=YYYY-MM-DD&endDate=YYYY-MM-DD
 */
router.get(
  "/email-logs",
  authenticate,
  requireRole([Role.SUPER_ADMIN]),
  AsyncErrorHandler.wrap(async (req, res) => {
    const data = await auditController.getEmailLogs(req, res);
    res.status(200).json(data);
  }),
);

/**
 * GET /api/v1/audit-logs/email-logs/:messageId/content
 * Full content of one sent email (HTML body + its own event timeline),
 * fetched live from Brevo — the same detail view Brevo's dashboard shows.
 */
router.get(
  "/email-logs/:messageId/content",
  authenticate,
  requireRole([Role.SUPER_ADMIN]),
  AsyncErrorHandler.wrap(async (req, res) => {
    const data = await auditController.getEmailLogContent(req, res);
    res.status(200).json(data);
  }),
);

/**
 * GET /api/v1/audit-logs/:id
 * Single audit log detail (includes full before/after state)
 */
router.get(
  "/:id",
  authenticate,
  requireRole(AUDIT_ALLOWED_ROLES),
  AsyncErrorHandler.wrap(async (req, res) => {
    const data = await auditController.getLogById(req, res);
    res.status(200).json(data);
  }),
);

export default router;
