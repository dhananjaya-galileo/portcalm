import { Router } from "express";
import { AsyncErrorHandler } from "../../../middlewares/catchAsyncError.middleware";
// import { DivisionHeadController } from "../controllers/workflowApproval.controller";
import { authenticate } from "../../../middlewares/auth.middleware";
import { requireRole } from "../../../middlewares/role.middleware";
import { Role } from "../../../config/roles";
import { SeniorManagerHrController } from "../controllers/seniorManagerHr.controller";
import { uploadLocalStorage } from "../../../middlewares/upload.middleware";

const router = Router({ mergeParams: true });
const seniorManagerHrController = new SeniorManagerHrController();
// const workflowController = new DivisionHeadController();

/* -------------------------------------------------------------------------- */
/*                               CANDIDATES                                   */
/* -------------------------------------------------------------------------- */

// router.get(
//   "/start",
//   // authenticate,
//   //   validate(CreateCandidateSchema),
//   // requireRole([Role.DIVISION_HEAD]),
//   AsyncErrorHandler.wrap(async (req, res, next) => {
//     const data = await controller.getCandidate(req, res);
//     res.status(200).json(data);
//   }),
// );

router.get(
  "/get-offer-letter",
  authenticate,
  requireRole([Role.SENIOR_MANAGER_HR, Role.GM, Role.GENERAL_HR_MANAGER, Role.SUPER_ADMIN]),
  AsyncErrorHandler.wrap(async (req, res, _next) => {
    await seniorManagerHrController.getOfferLetter(req, res);
    // res.status(200).json(data);
  }),
);

//APPROVALS OF SENIOR MANAGER HR

// router.post(
//   "/approve",
//   authenticate,
//   //   validate(CreateCandidateSchema),
//   uploadLocalStorage.fields([{ name: "signedImg", maxCount: 1 }]),
//   requireRole([Role.SENIOR_MANAGER_HR, Role.GENERAL_HR_MANAGER]),
//   AsyncErrorHandler.wrap(async (req, res, next) => {
//     const data = await seniorManagerHrController.approve(req, res);
//     res.status(200).json(data);
//   }),
// );

//contract approve

router.post(
  "/contract-approve",
  authenticate,
  uploadLocalStorage.fields([{ name: "signedImg", maxCount: 1 }]),
  requireRole([Role.SENIOR_MANAGER_HR, Role.GENERAL_HR_MANAGER]),
  AsyncErrorHandler.wrap(async (req, res, _next) => {
    const data = await seniorManagerHrController.contractApprove(req, res);
    res.status(200).json(data);
  }),
)


router.post(
  "/reject",
  authenticate,
  //   validate(CreateCandidateSchema),
  requireRole([Role.SENIOR_MANAGER_HR, Role.GENERAL_HR_MANAGER]),
  AsyncErrorHandler.wrap(async (req, res, _next) => {
    const data = await seniorManagerHrController.reject(req, res);
    res.status(200).json(data);
  }),
);

router.post(
  "/request-correction",
  authenticate,
  //   validate(CreateCandidateSchema),
  requireRole([Role.SENIOR_MANAGER_HR, Role.GENERAL_HR_MANAGER]),
  AsyncErrorHandler.wrap(async (req, res, _next) => {
    const data = await seniorManagerHrController.requestCorrection(req, res);
    res.status(200).json(data);
  }),
);


export default router;
