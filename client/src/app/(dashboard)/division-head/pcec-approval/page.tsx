"use client";

import React, { useState, useEffect, useCallback, useRef } from "react";
import {
  CheckCircle2,
  ChevronDown,
  ChevronRight,
  Clock,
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
  reviewPcecResubmissionDivHead,
  finalApprovePcecResubmissionDivHead,
  reviewWorkOrderResubmission,
  type PcecApprovalRecord,
  type ResubmissionStatus,
} from "@/api/division-er";

const PAGE_SIZE_OPTIONS = [10, 25, 50, 100];
type TabStatus = "PENDING" | "APPROVED" | "REJECTED";

const RELATION_LABEL: Record<string, string> = {
  SPOUSE: "Spouse",
  CHILD: "Child",
  DEPENDENT: "Dependent",
};

const TABS: { label: string; value: TabStatus; color: string }[] = [
  { label: "Pending", value: "PENDING", color: "text-amber-600" },
  { label: "Approved", value: "APPROVED", color: "text-emerald-600" },
  { label: "Cancelled", value: "REJECTED", color: "text-red-600" },
];

function getRawMs(expiresAt: string) {
  return new Date(expiresAt).getTime() - Date.now();
}
function formatCountdown(ms: number) {
  if (ms <= 0) return "Expired";
  const h = Math.floor(ms / 3_600_000);
  const m = Math.floor((ms % 3_600_000) / 60_000);
  const s = Math.floor((ms % 60_000) / 1_000);
  return `${String(h).padStart(2, "0")}:${String(m).padStart(2, "0")}:${String(s).padStart(2, "0")}`;
}
function countdownColor(ms: number) {
  if (ms <= 0) return "text-red-600 font-semibold";
  if (ms < 30 * 60_000) return "text-red-500 font-semibold";
  if (ms < 60 * 60_000) return "text-amber-500 font-semibold";
  return "text-emerald-600 font-medium";
}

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
  const [expanded, setExpanded] = useState<Set<string>>(new Set());
  const [, setTick] = useState(0);
  const searchDebounceRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  const [heldTimers, setHeldTimers] = useState<Map<string, number>>(new Map());

  // Re-hydrate held timers from localStorage whenever records change
  useEffect(() => {
    if (records.length === 0) return;
    const restored = new Map<string, number>();
    records.forEach((r) => {
      if (r.status !== "PENDING") return;
      try {
        const raw = localStorage.getItem(`pcec-hold-${r.candidateId}`);
        if (raw) {
          const { frozenMs } = JSON.parse(raw) as { frozenMs: number };
          if (typeof frozenMs === "number" && frozenMs > 0) {
            restored.set(r.candidateId, frozenMs);
          }
        }
      } catch {}
    });
    setHeldTimers(restored);
  }, [records]);

  const getMsLeft = (record: PcecApprovalRecord) => {
    const frozen = heldTimers.get(record.candidateId);
    return frozen !== undefined ? frozen : getRawMs(record.expiresAt);
  };

  const handleHold = (candidateId: string, msLeft: number) => {
    const frozen = Math.max(0, msLeft);
    localStorage.setItem(
      `pcec-hold-${candidateId}`,
      JSON.stringify({ frozenMs: frozen }),
    );
    setHeldTimers((prev) => new Map(prev).set(candidateId, frozen));
  };

  const handleResume = (candidateId: string) => {
    localStorage.removeItem(`pcec-hold-${candidateId}`);
    setHeldTimers((prev) => {
      const next = new Map(prev);
      next.delete(candidateId);
      return next;
    });
  };

  const [approvingId, setApprovingId] = useState<string | null>(null);
  const [rejectTarget, setCancelTarget] = useState<PcecApprovalRecord | null>(
    null,
  );
  const [rejectNotes, setCancelNotes] = useState("");
  const [rejecting, setCanceling] = useState(false);

  // Resubmission Review state (Division Head)
  const [reviewTarget, setReviewTarget] = useState<PcecApprovalRecord | null>(null);
  const [reviewAction, setReviewAction] = useState<"APPROVE" | "REJECT">("APPROVE");
  const [reviewNotes, setReviewNotes] = useState("");
  const [submittingReview, setSubmittingReview] = useState(false);

  // Final Approval state
  const [finalApproveTarget, setFinalApproveTarget] = useState<PcecApprovalRecord | null>(null);
  const [finalApproveNotes, setFinalApproveNotes] = useState("");
  const [submittingFinalApprove, setSubmittingFinalApprove] = useState(false);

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
  }, [activeTab, page, limit, fetchRecords]);

  useEffect(() => {
    refreshCounts();
  }, [refreshCounts]);

  useEffect(() => {
    if (activeTab !== "PENDING") return;
    const id = setInterval(() => setTick((n) => n + 1), 1000);
    return () => clearInterval(id);
  }, [activeTab]);

  const handleTabChange = (tab: TabStatus) => {
    setActiveTab(tab);
    setSearch("");
    setPage(1);
    setExpanded(new Set());
    setHeldTimers(new Map());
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
  const filtered = records;

  const toggleExpand = (id: string) =>
    setExpanded((prev) => {
      const next = new Set(prev);
      next.has(id) ? next.delete(id) : next.add(id);
      return next;
    });

  const handleApprove = async (candidateId: string) => {
    setApprovingId(candidateId);
    try {
      await approvePcecCoverLetter(candidateId);
      localStorage.removeItem(`pcec-hold-${candidateId}`);
      toast.success("PCEC cover letter approved");
      await fetchRecords(activeTab, page, limit, search);
      await refreshCounts();
    } catch (err: unknown) {
      toast.error(err instanceof Error ? err.message : "Failed to approve");
    } finally {
      setApprovingId(null);
    }
  };

  const handleCancelConfirm = async () => {
    if (!rejectTarget) return;
    setCanceling(true);
    try {
      await rejectPcecCoverLetter(
        rejectTarget.candidateId,
        rejectNotes || undefined,
      );
      localStorage.removeItem(`pcec-hold-${rejectTarget.candidateId}`);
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

  const handleReviewResubmit = async () => {
    if (!reviewTarget) return;
    setSubmittingReview(true);
    try {
      await reviewPcecResubmissionDivHead(
        reviewTarget.candidateId,
        reviewAction,
        reviewNotes || undefined,
      );
      toast.success(
        reviewAction === "APPROVE"
          ? "Resubmission approved and routed to Visa Team Head"
          : "Resubmission rejected",
      );
      setReviewTarget(null);
      await fetchRecords(activeTab, page, limit, search);
      await refreshCounts();
    } catch (err: unknown) {
      toast.error(err instanceof Error ? err.message : "Failed to review resubmission");
    } finally {
      setSubmittingReview(false);
    }
  };

  const handleFinalApprove = async () => {
    if (!finalApproveTarget) return;
    setSubmittingFinalApprove(true);
    try {
      await finalApprovePcecResubmissionDivHead(
        finalApproveTarget.candidateId,
        finalApproveNotes || undefined,
      );
      toast.success("Final approval granted. DIE request letter regenerated.");
      setFinalApproveTarget(null);
      await fetchRecords(activeTab, page, limit, search);
      await refreshCounts();
    } catch (err: unknown) {
      toast.error(err instanceof Error ? err.message : "Failed to grant final approval");
    } finally {
      setSubmittingFinalApprove(false);
    }
  };

  const ResubmissionBadge = ({ status }: { status?: ResubmissionStatus }) => {
    if (!status || status === "NONE") return null;
    if (status === "PENDING_DIV_HEAD") {
      return (
        <Badge className="bg-amber-50 text-amber-700 border-amber-200 gap-1 text-xs">
          <Clock className="w-3 h-3" /> Resubmission: Pending Your Approval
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
          <RefreshCw className="w-3 h-3" /> Resubmission: Reopened (ER Updating)
        </Badge>
      );
    }
    if (status === "PENDING_FINAL_DIV_HEAD") {
      return (
        <Badge className="bg-indigo-50 text-indigo-700 border-indigo-200 gap-1 text-xs">
          <Clock className="w-3 h-3" /> Resubmission: Final Approval Needed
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
        <WoResubmissionTab role="DIVISION_HEAD" onCompleted={refreshCounts} />
      ) : (
        <>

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
                {activeTab === "PENDING" && (
                  <TableHead>
                    <div className="flex items-center gap-1">
                      <Clock className="w-3.5 h-3.5 text-gray-400" />
                      Time Remaining
                    </div>
                  </TableHead>
                )}
                {activeTab === "APPROVED" && <TableHead>Reviewed At</TableHead>}
                {activeTab === "REJECTED" && <TableHead>Notes</TableHead>}
                {activeTab !== "PENDING" && <TableHead>Status</TableHead>}
                {(activeTab === "PENDING" || activeTab === "REJECTED") && (
                  <TableHead className="text-right">Actions</TableHead>
                )}
              </TableRow>
            </TableHeader>

            <TableBody>
              {filtered.map((record, index) => {
                const serialNo = (page - 1) * limit + index + 1;
                const c = record.candidate;
                const isOpen = expanded.has(record.id);
                const depDocs = c.documents
                  .filter((d) => d.visaImmigrationId !== null)
                  .map((d) => ({
                    ...d,
                    dependent:
                      c.visaImmigration.find(
                        (vi) => vi.id === d.visaImmigrationId,
                      ) ?? null,
                  }));
                const hasDependents = depDocs.length > 0;
                const msLeft = getMsLeft(record);
                const isHeld = heldTimers.has(record.candidateId);
                const selfVi = c.visaImmigration.find(
                  (vi) =>
                    vi.relationWithCandidate === "SELF" ||
                    vi.relationWithCandidate === null,
                );
                const passportNumber = selfVi?.passportNumber ?? "—";
                const nationality = selfVi?.passportNationality ?? null;

                return (
                  <React.Fragment key={record.id}>
                    <TableRow className="hover:bg-gray-50 border-b">
                      <TableCell className="pr-0 pl-3">
                        {hasDependents && (
                          <button
                            onClick={() => toggleExpand(record.id)}
                            className="p-1 rounded hover:bg-gray-200 text-gray-500 transition"
                          >
                            {isOpen ? (
                              <ChevronDown className="w-4 h-4" />
                            ) : (
                              <ChevronRight className="w-4 h-4" />
                            )}
                          </button>
                        )}
                      </TableCell>
                      <TableCell className="text-sm text-gray-500">
                        {serialNo}
                      </TableCell>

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
                            {hasDependents && (
                              <button
                                onClick={() => toggleExpand(record.id)}
                                className="text-xs text-blue-500 hover:underline"
                              >
                                {depDocs.length} dependent
                                {depDocs.length > 1 ? "s" : ""}
                              </button>
                            )}
                            <div className="mt-1">
                              <ResubmissionBadge status={record.resubmissionStatus} />
                            </div>
                          </div>
                        </div>
                      </TableCell>

                      <TableCell className="text-sm text-gray-700 tabular-nums">
                        {passportNumber}
                      </TableCell>

                      {activeTab !== "REJECTED" && (
                        <TableCell className="text-sm text-gray-700">
                          {c.designation?.title ?? c.positionAppliedFor ?? "—"}
                        </TableCell>
                      )}

                      <TableCell className="text-sm text-gray-700">
                        <p>{record.divisionCode}</p>
                        {record.subdivisionCode && (
                          <p className="text-xs text-gray-400">
                            {record.subdivisionCode}
                          </p>
                        )}
                      </TableCell>

                      <TableCell className="text-sm text-gray-700">
                        {nationality ?? "—"}
                      </TableCell>

                      {activeTab === "PENDING" && (
                        <TableCell>
                          <div className="flex items-center gap-1.5">
                            <Clock
                              className={`w-3.5 h-3.5 ${isHeld ? "text-blue-500" : countdownColor(msLeft)}`}
                            />
                            <span
                              className={`text-sm tabular-nums ${isHeld ? "text-blue-600 font-semibold" : countdownColor(msLeft)}`}
                            >
                              {formatCountdown(msLeft)}
                            </span>
                            {isHeld && (
                              <span className="text-xs font-medium bg-blue-100 text-blue-700 border border-blue-200 rounded-full px-1.5 py-0.5">
                                Held
                              </span>
                            )}
                          </div>
                        </TableCell>
                      )}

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
                            {activeTab === "REJECTED" && c.workOrderResubmissions?.[0]?.status === "REJECTED" && (
                              <Badge className="bg-gray-100 text-gray-600 border-gray-200 text-[11px]">
                                Resubmission Rejected
                              </Badge>
                            )}
                          </div>
                        </TableCell>
                      )}

                      {(activeTab === "PENDING" || activeTab === "REJECTED") && (
                      <TableCell className="text-right">
                        {approvingId === c.id ? (
                          <div className="flex justify-end">
                            <Loader2 className="w-4 h-4 animate-spin text-gray-400" />
                          </div>
                        ) : activeTab === "REJECTED" ? (
                          c.workOrderResubmissions?.[0]?.status === "PENDING_DIV_HEAD" ? (
                            <div className="flex items-center justify-end gap-1.5">
                              <Button
                                size="sm"
                                onClick={async () => {
                                  try {
                                    await reviewWorkOrderResubmission(
                                      c.workOrderResubmissions![0].id,
                                      "APPROVE",
                                    );
                                    toast.success("Approved — sent to Visa Team Head");
                                    fetchRecords(activeTab, page, limit, search);
                                  } catch (err) {
                                    toast.error(err instanceof Error ? err.message : "Failed to approve");
                                  }
                                }}
                                className="bg-emerald-600 hover:bg-emerald-700 text-white h-7 text-xs gap-1"
                              >
                                <CheckCircle2 className="w-3.5 h-3.5" />
                                Approve
                              </Button>
                              <Button
                                size="sm"
                                variant="outline"
                                onClick={async () => {
                                  try {
                                    await reviewWorkOrderResubmission(
                                      c.workOrderResubmissions![0].id,
                                      "REJECT",
                                    );
                                    toast.success("Rejected");
                                    fetchRecords(activeTab, page, limit, search);
                                  } catch (err) {
                                    toast.error(err instanceof Error ? err.message : "Failed to reject");
                                  }
                                }}
                                className="text-red-600 border-red-200 hover:bg-red-50 h-7 text-xs gap-1"
                              >
                                <XCircle className="w-3.5 h-3.5" />
                                Reject
                              </Button>
                            </div>
                          ) : (
                            <span className="text-xs text-gray-400">—</span>
                          )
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
                            <DropdownMenuContent align="end" className="w-52">
                              {activeTab === "PENDING" && (
                                <>
                                  {isHeld ? (
                                    <DropdownMenuItem
                                      onClick={() =>
                                        handleResume(record.candidateId)
                                      }
                                      className="gap-2 text-blue-600 focus:text-blue-700"
                                    >
                                      <PlayCircle className="w-3.5 h-3.5" />
                                      Resume
                                    </DropdownMenuItem>
                                  ) : (
                                    <DropdownMenuItem
                                      onClick={() =>
                                        handleHold(record.candidateId, msLeft)
                                      }
                                      className="gap-2 text-blue-600 focus:text-blue-700"
                                    >
                                      <PauseCircle className="w-3.5 h-3.5" />
                                      Hold
                                    </DropdownMenuItem>
                                  )}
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

                              {c.workOrderResubmissions?.[0]?.status === "PENDING_DIV_HEAD" && (
                                <>
                                  <DropdownMenuItem
                                    onClick={async () => {
                                      try {
                                        await reviewWorkOrderResubmission(
                                          c.workOrderResubmissions![0].id,
                                          "APPROVE",
                                        );
                                        toast.success("Hold approved — sent to Visa Team Head");
                                        fetchRecords(activeTab, page, limit, search);
                                      } catch (err) {
                                        toast.error(err instanceof Error ? err.message : "Failed to approve");
                                      }
                                    }}
                                    className="gap-2 text-emerald-600 focus:text-emerald-700"
                                  >
                                    <CheckCircle2 className="w-3.5 h-3.5" />
                                    Approve Hold
                                  </DropdownMenuItem>
                                </>
                              )}

                              {record.resubmissionStatus === "PENDING_DIV_HEAD" && (
                                <>
                                  <DropdownMenuItem
                                    onClick={() => {
                                      setReviewTarget(record);
                                      setReviewAction("APPROVE");
                                      setReviewNotes("");
                                    }}
                                    className="gap-2 text-emerald-600 focus:text-emerald-700"
                                  >
                                    <CheckCircle2 className="w-3.5 h-3.5" />
                                    Approve Resubmission
                                  </DropdownMenuItem>
                                  <DropdownMenuItem
                                    onClick={() => {
                                      setReviewTarget(record);
                                      setReviewAction("REJECT");
                                      setReviewNotes("");
                                    }}
                                    className="gap-2 text-red-600 focus:text-red-700"
                                  >
                                    <XCircle className="w-3.5 h-3.5" />
                                    Reject Resubmission
                                  </DropdownMenuItem>
                                </>
                              )}

                              {record.resubmissionStatus === "PENDING_FINAL_DIV_HEAD" && (
                                <DropdownMenuItem
                                  onClick={() => {
                                    setFinalApproveTarget(record);
                                    setFinalApproveNotes("");
                                  }}
                                  className="gap-2 text-emerald-600 focus:text-emerald-700"
                                >
                                  <CheckCircle2 className="w-3.5 h-3.5" />
                                  Final Approve Resubmission
                                </DropdownMenuItem>
                              )}
                            </DropdownMenuContent>
                          </DropdownMenu>
                        )}
                      </TableCell>
                      )}
                    </TableRow>

                    {isOpen &&
                      depDocs.map((dep, idx) => {
                        const relation =
                          dep.dependent?.relationWithCandidate ?? "DEPENDENT";
                        const label = RELATION_LABEL[relation] ?? relation;
                        const name = dep.dependent?.passportFullName ?? label;
                        const isLast = idx === depDocs.length - 1;

                        return (
                          <TableRow
                            key={dep.id}
                            className={`bg-slate-50 ${isLast ? "border-b-2 border-b-gray-200" : ""}`}
                          >
                            <TableCell className="p-0">
                              <div className="h-full w-1 bg-amber-400 ml-3 rounded-full" />
                            </TableCell>
                            <TableCell />

                            <TableCell>
                              <div className="flex items-center gap-2 pl-8">
                                <div className="w-7 h-7 rounded-full bg-violet-100 flex items-center justify-center shrink-0">
                                  <User className="w-3.5 h-3.5 text-violet-600" />
                                </div>
                                <div>
                                  <p className="text-sm font-medium text-gray-800 leading-tight">
                                    {name}
                                  </p>
                                  <Badge
                                    variant="outline"
                                    className="text-xs mt-0.5 text-violet-600 border-violet-300"
                                  >
                                    {label}
                                  </Badge>
                                </div>
                              </div>
                            </TableCell>

                            <TableCell />
                            <TableCell />
                            <TableCell />
                            <TableCell />

                            {activeTab === "PENDING" && (
                              <TableCell>
                                <span
                                  className={`text-xs tabular-nums ${countdownColor(msLeft)}`}
                                >
                                  {formatCountdown(msLeft)}
                                </span>
                              </TableCell>
                            )}
                            {activeTab !== "PENDING" && <TableCell />}
                            {activeTab === "REJECTED" && <TableCell />}

                            <TableCell />
                          </TableRow>
                        );
                      })}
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
                setExpanded(new Set());
              }}
              onItemsPerPageChange={(l) => {
                setLimit(l);
                setPage(1);
                setExpanded(new Set());
              }}
              itemsPerPageOptions={PAGE_SIZE_OPTIONS}
              showItemsPerPage
              showInfo
            />
          </div>
        )}
      </div>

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

      {/* Division Head Review Resubmission Dialog */}
      <Dialog
        open={!!reviewTarget}
        onOpenChange={(open) => {
          if (!open && !submittingReview) setReviewTarget(null);
        }}
      >
        <DialogContent className="max-w-md">
          <DialogHeader>
            <DialogTitle
              className={`flex items-center gap-2 ${
                reviewAction === "APPROVE" ? "text-emerald-600" : "text-red-600"
              }`}
            >
              {reviewAction === "APPROVE" ? (
                <CheckCircle2 className="w-5 h-5" />
              ) : (
                <XCircle className="w-5 h-5" />
              )}
              {reviewAction === "APPROVE" ? "Approve Resubmission" : "Reject Resubmission"}
            </DialogTitle>
          </DialogHeader>

          <div className="py-2 space-y-3">
            <p className="text-sm text-gray-700">
              Candidate: <span className="font-semibold">{reviewTarget?.candidate.fullName}</span>
            </p>
            {reviewTarget?.resubmissionReason && (
              <div className="p-3 bg-gray-50 border rounded-lg text-xs space-y-1">
                <p className="font-medium text-gray-500">Resubmission Reason from ER:</p>
                <p className="text-gray-800">{reviewTarget.resubmissionReason}</p>
              </div>
            )}
            <p className="text-xs text-gray-500">
              {reviewAction === "APPROVE"
                ? "Approving this request will route it to the Visa Team Head for approval to reopen the application."
                : "Rejecting this request will mark the resubmission as rejected."}
            </p>
            <div className="space-y-1">
              <label className="text-xs font-medium text-gray-700">Review Notes (optional)</label>
              <Textarea
                placeholder="Add review notes..."
                value={reviewNotes}
                onChange={(e) => setReviewNotes(e.target.value)}
                rows={3}
                className="resize-none"
              />
            </div>
          </div>

          <DialogFooter className="gap-2">
            <Button
              variant="outline"
              onClick={() => setReviewTarget(null)}
              disabled={submittingReview}
            >
              Cancel
            </Button>
            <Button
              onClick={handleReviewResubmit}
              disabled={submittingReview}
              className={
                reviewAction === "APPROVE"
                  ? "bg-emerald-600 hover:bg-emerald-700 text-white gap-1.5"
                  : "bg-red-600 hover:bg-red-700 text-white gap-1.5"
              }
            >
              {submittingReview ? (
                <Loader2 className="w-4 h-4 animate-spin" />
              ) : reviewAction === "APPROVE" ? (
                <CheckCircle2 className="w-4 h-4" />
              ) : (
                <XCircle className="w-4 h-4" />
              )}
              Confirm {reviewAction === "APPROVE" ? "Approval" : "Rejection"}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      {/* Division Head Final Approval Dialog */}
      <Dialog
        open={!!finalApproveTarget}
        onOpenChange={(open) => {
          if (!open && !submittingFinalApprove) setFinalApproveTarget(null);
        }}
      >
        <DialogContent className="max-w-md">
          <DialogHeader>
            <DialogTitle className="flex items-center gap-2 text-emerald-600">
              <CheckCircle2 className="w-5 h-5" />
              Final Work Order Approval
            </DialogTitle>
          </DialogHeader>

          <div className="py-2 space-y-3">
            <p className="text-sm text-gray-700">
              Candidate: <span className="font-semibold">{finalApproveTarget?.candidate.fullName}</span>
            </p>
            <p className="text-xs text-gray-500">
              Granting final approval will clear all holds, mark the WO confirmation approved, and regenerate the DIE request letter with updated issue date while retaining the reference number.
            </p>
            <div className="space-y-1">
              <label className="text-xs font-medium text-gray-700">Approval Notes (optional)</label>
              <Textarea
                placeholder="Add approval notes..."
                value={finalApproveNotes}
                onChange={(e) => setFinalApproveNotes(e.target.value)}
                rows={3}
                className="resize-none"
              />
            </div>
          </div>

          <DialogFooter className="gap-2">
            <Button
              variant="outline"
              onClick={() => setFinalApproveTarget(null)}
              disabled={submittingFinalApprove}
            >
              Cancel
            </Button>
            <Button
              onClick={handleFinalApprove}
              disabled={submittingFinalApprove}
              className="bg-emerald-600 hover:bg-emerald-700 text-white gap-1.5"
            >
              {submittingFinalApprove ? (
                <Loader2 className="w-4 h-4 animate-spin" />
              ) : (
                <CheckCircle2 className="w-4 h-4" />
              )}
              Confirm Final Approval
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
        </>
      )}
    </div>
  );
}
