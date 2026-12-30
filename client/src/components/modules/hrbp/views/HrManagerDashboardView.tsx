"use client";

import {
  ClipboardClock,
  FileCheck,
  GraduationCap,
  LayoutDashboard,
  TrendingUp,
} from "lucide-react";
import { HrStatCard } from "../HrStatCard";
import { useAuthStore } from "@/store/auth/auth.store";
import { useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import {
  getHrisApprovalDashboard,
  type HrisApprovalDashboard,
  type HrManagerPeriodCounts,
} from "@/api/hris";
import {
  HrManagerDateFilterBar,
  HrManagerPeriodTables,
  useHrManagerPeriodStats,
} from "../HrManagerPeriodStats";

/**
 * HR Manager role view – uses HRIS module (probation, reviews, PIPs, confirmations).
 */
export function HrManagerDashboardView() {
  const auth = useAuthStore((s) => s.auth);
  const router = useRouter();
  const [data, setData] = useState<HrisApprovalDashboard | null>(null);
  const [loading, setLoading] = useState(true);
  const period = useHrManagerPeriodStats(0, true);
  /** Selected day's figure while the date filter is on, else the live figure. */
  const cardValue = (live: number, key: keyof HrManagerPeriodCounts) => {
    if (!period.dateFilterOn) return live.toString();
    if (!period.loaded) return "…";
    return (period.stats?.day[key] ?? 0).toString();
  };

  /** Date view: the requests behind this card on the selected date. */
  const cardRoute = (path: string, card: keyof HrManagerPeriodCounts) =>
    period.dateFilterOn
      ? `${path}?statsCard=${card}&statsDate=${period.date}`
      : path;

  useEffect(() => {
    const fetch = async () => {
      try {
        const res = await getHrisApprovalDashboard();
        if (res?.success && res?.data) {
          setData(res.data);
        }
      } catch (err) {
        console.error("Failed to fetch HRIS dashboard:", err);
      } finally {
        setLoading(false);
      }
    };
    fetch();
  }, []);

  const counts = data?.counts ?? {
    reviewCount: 0,
    pipCount: 0,
    confirmationCount: 0,
  };

  return (
    <div className="min-h-screen bg-gray-50 p-6 space-y-6">
      <div className="flex items-start justify-between gap-4 flex-wrap">
        <div>
          <span className="inline-flex items-center gap-2 px-3 py-1 rounded-full bg-violet-50 text-violet-700 text-xs font-medium border border-violet-100 mb-2">
            <LayoutDashboard className="h-3 w-3" />
            HR Manager Dashboard
          </span>
          <h1 className="text-2xl font-bold text-gray-900">
            Welcome, {auth?.user?.name || "HR Manager"}
          </h1>
          <p className="text-sm text-gray-600 mt-1">
            HR management overview – probation, reviews, PIPs, confirmations.
          </p>
        </div>
      </div>

      <div className="rounded-2xl border border-gray-200 bg-gray-50/60 p-4 space-y-4">
      <HrManagerDateFilterBar period={period} />
      {loading ? (
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
          {[1, 2, 3].map((i) => (
            <div
              key={i}
              className="bg-white border border-gray-200 rounded-xl p-5 animate-pulse h-32"
            />
          ))}
        </div>
      ) : (
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
          <HrStatCard
            title="Pending Reviews"
            description="Performance reviews awaiting division head approval."
            value={cardValue(counts.reviewCount, "pendingReviews")}
            icon={FileCheck}
            highlight
            onClick={() =>
              router.push(cardRoute("/hr-manager/reviews", "pendingReviews"))
            }
            clickable
          />
          <HrStatCard
            title="Pending PIPs"
            description="Performance improvement plans pending approval."
            value={cardValue(counts.pipCount, "pendingPips")}
            icon={ClipboardClock}
            onClick={() =>
              router.push(cardRoute("/hr-manager/pips", "pendingPips"))
            }
            clickable
          />
          <HrStatCard
            title="Pending Confirmations"
            description="Probation confirmations awaiting approval."
            value={cardValue(counts.confirmationCount, "pendingConfirmations")}
            icon={GraduationCap}
            onClick={() =>
              router.push(
                cardRoute("/hr-manager/confirmations", "pendingConfirmations"),
              )
            }
            clickable
          />
        </div>
      )}
      </div>

      <HrManagerPeriodTables period={period} />

      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        <div className="bg-white border border-gray-200 rounded-2xl shadow-sm p-5">
          <h2 className="text-base font-semibold text-gray-900">Quick links</h2>
          <p className="text-sm text-gray-600 mt-1">
            HRIS workflow and probation tracking.
          </p>
          <div className="mt-4 grid grid-cols-1 sm:grid-cols-2 gap-3 text-sm">
            {[
              { href: "/hr-manager/reviews", title: "Pending Reviews", desc: "Performance reviews" },
              { href: "/hr-manager/pips", title: "Pending PIPs", desc: "Performance improvement plans" },
              { href: "/hr-manager/confirmations", title: "Pending Confirmations", desc: "Probation confirmations" },
              { href: "/hr-manager/probation", title: "Probation Tracking", desc: "Probation overview" },
              { href: "/hr-manager/analytics", title: "HR Analytics", desc: "Division-level analytics" },
              { href: "/hr-manager/pending-signatory-documents", title: "Signatory Documents", desc: "Offer letters pending your signature" },
            ].map((link) => (
              <a
                key={link.href}
                href={link.href}
                className="p-3 rounded-xl border border-gray-200 hover:bg-gray-50 transition"
              >
                <p className="font-medium text-gray-900">{link.title}</p>
                <p className="text-xs text-gray-600 mt-0.5">{link.desc}</p>
              </a>
            ))}
          </div>
        </div>
        <div className="bg-white border border-gray-200 rounded-2xl shadow-sm p-5">
          <div className="flex items-center justify-between gap-2">
            <h2 className="text-base font-semibold text-gray-900">HR Summary</h2>
            <div className="p-2 rounded-lg bg-violet-50 text-violet-700">
              <TrendingUp className="h-4 w-4" />
            </div>
          </div>
          <p className="text-sm text-gray-600 mt-1">
            High-level view of HRIS management metrics.
          </p>
          <ul className="mt-4 space-y-2 text-sm text-gray-700">
            <li>• {counts.reviewCount} performance review(s) pending</li>
            <li>• {counts.pipCount} PIP(s) pending approval</li>
            <li>• {counts.confirmationCount} probation confirmation(s) pending</li>
          </ul>
        </div>
      </div>
    </div>
  );
}
