/**
 * The General Manager step can only approve a candidate whose onboarding reviewer
 * has confirmed and whose General Employment Contract is approved (GmApprove checks
 * both). The pending list uses this to hide the candidates that would only fail.
 */
export function filterGmApprovable<
  T extends { id: string; onBoardingReviewerConfirmed?: boolean | null },
>(candidates: T[], approvedContractIds: ReadonlySet<string>): T[] {
  return candidates.filter(
    (c) => c.onBoardingReviewerConfirmed === true && approvedContractIds.has(c.id),
  );
}
