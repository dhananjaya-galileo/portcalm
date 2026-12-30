"use client";

import { useEffect, useMemo, useState } from "react";
import { useRouter } from "next/navigation";
import { format, subDays } from "date-fns";
import {
  ArrowUpRight,
  CalendarDays,
  ChartNoAxesColumn,
  FileCheck2,
  FileText,
  Layers,
} from "lucide-react";
import { fetchData } from "@/api";
import { Skeleton } from "@/components/ui/skeleton";
import { REPORT_CARDS, type ReportKey } from "./reportCatalog";
import ApplyFiltersButton from "./ApplyFiltersButton";

type Props = {
  basePath: string;
  apiBase?: string;
  reportCards?: Array<{
    key: ReportKey;
    title: string;
    description: string;
  }>;
};

export default function HrbpReportsCatalog({
  basePath,
  apiBase: apiBaseOverride,
  reportCards,
}: Props) {
  const router = useRouter();
  const [counts, setCounts] = useState<Record<string, number>>({});
  /** Start true so first paint shows skeletons (avoids flash of zero counts). */
  const [loadingCounts, setLoadingCounts] = useState(true);
  const cards = reportCards ?? REPORT_CARDS;
  const now = useMemo(() => new Date(), []);
  const [month, setMonth] = useState(format(now, "yyyy-MM"));
  const [fromDate, setFromDate] = useState(format(subDays(now, 30), "yyyy-MM-dd"));
  const [toDate, setToDate] = useState(format(now, "yyyy-MM-dd"));
  const [appliedMonth, setAppliedMonth] = useState(format(now, "yyyy-MM"));
  const [appliedFromDate, setAppliedFromDate] = useState(format(subDays(now, 30), "yyyy-MM-dd"));
  const [appliedToDate, setAppliedToDate] = useState(format(now, "yyyy-MM-dd"));
  const [refreshTick, setRefreshTick] = useState(0);

  const apiBase = useMemo(
    () =>
      apiBaseOverride ??
      (basePath.includes("hrbp-head") ? "/onboarding/hrbp-head" : "/onboarding/hrbp"),
    [apiBaseOverride, basePath],
  );

  useEffect(() => {
    const fromStr = appliedFromDate;
    const toStr = appliedToDate;
    const monthStr = appliedMonth;

    const loadCounts = async () => {
      const startedAt = Date.now();
      setLoadingCounts(true);
      try {
        const res = await fetchData({
          endpoint: `${apiBase}/reports/summary?from=${fromStr}&to=${toStr}&month=${monthStr}`,
          method: "GET",
          cache: "no-store",
        });

        const summary = (res?.data ?? {}) as Record<string, unknown>;
        const next: Record<string, number> = {};
        for (const card of cards) {
          const raw = summary[card.key];
          next[card.key] = typeof raw === "number" ? raw : 0;
        }
        setCounts(next);
      } finally {
        // Keep skeleton visible briefly so users can perceive loading state.
        const elapsed = Date.now() - startedAt;
        const minSkeletonMs = 350;
        if (elapsed < minSkeletonMs) {
          await new Promise((resolve) => setTimeout(resolve, minSkeletonMs - elapsed));
        }
        setLoadingCounts(false);
      }
    };

    void loadCounts();
  }, [apiBase, cards, appliedFromDate, appliedMonth, appliedToDate, refreshTick]);

  return (
    <div className="space-y-6">
      <div className="rounded-2xl border border-gray-200 bg-linear-to-r from-blue-700 to-indigo-700 p-6 text-white shadow-sm overflow-hidden relative">
        {loadingCounts ? (
          <div className="flex items-center gap-3">
            <Skeleton className="h-10 w-10 shrink-0 rounded-xl bg-white/20 border-0" />
            <div className="space-y-2 flex-1 min-w-0">
              <Skeleton className="h-7 w-48 max-w-[70%] rounded-lg bg-white/25 border-0" />
              <Skeleton className="h-4 w-full max-w-xl rounded-lg bg-white/20 border-0" />
            </div>
          </div>
        ) : (
          <div className="flex items-center gap-3">
            <div className="h-10 w-10 rounded-xl bg-white/15 flex items-center justify-center">
              <ChartNoAxesColumn className="h-5 w-5" />
            </div>
            <div>
              <h1 className="text-2xl font-semibold tracking-tight">Reports Center</h1>
              <p className="text-sm text-slate-200">
                Open any report to view detailed data, filters, pagination, and exports.
              </p>
            </div>
          </div>
        )}
      </div>

      <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-5">
        <div className="md:col-span-2 xl:col-span-3 rounded-2xl border border-slate-200 bg-white p-4 shadow-sm">
          <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-5 gap-3">
            <div className="xl:col-span-2">
              <label className="text-xs text-slate-500 mb-1 block">Month</label>
              <input
                type="month"
                value={month}
                onChange={(e) => setMonth(e.target.value)}
                className="border border-slate-300 rounded-lg px-3 py-2 text-sm w-full bg-white"
              />
            </div>
            <div>
              <label className="text-xs text-slate-500 mb-1 block">From date</label>
              <input
                type="date"
                value={fromDate}
                onChange={(e) => setFromDate(e.target.value)}
                className="border border-slate-300 rounded-lg px-3 py-2 text-sm w-full bg-white"
              />
            </div>
            <div>
              <label className="text-xs text-slate-500 mb-1 block">To date</label>
              <input
                type="date"
                value={toDate}
                onChange={(e) => setToDate(e.target.value)}
                className="border border-slate-300 rounded-lg px-3 py-2 text-sm w-full bg-white"
              />
            </div>
            <div className="flex items-end">
              <ApplyFiltersButton
                fullWidth
                loading={loadingCounts}
                onClick={() => {
                  setAppliedMonth(month);
                  setAppliedFromDate(fromDate);
                  setAppliedToDate(toDate);
                  setRefreshTick((v) => v + 1);
                }}
              />
            </div>
          </div>
        </div>

        {loadingCounts
          ? cards.map((card) => (
            <div
              key={`skeleton-${card.key}`}
              className="rounded-2xl border border-gray-200 bg-white p-5 shadow-sm"
            >
              <div className="flex items-start justify-between gap-4">
                <div className="space-y-3 w-full min-w-0">
                  <Skeleton className="h-3 w-24 rounded-md" />
                  <Skeleton className="h-5 w-[88%] rounded-md" />
                  <Skeleton className="h-4 w-full rounded-md" />
                  <Skeleton className="h-4 w-[80%] rounded-md" />
                </div>
                <Skeleton className="h-11 w-11 shrink-0 rounded-xl" />
              </div>
              <div className="mt-5 pt-4 border-t border-gray-100 flex items-end justify-between gap-3">
                <div className="space-y-2">
                  <Skeleton className="h-3 w-28 rounded-md" />
                  <Skeleton className="h-8 w-20 rounded-md" />
                </div>
                <Skeleton className="h-4 w-24 rounded-md" />
              </div>
            </div>
          ))
          : cards.map((card, idx) => {
            const count = counts[card.key] ?? 0;
            const Icon =
              idx % 5 === 0
                ? FileText
                : idx % 5 === 1
                  ? Layers
                  : idx % 5 === 2
                    ? CalendarDays
                    : idx % 5 === 3
                      ? FileCheck2
                      : ChartNoAxesColumn;

            return (
              <button
                key={card.key}
                type="button"
                onClick={() => router.push(`${basePath}/${card.key}`)}
                className="group text-left rounded-2xl border border-gray-200 bg-white p-5 shadow-sm hover:shadow-md hover:border-slate-300 transition-all duration-200"
              >
                <div className="flex items-start justify-between gap-4">
                  <div className="space-y-2 min-w-0">
                    <p className="text-xs font-semibold uppercase tracking-wider text-slate-500">
                      Report
                    </p>
                    <h3 className="text-base font-semibold text-slate-900 leading-snug">
                      {card.title}
                    </h3>
                    <p className="text-sm text-slate-600 line-clamp-2">
                      {card.description}
                    </p>
                  </div>
                  <div className="h-11 w-11 rounded-xl bg-primary/10 text-primary flex items-center justify-center group-hover:bg-primary group-hover:text-primary-foreground transition-colors">
                    <Icon className="h-5 w-5" />
                  </div>
                </div>

                <div className="mt-5 pt-4 border-t border-gray-100 flex items-end justify-between">
                  <div>
                    <p className="text-xs text-slate-500">Total records</p>
                    <p className="text-2xl font-bold text-slate-900 leading-none">
                      {count.toLocaleString()}
                    </p>
                  </div>
                  <div className="inline-flex items-center gap-1 text-xs font-medium text-slate-600 group-hover:text-slate-900">
                    Open details
                    <ArrowUpRight className="h-3.5 w-3.5" />
                  </div>
                </div>
              </button>
            );
          })}
      </div>
    </div>
  );
}

