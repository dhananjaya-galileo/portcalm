// backend/src/modules/contractsReports/routes/localContract.routes.ts

import express from "express";
import { LocalContractController } from "../controllers/localContract.controller";

const router = express.Router();
const contractController = new LocalContractController();

// Single endpoint: Generates PDF and downloads it immediately
router.post(
  "/:candidateId/generate",
  contractController.generateAndDownloadContract,
);

export default router;
