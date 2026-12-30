"use client";

import { useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import { ClipboardClock, FileCheck, GraduationCap } from "lucide-react";
import { HrStatCard } from "./HrStatCard";
import {
  getHrisApprovalDashboard,
  type HrisApprovalDashboard,
} from "@/api/hris";

type Props = {
  /** Base path prefix for approval pages (shared division-head routes). */
  reviewsHref?: string;
  pipsHref?: string;
  confirmationsHref?: string;
  /** Shows these counts instead of the live ones (HRBP date filter). Omit to
   *  keep the live counts. */
  countsOverride?: {
    reviewCount: number;
    pipCount: number;
    confirmationCount: number;
  } | null;
};

/**
 * Employee HRIS approvals panel — pending reviews, PIPs, and confirmations.
 * Used on HRBP and HRBP Head dashboards (same data as HR Manager / Division Head).
 */
export function HrisEmployeeApprovalsSection({
  reviewsHref = "/division-head/reviews",
  pipsHref = "/division-head/pips",
  confirmationsHref = "/division-head/confirmations",
  countsOverride,
}: Props) {
  const router = useRouter();
  const [data, setData] = useState<HrisApprovalDashboard | null>(null);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    const load = async () => {
      try {
        const res = await getHrisApprovalDashboard();
        if (res?.success && res?.data) {
          setData(res.data);
        }
      } catch (err) {
        console.error("Failed to fetch employee approvals dashboard:", err);
      } finally {
        setLoading(false);
      }
    };
    void load();
  }, []);

  const counts = countsOverride ?? data?.counts ?? {
    reviewCount: 0,
    pipCount: 0,
    confirmationCount: 0,
  };

  return (
    <div className="space-y-4">
      <div>
        <h2 className="text-base font-semibold text-gray-900">
          Employee Approvals
        </h2>
        <p className="text-sm text-gray-600 mt-1">
          Performance reviews, PIPs, and probation confirmations for your scope.
        </p>
      </div>

      {loading ? (
        <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
          {[1, 2, 3].map((i) => (
            <div
              key={i}
              className="bg-white border border-gray-200 rounded-xl p-5 animate-pulse h-32"
            />
          ))}
        </div>
      ) : (
        <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
          <HrStatCard
            title="Pending Reviews"
            description="Performance reviews awaiting approval."
            value={counts.reviewCount.toString()}
            icon={FileCheck}
            highlight
            onClick={() => router.push(reviewsHref)}
            clickable
          />
          <HrStatCard
            title="Pending PIPs"
            description="Performance improvement plans pending approval."
            value={counts.pipCount.toString()}
            icon={ClipboardClock}
            onClick={() => router.push(pipsHref)}
            clickable
          />
          <HrStatCard
            title="Pending Confirmations"
            description="Probation confirmations awaiting approval."
            value={counts.confirmationCount.toString()}
            icon={GraduationCap}
            onClick={() => router.push(confirmationsHref)}
            clickable
          />
        </div>
      )}
    </div>
  );
}
