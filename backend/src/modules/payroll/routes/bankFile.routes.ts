import { Router } from "express";
import { BankFileController } from "../controllers/bankFile.controller";
import { AsyncErrorHandler } from "../../../middlewares/catchAsyncError.middleware";
import { authenticate } from "../../../middlewares/auth.middleware";
import { requireRole } from "../../../middlewares/role.middleware";
import { Role } from "../../../config/roles";

const router = Router({ mergeParams: true });
const controller = new BankFileController();

const GENERATE_ROLES = [
  Role.SUPER_ADMIN,
  Role.PAYROLL_HEAD,
];

const VIEW_ROLES = [
  ...GENERATE_ROLES,
  Role.PAYROLL_ADMINISTRATOR,
  Role.PAYROLL_COMPLIANCE_OFFICER,
];

/* -------------------------- GENERATE BANK FILE --------------------------- */

router.post(
  "/generate",
  authenticate,
  requireRole(GENERATE_ROLES),
  AsyncErrorHandler.wrap(async (req, res) => {
    await controller.generate(req, res);
    // Response is handled directly in controller (CSV stream)
  }),
);

/* ----------------------- GET BANK FILES BY CYCLE ------------------------- */

router.get(
  "/cycle/:cycleId",
  authenticate,
  requireRole(VIEW_ROLES),
  AsyncErrorHandler.wrap(async (req, res) => {
    const data = await controller.getByCycle(req, res);
    res.status(200).json(data);
  }),
);

export default router;
