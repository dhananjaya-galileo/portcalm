// backend/src/modules/contractsReports/controller/localContract.controller.ts

import { Request, Response } from "express";
import { LocalContractService } from "../services/localContract.service";

export class LocalContractController {
  private contractService: LocalContractService;

  constructor() {
    this.contractService = new LocalContractService();
    this.generateAndDownloadContract =
      this.generateAndDownloadContract.bind(this);
  }

  async generateAndDownloadContract(req: Request, res: Response): Promise<void> {
    try {
      const candidateId = req.params.candidateId;
      const contractData = req.body;

      if (!contractData.candidateId && candidateId) {
        contractData.candidateId = candidateId;
      }

      const { buffer, fileName, candidateName, mimeType } =
        await this.contractService.generateContractPdf(contractData);

      res.setHeader("Content-Type", mimeType);
      res.setHeader(
        "Content-Disposition",
        `attachment; filename="${fileName}"`,
      );
      res.setHeader("X-Candidate-Name", candidateName);
      res.setHeader(
        "X-Candidate-ID",
        contractData.candidateId || candidateId || "N/A",
      );
      res.setHeader(
        "X-Has-Signature",
        contractData.signatureImage ? "true" : "false",
      );
      res.setHeader("X-Generated-At", new Date().toISOString());

      // Send the buffer directly
      res.send(buffer);

    } catch (error) {
      console.error("Error in contract controller:", error);

      if (!res.headersSent) {
        res.status(500).json({
          success: false,
          error:
            error instanceof Error
              ? error.message
              : "Failed to generate contract",
        });
      }
    }
  }

}
