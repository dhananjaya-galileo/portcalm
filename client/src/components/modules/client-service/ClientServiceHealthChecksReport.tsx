"use client";

import { useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import {
  AlertTriangle,
  CalendarCheck,
  CalendarClock,
  CalendarX,
  CheckCircle2,
  HeartPulse,
  RefreshCw,
  Search,
  Stethoscope,
  UserPlus,
  Users,
  X,
  XCircle,
  type LucideIcon,
} from "lucide-react";
import {
  exportClientServiceHealthChecksReport,
  getClientServiceHealthChecksReport,
  HEALTH_CHECK_TYPES,
  type ClientServiceHealthChecksReport,
  type HealthCheckStage,
  type HealthCheckType,
} from "@/api/client-service";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { Input } from "@/components/ui/input";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { HrStatCard } from "@/components/modules/hrbp/HrStatCard";
import PaginationComponent from "@/components/modules/division-head/ui/PaginationComponent";
import { ScopeFilters, useAssignedScope } from "./ScopeFilters";
import { ReportActions, reportTodayKey, usePersistedFilters } from "./reportKit";
import {
  useClientServiceBasePath,
  ErrorNotice,
  PageHeader,
  formatDate,
  humanize,
  useDebouncedValue,
} from "./shared";

const STAGE_META: Record<
  HealthCheckStage,
  { label: string; description: string; icon: LucideIcon; tone: string }
> = {
  TO_BE_CONDUCTED: {
    label: "To Be Conducted",
    description: "Not yet done",
    icon: Stethoscope,
    tone: "bg-blue-100 text-blue-700 border-blue-200",
  },
  AWAITING_BOOKING: {
    label: "Awaiting Booking",
    description: "Date proposed, slot not confirmed",
    icon: CalendarClock,
    tone: "bg-amber-100 text-amber-700 border-amber-200",
  },
  SLOT_NOT_AVAILABLE: {
    label: "Slot Not Available",
    description: "Needs re-booking",
    icon: CalendarX,
    tone: "bg-orange-100 text-orange-700 border-orange-200",
  },
  BOOKED_FORWARD: {
    label: "Booked Forward",
    description: "Slot confirmed, today or later",
    icon: CalendarCheck,
    tone: "bg-indigo-100 text-indigo-700 border-indigo-200",
  },
  OVERDUE: {
    label: "Result Pending",
    description: "Appointment date passed, no result recorded",
    icon: AlertTriangle,
    tone: "bg-red-100 text-red-700 border-red-200",
  },
  COMPLETED: {
    label: "Completed",
    description: "Health check done",
    icon: CheckCircle2,
    tone: "bg-green-100 text-green-700 border-green-200",
  },
  FAILED: {
    label: "Failed",
    description: "Result rejected",
    icon: XCircle,
    tone: "bg-red-100 text-red-700 border-red-200",
  },
};

const STAGE_ORDER: HealthCheckStage[] = [
  "TO_BE_CONDUCTED",
  "BOOKED_FORWARD",
  "AWAITING_BOOKING",
  "SLOT_NOT_AVAILABLE",
  "OVERDUE",
  "COMPLETED",
  "FAILED",
];

const TYPE_META: Record<HealthCheckType, { label: string; icon: LucideIcon }> = {
  NEW: { label: "New", icon: UserPlus },
  RENEWAL: { label: "Renewal", icon: RefreshCw },
  DEPENDENT: { label: "Dependent", icon: Users },
};

const FILTERS_KEY = "client-service:health-checks:filters";

type View = "all" | "month" | "day";

interface Filters {
  divisionCode: string;
  subDivisionCode: string;
  nationality: string;
  stage: string;
  type: string;
  search: string;
  view: View;
  month: string; // YYYY-MM
  day: string; // YYYY-MM-DD
}

const DEFAULT_FILTERS: Filters = {
  divisionCode: "all",
  subDivisionCode: "all",
  nationality: "all",
  stage: "all",
  type: "all",
  search: "",
  view: "all",
  month: reportTodayKey().slice(0, 7),
  day: reportTodayKey(),
};

export default function ClientServiceHealthChecksReportView() {
  const router = useRouter();
  const basePath = useClientServiceBasePath();
  const scope = useAssignedScope();

  const {
    filters,
    setFilters,
    loaded: filtersLoaded,
  } = usePersistedFilters<Filters>(FILTERS_KEY, DEFAULT_FILTERS);
  const [page, setPage] = useState(1);
  const [limit, setLimit] = useState(25);
  const [refreshTick, setRefreshTick] = useState(0);

  const [report, setReport] = useState<ClientServiceHealthChecksReport | null>(null);
  const [loadedKey, setLoadedKey] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  const updateFilter = <K extends keyof Filters>(key: K, value: Filters[K]) => {
    setFilters((f) => ({ ...f, [key]: value }));
    setPage(1);
  };

  const debouncedSearch = useDebouncedValue(filters.search);
  const exportParams = {
    divisionCode: filters.divisionCode,
    subDivisionCode: filters.subDivisionCode,
    nationality: filters.nationality,
    stage: filters.stage,
    type: filters.type,
    search: debouncedSearch.trim(),
    view: filters.view,
    date:
      filters.view === "month"
        ? filters.month
        : filters.view === "day"
          ? filters.day
          : undefined,
  };
  const requestKey = JSON.stringify({ ...exportParams, page, limit, refreshTick });
  const loading = loadedKey !== requestKey;

  useEffect(() => {
    if (!filtersLoaded) return;
    let cancelled = false;
    const params = JSON.parse(requestKey);
    delete params.refreshTick;
    getClientServiceHealthChecksReport(params)
      .then((res) => {
        if (cancelled) return;
        setReport(res);
        setError(null);
      })
      .catch((e: Error) => !cancelled && setError(e.message))
      .finally(() => !cancelled && setLoadedKey(requestKey));
    return () => {
      cancelled = true;
    };
  }, [requestKey, filtersLoaded]);

  const hasActiveFilters =
    JSON.stringify({ ...filters, month: "", day: "" }) !==
    JSON.stringify({ ...DEFAULT_FILTERS, month: "", day: "" });
  const selectedStage =
    filters.stage === "all" ? null : (filters.stage as HealthCheckStage);
  const selectedType = filters.type === "all" ? null : (filters.type as HealthCheckType);

  const timelineMax = Math.max(
    1,
    ...(report?.timeline ?? []).map((t) => t.toBeConducted + t.completed + t.failed),
  );

  return (
    <div>
      <PageHeader
        title="Health Checks"
        description="Health checks to be conducted, booked forward and completed — new, renewal and dependent — across your divisions."
        actions={
          <ReportActions
            loading={loading}
            canExport={!!report}
            onRefresh={() => setRefreshTick((t) => t + 1)}
            exportFile={(format) => exportClientServiceHealthChecksReport(exportParams, format)}
            filePrefix="health_checks"
          />
        }
      />

      <div className="mb-6 flex flex-col gap-3 sm:flex-row sm:flex-wrap sm:items-center">
        <div className="relative w-full sm:w-72">
          <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-gray-400" />
          <Input
            value={filters.search}
            onChange={(e) => updateFilter("search", e.target.value)}
            placeholder="Name, passport or employee no."
            className="pl-9"
          />
        </div>
        <ScopeFilters
          scope={scope}
          divisionCode={filters.divisionCode}
          subDivisionCode={filters.subDivisionCode}
          onDivisionChange={(v) => updateFilter("divisionCode", v)}
          onSubDivisionChange={(v) => updateFilter("subDivisionCode", v)}
          nationality={filters.nationality}
          onNationalityChange={(v) => updateFilter("nationality", v)}
        />
        <Select value={filters.type} onValueChange={(v) => updateFilter("type", v)}>
          <SelectTrigger className="w-full sm:w-40">
            <SelectValue placeholder="Type" />
          </SelectTrigger>
          <SelectContent>
            <SelectItem value="all">All types</SelectItem>
            {HEALTH_CHECK_TYPES.map((t) => (
              <SelectItem key={t} value={t}>
                {TYPE_META[t].label}
              </SelectItem>
            ))}
          </SelectContent>
        </Select>
        <Select
          value={filters.view}
          onValueChange={(v) => updateFilter("view", v as View)}
        >
          <SelectTrigger className="w-full sm:w-36">
            <SelectValue placeholder="View" />
          </SelectTrigger>
          <SelectContent>
            <SelectItem value="all">All dates</SelectItem>
            <SelectItem value="month">Monthly</SelectItem>
            <SelectItem value="day">Daily</SelectItem>
          </SelectContent>
        </Select>
        {filters.view === "month" && (
          <Input
            type="month"
            value={filters.month}
            onChange={(e) => e.target.value && updateFilter("month", e.target.value)}
            className="w-full sm:w-44"
          />
        )}
        {filters.view === "day" && (
          <Input
            type="date"
            value={filters.day}
            onChange={(e) => e.target.value && updateFilter("day", e.target.value)}
            className="w-full sm:w-44"
          />
        )}
        {hasActiveFilters && (
          <Button
            variant="ghost"
            className="gap-1"
            onClick={() => {
              setFilters(DEFAULT_FILTERS);
              setPage(1);
            }}
          >
            <X className="h-4 w-4" /> Clear filters
          </Button>
        )}
        {report && (
          <span className="text-xs text-gray-500 sm:ml-auto">
            {report.totalHealthChecks} health checks · as of{" "}
            {new Date(report.generatedAt).toLocaleTimeString()}
          </span>
        )}
      </div>

      {error && <ErrorNotice message={error} />}

      <section className="mb-6">
        <h2 className="mb-3 text-sm font-semibold uppercase tracking-wide text-gray-500">
          Status
        </h2>
        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4 xl:grid-cols-7">
          {STAGE_ORDER.map((stage) => {
            const meta = STAGE_META[stage];
            return (
              <HrStatCard
                key={stage}
                title={meta.label}
                description={meta.description}
                value={String(report?.totals[stage] ?? 0)}
                icon={meta.icon}
                highlight={selectedStage === stage}
                clickable
                onClick={() =>
                  updateFilter("stage", selectedStage === stage ? "all" : stage)
                }
              />
            );
          })}
        </div>
      </section>

      <section className="mb-6">
        <h2 className="mb-3 text-sm font-semibold uppercase tracking-wide text-gray-500">
          Type
        </h2>
        <div className="grid grid-cols-1 gap-4 sm:grid-cols-3">
          {HEALTH_CHECK_TYPES.map((t) => (
            <HrStatCard
              key={t}
              title={TYPE_META[t].label}
              description={`${TYPE_META[t].label} health checks`}
              value={String(report?.typeTotals[t] ?? 0)}
              icon={TYPE_META[t].icon}
              highlight={selectedType === t}
              clickable
              onClick={() => updateFilter("type", selectedType === t ? "all" : t)}
            />
          ))}
        </div>
      </section>

      {filters.view !== "day" && (
        <section className="mb-6 rounded-xl border border-gray-200 bg-white shadow-sm">
          <h2 className="border-b border-gray-200 px-5 py-3 text-base font-semibold text-gray-900">
            {filters.view === "month" ? `Daily — ${filters.month}` : "Monthly"}
          </h2>
          <div className="overflow-x-auto">
            <table className="w-full text-sm">
              <thead className="bg-gray-50 text-left text-xs uppercase tracking-wide text-gray-500">
                <tr>
                  <th className="px-5 py-2">{filters.view === "month" ? "Day" : "Month"}</th>
                  <th className="px-5 py-2 text-right">To Be Conducted</th>
                  <th className="px-5 py-2 text-right">Completed</th>
                  <th className="px-5 py-2 text-right">Failed</th>
                  <th className="hidden px-5 py-2 md:table-cell" aria-hidden />
                </tr>
              </thead>
              <tbody className="divide-y divide-gray-100">
                {report?.timeline.length ? (
                  report.timeline.map((t) => {
                    const pct = (n: number) => `${(n / timelineMax) * 100}%`;
                    return (
                      <tr
                        key={t.period}
                        className="cursor-pointer hover:bg-gray-50"
                        title={filters.view === "month" ? "Open daily view" : "Open monthly view"}
                        onClick={() => {
                          setPage(1);
                          setFilters((f) =>
                            f.view === "month"
                              ? { ...f, view: "day", day: t.period }
                              : { ...f, view: "month", month: t.period },
                          );
                        }}
                      >
                        <td className="px-5 py-2 font-medium">
                          {filters.view === "month" ? formatDate(t.period) : t.period}
                        </td>
                        <td className="px-5 py-2 text-right">{t.toBeConducted}</td>
                        <td className="px-5 py-2 text-right">{t.completed}</td>
                        <td className="px-5 py-2 text-right">{t.failed}</td>
                        <td className="hidden w-1/3 px-5 py-2 md:table-cell">
                          <div className="flex h-2 overflow-hidden rounded bg-gray-100">
                            <div className="bg-blue-500" style={{ width: pct(t.toBeConducted) }} />
                            <div className="bg-green-500" style={{ width: pct(t.completed) }} />
                            <div className="bg-red-500" style={{ width: pct(t.failed) }} />
                          </div>
                        </td>
                      </tr>
                    );
                  })
                ) : (
                  <tr>
                    <td colSpan={5} className="px-5 py-6 text-center text-gray-500">
                      {report ? "No dated health checks for this period." : "Loading…"}
                    </td>
                  </tr>
                )}
              </tbody>
            </table>
          </div>
        </section>
      )}

      <section className="mb-6 rounded-xl border border-gray-200 bg-white shadow-sm">
        <h2 className="border-b border-gray-200 px-5 py-3 text-base font-semibold text-gray-900">
          By Sub-Division
        </h2>
        <div className="overflow-x-auto">
          <table className="w-full text-sm">
            <thead className="bg-gray-50 text-left text-xs uppercase tracking-wide text-gray-500">
              <tr>
                <th className="px-5 py-2">Division</th>
                <th className="px-5 py-2">Sub-Division</th>
                <th className="px-5 py-2 text-right">Total</th>
                <th className="px-5 py-2 text-right">To Be Conducted</th>
                <th className="px-5 py-2 text-right">Booked Fwd</th>
                <th className="px-5 py-2 text-right">Overdue</th>
                <th className="px-5 py-2 text-right">Completed</th>
                <th className="px-5 py-2 text-right">Failed</th>
                <th className="px-5 py-2 text-right">New</th>
                <th className="px-5 py-2 text-right">Renewal</th>
                <th className="px-5 py-2 text-right">Dependent</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-gray-100">
              {!report ? (
                <tr>
                  <td colSpan={11} className="px-5 py-6 text-center text-gray-500">
                    Loading…
                  </td>
                </tr>
              ) : report.subDivisions.length ? (
                report.subDivisions.map((s) => (
                  <tr key={s.subDivisionCode}>
                    <td className="px-5 py-2">{s.divisionName}</td>
                    <td className="px-5 py-2">
                      {s.subDivisionName}
                      <span className="ml-1 text-xs text-gray-500">({s.subDivisionCode})</span>
                    </td>
                    <td className="px-5 py-2 text-right font-medium">{s.total}</td>
                    <td className="px-5 py-2 text-right">{s.counts.TO_BE_CONDUCTED}</td>
                    <td className="px-5 py-2 text-right">{s.counts.BOOKED_FORWARD}</td>
                    <td className="px-5 py-2 text-right">{s.counts.OVERDUE}</td>
                    <td className="px-5 py-2 text-right">{s.counts.COMPLETED}</td>
                    <td className="px-5 py-2 text-right">{s.counts.FAILED}</td>
                    <td className="px-5 py-2 text-right">{s.typeCounts.NEW}</td>
                    <td className="px-5 py-2 text-right">{s.typeCounts.RENEWAL}</td>
                    <td className="px-5 py-2 text-right">{s.typeCounts.DEPENDENT}</td>
                  </tr>
                ))
              ) : (
                <tr>
                  <td colSpan={11} className="px-5 py-6 text-center text-gray-500">
                    No health checks in your sub-divisions for these filters.
                  </td>
                </tr>
              )}
            </tbody>
          </table>
        </div>
      </section>

      <section className="rounded-xl border border-gray-200 bg-white shadow-sm">
        <div className="flex flex-wrap items-center justify-between gap-2 border-b border-gray-200 px-5 py-3">
          <h2 className="text-base font-semibold text-gray-900">
            Health Checks
            {selectedStage && (
              <span className="ml-2 text-sm font-normal text-gray-500">
                — {STAGE_META[selectedStage].label}
              </span>
            )}
          </h2>
          <Select value={filters.stage} onValueChange={(v) => updateFilter("stage", v)}>
            <SelectTrigger className="w-full sm:w-56">
              <SelectValue placeholder="Status" />
            </SelectTrigger>
            <SelectContent>
              <SelectItem value="all">All statuses</SelectItem>
              {STAGE_ORDER.map((s) => (
                <SelectItem key={s} value={s}>
                  {STAGE_META[s].label}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
        </div>
        <div className="overflow-x-auto">
          <table className="w-full text-sm">
            <thead className="bg-gray-50 text-left text-xs uppercase tracking-wide text-gray-500">
              <tr>
                <th className="px-5 py-2">Name</th>
                <th className="px-5 py-2">Nationality</th>
                <th className="px-5 py-2">Sub-Division</th>
                <th className="px-5 py-2">Type</th>
                <th className="px-5 py-2">Status</th>
                <th className="px-5 py-2">Appointment</th>
                <th className="px-5 py-2">Result</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-gray-100">
              {report?.rows.map((r) => (
                <tr
                  key={r.id}
                  className="cursor-pointer align-top hover:bg-gray-50"
                  onClick={() =>
                    router.push(
                      `${basePath}/${r.link.kind === "employee" ? "employees" : "candidates"}/${r.link.id}`,
                    )
                  }
                >
                  <td className="px-5 py-2">
                    <p className="font-medium text-gray-900">{r.name}</p>
                    <p className="text-xs text-gray-500">
                      {r.relation && r.relation !== "SELF"
                        ? `${humanize(r.relation)} of ${r.mainApplicantName}`
                        : [r.employeeNo, r.passportNumber].filter(Boolean).join(" · ") || "—"}
                    </p>
                  </td>
                  <td className="px-5 py-2">{r.nationality || "—"}</td>
                  <td className="px-5 py-2">{r.subDivisionName}</td>
                  <td className="px-5 py-2">
                    {TYPE_META[r.type].label}
                    {r.isHistory && (
                      <span className="ml-1 text-xs text-gray-400">(past cycle)</span>
                    )}
                  </td>
                  <td className="px-5 py-2">
                    <div className="flex max-w-xs flex-wrap gap-1">
                      {r.stages.map((s) => (
                        <Badge key={s} variant="outline" className={`text-xs ${STAGE_META[s].tone}`}>
                          {STAGE_META[s].label}
                          {s === "OVERDUE" && r.overdueDays != null && ` · ${r.overdueDays} d`}
                        </Badge>
                      ))}
                    </div>
                  </td>
                  <td className="px-5 py-2 whitespace-nowrap">
                    {r.appointmentDate ? formatDate(r.appointmentDate) : "—"}
                    {r.appointmentTime && (
                      <span className="block text-xs text-gray-500">{r.appointmentTime}</span>
                    )}
                  </td>
                  <td className="px-5 py-2 whitespace-nowrap">
                    {r.resultStatus ? humanize(r.resultStatus) : "—"}
                    {r.completedDate && (
                      <span className="block text-xs text-gray-500">
                        <HeartPulse className="mr-1 inline h-3 w-3" />
                        {formatDate(r.completedDate)}
                      </span>
                    )}
                  </td>
                </tr>
              ))}
              {!loading && report?.rows.length === 0 && (
                <tr>
                  <td colSpan={7} className="px-5 py-6 text-center text-gray-500">
                    Nothing to show.
                  </td>
                </tr>
              )}
              {!report && (
                <tr>
                  <td colSpan={7} className="px-5 py-6 text-center text-gray-500">
                    Loading…
                  </td>
                </tr>
              )}
            </tbody>
          </table>
        </div>
        {report && report.pagination.total > 0 && (
          <div className="border-t border-gray-100">
            <PaginationComponent
              currentPage={report.pagination.page}
              totalPages={report.pagination.totalPages}
              itemsPerPage={report.pagination.limit}
              totalItems={report.pagination.total}
              onPageChange={setPage}
              onItemsPerPageChange={(l) => {
                setLimit(l);
                setPage(1);
              }}
              itemsPerPageOptions={[10, 25, 50, 100]}
              showItemsPerPage
              showInfo
            />
          </div>
        )}
      </section>
    </div>
  );
}
