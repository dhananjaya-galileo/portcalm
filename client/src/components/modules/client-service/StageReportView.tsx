"use client";

import { useEffect, useState, type ReactNode } from "react";
import { useRouter } from "next/navigation";
import { Search, X, type LucideIcon } from "lucide-react";
import type { ClientServiceStageReport } from "@/api/client-service";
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
import { ReportActions, usePersistedFilters } from "./reportKit";
import { useClientServiceBasePath, ErrorNotice, formatDate, useDebouncedValue } from "./shared";

export interface StageCardMeta {
  description: string;
  icon: LucideIcon;
  tone: string;
}

export interface ExtraFilter {
  key: string;
  placeholder: string;
  options: { value: string; label: string }[];
  defaultValue: string;
}

interface BaseRow {
  id: string;
  name: string;
  employeeNo: string | null;
  passportNumber: string | null;
  nationality?: string | null;
  subDivisionName: string;
  stages: string[];
  agingDays: number | null;
  link: { kind: "candidate" | "employee"; id: string } | null;
  type: string | null;
  date: string | null;
  details: string[];
  remark: string | null;
}

/**
 * Shared layout for the Client Service stage reports: search + scope +
 * extra filters (remembered until cleared), clickable stage cards, a
 * by-sub-division table and the list, with Refresh / PDF / Excel.
 * Stage keys and labels come from the backend response.
 */
export function StageReportView<R extends BaseRow>({
  storageKey,
  fetchReport,
  exportReport,
  filePrefix,
  stageMeta,
  cardGroups,
  subDivisionStages,
  extraFilters = [],
  showNationality = true,
  emptyMessage,
  footnote,
}: {
  storageKey: string;
  fetchReport: (params: Record<string, string | number | undefined>) => Promise<ClientServiceStageReport<R>>;
  exportReport: (
    params: Record<string, string | number | undefined>,
    format: "xlsx" | "pdf",
  ) => Promise<Blob>;
  filePrefix: string;
  stageMeta: Record<string, StageCardMeta>;
  /** Card rows; stages not listed get no card. */
  cardGroups: { title: string; stages: string[] }[];
  /** Columns of the by-sub-division table (defaults to every card). */
  subDivisionStages?: string[];
  extraFilters?: ExtraFilter[];
  /** Off for reports that aren't about people (e.g. division agreements / billing). */
  showNationality?: boolean;
  emptyMessage: string;
  footnote?: (report: ClientServiceStageReport<R>) => ReactNode;
}) {
  const router = useRouter();
  const basePath = useClientServiceBasePath();
  const scope = useAssignedScope();

  const defaults: Record<string, string> = {
    divisionCode: "all",
    subDivisionCode: "all",
    ...(showNationality ? { nationality: "all" } : {}),
    stage: "all",
    search: "",
    ...Object.fromEntries(extraFilters.map((f) => [f.key, f.defaultValue])),
  };
  const { filters, setFilters, loaded } = usePersistedFilters<Record<string, string>>(
    storageKey,
    defaults,
  );
  const [page, setPage] = useState(1);
  const [limit, setLimit] = useState(25);
  const [refreshTick, setRefreshTick] = useState(0);

  const [report, setReport] = useState<ClientServiceStageReport<R> | null>(null);
  const [loadedKey, setLoadedKey] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  const updateFilter = (key: string, value: string) => {
    setFilters((f) => ({ ...f, [key]: value }));
    setPage(1);
  };

  const debouncedSearch = useDebouncedValue(filters.search ?? "");
  const exportParams: Record<string, string | number | undefined> = {
    ...filters,
    search: debouncedSearch.trim(),
  };
  const requestKey = JSON.stringify({ ...exportParams, page, limit, refreshTick });
  const loading = loadedKey !== requestKey;

  useEffect(() => {
    if (!loaded) return;
    let cancelled = false;
    const params = JSON.parse(requestKey);
    delete params.refreshTick;
    fetchReport(params)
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
  }, [requestKey, loaded, fetchReport]);

  const hasActiveFilters = JSON.stringify(filters) !== JSON.stringify(defaults);
  const selectedStage = filters.stage === "all" ? null : filters.stage;
  const label = (s: string) => report?.stageLabels[s] ?? s;
  const tableStages = subDivisionStages ?? cardGroups.flatMap((g) => g.stages);

  return (
    <div>
      <div className="mb-6 flex flex-col gap-3 sm:flex-row sm:flex-wrap sm:items-center">
        <div className="relative w-full sm:w-72">
          <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-gray-400" />
          <Input
            value={filters.search ?? ""}
            onChange={(e) => updateFilter("search", e.target.value)}
            placeholder="Name, passport or employee no."
            className="pl-9"
          />
        </div>
        <ScopeFilters
          scope={scope}
          divisionCode={filters.divisionCode ?? "all"}
          subDivisionCode={filters.subDivisionCode ?? "all"}
          onDivisionChange={(v) => updateFilter("divisionCode", v)}
          onSubDivisionChange={(v) => updateFilter("subDivisionCode", v)}
          nationality={filters.nationality}
          onNationalityChange={
            showNationality ? (v) => updateFilter("nationality", v) : undefined
          }
        />
        {extraFilters.map((f) => (
          <Select
            key={f.key}
            value={filters[f.key] ?? f.defaultValue}
            onValueChange={(v) => updateFilter(f.key, v)}
          >
            <SelectTrigger className="w-full sm:w-48">
              <SelectValue placeholder={f.placeholder} />
            </SelectTrigger>
            <SelectContent>
              {f.options.map((o) => (
                <SelectItem key={o.value} value={o.value}>
                  {o.label}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
        ))}
        {hasActiveFilters && (
          <Button
            variant="ghost"
            className="gap-1"
            onClick={() => {
              setFilters(defaults);
              setPage(1);
            }}
          >
            <X className="h-4 w-4" /> Clear filters
          </Button>
        )}
        <div className="sm:ml-auto">
          <ReportActions
            loading={loading}
            canExport={!!report}
            onRefresh={() => setRefreshTick((t) => t + 1)}
            exportFile={(format) => exportReport(exportParams, format)}
            filePrefix={filePrefix}
          />
        </div>
      </div>

      {error && <ErrorNotice message={error} />}

      {cardGroups.map((group) => (
        <section key={group.title} className="mb-6">
          <h2 className="mb-3 text-sm font-semibold uppercase tracking-wide text-gray-500">
            {group.title}
          </h2>
          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-5">
            {group.stages.map((stage) => {
              const meta = stageMeta[stage];
              return (
                <HrStatCard
                  key={stage}
                  title={label(stage)}
                  description={meta?.description ?? ""}
                  value={String(report?.totals[stage] ?? 0)}
                  icon={meta.icon}
                  highlight={selectedStage === stage}
                  clickable
                  onClick={() => updateFilter("stage", selectedStage === stage ? "all" : stage)}
                />
              );
            })}
          </div>
        </section>
      ))}
      {report && footnote?.(report)}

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
                <th className="px-3 py-2 text-right">Total</th>
                {tableStages.map((s) => (
                  <th key={s} className="px-3 py-2 text-right">
                    {label(s)}
                  </th>
                ))}
              </tr>
            </thead>
            <tbody className="divide-y divide-gray-100">
              {!report ? (
                <tr>
                  <td colSpan={tableStages.length + 3} className="px-5 py-6 text-center text-gray-500">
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
                    <td className="px-3 py-2 text-right font-medium">{s.total}</td>
                    {tableStages.map((st) => (
                      <td key={st} className="px-3 py-2 text-right">
                        {s.counts[st] ?? 0}
                      </td>
                    ))}
                  </tr>
                ))
              ) : (
                <tr>
                  <td colSpan={tableStages.length + 3} className="px-5 py-6 text-center text-gray-500">
                    {emptyMessage}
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
            {report?.title ?? "Items"}
            {selectedStage && (
              <span className="ml-2 text-sm font-normal text-gray-500">— {label(selectedStage)}</span>
            )}
          </h2>
          <Select value={filters.stage ?? "all"} onValueChange={(v) => updateFilter("stage", v)}>
            <SelectTrigger className="w-full sm:w-60">
              <SelectValue placeholder="Status" />
            </SelectTrigger>
            <SelectContent>
              <SelectItem value="all">All</SelectItem>
              {(report?.stageKeys ?? []).map((s) => (
                <SelectItem key={s} value={s}>
                  {label(s)}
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
                {showNationality && <th className="px-5 py-2">Nationality</th>}
                <th className="px-5 py-2">Sub-Division</th>
                <th className="px-5 py-2">Type</th>
                <th className="px-5 py-2">Status</th>
                <th className="px-5 py-2">{report?.dateLabel ?? "Date"}</th>
                <th className="px-5 py-2">Details</th>
                <th className="px-5 py-2 text-right">Waiting</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-gray-100">
              {report?.rows.map((r) => (
                <tr
                  key={r.id}
                  className={`align-top ${r.link ? "cursor-pointer hover:bg-gray-50" : ""}`}
                  onClick={() =>
                    r.link &&
                    router.push(
                      `${basePath}/${r.link.kind === "employee" ? "employees" : "candidates"}/${r.link.id}`,
                    )
                  }
                >
                  <td className="px-5 py-2">
                    <p className="font-medium text-gray-900">{r.name}</p>
                    <p className="text-xs text-gray-500">
                      {[r.employeeNo, r.passportNumber].filter(Boolean).join(" · ") || "—"}
                    </p>
                  </td>
                  {showNationality && <td className="px-5 py-2">{r.nationality || "—"}</td>}
                  <td className="px-5 py-2">{r.subDivisionName}</td>
                  <td className="px-5 py-2 text-xs">{r.type ?? "—"}</td>
                  <td className="px-5 py-2">
                    <div className="flex max-w-xs flex-wrap gap-1">
                      {r.stages
                        .filter((s) => stageMeta[s])
                        .map((s) => (
                          <Badge key={s} variant="outline" className={`text-xs ${stageMeta[s].tone}`}>
                            {label(s)}
                          </Badge>
                        ))}
                    </div>
                  </td>
                  <td className="px-5 py-2 whitespace-nowrap">{r.date ? formatDate(r.date) : "—"}</td>
                  <td className="px-5 py-2 text-xs text-gray-700">
                    <div className="flex max-w-sm flex-col gap-0.5">
                      {r.details.map((d, i) => (
                        <p key={i}>{d}</p>
                      ))}
                      {r.remark && <p className="text-gray-600">{r.remark}</p>}
                      {!r.details.length && !r.remark && <span className="text-gray-400">—</span>}
                    </div>
                  </td>
                  <td className="px-5 py-2 text-right whitespace-nowrap">
                    {r.agingDays == null ? (
                      <span className="text-gray-400">—</span>
                    ) : (
                      <span
                        className={
                          r.agingDays > 14
                            ? "font-semibold text-red-600"
                            : r.agingDays > 7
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
                  <td colSpan={showNationality ? 8 : 7} className="px-5 py-6 text-center text-gray-500">
                    Nothing to show.
                  </td>
                </tr>
              )}
              {!report && (
                <tr>
                  <td colSpan={showNationality ? 8 : 7} className="px-5 py-6 text-center text-gray-500">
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
