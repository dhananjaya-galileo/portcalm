import { Router } from "express";

import { authenticate } from "../../../middlewares/auth.middleware";
import { requireRole } from "../../../middlewares/role.middleware";
import { Role } from "../../../config/roles";
import { AsyncErrorHandler } from "../../../middlewares/catchAsyncError.middleware";
import { uploadLocalStorage } from "../../../middlewares/upload.middleware";
import { VisaCancellationController } from "../controller/visa-cancellation.controller";

const router = Router();
const controller = new VisaCancellationController();

router.use(authenticate);

// Visa Team
router.get(
    "/eligible-employees",
    requireRole([Role.VISA_TEAM, Role.VISA_TEAM_HEAD]),
    AsyncErrorHandler.wrap(async (req, res) => {
        const data = await controller.getEligibleEmployees(req, res);
        res.status(200).json(data);
    })
);

router.post(
    "/create-batch",
    requireRole([Role.VISA_TEAM, Role.VISA_TEAM_HEAD]),
    AsyncErrorHandler.wrap(async (req, res) => {
        const data = await controller.createBatch(req, res);
        res.status(201).json(data);
    })
);

router.get(
    "/batches",
    requireRole([Role.VISA_TEAM, Role.VISA_TEAM_HEAD, Role.GM, Role.GENERAL_HR_MANAGER, Role.SUPER_ADMIN]),
    AsyncErrorHandler.wrap(async (req, res) => {
        const data = await controller.getBatches(req, res);
        res.status(200).json(data);
    })
);

// Documents
router.get(
    "/batch/:batchId/pdf",
    requireRole([Role.VISA_TEAM, Role.VISA_TEAM_HEAD, Role.GM, Role.GENERAL_HR_MANAGER, Role.SUPER_ADMIN]),
    AsyncErrorHandler.wrap(async (req, res) => {
        await controller.getBatchRequestPdf(req, res);
    })
);

// GM - Operations approval authority for visa cancellation
router.post(
    "/batch/:batchId/approve",
    requireRole([Role.GM, Role.GENERAL_HR_MANAGER]),
    uploadLocalStorage.single("signature"),
    AsyncErrorHandler.wrap(async (req, res) => {
        const data = await controller.gmApproveBatch(req, res);
        res.status(200).json(data);
    })
);

export default router;