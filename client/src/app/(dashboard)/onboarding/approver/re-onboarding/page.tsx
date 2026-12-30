"use client";

import { ReOnboardingApprovalPage } from "@/components/modules/re-onboarding/ReOnboardingApprovalPage";
import {
  getReOnboardingEventsForApproval,
  actOnReOnboardingApproval,
  getReOnboardingApprovalHistory,
} from "@/api/onboarding-approver";

export default function OnboardingApproverReOnboardingPage() {
  return (
    <ReOnboardingApprovalPage
      fetchEvents={getReOnboardingEventsForApproval}
      actOnEvent={actOnReOnboardingApproval}
      fetchHistory={getReOnboardingApprovalHistory}
    />
  );
}
