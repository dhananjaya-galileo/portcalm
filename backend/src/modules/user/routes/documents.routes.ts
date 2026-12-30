import { Router } from "express";
import { UserSignController } from "../controllers/userSign.controller";
import { AsyncErrorHandler } from "../../../middlewares/catchAsyncError.middleware";
import { authenticate } from "../../../middlewares/auth.middleware";
import { requireRole } from "../../../middlewares/role.middleware";
import { Role } from "../../../config/roles";
import {
  uploadLocalStorage,
  handleMulterError,
} from "../../../middlewares/upload.middleware";

const router = Router();
const controller = new UserSignController();

const ALLOWED_ROLES = [
  Role.VISA_TEAM,
  Role.VISA_TEAM_HEAD,
  Role.DIVISION_HEAD,
  Role.COO,
  Role.CEO,
  Role.SENIOR_MANAGER_HR,
  Role.GENERAL_HR_MANAGER,
  Role.GM,
  Role.GENERAL_HR_MANAGER,
];

router.post(
  "/upload",
  authenticate,
  requireRole(ALLOWED_ROLES),
  uploadLocalStorage.single("userSign"),
  handleMulterError,
  AsyncErrorHandler.wrap(async (req, res, _next) => {
    const result = await controller.upload(req, res);
    return res.status(201).json(result);
  })
);

router.get(
  "/",
  authenticate,
  requireRole(ALLOWED_ROLES),
  AsyncErrorHandler.wrap(async (req, res, _next) => {
    const result = await controller.list(req, res);
    return res.status(200).json(result);
  })
);

router.get(
  "/:id/view",
  authenticate,
  requireRole(ALLOWED_ROLES),
  AsyncErrorHandler.wrap(async (req, res, _next) => {
    const result = await controller.view(req, res);
    return res.status(200).json(result);
  })
);

router.put(
  "/:id",
  authenticate,
  requireRole(ALLOWED_ROLES),
  uploadLocalStorage.single("userSign"),
  handleMulterError,
  AsyncErrorHandler.wrap(async (req, res, _next) => {
    const result = await controller.edit(req, res);
    return res.status(200).json(result);
  })
);

export default router;
