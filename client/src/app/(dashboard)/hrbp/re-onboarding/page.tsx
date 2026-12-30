"use client";

import { ReOnboardingApprovalPage } from "@/components/modules/re-onboarding/ReOnboardingApprovalPage";
import {
  getReOnboardingEventsForApproval,
  actOnReOnboardingApproval,
  getReOnboardingApprovalHistory,
} from "@/api/hrbp";

export default function HrbpReOnboardingPage() {
  return (
    <ReOnboardingApprovalPage
      fetchEvents={getReOnboardingEventsForApproval}
      actOnEvent={actOnReOnboardingApproval}
      fetchHistory={getReOnboardingApprovalHistory}
    />
  );
}
