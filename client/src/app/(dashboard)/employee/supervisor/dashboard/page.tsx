"use client";

import { useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import {
  ClipboardClock,
  FileCheck,
  GraduationCap,
  Users,
  ChevronRight,
} from "lucide-react";
import { useAuthStore } from "@/store/auth/auth.store";
import {
  getSupervisorDashboard,
  type HrisApprovalDashboard,
} from "@/api/hris/index";
import SupervisorSummaryChart from "@/components/modules/supervisor/SupervisorSummaryChart";
import SupervisorRecentActivity from "@/components/modules/supervisor/SupervisorRecentActivity";
import { ExecutiveApprovalPageHeader } from "@/components/modules/executive/ExecutiveApprovalPageHeader";

const STAT_CARDS = [
  {
    title: "My Subordinates",
    desc: "Team members you supervise",
    href: "/employee/supervisor/subordinates",
    icon: Users,
    color: "bg-gradient-to-br from-blue-500 to-indigo-600",
  },
  {
    title: "My Reviews",
    desc: "Performance reviews you created",
    href: "/employee/supervisor/reviews",
    icon: FileCheck,
    color: "bg-gradient-to-br from-violet-500 to-purple-600",
  },
  {
    title: "My PIPs",
    desc: "Performance improvement plans",
    href: "/employee/supervisor/pips",
    icon: ClipboardClock,
    color: "bg-gradient-to-br from-amber-500 to-orange-600",
  },
  {
    title: "My Confirmations",
    desc: "Probation confirmations",
    href: "/employee/supervisor/confirmations",
    icon: GraduationCap,
    color: "bg-gradient-to-br from-emerald-500 to-green-600",
  },
] as const;

export default function EmployeeSupervisorDashboardPage() {
  const auth = useAuthStore((s) => s.auth);
  const router = useRouter();
  const [data, setData] = useState<HrisApprovalDashboard | null>(null);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    const fetch = async () => {
      try {
        const res = await getSupervisorDashboard();
        if (res?.success && res?.data) {
          setData(res.data);
        }
      } catch (err) {
        console.error("Failed to fetch supervisor dashboard:", err);
      } finally {
        setLoading(false);
      }
    };
    fetch();
  }, []);

  const counts = data?.counts ?? {
    subordinateCount: 0,
    reviewCount: 0,
    pipCount: 0,
    confirmationCount: 0,
  };

  const values = [
    counts.subordinateCount ?? 0,
    counts.reviewCount ?? 0,
    counts.pipCount ?? 0,
    counts.confirmationCount ?? 0,
  ];

  return (
    <div className="min-h-screen bg-gradient-to-b from-gray-50 to-white p-6">
      <ExecutiveApprovalPageHeader
        badge={
          <span className="inline-flex items-center gap-2 px-3 py-1.5 rounded-full bg-gradient-to-r from-emerald-50 to-teal-50 text-emerald-700 text-xs font-semibold border border-emerald-100 mb-2">
            <Users className="h-3.5 w-3.5" />
            Supervisor
          </span>
        }
        title={
          <>
            Welcome,{" "}
            <span className="bg-black bg-clip-text text-transparent">
              {auth?.user?.name || "Supervisor"}
            </span>
          </>
        }
        description="Manage your team's reviews, PIPs, and confirmations in one place."
      />

      <div className="space-y-6">
        {/* Stat cards */}
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-6">
          {STAT_CARDS.map((card, i) => {
            const Icon = card.icon;
            const value = values[i];
            return (
              <div
                key={card.href}
                onClick={() => router.push(card.href)}
                className="relative group cursor-pointer transition-all duration-300 hover:scale-[1.02]"
              >
                <div className="absolute inset-0 bg-gradient-to-br from-white to-gray-50 rounded-2xl border border-gray-200 shadow-sm group-hover:shadow-xl transition-shadow" />
                <div className="relative p-6">
                  <div className="flex items-start justify-between mb-4">
                    <div className={`p-3 rounded-xl ${card.color} shadow-lg`}>
                      <Icon className="h-6 w-6 text-white" />
                    </div>
                    <ChevronRight className="h-5 w-5 text-gray-400 group-hover:text-emerald-600 transition-colors" />
                  </div>
                  <p className="text-sm font-medium text-gray-500 mb-1">
                    {card.title}
                  </p>
                  <p className="text-3xl font-bold text-gray-900 mb-2">
                    {loading ? (
                      <span className="inline-block w-12 h-8 rounded bg-gray-200 animate-pulse" />
                    ) : (
                      value
                    )}
                  </p>
                  <p className="text-xs text-gray-500">{card.desc}</p>
                </div>
              </div>
            );
          })}
        </div>

        {/* Charts and Recent Activity */}
        <div className="grid grid-cols-1 lg:grid-cols-4 gap-6 items-start">
          <div className="lg:col-span-1">
            <SupervisorSummaryChart
              reviews={counts.reviewCount}
              pips={counts.pipCount}
              confirmations={counts.confirmationCount}
            />
          </div>
          <div className="lg:col-span-3">
            <SupervisorRecentActivity 
              items={data?.recentActivity ?? []} 
            />
          </div>
        </div>
      </div>
    </div>
  );
}