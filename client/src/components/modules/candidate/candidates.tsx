"use client";

import { useRouter, useSearchParams } from "next/navigation";
import { useCallback, useEffect, useRef, useState } from "react";
import { format } from "date-fns";
import { useUrlFilters } from "@/hooks/useUrlFilters";
import {
  Search,
  Filter,
  Mail,
  Phone,
  User,
  Calendar,
  Briefcase,
  Eye,
  CheckCircle,
  XCircle,
  Clock,
  MapPin,
  Download,
  RefreshCw,
  IdCard,
  X,
  RotateCcw,
} from "lucide-react";
import ReopenCandidateDialog from "@/components/common/onboarding-role/ReopenCandidateDialog";

import * as XLSX from "xlsx";

import {
  getDivisionErCandidatesPaginated,
  type CandidatesPaginatedParams,
  type CandidatesPaginatedResult,
} from "@/api/division-er";
import { downloadBlob } from "@/utils/downloadBlob";

import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { Avatar, AvatarFallback, AvatarImage } from "@/components/ui/avatar";
import { Input } from "@/components/ui/input";

import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";

import { slugify } from "@/utils/slug-id";

const PAGE_SIZE_OPTIONS = [5, 10, 20, 25];

type Candidate = CandidatesPaginatedResult["data"][number];

function formatDate(date?: string | null, withYear = true) {
  if (!date) return "-";
  const d = new Date(date);
  if (Number.isNaN(d.getTime())) return "-";
  return d.toLocaleDateString("en-US", {
    month: "short",
    day: "numeric",
    ...(withYear ? { year: "numeric" } : {}),
  });
}

function safeText(v: unknown): string {
  if (v === null || v === undefined || v === "") return "-";
  if (typeof v === "object" && v !== null) {
    if ("title" in (v as Record<string, unknown>))
      return String((v as { title?: unknown }).title ?? "-");
    if ("name" in (v as Record<string, unknown>))
      return String((v as { name?: unknown }).name ?? "-");
  }
  return String(v);
}

function getCandidateRoleLabel(candidate: Candidate) {
  const designation = safeText(candidate.designation);
  if (designation !== "-") return designation;
  return safeText(candidate.positionAppliedFor);
}

const WORKFLOW_STATUS_LABELS: Record<string, string> = {
  PENDING: "Pending",
  IN_PROGRESS: "In Progress",
  APPROVED: "Approved",
  RETURNED: "Returned",
  REJECTED: "Rejected",
  CANCELLED: "Cancelled",
};

function getWorkflowStatusLabel(status?: string | null) {
  if (!status) return "-";
  return WORKFLOW_STATUS_LABELS[status] ?? status;
}

type DateFilterMode = "all" | "day" | "month";

/** Converts a day ("YYYY-MM-DD") or month ("YYYY-MM") picker value into an
 * inclusive createdFrom/createdTo ISO range for the backend. Despite the param
 * names, the backend filters by the candidate's Division Head approval date. */
function getCreatedDateRange(
  mode: DateFilterMode,
  value: string,
): { createdFrom?: string; createdTo?: string } {
  if (mode === "day" && value) {
    const start = new Date(`${value}T00:00:00`);
    const end = new Date(`${value}T23:59:59.999`);
    if (Number.isNaN(start.getTime())) return {};
    return { createdFrom: start.toISOString(), createdTo: end.toISOString() };
  }
  if (mode === "month" && value) {
    const [year, month] = value.split("-").map(Number);
    if (!year || !month) return {};
    const start = new Date(year, month - 1, 1, 0, 0, 0, 0);
    const end = new Date(year, month, 0, 23, 59, 59, 999);
    return { createdFrom: start.toISOString(), createdTo: end.toISOString() };
  }
  return {};
}

function getWorkflowStatusColor(status?: string | null) {
  switch (status) {
    case "PENDING":
      return "bg-amber-100 text-amber-800";
    case "IN_PROGRESS":
      return "bg-blue-100 text-blue-800";
    case "APPROVED":
      return "bg-emerald-100 text-emerald-800";
    case "RETURNED":
      return "bg-orange-100 text-orange-800";
    case "REJECTED":
    case "CANCELLED":
      return "bg-gray-100 text-gray-800";
    default:
      return "bg-gray-100 text-gray-800";
  }
}

/** Dashboard stat cards that link to this list with their date. */
const STATS_CARD_LABELS: Record<string, string> = {
  received: "Total Candidates",
  activeCandidates: "Active Candidates",
  awaitingCorrections: "Awaiting Corrections",
  inProgress: "Onboarding In Progress",
};

export default function CandidateListPage() {
  const router = useRouter();
  const searchParams = useSearchParams();

  // "status" is a one-way entry param dashboard tiles link here with (e.g.
  // /division-er/candidates?status=pending) — read live every render so it
  // stays in effect until the URL changes, same as before this refactor.
  const urlStatus = searchParams.get("status") ?? "";
  // "PENDING" is excluded — OnboardingStatus.PENDING is transient (forms move to IN_PROGRESS immediately).
  // ?status=pending from the dashboard means "waiting at Division ER's step" which uses pendingAtStep below.
  const WORKFLOW_VALUES = [
    "IN_PROGRESS",
    "APPROVED",
    "REJECTED",
    "CANCELLED",
  ] as const;
  type WorkflowFilter = "all" | (typeof WORKFLOW_VALUES)[number];
  // Derived constant (not state) — maps ?status=pending → pendingAtStep=0 (Division ER's workflow step)
  const pendingAtStep = urlStatus === "pending" ? 0 : undefined;
  // Derived constant (not state) — ?status=active-carder is a one-way dashboard entry flag
  const activeCarder = urlStatus === "active-carder";
  // URL uses hyphens (e.g. "in-progress"), enum uses underscores ("IN_PROGRESS")
  const urlStatusNormalized = urlStatus
    .toUpperCase()
    .replace(/-/g, "_") as (typeof WORKFLOW_VALUES)[number];

  const [loading, setLoading] = useState(true);
  const [exporting, setExporting] = useState(false);
  const [candidates, setCandidates] = useState<Candidate[]>([]);
  const [total, setTotal] = useState(0);
  const [totalPages, setTotalPages] = useState(1);
  const [reopenCandidateItem, setReopenCandidateItem] = useState<Candidate | null>(null);

  // The rest of the filters live in the URL query string (not component
  // state) so they survive navigating to a candidate's detail page and
  // back. The legacy `?status=` entry param above is migrated into these
  // canonical params once, below, so dashboard-tile deep links keep working.
  const { get, getNumber, setParams, clearParams } = useUrlFilters();
  const search = get("search", "");
  const contractStatus = get("contractStatus") as "all" | "active" | "inactive";
  const typeFilter = get("type") as "all" | "local" | "expat";
  const workflowFilter = get("workflow") as WorkflowFilter;
  const dateFilterValue = get("dateValue", "");
  const limit = getNumber("limit", 5);
  const page = getNumber("page", 1);
  // Set when a dashboard stat card is clicked: list only that card's candidates.
  const urlStatsCard = get("statsCard", "");
  const urlStatsDate = get("statsDate", "");
  const statsFilterOn =
    Object.keys(STATS_CARD_LABELS).includes(urlStatsCard) &&
    /^\d{4}-\d{2}-\d{2}$/.test(urlStatsDate) &&
    !Number.isNaN(Date.parse(urlStatsDate));
  const statsCard = statsFilterOn ? urlStatsCard : undefined;
  const statsDate = statsFilterOn ? urlStatsDate : undefined;
  // The card already sets the date, so the list's own date filter is off (and
  // hidden) until the card is cleared.
  const dateFilterMode = (
    statsFilterOn ? "all" : get("dateMode")
  ) as DateFilterMode;

  const [searchInput, setSearchInput] = useState(search);
  useEffect(() => {
    setSearchInput(search);
  }, [search]);

  const migratedLegacyStatus = useRef(false);
  useEffect(() => {
    if (migratedLegacyStatus.current) return;
    migratedLegacyStatus.current = true;
    if (!urlStatus || urlStatus === "pending" || urlStatus === "active-carder") return;
    if (urlStatus === "active") {
      setParams({ contractStatus: "active" }, { resetPage: false });
    } else if (WORKFLOW_VALUES.includes(urlStatusNormalized)) {
      setParams({ workflow: urlStatusNormalized }, { resetPage: false });
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const setContractStatus = (v: string) => setParams({ contractStatus: v });
  const setTypeFilter = (v: string) => setParams({ type: v });
  const setWorkflowFilter = (v: string) => setParams({ workflow: v });
  const setDateFilterMode = (v: string) =>
    setParams({ dateMode: v, dateValue: "" });
  const setDateFilterValue = (v: string) => setParams({ dateValue: v });
  const setLimit = (v: number) => setParams({ limit: v, page: 1 });
  const setPage = (v: number) => setParams({ page: v }, { resetPage: false });

  const [divisionFilter, setDivisionFilter] = useState("all");
  const [subDivisionFilter, setSubDivisionFilter] = useState("all");
  const [divisions, setDivisions] = useState<any[]>([]);
  const [subdivisionOptions, setSubdivisionOptions] = useState<any[]>([]);

  const debounceRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  const fetchCandidates = useCallback(
    async (params: CandidatesPaginatedParams) => {
      try {
        setLoading(true);
        const res = await getDivisionErCandidatesPaginated(params);
        // setDivisions(res.divisions ?? []);
        // setSubdivisionOptions(res.subdivisionOptions ?? []);
        setCandidates(res.data ?? []);
        setTotal(res.total ?? 0);
        setTotalPages(res.totalPages ?? 1);
      } catch (err) {
        console.error(err);
        setCandidates([]);
        setTotal(0);
        setTotalPages(1);
      } finally {
        setLoading(false);
      }
    },
    [],
  );

  const { createdFrom, createdTo } = getCreatedDateRange(
    dateFilterMode,
    dateFilterValue,
  );

  // Single fetch effect — fires once on mount (and whenever a filter/page changes)
  useEffect(() => {
    fetchCandidates({
      page,
      limit,
      search,
      divisionCode: divisionFilter === "all" ? undefined : divisionFilter,
      // subDivisionCode:
      //   subDivisionFilter === "all" ? undefined : subDivisionFilter,
      type: typeFilter,
      workflow: workflowFilter !== "all" ? workflowFilter : undefined,
      contractStatus,
      activeCarder: activeCarder || undefined,
      pendingAtStep,
      createdFrom,
      createdTo,
      statsCard,
      statsDate,
    });
  }, [
    page,
    limit,
    search,
    typeFilter,
    workflowFilter,
    contractStatus,
    activeCarder,
    pendingAtStep,
    createdFrom,
    createdTo,
    statsCard,
    statsDate,
    fetchCandidates,
    divisionFilter,
    subDivisionFilter,
  ]);

  // Debounce search input
  const handleSearchChange = (value: string) => {
    setSearchInput(value);
    if (debounceRef.current) clearTimeout(debounceRef.current);
    debounceRef.current = setTimeout(() => {
      setParams({ search: value });
    }, 400);
  };

  const clearFilters = () => {
    setSearchInput("");
    setDivisionFilter("all");
    setSubDivisionFilter("all");
    // Preserve rows-per-page and the stat card (it has its own Clear in the
    // banner); drop every other filter param (including the legacy `status`
    // entry flag).
    clearParams(["limit", "statsCard", "statsDate"]);
  };

  const hasActiveFilters =
    searchInput.trim() ||
    contractStatus !== "all" ||
    typeFilter !== "all" ||
    workflowFilter !== "all" ||
    dateFilterMode !== "all" ||
    divisionFilter !== "all" ||
    subDivisionFilter !== "all";
  const handleExport = async () => {
    try {
      setExporting(true);
      // The backend caps `limit` at 100 per request, so page through every
      // matching candidate instead of relying on one oversized request.
      const EXPORT_PAGE_SIZE = 100;
      let allCandidates: Candidate[] = [];
      let exportPage = 1;
      let exportTotalPages = 1;
      do {
        const res = await getDivisionErCandidatesPaginated({
          page: exportPage,
          limit: EXPORT_PAGE_SIZE,
          search,
          divisionCode: divisionFilter === "all" ? undefined : divisionFilter,

          // subDivisionCode:
          //   subDivisionFilter === "all" ? undefined : subDivisionFilter,
          type: typeFilter,
          workflow: workflowFilter !== "all" ? workflowFilter : undefined,
          contractStatus,
          activeCarder: activeCarder || undefined,
          pendingAtStep,
          createdFrom,
          createdTo,
          statsCard,
          statsDate,
        });
        allCandidates = allCandidates.concat(res.data ?? []);
        exportTotalPages = res.totalPages ?? 1;
        exportPage += 1;
      } while (exportPage <= exportTotalPages);

      const rows = allCandidates.map((candidate) => ({
        Name: safeText(candidate.fullName),
        Email: safeText(candidate.email),
        Phone: safeText(candidate.contactNumber),
        Role: getCandidateRoleLabel(candidate),
        Location: safeText(candidate.workLocation),
        Type: candidate.isExpat ? "Expat" : "Local",
        "NIC/Passport": safeText(candidate.nicOrPassport),
        "Commencement Date": formatDate(candidate.commencementDate),
        "Created Date": formatDate(candidate.createdAt),
        Status: getWorkflowStatusLabel(candidate.status),
      }));

      const worksheet = XLSX.utils.json_to_sheet(rows);
      const workbook = XLSX.utils.book_new();
      XLSX.utils.book_append_sheet(workbook, worksheet, "Candidates");
      const buffer = XLSX.write(workbook, { bookType: "xlsx", type: "array" });
      const blob = new Blob([buffer], {
        type: "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
      });
      downloadBlob(
        blob,
        `candidates_${new Date().toISOString().slice(0, 10)}.xlsx`,
      );
    } catch (err) {
      console.error(err);
    } finally {
      setExporting(false);
    }
  };

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="flex flex-col md:flex-row md:items-center justify-between gap-4">
        <div>
          <h1 className="text-3xl font-bold text-gray-900">Candidates</h1>
          <p className="text-gray-600 mt-2">
            Manage and track all candidate applications
          </p>
        </div>
        <div className="flex items-center gap-3">
          <Button
            variant="outline"
            size="sm"
            className="gap-2"
            onClick={() =>
              fetchCandidates({
                page,
                limit,
                search,
                divisionCode:
                  divisionFilter === "all" ? undefined : divisionFilter,

                // subDivisionCode:
                //   subDivisionFilter === "all" ? undefined : subDivisionFilter,
                type: typeFilter,
                workflow: workflowFilter !== "all" ? workflowFilter : undefined,
                contractStatus,
                activeCarder: activeCarder || undefined,
                pendingAtStep,
                createdFrom,
                createdTo,
                statsCard,
                statsDate,
              })
            }
            disabled={loading}
          >
            <RefreshCw className={`h-4 w-4 ${loading ? "animate-spin" : ""}`} />
            Refresh
          </Button>
          <Button
            variant="outline"
            className="gap-2"
            onClick={handleExport}
            disabled={exporting || total === 0}
          >
            <Download
              className={`h-4 w-4 ${exporting ? "animate-spin" : ""}`}
            />
            {exporting ? "Exporting..." : "Export"}
          </Button>
        </div>
      </div>

      {statsCard && statsDate && (
        <div className="flex items-center justify-between gap-3 rounded-lg border border-blue-200 bg-blue-50 px-4 py-2.5 text-sm text-blue-900">
          <span>
            {STATS_CARD_LABELS[statsCard]} ·{" "}
            {format(new Date(`${statsDate}T00:00:00`), "d MMM yyyy")}
          </span>
          <button
            type="button"
            className="font-medium text-blue-700 hover:underline"
            onClick={() =>
              setParams({ statsCard: undefined, statsDate: undefined })
            }
          >
            Clear
          </button>
        </div>
      )}

      {/* Search & Filters */}
      <section className="rounded-xl border border-gray-200/80 bg-white p-4 shadow-sm">
        <div className="flex flex-wrap items-center gap-3">
          <label htmlFor="division-er-search" className="sr-only">
            Search candidates
          </label>
          <div className="relative">
            <Search className="absolute left-2.5 top-1/2 -translate-y-1/2 h-4 w-4 text-gray-400" />
            <Input
              id="division-er-search"
              placeholder="Search by name, employee ID, email, NIC, passport..."
              value={searchInput}
              onChange={(e) => handleSearchChange(e.target.value)}
              className="h-9 w-72 min-w-[240px] pl-8 pr-2.5 text-sm border-gray-200 bg-white focus:border-blue-500 focus:ring-blue-500"
            />
          </div>

          <Select
            value={contractStatus}
            onValueChange={(value: "all" | "active" | "inactive") =>
              setContractStatus(value)
            }
          >
            <SelectTrigger className="h-9 w-36 text-sm border-gray-200 bg-white">
              <Filter className="h-3.5 w-3.5 text-gray-500 mr-1.5 shrink-0" />
              <SelectValue placeholder="Status" />
            </SelectTrigger>
            <SelectContent align="end" className="bg-white">
              <SelectItem value="all">All Status</SelectItem>
              <SelectItem value="active">Active</SelectItem>
              <SelectItem value="inactive">Inactive</SelectItem>
            </SelectContent>
          </Select>

          <Select
            value={typeFilter}
            onValueChange={(value: "all" | "local" | "expat") =>
              setTypeFilter(value)
            }
          >
            <SelectTrigger className="h-9 w-36 text-sm border-gray-200 bg-white">
              <Filter className="h-3.5 w-3.5 text-gray-500 mr-1.5 shrink-0" />
              <SelectValue placeholder="Type" />
            </SelectTrigger>
            <SelectContent align="end" className="bg-white">
              <SelectItem value="all">All Types</SelectItem>
              <SelectItem value="local">Local</SelectItem>
              <SelectItem value="expat">Expat</SelectItem>
            </SelectContent>
          </Select>

          {/* <Select
            value={divisionFilter}
            onValueChange={(value) => {
              setDivisionFilter(value);
              setSubDivisionFilter("all");
              setPage(1);
            }}
          >
            <SelectTrigger className="h-9 w-48 text-sm border-gray-200 bg-white">
              <SelectValue placeholder="Division" />
            </SelectTrigger>

            <SelectContent className="bg-white">
              <SelectItem value="all">All Divisions</SelectItem>

              {divisions.map((division) => (
                <SelectItem key={division.code} value={division.code}>
                  {division.code} — {division.name}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>

          <Select
            value={subDivisionFilter}
            onValueChange={(value) => {
              setSubDivisionFilter(value);
              setPage(1);
            }}
          >
            <SelectTrigger className="h-9 w-52 text-sm border-gray-200 bg-white">
              <SelectValue placeholder="Subdivision" />
            </SelectTrigger>

            <SelectContent className="bg-white">
              <SelectItem value="all">All Subdivisions</SelectItem>

              {subdivisionOptions
                .filter(
                  (sub) =>
                    divisionFilter === "all" ||
                    sub.divisionCode === divisionFilter,
                )
                .map((sub) => (
                  <SelectItem
                    key={`${sub.divisionCode}-${sub.code}`}
                    value={sub.code}
                  >
                    {sub.code} — {sub.name}
                  </SelectItem>
                ))}
            </SelectContent>
          </Select> */}

          <Select
            value={workflowFilter}
            onValueChange={(value: typeof workflowFilter) =>
              setWorkflowFilter(value)
            }
          >
            <SelectTrigger className="h-9 w-44 text-sm border-gray-200 bg-white">
              <Filter className="h-3.5 w-3.5 text-gray-500 mr-1.5 shrink-0" />
              <SelectValue placeholder="Workflow" />
            </SelectTrigger>
            <SelectContent align="end" className="bg-white">
              <SelectItem value="all">All Workflow</SelectItem>
              <SelectItem value="IN_PROGRESS">In Progress</SelectItem>
              <SelectItem value="APPROVED">Approved</SelectItem>
              <SelectItem value="REJECTED">Rejected</SelectItem>
              <SelectItem value="CANCELLED">Cancelled</SelectItem>
            </SelectContent>
          </Select>

          {!statsFilterOn && (
            <Select
              value={dateFilterMode}
              onValueChange={(value: DateFilterMode) =>
                setDateFilterMode(value)
              }
            >
              <SelectTrigger className="h-9 w-36 text-sm border-gray-200 bg-white">
                <Calendar className="h-3.5 w-3.5 text-gray-500 mr-1.5 shrink-0" />
                <SelectValue placeholder="Division Head Approved" />
              </SelectTrigger>
              <SelectContent align="end" className="bg-white">
                <SelectItem value="all">All Time</SelectItem>
                <SelectItem value="day">Day</SelectItem>
                <SelectItem value="month">Month</SelectItem>
              </SelectContent>
            </Select>
          )}

          {dateFilterMode === "day" && (
            <label className="flex items-center">
              <span className="sr-only">Select day</span>
              <input
                type="date"
                value={dateFilterValue}
                onChange={(e) => setDateFilterValue(e.target.value)}
                className="h-9 rounded-md border border-gray-200 bg-white px-2.5 text-sm text-gray-900 focus:border-blue-500 focus:outline-none focus:ring-1 focus:ring-blue-500"
              />
            </label>
          )}

          {dateFilterMode === "month" && (
            <label className="flex items-center">
              <span className="sr-only">Select month</span>
              <input
                type="month"
                value={dateFilterValue}
                onChange={(e) => setDateFilterValue(e.target.value)}
                className="h-9 rounded-md border border-gray-200 bg-white px-2.5 text-sm text-gray-900 focus:border-blue-500 focus:outline-none focus:ring-1 focus:ring-blue-500"
              />
            </label>
          )}

          {hasActiveFilters && (
            <Button
              variant="ghost"
              size="sm"
              onClick={clearFilters}
              className="h-9 text-gray-600 hover:text-gray-900"
            >
              <X className="h-4 w-4 mr-1" />
              Clear filters
            </Button>
          )}
        </div>
      </section>

      {/* Table */}
      <div className="rounded-2xl border border-gray-200 bg-white shadow-sm overflow-hidden">
        <div className="overflow-x-auto">
          <table className="w-full">
            <thead>
              <tr className="bg-gray-50 border-b border-gray-200">
                <th className="text-left py-4 px-6">
                  <div className="flex items-center gap-2">
                    <User className="h-4 w-4 text-gray-500" />
                    <span className="text-sm font-semibold text-gray-700 uppercase tracking-wider">
                      Candidate
                    </span>
                  </div>
                </th>
                <th className="text-left py-4 px-6">
                  <div className="flex items-center gap-2">
                    <Briefcase className="h-4 w-4 text-gray-500" />
                    <span className="text-sm font-semibold text-gray-700 uppercase tracking-wider">
                      Role
                    </span>
                  </div>
                </th>
                <th className="text-left py-4 px-6">
                  <div className="flex items-center gap-2">
                    <IdCard className="h-4 w-4 text-gray-500" />
                    <span className="text-sm font-semibold text-gray-700 uppercase tracking-wider">
                      Type / NIC-Passport
                    </span>
                  </div>
                </th>
                <th className="text-left py-4 px-6">
                  <div className="flex items-center gap-2">
                    <Calendar className="h-4 w-4 text-gray-500" />
                    <span className="text-sm font-semibold text-gray-700 uppercase tracking-wider">
                      Updated
                    </span>
                  </div>
                </th>
                <th className="text-left py-4 px-6">
                  <span className="text-sm font-semibold text-gray-700 uppercase tracking-wider">
                    Status
                  </span>
                </th>
                <th className="text-left py-4 px-6">
                  <span className="text-sm font-semibold text-gray-700 uppercase tracking-wider">
                    Actions
                  </span>
                </th>
              </tr>
            </thead>

            <tbody className="divide-y divide-gray-200">
              {loading ? (
                <tr>
                  <td colSpan={6} className="py-16 text-center text-gray-600">
                    Loading candidates...
                  </td>
                </tr>
              ) : candidates.length === 0 ? (
                <tr>
                  <td colSpan={6} className="py-16 text-center text-gray-600">
                    No candidates found
                  </td>
                </tr>
              ) : (
                candidates.map((candidate) => (
                  <tr
                    key={candidate.id}
                    className="hover:bg-gray-50 transition-colors duration-150 cursor-pointer"
                  >
                    {/* Candidate */}
                    <td className="py-4 px-6">
                      <div className="flex items-center gap-3">
                        <Avatar className="h-12 w-12 shrink-0 rounded-full border-2 border-gray-100">
                          {candidate.profilePhotoUrl ? (
                            <AvatarImage
                              src={candidate.profilePhotoUrl}
                              alt={safeText(candidate.fullName)}
                              className="object-cover"
                            />
                          ) : null}
                          <AvatarFallback className="rounded-full bg-gradient-to-br from-blue-100 to-blue-200">
                            <User className="h-6 w-6 text-blue-600" />
                          </AvatarFallback>
                        </Avatar>
                        <div className="min-w-0">
                          <p className="font-semibold text-gray-900 truncate">
                            {safeText(candidate.fullName)}
                          </p>
                          <div className="flex items-center gap-2 mt-1 text-sm text-gray-600">
                            <Mail className="h-3 w-3 text-gray-400 shrink-0" />
                            <span className="truncate">
                              {safeText(candidate.email)}
                            </span>
                          </div>
                          <div className="flex items-center gap-2 mt-1 text-sm text-gray-600">
                            <Phone className="h-3 w-3 text-gray-400 shrink-0" />
                            <span>{safeText(candidate.contactNumber)}</span>
                          </div>
                        </div>
                      </div>
                    </td>

                    {/* Role */}
                    <td className="py-4 px-6">
                      <div className="space-y-2">
                        <p className="font-medium text-gray-900">
                          {getCandidateRoleLabel(candidate)}
                        </p>
                        {candidate.workLocation && (
                          <div className="flex items-center gap-2 text-sm text-gray-600">
                            <MapPin className="h-3 w-3 text-gray-400 shrink-0" />
                            <span>{candidate.workLocation}</span>
                          </div>
                        )}
                      </div>
                    </td>

                    {/* Type / NIC-Passport */}
                    <td className="py-4 px-6">
                      <div className="space-y-2">
                        {candidate.isExpat ? (
                          <Badge
                            variant="outline"
                            className="bg-indigo-50 text-indigo-700 border-indigo-200"
                          >
                            Expat
                          </Badge>
                        ) : (
                          <Badge
                            variant="outline"
                            className="bg-teal-50 text-teal-700 border-teal-200"
                          >
                            Local
                          </Badge>
                        )}
                        <p className="text-sm font-medium text-gray-900">
                          {candidate.nicOrPassport
                            ? candidate.isExpat
                              ? `Passport: ${candidate.nicOrPassport}`
                              : `NIC: ${candidate.nicOrPassport}`
                            : "—"}
                        </p>
                      </div>
                    </td>

                    {/* Dates */}
                    <td className="py-4 px-6">
                      <div className="space-y-2">
                        <div>
                          <p className="text-sm font-medium text-gray-900">
                            Commencement
                          </p>
                          <p className="text-sm text-gray-600">
                            {formatDate(candidate.commencementDate)}
                          </p>
                        </div>
                        <div>
                          <p className="text-sm font-medium text-gray-900">
                            Created
                          </p>
                          <p className="text-sm text-gray-600">
                            {formatDate(candidate.createdAt)}
                          </p>
                        </div>
                      </div>
                    </td>

                    {/* Status */}
                    <td className="py-4 px-6">
                      <Badge
                        className={`${getWorkflowStatusColor(candidate.status)} px-3 py-1.5 rounded-full shrink-0`}
                      >
                        {getWorkflowStatusLabel(candidate.status)}
                      </Badge>
                    </td>

                    {/* Actions */}
                    <td className="py-4 px-6">
                      <div
                        className="flex items-center gap-2"
                        onClick={(e) => e.stopPropagation()}
                      >
                        <Button
                          variant="outline"
                          size="sm"
                          className="gap-2 border-blue-200 hover:bg-blue-50 hover:text-blue-700"
                          onClick={() => {
                            const base = `/division-er/candidates/${candidate.id}?name=${encodeURIComponent(slugify(candidate.fullName || ""))}`;
                            // From the Awaiting Corrections card only those
                            // still sitting at the ER's step can be edited.
                            const fromPending =
                              searchParams.get("status") === "pending" ||
                              (statsCard === "awaitingCorrections" &&
                                candidate.currentStepOrder === 0 &&
                                candidate.status === "IN_PROGRESS");
                            router.push(
                              fromPending ? `${base}&editable=true` : base,
                            );
                          }}
                        >
                          <Eye className="h-4 w-4" />
                          View
                        </Button>
                        {candidate.status === "CANCELLED" && (
                          <Button
                            variant="outline"
                            size="sm"
                            className="gap-1.5 border-emerald-200 text-emerald-700 hover:bg-emerald-50 hover:text-emerald-800"
                            onClick={() => setReopenCandidateItem(candidate)}
                          >
                            <RotateCcw className="h-3.5 w-3.5" />
                            Reopen
                          </Button>
                        )}
                      </div>
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>

        {/* Pagination */}
        {!loading && (
          <div className="px-6 py-4 border-t border-gray-200 bg-gray-50">
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
              <div className="flex flex-wrap items-center gap-4">
                <div className="text-sm text-gray-600">
                  Showing{" "}
                  <span className="font-medium">
                    {total === 0 ? 0 : (page - 1) * limit + 1}–
                    {Math.min(page * limit, total)}
                  </span>{" "}
                  of <span className="font-medium">{total}</span> candidates
                </div>
                <Select
                  value={limit.toString()}
                  onValueChange={(value) => setLimit(Number(value))}
                >
                  <SelectTrigger className="h-8 w-[120px] text-sm border-gray-200 bg-white">
                    <SelectValue placeholder="Per page" />
                  </SelectTrigger>
                  <SelectContent align="start" className="bg-white">
                    {PAGE_SIZE_OPTIONS.map((size) => (
                      <SelectItem key={size} value={size.toString()}>
                        {size} per page
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </div>

              <div className="flex items-center gap-2">
                <Button
                  variant="outline"
                  size="sm"
                  disabled={page === 1 || loading}
                  onClick={() => setPage(Math.max(1, page - 1))}
                >
                  Prev
                </Button>
                <div className="text-sm text-gray-700">
                  Page <span className="font-semibold">{page}</span> of{" "}
                  <span className="font-semibold">{totalPages}</span>
                </div>
                <Button
                  variant="outline"
                  size="sm"
                  disabled={page >= totalPages || loading}
                  onClick={() => setPage(Math.min(totalPages, page + 1))}
                >
                  Next
                </Button>
              </div>
            </div>
          </div>
        )}
      </div>

      {reopenCandidateItem && (
        <ReopenCandidateDialog
          candidateId={reopenCandidateItem.id}
          candidateName={reopenCandidateItem.fullName}
          isExpat={Boolean(reopenCandidateItem.isExpat ?? (reopenCandidateItem as any).passportNumber)}
          isOpen={Boolean(reopenCandidateItem)}
          onClose={() => setReopenCandidateItem(null)}
          onSuccess={() => {
            setReopenCandidateItem(null);
            fetchCandidates({
              page,
              limit,
              search,
              contractStatus,
              type: typeFilter,
              workflow: workflowFilter,
              createdFrom,
              createdTo,
              pendingAtStep,
              activeCarder,
              statsCard,
              statsDate,
            });
          }}
        />
      )}
    </div>
  );
}
