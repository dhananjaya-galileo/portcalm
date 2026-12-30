"use client";

import { useState } from "react";
import Link from "next/link";
import { Button } from "@/components/ui/button";
import { RefreshCw, FileCheck, FileSpreadsheet } from "lucide-react";
import { downloadC1Report } from "@/api/visa-head";
import { toast } from "sonner";

interface DashboardHeaderProps {
  onRefresh?: () => void;
  lastUpdated?: string;
  /** "visa-team-head" | "visa-team" | "super-admin" - changes header branding */
  variant?: "visa-team-head" | "visa-team" | "super-admin";
  /** If provided, shows Police Clearance button linking to this href */
  policeClearanceHref?: string;
  /** Number of pending police clearance candidates to show as a badge */
  policeClearancePendingCount?: number;
}

export default function DashboardHeader({
  onRefresh,
  lastUpdated,
  variant = "visa-team-head",
  policeClearanceHref,
  policeClearancePendingCount,
}: DashboardHeaderProps) {
  const isSuperAdmin = variant === "super-admin";
  const isVisaTeam = variant === "visa-team";
  const [activeLoading, setActiveLoading] = useState(false);
  const [inactiveLoading, setInactiveLoading] = useState(false);

  const handleC1Download = async (status: "active" | "inactive") => {
    const setLoading = status === "active" ? setActiveLoading : setInactiveLoading;
    try {
      setLoading(true);
      const blob = await downloadC1Report(status);
      const month = new Date().toISOString().slice(0, 7);
      const filename = `C1-Report-${status}-${month}.xlsx`;
      const url = URL.createObjectURL(blob);
      const a = document.createElement("a");
      a.href = url;
      a.download = filename;
      a.click();
      URL.revokeObjectURL(url);
      toast.success(`C-1 ${status} report downloaded`);
    } catch {
      toast.error(`Failed to download C-1 ${status} report`);
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="bg-white shadow-sm">
      <div className="px-6 py-4">
        <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
          {/* LEFT */}
          <div>
            <h1 className="text-2xl sm:text-3xl font-bold text-gray-900 tracking-tight">
              {isSuperAdmin ? (
                <>
                  <span className="bg-gradient-to-r from-slate-700 to-slate-900 bg-clip-text text-transparent">
                    Visa & Work Orders
                  </span>
                </>
              ) : isVisaTeam ? (
                <>
                  Visa Team{" "}
                  <span className="bg-gradient-to-r from-blue-600 to-indigo-600 bg-clip-text text-transparent">
                    Dashboard
                  </span>
                </>
              ) : (
                <>
                  Visa Head{" "}
                  <span className="bg-gradient-to-r from-blue-600 to-indigo-600 bg-clip-text text-transparent">
                    Dashboard
                  </span>
                </>
              )}
            </h1>
            <p className="text-sm sm:text-base text-gray-600 mt-1">
              {isSuperAdmin
                ? "View all visa applications, LE work orders, PCEC & DIE batches"
                : isVisaTeam
                  ? "Visa Team Dashboard - Manage visa applications"
                  : "Visa Team Head Dashboard - Manage visa applications"}
              {lastUpdated && (
                <span className="ml-2 text-xs text-gray-500">
                  · Updated {lastUpdated}
                </span>
              )}
            </p>
          </div>

          {/* RIGHT */}
          <div className="flex flex-wrap items-center gap-2 sm:gap-3">
            {/* C-1 Active Report */}
            <Button
              variant="outline"
              size="sm"
              onClick={() => handleC1Download("active")}
              disabled={activeLoading}
              className="gap-2 border-emerald-300 bg-emerald-50 hover:bg-emerald-100 text-emerald-800 hover:text-emerald-900 shadow-sm transition-all"
            >
              <FileSpreadsheet className="h-4 w-4" />
              <span className="hidden sm:inline">
                {activeLoading ? "Generating..." : "C-1 Active"}
              </span>
            </Button>

            {/* C-1 Inactive Report */}
            <Button
              variant="outline"
              size="sm"
              onClick={() => handleC1Download("inactive")}
              disabled={inactiveLoading}
              className="gap-2 border-orange-300 bg-orange-50 hover:bg-orange-100 text-orange-800 hover:text-orange-900 shadow-sm transition-all"
            >
              <FileSpreadsheet className="h-4 w-4" />
              <span className="hidden sm:inline">
                {inactiveLoading ? "Generating..." : "C-1 Inactive"}
              </span>
            </Button>

            {policeClearanceHref && (
              <Link href={policeClearanceHref} className="relative">
                <Button
                  variant="outline"
                  size="sm"
                  className="gap-2 border-amber-300 bg-amber-50 hover:bg-amber-100 text-amber-800 hover:text-amber-900"
                >
                  <FileCheck className="h-4 w-4" />
                  <span className="hidden sm:inline">Police Clearance</span>
                </Button>
                {policeClearancePendingCount != null && policeClearancePendingCount > 0 && (
                  <span className="absolute -top-2 -right-2 flex h-5 min-w-5 items-center justify-center rounded-full bg-red-500 px-1 text-[10px] font-bold text-white leading-none">
                    {policeClearancePendingCount > 99 ? "99+" : policeClearancePendingCount}
                  </span>
                )}
              </Link>
            )}

            {onRefresh && (
              <Button
                variant="outline"
                size="sm"
                onClick={onRefresh}
                className="gap-2 border-gray-300 cursor-pointer bg-blue-50 hover:bg-blue-100 text-blue-700 hover:text-blue-800 shadow-sm hover:shadow-md transition-all"
              >
                <RefreshCw className="h-4 w-4" />
                <span className="hidden sm:inline">Refresh</span>
              </Button>
            )}
          </div>
        </div>
      </div>
    </div>
  );
}
