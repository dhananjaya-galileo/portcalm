"use client";

import { useEffect, useState } from "react";
import { format } from "date-fns";
import { Users, UserCheck, UserX, Clock, CalendarDays, X } from "lucide-react";

import {
  getDivisionErDashboardStats,
  type DivisionErDashboardStats,
} from "@/api/division-er";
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
import { StatsOverviewSkeleton } from "@/components/modules/division-head/DashboardSkeletons";
import StatsCards from "./StatsCards";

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

/** All-time counts from the dashboard summary — the cards as they were before
 *  the date filter, shown when the filter is cleared. */
type OverallCounts = {
  total: number;
  activeCarder?: number;
  pending: number;
  inProgress: number;
};

type Props = {
  /** Bump to refetch (e.g. from the header Refresh button). */
  refreshKey: number;
  onNavigate: (route: string) => void;
  overallCounts: OverallCounts | null;
  overallLoading: boolean;
};

export default function PeriodStatsSection({
  refreshKey,
  onNavigate,
  overallCounts,
  overallLoading,
}: Props) {
  const today = todayKey();
  const [date, setDate] = useState(today);
  const [year, setYear] = useState(today.slice(0, 4));
  const [datePickerOpen, setDatePickerOpen] = useState(false);
  const [dateFilterOn, setDateFilterOn] = useState(false);
  const [stats, setStats] = useState<DivisionErDashboardStats | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [loaded, setLoaded] = useState(false);

  useEffect(() => {
    // Ignore responses of superseded requests (filters changed meanwhile).
    let stale = false;
    getDivisionErDashboardStats({ date, year })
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
  }, [date, year, refreshKey]);

  const yearRow = stats?.years.find((y) => y.year === stats.year);
  const isToday = date === today;

  const cardValues = dateFilterOn
    ? stats && {
        total: stats.day.received,
        active: stats.day.activeCandidates,
        awaiting: stats.day.awaitingCorrections,
        inProgress: stats.day.inProgress,
      }
    : overallCounts && {
        total: overallCounts.total,
        active: overallCounts.activeCarder ?? 0,
        awaiting: overallCounts.pending,
        inProgress: overallCounts.inProgress,
      };
  const cardsLoading = dateFilterOn ? !loaded : overallLoading;
  /** Date view: the list of exactly this card on the selected date. All time:
   *  the card's usual link. */
  const cardRoute = (statsCard: string, allTimeRoute: string) =>
    dateFilterOn
      ? `/division-er/candidates?statsCard=${statsCard}&statsDate=${date}`
      : allTimeRoute;

  const dayCards = cardValues
    ? [
        {
          title: "Total Candidates",
          value: cardValues.total,
          icon: Users,
          color: "bg-gradient-to-br from-blue-500 to-blue-600",
          route: cardRoute("received", "/division-er/candidates"),
        },
        {
          title: "Active Candidates",
          value: cardValues.active,
          icon: UserCheck,
          color: "bg-gradient-to-br from-emerald-500 to-emerald-600",
          route: cardRoute(
            "activeCandidates",
            "/division-er/candidates?status=active-carder",
          ),
        },
        {
          title: "Awaiting Corrections",
          value: cardValues.awaiting,
          icon: UserX,
          color: "bg-gradient-to-br from-rose-500 to-rose-600",
          route: cardRoute(
            "awaitingCorrections",
            "/division-er/candidates?status=pending",
          ),
        },
        {
          title: "Onboarding In Progress",
          value: cardValues.inProgress,
          icon: Clock,
          color: "bg-gradient-to-br from-amber-500 to-amber-600",
          route: cardRoute(
            "inProgress",
            "/division-er/candidates?status=in-progress",
          ),
        },
      ]
    : [];

  return (
    <div className="space-y-6 mb-8">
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
                : isToday
                  ? "Today"
                  : formatDayKey(date)}
            </h2>
            <p className="text-xs text-gray-500">
              {dateFilterOn
                ? "Daily numbers for the selected date"
                : "Overall numbers, no date filter"}
            </p>
          </div>
          <div className="flex items-center gap-2">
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
          // Original dashboard cards; bars stay "% of all candidates" as before.
          <StatsCards
            items={dayCards}
            totalValue={overallCounts?.total || 1}
            onNavigate={onNavigate}
          />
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
                ...m,
              }))}
              footer={
                yearRow && {
                  label: `Total ${stats.year}`,
                  ...yearRow,
                }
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
                ...y,
              }))}
            />
            <p className="px-5 py-4 text-xs text-gray-500">
              Total Candidates of a year match the sum of its months. Active
              Candidates, Awaiting Corrections and Onboarding In Progress count
              each candidate once per month and once per year, even if they
              appear on several days or in several months.
            </p>
          </div>
        </div>
      )}
    </div>
  );
}

type PeriodRow = {
  label: string;
  received: number;
  activeCandidates: number;
  awaitingCorrections: number;
  inProgress: number;
};

function PeriodTable({
  firstColumn,
  rows,
  footer,
}: {
  firstColumn: string;
  rows: Array<PeriodRow & { key: string; badge?: string }>;
  footer?: PeriodRow | undefined;
}) {
  return (
    <div className="overflow-x-auto">
      <table className="w-full text-sm">
        <thead className="bg-gray-50 text-xs text-gray-500">
          <tr>
            <th className="text-left py-2.5 px-5 font-medium">{firstColumn}</th>
            <th className="text-right py-2.5 px-3 font-medium">
              Total Candidates
            </th>
            <th className="text-right py-2.5 px-3 font-medium">
              Active Candidates
            </th>
            <th className="text-right py-2.5 px-3 font-medium">
              Awaiting Corrections
            </th>
            <th className="text-right py-2.5 px-5 font-medium">
              Onboarding In Progress
            </th>
          </tr>
        </thead>
        <tbody className="divide-y divide-gray-100">
          {rows.map((r) => (
            <tr key={r.key} className={r.badge ? "bg-violet-50/60" : ""}>
              <td className="py-2.5 px-5 text-gray-900">
                {r.label}
                {r.badge && (
                  <span className="ml-2 rounded-full bg-violet-600 px-2 py-0.5 text-[10px] font-medium text-white">
                    {r.badge}
                  </span>
                )}
              </td>
              <td className="py-2.5 px-3 text-right">{r.received}</td>
              <td className="py-2.5 px-3 text-right">{r.activeCandidates}</td>
              <td className="py-2.5 px-3 text-right">
                {r.awaitingCorrections}
              </td>
              <td className="py-2.5 px-5 text-right">{r.inProgress}</td>
            </tr>
          ))}
        </tbody>
        {footer && (
          <tfoot className="border-t border-gray-200 font-semibold text-gray-900">
            <tr>
              <td className="py-2.5 px-5">{footer.label}</td>
              <td className="py-2.5 px-3 text-right">{footer.received}</td>
              <td className="py-2.5 px-3 text-right">
                {footer.activeCandidates}
              </td>
              <td className="py-2.5 px-3 text-right">
                {footer.awaitingCorrections}
              </td>
              <td className="py-2.5 px-5 text-right">{footer.inProgress}</td>
            </tr>
          </tfoot>
        )}
      </table>
    </div>
  );
}
