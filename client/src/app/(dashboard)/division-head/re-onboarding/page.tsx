"use client";

import { ReOnboardingApprovalPage } from "@/components/modules/re-onboarding/ReOnboardingApprovalPage";
import {
  getReOnboardingEventsForApproval,
  actOnReOnboardingApproval,
  getReOnboardingApprovalHistory,
} from "@/api/division-head";

export default function DivisionHeadReOnboardingPage() {
  return (
    <ReOnboardingApprovalPage
      fetchEvents={getReOnboardingEventsForApproval}
      actOnEvent={actOnReOnboardingApproval}
      fetchHistory={getReOnboardingApprovalHistory}
    />
  );
}
