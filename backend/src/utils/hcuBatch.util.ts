import ErrorHandler from "../middlewares/errorHandler.middleware";

/**
 * Raised when a stale page tries to confirm or reset the HCU slot of a candidate
 * who is already in an HCU batch, so they can't end up in a second batch.
 */
export const candidateAlreadyInHcuBatchError = (batchNo: string) =>
  new ErrorHandler(
    `This candidate's HCU slot is already confirmed and added to batch ${batchNo}. Please refresh the page to see the latest status.`,
    400,
  );
