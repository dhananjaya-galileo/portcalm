"use client";

import { useEffect, useState } from "react";
import { format } from "date-fns";
import { CalendarDays, X } from "lucide-react";

import {
  getVisaTeamPeriodStats,
  type VisaTeamPeriodCounts,
  type VisaTeamPeriodStats,
} from "@/api/visa-head";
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

/** Table columns, in the dashboard's card order. */
const COLUMNS: Array<{ key: keyof VisaTeamPeriodCounts; title: string }> = [
  { key: "received", title: "Total Applications" },
  { key: "pending", title: "Pending" },
  { key: "approved", title: "Approved" },
  { key: "reverted", title: "Returned" },
  { key: "leWorkorder", title: "LE Workorder" },
];

/** Date / year selection and the stats for it. When the filter is cleared the
 *  dashboard shows its original live numbers. */
export function useVisaTeamPeriodStats(
  refreshKey: number,
  enabled: boolean,
  fetchStats: typeof getVisaTeamPeriodStats = getVisaTeamPeriodStats,
  /** Open on the all-time numbers instead of today. */
  startOnAllTime = false,
) {
  const today = todayKey();
  const [date, setDate] = useState(today);
  const [year, setYear] = useState(today.slice(0, 4));
  const [dateFilterChoice, setDateFilterOn] = useState<boolean | null>(null);
  const dateFilterOn = dateFilterChoice ?? !startOnAllTime;
  const [stats, setStats] = useState<VisaTeamPeriodStats | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [loaded, setLoaded] = useState(false);

  useEffect(() => {
    if (!enabled) return;
    // Ignore responses of superseded requests (date / year changed meanwhile).
    let stale = false;
    fetchStats({ date, year })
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
  }, [date, year, refreshKey, enabled, fetchStats]);

  return {
    today,
    date,
    setDate,
    year,
    setYear,
    dateFilterOn,
    setDateFilterOn,
    stats,
    error,
    loaded,
  };
}

type PeriodState = ReturnType<typeof useVisaTeamPeriodStats>;

export function VisaTeamDateFilterBar({ period }: { period: PeriodState }) {
  const { today, date, setDate, dateFilterOn, setDateFilterOn, error } = period;
  const [open, setOpen] = useState(false);

  return (
    <div className="space-y-3">
      {error && (
        <div className="rounded-lg border border-amber-200 bg-amber-50 px-4 py-3 text-sm text-amber-800">
          {error}
        </div>
      )}
      <div className="flex flex-wrap items-center justify-between gap-3">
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
          <Popover open={open} onOpenChange={setOpen}>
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
                  setOpen(false);
                }}
              />
            </PopoverContent>
          </Popover>
        </div>
      </div>
    </div>
  );
}

export function VisaTeamPeriodTables({ period }: { period: PeriodState }) {
  const { stats, year, setYear, today } = period;
  if (!stats) return null;
  const yearRow = stats.years.find((y) => y.year === stats.year);

  return (
    <div className="grid grid-cols-1 lg:grid-cols-5 gap-6">
      <div className="lg:col-span-3 bg-white border border-gray-200 rounded-2xl shadow-sm">
        <div className="flex items-center justify-between p-5 pb-3">
          <div>
            <h3 className="text-sm font-semibold text-gray-900">Month wise</h3>
            <p className="text-xs text-gray-500">Applications for each month</p>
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
          footer={yearRow && { label: `Total ${stats.year}`, counts: yearRow }}
        />
      </div>

      <div className="lg:col-span-2 self-start bg-white border border-gray-200 rounded-2xl shadow-sm">
        <div className="p-5 pb-3">
          <h3 className="text-sm font-semibold text-gray-900">Year wise</h3>
          <p className="text-xs text-gray-500">Applications for each year</p>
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
          Total Applications and LE Workorder of a year match the sum of its
          months. Pending, Approved and Returned count each application once per
          month and once per year, even if they appear on several days or in
          several months.
        </p>
      </div>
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
    counts: VisaTeamPeriodCounts;
  }>;
  footer?: { label: string; counts: VisaTeamPeriodCounts };
}) {
  return (
    <div className="overflow-x-auto">
      <table className="w-full text-sm">
        <thead className="bg-gray-50 text-xs text-gray-500">
          <tr>
            <th className="text-left py-2.5 px-5 font-medium">{firstColumn}</th>
            {COLUMNS.map((c) => (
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
              {COLUMNS.map((c) => (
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
              {COLUMNS.map((c) => (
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
