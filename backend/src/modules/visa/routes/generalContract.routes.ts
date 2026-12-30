import express from "express";
import { AsyncErrorHandler } from "../../../middlewares/catchAsyncError.middleware";
import { authenticate } from "../../../middlewares/auth.middleware";
import { VisaCommonController } from "../controller/visaCommon.controller";
import { requireRole } from "../../../middlewares/role.middleware";
import { Role } from "../../../config/roles";
import { handleMulterError, uploadLocalStorage } from "../../../middlewares/upload.middleware";

const router = express.Router();
const commonController = new VisaCommonController();

router.get(
  "/general-contract/employees",
  authenticate,
  requireRole([Role.CEO, Role.COO, Role.GM, Role.GENERAL_HR_MANAGER]),
  AsyncErrorHandler.wrap(async (req, res) => {
    const data = await commonController.getGeneralContractEmployees(req, res);
    res.status(200).json(data);
  }),
);

router.post(
  "/general-contract/approve",
  authenticate,
  requireRole([Role.CEO, Role.COO, Role.GM, Role.GENERAL_HR_MANAGER]),
  uploadLocalStorage.single("signature"),
  handleMulterError,
  AsyncErrorHandler.wrap(async (req, res) => {
    const data = await commonController.approveGeneralContracts(req, res);
    res.status(200).json(data);
  }),
);

router.get(
  "/general-contract/:employeeId/pdf-url",
  authenticate,
  requireRole([Role.CEO, Role.COO, Role.GM, Role.GENERAL_HR_MANAGER, Role.VISA_TEAM_HEAD, Role.VISA_TEAM, Role.SUPER_ADMIN]),
  AsyncErrorHandler.wrap(async (req, res) => {
    const data = await commonController.getGeneralContractPdfUrl(req, res);
    res.status(200).json(data);
  }),
);

router.post(
  "/general-contract/:employeeId/generate",
  authenticate,
  requireRole([Role.VISA_TEAM_HEAD, Role.VISA_TEAM, Role.SUPER_ADMIN]),
  AsyncErrorHandler.wrap(async (req, res) => {
    const data = await commonController.generateGeneralContract(req, res);
    res.status(200).json(data);
  }),
);

export default router;
