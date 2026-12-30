"use client";

import { Suspense, useState } from "react";
import EmployeesListView from "@/components/modules/hrbp-head/EmployeesListView";
import CandidatesListView from "@/components/modules/hrbp-head/CandidatesListView";
import {
  exportClientServiceCandidates,
  exportClientServiceEmployees,
  getClientServiceCandidates,
  getClientServiceEmployees,
  getClientServiceHrDivisions,
  getClientServiceNationalities,
} from "@/api/client-service";
import { useClientServiceStore } from "@/store/client-service/clientServiceStore";
import { ReportActions, usePersistUrlQuery } from "./reportKit";
import { useClientServiceBasePath } from "./shared";

type ListKind = "employees" | "candidates";

/**
 * The shared list views keep their applied filters in the URL
 * (useHrAppliedFilters); map those keys to the Client Service API params so
 * the download matches what's on screen.
 */
function exportParamsFromUrl(kind: ListKind, q: URLSearchParams) {
  const pick = (key: string) => {
    const v = q.get(key);
    return v && v !== "all" ? v : undefined;
  };
  const common = {
    search: pick("search"),
    divisionCode: pick("divisionFilter"),
    subDivisionCode: pick("subDivisionFilter"),
    nationality: pick("nationalityFilter"),
    fromDate: pick("fromDate"),
    toDate: pick("toDate"),
  };
  if (kind === "candidates") {
    return {
      ...common,
      status: pick("statusFilter"),
      candidateType: pick("candidateTypeFilter"),
    };
  }
  const cadre = pick("cadreFilter");
  const expat = pick("expatFilter");
  return {
    ...common,
    employmentStatus: pick("employmentStatusFilter"),
    department: pick("departmentFilter"),
    designation: pick("designationFilter"),
    activeCarder: cadre ? String(cadre === "active") : undefined,
    isExpat: expat ? String(expat === "expat") : undefined,
  };
}

function ListPageContent({ kind }: { kind: ListKind }) {
  const searchParams = usePersistUrlQuery(`client-service:${kind}:query`);
  // "/client-service" unless a dashboard (e.g. HRBP) provides its own root.
  const basePath = useClientServiceBasePath();
  const [refreshTick, setRefreshTick] = useState(0);
  const candidatesLoading = useClientServiceStore((s) => s.loading);
  const exportParams = exportParamsFromUrl(kind, searchParams);

  return (
    <div>
      <div className="mb-4 flex justify-end">
        <ReportActions
          loading={kind === "candidates" && candidatesLoading}
          canExport
          // EmployeesListView has its own Refresh button; CandidatesListView doesn't.
          showRefresh={kind === "candidates"}
          // Remounting the list re-runs its fetch with the same URL filters.
          onRefresh={() => setRefreshTick((t) => t + 1)}
          exportFile={(format) =>
            kind === "employees"
              ? exportClientServiceEmployees(exportParams, format)
              : exportClientServiceCandidates(exportParams, format)
          }
          filePrefix={kind}
        />
      </div>
      {kind === "employees" ? (
        <EmployeesListView
          key={refreshTick}
          basePath={basePath}
          useStore={useClientServiceStore}
          listEmployeesRaw={getClientServiceEmployees}
          getDivisionsFn={getClientServiceHrDivisions}
          getNationalitiesFn={getClientServiceNationalities}
          // The master Excel export bakes in NIC/bank/salary columns; the
          // safe Client Service export above replaces it.
          enableExport={false}
        />
      ) : (
        <CandidatesListView
          key={refreshTick}
          basePath={basePath}
          useStore={useClientServiceStore}
          listCandidatesRaw={getClientServiceCandidates}
          getDivisionsFn={getClientServiceHrDivisions}
          getNationalitiesFn={getClientServiceNationalities}
          enableExport={false}
        />
      )}
    </div>
  );
}

export default function ClientServiceListPage({ kind }: { kind: ListKind }) {
  return (
    <Suspense fallback={null}>
      <ListPageContent kind={kind} />
    </Suspense>
  );
}
