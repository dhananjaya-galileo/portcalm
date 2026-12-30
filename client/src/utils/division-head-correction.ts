type CorrectionCandidateData = {
  currentStep?: { role?: string } | null;
  timeline?: Array<{ action?: string; role?: string }>;
  editable?: boolean;
  correctionForDivisionHead?: boolean;
};

/** True when a correction was returned to the Division Head who created the form. */
export function hasDivisionHeadIncomingCorrection(
  data?: CorrectionCandidateData | null,
): boolean {
  if (!data?.editable || !data?.correctionForDivisionHead) {
    return false;
  }

  const isAtDivisionHeadStep =
    String(data.currentStep?.role ?? "").toUpperCase() === "DIVISION_HEAD";
  if (!isAtDivisionHeadStep) {
    return false;
  }

  const timeline = Array.isArray(data.timeline) ? data.timeline : [];
  const lastReturned = timeline.find(
    (entry) => String(entry.action ?? "").toUpperCase() === "RETURNED",
  );

  if (!lastReturned) {
    return false;
  }

  return String(lastReturned.role ?? "").toUpperCase() !== "DIVISION_HEAD";
}
