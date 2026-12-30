"use client";

import { useRouter, usePathname } from "next/navigation";
import { CheckCircle, Clock, Users, RotateCcw, FileEdit } from "lucide-react";
import { useDivisionHeadStats } from "./DivisionHeadStatsContext";

const tabs = [
  { label: "Total", key: "total", href: "/division-head/total", icon: Users },
  { label: "Pending", key: "pending", href: "/division-head/pending", icon: Clock },
  { label: "Approved", key: "approved", href: "/division-head/approved", icon: CheckCircle },
  { label: "Reverted", key: "reverted", href: "/division-head/reverted", icon: RotateCcw },
  {
    label: "Corrections",
    key: "correctionRequested",
    href: "/division-head/corrections",
    icon: FileEdit,
  },
] as const;

export function DivisionHeadStatsBar() {
  const router = useRouter();
  const pathname = usePathname();
  const { stats, loading } = useDivisionHeadStats();

  const values = {
    total: stats.total,
    pending: stats.pending,
    approved: stats.approved,
    reverted: stats.reverted,
    correctionRequested: stats.correctionRequested,
  };

  return (
    <div className="mb-6 flex flex-wrap items-center gap-2 rounded-xl border border-gray-200 bg-white p-3 shadow-sm">
      {tabs.map(({ label, key, href, icon: Icon }) => {
        const value = values[key];
        const isActive =
          pathname === href || (pathname.startsWith(href + "/") && href !== "/division-head/total");
        return (
          <button
            key={key}
            type="button"
            onClick={() => router.push(href)}
            className={`flex items-center gap-2 rounded-lg px-4 py-2.5 text-sm font-medium transition-colors ${
              isActive
                ? "bg-blue-100 text-blue-800"
                : "bg-gray-50 text-gray-700 hover:bg-gray-100"
            }`}
          >
            <Icon className="h-4 w-4 shrink-0" />
            <span>{label}</span>
            {loading ? (
              <span className="h-5 w-6 animate-pulse rounded bg-gray-200" />
            ) : (
              <span
                className={`rounded-full px-2 py-0.5 text-xs font-semibold ${
                  isActive ? "bg-blue-200 text-blue-900" : "bg-gray-200 text-gray-700"
                }`}
              >
                {value}
              </span>
            )}
          </button>
        );
      })}
    </div>
  );
}
