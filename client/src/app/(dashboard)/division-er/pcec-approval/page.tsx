"use client";

import React, { useState, useEffect, useCallback, useRef } from "react";
import {
  AlertTriangle,
  CheckCircle2,
  Clock,
  Info,
  Loader2,
  MoreVertical,
  PauseCircle,
  PlayCircle,
  RefreshCw,
  Search,
  User,
  Users,
  X,
  XCircle,
} from "lucide-react";
import toast from "react-hot-toast";

import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
  DialogFooter,
} from "@/components/ui/dialog";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import PaginationComponent from "@/components/modules/division-head/ui/PaginationComponent";
import { WoResubmissionTab } from "@/components/modules/visa/shared/ui/WoResubmissionTab";
import {
  getPcecApprovals,
  approvePcecCoverLetter,
  rejectPcecCoverLetter,
  holdPcecCoverLetter,
  resumePcecCoverLetter,
  requestPcecResubmission,
  resubmitPcecByDivisionEr,
  type PcecApprovalRecord,
  type ResubmissionStatus,
} from "@/api/division-er";

const PAGE_SIZE_OPTIONS = [10, 25, 50, 100];
type TabStatus = "PENDING" | "APPROVED" | "REJECTED";

const ENTRY_VISA_NATIONALITIES = [
  "philippine",
  "filipino",
  "bangladesh",
  "bangladeshi",
  "pakistan",
  "pakistani",
  "turkey",
  "turkish",
  "türkiye",
];

function requiresEntryVisa(nationality: string | null | undefined): boolean {
  if (!nationality) return false;
  const n = nationality.toLowerCase();
  return ENTRY_VISA_NATIONALITIES.some((kw) => n.includes(kw));
}

const TABS: { label: string; value: TabStatus; color: string }[] = [
  { label: "Pending", value: "PENDING", color: "text-amber-600" },
  { label: "Approved", value: "APPROVED", color: "text-emerald-600" },
  { label: "Cancelled", value: "REJECTED", color: "text-red-600" },
];

/* ── Countdown helpers ─────────────────────────────────────────── */
function getRawMs(expiresAt: string) {
  return new Date(expiresAt).getTime() - Date.now();
}


/* ── Main page ─────────────────────────────────────────────────── */
export default function PcecApprovalPage() {
  const [activeTab, setActiveTab] = useState<TabStatus>("PENDING");
  const [showResubmissionTab, setShowResubmissionTab] = useState(false);
  const [records, setRecords] = useState<PcecApprovalRecord[]>([]);
  const [total, setTotal] = useState(0);
  const [counts, setCounts] = useState<Record<TabStatus, number>>({
    PENDING: 0,
    APPROVED: 0,
    REJECTED: 0,
  });
  const [loading, setLoading] = useState(true);
  const [search, setSearch] = useState("");
  const [page, setPage] = useState(1);
  const [limit, setLimit] = useState(10);
  const [, setTick] = useState(0);
  const searchDebounceRef = useRef<ReturnType<typeof setTimeout> | null>(null);



  const [bannerDismissed, setBannerDismissed] = useState(false);
  const [approvingId, setApprovingId] = useState<string | null>(null);
  const [rejectTarget, setCancelTarget] = useState<PcecApprovalRecord | null>(
    null,
  );
  const [rejectNotes, setCancelNotes] = useState("");
  const [rejecting, setCanceling] = useState(false);

  // Resubmission state
  const [resubmitTarget, setResubmitTarget] = useState<PcecApprovalRecord | null>(null);
  const [resubmitReason, setResubmitReason] = useState("");
  const [isOver60Days, setIsOver60Days] = useState(false);
  const [submittingResubmit, setSubmittingResubmit] = useState(false);

  // Reopen update state
  const [reopenTarget, setReopenTarget] = useState<PcecApprovalRecord | null>(null);
  const [reopenCommencementDate, setReopenCommencementDate] = useState("");
  const [reopenNotes, setReopenNotes] = useState("");
  const [submittingReopen, setSubmittingReopen] = useState(false);

  const fetchRecords = useCallback(
    async (
      tab: TabStatus,
      currentPage: number,
      currentLimit: number,
      currentSearch: string,
    ) => {
      setLoading(true);
      try {
        const res = await getPcecApprovals(
          tab,
          currentPage,
          currentLimit,
          currentSearch,
        );
        setRecords(res.data ?? []);
        setTotal(res.total ?? 0);
      } catch {
        toast.error("Failed to load PCEC approvals");
      } finally {
        setLoading(false);
      }
    },
    [],
  );

  // Fetch all three counts (page=1, limit=1 — we only need the totals)
  const refreshCounts = useCallback(async () => {
    try {
      const [p, a, r] = await Promise.all([
        getPcecApprovals("PENDING", 1, 1),
        getPcecApprovals("APPROVED", 1, 1),
        getPcecApprovals("REJECTED", 1, 1),
      ]);
      setCounts({
        PENDING: p.total ?? 0,
        APPROVED: a.total ?? 0,
        REJECTED: r.total ?? 0,
      });
    } catch {
      // counts are cosmetic — ignore errors
    }
  }, []);

  useEffect(() => {
    fetchRecords(activeTab, page, limit, search);
  }, [activeTab, page, limit, fetchRecords]); // search changes handled via debounce below

  useEffect(() => {
    refreshCounts();
  }, [refreshCounts]);

  // Tick every second so countdown re-renders
  useEffect(() => {
    if (activeTab !== "PENDING") return;
    const id = setInterval(() => setTick((n) => n + 1), 1000);
    return () => clearInterval(id);
  }, [activeTab]);

  const handleTabChange = (tab: TabStatus) => {
    setActiveTab(tab);
    setSearch("");
    setPage(1);
  };

  const handleSearchChange = (value: string) => {
    setSearch(value);
    if (searchDebounceRef.current) clearTimeout(searchDebounceRef.current);
    searchDebounceRef.current = setTimeout(() => {
      setPage(1);
      fetchRecords(activeTab, 1, limit, value);
    }, 400);
  };

  const totalPages = Math.max(1, Math.ceil(total / limit));
  const filtered = records; // server-side filtered

  /* ── Approve ── */
  const handleApprove = async (candidateId: string) => {
    setApprovingId(candidateId);
    try {
      await approvePcecCoverLetter(candidateId);
      toast.success("PCEC cover letter approved");
      await fetchRecords(activeTab, page, limit, search);
      await refreshCounts();
    } catch (err: unknown) {
      toast.error(err instanceof Error ? err.message : "Failed to approve");
    } finally {
      setApprovingId(null);
    }
  };
/* ── hold ── */
  const handleHold = async (candidateId: string) => {
  try {
    await holdPcecCoverLetter(candidateId);

    toast.success("Candidate put on hold");

    await fetchRecords(activeTab, page, limit, search);
    await refreshCounts();
  } catch (err: unknown) {
    toast.error(err instanceof Error ? err.message : "Failed to put on hold");
  }
};
//resume
const handleResume = async (candidateId: string) => {
  try {
    await resumePcecCoverLetter(candidateId);

    toast.success("Candidate resumed");

    await fetchRecords(activeTab, page, limit, search);
    await refreshCounts();
  } catch (err: unknown) {
    toast.error(
      err instanceof Error ? err.message : "Failed to resume candidate",
    );
  }
};

  /* ── Cancel ── */
  const handleCancelConfirm = async () => {
    if (!rejectTarget) return;
    setCanceling(true);
    try {
      await rejectPcecCoverLetter(
        rejectTarget.candidateId,
        rejectNotes || undefined,
      );
      toast.success("PCEC cover letter rejected");
      setCancelTarget(null);
      await fetchRecords(activeTab, page, limit, search);
      await refreshCounts();
    } catch (err: unknown) {
      toast.error(err instanceof Error ? err.message : "Failed to reject");
    } finally {
      setCanceling(false);
    }
  };

  /* ── Resubmission handlers ── */
  const handleOpenResubmit = (record: PcecApprovalRecord) => {
    const uploadDate = new Date(record.uploadedAt);
    const diffDays = Math.floor((Date.now() - uploadDate.getTime()) / (1000 * 60 * 60 * 24));
    setIsOver60Days(diffDays > 60);
    setResubmitTarget(record);
    setResubmitReason("");
  };

  const handleConfirmResubmit = async () => {
    if (!resubmitTarget || !resubmitReason.trim()) {
      toast.error("Reason is mandatory for resubmission");
      return;
    }
    setSubmittingResubmit(true);
    try {
      await requestPcecResubmission(resubmitTarget.candidateId, resubmitReason.trim());
      toast.success("Resubmission request submitted for Division Head approval");
      setResubmitTarget(null);
      await fetchRecords(activeTab, page, limit, search);
      await refreshCounts();
    } catch (err: unknown) {
      toast.error(err instanceof Error ? err.message : "Failed to request resubmission");
    } finally {
      setSubmittingResubmit(false);
    }
  };

  const handleOpenReopen = (record: PcecApprovalRecord) => {
    setReopenTarget(record);
    setReopenCommencementDate("");
    setReopenNotes("");
  };

  const handleConfirmReopen = async () => {
    if (!reopenTarget) return;
    setSubmittingReopen(true);
    try {
      await resubmitPcecByDivisionEr(reopenTarget.candidateId, {
        commencementDate: reopenCommencementDate || undefined,
        notes: reopenNotes || undefined,
      });
      toast.success("Updated application submitted for Division Head final approval");
      setReopenTarget(null);
      await fetchRecords(activeTab, page, limit, search);
      await refreshCounts();
    } catch (err: unknown) {
      toast.error(err instanceof Error ? err.message : "Failed to resubmit application");
    } finally {
      setSubmittingReopen(false);
    }
  };

  const ResubmissionBadge = ({ status }: { status?: ResubmissionStatus }) => {
    if (!status || status === "NONE") return null;
    if (status === "PENDING_DIV_HEAD") {
      return (
        <Badge className="bg-amber-50 text-amber-700 border-amber-200 gap-1 text-xs">
          <Clock className="w-3 h-3" /> Resubmission: Pending Div Head
        </Badge>
      );
    }
    if (status === "PENDING_VISA_HEAD") {
      return (
        <Badge className="bg-purple-50 text-purple-700 border-purple-200 gap-1 text-xs">
          <Clock className="w-3 h-3" /> Resubmission: Pending Visa Head
        </Badge>
      );
    }
    if (status === "REOPENED") {
      return (
        <Badge className="bg-blue-50 text-blue-700 border-blue-200 gap-1 text-xs">
          <RefreshCw className="w-3 h-3" /> Resubmission: Reopened
        </Badge>
      );
    }
    if (status === "PENDING_FINAL_DIV_HEAD") {
      return (
        <Badge className="bg-indigo-50 text-indigo-700 border-indigo-200 gap-1 text-xs">
          <Clock className="w-3 h-3" /> Resubmission: Final Pending
        </Badge>
      );
    }
    if (status === "APPROVED") {
      return (
        <Badge className="bg-emerald-50 text-emerald-700 border-emerald-200 gap-1 text-xs">
          <CheckCircle2 className="w-3 h-3" /> Resubmission: Approved
        </Badge>
      );
    }
    if (status === "REJECTED") {
      return (
        <Badge className="bg-red-50 text-red-700 border-red-200 gap-1 text-xs">
          <XCircle className="w-3 h-3" /> Resubmission: Rejected
        </Badge>
      );
    }
    return null;
  };

  /* ── Status badge ── */
  const StatusBadge = ({ status }: { status: TabStatus }) => {
    if (status === "APPROVED")
      return (
        <Badge className="bg-emerald-100 text-emerald-700 border-emerald-200 gap-1 text-xs">
          <CheckCircle2 className="w-3 h-3" />
          Approved
        </Badge>
      );
    if (status === "REJECTED")
      return (
        <Badge className="bg-red-100 text-red-700 border-red-200 gap-1 text-xs">
          <XCircle className="w-3 h-3" />
          Canceled
        </Badge>
      );
    return (
      <Badge className="bg-amber-100 text-amber-700 border-amber-200 gap-1 text-xs">
        <Clock className="w-3 h-3" />
        Pending
      </Badge>
    );
  };

  return (
    <div className="min-h-screen bg-linear-to-b from-gray-50 to-white px-7 py-6">
      {/* Header */}
      <div className="flex items-center justify-between mb-6">
        <div className="flex items-center gap-3">
          <div className="p-2 bg-amber-100 rounded-xl">
            <Clock className="w-6 h-6 text-amber-600" />
          </div>
          <div>
            <h1 className="text-2xl font-bold text-gray-900">
              WO Confirmation for LE/EV Process
            </h1>
            <p className="text-sm text-gray-500 mt-0.5">
              Review PCEC Approvals
            </p>
          </div>
        </div>
        <Button
          variant="outline"
          size="sm"
          onClick={() => {
            fetchRecords(activeTab, page, limit, search);
            refreshCounts();
          }}
          disabled={loading}
          className="gap-2"
        >
          <RefreshCw className={`w-4 h-4 ${loading ? "animate-spin" : ""}`} />
          Refresh
        </Button>
      </div>

      {/* Special requirements banner */}
      {!bannerDismissed && (
        <div className="mb-5 rounded-xl border border-amber-200 bg-amber-50 px-4 py-3 flex gap-3">
          <Info className="w-5 h-5 text-amber-600 shrink-0 mt-0.5" />
          <div className="flex-1 text-sm text-amber-800">
            <p className="font-semibold mb-1">
              Special Requirements — LE/EV Process
            </p>
            <ul className="list-disc list-inside space-y-1 text-amber-700">
              <li>
                Applicants from{" "}
                <span className="font-medium">
                  Philippines, Bangladesh, Pakistan, or Turkey
                </span>{" "}
                must apply for an Entry Visa and obtain the stamp from the Sri
                Lankan Embassy in their home country.
              </li>
              <li>
                If the applicant is{" "}
                <span className="font-medium">currently in Sri Lanka</span>,
                inform us immediately — the LE/EV request must be placed on
                hold.
              </li>
            </ul>
          </div>
          <button
            onClick={() => setBannerDismissed(true)}
            className="text-amber-500 hover:text-amber-700 shrink-0"
          >
            <X className="w-4 h-4" />
          </button>
        </div>
      )}

      {/* Tabs */}
      <div className="flex flex-wrap gap-1 mb-5 border-b border-gray-200">
        {TABS.map((tab) => (
          <button
            key={tab.value}
            onClick={() => {
              setShowResubmissionTab(false);
              handleTabChange(tab.value);
            }}
            className={`flex items-center gap-2 px-4 py-2.5 text-sm font-medium border-b-2 transition-colors ${
              !showResubmissionTab && activeTab === tab.value
                ? `border-current ${tab.color}`
                : "border-transparent text-gray-500 hover:text-gray-700"
            }`}
          >
            {tab.label}
            <span
              className={`text-xs px-1.5 py-0.5 rounded-full font-semibold ${
                !showResubmissionTab && activeTab === tab.value
                  ? tab.value === "PENDING"
                    ? "bg-amber-100 text-amber-700"
                    : tab.value === "APPROVED"
                      ? "bg-emerald-100 text-emerald-700"
                      : "bg-red-100 text-red-700"
                  : "bg-gray-100 text-gray-500"
              }`}
            >
              {counts[tab.value]}
            </span>
          </button>
        ))}
        <button
          onClick={() => setShowResubmissionTab(true)}
          className={`flex items-center gap-2 px-4 py-2.5 text-sm font-medium border-b-2 transition-colors ${
            showResubmissionTab
              ? "border-indigo-600 text-indigo-600"
              : "border-transparent text-gray-500 hover:text-gray-700"
          }`}
        >
          <RefreshCw className="w-3.5 h-3.5" />
          Resubmission of Work Order
        </button>
      </div>

      {showResubmissionTab ? (
        <WoResubmissionTab role="DIVISION_ER" onCompleted={refreshCounts} />
      ) : (
        <>

      {/* Search */}
      <div className="relative mb-5 max-w-sm">
        <Search className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-gray-400" />
        <Input
          placeholder="Search by name, ID, division..."
          value={search}
          onChange={(e) => handleSearchChange(e.target.value)}
          className="pl-9"
        />
        {search && (
          <button
            onClick={() => handleSearchChange("")}
            className="absolute right-3 top-1/2 -translate-y-1/2 text-gray-400 hover:text-gray-600"
          >
            <X className="w-4 h-4" />
          </button>
        )}
      </div>

      {/* Table */}
      <div className="bg-white rounded-2xl border border-gray-200 shadow-sm overflow-hidden">
        {loading ? (
          <div className="flex items-center justify-center py-20 gap-2 text-gray-500">
            <Loader2 className="w-5 h-5 animate-spin" />
            <span>Loading...</span>
          </div>
        ) : filtered.length === 0 ? (
          <div className="flex flex-col items-center justify-center py-20 gap-3 text-gray-400">
            <Users className="w-10 h-10" />
            <p className="text-sm">
              No {activeTab.toLowerCase()} PCEC cover letter records found.
            </p>
          </div>
        ) : (
          <Table>
            <TableHeader>
              <TableRow className="bg-gray-50">
                <TableHead className="w-10" />
                <TableHead className="w-12">SL No</TableHead>
                <TableHead>Candidate</TableHead>
                <TableHead className="w-36">Passport Number</TableHead>
                {activeTab !== "REJECTED" && <TableHead>Applied For</TableHead>}
                <TableHead>Division / LOB</TableHead>
                <TableHead>Nationality</TableHead>
                {/* {activeTab === "PENDING" && (
                  <TableHead>
                    <div className="flex items-center gap-1">
                      <Clock className="w-3.5 h-3.5 text-gray-400" />
                      Time Remaining
                    </div>
                  </TableHead>
                )} */}
                {activeTab === "APPROVED" && <TableHead>Reviewed At</TableHead>}
                {activeTab === "REJECTED" && <TableHead>Notes</TableHead>}
                {activeTab === "PENDING" && <TableHead className="text-right">Actions</TableHead>}
                {activeTab !== "PENDING" && <TableHead>Status</TableHead>}
              </TableRow>
            </TableHeader>

            <TableBody>
              {filtered.map((record, index) => {
                const serialNo = (page - 1) * limit + index + 1;
                const c = record.candidate;
                
                const selfVi = c.visaImmigration.find(
                  (vi) =>
                    vi.relationWithCandidate === "SELF" ||
                    vi.relationWithCandidate === null,
                );
                const passportNumber = selfVi?.passportNumber ?? "—";
                const nationality = selfVi?.passportNationality ?? null;
                const isEntryVisa = requiresEntryVisa(nationality);

                return (
                  <React.Fragment key={record.id}>
                    <TableRow
                      className={`border-b hover:bg-gray-50 ${
                        record.isHold ? "bg-blue-50" : ""
                      }`}
                    >
                      <TableCell className="pr-0 pl-3" />
                      <TableCell className="text-sm text-gray-500">
                        {serialNo}
                      </TableCell>

                      {/* name */}
                      <TableCell>
                        <div className="flex items-center gap-2">
                          <div className="w-8 h-8 rounded-full bg-amber-100 flex items-center justify-center shrink-0">
                            <User className="w-4 h-4 text-amber-600" />
                          </div>
                          <div>
                            <p className="font-semibold text-gray-900 text-sm leading-tight">
                              {c.fullName}
                            </p>
                            <p className="text-xs text-gray-400">
                              {c.employeeId ?? c.employeeNo ?? "—"}
                            </p>

                            {record.isHold && (
                              <div className="flex flex-wrap gap-1 mt-1">
                                <Badge className="bg-blue-100 text-blue-700 border-blue-200 text-[10px]">
                                  <PauseCircle className="mr-1 h-3 w-3" />
                                  On Hold
                                </Badge>
                                {c.workOrderResubmissions?.[0]?.status === "PENDING_DIV_HEAD" && (
                                  <Badge className="bg-amber-50 text-amber-700 border-amber-200 text-[10px]">
                                    Approval Pending Div Head
                                  </Badge>
                                )}
                                {c.workOrderResubmissions?.[0]?.status === "PENDING_VISA_HEAD" && (
                                  <Badge className="bg-purple-50 text-purple-700 border-purple-200 text-[10px]">
                                    Approval Pending Visa Head
                                  </Badge>
                                )}
                              </div>
                            )}
                            <div className="mt-1">
                              <ResubmissionBadge status={record.resubmissionStatus} />
                            </div>
                          </div>
                        </div>
                      </TableCell>

                      {/* passport number */}
                      <TableCell className="text-sm text-gray-700 tabular-nums">
                        {passportNumber}
                      </TableCell>

                      {/* designation */}
                      {activeTab !== "REJECTED" && (
                        <TableCell className="text-sm text-gray-700">
                          {c.designation?.title ?? c.positionAppliedFor ?? "—"}
                        </TableCell>
                      )}

                      {/* division */}
                      <TableCell className="text-sm text-gray-700">
                        <p>{record.divisionCode}</p>
                        {record.subdivisionCode && (
                          <p className="text-xs text-gray-400">
                            {record.subdivisionCode}
                          </p>
                        )}
                      </TableCell>

                      {/* nationality */}
                      <TableCell className="text-sm">
                        <div className="flex flex-col gap-1">
                          <span className="text-gray-700">
                            {nationality ?? "—"}
                          </span>
                          {isEntryVisa && (
                            <span className="inline-flex items-center gap-1 text-xs font-medium text-orange-700 bg-orange-100 border border-orange-200 rounded-full px-2 py-0.5 w-fit">
                              <AlertTriangle className="w-3 h-3" />
                              Entry Visa Required
                            </span>
                          )}
                        </div>
                      </TableCell>

                      {/* countdown (PENDING only) */}
                      {/* {activeTab === "PENDING" && (
                        <TableCell>
                          <div className="flex items-center gap-1.5">
                           
                          </div>
                        </TableCell>
                      )} */}

                      {/* reviewed at (APPROVED only) */}
                      {activeTab === "APPROVED" && (
                        <TableCell className="text-sm text-gray-600">
                          {record.reviewedAt
                            ? new Date(record.reviewedAt).toLocaleString(
                                undefined,
                                {
                                  day: "numeric",
                                  month: "short",
                                  year: "numeric",
                                  hour: "2-digit",
                                  minute: "2-digit",
                                },
                              )
                            : "—"}
                        </TableCell>
                      )}

                      {/* rejection notes */}
                      {activeTab === "REJECTED" && (
                        <TableCell className="text-sm text-gray-500 max-w-[180px]">
                          <p
                            className="truncate"
                            title={record.notes ?? undefined}
                          >
                            {record.notes ?? (
                              <span className="text-gray-300 italic">—</span>
                            )}
                          </p>
                        </TableCell>
                      )}

                      {/* actions */}
                      {activeTab === "PENDING" && (
                      <TableCell className="text-right">
                        {approvingId === c.id ? (
                          <div className="flex justify-end">
                            <Loader2 className="w-4 h-4 animate-spin text-gray-400" />
                          </div>
                        ) : (
                          <DropdownMenu>
                            <DropdownMenuTrigger asChild>
                              <Button
                                size="icon"
                                variant="ghost"
                                disabled={!!rejectTarget}
                                className="h-8 w-8 text-gray-500 hover:bg-gray-100"
                              >
                                <MoreVertical className="w-4 h-4" />
                              </Button>
                            </DropdownMenuTrigger>
                            <DropdownMenuContent align="end" className="w-48">
                              {activeTab === "PENDING" && (
                                <>
                                  {record.isHold ? (
                                    <>
                                      <DropdownMenuItem
                                        onClick={() =>
                                          handleResume(record.candidateId)
                                        }
                                        className="gap-2 text-emerald-600"
                                      >
                                        <PlayCircle className="w-3.5 h-3.5" />
                                        Resume
                                      </DropdownMenuItem>
                                    </>
                                  ) : (
                                    <>
                                      <DropdownMenuItem
                                        onClick={() =>
                                          handleHold(record.candidateId)
                                        }
                                        className="gap-2 text-blue-600"
                                      >
                                        <PauseCircle className="w-3.5 h-3.5" />
                                        Hold
                                      </DropdownMenuItem>
                                      <DropdownMenuItem
                                        onClick={() => handleApprove(c.id)}
                                        className="gap-2 text-emerald-600 focus:text-emerald-700"
                                      >
                                        <CheckCircle2 className="w-3.5 h-3.5" />
                                        Approve
                                      </DropdownMenuItem>
                                      <DropdownMenuItem
                                        onClick={() => {
                                          setCancelTarget(record);
                                          setCancelNotes("");
                                        }}
                                        className="gap-2 text-red-600 focus:text-red-700"
                                      >
                                        <XCircle className="w-3.5 h-3.5" />
                                        Cancel
                                      </DropdownMenuItem>
                                    </>
                                  )}
                                </>
                              )}
                            </DropdownMenuContent>
                          </DropdownMenu>
                        )}
                      </TableCell>
                      )}
                      {/* status badge (APPROVED / REJECTED) */}
                      {activeTab !== "PENDING" && (
                        <TableCell>
                          <div className="flex flex-col gap-1 items-start">
                            <StatusBadge status={activeTab} />
                            {activeTab === "REJECTED" && c.workOrderResubmissions?.[0]?.status === "PENDING_DIV_HEAD" && (
                              <Badge className="bg-amber-50 text-amber-700 border-amber-200 text-[11px]">
                                Approval Pending Div Head
                              </Badge>
                            )}
                            {activeTab === "REJECTED" && c.workOrderResubmissions?.[0]?.status === "PENDING_VISA_HEAD" && (
                              <Badge className="bg-purple-50 text-purple-700 border-purple-200 text-[11px]">
                                Approval Pending Visa Head
                              </Badge>
                            )}
                            {activeTab === "REJECTED" && c.workOrderResubmissions?.[0]?.status === "READY_FOR_RESUBMISSION" && (
                              <Badge className="bg-blue-50 text-blue-700 border-blue-200 text-[11px]">
                                Ready in Resubmission Tab
                              </Badge>
                            )}
                          </div>
                        </TableCell>
                      )}
                    </TableRow>
                  </React.Fragment>
                );
              })}
            </TableBody>
          </Table>
        )}
        {!loading && total > 0 && (
          <div className="border-t border-gray-100">
            <PaginationComponent
              currentPage={page}
              totalPages={totalPages}
              itemsPerPage={limit}
              totalItems={total}
              onPageChange={(p) => {
                setPage(p);
              }}
              onItemsPerPageChange={(l) => {
                setLimit(l);
                setPage(1);
              }}
              itemsPerPageOptions={PAGE_SIZE_OPTIONS}
              showItemsPerPage
              showInfo
            />
          </div>
        )}
      </div>

      {/* Cancel dialog */}
      <Dialog
        open={!!rejectTarget}
        onOpenChange={(open) => {
          if (!open && !rejecting) setCancelTarget(null);
        }}
      >
        <DialogContent className="max-w-md">
          <DialogHeader>
            <DialogTitle className="flex items-center gap-2 text-red-600">
              <XCircle className="w-5 h-5" />
              Cancel PCEC Cover Letter
            </DialogTitle>
          </DialogHeader>
          <div className="py-2">
            <p className="text-sm text-gray-600 mb-1">
              Canceling cover letter for{" "}
              <span className="font-semibold text-gray-900">
                {rejectTarget?.candidate.fullName}
              </span>
              .
            </p>
            <p className="text-xs text-gray-400 mb-3">
              The candidate will need to re-upload. You can optionally provide a
              reason.
            </p>
            <Textarea
              placeholder="Cancellation reason (optional)"
              value={rejectNotes}
              onChange={(e) => setCancelNotes(e.target.value)}
              rows={3}
              className="resize-none"
            />
          </div>
          <DialogFooter className="gap-2">
            <Button
              variant="outline"
              onClick={() => setCancelTarget(null)}
              disabled={rejecting}
            >
              Cancel
            </Button>
            <Button
              onClick={handleCancelConfirm}
              disabled={rejecting}
              className="bg-red-600 hover:bg-red-700 text-white gap-1.5"
            >
              {rejecting ? (
                <Loader2 className="w-4 h-4 animate-spin" />
              ) : (
                <XCircle className="w-4 h-4" />
              )}
              Confirm Cancel
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      {/* Resubmission Request Dialog */}
      <Dialog
        open={!!resubmitTarget}
        onOpenChange={(open) => {
          if (!open && !submittingResubmit) setResubmitTarget(null);
        }}
      >
        <DialogContent className="max-w-lg">
          <DialogHeader>
            <DialogTitle className="flex items-center gap-2 text-amber-600">
              <RefreshCw className="w-5 h-5" />
              Request WO Confirmation Resubmission
            </DialogTitle>
          </DialogHeader>

          <div className="py-2 space-y-3">
            <p className="text-sm text-gray-700">
              Candidate: <span className="font-semibold">{resubmitTarget?.candidate.fullName}</span>
            </p>

            {isOver60Days ? (
              <div className="p-3 bg-red-50 border border-red-200 rounded-xl space-y-2 text-red-800 text-xs">
                <div className="flex items-center gap-2 font-semibold text-red-900">
                  <AlertTriangle className="w-4 h-4 text-red-600" />
                  60-Day Limit Exceeded
                </div>
                <p>
                  Resubmission requests can only be initiated within 60 days from the date of receiving the PCEC Cover Letter upload request.
                  Because more than 60 days have passed, this application must be treated as a reapplication under Scenario 03.
                </p>
                <div className="pt-2">
                  <Button
                    size="sm"
                    className="bg-red-600 hover:bg-red-700 text-white w-full"
                    onClick={() => {
                      window.location.href = "/division-er/le-reapply";
                    }}
                  >
                    Proceed to Scenario 03 (LE Reapply)
                  </Button>
                </div>
              </div>
            ) : (
              <>
                <div className="p-3 bg-amber-50 border border-amber-200 rounded-xl text-amber-800 text-xs space-y-1">
                  <div className="flex items-center gap-1.5 font-semibold text-amber-900">
                    <Info className="w-4 h-4 text-amber-600" />
                    Important Notice
                  </div>
                  <p>
                    "The visa duration will be granted based on the contract duration. This requirement needs to be verified against the agreement between the Division and Port City BPO."
                  </p>
                </div>

                <div className="space-y-1">
                  <label className="text-xs font-medium text-gray-700">
                    Reason for Resubmission <span className="text-red-500">*</span>
                  </label>
                  <Textarea
                    placeholder="Enter reason for requesting resubmission..."
                    value={resubmitReason}
                    onChange={(e) => setResubmitReason(e.target.value)}
                    rows={3}
                    className="resize-none"
                  />
                </div>
              </>
            )}
          </div>

          <DialogFooter className="gap-2">
            <Button
              variant="outline"
              onClick={() => setResubmitTarget(null)}
              disabled={submittingResubmit}
            >
              Cancel
            </Button>
            {!isOver60Days && (
              <Button
                onClick={handleConfirmResubmit}
                disabled={submittingResubmit || !resubmitReason.trim()}
                className="bg-amber-600 hover:bg-amber-700 text-white gap-1.5"
              >
                {submittingResubmit ? (
                  <Loader2 className="w-4 h-4 animate-spin" />
                ) : (
                  <RefreshCw className="w-4 h-4" />
                )}
                Submit Request
              </Button>
            )}
          </DialogFooter>
        </DialogContent>
      </Dialog>

      {/* Reopen Update & Resubmit Dialog */}
      <Dialog
        open={!!reopenTarget}
        onOpenChange={(open) => {
          if (!open && !submittingReopen) setReopenTarget(null);
        }}
      >
        <DialogContent className="max-w-md">
          <DialogHeader>
            <DialogTitle className="flex items-center gap-2 text-blue-600">
              <RefreshCw className="w-5 h-5" />
              Update & Resubmit Application
            </DialogTitle>
          </DialogHeader>

          <div className="py-2 space-y-3">
            <p className="text-sm text-gray-700">
              Update information for <span className="font-semibold">{reopenTarget?.candidate.fullName}</span> and resubmit for Division Head approval.
            </p>

            <div className="space-y-1">
              <label className="text-xs font-medium text-gray-700">
                New Expected Commencement Date (optional)
              </label>
              <Input
                type="date"
                value={reopenCommencementDate}
                onChange={(e) => setReopenCommencementDate(e.target.value)}
              />
            </div>

            <div className="space-y-1">
              <label className="text-xs font-medium text-gray-700">
                Resubmission Notes (optional)
              </label>
              <Textarea
                placeholder="Add any notes or details about the updates..."
                value={reopenNotes}
                onChange={(e) => setReopenNotes(e.target.value)}
                rows={3}
                className="resize-none"
              />
            </div>
          </div>

          <DialogFooter className="gap-2">
            <Button
              variant="outline"
              onClick={() => setReopenTarget(null)}
              disabled={submittingReopen}
            >
              Cancel
            </Button>
            <Button
              onClick={handleConfirmReopen}
              disabled={submittingReopen}
              className="bg-blue-600 hover:bg-blue-700 text-white gap-1.5"
            >
              {submittingReopen ? (
                <Loader2 className="w-4 h-4 animate-spin" />
              ) : (
                <CheckCircle2 className="w-4 h-4" />
              )}
              Submit for Approval
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
        </>
      )}
    </div>
  );
}
