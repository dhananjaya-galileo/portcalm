"use client";

import { useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import {
  BadgeCheck,
  BookUser,
  FileInput,
  Hourglass,
  RefreshCw,
  Search,
  Stamp,
  UserPlus,
  Users,
  X,
  type LucideIcon,
} from "lucide-react";
import {
  exportClientServiceRvApplicationsReport,
  getClientServiceRvApplicationsReport,
  RV_APPLICATION_TYPES,
  type ClientServiceRvApplicationsReport,
  type RvApplicationStage,
  type RvApplicationType,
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
  RvApplicationStage,
  { label: string; description: string; icon: LucideIcon; tone: string }
> = {
  SUBMITTED: {
    label: "Submitted",
    description: "RV applications submitted",
    icon: FileInput,
    tone: "bg-gray-100 text-gray-700 border-gray-200",
  },
  WITH_VISA_TEAM: {
    label: "With Visa Team",
    description: "Being prepared / letter not yet signed",
    icon: Hourglass,
    tone: "bg-amber-100 text-amber-700 border-amber-200",
  },
  WITH_DIE: {
    label: "With DIE",
    description: "Request sent, RV not yet issued",
    icon: Stamp,
    tone: "bg-purple-100 text-purple-700 border-purple-200",
  },
  ISSUED: {
    label: "RV Issued",
    description: "Residence visa issued",
    icon: BadgeCheck,
    tone: "bg-green-100 text-green-700 border-green-200",
  },
  PASSPORT_WITH_VISA_TEAM: {
    label: "Passports with Visa Team",
    description: "Handed over, not yet returned",
    icon: BookUser,
    tone: "bg-blue-100 text-blue-700 border-blue-200",
  },
};

const STAGE_ORDER: RvApplicationStage[] = [
  "SUBMITTED",
  "WITH_VISA_TEAM",
  "WITH_DIE",
  "ISSUED",
  "PASSPORT_WITH_VISA_TEAM",
];

const TYPE_META: Record<RvApplicationType, { label: string; icon: LucideIcon }> = {
  NEW: { label: "New", icon: UserPlus },
  RENEWAL: { label: "Renewal", icon: RefreshCw },
  DEPENDENT: { label: "Dependent", icon: Users },
};

const FILTERS_KEY = "client-service:rv-applications:filters";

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

export default function ClientServiceRvApplicationsReportView() {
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

  const [report, setReport] = useState<ClientServiceRvApplicationsReport | null>(null);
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
    getClientServiceRvApplicationsReport(params)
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
    filters.stage === "all" ? null : (filters.stage as RvApplicationStage);
  const selectedType = filters.type === "all" ? null : (filters.type as RvApplicationType);

  const timelineMax = Math.max(
    1,
    ...(report?.timeline ?? []).map((t) => Math.max(t.submitted, t.issued)),
  );

  return (
    <div>
      <PageHeader
        title="RV Applications"
        description="Residence visa applications submitted, pending with the Visa Team or DIE, issued (with date), and passports held by the Visa Team."
        actions={
          <ReportActions
            loading={loading}
            canExport={!!report}
            onRefresh={() => setRefreshTick((t) => t + 1)}
            exportFile={(format) => exportClientServiceRvApplicationsReport(exportParams, format)}
            filePrefix="rv_applications"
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
            {RV_APPLICATION_TYPES.map((t) => (
              <SelectItem key={t} value={t}>
                {TYPE_META[t].label}
              </SelectItem>
            ))}
          </SelectContent>
        </Select>
        <Select value={filters.view} onValueChange={(v) => updateFilter("view", v as View)}>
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
            as of {new Date(report.generatedAt).toLocaleTimeString()}
          </span>
        )}
      </div>

      {error && <ErrorNotice message={error} />}

      <section className="mb-6">
        <h2 className="mb-3 text-sm font-semibold uppercase tracking-wide text-gray-500">
          Status
        </h2>
        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-5">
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
          {RV_APPLICATION_TYPES.map((t) => (
            <HrStatCard
              key={t}
              title={TYPE_META[t].label}
              description={`${TYPE_META[t].label} RV applications`}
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
                  <th className="px-5 py-2 text-right">Submitted</th>
                  <th className="px-5 py-2 text-right">Issued</th>
                  <th className="hidden px-5 py-2 md:table-cell" aria-hidden />
                </tr>
              </thead>
              <tbody className="divide-y divide-gray-100">
                {report?.timeline.length ? (
                  report.timeline.map((t) => (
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
                      <td className="px-5 py-2 text-right">{t.submitted}</td>
                      <td className="px-5 py-2 text-right">{t.issued}</td>
                      <td className="hidden w-1/3 px-5 py-2 md:table-cell">
                        <div className="space-y-1">
                          <div
                            className="h-1.5 rounded bg-gray-400"
                            style={{ width: `${(t.submitted / timelineMax) * 100}%` }}
                          />
                          <div
                            className="h-1.5 rounded bg-green-500"
                            style={{ width: `${(t.issued / timelineMax) * 100}%` }}
                          />
                        </div>
                      </td>
                    </tr>
                  ))
                ) : (
                  <tr>
                    <td colSpan={4} className="px-5 py-6 text-center text-gray-500">
                      {report ? "No RV activity for this period." : "Loading…"}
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
                <th className="px-5 py-2 text-right">Submitted</th>
                <th className="px-5 py-2 text-right">Visa Team</th>
                <th className="px-5 py-2 text-right">DIE</th>
                <th className="px-5 py-2 text-right">Issued</th>
                <th className="px-5 py-2 text-right">Passports Held</th>
                <th className="px-5 py-2 text-right">New</th>
                <th className="px-5 py-2 text-right">Renewal</th>
                <th className="px-5 py-2 text-right">Dependent</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-gray-100">
              {!report ? (
                <tr>
                  <td colSpan={10} className="px-5 py-6 text-center text-gray-500">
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
                    <td className="px-5 py-2 text-right font-medium">{s.counts.SUBMITTED}</td>
                    <td className="px-5 py-2 text-right">{s.counts.WITH_VISA_TEAM}</td>
                    <td className="px-5 py-2 text-right">{s.counts.WITH_DIE}</td>
                    <td className="px-5 py-2 text-right">{s.counts.ISSUED}</td>
                    <td className="px-5 py-2 text-right">{s.counts.PASSPORT_WITH_VISA_TEAM}</td>
                    <td className="px-5 py-2 text-right">{s.typeCounts.NEW}</td>
                    <td className="px-5 py-2 text-right">{s.typeCounts.RENEWAL}</td>
                    <td className="px-5 py-2 text-right">{s.typeCounts.DEPENDENT}</td>
                  </tr>
                ))
              ) : (
                <tr>
                  <td colSpan={10} className="px-5 py-6 text-center text-gray-500">
                    No RV applications in your sub-divisions for these filters.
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
            Applications
            {selectedStage && (
              <span className="ml-2 text-sm font-normal text-gray-500">
                — {STAGE_META[selectedStage].label}
              </span>
            )}
          </h2>
          <Select value={filters.stage} onValueChange={(v) => updateFilter("stage", v)}>
            <SelectTrigger className="w-full sm:w-60">
              <SelectValue placeholder="Status" />
            </SelectTrigger>
            <SelectContent>
              <SelectItem value="all">All statuses</SelectItem>
              {STAGE_ORDER.filter((s) => s !== "SUBMITTED").map((s) => (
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
                <th className="px-5 py-2">Submitted</th>
                <th className="px-5 py-2">Issued</th>
                <th className="px-5 py-2 text-right">Waiting</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-gray-100">
              {report?.rows.map((r) => (
                <tr
                  key={r.id}
                  className="cursor-pointer align-top hover:bg-gray-50"
                  onClick={() => router.push(`${basePath}/employees/${r.link.id}`)}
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
                  <td className="px-5 py-2">{TYPE_META[r.type].label}</td>
                  <td className="px-5 py-2">
                    <div className="flex max-w-xs flex-wrap gap-1">
                      {r.stages
                        .filter((s) => s !== "SUBMITTED")
                        .map((s) => (
                          <Badge key={s} variant="outline" className={`text-xs ${STAGE_META[s].tone}`}>
                            {STAGE_META[s].label}
                          </Badge>
                        ))}
                    </div>
                  </td>
                  <td className="px-5 py-2 whitespace-nowrap">
                    {formatDate(r.submittedDate)}
                    <span className="block text-xs text-gray-500">{r.batchNo}</span>
                  </td>
                  <td className="px-5 py-2 whitespace-nowrap">
                    {r.issuedDate ? formatDate(r.issuedDate) : "—"}
                    {r.rvNumber && (
                      <span className="block text-xs text-gray-500">RV {r.rvNumber}</span>
                    )}
                  </td>
                  <td className="px-5 py-2 text-right whitespace-nowrap">
                    {r.agingDays == null ? (
                      <span className="text-gray-400">—</span>
                    ) : (
                      <span
                        className={
                          r.agingDays > 30
                            ? "font-semibold text-red-600"
                            : r.agingDays > 14
                              ? "font-medium text-amber-600"
                              : "text-gray-700"
                        }
                      >
                        {r.agingDays} d
                      </span>
                    )}
                  </td>
                </tr>
              ))}
              {!loading && report?.rows.length === 0 && (
                <tr>
                  <td colSpan={8} className="px-5 py-6 text-center text-gray-500">
                    Nothing to show.
                  </td>
                </tr>
              )}
              {!report && (
                <tr>
                  <td colSpan={8} className="px-5 py-6 text-center text-gray-500">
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
