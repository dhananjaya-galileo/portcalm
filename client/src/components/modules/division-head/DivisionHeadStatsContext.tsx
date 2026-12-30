"use client";

import React, { createContext, useContext, useEffect, useState } from "react";
import { useAuthStore } from "@/store/auth/auth.store";
import { getDivisionHeadDashboardSummary } from "@/api/division-head";
import type { DivisionHeadDashboardSummary } from "@/api/division-head";
import { DashboardStats } from "@/types/division-head";

type DivisionHeadStatsContextValue = {
  stats: DashboardStats;
  summary: DivisionHeadDashboardSummary | null;
  loading: boolean;
  refetch: () => void;
};

const defaultStats: DashboardStats = {
  total: 0,
  pending: 0,
  approved: 0,
  reverted: 0,
  correctionRequested: 0,
  inOnboarding: 0,
};

const DivisionHeadStatsContext = createContext<DivisionHeadStatsContextValue>({
  stats: defaultStats,
  summary: null,
  loading: true,
  refetch: () => {},
});

export function useDivisionHeadStats() {
  return useContext(DivisionHeadStatsContext);
}

export function DivisionHeadStatsProvider({ children }: { children: React.ReactNode }) {
  const auth = useAuthStore((s) => s.auth);
  const [summary, setSummary] = useState<DivisionHeadDashboardSummary | null>(null);
  const [loading, setLoading] = useState(true);

  const fetchSummary = React.useCallback(async () => {
    try {
      setLoading(true);
      const res = await getDivisionHeadDashboardSummary();
      if (res?.data) {
        setSummary(res.data);
      }
    } catch {
      setSummary(null);
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    if (!auth?.user) {
      setLoading(false);
      return;
    }
    let cancelled = false;
    getDivisionHeadDashboardSummary()
      .then((res) => {
        if (cancelled || !res?.data) return;
        setSummary(res.data);
      })
      .catch(() => {
        if (!cancelled) setSummary(null);
      })
      .finally(() => {
        if (!cancelled) setLoading(false);
      });
    return () => {
      cancelled = true;
    };
  }, [auth?.user]);

  const stats: DashboardStats = summary?.counts
    ? {
        total: summary.counts.total ?? 0,
        pending: summary.counts.pending ?? 0,
        approved: summary.counts.approved ?? 0,
        reverted: summary.counts.reverted ?? 0,
        correctionRequested: summary.counts.correctionRequested ?? 0,
        inOnboarding: summary.counts.inProgress ?? 0,
      }
    : defaultStats;

  const value: DivisionHeadStatsContextValue = {
    stats,
    summary,
    loading,
    refetch: fetchSummary,
  };

  return (
    <DivisionHeadStatsContext.Provider value={value}>
      {children}
    </DivisionHeadStatsContext.Provider>
  );
}
