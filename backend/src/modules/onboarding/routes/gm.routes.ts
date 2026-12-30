import { Router } from "express";
import { AsyncErrorHandler } from "../../../middlewares/catchAsyncError.middleware";
import { authenticate } from "../../../middlewares/auth.middleware";
import { requireRole } from "../../../middlewares/role.middleware";
import { Role } from "../../../config/roles";
import { GmController } from "../controllers/gm.controller";
import { uploadLocalStorage } from "../../../middlewares/upload.middleware";

const router = Router({ mergeParams: true });
const gmController = new GmController();

/* -------------------------------------------------------------------------- */
/*                               DIVISIONS                                   */
/* -------------------------------------------------------------------------- */

router.post(
  "/approve",
  authenticate,
  //   validate(CreateCandidateSchema),
  requireRole([Role.GM, Role.GENERAL_HR_MANAGER]),
  uploadLocalStorage.fields([{ name: "signedImg", maxCount: 1 }]),
  AsyncErrorHandler.wrap(async (req, res, _next) => {
    const data = await gmController.approve(req, res);
    res.status(200).json(data);
  }),
);

router.get(
  "/get-employee-contract",
  authenticate,
  //   validate(CreateCandidateSchema),
  requireRole([Role.GM, Role.GENERAL_HR_MANAGER]),
  AsyncErrorHandler.wrap(async (req, res, _next) => {
    await gmController.getEmployeeContract(req, res);
    // res.status(200).json(data);
  }),
);

export default router;
