"use client";

import { useEffect } from "react";
import { useRouter } from "next/navigation";
import { useAuthStore } from "@/store/auth/auth.store";
import { Role } from "@/constants/roles";
import VisaReviewerDashboardOnlyPage from "@/components/modules/visa/visa-reviewer/VisaReviewerDashboardOnlyPage";
import VisaApproverDashboardOnlyPage from "@/components/modules/visa/visa-approver/VisaApproverDashboardOnlyPage";
import VisaTeamHeadDashboardPage from "@/components/modules/visa/visa-team-head/ui/VisaTeamHeadDashboardPage";
import PoeaDashboardPage from "@/components/modules/visa/poea-processor/PoeaDashboardPage";

function VisaSuperAdminRedirect() {
  const router = useRouter();
  useEffect(() => {
    router.replace("/super-admin/visa");
  }, [router]);
  return (
    <div className="min-h-screen flex items-center justify-center p-6">
      <p className="text-gray-600">Redirecting to Super Admin Visa...</p>
    </div>
  );
}

/**
 * Single Visa dashboard at /visa. Role-based content only (no redirect):
 * - Visa Team: 2 cards (Applications, Review Queue)
 * - Visa Reviewer: 4 cards (Total, Pending, Approved, Reverted)
 * - Visa Team Head: 4 stat cards
 * - POEA Processor: 2 cards + POEA queue
 * SUPER_ADMIN: Redirects to /super-admin/visa
 */
export default function VisaPage() {
  const auth = useAuthStore((s) => s.auth);
  const role = auth?.user?.role as string | undefined;

  if (!role) {
    return (
      <div className="min-h-screen bg-linear-to-b from-gray-50 to-white flex items-center justify-center p-6">
        <p className="text-gray-600">Loading session...</p>
      </div>
    );
  }

  switch (role) {
    case Role.VISA_TEAM:
      return <VisaTeamHeadDashboardPage filter="total" variant="visa-team" basePath="/visa/team" />;
    case Role.VISA_REVIEWER:
      return <VisaReviewerDashboardOnlyPage />;
    case Role.VISA_APPROVER:
      return <VisaApproverDashboardOnlyPage />;
    case Role.VISA_TEAM_HEAD:
      return <VisaTeamHeadDashboardPage filter="total" basePath="/visa/team-head" />;
    case Role.POEA_VISA_PROCESSOR:
      return <PoeaDashboardPage />;
    case Role.SUPER_ADMIN:
      return <VisaSuperAdminRedirect />;
    default:
      return (
        <div className="min-h-screen bg-linear-to-b from-gray-50 to-white flex items-center justify-center p-6">
          <div className="rounded-lg border border-amber-200 bg-amber-50 px-4 py-3 text-sm text-amber-800">
            You don&apos;t have access to the visa dashboard. Please contact
            support.
          </div>
        </div>
      );
  }
}
