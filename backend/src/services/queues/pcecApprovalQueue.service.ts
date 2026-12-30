// services/queues/pcecApprovalQueue.service.ts
import { Queue } from "bullmq";
import {
  queueConnection,
  queueDefaultJobOptions,
} from "../../config/queue.config";

export enum PcecApprovalJobType {
  APPROVE_PCEC_COVER_LETTER = "approve-pcec-cover-letter",
}

export interface PcecApprovalJobData {
  candidateId: string;
  uploadedAt: string; // ISO timestamp of when the cover letter was uploaded
}

const THREE_HOURS_MS = 3 * 60 * 60 * 1000;

const pcecApprovalQueue = new Queue("pcec-approval", {
  connection: queueConnection,
  defaultJobOptions: queueDefaultJobOptions,
});

export async function queuePcecCoverLetterApproval(
  candidateId: string,
  uploadedAt: Date,
): Promise<void> {
  // Calculate delay from the actual upload time so the job fires exactly 3 hours
  // after the document was saved, regardless of any processing time between upload
  // and job creation.
  const delay = Math.max(
    0,
    uploadedAt.getTime() + THREE_HOURS_MS - Date.now(),
  );

  await pcecApprovalQueue.add(
    PcecApprovalJobType.APPROVE_PCEC_COVER_LETTER,
    { candidateId, uploadedAt: uploadedAt.toISOString() } satisfies PcecApprovalJobData,
    { delay },
  );
}

export { pcecApprovalQueue };
