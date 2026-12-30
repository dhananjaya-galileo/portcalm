"use client";

import { Button } from "@/components/ui/button";
import { RefreshCcw } from "lucide-react";
import { useState } from "react";

interface ExecutiveDashboardHeaderProps {
  lastUpdated?: string;
  onRefresh?: () => void;
  onExport?: () => void;
  /** Defaults to "Executive Dashboard". */
  title?: string;
  subtitle?: string;
}

export default function ExecutiveDashboardHeader({
  lastUpdated,
  onRefresh,
  onExport,
  title = "Executive Dashboard",
  subtitle,
}: ExecutiveDashboardHeaderProps) {
  const [loading, setLoading] = useState(false);

  const handleRefresh = async () => {
    if (!onRefresh || loading) return;

    try {
      setLoading(true);
      await onRefresh();
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="border-b border-slate-200/80 bg-white/95 backdrop-blur-sm">
      <div className="px-6 py-5">
        <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
          <div className="flex items-center gap-4">
            <div className="hidden sm:block h-10 w-1 rounded-full bg-gradient-to-b from-slate-700 to-slate-500" />
            <div>
              <h1 className="text-2xl sm:text-3xl font-bold tracking-tight text-slate-900">
                {title}
              </h1>
              {subtitle && (
                <p className="mt-1 text-sm text-slate-600">{subtitle}</p>
              )}
              {lastUpdated && (
                <p className="mt-1 text-xs text-slate-500">
                  Last updated: {lastUpdated}
                </p>
              )}
            </div>
          </div>
          {onRefresh && (
            <Button
              type="button"
              onClick={handleRefresh}
              disabled={loading}
              className="px-4 py-2 rounded-lg border cursor-pointer border-slate-300 hover:bg-slate-50 text-sm font-medium text-slate-700 transition-colors disabled:opacity-60 disabled:hover:bg-transparent"
            >
              <RefreshCcw
                className={`h-4 w-4 ${loading ? "animate-spin" : ""}`}
              />
              Refresh
            </Button>
          )}
        </div>
      </div>
    </div>
  );
}
