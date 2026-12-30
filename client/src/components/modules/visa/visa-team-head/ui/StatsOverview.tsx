"use client";

import { useMemo } from "react";
import {
  Users,
  Clock,
  CheckCircle,
  AlertTriangle,
  ChevronRight,
  ClipboardList,
} from "lucide-react";
import { DashboardStats } from "./VisaTeamHeadDashboardPage";

type Props = {
  stats: DashboardStats;
  activeFilter: string;
  onFilterClick: (filter: string) => void;
};

type StatCardItem = {
  title: string;
  value: number | string;
  icon: React.ElementType;
  color: string; // gradient bg class
  textColor: string;
  filter: string;
};

export default function StatsOverview({
  stats,
  activeFilter,
  onFilterClick,
}: Props) {
  const statCards: StatCardItem[] = [
    {
      title: "Total Applications",
      value: stats.total,
      icon: Users,
      color: "bg-gradient-to-br from-blue-500 to-indigo-600",
      textColor: "text-blue-700",
      filter: "total",
    },
    {
      title: "Pending",
      value: stats.pending,
      icon: Clock,
      color: "bg-gradient-to-br from-amber-500 to-orange-600",
      textColor: "text-yellow-700",
      filter: "pending",
    },
    {
      title: "Approved",
      value: stats.approved,
      icon: CheckCircle,
      color: "bg-gradient-to-br from-emerald-500 to-green-600",
      textColor: "text-green-700",
      filter: "approved",
    },
    {
      title: "Returned",
      value: stats.reverted,
      icon: AlertTriangle,
      color: "bg-gradient-to-br from-rose-500 to-pink-600",
      textColor: "text-orange-700",
      filter: "reverted",
    },
    {
      title: "LE Workorder",
      value: typeof stats.leWorkorder === "number" ? stats.leWorkorder : 0,
      icon: ClipboardList,
      color: "bg-gradient-to-br from-violet-500 to-purple-600",
      textColor: "text-violet-700",
      filter: "le-workorder",
    },
  ];

  const totalValue = useMemo(() => {
    return (
      statCards
        .filter(
          (item): item is StatCardItem & { value: number } =>
            typeof item.value === "number"
        )
        .reduce((sum, item) => sum + item.value, 0) || 1
    );
  }, [statCards]);

  return (
    <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-6 mb-8">
      {statCards.map((item) => {
        const Icon = item.icon;
        const numVal = typeof item.value === "number" ? item.value : 0;
        const percent = totalValue > 0 ? (numVal / totalValue) * 100 : 0;
        const isActive = activeFilter === item.filter;

        return (
          <button
            key={item.title}
            onClick={() => onFilterClick(item.filter)}
            className="relative group w-full text-left transition-all duration-300 hover:scale-[1.02] focus:outline-none"
          >
            {/* Background with active state */}
            <div
              className={`absolute inset-0 bg-gradient-to-br from-white to-gray-50 rounded-2xl border border-gray-200 shadow-sm group-hover:shadow-xl transition-shadow ${
                isActive ? "" : ""
              }`}
            />

            {/* Content */}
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
                  {typeof item.value === "number" ? item.value : item.value}
                </p>

                {/* Progress bar - optional, uncomment if needed */}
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

              {/* Click hint text */}
              {/* <div className="mt-4 text-xs text-gray-500">
                Click to view {item.title.toLowerCase()}
              </div> */}
            </div>
          </button>
        );
      })}
    </div>
  );
}
