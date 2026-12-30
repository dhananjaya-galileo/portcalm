import cron from "node-cron";
import { TransferRepository } from "../modules/transfer/repositories/transfer.repository";
import { TransferService } from "../modules/transfer/services/transfer.service";
import { Logger } from "../utils/logger";

const logger = Logger.getInstance();
const transferRepository = new TransferRepository();
const transferService = new TransferService();

/**
 * Activates any Internal Transfer whose Move-In has been submitted and whose
 * effectiveTransferDate has arrived (moves the employee into the new
 * division, fires closure notifications).
 */
export const processScheduledTransferActivations = async () => {
  logger.info("Running Internal Transfer Activation cron...");

  const due = await transferRepository.getTransfersDueForActivation(new Date());
  logger.info(`Found ${due.length} internal transfer(s) due for activation`);

  for (const t of due) {
    try {
      await transferService.activateTransfer(t.id);
    } catch (err) {
      logger.error(`Failed to activate internal transfer ${t.id}`, err);
    }
  }
};

export const startInternalTransferActivationCron = () => {
  cron.schedule("0 1 * * *", async () => {
    await processScheduledTransferActivations();
  });
  logger.info("Internal Transfer Activation Cron scheduled daily at 1:00 AM");
};
