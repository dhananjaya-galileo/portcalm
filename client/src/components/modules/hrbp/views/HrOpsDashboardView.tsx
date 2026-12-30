"use client";

import {
  ClipboardClock,
  FileCheck,
  LayoutDashboard,
  TrendingUp,
  Ticket,
  Bell,
  BarChart3,
  Users,
} from "lucide-react";
import { HrStatCard } from "../HrStatCard";
import { useAuthStore } from "@/store/auth/auth.store";
import { useNotificationStore } from "@/store/notification/notification.store";
import { useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import {
  getHrisApprovalDashboard,
  type HrisApprovalDashboard,
} from "@/api/hris";
import { getEmployeeMasterDataList } from "@/api/employee";
import type { HrOpsPeriodCounts } from "@/api/hris";
import {
  HrOpsDateFilterBar,
  HrOpsPeriodTables,
  useHrOpsPeriodStats,
} from "../HrOpsPeriodStats";

/**
 * HR Ops role view – uses HRIS module (probation, reviews, PIPs, confirmations).
 */
export function HrOpsDashboardView() {
  const auth = useAuthStore((s) => s.auth);
  const { unreadCount, fetchStats } = useNotificationStore();
  const router = useRouter();
  const [data, setData] = useState<HrisApprovalDashboard | null>(null);
  const [employeeCount, setEmployeeCount] = useState<number>(0);
  const [loading, setLoading] = useState(true);
  const period = useHrOpsPeriodStats(0, true);
  /** Selected day's figure while the date filter is on, else the live figure. */
  /** Date view: the records behind this card on the selected date. */
  const cardRoute = (path: string, card: keyof HrOpsPeriodCounts) =>
    period.dateFilterOn
      ? `${path}?statsCard=${card}&statsDate=${period.date}`
      : path;
  const cardValue = (live: number, key: keyof HrOpsPeriodCounts) => {
    if (!period.dateFilterOn) return live.toString();
    if (!period.loaded) return "…";
    return (period.stats?.day[key] ?? 0).toString();
  };

  useEffect(() => {
    const fetch = async () => {
      try {
        const [dashRes, empRes] = await Promise.all([
          getHrisApprovalDashboard(),
          getEmployeeMasterDataList({ limit: 1 }),
        ]);

        if (dashRes?.success && dashRes?.data) {
          setData(dashRes.data);
        }
        if (empRes?.success && empRes?.data) {
          setEmployeeCount(empRes.data.totalCount || 0);
        }
        await fetchStats();
      } catch (err) {
        console.error("Failed to fetch dashboard data:", err);
      } finally {
        setLoading(false);
      }
    };
    fetch();
  }, []);

  const counts = data?.counts ?? {
    reviewCount: 0,
    pipCount: 0,
  };

  return (
    <div className="min-h-screen bg-gray-50 p-6 space-y-6">
      <div className="flex items-start justify-between gap-4 flex-wrap">
        <div>
          <span className="inline-flex items-center gap-2 px-3 py-1 rounded-full bg-teal-50 text-teal-700 text-xs font-medium border border-teal-100 mb-2">
            <LayoutDashboard className="h-3 w-3" />
            HR Ops Dashboard
          </span>
          <h1 className="text-2xl font-bold text-gray-900">
            Welcome, {auth?.user?.name || "HR Ops"}
          </h1>
          <p className="text-sm text-gray-600 mt-1">
            HR operations overview – probation, reviews, PIPs.
          </p>
        </div>
      </div>

      <div className="rounded-2xl border border-gray-200 bg-gray-50/60 p-4 space-y-4">
      <HrOpsDateFilterBar period={period} />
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
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-5 gap-4">
          <HrStatCard
            title="Pending Reviews"
            description="Performance reviews awaiting division head approval."
            value={cardValue(counts.reviewCount, "pendingReviews")}
            icon={FileCheck}
            highlight
            onClick={() =>
              router.push(cardRoute("/hr-ops/reviews", "pendingReviews"))
            }
            clickable
          />
          <HrStatCard
            title="All Employees"
            description="View and manage all employee master data."
            value={cardValue(employeeCount, "employees")}
            icon={Users}
            onClick={() =>
              router.push(cardRoute("/hr-ops/employees", "employees"))
            }
            clickable
          />
          <HrStatCard
            title="Requests & Tickets"
            description="Manage employee requests and IT tickets."
            value="0"
            icon={Ticket}
            clickable
          />
          <HrStatCard
            title="Alerts & Notifications"
            description="System alerts and pending task notifications."
            value={unreadCount.toString()}
            icon={Bell}
            onClick={() => router.push("/notifications")}
            clickable
          />
          <HrStatCard
            title="Operational Metrics"
            description="SLA compliance, turnaround times"
            value="0%"
            icon={BarChart3}
            clickable
          />
        </div>
      )}
      </div>

      <HrOpsPeriodTables period={period} />

      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        <div className="bg-white border border-gray-200 rounded-2xl shadow-sm p-5">
          <h2 className="text-base font-semibold text-gray-900">Quick links</h2>
          <p className="text-sm text-gray-600 mt-1">
            HRIS workflow and probation tracking.
          </p>
          <div className="mt-4 grid grid-cols-1 sm:grid-cols-2 gap-3 text-sm">
            {[
              { href: "/hr-ops/reviews", title: "Pending Reviews", desc: "Performance reviews" },
              { href: "/hr-ops/employees", title: "All Employees", desc: "Manage employee records" },
              { href: "/hr-ops/promotion", title: "Promotion / Salary Upgrade", desc: "Apply changes & view salary/promotion history" },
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
            <div className="p-2 rounded-lg bg-teal-50 text-teal-700">
              <TrendingUp className="h-4 w-4" />
            </div>
          </div>
          <p className="text-sm text-gray-600 mt-1">
            High-level view of HRIS operations.
          </p>
          <ul className="mt-4 space-y-2 text-sm text-gray-700">
            <li>• {counts.reviewCount} performance review(s) pending</li>
            <li>• {counts.pipCount} PIP(s) pending approval</li>
          </ul>
        </div>
      </div>
    </div>
  );
}
