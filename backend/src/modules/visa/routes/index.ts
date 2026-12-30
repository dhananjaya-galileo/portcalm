import express from "express";
import visaReviewerRoutes from "./visaReviewer.routes";
import visaApproverRoutes from "./visaApprover.routes";
import poeaVisaProcessorRoutes from "./poeaVisaProcessor.routes";
import visaTeamHeadRoutes from "./visaTeamHead.routes";
import ceoApprovalsRoutes from "./ceo.routes";
import visaTeamRoutes from "./visaTeam.routes";
import leBatchRoutes from "./leBatch.routes";
import pcecBatchRoutes from "./pcecBatch.routes";
import hcuBatchRoutes from "./hcuBatch.routes";
import dieBatchRoutes from "./dieBatch.routes";
import rvBatchRoutes from "./rvBatch.routes";
import rvRequestBatchRoutes from "./rvRequestBatch.routes";
import rvRenewalRoutes from "./rvRenewal.routes";
import rvExtensionRoutes from "./rvExtension.routes";
import visaPenaltyRoutes from "./visaPenalty.routes";
import balancePeriodRoutes from "./balancePeriod.routes";
import passportRoutes from "./passport.routes";
import invitationLetterRoutes from "./invitationLetter.routes";
import generalContractRoutes from "./generalContract.routes";
import superAdminVisaRoutes from "./superAdminVisa.routes";

const router = express.Router();

/* -------------------------------------------------------------------------- */
/*                            COMMON ROUTES                                   */
/* -------------------------------------------------------------------------- */

router.use(leBatchRoutes);
router.use(pcecBatchRoutes);
router.use(hcuBatchRoutes);
router.use(dieBatchRoutes);
router.use(rvBatchRoutes);
router.use(rvRequestBatchRoutes);
router.use(rvRenewalRoutes);
router.use(rvExtensionRoutes);
router.use(visaPenaltyRoutes);
router.use(balancePeriodRoutes);
router.use(passportRoutes);
router.use(invitationLetterRoutes);
router.use(generalContractRoutes);

/* -------------------------------------------------------------------------- */
/*                          ROLE-SPECIFIC ROUTES                              */
/* -------------------------------------------------------------------------- */

router.use("/super-admin", superAdminVisaRoutes);

router.use("/:candidateId/visa-approver", visaApproverRoutes);
router.use("/visa-approver", visaApproverRoutes);

router.use("/:candidateId/visa-reviewer", visaReviewerRoutes);
router.use("/visa-reviewer", visaReviewerRoutes);

router.use("/:candidateId/poea-visa-processor", poeaVisaProcessorRoutes);
router.use("/poea-visa-processor", poeaVisaProcessorRoutes);

router.use("/:candidateId/visa-team-head", visaTeamHeadRoutes);
router.use("/visa-team-head", visaTeamHeadRoutes);

router.use("/:candidateId/ceo", ceoApprovalsRoutes);
router.use("/ceo", ceoApprovalsRoutes);

router.use("/:candidateId/visa-team", visaTeamRoutes);
router.use("/visa-team", visaTeamRoutes);

export default router;
