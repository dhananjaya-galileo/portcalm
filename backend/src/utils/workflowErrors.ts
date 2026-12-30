import ErrorHandler from "../middlewares/errorHandler.middleware";

/**
 * Error for an approve/reject action on a candidate that is no longer at the acting role's
 * workflow step. This is a state conflict, not a fault: the candidate was already approved
 * or rejected (a second click, a retry after a slow request, or another user acting first)
 * or has moved to another step. It used to read "Candidate is not in SENIOR_MANAGER_HR review",
 * which exposed the internal role key and gave no hint what to do (PP-1337, PP-1165).
 * Status stays 400 so existing clients behave as before.
 */
export function candidateNotInReviewError(role: string): ErrorHandler {
  const label = String(role ?? "").replace(/_/g, " ").toLowerCase();
  return new ErrorHandler(
    `This candidate is no longer waiting for your review${label ? ` (${label})` : ""}. ` +
      "It may already have been approved, rejected or moved to another step. Please refresh the list.",
    400,
  );
}
