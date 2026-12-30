import express from "express";
import localContractRoutes from "./localContract.routes";
import offerLetterRoutes from "./generateOfferLetter.routes";
import dieRequestLetterRoutes from "./dieRequestReport.routes";
import generalContractRoutes from "./generateGeneralContract.routes";
import generatePCECRequestRoutes from "./generatePCECRequest.routes";
import generateWorkOrderReferenceRoutes from "./generateWorkOrderReference.routes";
import generateRecommendationLetterRoutes from "./recommendationLetter.routes";

const router = express.Router();

router.use("/local-contracts", localContractRoutes);
router.use("/:candidateId/documents", offerLetterRoutes);
router.use("/:candidateId/documents", dieRequestLetterRoutes);
router.use("/:candidateId/documents", generateRecommendationLetterRoutes);

router.use("/:candidateId/documents", generalContractRoutes);
router.use("/:candidateId/documents", generatePCECRequestRoutes);
router.use("/:candidateId/documents", generateWorkOrderReferenceRoutes);

export default router;
