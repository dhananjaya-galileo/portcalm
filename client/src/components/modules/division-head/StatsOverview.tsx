"use client";

import React, { useMemo } from "react";
import { useRouter } from "next/navigation";

import { ChevronRight, CheckCircle, Clock, Users, FileEdit } from "lucide-react";
import { DashboardStats } from "@/types/division-head";

type StatCardItem = {
  title: string;
  value: number;
  icon: React.ElementType;
  color: string; // gradient bg class
  href: string;
};

export default function StatsOverview({ stats }: { stats: DashboardStats }) {
  const router = useRouter();

  const statCards: StatCardItem[] = [
    {
      title: "Total Applications",
      value: stats.total,
      icon: Users,
      color: "bg-gradient-to-br from-blue-500 to-indigo-600",
      href: "/division-head/total",
    },
    {
      title: "Pending Review",
      value: stats.pending,
      icon: Clock,
      color: "bg-gradient-to-br from-amber-500 to-orange-600",
      href: "/division-head/pending",
    },
    {
      title: "Approved",
      value: stats.approved,
      icon: CheckCircle,
      color: "bg-gradient-to-br from-emerald-500 to-green-600",
      href: "/division-head/approved",
    },
    {
      title: "Reverted",
      value: stats.reverted,
      icon: Clock,
      color: "bg-gradient-to-br from-rose-500 to-pink-600",
      href: "/division-head/reverted",
    },
    {
      title: "Request for Correction",
      value: stats.correctionRequested,
      icon: FileEdit,
      color: "bg-gradient-to-br from-violet-500 to-purple-600",
      href: "/division-head/corrections",
    },
  ];

  const totalValue = useMemo(() => {
    return statCards.reduce((sum, item) => sum + item.value, 0) || 1;
  }, [statCards]);

  return (
    <div className="grid grid-cols-1 sm:grid-cols-2 md:grid-cols-3 xl:grid-cols-5 gap-4">
      {statCards.map((item) => {
        const Icon = item.icon;
        const percent = (item.value / totalValue) * 100;

        return (
          <div
            key={item.title}
            onClick={() => router.push(item.href)}
            className="relative group cursor-pointer transition-all duration-300 hover:scale-[1.02]"
          >
            {/* background */}
            <div className="absolute inset-0 bg-gradient-to-br from-white to-gray-50 rounded-2xl border border-gray-200 shadow-sm group-hover:shadow-xl transition-shadow" />

            {/* content */}
            <div className="relative p-6">
              <div className="flex items-start justify-between mb-4">
                <div className={`p-3 rounded-xl ${item.color} shadow-lg`}>
                  <Icon className="h-6 w-6 text-white" />
                </div>

                <ChevronRight className="h-5 w-5 text-gray-400 group-hover:text-blue-600 transition-colors" />
              </div>

              <div>
                <p className="text-sm font-medium text-gray-500 mb-1">
                  {item.title}
                </p>

                <p className="text-3xl font-bold text-gray-900 mb-2">
                  {item.value}
                </p>

                {/* progress bar */}
                {/* <div className="flex items-center gap-2">
                  <div className="w-full h-2 rounded-full bg-gray-200 overflow-hidden">
                    <div
                      className={`h-full rounded-full ${item.color.replace(
                        "bg-gradient-to-br",
                        "bg-gradient-to-r",
                      )}`}
                      style={{ width: `${percent}%` }}
                    />
                  </div>

                  <span className="text-sm text-gray-500">
                    {percent.toFixed(0)}%
                  </span>
                </div> */}
              </div>
            </div>
          </div>
        );
      })}
    </div>
  );
}
