"use client";

import { useEffect, useMemo, useCallback, useState, Suspense } from "react";
import { useRouter, useSearchParams, usePathname } from "next/navigation";
import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import {
  UserPlus,
  Clock,
  CheckCircle2,
  AlertTriangle,
  ChevronRight,
  Building,
  Users,
  FileText,
  Eye,
  RefreshCw,
  Search,
  Download,
} from "lucide-react";
import toast from "react-hot-toast";
import { exportHrbpOnboardingToExcel } from "@/utils/hrbpOnboardingExport";
import { approveRejoinCandidate, getDivisions, rejectRejoinCandidate } from "@/api/hrbp";
import PaginationComponent from "../../../../components/modules/hrbp/ui/PaginationComponent";
import Skeleton from "../../../../components/modules/hrbp/ui/Skeleton";
import ReusableTable from "../../../../components/modules/hrbp/ui/ReusableTable";
import {
  useHrbpStore,
  type OnboardingCandidate,
} from "../../../../store/hrbp/hrbpStore";
import { slugify } from "@/utils/slug-id";
import {
  STATS_CARD_URL_PARAMS,
  StatsCardBanner,
} from "@/components/common/useStatsCardFilter";
import { useHrbpStatsCard } from "@/components/modules/hrbp/useHrbpStatsCard";
import ApplyFiltersButton from "@/components/modules/hrbp/reports/ApplyFiltersButton";
import {
  buildSubdivisionFilterOptions,
  getOnboardingSubdivisionCode,
} from "@/components/modules/hrbp/utils/onboardingFilters";
import { LOCAL_TIMELINE_STAGES, EXPAT_TIMELINE_STAGES } from "@/utils/onboarding-timeline";

// ── helpers ──────────────────────────────────────────────────────────────────

function useFilters() {
  const router = useRouter();
  const pathname = usePathname();
  const searchParams = useSearchParams();

  const search = searchParams.get("search") ?? "";
  const divisionFilter = searchParams.get("division") ?? "all";
  const subDivisionFilter = searchParams.get("subDivision") ?? "all";
  const statusFilter = searchParams.get("status") ?? "all";
  const candidateTypeFilter = searchParams.get("type") ?? "all";
  const slaFilter = searchParams.get("sla") ?? "all";
  const stageKeyFilter = searchParams.get("stageKey") ?? "all";
  const page = Number(searchParams.get("page") ?? "1");
  const perPage = Number(searchParams.get("perPage") ?? "10");

  const setParam = useCallback(
    (updates: Record<string, string>) => {
      const params = new URLSearchParams(searchParams.toString());
      Object.entries(updates).forEach(([k, v]) => {
        if (v === "" || v === "all" || v === "1") {
          // For page=1 we still keep it for clarity but remove default values for
          // non-page params to keep URLs clean.
          if (k === "page") params.set(k, v);
          else params.delete(k);
        } else {
          params.set(k, v);
        }
      });
      // Always reset to page 1 when a filter changes (unless page is the only update)
      if (!Object.keys(updates).includes("page") && !Object.keys(updates).includes("perPage")) {
        params.set("page", "1");
      }
      router.replace(`${pathname}?${params.toString()}`, { scroll: false });
    },
    [searchParams, router, pathname],
  );

  const clearFilters = useCallback(() => {
    // The stat card has its own Clear in the banner.
    const params = new URLSearchParams();
    STATS_CARD_URL_PARAMS.forEach((key) => {
      const value = searchParams.get(key);
      if (value) params.set(key, value);
    });
    const qs = params.toString();
    router.replace(qs ? `${pathname}?${qs}` : pathname, { scroll: false });
  }, [router, pathname, searchParams]);

  return {
    search, divisionFilter, subDivisionFilter, statusFilter, candidateTypeFilter, slaFilter, stageKeyFilter,
    page, perPage,
    setSearch: (v: string) => setParam({ search: v }),
    setDivisionFilter: (v: string) => setParam({ division: v, subDivision: "all" }),
    setSubDivisionFilter: (v: string) => setParam({ subDivision: v }),
    setStatusFilter: (v: string) => setParam({ status: v }),
    setCandidateTypeFilter: (v: string) => setParam({ type: v }),
    setSlaFilter: (v: string) => setParam({ sla: v }),
    setStageKeyFilter: (v: string) => setParam({ stageKey: v }),
    setPage: (v: number) => setParam({ page: String(v) }),
    setPerPage: (v: number) => setParam({ perPage: String(v), page: "1" }),
    clearFilters,
  };
}

// ── component ─────────────────────────────────────────────────────────────────

function OnboardingManagementContent() {
  const router = useRouter();

  const {
    onboardingCandidates,
    loading,
    error,
    fetchOnboardingCandidates,
    clearError,
    rejoinPendingApprovals,
    fetchRejoinPendingApprovals,
  } = useHrbpStore();

  const {
    search, divisionFilter, subDivisionFilter, statusFilter, candidateTypeFilter, slaFilter, stageKeyFilter,
    page: currentPage, perPage: itemsPerPage,
    setSearch, setDivisionFilter, setSubDivisionFilter, setStatusFilter, setCandidateTypeFilter,
    setSlaFilter, setStageKeyFilter, setPage, setPerPage, clearFilters,
  } = useFilters();

  const [divisionNameByCode, setDivisionNameByCode] = useState<Record<string, string>>({});
  const [subDivisionNameByCode, setSubDivisionNameByCode] = useState<Record<string, string>>({});
  const [divisionNamesLoaded, setDivisionNamesLoaded] = useState(false);

  // Search input is local-only until the user explicitly applies it —
  // no auto-search / debounce. URL (and thus the actual filter) only
  // updates when handleApplySearch runs (button click or Enter key).
  const [inputValue, setInputValue] = useState(search);

  // Keep local input in sync when URL changes externally (e.g. clear-all-filters)
  useEffect(() => {
    setInputValue(search);
  }, [search]);

  const handleApplySearch = useCallback(() => {
    setSearch(inputValue);
  }, [inputValue, setSearch]);

  // Rejoin approval state
  const [rejoinActionId, setRejoinActionId] = useState<string | null>(null);
  const [rejoinRejectId, setRejoinRejectId] = useState<string | null>(null);
  const [rejoinRejectComment, setRejoinRejectComment] = useState("");
  const [rejoinActionLoading, setRejoinActionLoading] = useState(false);

  // The subdivision options are derived from the fetched candidates, so the
  // "invalid subdivision" reset below must wait until the first fetch settles.
  const [candidatesFetched, setCandidatesFetched] = useState(false);

  const { statsCardOn, statsCardParams, statsCardLabel, clearStatsCard } =
    useHrbpStatsCard();

  // Fetch onboarding candidates and rejoin approvals on mount, and whenever
  // the onboarding-stage filter changes — that filter can't be applied
  // client-side (the stage is computed server-side from documents/batches
  // no candidate row here carries), so picking one re-fetches from the
  // backend already narrowed to it. The dropdown value is "LOCAL:<key>" /
  // "EXPAT:<key>" (not the bare key) because a few stage keys — e.g.
  // INDUCTION_SCHEDULED — are shared between the Local and Expat stage
  // lists; the prefix is what picks the matching candidateType.
  useEffect(() => {
    const stageParams =
      stageKeyFilter === "all"
        ? {}
        : (() => {
            const [candidateType, stageKey] = stageKeyFilter.split(":") as [
              "LOCAL" | "EXPAT",
              string,
            ];
            return { candidateType, stageKey };
          })();
    Promise.resolve(
      fetchOnboardingCandidates({ ...statsCardParams, ...stageParams }),
    ).finally(() => setCandidatesFetched(true));
    fetchRejoinPendingApprovals();
  }, [fetchOnboardingCandidates, fetchRejoinPendingApprovals, statsCardParams, stageKeyFilter]);

  useEffect(() => {
    let cancelled = false;
    const loadDivisionNames = async () => {
      try {
        const res = await getDivisions();
        const rows = (res as unknown as { data?: Array<Record<string, unknown>> })?.data ?? [];
        const divisionMap: Record<string, string> = {};
        const subdivisionMap: Record<string, string> = {};

        rows.forEach((row: any) => {
          if (row.divisionCode && row.divisionName) {
            divisionMap[row.divisionCode] = row.divisionName;
          }

          row.subDivisions?.forEach((sub: any) => {
            if (sub.lobCode && sub.lobName) {
              subdivisionMap[sub.lobCode] = sub.lobName;
            }
          });
        });

        if (!cancelled) {
          setDivisionNameByCode(divisionMap);
          setSubDivisionNameByCode(subdivisionMap);
          setDivisionNamesLoaded(true);
        }
      } catch {
        // Keep code fallback
        if (!cancelled) setDivisionNamesLoaded(true);
      }
    };
    void loadDivisionNames();
    return () => {
      cancelled = true;
    };
  }, []);

  // Get unique values for filters
  const divisions = useMemo(() => {
    const uniqueDivisions = Array.from(new Set(
      onboardingCandidates
        .map((c: OnboardingCandidate) => c.divisionCode)
        .filter((code): code is string => Boolean(code))
    ));
    return ['all', ...uniqueDivisions.sort()];
  }, [onboardingCandidates]);

  const subdivisions = useMemo(
    () => buildSubdivisionFilterOptions(onboardingCandidates, divisionFilter),
    [onboardingCandidates, divisionFilter],
  );

  // Reset subDivision filter if it becomes invalid
  useEffect(() => {
    if (!candidatesFetched || subDivisionFilter === "all") return;
    if (!subdivisions.includes(subDivisionFilter)) {
      setSubDivisionFilter("all");
    }
  }, [candidatesFetched, divisionFilter, subdivisions, subDivisionFilter, setSubDivisionFilter]);

  const statuses = useMemo(() => {
    const uniqueStatuses = Array.from(new Set(
      onboardingCandidates
        .map((c: OnboardingCandidate) => c.status)
        .filter(Boolean)
        .filter(status => status !== "APPROVED")
    ));
    return ['all', ...uniqueStatuses];
  }, [onboardingCandidates]);

  const candidateTypes = useMemo(() => {
    const uniqueTypes = Array.from(new Set(
      onboardingCandidates
        .map((c: OnboardingCandidate) => c.candidateType)
        .filter(Boolean)
    ));
    return ['all', ...uniqueTypes.sort()];
  }, [onboardingCandidates]);

  // Apply filters — search covers: name, email, NIC, passport number
  const filteredCandidates = useMemo(() => {
    return onboardingCandidates.filter((candidate: OnboardingCandidate) => {
      // EXCLUDE APPROVED CANDIDATES (a stat card on a past date can include
      // candidates who have been approved since)
      if (!statsCardOn && candidate.status === "APPROVED") return false;

      // Search filter: name | email | NIC | passport
      const q = search.toLowerCase();
      const searchMatch = !q ||
        candidate.fullName?.toLowerCase().includes(q) ||
        (typeof candidate.candidateName === "string" && candidate.candidateName.toLowerCase().includes(q)) ||
        candidate.email?.toLowerCase().includes(q) ||
        candidate.candidateId?.toLowerCase().includes(q) ||
        candidate.nic?.toLowerCase().includes(q) ||
        candidate.passportNumber?.toLowerCase().includes(q) ||
        candidate.contactNumber?.toLowerCase().includes(search.toLowerCase()) ||
        candidate.designation?.toLowerCase().includes(q);

      // Division filter
      const divisionMatch = divisionFilter === "all" || candidate.divisionCode === divisionFilter;

      // Subdivision filter
      const subDivisionMatch = subDivisionFilter === "all" ||
        getOnboardingSubdivisionCode(candidate) === subDivisionFilter;

      // Status filter
      const statusMatch = statusFilter === "all" || candidate.status === statusFilter;

      // Candidate Type filter
      const candidateTypeMatch = candidateTypeFilter === "all" || candidate.candidateType === candidateTypeFilter;

      // SLA filter
      let slaMatch = true;
      if (slaFilter === "within") {
        slaMatch = candidate.daysUntilStart !== undefined && candidate.daysUntilStart > 0;
      } else if (slaFilter === "exceeded") {
        slaMatch = candidate.daysUntilStart !== undefined && candidate.daysUntilStart <= 0;
      } else if (slaFilter === "urgent") {
        slaMatch = candidate.daysUntilStart !== undefined && candidate.daysUntilStart <= 3;
      }

      return searchMatch && divisionMatch && subDivisionMatch && statusMatch && candidateTypeMatch && slaMatch;
    });
  }, [onboardingCandidates, search, divisionFilter, subDivisionFilter, statusFilter, candidateTypeFilter, slaFilter, statsCardOn]);

  // Rejoin candidates pending THIS HRBP's approval
  const rejoinPendingCandidates = rejoinPendingApprovals;

  // Pagination calculations
  const totalPages = Math.ceil(filteredCandidates.length / itemsPerPage);
  const startIndex = (currentPage - 1) * itemsPerPage;
  const paginatedCandidates = filteredCandidates.slice(startIndex, startIndex + itemsPerPage);

  // Count active filters
  const activeFiltersCount = [
    divisionFilter !== "all",
    subDivisionFilter !== "all",
    statusFilter !== "all",
    candidateTypeFilter !== "all",
    slaFilter !== "all",
    stageKeyFilter !== "all",
    search !== "",
  ].filter(Boolean).length;

  const [isExporting, setIsExporting] = useState(false);

  const handleExportExcel = async () => {
    if (isExporting) return;
    try {
      setIsExporting(true);
      await exportHrbpOnboardingToExcel(
        filteredCandidates,
        "Onboarding Management",
        "HRBP_Onboarding_Management",
      );
      toast.success(
        `Exported ${filteredCandidates.length} candidate records to Excel`,
      );
    } catch (err: unknown) {
      console.error("Export error:", err);
      const message =
        err instanceof Error ? err.message : "Failed to export candidates";
      toast.error(message);
    } finally {
      setIsExporting(false);
    }
  };

  // Get stage badge color
  const getStageColor = (stage: string) => {
    switch (stage?.toUpperCase()) {
      case "OFFER ACCEPTED": return "bg-green-100 text-green-800 border-green-200";
      case "DOCUMENT SUBMISSION": return "bg-blue-100 text-blue-800 border-blue-200";
      case "BACKGROUND CHECK": return "bg-purple-100 text-purple-800 border-purple-200";
      case "INTERVIEW SCHEDULED": return "bg-amber-100 text-amber-800 border-amber-200";
      case "ONBOARDING COMPLETED": return "bg-emerald-100 text-emerald-800 border-emerald-200";
      case "ON HOLD": return "bg-gray-100 text-gray-800 border-gray-200";
      default: return "bg-gray-100 text-gray-800 border-gray-200";
    }
  };

  // Get status badge color
  const getStatusColor = (status: string) => {
    switch (status?.toUpperCase()) {
      case "ACTIVE": return "bg-green-100 text-green-800 border-green-200";
      case "INACTIVE": return "bg-red-100 text-red-800 border-red-200";
      case "PENDING": return "bg-amber-100 text-amber-800 border-amber-200";
      default: return "bg-gray-100 text-gray-800 border-gray-200";
    }
  };

  // Get status icon
  const getStatusIcon = (status: string) => {
    switch (status?.toUpperCase()) {
      case "ACTIVE": return <CheckCircle2 className="h-3.5 w-3.5 mr-1" />;
      case "INACTIVE": return <AlertTriangle className="h-3.5 w-3.5 mr-1" />;
      case "PENDING": return <Clock className="h-3.5 w-3.5 mr-1" />;
      default: return null;
    }
  };

  // Rejoin approve handler
  const handleRejoinApprove = async (candidateId: string) => {
    setRejoinActionId(candidateId);
    setRejoinActionLoading(true);
    try {
      const res = await approveRejoinCandidate(candidateId);
      if (res.success) {
        toast.success(res.message || "Rejoin approved successfully");
        fetchRejoinPendingApprovals();
      } else {
        toast.error((res as any).message || "Failed to approve rejoin");
      }
    } catch (error: any) {
      toast.error(error.message || "Failed to approve rejoin");
    } finally {
      setRejoinActionId(null);
      setRejoinActionLoading(false);
    }
  };

  const handleRejoinRejectOpen = (candidateId: string) => {
    setRejoinRejectId(candidateId);
    setRejoinRejectComment("");
  };

  const handleRejoinRejectConfirm = async () => {
    if (!rejoinRejectId || !rejoinRejectComment.trim()) return;
    setRejoinActionLoading(true);
    try {
      const res = await rejectRejoinCandidate(rejoinRejectId, rejoinRejectComment.trim());
      if (res.success) {
        toast.success(res.message || "Rejoin rejected");
        setRejoinRejectId(null);
        setRejoinRejectComment("");
        fetchRejoinPendingApprovals();
      } else {
        toast.error((res as any).message || "Failed to reject rejoin");
      }
    } catch (error: any) {
      toast.error(error.message || "Failed to reject rejoin");
    } finally {
      setRejoinActionLoading(false);
    }
  };

  // Handle view details
  const handleViewDetails = (candidate: OnboardingCandidate) => {
    const base = `/hrbp/onboarding/${candidate.id}?name=${encodeURIComponent(
      slugify((candidate.fullName || String(candidate.candidateName) || "").toString())
    )}`;
    router.push(base);
  };

  // Define table columns
  const tableColumns = [
    {
      key: "fullName",
      header: "Candidate Name / Email",
      render: (item: OnboardingCandidate) => (
        <div className="flex items-center gap-3">
          <div className="h-8 w-8 rounded-full bg-blue-100 flex items-center justify-center flex-shrink-0">
            <UserPlus className="h-4 w-4 text-blue-600" />
          </div>
          <div>
            <div className="flex items-center gap-2 flex-wrap">
              <span className="font-medium text-gray-900 text-sm">
                {String(item.candidateName || item.fullName || "")}
              </span>
              {item.isRejoin && (
                <span className="text-xs font-medium text-amber-700 bg-amber-100 border border-amber-200 px-1.5 py-0.5 rounded-full">
                  REJOIN
                </span>
              )}
            </div>
            <div className="text-xs text-gray-400 mt-0.5">{item.email}</div>
          </div>
        </div>
      ),
    },
    {
      key: "contactNumber",
      header: "Mobile Number",
      render: (item: OnboardingCandidate) => (
        <div className="flex items-center gap-2">
          <Building className="h-4 w-4 text-gray-400" />
          <span className="text-gray-700 text-sm">{item.contactNumber}</span>
        </div>
      ),
    },
    {
      key: "candidateType",
      header: "Candidate Type",
      render: (item: OnboardingCandidate) => (
        <div className="flex items-center gap-2">
          <Building className="h-4 w-4 text-gray-400" />
          <span className="text-gray-700 text-sm">{item.candidateType}</span>
        </div>
      ),
    },
    {
      key: "divisionCode",
      header: "Division",
      render: (item: OnboardingCandidate) => (
        <div className="flex items-center gap-2">
          <Building className="h-4 w-4 text-gray-400" />
          <span className="text-gray-700 text-sm">
            {item.divisionName}
          </span>
        </div>
      ),
    },
    {
      key: "subDivisionCode",
      header: "Sub Division",
      render: (item: OnboardingCandidate) => (
        <div className="flex items-center gap-2">
          <Building className="h-4 w-4 text-gray-400" />
          <span className="text-gray-700 text-sm">
            { item.subDivisionName}
          </span>
        </div>
      ),
    },
    {
      key: "status",
      header: "Status",
      render: (item: OnboardingCandidate) => (
        <div className="flex items-center gap-1.5">
          {getStatusIcon(item.status)}
          <Badge
            variant="outline"
            className={`rounded-md text-xs font-medium py-1 px-2.5 ${getStatusColor(item.status)}`}
          >
            {item.status}
          </Badge>
        </div>
      ),
    },
    {
      key: "action",
      header: "Action",
      render: (item: OnboardingCandidate) => (
        <div className="flex items-center gap-2">
          <Button
            size="sm"
            variant="outline"
            onClick={() => handleViewDetails(item)}
            className="group/btn rounded-md border-blue-200 text-blue-700 hover:bg-blue-50 hover:text-blue-800 hover:border-blue-300 text-xs h-8 px-3"
          >
            <div className="flex items-center gap-1.5">
              <Eye className="h-3.5 w-3.5" />
              View
              <ChevronRight className="h-3.5 w-3.5 group-hover/btn:translate-x-0.5 transition-transform" />
            </div>
          </Button>
        </div>
      ),
    },
  ];

  // Show skeleton while loading
  if (loading && !onboardingCandidates.length) {
    return <Skeleton />;
  }

  return (
    <div className="min-h-screen bg-linear-to-b from-gray-50 to-white">
      <div className="mx-auto max-w-7xl p-4 md:p-6 space-y-6">
        {statsCardOn && (
          <StatsCardBanner label={statsCardLabel} onClear={clearStatsCard} />
        )}
        {/* Header + Filters */}
        <div className="bg-white border border-gray-200 rounded-xl shadow-sm p-6">
          <div className="flex items-start justify-between gap-4 mb-6">
            <div className="flex items-center gap-3">
              <div className="h-10 w-10 rounded-lg bg-blue-100 flex items-center justify-center">
                <UserPlus className="h-5 w-5 text-blue-600" />
              </div>
              <div>
                <h1 className="text-2xl font-bold text-gray-900">
                  Onboarding Management
                </h1>
                <p className="text-gray-600 text-sm mt-1">
                  Track and manage candidate onboarding workflows in your division
                </p>
              </div>
            </div>
            <button
              type="button"
              onClick={handleExportExcel}
              disabled={loading || isExporting}
              className="inline-flex items-center justify-center gap-2 px-4 py-2.5 rounded-lg border border-green-300 bg-green-50 text-sm font-medium text-green-700 shadow-sm hover:bg-green-100 transition-colors duration-200 shrink-0 disabled:opacity-50 cursor-pointer"
            >
              <Download
                className={`h-4 w-4 ${isExporting ? "animate-spin" : ""}`}
              />
              {isExporting ? "Exporting..." : "Export Excel"}
            </button>
          </div>

          {/* Search and Filters */}
          <div className="space-y-4">
            {/* Search Bar */}
            <div className="flex items-center gap-3">
              <div className="flex-1 relative">
                <input
                  type="text"
                  placeholder="Search by name, email, NIC, or passport number..."
                  value={inputValue}
                  onChange={(e) => setInputValue(e.target.value)}
                  onKeyDown={(e) => {
                    if (e.key === "Enter") {
                      e.preventDefault();
                      handleApplySearch();
                    }
                  }}
                  className="w-full pl-10 pr-4 py-2.5 border border-gray-300 rounded-lg focus:ring-2 focus:ring-blue-500 focus:border-blue-500 outline-none transition"
                />
                <Search className="absolute left-3 top-1/2 transform -translate-y-1/2 h-4 w-4 text-gray-400" />
              </div>
            </div>

            {/* Filter Row */}
            <div className="grid grid-cols-1 md:grid-cols-5 gap-3">
              <div>
                <label className="block text-sm font-medium text-gray-700 mb-1">
                  Division
                </label>
                <select
                  value={divisionFilter}
                  onChange={(e) => setDivisionFilter(e.target.value)}
                  disabled={!divisionNamesLoaded}
                  className="w-full border border-gray-300 rounded-lg px-3 py-2 text-sm focus:ring-2 focus:ring-blue-500 focus:border-blue-500 outline-none disabled:bg-gray-100 disabled:cursor-not-allowed"
                >
                  {!divisionNamesLoaded ? (
                    <option value="all">Loading divisions...</option>
                  ) : (
                    <>
                      <option value="all">All Divisions</option>
                      {divisions
                        .filter(div => div !== "all")
                        .map((division) => (
                          <option key={division} value={division}>
                            {division} - {divisionNameByCode[division] || division}
                          </option>
                        ))}
                    </>
                  )}
                </select>
              </div>

              <div>
                <label className="block text-sm font-medium text-gray-700 mb-1">
                  Subdivision
                </label>
                <select
                  value={subDivisionFilter}
                  onChange={(e) => setSubDivisionFilter(e.target.value)}
                  className="w-full border border-gray-300 rounded-lg px-3 py-2 text-sm focus:ring-2 focus:ring-blue-500 focus:border-blue-500 outline-none"
                >
                  <option value="all">All Subdivisions</option>
                  {subdivisions
                    .filter(sub => sub !== "all")
                    .map((sub) => (
                      <option key={sub} value={sub}>
                        {sub} - {subDivisionNameByCode[sub] || sub}
                      </option>
                    ))}
                </select>
              </div>

              <div>
                <label className="block text-sm font-medium text-gray-700 mb-1">
                  Status
                </label>
                <select
                  value={statusFilter}
                  onChange={(e) => setStatusFilter(e.target.value)}
                  className="w-full border border-gray-300 rounded-lg px-3 py-2 text-sm focus:ring-2 focus:ring-blue-500 focus:border-blue-500 outline-none"
                >
                  {statuses.map((status) => (
                    <option key={status as string} value={status as string}>
                      {status === "all" ? "All Statuses" : status as string}
                    </option>
                  ))}
                </select>
              </div>

              <div>
                <label className="block text-sm font-medium text-gray-700 mb-1">
                  Candidate Type
                </label>
                <select
                  value={candidateTypeFilter}
                  onChange={(e) => setCandidateTypeFilter(e.target.value)}
                  className="w-full border border-gray-300 rounded-lg px-3 py-2 text-sm focus:ring-2 focus:ring-blue-500 focus:border-blue-500 outline-none"
                >
                  {candidateTypes.map((type) => (
                    <option key={type as string} value={type as string}>
                      {type === "all" ? "All Types" : type as string}
                    </option>
                  ))}
                </select>
              </div>

              <div>
                <label className="block text-sm font-medium text-gray-700 mb-1">
                  Onboarding Stage
                </label>
                <select
                  value={stageKeyFilter}
                  onChange={(e) => setStageKeyFilter(e.target.value)}
                  className="w-full border border-gray-300 rounded-lg px-3 py-2 text-sm focus:ring-2 focus:ring-blue-500 focus:border-blue-500 outline-none"
                >
                  <option value="all">All Stages</option>
                  <optgroup label="Local">
                    {LOCAL_TIMELINE_STAGES.map((stage) => (
                      <option key={`LOCAL:${stage.key}`} value={`LOCAL:${stage.key}`}>
                        {stage.label}
                      </option>
                    ))}
                  </optgroup>
                  <optgroup label="Expat">
                    {EXPAT_TIMELINE_STAGES.map((stage) => (
                      <option key={`EXPAT:${stage.key}`} value={`EXPAT:${stage.key}`}>
                        {stage.label}
                      </option>
                    ))}
                  </optgroup>
                </select>
              </div>
            </div>



            {/* Active Filters Indicator */}
            <div className="flex items-center justify-between pt-2">
              <div className="flex items-center gap-2">
                <Badge className="bg-blue-50 text-blue-700 border-blue-200">
                  {filteredCandidates.length} candidates found
                </Badge>
                <span className="text-sm text-gray-600">
                  ({activeFiltersCount} filter{activeFiltersCount !== 1 ? 's' : ''} active)
                </span>
              </div>

              <div className="flex gap-3 items-center">
                <ApplyFiltersButton
                  onClick={handleApplySearch}
                  loading={loading}
                />

                <Button
                  variant="outline"
                  onClick={clearFilters}
                  disabled={activeFiltersCount === 0}
                  className="border-gray-300 shrink-0"
                >
                  Clear Filters
                </Button>
              </div>
            </div>
          </div>
        </div>

        {/* Rejoin Reject Comment Modal */}
        {rejoinRejectId && (
          <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4">
            <div className="bg-white rounded-xl shadow-2xl max-w-sm w-full p-6">
              <h3 className="text-base font-semibold text-gray-900 mb-3">Reject Rejoin — Add Comment</h3>
              <textarea
                rows={3}
                placeholder="Reason for rejection (required)"
                value={rejoinRejectComment}
                onChange={(e) => setRejoinRejectComment(e.target.value)}
                className="w-full border border-gray-300 rounded-lg px-3 py-2 text-sm focus:ring-2 focus:ring-blue-500 focus:border-blue-500 outline-none resize-none"
              />
              <div className="flex gap-3 mt-4">
                <button
                  onClick={() => { setRejoinRejectId(null); setRejoinRejectComment(""); }}
                  disabled={rejoinActionLoading}
                  className="flex-1 px-4 py-2 text-sm font-medium text-gray-700 bg-gray-100 hover:bg-gray-200 rounded-lg transition disabled:opacity-50"
                >
                  Cancel
                </button>
                <button
                  onClick={handleRejoinRejectConfirm}
                  disabled={rejoinActionLoading || !rejoinRejectComment.trim()}
                  className="flex-1 px-4 py-2 text-sm font-medium text-white bg-red-600 hover:bg-red-700 rounded-lg transition disabled:opacity-50"
                >
                  {rejoinActionLoading ? "Rejecting..." : "Confirm Reject"}
                </button>
              </div>
            </div>
          </div>
        )}

        {/* Rejoin Pending Approval Section */}
        {rejoinPendingCandidates.length > 0 && (
          <div className="bg-amber-50 border border-amber-200 rounded-xl p-5">
            <div className="flex items-center gap-2 mb-4">
              <RefreshCw className="h-5 w-5 text-amber-600" />
              <h2 className="text-base font-semibold text-amber-900">
                Rejoin Approvals ({rejoinPendingCandidates.length})
              </h2>
              <span className="text-xs text-amber-700 bg-amber-100 px-2 py-0.5 rounded-full">
                Requires your approval
              </span>
            </div>
            <div className="space-y-3">
              {rejoinPendingCandidates.map((candidate: OnboardingCandidate) => (
                <div key={candidate.id} className="bg-white border border-amber-200 rounded-lg p-4 flex items-center justify-between gap-4">
                  <div className="flex items-center gap-3 min-w-0">
                    <div className="h-9 w-9 rounded-full bg-amber-100 flex items-center justify-center flex-shrink-0">
                      <RefreshCw className="h-4 w-4 text-amber-600" />
                    </div>
                    <div className="min-w-0">
                      <div className="flex items-center gap-2 flex-wrap">
                        <span className="font-medium text-gray-900 text-sm">
                          {String(candidate.candidateName || candidate.fullName)}
                        </span>
                        <span className="text-xs font-medium text-amber-700 bg-amber-100 px-2 py-0.5 rounded-full">
                          REJOIN
                        </span>
                      </div>
                      <div className="text-xs text-gray-500 mt-0.5">{candidate.email}</div>
                      {candidate.previousSubdivisionCode && (
                        <div className="text-xs text-gray-400 mt-0.5">
                          Previous subdivision: {candidate.previousSubdivisionCode}
                        </div>
                      )}
                    </div>
                  </div>
                  <div className="flex gap-2 flex-shrink-0">
                    <Button
                      size="sm"
                      onClick={() => handleRejoinApprove(candidate.candidateId || candidate.id)}
                      disabled={rejoinActionLoading && rejoinActionId === (candidate.candidateId || candidate.id)}
                      className="bg-green-600 hover:bg-green-700 text-white text-xs h-8 px-3"
                    >
                      {rejoinActionLoading && rejoinActionId === (candidate.candidateId || candidate.id) ? "..." : "Approve"}
                    </Button>
                    <Button
                      size="sm"
                      variant="outline"
                      onClick={() => handleRejoinRejectOpen(candidate.candidateId || candidate.id)}
                      disabled={rejoinActionLoading}
                      className="border-red-200 text-red-700 hover:bg-red-50 text-xs h-8 px-3"
                    >
                      Reject
                    </Button>
                  </div>
                </div>
              ))}
            </div>
          </div>
        )}

        {/* Error State */}
        {error && (
          <div className="rounded-xl bg-red-50 border border-red-200 p-4">
            <div className="flex items-start gap-3">
              <div className="shrink-0">
                <div className="h-10 w-10 rounded-full bg-red-100 flex items-center justify-center">
                  <AlertTriangle className="h-5 w-5 text-red-600" />
                </div>
              </div>
              <div className="flex-1">
                <h3 className="font-medium text-red-800">Error loading data</h3>
                <p className="text-sm text-red-600 mt-1">{error}</p>
              </div>
              <Button
                variant="outline"
                size="sm"
                onClick={() => {
                  clearError();
                  fetchOnboardingCandidates(statsCardParams);
                }}
                className="text-red-700 border-red-200 hover:bg-red-50"
              >
                Retry
              </Button>
            </div>
          </div>
        )}

        {/* Content */}
        {!loading && !error && (
          <>
            {/* Summary Cards */}
            <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
              <div className="border border-blue-100 bg-blue-50 rounded-lg p-3">
                <div className="flex items-center justify-between">
                  <div>
                    <p className="text-xs font-medium text-blue-600">Total Candidates</p>
                    <p className="text-lg font-bold text-blue-900">
                      {filteredCandidates.length}
                    </p>
                  </div>
                  <Users className="h-5 w-5 text-blue-500" />
                </div>
              </div>

              <div className="border border-green-100 bg-green-50 rounded-lg p-3">
                <div className="flex items-center justify-between">
                  <div>
                    <p className="text-xs font-medium text-green-600">
                      Active Onboarding
                    </p>
                    <p className="text-lg font-bold text-green-900">
                      {filteredCandidates.filter((c: OnboardingCandidate) => c.status === "ACTIVE").length}
                    </p>
                  </div>
                  <CheckCircle2 className="h-5 w-5 text-green-500" />
                </div>
              </div>

              <div className="border border-purple-100 bg-purple-50 rounded-lg p-3">
                <div className="flex items-center justify-between">
                  <div>
                    <p className="text-xs font-medium text-purple-600">
                      Offer Accepted
                    </p>
                    <p className="text-lg font-bold text-purple-900">
                      {filteredCandidates.filter((c: OnboardingCandidate) => c.stage === "OFFER ACCEPTED").length}
                    </p>
                  </div>
                  <FileText className="h-5 w-5 text-purple-500" />
                </div>
              </div>
            </div>

            {/* Candidates Table */}
            <Card className="border border-gray-200 bg-white shadow-sm">
              <CardContent className="p-0">
                <ReusableTable
                  data={paginatedCandidates}
                  columns={tableColumns}
                  emptyMessage={
                    activeFiltersCount > 0
                      ? "No candidates match your current filters. Try adjusting your search criteria."
                      : "No onboarding candidates found in your division."
                  }
                  loading={loading}
                  hoverEffect={true}
                  striped={true}
                  onRowClick={(item: any) => {
                    handleViewDetails(item as OnboardingCandidate);
                  }}
                />
              </CardContent>
            </Card>
          </>
        )}

        <PaginationComponent
          currentPage={currentPage}
          totalPages={totalPages}
          itemsPerPage={itemsPerPage}
          totalItems={filteredCandidates.length}
          onPageChange={setPage}
          onItemsPerPageChange={setPerPage}
          itemsPerPageOptions={[5, 8, 12, 16]}
          showItemsPerPage={true}
          showInfo={true}
          className="border-t border-gray-100"
        />
      </div>
    </div>
  );
}


export default function OnboardingManagementPage() {
  return (
    <Suspense fallback={<Skeleton />}>
      <OnboardingManagementContent />
    </Suspense>
  );
}