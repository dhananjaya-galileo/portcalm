/** Sort approval timeline entries with the latest feedback/approval first. */
export function sortTimelineNewestFirst<
  T extends { actedAt?: string | Date | null },
>(items: T[]): T[] {
  return [...items].sort(
    (a, b) =>
      new Date(b.actedAt ?? 0).getTime() - new Date(a.actedAt ?? 0).getTime(),
  );
}

/** Mirrors backend/src/modules/onboarding/utils/onboardingTimeline.ts's
 *  LOCAL_TIMELINE_STAGES — keep in sync. Used by the onboarding-stage filter
 *  dropdown on the HRBP Head onboarding list pages. */
export const LOCAL_TIMELINE_STAGES: { key: string; label: string }[] = [
  { key: "PENDING_ONBOARDING_PROCESSING", label: "Pending Onboarding Processing" },
  { key: "AWAITING_REVIEW_NEXT_STEPS", label: "Awaiting Review & Next Steps" },
  { key: "SENT_FOR_OFFER_LETTER_SIGN_OFF", label: "Sent for Offer Letter Sign-Off" },
  { key: "OFFER_LETTER_SENT_TO_CANDIDATE", label: "Offer Letter Sent to Candidate" },
  { key: "OFFER_ACCEPTED_PROCEEDING_TO_JOINING", label: "Offer Accepted - Proceeding to Joining" },
  { key: "AWAITING_DIVISION_JOINING_DATE_CONFIRMATION", label: "Awaiting Division Joining Date Confirmation" },
  { key: "AWAITING_HRBP_CONFIRMATION", label: "Awaiting HRBP Confirmation" },
  { key: "AWAITING_GENERAL_CONTRACT_VERIFICATION", label: "Awaiting General Contract Verification" },
  { key: "AWAITING_GENERAL_CONTRACT_SIGNATORY_APPROVAL", label: "Awaiting General Employment Contract Signatory Approval" },
  { key: "LOCAL_ONBOARDING_COMPLETED", label: "Local Onboarding Completed" },
  { key: "AWAITING_INDUCTION_SCHEDULING", label: "Awaiting Induction Scheduling" },
  { key: "INDUCTION_SCHEDULED", label: "Induction Scheduled" },
  { key: "INDUCTION_COMPLETED", label: "Induction Completed" },
];

/** Mirrors backend/src/modules/onboarding/utils/onboardingTimeline.ts's
 *  EXPAT_TIMELINE_STAGES — keep in sync. Used by the onboarding-stage filter
 *  dropdown on the HRBP Head onboarding list pages. */
export const EXPAT_TIMELINE_STAGES: { key: string; label: string }[] = [
  { key: "PENDING_VISA_PROCESSING", label: "Pending Visa Processing" },
  { key: "AWAITING_REVIEW_NEXT_STEPS", label: "Awaiting Review & Next Steps" },
  { key: "AWAITING_PCEC_RESPONSE", label: "Awaiting PCEC Response / Submitted to PCEC" },
  { key: "AWAITING_LE_PETTY_CASH_APPROVAL", label: "Awaiting LE Petty Cash Approval" },
  { key: "AWAITING_DIVISION_CONFIRMATION_LE_EV", label: "Awaiting Division Confirmation for LE / Entry Visa Process" },
  { key: "AWAITING_LE_EV_APPROVAL", label: "Awaiting LE / Entry Visa Approval" },
  { key: "AWAITING_FLIGHT_HEALTH_ARRIVAL", label: "Awaiting Flight Details, Health Check & Awaiting Arrival Date" },
  { key: "AWAITING_ARRIVAL_DATE_UPDATE", label: "Awaiting Arrival Date Update" },
  { key: "AWAITING_HEALTH_CHECK_SCHEDULING", label: "Awaiting Health Check Scheduling" },
  { key: "HEALTH_CHECK_SCHEDULED", label: "Health Check Scheduled" },
  { key: "AWAITING_HCU_PETTY_CASH_APPROVAL", label: "Awaiting HCU Petty Cash Approval" },
  { key: "AWAITING_HEALTH_CHECK_DOCUMENT_SUBMISSION", label: "Awaiting Health Check Document Submission" },
  { key: "AWAITING_RV_PASSPORT_SUBMISSION", label: "Awaiting RV Visa Processing - Passport Submission" },
  { key: "PASSPORT_ACKNOWLEDGED", label: "Passport Acknowledged" },
  { key: "AWAITING_RV_REQUEST_APPROVAL", label: "Awaiting RV Request Approval" },
  { key: "AWAITING_RV_PETTY_CASH_APPROVAL", label: "Awaiting RV Petty Cash Approval" },
  { key: "AWAITING_RV_SUBMITTED_TO_DIE", label: "Awaiting RV Visa Processing - Submitted to DIE" },
  { key: "AWAITING_INDUCTION_SCHEDULING", label: "Awaiting Induction Scheduling" },
  { key: "INDUCTION_SCHEDULED", label: "Induction Scheduled" },
  { key: "INDUCTION_COMPLETED", label: "Induction Completed" },
  { key: "PASSPORT_READY_FOR_COLLECTION", label: "Passport Ready for Collection" },
  { key: "AWAITING_EMPLOYMENT_CONTRACT_SIGNATORY_APPROVAL", label: "Awaiting Employment Contract Signatory Approval" },
  { key: "EXPATRIATE_ONBOARDING_COMPLETED", label: "Expatriate Onboarding Completed" },
];

