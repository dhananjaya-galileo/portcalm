"use client";

import { useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import { FileWarning, X } from "lucide-react";
import {
  exportClientServicePoliceClearanceReport,
  getClientServicePoliceClearanceReport,
  type ClientServicePoliceClearanceReport,
} from "@/api/client-service";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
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
import {
  useClientServiceBasePath,
  ErrorNotice,
  PageHeader,
  humanize,
} from "./shared";

const DEFAULT_FILTERS = {
  divisionCode: "all",
  subDivisionCode: "all",
  nationality: "all",
  candidateType: "all",
};

export default function ClientServicePoliceClearanceReportView() {
  const router = useRouter();
  const basePath = useClientServiceBasePath();
  const scope = useAssignedScope();

  const {
    filters,
    setFilters,
    loaded: filtersLoaded,
  } = usePersistedFilters("client-service:police-clearance:filters", DEFAULT_FILTERS);
  const { divisionCode, subDivisionCode, nationality, candidateType } = filters;
  const updateFilter = (key: keyof typeof DEFAULT_FILTERS, value: string) => {
    setFilters((f) => ({ ...f, [key]: value }));
    setPage(1);
  };
  const [page, setPage] = useState(1);
  const [limit, setLimit] = useState(25);
  const [refreshTick, setRefreshTick] = useState(0);

  const [report, setReport] = useState<ClientServicePoliceClearanceReport | null>(null);
  const [loadedKey, setLoadedKey] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  const exportParams = {
    divisionCode,
    subDivisionCode,
    nationality,
    candidateType,
  };
  const requestKey = JSON.stringify({ ...exportParams, page, limit, refreshTick });
  const loading = loadedKey !== requestKey;

  useEffect(() => {
    if (!filtersLoaded) return;
    let cancelled = false;
    const params = JSON.parse(requestKey);
    delete params.refreshTick;
    getClientServicePoliceClearanceReport(params)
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

  const hasActiveFilters = JSON.stringify(filters) !== JSON.stringify(DEFAULT_FILTERS);

  return (
    <div>
      <PageHeader
        title="Missing Police Clearance"
        description="Candidates who have not uploaded an approved police clearance, by sub-division."
        actions={
          <ReportActions
            loading={loading}
            canExport={!!report}
            onRefresh={() => setRefreshTick((t) => t + 1)}
            exportFile={(format) => exportClientServicePoliceClearanceReport(exportParams, format)}
            filePrefix="missing_police_clearance"
          />
        }
      />

      <div className="mb-6 grid grid-cols-1 gap-4">
        <HrStatCard
          title="Missing Police Clearance"
          description="Across your sub-divisions"
          value={String(report?.totals.missing ?? 0)}
          icon={FileWarning}
          highlight
        />
      </div>

      <div className="mb-4 flex flex-col gap-3 sm:flex-row sm:flex-wrap sm:items-center">
        <ScopeFilters
          scope={scope}
          divisionCode={divisionCode}
          subDivisionCode={subDivisionCode}
          onDivisionChange={(v) => updateFilter("divisionCode", v)}
          onSubDivisionChange={(v) => updateFilter("subDivisionCode", v)}
          nationality={nationality}
          onNationalityChange={(v) => updateFilter("nationality", v)}
        />
        <Select value={candidateType} onValueChange={(v) => updateFilter("candidateType", v)}>
          <SelectTrigger className="w-full sm:w-36">
            <SelectValue placeholder="Type" />
          </SelectTrigger>
          <SelectContent>
            <SelectItem value="all">All types</SelectItem>
            <SelectItem value="LOCAL">Local</SelectItem>
            <SelectItem value="EXPAT">Expat</SelectItem>
          </SelectContent>
        </Select>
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
      </div>

      {error && <ErrorNotice message={error} />}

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
                <th className="px-5 py-2 text-right">Missing</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-gray-100">
              {loading ? (
                <tr>
                  <td colSpan={3} className="px-5 py-6 text-center text-gray-500">
                    Loading…
                  </td>
                </tr>
              ) : report?.subDivisions.length ? (
                report.subDivisions.map((s) => (
                  <tr key={s.subDivisionCode}>
                    <td className="px-5 py-2">{s.divisionName}</td>
                    <td className="px-5 py-2">
                      {s.subDivisionName}
                      <span className="ml-1 text-xs text-gray-500">({s.subDivisionCode})</span>
                    </td>
                    <td className="px-5 py-2 text-right font-medium">{s.missingCount}</td>
                  </tr>
                ))
              ) : (
                <tr>
                  <td colSpan={3} className="px-5 py-6 text-center text-gray-500">
                    No missing police clearances in your sub-divisions.
                  </td>
                </tr>
              )}
            </tbody>
          </table>
        </div>
      </section>

      <section className="rounded-xl border border-gray-200 bg-white shadow-sm">
        <h2 className="border-b border-gray-200 px-5 py-3 text-base font-semibold text-gray-900">
          Candidates
        </h2>
        <div className="overflow-x-auto">
          <table className="w-full text-sm">
            <thead className="bg-gray-50 text-left text-xs uppercase tracking-wide text-gray-500">
              <tr>
                <th className="px-5 py-2">Candidate</th>
                <th className="px-5 py-2">Nationality</th>
                <th className="px-5 py-2">Sub-Division</th>
                <th className="px-5 py-2">Type</th>
                <th className="px-5 py-2">Missing Clearance</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-gray-100">
              {report?.rows.map((r) => (
                <tr
                  key={r.candidateId}
                  className="cursor-pointer hover:bg-gray-50"
                  onClick={() =>
                    router.push(`${basePath}/candidates/${r.candidateId}`)
                  }
                >
                  <td className="px-5 py-2">
                    <p className="font-medium text-gray-900">{r.candidateName}</p>
                    <p className="text-xs text-gray-500">{r.email ?? "—"}</p>
                  </td>
                  <td className="px-5 py-2">{r.nationality || "—"}</td>
                  <td className="px-5 py-2">{r.subDivisionName}</td>
                  <td className="px-5 py-2">{humanize(r.candidateType)}</td>
                  <td className="px-5 py-2">
                    <div className="flex flex-col gap-1">
                      {r.selfMissing && (
                        <div className="flex items-center gap-1 flex-wrap">
                          <Badge className="bg-gray-100 text-gray-700 border-gray-200 text-xs w-fit">
                            Candidate
                          </Badge>
                          <Badge className="bg-red-100 text-red-700 border-red-200 text-xs w-fit">
                            Missing
                          </Badge>
                        </div>
                      )}
                      {r.missingDependents.map((dep) => (
                        <div key={dep.id} className="flex items-center gap-1 flex-wrap">
                          <Badge
                            className="bg-orange-100 text-orange-700 border-orange-200 text-xs w-fit"
                            title={dep.name}
                          >
                            {dep.relation ?? "Dependent"}: {dep.name}
                          </Badge>
                          <Badge className="bg-red-100 text-red-700 border-red-200 text-xs w-fit">
                            Missing
                          </Badge>
                        </div>
                      ))}
                    </div>
                  </td>
                </tr>
              ))}
              {!loading && report?.rows.length === 0 && (
                <tr>
                  <td colSpan={5} className="px-5 py-6 text-center text-gray-500">
                    Nothing to show.
                  </td>
                </tr>
              )}
            </tbody>
          </table>
        </div>
        {!loading && report && report.pagination.total > 0 && (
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
