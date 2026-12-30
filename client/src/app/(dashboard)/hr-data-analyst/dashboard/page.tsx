"use client";

import { useEffect, useState } from "react";
import { HrHeadDashboardView } from "@/components/modules/hrbp-head/HrHeadDashboardView";
import { ReportActions, usePersistedFilters } from "@/components/modules/client-service/reportKit";
import { NationalityFilter } from "@/components/modules/client-service/ScopeFilters";
import { useClientServiceStore } from "@/store/client-service/clientServiceStore";

/**
 * HR Data Analyst landing page — the Client Service dashboard (same live
 * counts), served by the read-only Client Service API, which scopes the
 * analyst to every division.
 */
export default function Page() {
  const fetchDashboardStats = useClientServiceStore((s) => s.fetchDashboardStats);
  const setDashboardNationality = useClientServiceStore((s) => s.setDashboardNationality);
  const [refreshing, setRefreshing] = useState(false);
  const { filters, setFilters, loaded } = usePersistedFilters("hr-data-analyst:dashboard:filters", {
    nationality: "all",
  });

  // The dashboard view fetches on mount; refetch once the remembered
  // nationality is known, or whenever it changes.
  useEffect(() => {
    if (!loaded) return;
    if (useClientServiceStore.getState().dashboardNationality === filters.nationality) return;
    setDashboardNationality(filters.nationality);
    void fetchDashboardStats();
  }, [loaded, filters.nationality, setDashboardNationality, fetchDashboardStats]);

  const handleRefresh = async () => {
    setRefreshing(true);
    try {
      await fetchDashboardStats();
    } finally {
      setRefreshing(false);
    }
  };

  return (
    <div>
      <div className="mb-4 flex flex-col gap-2 sm:flex-row sm:justify-end">
        <NationalityFilter
          value={filters.nationality}
          onChange={(nationality) => setFilters({ nationality })}
        />
        <ReportActions
          loading={refreshing}
          canExport={false}
          onRefresh={handleRefresh}
          filePrefix="dashboard"
        />
      </div>
      <HrHeadDashboardView
        basePath="/hr-data-analyst"
        useStore={useClientServiceStore}
        badgeLabel="HR Data Analyst Dashboard"
        heading="Organisation Overview"
        description={(name) => `Welcome, ${name}. Employees and candidates across all Divisions.`}
        fallbackUserName="there"
      />
    </div>
  );
}
