"use client";

import { useState, useEffect, useCallback, useMemo } from "react";
import Link from "next/link";
import {
  ArrowLeft,
  CheckCircle,
  ChevronLeft,
  ChevronRight,
  FileText,
  Loader2,
  UserCheck,
  UserX,
  Clock,
  Search,
  RefreshCw,
  ArrowUpDown,
  ArrowUp,
  ArrowDown,
  Snowflake,
} from "lucide-react";
import toast from "react-hot-toast";

import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
  DialogFooter,
} from "@/components/ui/dialog";
import {
  getDivisionErCandidatesByOfferStatus,
  getCoolingPeriodCandidates,
  markAsJoined,
  updateJoiningDate,
  pushToCoolingPeriod,
  type DivisionErOfferStatus,
} from "@/api/division-er";

type CoolingRow = {
  id: string;
  email: string | null;
  phoneNumber: string | null;
  nicOrPassport: string | null;
  isPassport: boolean | null;
  blockedReason: string | null;
  blockedAt: string;
  blockedUntil: string;
  candidateId: string | null;
  divisionCode: string | null;
  subDivisonCode: string | null;
};

type CandidateRow = {
  id: string;
  fullName: string;
  email: string;
  designation?: string | null;
  contactNumber?: string | null;
  offerStatus: "accepted" | "pending" | "rejected";
  status: string;
  divisionErMarkJoined: boolean | null;
  isInCoolingPeriod?: boolean;
  commencementDate?: string | null;
  joiningDate?: string | null;
  [key: string]: unknown;
};

type TabKey = DivisionErOfferStatus | "cooling";

const TABS: {
  key: TabKey;
  label: string;
  icon: typeof FileText;
}[] = [
  { key: "all", label: "All", icon: FileText },
  { key: "accept", label: "Accepted", icon: CheckCircle },
  { key: "pending", label: "Pending", icon: Clock },
  { key: "reject", label: "Rejected", icon: UserX },
  { key: "cooling", label: "not joined", icon: Snowflake },
];

const PER_PAGE_OPTIONS = [5, 10, 20, 50] as const;

type SortKey = "fullName" | "email" | "designation" | "offerStatus";

/** Safely get a display string from a value that may be an object (e.g. API returns designation as { id, title, ... }). */
function toDisplayText(value: unknown): string {
  if (value == null) return "";
  if (typeof value === "string") return value;
  if (typeof value === "number") return String(value);
  if (
    typeof value === "object" &&
    "title" in (value as Record<string, unknown>)
  )
    return String((value as { title: unknown }).title ?? "");
  if (typeof value === "object" && "name" in (value as Record<string, unknown>))
    return String((value as { name: unknown }).name ?? "");
  return String(value);
}

/** Format an ISO date string (or Date-like value) as yyyy-mm-dd for a native date input. */
function toDateInputValue(value: string | null | undefined): string {
  if (!value) return "";
  const d = new Date(value);
  if (Number.isNaN(d.getTime())) return "";
  return d.toISOString().split("T")[0];
}

function todayInputValue(): string {
  return new Date().toISOString().split("T")[0];
}

/** Format a yyyy-mm-dd date input value for display (e.g. "07 Jul 2026"). */
function formatDisplayDate(value: string): string {
  if (!value) return "";
  const d = new Date(`${value}T00:00:00`);
  if (Number.isNaN(d.getTime())) return value;
  return d.toLocaleDateString("en-GB", {
    day: "2-digit",
    month: "short",
    year: "numeric",
  });
}

/** Division Head may revise the joining date within this many calendar days of the commencement date. */
const JOINING_DATE_UPDATE_WINDOW_DAYS = 14;

/** Whether the joining date is still within its update window (N calendar days from the commencement date). */
function isWithinJoiningDateUpdateWindow(
  commencementDate: string | null | undefined,
  windowDays: number
): boolean {
  if (!commencementDate) return false;
  const start = new Date(commencementDate);
  if (Number.isNaN(start.getTime())) return false;
  const deadline = new Date(
    start.getFullYear(),
    start.getMonth(),
    start.getDate()
  );
  deadline.setDate(deadline.getDate() + windowDays);
  deadline.setHours(23, 59, 59, 999);
  return new Date() <= deadline;
}

export default function DivisionHeadOfferCandidatesPage() {
  const [activeTab, setActiveTab] = useState<TabKey>("all");
  const [candidates, setCandidates] = useState<CandidateRow[]>([]);
  const [coolingList, setCoolingList] = useState<CoolingRow[]>([]);
  const [loading, setLoading] = useState(true);
  const [joiningId, setJoiningId] = useState<string | null>(null);
  const [joiningCandidate, setJoiningCandidate] = useState<CandidateRow | null>(null);
  const [joiningDateValue, setJoiningDateValue] = useState("");
  const [isEditingJoiningDate, setIsEditingJoiningDate] = useState(false);
  const [useCommencementDate, setUseCommencementDate] = useState(false);
  const [joiningConfirmOpen, setJoiningConfirmOpen] = useState(false);
  const [coolingCandidate, setCoolingCandidate] = useState<CandidateRow | null>(null);
  const [coolingReason, setCoolingReason] = useState("");
  const [coolingUntil, setCoolingUntil] = useState("");
  const [coolingLoading, setCoolingLoading] = useState(false);
  const [activeOnly, setActiveOnly] = useState(true);
  const [currentPage, setCurrentPage] = useState(1);
  const [perPage, setPerPage] = useState<number>(10);
  const [searchQuery, setSearchQuery] = useState("");
  const [sortKey, setSortKey] = useState<SortKey>("fullName");
  const [sortOrder, setSortOrder] = useState<"asc" | "desc">("asc");

  const fetchCandidates = useCallback(async (s: DivisionErOfferStatus) => {
    setLoading(true);
    try {
      const res = await getDivisionErCandidatesByOfferStatus(s);
      if (res?.success && Array.isArray(res?.data)) {
        setCandidates(res.data as CandidateRow[]);
      } else {
        setCandidates([]);
      }
    } catch {
      toast.error("Failed to load candidates.");
      setCandidates([]);
    } finally {
      setLoading(false);
    }
  }, []);

  const fetchCoolingList = useCallback(async (isActiveOnly: boolean) => {
    setLoading(true);
    try {
      const res = await getCoolingPeriodCandidates(isActiveOnly);
      if (res?.success && Array.isArray(res?.data)) {
        setCoolingList(res.data);
      } else {
        setCoolingList([]);
      }
    } catch {
      toast.error("Failed to load not joined records.");
      setCoolingList([]);
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    if (activeTab === "cooling") {
      fetchCoolingList(activeOnly);
    } else {
      fetchCandidates(activeTab as DivisionErOfferStatus);
    }
  }, [activeTab, activeOnly, fetchCandidates, fetchCoolingList]);

  useEffect(() => {
    setCurrentPage(1);
  }, [activeTab, perPage, searchQuery, sortKey, sortOrder]);

  const filteredAndSorted = useMemo(() => {
    let list = candidates;
    if (searchQuery.trim()) {
      const q = searchQuery.toLowerCase();
      list = list.filter(
        (c) =>
          (c.fullName ?? "").toLowerCase().includes(q) ||
          (c.email ?? "").toLowerCase().includes(q) ||
          toDisplayText(c.designation).toLowerCase().includes(q)
      );
    }
    return [...list].sort((a, b) => {
      let cmp = 0;
      if (sortKey === "offerStatus") {
        const order = { accepted: 0, pending: 1, rejected: 2 };
        cmp = (order[a.offerStatus] ?? 2) - (order[b.offerStatus] ?? 2);
      } else {
        const aVal = toDisplayText(a[sortKey]).toLowerCase();
        const bVal = toDisplayText(b[sortKey]).toLowerCase();
        cmp = aVal.localeCompare(bVal, undefined, { sensitivity: "base" });
      }
      return sortOrder === "asc" ? cmp : -cmp;
    });
  }, [candidates, searchQuery, sortKey, sortOrder]);

  const totalItems = filteredAndSorted.length;
  const totalPages = Math.max(1, Math.ceil(totalItems / perPage));
  const startIndex = (currentPage - 1) * perPage;
  const endIndex = Math.min(startIndex + perPage, totalItems);
  const paginatedCandidates = useMemo(
    () => filteredAndSorted.slice(startIndex, endIndex),
    [filteredAndSorted, startIndex, endIndex]
  );

  const handleSort = (key: SortKey) => {
    if (sortKey === key) {
      setSortOrder((o) => (o === "asc" ? "desc" : "asc"));
    } else {
      setSortKey(key);
      setSortOrder("asc");
    }
    setCurrentPage(1);
  };

  const SortIcon = ({ column }: { column: SortKey }) => {
    if (sortKey !== column)
      return <ArrowUpDown className="h-4 w-4 text-slate-400" />;
    return sortOrder === "desc" ? (
      <ArrowDown className="h-4 w-4 text-slate-600" />
    ) : (
      <ArrowUp className="h-4 w-4 text-slate-600" />
    );
  };

  const handleOpenJoiningDialog = (row: CandidateRow) => {
    setJoiningCandidate(row);
    setIsEditingJoiningDate(false);
    setUseCommencementDate(false);
    setJoiningDateValue(todayInputValue());
    setJoiningConfirmOpen(false);
  };

  const handleOpenEditJoiningDialog = (row: CandidateRow) => {
    setJoiningCandidate(row);
    setIsEditingJoiningDate(true);
    setUseCommencementDate(false);
    setJoiningDateValue(
      toDateInputValue(row.joiningDate) || todayInputValue(),
    );
    setJoiningConfirmOpen(false);
  };

  const handleToggleUseCommencementDate = (checked: boolean) => {
    setUseCommencementDate(checked);
    if (checked) {
      setJoiningDateValue(
        toDateInputValue(joiningCandidate?.commencementDate) ||
        todayInputValue()
      );
    } else {
      setJoiningDateValue(todayInputValue());
    }
  };

  const handleConfirmMarkAsJoined = async () => {
    if (!joiningCandidate || !joiningDateValue) return;
    const candidateId = joiningCandidate.id;
    setJoiningId(candidateId);
    try {
      const res = isEditingJoiningDate
        ? await updateJoiningDate(candidateId, joiningDateValue)
        : await markAsJoined(candidateId, joiningDateValue);
      if (res?.success) {
        toast.success(
          isEditingJoiningDate
            ? "Joining date updated."
            : "Candidate marked as joined."
        );
        setJoiningCandidate(null);
        fetchCandidates(activeTab as DivisionErOfferStatus);
      } else {
        toast.error(
          (res as { message?: string })?.message ||
            (isEditingJoiningDate
              ? "Failed to update joining date."
              : "Failed to mark as joined.")
        );
      }
    } catch (error) {
      toast.error(
        (error as Error)?.message ||
          (isEditingJoiningDate
            ? "Failed to update joining date."
            : "Failed to mark as joined.")
      );
    } finally {
      setJoiningId(null);
      setJoiningConfirmOpen(false);
    }
  };

  const handleOpenCoolingDialog = (row: CandidateRow) => {
    setCoolingCandidate(row);
    setCoolingReason("");
    setCoolingUntil("");
  };

  const handleSubmitCoolingPeriod = async () => {
    if (!coolingCandidate || !coolingReason.trim()) return;
    setCoolingLoading(true);
    try {
      const payload: { blockedReason: string; blockedUntil?: string } = {
        blockedReason: coolingReason.trim(),
      };
      if (coolingUntil) payload.blockedUntil = coolingUntil;
      const res = await pushToCoolingPeriod(coolingCandidate.id, payload);
      if ((res as { success?: boolean })?.success) {
        toast.success("Candidate pushed to not joined.");
        setCoolingCandidate(null);
        fetchCandidates(activeTab as DivisionErOfferStatus);
      } else {
        toast.error(
          (res as { message?: string })?.message ||
            "Failed to push to not joined."
        );
      }
    } catch {
      toast.error("Failed to push to not joined.");
    } finally {
      setCoolingLoading(false);
    }
  };

  return (
    <div className="min-h-screen bg-gradient-to-b from-slate-50 via-white to-slate-50">
      <div className="mx-auto max-w-6xl px-4 py-6 sm:px-6 lg:px-8">
        {/* Header */}
        <div className="mb-6 flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
          <div className="flex items-center gap-3">
            <Link
              href="/division-head"
              className="flex h-9 w-9 items-center justify-center rounded-lg border border-slate-200 bg-white text-slate-600 hover:bg-slate-50"
            >
              <ArrowLeft className="h-4 w-4" />
            </Link>
            <div>
              <h1 className="text-2xl font-bold text-slate-900">
                Offer status
              </h1>
              <p className="text-sm text-slate-500">
                View and manage candidates by offer response · live data from
                API
              </p>
            </div>
          </div>
          <Button
            variant="outline"
            size="sm"
            className="gap-2 shrink-0"
            onClick={() =>
              activeTab === "cooling"
                ? fetchCoolingList(activeOnly)
                : fetchCandidates(activeTab as DivisionErOfferStatus)
            }
            disabled={loading}
          >
            <RefreshCw className={`h-4 w-4 ${loading ? "animate-spin" : ""}`} />
            Refresh
          </Button>
        </div>

        {/* Tabs */}
        <div className="mb-6 flex flex-wrap gap-2 rounded-xl border border-slate-200 bg-white p-1.5 shadow-sm">
          {TABS.map((tab) => {
            const isActive = activeTab === tab.key;
            const Icon = tab.icon;
            return (
              <button
                key={tab.key}
                onClick={() => setActiveTab(tab.key)}
                className={`flex items-center gap-2 rounded-lg px-4 py-2.5 text-sm font-medium transition-colors ${
                  isActive
                    ? tab.key === "cooling"
                      ? "bg-blue-600 text-white shadow-sm"
                      : "bg-slate-900 text-white shadow-sm"
                    : "text-slate-600 hover:bg-slate-100 hover:text-slate-900"
                }`}
              >
                <Icon className="h-4 w-4" />
                {tab.label}
              </button>
            );
          })}
        </div>

        {/* Search – hidden for not joined tab */}
        {activeTab !== "cooling" && (
          <section className="mb-4 rounded-xl border border-slate-200/80 bg-white p-4 shadow-sm">
            <div className="flex flex-wrap items-center gap-3">
              <label htmlFor="offer-search" className="sr-only">
                Search candidates
              </label>
              <div className="relative">
                <Search className="absolute left-2.5 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
                <Input
                  id="offer-search"
                  placeholder="Search by name, email, designation..."
                  value={searchQuery}
                  onChange={(e) => {
                    setSearchQuery(e.target.value);
                    setCurrentPage(1);
                  }}
                  className="h-9 w-72 min-w-[240px] border-slate-200 bg-white pl-8 pr-2.5 text-sm focus:border-blue-500 focus:ring-blue-500"
                />
              </div>
            </div>
          </section>
        )}

        {/* not joined Table */}
        {activeTab === "cooling" && (
          <div className="overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-sm">
            {/* Filter bar */}
            <div className="flex items-center gap-3 border-b border-slate-200 bg-slate-50/60 px-4 py-3">
              <label className="flex cursor-pointer items-center gap-2 select-none text-sm font-medium text-slate-700">
                <input
                  type="checkbox"
                  checked={activeOnly}
                  onChange={(e) => setActiveOnly(e.target.checked)}
                  className="h-4 w-4 rounded border-slate-300 accent-blue-600"
                />
                Active only
              </label>
            </div>
            {loading ? (
              <div className="flex flex-col items-center justify-center py-16">
                <Loader2 className="h-8 w-8 animate-spin text-slate-400" />
                <p className="mt-3 text-sm font-medium text-slate-600">
                  Loading not joined records…
                </p>
              </div>
            ) : coolingList.length === 0 ? (
              <div className="flex flex-col items-center justify-center py-16 text-center">
                <Snowflake className="h-12 w-12 text-slate-300" />
                <p className="mt-3 font-medium text-slate-600">
                  No {activeOnly ? "active " : ""}not joined records
                </p>
                <p className="mt-1 text-sm text-slate-500">
                  {activeOnly
                    ? "All not joineds have expired, or none exist yet."
                    : "Candidates pushed to not joined will appear here."}
                </p>
              </div>
            ) : (
              <Table>
                <TableHeader>
                  <TableRow className="border-slate-200 bg-slate-50/80 hover:bg-slate-50/80">
                    <TableHead className="font-semibold text-slate-800">Email</TableHead>
                    <TableHead className="font-semibold text-slate-800">Phone</TableHead>
                    <TableHead className="font-semibold text-slate-800">NIC / Passport</TableHead>
                    <TableHead className="font-semibold text-slate-800">Division</TableHead>
                    <TableHead className="font-semibold text-slate-800">Sub Division</TableHead>
                    <TableHead className="font-semibold text-slate-800">Reason</TableHead>
                    <TableHead className="font-semibold text-slate-800">Blocked at</TableHead>
                    <TableHead className="font-semibold text-slate-800">Blocked until</TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {coolingList.map((row) => (
                    <TableRow key={row.id} className="border-slate-100">
                      <TableCell className="text-slate-700">
                        {row.email ?? "—"}
                      </TableCell>
                      <TableCell className="text-slate-700">
                        {row.phoneNumber ?? "—"}
                      </TableCell>
                      <TableCell className="text-slate-700">
                        <span className="flex items-center gap-1.5">
                          {row.nicOrPassport ?? "—"}
                          {row.isPassport ? (
                            <Badge className="border-violet-200 bg-violet-50 text-violet-700 text-xs">
                              Passport
                            </Badge>) :
                              (<Badge className="border-blue-200 bg-blue-50 text-blue-700 text-xs">
                                NIC
                              </Badge>
                          )}
                        </span>
                      </TableCell>
                      <TableCell className="text-slate-700">
                        {row.divisionCode ?? "—"}
                      </TableCell>
                      <TableCell className="text-slate-700">
                        {row.subDivisonCode ?? "—"}
                      </TableCell>
                      <TableCell className="max-w-[200px] truncate text-slate-600">
                        {row.blockedReason ?? "—"}
                      </TableCell>
                      <TableCell className="text-slate-600 text-sm">
                        {new Date(row.blockedAt).toLocaleDateString()}
                      </TableCell>
                      <TableCell>
                        <Badge className="gap-1 border-blue-200 bg-blue-50 text-blue-700">
                          <Snowflake className="h-3 w-3" />
                          {new Date(row.blockedUntil).toLocaleDateString()}
                        </Badge>
                      </TableCell>
                    </TableRow>
                  ))}
                </TableBody>
              </Table>
            )}
          </div>
        )}

        {/* Candidates Table card */}
        {activeTab !== "cooling" && (
        <div className="overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-sm">
          {loading ? (
            <div className="flex flex-col items-center justify-center py-16">
              <Loader2 className="h-8 w-8 animate-spin text-slate-400" />
              <p className="mt-3 text-sm font-medium text-slate-600">
                Loading candidates…
              </p>
            </div>
          ) : filteredAndSorted.length === 0 ? (
            <div className="flex flex-col items-center justify-center py-16 text-center">
              <FileText className="h-12 w-12 text-slate-300" />
              <p className="mt-3 font-medium text-slate-600">
                {searchQuery.trim()
                  ? "No matching candidates"
                  : "No candidates found"}
              </p>
              <p className="mt-1 text-sm text-slate-500">
                {searchQuery.trim()
                  ? "Try a different search."
                  : activeTab === "all"
                  ? "No candidates in your division with offer data yet."
                  : `No candidates with ${activeTab} status.`}
              </p>
            </div>
          ) : (
            <>
              <Table>
                <TableHeader>
                  <TableRow className="border-slate-200 bg-slate-50/80 hover:bg-slate-50/80">
                    <TableHead className="font-semibold text-slate-800">
                      <button
                        type="button"
                        onClick={() => handleSort("fullName")}
                        className="flex items-center gap-1.5 hover:text-slate-900"
                      >
                        Name
                        <SortIcon column="fullName" />
                      </button>
                    </TableHead>
                    <TableHead className="font-semibold text-slate-800">
                      <button
                        type="button"
                        onClick={() => handleSort("email")}
                        className="flex items-center gap-1.5 hover:text-slate-900"
                      >
                        Email
                        <SortIcon column="email" />
                      </button>
                    </TableHead>
                    <TableHead className="font-semibold text-slate-800">
                      <button
                        type="button"
                        onClick={() => handleSort("designation")}
                        className="flex items-center gap-1.5 hover:text-slate-900"
                      >
                        Designation
                        <SortIcon column="designation" />
                      </button>
                    </TableHead>
                    <TableHead className="font-semibold text-slate-800">
                      <button
                        type="button"
                        onClick={() => handleSort("offerStatus")}
                        className="flex items-center gap-1.5 hover:text-slate-900"
                      >
                        Offer status
                        <SortIcon column="offerStatus" />
                      </button>
                    </TableHead>
                    <TableHead className="font-semibold text-slate-800">
                      Joined
                    </TableHead>
                    <TableHead className="w-[140px] font-semibold text-slate-800">
                      Action
                    </TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {paginatedCandidates.map((row) => (
                    <TableRow key={row.id} className="border-slate-100">
                      <TableCell className="font-medium text-slate-900">
                        {row.fullName ?? row.email ?? row.id}
                      </TableCell>
                      <TableCell className="text-slate-600">
                        {row.email ?? "—"}
                      </TableCell>
                      <TableCell className="text-slate-600">
                        {toDisplayText(row.designation) || "—"}
                      </TableCell>
                      <TableCell>
                        {row.offerStatus === "accepted" && (
                          <Badge variant="success" className="gap-1">
                            <CheckCircle className="h-3 w-3" />
                            Accepted
                          </Badge>
                        )}
                        {row.offerStatus === "pending" && (
                          <Badge className="gap-1 border-amber-200 bg-amber-100 text-amber-800">
                            <Clock className="h-3 w-3" />
                            Pending
                          </Badge>
                        )}
                        {row.offerStatus === "rejected" && (
                          <Badge variant="destructive" className="gap-1">
                            <UserX className="h-3 w-3" />
                            Rejected
                          </Badge>
                        )}
                      </TableCell>
                      <TableCell>
                        {row.divisionErMarkJoined ? (
                          <div className="flex flex-col gap-0.5">
                            <Badge
                              variant="secondary"
                              className="gap-1 border-emerald-200 bg-emerald-50 text-emerald-700"
                            >
                              <UserCheck className="h-3 w-3" />
                              Joined
                            </Badge>
                            {row.joiningDate && (
                              <span className="text-xs text-slate-500">
                                {formatDisplayDate(
                                  toDateInputValue(row.joiningDate)
                                )}
                              </span>
                            )}
                          </div>
                        ) : (
                          <span className="text-sm text-slate-400">—</span>
                        )}
                      </TableCell>
                      <TableCell>
                        <div className="flex flex-wrap gap-1.5">
                          {row.offerStatus === "accepted" &&
                            !row.divisionErMarkJoined && (
                              <>
                                {row.isInCoolingPeriod ? (
                                  <Badge className="gap-1 border-blue-200 bg-blue-50 text-blue-700">
                                    <Snowflake className="h-3 w-3" />
                                    In not joined
                                  </Badge>
                                ) : (
                                  <Button
                                    size="sm"
                                    variant="outline"
                                    className="gap-1.5 rounded-lg border-emerald-200 text-emerald-700 hover:bg-emerald-50"
                                    disabled={joiningId === row.id}
                                    onClick={() => handleOpenJoiningDialog(row)}
                                  >
                                    {joiningId === row.id ? (
                                      <Loader2 className="h-3.5 w-3.5 animate-spin" />
                                    ) : (
                                      <UserCheck className="h-3.5 w-3.5" />
                                    )}
                                    Mark as joined
                                  </Button>
                                )}
                              </>
                            )}
                          {false &&
                            row.offerStatus === "accepted" &&
                            !row.isInCoolingPeriod &&
                            !row.divisionErMarkJoined && (
                              <Button
                                size="sm"
                                variant="outline"
                                className="gap-1.5 rounded-lg border-blue-200 text-blue-700 hover:bg-blue-50"
                                onClick={() => handleOpenCoolingDialog(row)}
                              >
                                Not joined
                              </Button>
                            )}
                          {row.divisionErMarkJoined &&
                            (isWithinJoiningDateUpdateWindow(
                              row.commencementDate,
                              JOINING_DATE_UPDATE_WINDOW_DAYS
                            ) ? (
                              <Button
                                size="sm"
                                variant="outline"
                                className="gap-1.5 rounded-lg border-slate-200 text-slate-700 hover:bg-slate-50"
                                disabled={joiningId === row.id}
                                onClick={() => handleOpenEditJoiningDialog(row)}
                              >
                                {joiningId === row.id ? (
                                  <Loader2 className="h-3.5 w-3.5 animate-spin" />
                                ) : (
                                  <UserCheck className="h-3.5 w-3.5" />
                                )}
                                Update joining date
                              </Button>
                            ) : (
                              <span className="text-xs text-slate-400">
                                
                              </span>
                            ))}
                        </div>
                      </TableCell>
                    </TableRow>
                  ))}
                </TableBody>
              </Table>

              {/* Pagination & per page */}
              <div className="flex flex-col gap-4 border-t border-slate-200 bg-slate-50/50 px-4 py-3 sm:flex-row sm:items-center sm:justify-between">
                <div className="flex flex-wrap items-center gap-4">
                  <p className="text-sm text-slate-600">
                    Showing{" "}
                    <span className="font-medium text-slate-900">
                      {totalItems === 0 ? 0 : startIndex + 1}
                    </span>
                    –
                    <span className="font-medium text-slate-900">
                      {endIndex}
                    </span>{" "}
                    of{" "}
                    <span className="font-medium text-slate-900">
                      {totalItems}
                    </span>
                  </p>
                  <div className="flex items-center gap-2">
                    <span className="text-sm text-slate-500">Per page</span>
                    <Select
                      value={String(perPage)}
                      onValueChange={(v) => {
                        setPerPage(Number(v));
                        setCurrentPage(1);
                      }}
                    >
                      <SelectTrigger className="h-8 w-[120px] rounded-lg border-slate-200 bg-white">
                        <SelectValue placeholder="Per page" />
                      </SelectTrigger>
                      <SelectContent className="bg-white">
                        {PER_PAGE_OPTIONS.map((n) => (
                          <SelectItem key={n} value={String(n)}>
                            {n} per page
                          </SelectItem>
                        ))}
                      </SelectContent>
                    </Select>
                  </div>
                </div>
                <div className="flex items-center gap-2">
                  <Button
                    variant="outline"
                    size="sm"
                    className="gap-1 rounded-lg"
                    disabled={currentPage <= 1}
                    onClick={() => setCurrentPage((p) => Math.max(1, p - 1))}
                  >
                    <ChevronLeft className="h-4 w-4" />
                    Previous
                  </Button>
                  <span className="min-w-[100px] text-center text-sm text-slate-600">
                    Page {currentPage} of {totalPages}
                  </span>
                  <Button
                    variant="outline"
                    size="sm"
                    className="gap-1 rounded-lg"
                    disabled={currentPage >= totalPages}
                    onClick={() =>
                      setCurrentPage((p) => Math.min(totalPages, p + 1))
                    }
                  >
                    Next
                    <ChevronRight className="h-4 w-4" />
                  </Button>
                </div>
              </div>
            </>
          )}
        </div>
        )}
      </div>

      {/* not joined Dialog */}
      <Dialog
        open={!!coolingCandidate}
        onOpenChange={(open) => !open && setCoolingCandidate(null)}
      >
        <DialogContent className="sm:max-w-md bg-white">
          <DialogHeader>
            <DialogTitle className="flex items-center gap-2">
              <Snowflake className="h-5 w-5 text-blue-500" />
              Push to not joined
            </DialogTitle>
          </DialogHeader>
          <div className="space-y-4 py-2">
            <p className="text-sm text-slate-600">
              Candidate:{" "}
              <span className="font-medium text-slate-900">
                {coolingCandidate?.fullName ?? coolingCandidate?.email}
              </span>
            </p>
            <div className="space-y-1.5">
              <label className="text-sm font-medium text-slate-700">
                Reason <span className="text-red-500">*</span>
              </label>
              <Textarea
                placeholder="Enter reason for blocking..."
                value={coolingReason}
                onChange={(e) => setCoolingReason(e.target.value)}
                rows={3}
                className="resize-none border-slate-200 text-sm"
              />
            </div>
            <div className="space-y-1.5">
              <label className="text-sm font-medium text-slate-700">
                Blocked until{" "}
                <span className="text-slate-400">(optional, defaults to 6 months)</span>
              </label>
              <Input
                type="date"
                value={coolingUntil}
                onChange={(e) => setCoolingUntil(e.target.value)}
                className="border-slate-200 text-sm"
                min={new Date().toISOString().split("T")[0]}
              />
            </div>
          </div>
          <DialogFooter className="gap-2">
            <Button
              variant="outline"
              size="sm"
              onClick={() => setCoolingCandidate(null)}
              disabled={coolingLoading}
            >
              Cancel
            </Button>
            <Button
              size="sm"
              className="gap-1.5 bg-blue-600 text-white hover:bg-blue-700"
              disabled={!coolingReason.trim() || coolingLoading}
              onClick={handleSubmitCoolingPeriod}
            >
              {coolingLoading ? (
                <Loader2 className="h-3.5 w-3.5 animate-spin" />
              ) : (
                <Snowflake className="h-3.5 w-3.5" />
              )}
              Confirm
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      {/* Mark as joined Dialog */}
      <Dialog
        open={!!joiningCandidate}
        onOpenChange={(open) => !open && setJoiningCandidate(null)}
      >
        <DialogContent className="sm:max-w-md bg-white">
          <DialogHeader>
            <DialogTitle className="flex items-center gap-2">
              <UserCheck className="h-5 w-5 text-emerald-500" />
              {isEditingJoiningDate ? "Update joining date" : "Mark as joined"}
            </DialogTitle>
          </DialogHeader>
          <div className="space-y-4 py-2">
            <p className="text-sm text-slate-600">
              Candidate:{" "}
              <span className="font-medium text-slate-900">
                {joiningCandidate?.fullName ?? joiningCandidate?.email}
              </span>
            </p>
            <div className="space-y-1.5">
              <label className="text-sm font-medium text-slate-700">
                Commencement date
              </label>
              <Input
                type="date"
                value={toDateInputValue(joiningCandidate?.commencementDate)}
                disabled
                className="border-slate-200 bg-slate-50 text-sm text-slate-500"
              />
            </div>
            <label className="flex cursor-pointer items-center gap-2 select-none text-sm text-slate-700">
              <input
                type="checkbox"
                checked={useCommencementDate}
                onChange={(e) =>
                  handleToggleUseCommencementDate(e.target.checked)
                }
                disabled={!joiningCandidate?.commencementDate}
                className="h-4 w-4 rounded border-slate-300"
              />
              Use commencement date as joining date
            </label>
            <div className="space-y-1.5">
              <label className="text-sm font-medium text-slate-700">
                Joining date <span className="text-red-500">*</span>
              </label>
              <Input
                type="date"
                value={joiningDateValue}
                onChange={(e) => setJoiningDateValue(e.target.value)}
                disabled={useCommencementDate}
                min={toDateInputValue(joiningCandidate?.commencementDate)}
                className="border-slate-200 text-sm"
              />
            </div>
          </div>
          <DialogFooter className="gap-2">
            <Button
              variant="outline"
              size="sm"
              onClick={() => setJoiningCandidate(null)}
              disabled={!!joiningId}
            >
              Cancel
            </Button>
            <Button
              size="sm"
              className="gap-1.5 bg-emerald-600 text-white hover:bg-emerald-700"
              disabled={
                !joiningDateValue ||
                !!joiningId ||
                (!!joiningCandidate?.commencementDate &&
                  joiningDateValue <
                    toDateInputValue(joiningCandidate?.commencementDate))
              }
              onClick={() => setJoiningConfirmOpen(true)}
            >
              <UserCheck className="h-3.5 w-3.5" />
              Confirm
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      {/* Mark as joined – final confirmation */}
      <Dialog
        open={joiningConfirmOpen}
        onOpenChange={(open) => !open && setJoiningConfirmOpen(false)}
      >
        <DialogContent className="sm:max-w-sm bg-white">
          <DialogHeader>
            <DialogTitle className="flex items-center gap-2">
              <UserCheck className="h-5 w-5 text-emerald-500" />
              Confirm joining date
            </DialogTitle>
          </DialogHeader>
          <p className="py-2 text-sm text-slate-600">
            {isEditingJoiningDate ? (
              <>
                Update joining date for{" "}
                <span className="font-medium text-slate-900">
                  {joiningCandidate?.fullName ?? joiningCandidate?.email}
                </span>{" "}
                to{" "}
                <span className="font-medium text-slate-900">
                  {formatDisplayDate(joiningDateValue)}
                </span>
                ?
              </>
            ) : (
              <>
                Mark{" "}
                <span className="font-medium text-slate-900">
                  {joiningCandidate?.fullName ?? joiningCandidate?.email}
                </span>{" "}
                as joined with joining date{" "}
                <span className="font-medium text-slate-900">
                  {formatDisplayDate(joiningDateValue)}
                </span>
                ?
              </>
            )}
          </p>
          <DialogFooter className="gap-2">
            <Button
              variant="outline"
              size="sm"
              onClick={() => setJoiningConfirmOpen(false)}
              disabled={!!joiningId}
            >
              Back
            </Button>
            <Button
              size="sm"
              className="gap-1.5 bg-emerald-600 text-white hover:bg-emerald-700"
              disabled={!!joiningId}
              onClick={handleConfirmMarkAsJoined}
            >
              {joiningId === joiningCandidate?.id ? (
                <Loader2 className="h-3.5 w-3.5 animate-spin" />
              ) : (
                <UserCheck className="h-3.5 w-3.5" />
              )}
              Yes, confirm
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  );
}
