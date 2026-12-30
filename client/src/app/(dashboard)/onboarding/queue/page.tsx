"use client";

import { useEffect } from "react";
import { useRouter } from "next/navigation";
import { useAuthStore } from "@/store/auth/auth.store";
import { Role } from "@/constants/roles";

/**
 * Onboarding Queue - redirects to role-specific total view:
 * - ONBOARDING_REVIEWER → /onboarding/reviewer/total
 * - ONBOARDING_APPROVER → /onboarding/approver/total
 */
export default function OnboardingQueuePage() {
  const router = useRouter();
  const role = useAuthStore((s) => s.auth?.user?.role);

  useEffect(() => {
    if (!role) return;
    if (role === Role.ONBOARDING_REVIEWER) {
      router.replace("/onboarding/reviewer/total");
      return;
    }
    if (role === Role.ONBOARDING_APPROVER) {
      router.replace("/onboarding/approver/total");
      return;
    }
    router.replace("/onboarding/reviewer");
  }, [role, router]);

  return (
    <div className="min-h-screen flex items-center justify-center p-6">
      <p className="text-gray-600">Redirecting to onboarding queue...</p>
    </div>
  );
}
