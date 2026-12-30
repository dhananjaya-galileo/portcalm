import { Router } from "express";
import { AsyncErrorHandler } from "../../../middlewares/catchAsyncError.middleware";
import { authenticate } from "../../../middlewares/auth.middleware";
import { requireRole } from "../../../middlewares/role.middleware";
import { validate } from "../../../middlewares/validate.middleware";
import { handleMulterError, uploadLocalStorage } from "../../../middlewares/upload.middleware";
import { Role } from "../../../config/roles";
import { OfficialLetterController } from "../controllers/officialLetter.controller";
import {
  CancelWithdrawLetterDecisionSchema,
  CancelWithdrawLetterSchema,
  CreateLetterTypeSchema,
  RejectSchema,
  RaiseRequestSchema,
  RaiseForEmployeeSchema,
  ToggleLetterTypeSchema,
  UpdateLetterTypeRolesSchema,
  UpdateLetterTypeSignApproveSchema,
} from "../validators/officialLetter.schema";

const router = Router({ mergeParams: true });
const controller = new OfficialLetterController();

/* -------------------------------------------------------------------------- */
/*                     LETTER TYPES — Super Admin                             */
/* -------------------------------------------------------------------------- */

router.post(
  "/types",
  authenticate,
  requireRole([Role.SUPER_ADMIN]),
  validate(CreateLetterTypeSchema),
  AsyncErrorHandler.wrap(async (req, res) => {
    const data = await controller.createLetterType(req, res);
    res.status(201).json(data);
  }),
);

router.get(
  "/types",
  authenticate,
  requireRole([
    Role.SUPER_ADMIN,
    Role.EMPLOYEE,
    Role.DIVISION_ER,
    Role.DIVISION_HEAD,
    Role.HRBP,
    Role.HRBP_HEAD,
    Role.HR_OPS,
  ]),
  AsyncErrorHandler.wrap(async (req, res) => {
    const data = await controller.getLetterTypes(req, res);
    res.status(200).json(data);
  }),
);

router.patch(
  "/types/:id/toggle",
  authenticate,
  requireRole([Role.SUPER_ADMIN]),
  validate(ToggleLetterTypeSchema),
  AsyncErrorHandler.wrap(async (req, res) => {
    const data = await controller.toggleLetterType(req, res);
    res.status(200).json(data);
  }),
);

router.patch(
  "/types/:id/roles",
  authenticate,
  requireRole([Role.SUPER_ADMIN]),
  validate(UpdateLetterTypeRolesSchema),
  AsyncErrorHandler.wrap(async (req, res) => {
    const data = await controller.updateLetterTypeRoles(req, res);
    res.status(200).json(data);
  }),
);

router.patch(
  "/types/:id/approver",
  authenticate,
  requireRole([Role.SUPER_ADMIN]),
  validate(UpdateLetterTypeSignApproveSchema),
  AsyncErrorHandler.wrap(async (req, res) => {
    const data = await controller.updateLetterTypeApprover(req, res);
    res.status(200).json(data);
  }),
);

/* -------------------------------------------------------------------------- */
/*                     EMPLOYEE — Self-service requests                       */
/* -------------------------------------------------------------------------- */

router.post(
  "/request",
  authenticate,
  requireRole([Role.EMPLOYEE]),
  validate(RaiseRequestSchema),
  AsyncErrorHandler.wrap(async (req, res) => {
    const data = await controller.raiseRequest(req, res);
    res.status(201).json(data);
  }),
);

router.get(
  "/my-requests",
  authenticate,
  requireRole([Role.EMPLOYEE]),
  AsyncErrorHandler.wrap(async (req, res) => {
    const data = await controller.getMyRequests(req, res);
    res.status(200).json(data);
  }),
);

router.patch(
  "/:id/acknowledge",
  authenticate,
  requireRole([Role.EMPLOYEE]),
  AsyncErrorHandler.wrap(async (req, res) => {
    const data = await controller.acknowledgeRequest(req, res);
    res.status(200).json(data);
  }),
);

/* -------------------------------------------------------------------------- */
/*       ER / HRBP / HRBP Head — Raise request on behalf of an employee      */
/* -------------------------------------------------------------------------- */

router.post(
  "/raise-for-employee",
  authenticate,
  requireRole([Role.DIVISION_ER, Role.DIVISION_HEAD, Role.HRBP, Role.HRBP_HEAD, Role.HR_OPS, Role.SUPER_ADMIN]),
  validate(RaiseForEmployeeSchema),
  AsyncErrorHandler.wrap(async (req, res) => {
    const data = await controller.raiseRequestForEmployee(req, res);
    res.status(201).json(data);
  }),
);

/* -------------------------------------------------------------------------- */
/*                  DIVISION ER — View requests (read-only)                   */
/* -------------------------------------------------------------------------- */

router.get(
  "/er/all",
  authenticate,
  requireRole([Role.DIVISION_ER, Role.DIVISION_HEAD, Role.SUPER_ADMIN]),
  AsyncErrorHandler.wrap(async (req, res) => {
    const data = await controller.getAllRequestsForEr(req, res);
    res.status(200).json(data);
  }),
);

/* -------------------------------------------------------------------------- */
/*                  HRBP — View requests (read-only)                          */
/* -------------------------------------------------------------------------- */

router.get(
  "/hrbp/all",
  authenticate,
  requireRole([Role.HRBP, Role.HRBP_HEAD, Role.SUPER_ADMIN]),
  AsyncErrorHandler.wrap(async (req, res) => {
    const data = await controller.getAllRequestsForHrbp(req, res);
    res.status(200).json(data);
  }),
);

/* -------------------------------------------------------------------------- */
/*                     HR OPS — Generate Letter                               */
/* -------------------------------------------------------------------------- */

router.get(
  "/hr-ops/pending",
  authenticate,
  requireRole([Role.HR_OPS, Role.HR_MANAGER, Role.SUPER_ADMIN]),
  AsyncErrorHandler.wrap(async (req, res) => {
    const data = await controller.getPendingGenerationRequests(req, res);
    res.status(200).json(data);
  }),
);

router.get(
  "/hr-ops/all",
  authenticate,
  requireRole([Role.HR_OPS, Role.HR_MANAGER, Role.SUPER_ADMIN]),
  AsyncErrorHandler.wrap(async (req, res) => {
    const data = await controller.getAllRequestsForHrOps(req, res);
    res.status(200).json(data);
  }),
);

// Manual upload
router.post(
  "/:id/upload",
  authenticate,
  requireRole([Role.HR_OPS, Role.HR_MANAGER, Role.SUPER_ADMIN]),
  uploadLocalStorage.single("letter"),
  handleMulterError,
  AsyncErrorHandler.wrap(async (req, res) => {
    const data = await controller.uploadLetter(req, res);
    res.status(200).json(data);
  }),
);

// Auto-generate from template
router.post(
  "/:id/generate",
  authenticate,
  requireRole([Role.HR_OPS, Role.HR_MANAGER, Role.SUPER_ADMIN]),
  AsyncErrorHandler.wrap(async (req, res) => {
    const data = await controller.generateFromTemplate(req, res);
    res.status(200).json(data);
  }),
);

/* -------------------------------------------------------------------------- */
/*              Approver Role — View & Approve pending letters                 */
/* -------------------------------------------------------------------------- */

router.get(
  "/pending-approval",
  authenticate,
  requireRole([
    Role.SENIOR_MANAGER_HR,
    Role.GM,
    Role.CEO,
    Role.COO,
    Role.GENERAL_HR_MANAGER,
    Role.SUPER_ADMIN,
  ]),
  AsyncErrorHandler.wrap(async (req, res) => {
    const data = await controller.getPendingApprovalRequests(req, res);
    res.status(200).json(data);
  }),
);

router.get(
  "/approver/all",
  authenticate,
  requireRole([
    Role.SENIOR_MANAGER_HR,
    Role.GM,
    Role.CEO,
    Role.COO,
    Role.GENERAL_HR_MANAGER,
    Role.SUPER_ADMIN,
  ]),
  AsyncErrorHandler.wrap(async (req, res) => {
    const data = await controller.getAllForApproverRole(req, res);
    res.status(200).json(data);
  }),
);

router.patch(
  "/:id/approve",
  authenticate,
  requireRole([
    Role.SENIOR_MANAGER_HR,
    Role.GM,
    Role.CEO,
    Role.COO,
    Role.GENERAL_HR_MANAGER,
    Role.SUPER_ADMIN,
  ]),
  AsyncErrorHandler.wrap(async (req, res) => {
    const data = await controller.approveRequest(req, res);
    res.status(200).json(data);
  }),
);

/* -------------------------------------------------------------------------- */
/*        HR Ops (at generation) / approver (at approval) — Reject            */
/* -------------------------------------------------------------------------- */

router.patch(
  "/:id/reject",
  authenticate,
  requireRole([
    Role.HR_OPS,
    Role.HR_MANAGER,
    Role.SENIOR_MANAGER_HR,
    Role.GM,
    Role.CEO,
    Role.COO,
    Role.GENERAL_HR_MANAGER,
    Role.SUPER_ADMIN,
  ]),
  validate(RejectSchema),
  AsyncErrorHandler.wrap(async (req, res) => {
    const data = await controller.rejectRequest(req, res);
    res.status(200).json(data);
  }),
);

/* -------------------------------------------------------------------------- */
/*                     Cancel / withdraw a request                            */
/* -------------------------------------------------------------------------- */

// Requester: employee (own request), Division ER, HRBP, HRBP Head, Division Head (immediate)
router.post(
  "/:id/cancel-or-withdraw",
  authenticate,
  requireRole([Role.EMPLOYEE, Role.DIVISION_ER, Role.HRBP, Role.HRBP_HEAD, Role.DIVISION_HEAD]),
  validate(CancelWithdrawLetterSchema),
  AsyncErrorHandler.wrap(async (req, res) => {
    const data = await controller.cancelOrWithdraw(req, res);
    res.status(200).json(data);
  }),
);

// Division Head: pending and decided cancellations in their scope
router.get(
  "/cancel-withdrawals",
  authenticate,
  requireRole([Role.DIVISION_HEAD]),
  AsyncErrorHandler.wrap(async (req, res) => {
    const data = await controller.getCancelWithdrawals(req, res);
    res.status(200).json(data);
  }),
);

router.patch(
  "/:id/cancel-withdraw/approve",
  authenticate,
  requireRole([Role.DIVISION_HEAD]),
  validate(CancelWithdrawLetterDecisionSchema),
  AsyncErrorHandler.wrap(async (req, res) => {
    const data = await controller.approveCancelWithdraw(req, res);
    res.status(200).json(data);
  }),
);

router.patch(
  "/:id/cancel-withdraw/reject",
  authenticate,
  requireRole([Role.DIVISION_HEAD]),
  validate(CancelWithdrawLetterDecisionSchema),
  AsyncErrorHandler.wrap(async (req, res) => {
    const data = await controller.rejectCancelWithdraw(req, res);
    res.status(200).json(data);
  }),
);

export default router;
