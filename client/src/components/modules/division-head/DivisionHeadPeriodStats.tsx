"use client";

import React, { useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import { format } from "date-fns";
import {
  CalendarDays,
  ChevronRight,
  CheckCircle,
  Clock,
  Users,
  FileEdit,
  X,
} from "lucide-react";

import {
  getDivisionHeadDashboardStats,
  getDivisionHeadDashboardSummary,
  type DivisionHeadDashboardStats,
  type DivisionHeadPeriodCounts,
} from "@/api/division-head";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { Calendar } from "@/components/ui/calendar";
import {
  Popover,
  PopoverContent,
  PopoverTrigger,
} from "@/components/ui/popover";
import {
  ALL_SCOPE,
  DivisionScopeFilter,
  scopeParams,
} from "@/components/common/DivisionScopeFilter";
import { StatsOverviewSkeleton } from "@/components/modules/division-head/DashboardSkeletons";
import { useDivisionHeadStats } from "@/components/modules/division-head/DivisionHeadStatsContext";

/** Today as YYYY-MM-DD in the same timezone the server counts days in. */
const todayKey = () =>
  new Intl.DateTimeFormat("en-CA", {
    timeZone: "Asia/Colombo",
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
  }).format(new Date());

const formatDayKey = (key: string) =>
  format(new Date(`${key}T00:00:00`), "EEE, d MMM yyyy");
const formatMonthKey = (key: string) =>
  format(new Date(`${key}-01T00:00:00`), "MMMM yyyy");

/** Same cards (titles, icons, links) as the live StatsOverview. */
const CARDS: Array<{
  key: keyof DivisionHeadPeriodCounts;
  title: string;
  icon: React.ElementType;
  color: string;
  href: string;
}> = [
  {
    key: "received",
    title: "Total Applications",
    icon: Users,
    color: "bg-gradient-to-br from-blue-500 to-indigo-600",
    href: "/division-head/total",
  },
  {
    key: "pending",
    title: "Pending Review",
    icon: Clock,
    color: "bg-gradient-to-br from-amber-500 to-orange-600",
    href: "/division-head/pending",
  },
  {
    key: "approved",
    title: "Approved",
    icon: CheckCircle,
    color: "bg-gradient-to-br from-emerald-500 to-green-600",
    href: "/division-head/approved",
  },
  {
    key: "reverted",
    title: "Reverted",
    icon: Clock,
    color: "bg-gradient-to-br from-rose-500 to-pink-600",
    href: "/division-head/reverted",
  },
  {
    key: "correctionRequested",
    title: "Request for Correction",
    icon: FileEdit,
    color: "bg-gradient-to-br from-violet-500 to-purple-600",
    href: "/division-head/corrections",
  },
];

export default function DivisionHeadPeriodStats({
  refreshKey,
}: {
  /** Bump to refetch (e.g. from the header Refresh button). */
  refreshKey: number;
}) {
  const router = useRouter();
  const today = todayKey();
  const [date, setDate] = useState(today);
  const [year, setYear] = useState(today.slice(0, 4));
  const [datePickerOpen, setDatePickerOpen] = useState(false);
  const [stats, setStats] = useState<DivisionHeadDashboardStats | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [loaded, setLoaded] = useState(false);
  const [dateFilterOn, setDateFilterOn] = useState(false);
  const [scope, setScope] = useState({
    divisionCode: ALL_SCOPE,
    subdivisionCode: ALL_SCOPE,
  });
  // All-time counts from the dashboard summary — the cards as they were before
  // the date filter, shown when the filter is cleared.
  const { stats: overall, loading: overallLoading } = useDivisionHeadStats();
  const overallValues: DivisionHeadPeriodCounts = {
    received: overall.total,
    pending: overall.pending,
    approved: overall.approved,
    reverted: overall.reverted,
    correctionRequested: overall.correctionRequested,
  };

  // All time with a division selected: the same summary, for that division only
  // (the shared summary above also feeds the sidebar, so it stays unfiltered).
  const { divisionCode, subdivisionCode } = scopeParams(
    scope.divisionCode,
    scope.subdivisionCode,
  );
  const scopeKey =
    divisionCode || subdivisionCode
      ? `${divisionCode ?? ""}|${subdivisionCode ?? ""}|${refreshKey}`
      : null;
  const [scopedOverall, setScopedOverall] = useState<{
    key: string;
    values: DivisionHeadPeriodCounts | null;
  } | null>(null);

  useEffect(() => {
    if (!scopeKey) return;
    let stale = false;
    getDivisionHeadDashboardSummary({ divisionCode, subdivisionCode })
      .then((res) => {
        if (stale) return;
        const counts = res?.data?.counts;
        setScopedOverall({
          key: scopeKey,
          values: {
            received: counts?.total ?? 0,
            pending: counts?.pending ?? 0,
            approved: counts?.approved ?? 0,
            reverted: counts?.reverted ?? 0,
            correctionRequested: counts?.correctionRequested ?? 0,
          },
        });
      })
      .catch((err) => {
        if (stale) return;
        setScopedOverall({ key: scopeKey, values: null });
        setError(
          err instanceof Error ? err.message : "Failed to load dashboard stats",
        );
      });
    return () => {
      stale = true;
    };
  }, [scopeKey, divisionCode, subdivisionCode]);

  const scopedOverallReady = scopedOverall?.key === scopeKey;
  const allTimeValues = scopeKey
    ? scopedOverallReady
      ? scopedOverall?.values
      : undefined
    : overallValues;
  const cardValues = dateFilterOn ? stats?.day : allTimeValues;
  const cardsLoading = dateFilterOn
    ? !loaded
    : scopeKey
      ? !scopedOverallReady
      : overallLoading;
  /** Date view: the list of exactly this card on the selected date. All time:
   *  the card's usual list. Both keep the selected division. */
  const cardRoute = (card: (typeof CARDS)[number]) => {
    const query = new URLSearchParams();
    if (dateFilterOn) {
      query.set("statsCard", card.key);
      query.set("statsDate", date);
      if (divisionCode) query.set("statsDivisionCode", divisionCode);
      if (subdivisionCode) query.set("statsSubdivisionCode", subdivisionCode);
    } else {
      if (divisionCode) query.set("division", divisionCode);
      if (subdivisionCode) query.set("subDivision", subdivisionCode);
    }
    const qs = query.toString();
    return qs ? `${card.href}?${qs}` : card.href;
  };

  useEffect(() => {
    // Ignore responses of superseded requests (date / year changed meanwhile).
    let stale = false;
    getDivisionHeadDashboardStats({
      date,
      year,
      ...scopeParams(scope.divisionCode, scope.subdivisionCode),
    })
      .then((res) => {
        if (stale) return;
        setStats(res?.data ?? null);
        setError(null);
      })
      .catch((err) => {
        if (stale) return;
        setStats(null);
        setError(
          err instanceof Error ? err.message : "Failed to load dashboard stats",
        );
      })
      .finally(() => {
        if (!stale) setLoaded(true);
      });
    return () => {
      stale = true;
    };
  }, [date, year, scope, refreshKey]);

  const yearRow = stats?.years.find((y) => y.year === stats.year);

  return (
    <div className="space-y-6">
      {error && (
        <div className="rounded-lg border border-amber-200 bg-amber-50 px-4 py-3 text-sm text-amber-800">
          {error}
        </div>
      )}

      {/* Selected day */}
      <div className="rounded-2xl border border-gray-200 bg-gray-50/60 p-4">
        <div className="flex flex-wrap items-center justify-between gap-3 mb-4">
          <div>
            <h2 className="text-base font-semibold text-gray-900">
              {!dateFilterOn
                ? "All time"
                : date === today
                  ? "Today"
                  : formatDayKey(date)}
            </h2>
            <p className="text-xs text-gray-500">
              {dateFilterOn
                ? "Daily numbers for the selected date"
                : "Overall numbers, no date filter"}
            </p>
          </div>
          <div className="flex flex-wrap items-center gap-2">
            {stats && (
              <DivisionScopeFilter
                divisions={stats.divisions}
                divisionCode={scope.divisionCode}
                subdivisionCode={scope.subdivisionCode}
                onChange={setScope}
              />
            )}
            {dateFilterOn && (
              <button
                type="button"
                onClick={() => setDateFilterOn(false)}
                className="flex items-center gap-1.5 rounded-md border border-gray-200 bg-white px-3 h-9 text-sm text-gray-700 hover:bg-gray-50"
              >
                <X className="h-4 w-4 text-gray-500" />
                Clear filter
              </button>
            )}
            <Popover open={datePickerOpen} onOpenChange={setDatePickerOpen}>
              <PopoverTrigger asChild>
                <button
                  type="button"
                  className="flex items-center gap-2 rounded-md border border-gray-200 bg-white px-3 h-9 text-sm text-gray-900 hover:bg-gray-50"
                >
                  <CalendarDays className="h-4 w-4 text-gray-500" />
                  {dateFilterOn ? formatDayKey(date) : "Select date"}
                </button>
              </PopoverTrigger>
              <PopoverContent align="end" className="w-auto p-0 bg-white">
                <Calendar
                  mode="single"
                  selected={
                    dateFilterOn ? new Date(`${date}T00:00:00`) : undefined
                  }
                  defaultMonth={new Date(`${date}T00:00:00`)}
                  disabled={{ after: new Date(`${today}T00:00:00`) }}
                  onSelect={(picked) => {
                    if (!picked) return;
                    setDate(format(picked, "yyyy-MM-dd"));
                    setDateFilterOn(true);
                    setDatePickerOpen(false);
                  }}
                />
              </PopoverContent>
            </Popover>
          </div>
        </div>

        {cardsLoading ? (
          <StatsOverviewSkeleton />
        ) : (
          <div className="grid grid-cols-1 sm:grid-cols-2 md:grid-cols-3 xl:grid-cols-5 gap-4">
            {CARDS.map((card) => {
              const Icon = card.icon;
              return (
                <div
                  key={card.key}
                  onClick={() => router.push(cardRoute(card))}
                  className="relative group cursor-pointer transition-all duration-300 hover:scale-[1.02]"
                >
                  <div className="absolute inset-0 bg-gradient-to-br from-white to-gray-50 rounded-2xl border border-gray-200 shadow-sm group-hover:shadow-xl transition-shadow" />
                  <div className="relative p-6">
                    <div className="flex items-start justify-between mb-4">
                      <div className={`p-3 rounded-xl ${card.color} shadow-lg`}>
                        <Icon className="h-6 w-6 text-white" />
                      </div>
                      <ChevronRight className="h-5 w-5 text-gray-400 group-hover:text-blue-600 transition-colors" />
                    </div>
                    <p className="text-sm font-medium text-gray-500 mb-1">
                      {card.title}
                    </p>
                    <p className="text-3xl font-bold text-gray-900">
                      {cardValues?.[card.key] ?? 0}
                    </p>
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </div>

      {/* Month wise / Year wise */}
      {stats && (
        <div className="grid grid-cols-1 lg:grid-cols-5 gap-6">
          <div className="lg:col-span-3 rounded-2xl border border-gray-200 bg-white shadow-sm">
            <div className="flex items-center justify-between p-5 pb-3">
              <div>
                <h3 className="text-sm font-semibold text-gray-900">
                  Month wise
                </h3>
                <p className="text-xs text-gray-500">
                  Applications for each month
                </p>
              </div>
              <Select value={year} onValueChange={setYear}>
                <SelectTrigger className="h-9 w-28 text-sm border-gray-200 bg-white">
                  <SelectValue />
                </SelectTrigger>
                <SelectContent className="bg-white">
                  {stats.years.map((y) => (
                    <SelectItem key={y.year} value={y.year}>
                      {y.year}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>
            <PeriodTable
              firstColumn="Month"
              rows={stats.months.map((m) => ({
                key: m.month,
                label: formatMonthKey(m.month),
                badge: m.month === today.slice(0, 7) ? "This month" : undefined,
                counts: m,
              }))}
              footer={
                yearRow && { label: `Total ${stats.year}`, counts: yearRow }
              }
            />
          </div>

          <div className="lg:col-span-2 rounded-2xl border border-gray-200 bg-white shadow-sm self-start">
            <div className="p-5 pb-3">
              <h3 className="text-sm font-semibold text-gray-900">Year wise</h3>
              <p className="text-xs text-gray-500">
                Applications for each year
              </p>
            </div>
            <PeriodTable
              firstColumn="Year"
              rows={stats.years.map((y) => ({
                key: y.year,
                label:
                  y.year === today.slice(0, 4) ? `${y.year} (to date)` : y.year,
                counts: y,
              }))}
            />
            <p className="px-5 py-4 text-xs text-gray-500">
              Total Applications of a year match the sum of its months. The
              other columns count each application once per month and once per
              year, even if it appears on several days or in several months.
            </p>
          </div>
        </div>
      )}
    </div>
  );
}

function PeriodTable({
  firstColumn,
  rows,
  footer,
}: {
  firstColumn: string;
  rows: Array<{
    key: string;
    label: string;
    badge?: string;
    counts: DivisionHeadPeriodCounts;
  }>;
  footer?: { label: string; counts: DivisionHeadPeriodCounts };
}) {
  return (
    <div className="overflow-x-auto">
      <table className="w-full text-sm">
        <thead className="bg-gray-50 text-xs text-gray-500">
          <tr>
            <th className="text-left py-2.5 px-5 font-medium">{firstColumn}</th>
            {CARDS.map((c) => (
              <th key={c.key} className="text-right py-2.5 px-3 font-medium">
                {c.title}
              </th>
            ))}
          </tr>
        </thead>
        <tbody className="divide-y divide-gray-100">
          {rows.map((r) => (
            <tr key={r.key} className={r.badge ? "bg-violet-50/60" : ""}>
              <td className="py-2.5 px-5 text-gray-900 whitespace-nowrap">
                {r.label}
                {r.badge && (
                  <span className="ml-2 rounded-full bg-violet-600 px-2 py-0.5 text-[10px] font-medium text-white">
                    {r.badge}
                  </span>
                )}
              </td>
              {CARDS.map((c) => (
                <td key={c.key} className="py-2.5 px-3 text-right">
                  {r.counts[c.key]}
                </td>
              ))}
            </tr>
          ))}
        </tbody>
        {footer && (
          <tfoot className="border-t border-gray-200 font-semibold text-gray-900">
            <tr>
              <td className="py-2.5 px-5">{footer.label}</td>
              {CARDS.map((c) => (
                <td key={c.key} className="py-2.5 px-3 text-right">
                  {footer.counts[c.key]}
                </td>
              ))}
            </tr>
          </tfoot>
        )}
      </table>
    </div>
  );
}
