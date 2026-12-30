// workers/pcecApproval.worker.ts
import { Worker, Job } from "bullmq";
import { queueConnection } from "../config/queue.config";
import {
  PcecApprovalJobType,
  PcecApprovalJobData,
} from "../services/queues/pcecApprovalQueue.service";
import { CandidateService } from "../modules/onboarding/services/candidate.service";
import { Logger } from "../utils/logger";

const logger = Logger.getInstance();

const candidateService = new CandidateService();

class PcecApprovalWorker {
  private worker: Worker;

  constructor() {
    this.worker = new Worker(
      "pcec-approval",
      async (job: Job<PcecApprovalJobData>) => {
        logger.info(`Processing PCEC approval job: ${job.name} (ID: ${job.id})`);

        try {
          await this.processJob(job);
          logger.info(`PCEC approval job completed: ${job.name} (ID: ${job.id})`);
        } catch (error) {
          logger.error(`PCEC approval job failed: ${job.name} (ID: ${job.id})`, error);
          throw error;
        }
      },
      {
        connection: queueConnection,
        concurrency: 5,
      },
    );

    this.worker.on("failed", (job, error) => {
      logger.error(`PCEC approval job failed after all retries: jobId=${job?.id} jobName=${job?.name}`, error);
    });
  }

  private async processJob(job: Job<PcecApprovalJobData>): Promise<void> {
    switch (job.name) {
      case PcecApprovalJobType.APPROVE_PCEC_COVER_LETTER:
        await candidateService.approvePcecCoverLetterDocuments(
          job.data.candidateId,
        );
        break;

      default:
        throw new Error(`Unknown PCEC approval job type: ${job.name}`);
    }
  }
}

export const pcecApprovalWorker = new PcecApprovalWorker();
