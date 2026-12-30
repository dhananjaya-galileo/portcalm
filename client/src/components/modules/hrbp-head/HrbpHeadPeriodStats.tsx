"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { format } from "date-fns";
import {
  AlertCircle,
  CalendarDays,
  CheckCircle2,
  Clock,
  Hourglass,
  UserCog,
  Users,
  X,
  XCircle,
  type LucideIcon,
} from "lucide-react";

import {
  getHrbpHeadPeriodStats,
  type HrbpHeadPeriodCounts,
  type HrbpHeadPeriodStats as PeriodStats,
} from "@/api/hrbp-head";
import { useHrbpHeadStore } from "@/store/hrbp-head/hrbpHeadStore";
import { HrStatCard } from "../hrbp/HrStatCard";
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

/** Period counts plus Completed, which is the same figure as Total Employees. */
type CardValues = HrbpHeadPeriodCounts & { completed: number };

/** Same cards, text and colours as the original dashboard; only the values
 *  follow the date filter. Row 1 uses HrStatCard, row 2 the status-card style. */
const CARDS: Array<{
  key: keyof CardValues;
  title: string;
  description: string;
  icon: LucideIcon;
  row: 1 | 2;
  href?: string;
  highlight?: boolean;
  /** Row 2 icon colours (text / background). */
  color?: { text: string; bg: string };
  /** Shown as a column in the Month / Year tables. */
  inTable: boolean;
  format?: (value: number) => string;
}> = [
  {
    key: "received",
    row: 1,
    title: "Total Candidates",
    description: "All candidates in onboarding pipeline",
    icon: Users,
    href: "/hrbp-head/candidates",
    highlight: true,
    inTable: true,
  },
  {
    key: "employees",
    row: 1,
    title: "Total Employees",
    description: "Employees in your division scope",
    icon: UserCog,
    href: "/hrbp-head/employees",
    inTable: true,
  },
  {
    key: "divisionErTasks",
    row: 1,
    title: "Division ER Tasks",
    description: "Candidates awaiting division ER action",
    icon: AlertCircle,
    inTable: true,
  },
  {
    key: "inProgress",
    row: 2,
    color: { text: "text-blue-500", bg: "bg-blue-50" },
    title: "In Progress",
    description: "Candidates actively processing",
    icon: Clock,
    inTable: true,
  },
  {
    key: "completed",
    row: 2,
    color: { text: "text-green-500", bg: "bg-green-50" },
    title: "Completed",
    description: "Successfully hired employees",
    icon: CheckCircle2,
    inTable: false,
  },
  {
    key: "pending",
    row: 2,
    color: { text: "text-amber-500", bg: "bg-amber-50" },
    title: "Pending",
    description: "Awaiting action",
    icon: Hourglass,
    inTable: true,
  },
  {
    key: "rejected",
    row: 2,
    color: { text: "text-red-500", bg: "bg-red-50" },
    title: "Rejected",
    description: "Applications rejected",
    icon: XCircle,
    inTable: true,
  },
];

const TABLE_COLUMNS = CARDS.filter((c) => c.inTable);

/** "No division / sub-division selected" value for the scope dropdowns. */
const ALL = "all";

const formatValue = (card: (typeof CARDS)[number], value: number) =>
  card.format ? card.format(value) : String(value);

export default function HrbpHeadPeriodStats() {
  const today = todayKey();
  const [date, setDate] = useState(today);
  const [year, setYear] = useState(today.slice(0, 4));
  const [datePickerOpen, setDatePickerOpen] = useState(false);
  const [dateFilterOn, setDateFilterOn] = useState(false);
  const [stats, setStats] = useState<PeriodStats | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [loaded, setLoaded] = useState(false);
  const [divisionCode, setDivisionCode] = useState(ALL);
  const [subdivisionCode, setSubdivisionCode] = useState(ALL);
  // All-time counts from the dashboard summary — the cards as they were before
  // the date filter, shown when the filter is cleared.
  const overall = useHrbpHeadStore((s) => s.dashboardStats);
  /** Date view: the records behind this card on the selected date (in the
   *  selected division). All time: the card's usual link. */
  const cardHref = (key: string, href: string) => {
    if (!dateFilterOn) return href;
    const query = new URLSearchParams({ statsCard: key, statsDate: date });
    if (divisionCode !== ALL) query.set("statsDivisionCode", divisionCode);
    if (subdivisionCode !== ALL) query.set("statsSubdivisionCode", subdivisionCode);
    return `${href}?${query.toString()}`;
  };

  useEffect(() => {
    // Ignore responses of superseded requests (date / year changed meanwhile).
    let stale = false;
    getHrbpHeadPeriodStats({
      date,
      year,
      divisionCode: divisionCode === ALL ? undefined : divisionCode,
      subdivisionCode: subdivisionCode === ALL ? undefined : subdivisionCode,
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
  }, [date, year, divisionCode, subdivisionCode]);

  const cardValues: CardValues | null = dateFilterOn
    ? stats && { ...stats.day, completed: stats.day.employees }
    : {
        received: overall?.totalCandidates ?? 0,
        employees: overall?.totalEmployees ?? 0,
        inProgress: overall?.inProgress ?? 0,
        rejected: overall?.rejected ?? 0,
        divisionErTasks: overall?.divisionErTasks ?? 0,
        completed: overall?.completed ?? 0,
        pending: overall?.pending ?? 0,
      };
  const yearRow = stats?.years.find((y) => y.year === stats.year);
  // Division / sub-division filter: only for users covering more than one, and
  // only on the date view (the all-time numbers are the summary's).
  const divisions = stats?.divisions ?? [];
  const allSubDivisions = divisions.flatMap((d) => d.subDivisions);
  const subDivisionOptions =
    divisionCode === ALL
      ? allSubDivisions
      : (divisions.find((d) => d.code === divisionCode)?.subDivisions ?? []);
  const showScopeFilter =
    dateFilterOn && (divisions.length > 1 || allSubDivisions.length > 1);
  const valueOf = (card: (typeof CARDS)[number]) =>
    dateFilterOn && !loaded
      ? "…"
      : formatValue(card, cardValues?.[card.key] ?? 0);

  return (
    <div className="space-y-6">
      {error && (
        <div className="rounded-lg border border-amber-200 bg-amber-50 px-4 py-3 text-sm text-amber-800">
          {error}
        </div>
      )}

      {/* Selected day */}
      <div className="rounded-xl border border-gray-200 bg-white/60 p-4">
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
            {showScopeFilter && (
              <>
                <Select
                  value={divisionCode}
                  onValueChange={(value) => {
                    setDivisionCode(value);
                    setSubdivisionCode(ALL);
                  }}
                >
                  <SelectTrigger className="h-9 w-48 text-sm border-gray-200 bg-white">
                    <SelectValue placeholder="All divisions" />
                  </SelectTrigger>
                  <SelectContent className="bg-white">
                    <SelectItem value={ALL}>All divisions</SelectItem>
                    {divisions.map((d) => (
                      <SelectItem key={d.code} value={d.code}>
                        {d.name} ({d.code})
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
                {allSubDivisions.length > 0 && (
                  <Select
                    value={subdivisionCode}
                    onValueChange={setSubdivisionCode}
                  >
                    <SelectTrigger className="h-9 w-48 text-sm border-gray-200 bg-white">
                      <SelectValue placeholder="All sub-divisions" />
                    </SelectTrigger>
                    <SelectContent className="bg-white">
                      <SelectItem value={ALL}>All sub-divisions</SelectItem>
                      {subDivisionOptions.map((sd) => (
                        <SelectItem key={sd.code} value={sd.code}>
                          {sd.name} ({sd.code})
                        </SelectItem>
                      ))}
                    </SelectContent>
                  </Select>
                )}
              </>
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

        <div className="space-y-4">
          {/* Main Stats Cards with Links */}
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
            {CARDS.filter((card) => card.row === 1).map((card) => {
              const statCard = (
                <HrStatCard
                  title={card.title}
                  description={card.description}
                  value={valueOf(card)}
                  icon={card.icon}
                  highlight={card.highlight}
                />
              );
              return card.href ? (
                <Link
                  key={card.key}
                  href={cardHref(card.key, card.href)}
                  className="block transition-transform hover:scale-105"
                >
                  {statCard}
                </Link>
              ) : (
                <div key={card.key}>{statCard}</div>
              );
            })}
          </div>

          {/* Status Cards with Icons */}
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
            {CARDS.filter((card) => card.row === 2).map((card) => {
              const Icon = card.icon;
              return (
                <div
                  key={card.key}
                  className="bg-white rounded-xl border border-gray-200 p-4 shadow-sm hover:shadow-md transition-shadow"
                >
                  <div className="flex items-center justify-between">
                    <div>
                      <p className="text-sm text-gray-600 flex items-center gap-1">
                        <Icon className={`h-4 w-4 ${card.color?.text}`} />
                        {card.title}
                      </p>
                      <p className="text-2xl font-bold text-gray-900 mt-1">
                        {valueOf(card)}
                      </p>
                    </div>
                    <div className={`p-3 ${card.color?.bg} rounded-lg`}>
                      <Icon className={`h-6 w-6 ${card.color?.text}`} />
                    </div>
                  </div>
                  <p className="text-xs text-gray-500 mt-2">
                    {card.description}
                  </p>
                </div>
              );
            })}
          </div>
        </div>
      </div>

      {/* Month wise / Year wise */}
      {stats && (
        <div className="grid grid-cols-1 lg:grid-cols-5 gap-6">
          <div className="lg:col-span-3 rounded-xl border border-gray-200 bg-white shadow-sm">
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

          <div className="lg:col-span-2 rounded-xl border border-gray-200 bg-white shadow-sm self-start">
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
              Total Candidates, Total Employees and Pending of a year match the
              sum of its months. In Progress, Rejected and Division ER Tasks
              count each candidate once per month and once per year, even if
              they appear on several days or in several months.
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
    counts: HrbpHeadPeriodCounts;
  }>;
  footer?: { label: string; counts: HrbpHeadPeriodCounts };
}) {
  return (
    <div className="overflow-x-auto">
      <table className="w-full text-sm">
        <thead className="bg-gray-50 text-xs text-gray-500">
          <tr>
            <th className="text-left py-2.5 px-5 font-medium">{firstColumn}</th>
            {TABLE_COLUMNS.map((c) => (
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
              {TABLE_COLUMNS.map((c) => (
                <td key={c.key} className="py-2.5 px-3 text-right">
                  {formatValue(
                    c,
                    r.counts[c.key as keyof HrbpHeadPeriodCounts],
                  )}
                </td>
              ))}
            </tr>
          ))}
        </tbody>
        {footer && (
          <tfoot className="border-t border-gray-200 font-semibold text-gray-900">
            <tr>
              <td className="py-2.5 px-5">{footer.label}</td>
              {TABLE_COLUMNS.map((c) => (
                <td key={c.key} className="py-2.5 px-3 text-right">
                  {formatValue(
                    c,
                    footer.counts[c.key as keyof HrbpHeadPeriodCounts],
                  )}
                </td>
              ))}
            </tr>
          </tfoot>
        )}
      </table>
    </div>
  );
}
