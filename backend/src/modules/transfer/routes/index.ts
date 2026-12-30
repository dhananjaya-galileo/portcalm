import express from "express";
import hrbpHeadRoutes from "./hrbpHead.routes";
import hrbpRoutes from "./hrbp.routes";
import moveOutRoutes from "./moveOut.routes";
import moveInRoutes from "./moveIn.routes";
import settingsRoutes from "./settings.routes";
import hrOpsLetterRoutes from "./hrOpsLetter.routes";
import finalApprovalRoutes from "./finalApproval.routes";

const router = express.Router();

// HRBP — initiate transfer request
router.use("/hrbp", hrbpRoutes);

// HRBP Head — approve/reject the request (the only approval before the
// Internal Transfer Letter stage, per spec: HRBP -> HRBP Head -> HR Ops)
router.use("/hrbp-head", hrbpHeadRoutes);

// Super Admin — configure the Internal Transfer Letter final approver
router.use("/settings", settingsRoutes);

// HR Ops — generate the Internal Transfer Letter draft
router.use("/hr-ops/letters", hrOpsLetterRoutes);

// Configured approver role — review, sign/approve, or reject the letter
router.use("/final-approval", finalApprovalRoutes);

// Current/old division ER, HRBP, and Division Head — Move-Out checklist + approval
router.use("/move-out", moveOutRoutes);

// New division ER/HRBP — Move-In form
router.use("/move-in", moveInRoutes);

export default router;
