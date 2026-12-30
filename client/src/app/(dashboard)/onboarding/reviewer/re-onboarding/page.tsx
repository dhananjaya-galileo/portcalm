"use client";

import { ReOnboardingApprovalPage } from "@/components/modules/re-onboarding/ReOnboardingApprovalPage";
import {
  getReOnboardingEventsForApproval,
  actOnReOnboardingApproval,
  getReOnboardingApprovalHistory,
} from "@/api/onboarding-team";

export default function OnboardingReviewerReOnboardingPage() {
  return (
    <ReOnboardingApprovalPage
      fetchEvents={getReOnboardingEventsForApproval}
      actOnEvent={actOnReOnboardingApproval}
      fetchHistory={getReOnboardingApprovalHistory}
    />
  );
}
