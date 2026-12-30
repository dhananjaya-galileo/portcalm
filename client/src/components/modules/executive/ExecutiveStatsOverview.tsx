"use client";

import React from "react";
import { useRouter } from "next/navigation";
import { ChevronRight, CheckCircle, Clock, Users } from "lucide-react";

export interface ExecutiveDashboardStats {
  total: number;
  pending: number;
  approved: number;
  reverted: number;
}

type StatCardItem = {
  title: string;
  value: number;
  icon: React.ElementType;
  color: string;
  href: string;
  statsCard: string;
};

export default function ExecutiveStatsOverview({
  stats,
  statsDate,
}: {
  stats: ExecutiveDashboardStats;
  /** Selected day: cards open the records behind their number on that day. */
  statsDate?: string;
}) {
  const router = useRouter();

  const statCards: StatCardItem[] = [
    {
      title: "All Candidates",
      value: stats.total,
      icon: Users,
      color: "bg-slate-600",
      href: "/executive/total",
      statsCard: "received",
    },
    {
      title: "Pending Review",
      value: stats.pending,
      icon: Clock,
      color: "bg-amber-600",
      href: "/executive/pending",
      statsCard: "pending",
    },
    {
      title: "Approved",
      value: stats.approved,
      icon: CheckCircle,
      color: "bg-emerald-600",
      href: "/executive/approved",
      statsCard: "approved",
    },
    {
      title: "Reverted",
      value: stats.reverted,
      icon: Clock,
      color: "bg-rose-600",
      href: "/executive/reverted",
      statsCard: "reverted",
    },
  ];

  return (
    <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-5 mb-8">
      {statCards.map((item) => {
        const Icon = item.icon;
        return (
          <div
            key={item.title}
            onClick={() =>
              router.push(
                statsDate
                  ? `${item.href}?statsCard=${item.statsCard}&statsDate=${statsDate}`
                  : item.href,
              )
            }
            className="group cursor-pointer rounded-xl border border-slate-200 bg-white p-5 shadow-sm transition-all duration-200 hover:border-slate-300 hover:shadow-md"
          >
            <div className="flex items-start justify-between">
              <div
                className={`flex h-11 w-11 items-center justify-center rounded-lg ${item.color}`}
              >
                <Icon className="h-5 w-5 text-white" />
              </div>
              <ChevronRight className="h-5 w-5 text-slate-400 transition-colors group-hover:text-slate-600" />
            </div>
            <p className="mt-3 text-sm font-medium text-slate-500">
              {item.title}
            </p>
            <p className="mt-1 text-2xl font-bold text-slate-900">
              {item.value}
            </p>
          </div>
        );
      })}
    </div>
  );
}
