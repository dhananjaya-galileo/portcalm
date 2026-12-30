"use client";

import { ReOnboardingApprovalPage } from "@/components/modules/re-onboarding/ReOnboardingApprovalPage";
import { getReOnboardingEvents } from "@/api/division-er";

export default function DivisionErReOnboardingPage() {
  return (
    <ReOnboardingApprovalPage
      fetchEvents={getReOnboardingEvents}
      fetchHistory={getReOnboardingEvents}
      title="Re-Onboarding Requests"
      subtitle="Track re-onboarding requests you've submitted for withdrawn candidates."
      pendingTabLabel="In Progress"
    />
  );
}
