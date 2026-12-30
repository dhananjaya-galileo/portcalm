import { Router } from "express";
import { ResignationController } from "../controller/resignation.controller";
import { authenticate } from "../../../middlewares/auth.middleware";
import { requireRole } from "../../../middlewares/role.middleware";
import { validate } from "../../../middlewares/validate.middleware";
import { AsyncErrorHandler } from "../../../middlewares/catchAsyncError.middleware";
import { Role } from "../../../config/roles";
import multer from "multer";
import {
  ResignationCancelWithdrawSchema,
  ResignationCancelWithdrawDecisionSchema,
} from "../validators/resignationCancelWithdraw.schema";

const ALLOWED_MIME_TYPES = [
    "application/pdf",
];

const upload = multer({
    storage: multer.memoryStorage(),
    limits: { fileSize: 5 * 1024 * 1024 }, // 5 MB
    fileFilter: (_req, file, cb) => {
        if (ALLOWED_MIME_TYPES.includes(file.mimetype)) {
            cb(null, true);
        } else {
            cb(new Error("Only PDF files are allowed."));
        }
    },
});

const router = Router();
const resignationController = new ResignationController();

router.use(authenticate);

// Employee endpoints
router.post(
    "/employee/:employeeId",
    upload.single("resignationFile"),
    AsyncErrorHandler.wrap(async (req, res) => {
        const data = await resignationController.submitResignation(req, res);
        res.status(201).json(data);
    })
);

router.get(
    "/employee/:employeeId",
    AsyncErrorHandler.wrap(async (req, res) => {
        const data = await resignationController.getEmployeeResignations(req, res);
        res.status(200).json(data);
    })
);

// Approval endpoints
router.post(
    "/review/:resignationId/division-er",
    requireRole([Role.DIVISION_ER]),
    AsyncErrorHandler.wrap(async (req, res) => {
        const data = await resignationController.divisionErReview(req, res);
        res.status(200).json(data);
    })
);

router.post(
    "/review/:resignationId/supervisor",
    AsyncErrorHandler.wrap(async (req, res) => {
        const data = await resignationController.supervisorReview(req, res);
        res.status(200).json(data);
    })
);

router.post(
    "/review/:resignationId/division-head",
    requireRole([Role.DIVISION_HEAD]),
    AsyncErrorHandler.wrap(async (req, res) => {
        const data = await resignationController.divisionHeadReview(req, res);
        res.status(200).json(data);
    })
);

router.get(
    "/division-er/pending",
    requireRole([Role.DIVISION_ER]),
    AsyncErrorHandler.wrap(async (req, res) => {
        const data = await resignationController.getPendingDivisionEr(req, res);
        res.status(200).json(data);
    })
);

router.get(
    "/division-er",
    requireRole([Role.DIVISION_ER]),
    AsyncErrorHandler.wrap(async (req, res) => {
        const data = await resignationController.getDivisionEr(req, res);
        res.status(200).json(data);
    })
);

router.get(
    "/supervisor/pending",
    AsyncErrorHandler.wrap(async (req, res) => {
        const data = await resignationController.getPendingSupervisor(req, res);
        res.status(200).json(data);
    })
);

router.get(
    "/supervisor",
    AsyncErrorHandler.wrap(async (req, res) => {
        const data = await resignationController.getSupervisor(req, res);
        res.status(200).json(data);
    })
);

router.get(
    "/division-head/pending",
    requireRole([Role.DIVISION_HEAD]),
    AsyncErrorHandler.wrap(async (req, res) => {
        const data = await resignationController.getPendingDivisionHead(req, res);
        res.status(200).json(data);
    })
);

router.get(
    "/division-head",
    requireRole([Role.DIVISION_HEAD]),
    AsyncErrorHandler.wrap(async (req, res) => {
        const data = await resignationController.getDivisionHead(req, res);
        res.status(200).json(data);
    })
);

router.get(
    "/file/:resignationId",
    AsyncErrorHandler.wrap(async (req, res) => {
        await resignationController.getResignationFile(req, res);
    })
);

// ── CANCEL / WITHDRAW ───────────────────────────────────────────────────────

/** POST /resignations/:id/cancel-or-withdraw — Employee/Supervisor requests it; Division Head/Division ER/HRBP/HR Ops/HR Manager can act on behalf */
router.post(
    "/:id/cancel-or-withdraw",
    requireRole([Role.EMPLOYEE, Role.DIVISION_HEAD, Role.DIVISION_ER, Role.HRBP, Role.HRBP_HEAD, Role.HR_OPS, Role.HR_MANAGER]),
    validate(ResignationCancelWithdrawSchema),
    AsyncErrorHandler.wrap(async (req, res) => {
        const data = await resignationController.cancelOrWithdraw(req, res);
        res.status(200).json(data);
    })
);

/** GET /resignations/cancel-withdrawals — Division Head sees pending + decided cancel/withdraw requests, paginated. Division ER/HRBP/HR Ops have read-only visibility. */
router.get(
    "/cancel-withdrawals",
    requireRole([Role.DIVISION_HEAD, Role.DIVISION_ER, Role.HRBP, Role.HRBP_HEAD, Role.HR_OPS]),
    AsyncErrorHandler.wrap(async (req, res) => {
        const data = await resignationController.getCancelWithdrawals(req, res);
        res.status(200).json(data);
    })
);

/** PATCH /resignations/:id/cancel-withdraw/approve — Division Head approves a pending request */
router.patch(
    "/:id/cancel-withdraw/approve",
    requireRole([Role.DIVISION_HEAD]),
    validate(ResignationCancelWithdrawDecisionSchema),
    AsyncErrorHandler.wrap(async (req, res) => {
        const data = await resignationController.approveCancelWithdraw(req, res);
        res.status(200).json(data);
    })
);

/** PATCH /resignations/:id/cancel-withdraw/reject — Division Head rejects a pending request */
router.patch(
    "/:id/cancel-withdraw/reject",
    requireRole([Role.DIVISION_HEAD]),
    validate(ResignationCancelWithdrawDecisionSchema),
    AsyncErrorHandler.wrap(async (req, res) => {
        const data = await resignationController.rejectCancelWithdraw(req, res);
        res.status(200).json(data);
    })
);

export default router;