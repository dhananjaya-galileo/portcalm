import { Router } from "express";
import { AsyncErrorHandler } from "../../../middlewares/catchAsyncError.middleware";
import { requireRole } from "../../../middlewares/role.middleware";
import { authenticate } from "../../../middlewares/auth.middleware";
import { Role } from "../../../config/roles";
import { DivisionsRepository } from "../repositories/divisions.repository";

const router = Router();
const divisionsRepository = new DivisionsRepository();

router.get(
  "/get-all",
  authenticate,
  requireRole([
    Role.SUPER_ADMIN,
    Role.VISA_TEAM_HEAD,
    Role.VISA_TEAM,
    Role.VISA_REVIEWER,
    Role.VISA_APPROVER,
    Role.POEA_VISA_PROCESSOR,
    Role.FINANCE_HEAD,
    Role.FINANCE_TEAM,
    Role.SENIOR_MANAGER_HR,
    Role.GM,
    Role.CEO,
    Role.COO,
    Role.GENERAL_HR_MANAGER,
    Role.HRBP,
    Role.HRBP_HEAD,
    Role.PAYROLL_HEAD,
    Role.PAYROLL_TEAM,
    Role.DIVISION_ER,
    Role.DIVISION_HEAD,
  ]),
  AsyncErrorHandler.wrap(async (_req, res) => {
    const data = await divisionsRepository.getDivisionsWithSubdivisions();
    res.status(200).json({ success: true, data });
  })
);

export default router;
