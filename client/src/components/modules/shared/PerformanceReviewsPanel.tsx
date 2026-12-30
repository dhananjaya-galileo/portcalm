"use client";

import { useCallback, useEffect, useState } from "react";
import {
  getHrisPendingReviews,
  getHrisApprovedReviews,
  divisionApproveReview,
  requestPerformanceCorrection,
  getPerformanceReviewCancelWithdrawals,
  approvePerformanceReviewCancelWithdraw,
  rejectPerformanceReviewCancelWithdraw,
  requestPerformanceReviewCancelWithdraw,
  type ReviewsPagination,
} from "@/api/hris";
import { CancelWithdrawDialog } from "@/components/modules/shared/CancelWithdrawDialog";
import {
  FileCheck,
  CheckCircle,
  Loader2,
  Clock,
  User,
  Star,
  Search,
  Filter,
  X,
  Eye,
  Mail,
  IdCard,
  FileText,
  AlertCircle,
  DollarSign,
  Award,
  Calendar,
  Ban,
  XCircle,
} from "lucide-react";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { Input } from "@/components/ui/input";
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
  DialogFooter,
} from "@/components/ui/dialog";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import PaginationComponent from "@/components/modules/division-head/ui/PaginationComponent";
import toast from "react-hot-toast";

const formatStatus = (status?: string) =>
  status
    ? status
        .toLowerCase()
        .split("_")
        .map((w) => w.charAt(0).toUpperCase() + w.slice(1))
        .join(" ")
    : "—";

const TERMINAL_REVIEW_STATUSES = ["APPROVED_BY_DIVISION", "REJECTED", "CANCELLED"];

const CANCEL_WITHDRAW_ROLE_LABELS: Record<string, string> = {
  EMPLOYEE: "Supervisor/Employee",
  DIVISION_HEAD: "Division Head",
  HR_OPS: "HR Ops",
  HR_MANAGER: "HR Manager",
  HRBP: "HRBP",
  HRBP_HEAD: "HRBP Head",
};

function ReviewsTable({
  data,
  loading,
  canApprove,
  canRequestCancelWithdraw,
  approvingId,
  onApprove,
  onRequestCorrection,
  showApprove = false,
  onViewDetails,
  onCancelWithdraw,
}: {
  data: unknown[];
  loading: boolean;
  canApprove: boolean;
  canRequestCancelWithdraw: boolean;
  approvingId: string | null;
  onApprove: (id: string) => void;
  onRequestCorrection: (id: string) => void;
  showApprove?: boolean;
  onViewDetails?: (item: any) => void;
  onCancelWithdraw?: (item: any) => void;
}) {
  if (loading) {
    return (
      <div className="py-10 flex flex-col items-center gap-3 text-gray-400">
        <Loader2 className="h-8 w-8 animate-spin" />
        <span>Loading reviews...</span>
      </div>
    );
  }
  if (data.length === 0) {
    return (
      <div className="py-10 text-center text-gray-500">
        <FileCheck className="h-12 w-12 mx-auto text-gray-300 mb-3" />
        <p className="font-medium">No reviews found</p>
        <p className="text-sm mt-1 text-gray-400">
          {showApprove
            ? "Performance reviews awaiting approval will appear here."
            : "Approved reviews will appear here."}
        </p>
      </div>
    );
  }
  return (
    <div className="overflow-x-auto">
      <table className="w-full text-sm">
        <thead className="bg-slate-50/80 text-slate-500">
          <tr>
            <th className="px-5 py-3 text-left font-medium">Employee</th>
            <th className="px-5 py-3 text-left font-medium">Rating</th>
            <th className="px-5 py-3 text-left font-medium">Review Type</th>
            <th className="px-5 py-3 text-left font-medium">Outcome</th>
            <th className="px-5 py-3 text-right font-medium">Actions</th>
          </tr>
        </thead>
        <tbody>
          {data.map((item: any, i: number) => (
            <tr
              key={item?.id ?? i}
              className={`border-t border-gray-100 hover:bg-slate-50/40 transition-colors ${onViewDetails ? "cursor-pointer" : ""}`}
              onClick={() => onViewDetails?.(item)}
            >
              <td className="px-5 py-3.5">
                <div className="flex items-center gap-2.5">
                  <span className="flex h-8 w-8 items-center justify-center rounded-full bg-indigo-100 text-indigo-700 font-bold text-xs flex-shrink-0">
                    {item?.employee?.fullName?.charAt(0) ?? "?"}
                  </span>
                  <div>
                    <p className="font-medium text-gray-900">
                      {item?.employee?.fullName ?? item?.employeeId ?? "—"}
                    </p>
                    <p className="text-xs text-gray-400 font-mono">
                      {item?.employee?.employeeNo ?? "—"}
                    </p>
                  </div>
                </div>
              </td>
              <td className="px-5 py-3.5">
                <span className="inline-flex items-center gap-1 text-amber-600">
                  <Star className="h-3.5 w-3.5 fill-amber-400" />
                  {item?.rating ?? "—"}
                </span>
              </td>
              <td className="px-5 py-3.5">
                <Badge className={`text-[10px] font-semibold px-2 py-0.5 border ${item?.type === 'ADHOC'
                    ? 'bg-amber-50 text-amber-700 border-amber-200'
                    : item?.type === 'PROBATION'
                      ? 'bg-indigo-50 text-indigo-700 border-indigo-200'
                      : 'bg-slate-50 text-slate-700 border-slate-200'
                  }`}>
                  {item?.type === 'PROBATION' ? 'Probation' :
                    item?.type === 'ADHOC' ? 'Ad-hoc' :
                      item?.type === 'CONTRACT_RENEWAL' ? 'Renewal' :
                        item?.type === 'ANNUAL_PERFORMANCE' ? 'Annual' : 'Normal'}
                </Badge>
              </td>
              <td className="px-5 py-3.5">
                <Badge
                  className={`text-[10px] font-bold tracking-wide px-2 py-0.5 border ${
                    item?.type === "CONTRACT_RENEWAL"
                      ? ["RENEW", "RENEW_WITH_CHANGES"].includes(item?.evaluationData?.outcome?.contractAction)
                        ? "bg-emerald-50 text-emerald-700 border-emerald-200"
                        : ["EXTEND"].includes(item?.evaluationData?.outcome?.contractAction)
                        ? "bg-amber-50 text-amber-700 border-amber-200"
                        : "bg-rose-50 text-rose-700 border-rose-200"
                      : item?.evaluationData?.outcome?.probationStatus === "CONFIRMED"
                      ? "bg-emerald-50 text-emerald-700 border-emerald-200"
                      : item?.evaluationData?.outcome?.probationStatus === "EXTENDED"
                      ? "bg-amber-50 text-amber-700 border-amber-200"
                      : "bg-slate-50 text-slate-500 border-slate-200"
                  }`}
                >
                    {item?.type === "CONTRACT_RENEWAL"
                      ? formatStatus(item?.evaluationData?.outcome?.contractAction)
                      : formatStatus(item?.evaluationData?.outcome?.probationStatus)}
                </Badge>
              </td>
              <td className="px-5 py-3.5">
                <div className="flex items-center justify-end gap-2">
                  <Button
                    size="sm"
                    variant="ghost"
                    className="h-8 w-8 p-0 text-slate-400 hover:text-indigo-600 hover:bg-indigo-50 rounded-full"
                    onClick={(e) => {
                      e.stopPropagation();
                      onViewDetails?.(item);
                    }}
                    title="View details"
                  >
                    <Eye className="h-4 w-4" />
                  </Button>
                  {showApprove &&
                    canApprove &&
                    item?.status === "PENDING_DIVISION_APPROVAL" && (
                      <>
                        <Button
                          size="sm"
                          variant="outline"
                          onClick={(e) => {
                            e.stopPropagation();
                            onRequestCorrection(item.id);
                          }}
                          className="h-8 gap-1 text-amber-700 border-amber-200 hover:bg-amber-50 text-xs px-3 rounded-lg"
                        >
                          <AlertCircle className="h-3.5 w-3.5" />
                          Correction
                        </Button>
                        <Button
                          size="sm"
                          onClick={(e) => {
                            e.stopPropagation();
                            onApprove(item.id);
                          }}
                          disabled={approvingId === item.id}
                          className="h-8 gap-1 bg-emerald-600 hover:bg-emerald-700 text-white text-xs px-3 rounded-lg"
                        >
                          {approvingId === item.id ? (
                            <Loader2 className="h-3.5 w-3.5 animate-spin" />
                          ) : (
                            <>
                              <CheckCircle className="h-3.5 w-3.5" />
                              Approve
                            </>
                          )}
                        </Button>
                      </>
                    )}
                  {canRequestCancelWithdraw &&
                    onCancelWithdraw &&
                    !TERMINAL_REVIEW_STATUSES.includes(item?.status) &&
                    item?.cancelWithdrawStatus !== "PENDING_APPROVAL" && (
                      <Button
                        size="sm"
                        variant="outline"
                        onClick={(e) => {
                          e.stopPropagation();
                          onCancelWithdraw(item);
                        }}
                        className="h-8 gap-1 text-slate-600 border-slate-200 hover:bg-slate-50 text-xs px-3 rounded-lg"
                        title="Cancel or withdraw this review"
                      >
                        <Ban className="h-3.5 w-3.5" />
                        Cancel / Withdraw
                      </Button>
                    )}
                </div>
              </td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}

const formatDate = (date: string | null | undefined) => {
  if (!date) return "—";
  try {
    return new Date(date).toLocaleDateString("en-US", {
      year: "numeric",
      month: "long",
      day: "numeric",
    });
  } catch (e) {
    return "—";
  }
};

export function PerformanceReviewsPanel({
  canApprove,
  canRequestCancelWithdraw = canApprove,
  roleLabel,
}: {
  /** Whether the current viewer can approve/correct reviews and decide pending cancel-withdraw requests. */
  canApprove: boolean;
  /** Whether the current viewer can raise a cancel/withdraw request (on behalf of a review). Defaults to canApprove. */
  canRequestCancelWithdraw?: boolean;
  /** Header badge text, e.g. "Division Head", "HRBP", "HRBP Head". */
  roleLabel: string;
}) {
  const [pendingData, setPendingData] = useState<unknown[]>([]);
  const [approvedData, setApprovedData] = useState<unknown[]>([]);
  const [pendingPagination, setPendingPagination] =
    useState<ReviewsPagination | null>(null);
  const [approvedPagination, setApprovedPagination] =
    useState<ReviewsPagination | null>(null);
  const [pendingLoading, setPendingLoading] = useState(true);
  const [approvedLoading, setApprovedLoading] = useState(false);
  const [activeTab, setActiveTab] = useState("pending");
  const [approvingId, setApprovingId] = useState<string | null>(null);
  const [correctionId, setCorrectionId] = useState<string | null>(null);
  const [correctionComment, setCorrectionComment] = useState("");
  const [submittingCorrection, setSubmittingCorrection] = useState(false);

  // Search & filters (shared across tabs, per-tab would require separate state)
  const [search, setSearch] = useState("");
  const [ratingFilter, setRatingFilter] = useState<string>("all");
  const [periodFilter, setPeriodFilter] = useState("");
  const [pendingPage, setPendingPage] = useState(1);
  const [approvedPage, setApprovedPage] = useState(1);
  const [limit, setLimit] = useState(10);
  const [selectedReview, setSelectedReview] = useState<any | null>(null);
  const [detailOpen, setDetailOpen] = useState(false);

  // Cancel/withdraw — pending + decided, paginated server-side
  const [cwData, setCwData] = useState<any[]>([]);
  const [cwTotal, setCwTotal] = useState(0);
  const [cwTotalPages, setCwTotalPages] = useState(1);
  const [cwPage, setCwPage] = useState(1);
  const [cwPageSize, setCwPageSize] = useState(10);
  const [cwLoading, setCwLoading] = useState(true);

  // Cancel/withdraw on behalf
  const [cwTarget, setCwTarget] = useState<any>(null);
  const [cwOpen, setCwOpen] = useState(false);
  const [cwSubmitting, setCwSubmitting] = useState(false);

  // Approve/reject a pending cancel/withdraw request
  const [cwDecision, setCwDecision] = useState<{ item: any; type: "APPROVE" | "REJECT" } | null>(null);
  const [cwDecisionComment, setCwDecisionComment] = useState("");
  const [cwDecisionSubmitting, setCwDecisionSubmitting] = useState(false);

  const buildParams = useCallback(
    (page: number) => ({
      page,
      limit,
      search: search.trim() || undefined,
      rating: ratingFilter !== "all" ? Number(ratingFilter) : undefined,
      reviewPeriod: periodFilter.trim() || undefined,
    }),
    [limit, search, ratingFilter, periodFilter],
  );

  const fetchPending = useCallback(
    async (page: number) => {
      setPendingLoading(true);
      try {
        const res = await getHrisPendingReviews(buildParams(page));
        if (res?.success && res?.data) {
          setPendingData(Array.isArray(res.data) ? res.data : []);
          setPendingPagination(res.pagination ?? null);
        } else {
          setPendingData([]);
          setPendingPagination(null);
        }
      } catch (err) {
        console.error(err);
        setPendingData([]);
        setPendingPagination(null);
      } finally {
        setPendingLoading(false);
      }
    },
    [buildParams],
  );

  const fetchApproved = useCallback(
    async (page: number) => {
      setApprovedLoading(true);
      try {
        const res = await getHrisApprovedReviews(buildParams(page));
        if (res?.success && res?.data) {
          setApprovedData(Array.isArray(res.data) ? res.data : []);
          setApprovedPagination(res.pagination ?? null);
        } else {
          setApprovedData([]);
          setApprovedPagination(null);
        }
      } catch (err) {
        console.error(err);
        setApprovedData([]);
        setApprovedPagination(null);
      } finally {
        setApprovedLoading(false);
      }
    },
    [buildParams],
  );

  const fetchCancelWithdrawals = useCallback(
    async (page: number) => {
      setCwLoading(true);
      try {
        const res = await getPerformanceReviewCancelWithdrawals({
          page,
          limit: cwPageSize,
          search: search.trim() || undefined,
        });
        setCwData(Array.isArray(res?.data) ? res.data : []);
        setCwTotal(res?.pagination?.total ?? 0);
        setCwTotalPages(res?.pagination?.totalPages ?? 1);
      } catch (err) {
        console.error(err);
        setCwData([]);
        setCwTotal(0);
        setCwTotalPages(1);
      } finally {
        setCwLoading(false);
      }
    },
    [cwPageSize, search],
  );

  // Reset to page 1 when filters change (fetch effect will run after page updates)
  useEffect(() => {
    setPendingPage(1);
    setApprovedPage(1);
    setCwPage(1);
  }, [search, ratingFilter, periodFilter, limit]);

  // Fetch both pending and approved on load and when filters/pages change so summary
  // cards and tab labels show correct counts without having to click a tab first.
  useEffect(() => {
    fetchPending(pendingPage);
    fetchApproved(approvedPage);
  }, [pendingPage, approvedPage, fetchPending, fetchApproved]);

  useEffect(() => {
    fetchCancelWithdrawals(cwPage);
  }, [cwPage, fetchCancelWithdrawals]);

  const handleApprove = async (reviewId: string) => {
    setApprovingId(reviewId);
    try {
      const res = await divisionApproveReview(reviewId);

      if (res?.success) {
        toast.success("Review approved");
        setDetailOpen(false);
        fetchPending(pendingPage);
        fetchApproved(approvedPage);
        setActiveTab("approved");
      } else {
        toast.error(res?.message ?? "Failed to approve");
      }
    } catch (err: any) {
      toast.error(err?.message ?? "Failed to approve");
    } finally {
      setApprovingId(null);
    }
  };

  const handleOpenCorrection = (id: string) => {
    setDetailOpen(false);
    setCorrectionId(id);
    setCorrectionComment("");
  };

  const handleSubmitCorrection = async () => {
    if (!correctionId) return;
    if (!correctionComment.trim()) {
      toast.error("Please provide a comment for the correction");
      return;
    }

    setSubmittingCorrection(true);
    try {
      const res = await requestPerformanceCorrection(
        correctionId,
        correctionComment,
      );
      if (res?.success) {
        toast.success("Correction requested successfully");
        setCorrectionId(null);
        fetchPending(pendingPage);
      } else {
        toast.error(res?.message ?? "Failed to request correction");
      }
    } catch (err: any) {
      toast.error(err?.message ?? "Failed to request correction");
    } finally {
      setSubmittingCorrection(false);
    }
  };

  const openCancelWithdraw = (item: any) => {
    setCwTarget(item);
    setCwOpen(true);
  };

  const handleCancelWithdraw = async (type: "CANCEL" | "WITHDRAW", reason: string) => {
    if (!cwTarget) return;
    setCwSubmitting(true);
    try {
      const res = await requestPerformanceReviewCancelWithdraw(cwTarget.id, reason, type);
      if ((res as any)?.success) {
        toast.success(`Review ${type === "WITHDRAW" ? "withdrawn" : "cancelled"}.`);
        setCwOpen(false);
        fetchPending(pendingPage);
        fetchApproved(approvedPage);
        fetchCancelWithdrawals(cwPage);
      } else {
        toast.error((res as any)?.message ?? "Failed to submit request");
      }
    } catch (err: any) {
      toast.error(err?.message ?? "Failed to submit request");
    } finally {
      setCwSubmitting(false);
    }
  };

  const openCwDecision = (item: any, type: "APPROVE" | "REJECT") => {
    setCwDecision({ item, type });
    setCwDecisionComment("");
  };

  const handleCwDecision = async () => {
    if (!cwDecision) return;
    setCwDecisionSubmitting(true);
    try {
      const fn = cwDecision.type === "APPROVE" ? approvePerformanceReviewCancelWithdraw : rejectPerformanceReviewCancelWithdraw;
      const res = await fn(cwDecision.item.id, cwDecisionComment);
      if ((res as any)?.success) {
        toast.success(`Cancel/withdraw request ${cwDecision.type === "APPROVE" ? "approved" : "rejected"}.`);
        setCwDecision(null);
        fetchPending(pendingPage);
        fetchApproved(approvedPage);
        fetchCancelWithdrawals(cwPage);
      } else {
        toast.error((res as any)?.message ?? "Failed to submit decision");
      }
    } catch (err: any) {
      toast.error(err?.message ?? "Failed to submit decision");
    } finally {
      setCwDecisionSubmitting(false);
    }
  };

  const pendingTotal = pendingPagination?.total ?? pendingData.length;
  const approvedTotal = approvedPagination?.total ?? approvedData.length;
  const hasActiveFilters =
    search.trim() || ratingFilter !== "all" || periodFilter.trim();
  const clearFilters = () => {
    setSearch("");
    setRatingFilter("all");
    setPeriodFilter("");
    setPendingPage(1);
    setApprovedPage(1);
  };

  const handleOpenDetails = (item: any) => {
    setSelectedReview(item);
    setDetailOpen(true);
  };

  return (
    <>
      <div className="min-h-screen bg-gradient-to-b from-slate-50 to-white">
        <div className="mx-auto space-y-6 p-6">
          {/* Header */}
          <div>
            <span className="inline-flex items-center gap-2 px-3 py-1 rounded-full bg-indigo-50 text-indigo-700 text-xs font-medium border border-indigo-100 mb-2">
              <FileCheck className="h-3 w-3" />
              {roleLabel} · Performance Reviews
            </span>
            <h1 className="text-2xl font-bold text-gray-900">Performance Reviews</h1>
            <p className="text-sm text-gray-500 mt-1">
              {canApprove
                ? "Review and approve performance evaluations for your division."
                : "Performance evaluations for your division."}
            </p>
          </div>

          {/* Stats */}
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
            {[
              { label: "Pending Approval", value: pendingTotal, tab: "pending", color: "bg-blue-50 border-blue-200 text-blue-700" },
              { label: "Cancel/Withdraw Requests", value: cwTotal, tab: "cancelRequests", color: "bg-orange-50 border-orange-200 text-orange-700" },
              { label: "Approved", value: approvedTotal, tab: "approved", color: "bg-emerald-50 border-emerald-200 text-emerald-700" },
            ].map((s) => (
              <div
                key={s.label}
                className={`rounded-xl border p-4 cursor-pointer transition-all hover:shadow-md hover:scale-[1.02] active:scale-[0.98] ${s.color}`}
                onClick={() => setActiveTab(s.tab)}
              >
                <p className="text-2xl font-bold">{s.value}</p>
                <p className="text-xs font-medium mt-0.5 opacity-80">{s.label}</p>
              </div>
            ))}
          </div>

          {/* Tabs Section */}
          <Tabs value={activeTab} onValueChange={setActiveTab} className="w-full">
            <div className="bg-white rounded-xl border border-gray-200 shadow-sm overflow-hidden">
              <div className="px-5 py-4 border-b border-gray-100 flex flex-col gap-3">
                <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                  <TabsList className="bg-slate-100 p-1 rounded-lg">
                    <TabsTrigger value="pending" className="px-4 py-1.5 text-xs font-medium rounded-md data-[state=active]:bg-white data-[state=active]:shadow-sm">
                      Pending ({pendingTotal})
                    </TabsTrigger>
                    <TabsTrigger value="cancelRequests" className="px-4 py-1.5 text-xs font-medium rounded-md data-[state=active]:bg-white data-[state=active]:shadow-sm">
                      Cancel/Withdraw {cwTotal > 0 && `(${cwTotal})`}
                    </TabsTrigger>
                    <TabsTrigger value="approved" className="px-4 py-1.5 text-xs font-medium rounded-md data-[state=active]:bg-white data-[state=active]:shadow-sm">
                      Approved ({approvedTotal})
                    </TabsTrigger>
                  </TabsList>
                  <div className="relative w-full sm:w-72">
                    <Search className="absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-gray-400" />
                    <Input
                      placeholder="Search by employee name, ID, or email..."
                      value={search}
                      onChange={(e) => setSearch(e.target.value)}
                      className="pl-9 h-9"
                    />
                  </div>
                </div>
                <div className="flex flex-wrap items-center gap-3">
                  <Select value={ratingFilter} onValueChange={setRatingFilter}>
                    <SelectTrigger className="h-9 w-[120px] text-sm border-gray-200 bg-white">
                      <Filter className="h-3.5 w-3.5 text-gray-500 mr-1.5 shrink-0" />
                      <SelectValue placeholder="Rating" />
                    </SelectTrigger>
                    <SelectContent align="end" className="bg-white">
                      <SelectItem value="all">All ratings</SelectItem>
                      {[1, 2, 3, 4, 5].map((r) => (
                        <SelectItem key={r} value={String(r)}>
                          {r} Star{r !== 1 ? "s" : ""}
                        </SelectItem>
                      ))}
                    </SelectContent>
                  </Select>
                  <Input
                    value={periodFilter}
                    onChange={(e) => setPeriodFilter(e.target.value)}
                    placeholder="Review period (e.g. 2024-Q1)"
                    className="h-9 w-[180px] border-gray-200 bg-white text-sm"
                  />
                  {hasActiveFilters && (
                    <Button
                      variant="ghost"
                      size="sm"
                      onClick={clearFilters}
                      className="h-9 text-gray-600 gap-1"
                    >
                      <X className="h-4 w-4" />
                      Clear filters
                    </Button>
                  )}
                </div>
              </div>

              <TabsContent value="pending" className="mt-0 p-0">
                <ReviewsTable
                  data={pendingData}
                  loading={pendingLoading}
                  canApprove={canApprove}
                  canRequestCancelWithdraw={canRequestCancelWithdraw}
                  approvingId={approvingId}
                  onApprove={handleApprove}
                  onRequestCorrection={handleOpenCorrection}
                  showApprove
                  onViewDetails={handleOpenDetails}
                  onCancelWithdraw={openCancelWithdraw}
                />
                {pendingPagination && pendingPagination.total > 0 && (
                  <PaginationComponent
                    currentPage={pendingPagination.page}
                    totalPages={Math.max(1, pendingPagination.totalPages)}
                    itemsPerPage={pendingPagination.limit}
                    totalItems={pendingPagination.total}
                    onPageChange={setPendingPage}
                    onItemsPerPageChange={(v) => {
                      setLimit(v);
                      setPendingPage(1);
                    }}
                  />
                )}
              </TabsContent>
              <TabsContent value="approved" className="mt-0 p-0">
                <ReviewsTable
                  data={approvedData}
                  loading={approvedLoading}
                  canApprove={canApprove}
                  canRequestCancelWithdraw={canRequestCancelWithdraw}
                  approvingId={approvingId}
                  onApprove={handleApprove}
                  onRequestCorrection={handleOpenCorrection}
                  showApprove={false}
                  onViewDetails={handleOpenDetails}
                  onCancelWithdraw={openCancelWithdraw}
                />
                {approvedPagination && approvedPagination.total > 0 && (
                  <PaginationComponent
                    currentPage={approvedPagination.page}
                    totalPages={Math.max(1, approvedPagination.totalPages)}
                    itemsPerPage={approvedPagination.limit}
                    totalItems={approvedPagination.total}
                    onPageChange={setApprovedPage}
                    onItemsPerPageChange={(v) => {
                      setLimit(v);
                      setApprovedPage(1);
                    }}
                  />
                )}
              </TabsContent>

              <TabsContent value="cancelRequests" className="mt-0 p-0">
                {cwLoading ? (
                  <div className="py-10 flex flex-col items-center gap-3 text-gray-400">
                    <Loader2 className="h-8 w-8 animate-spin" />
                    <span>Loading cancel/withdraw requests...</span>
                  </div>
                ) : cwData.length === 0 ? (
                  <div className="py-10 text-center text-gray-500">
                    <XCircle className="h-12 w-12 mx-auto text-gray-300 mb-3" />
                    <p className="font-medium">No cancel/withdraw requests found</p>
                  </div>
                ) : (
                  <>
                    <div className="overflow-x-auto">
                      <table className="w-full text-sm">
                        <thead className="bg-slate-50/80 text-slate-500">
                          <tr>
                            <th className="px-5 py-3 text-left font-medium">Employee</th>
                            <th className="px-5 py-3 text-left font-medium">Type</th>
                            <th className="px-5 py-3 text-left font-medium">Reason</th>
                            <th className="px-5 py-3 text-left font-medium">Requested By</th>
                            <th className="px-5 py-3 text-left font-medium">Status</th>
                            <th className="px-5 py-3 text-left font-medium">Decided By</th>
                            <th className="px-5 py-3 text-right font-medium">Actions</th>
                          </tr>
                        </thead>
                        <tbody>
                          {cwData.map((r: any) => {
                            const isPending = r?.cancelWithdrawStatus === "PENDING_APPROVAL";
                            return (
                              <tr key={r.id} className="border-t border-gray-100 hover:bg-slate-50/40 transition-colors">
                                <td className="px-5 py-3.5">
                                  <p className="font-medium text-gray-900">{r?.employee?.fullName ?? "—"}</p>
                                  <p className="text-xs text-gray-400">Review by: {r?.supervisor?.fullName ?? "—"}</p>
                                </td>
                                <td className="px-5 py-3.5">
                                  <Badge className={`text-[10px] font-semibold px-2 py-0.5 border ${r?.cancelWithdrawType === "WITHDRAW" ? "bg-orange-50 text-orange-700 border-orange-200" : "bg-rose-50 text-rose-700 border-rose-200"}`}>
                                    {r?.cancelWithdrawType === "WITHDRAW" ? "Withdraw" : "Cancel"}
                                  </Badge>
                                </td>
                                <td className="px-5 py-3.5 text-gray-600 text-xs max-w-xs truncate" title={r?.cancelWithdrawReason}>
                                  {r?.cancelWithdrawReason ?? "—"}
                                </td>
                                <td className="px-5 py-3.5 text-xs text-gray-600">
                                  {r?.cancelWithdrawRequestedBy?.name ?? "—"}
                                  {r?.cancelWithdrawRequestedBy?.role && (
                                    <span className="text-gray-400"> ({CANCEL_WITHDRAW_ROLE_LABELS[r.cancelWithdrawRequestedBy.role] ?? r.cancelWithdrawRequestedBy.role})</span>
                                  )}
                                </td>
                                <td className="px-5 py-3.5">
                                  {isPending ? (
                                    <Badge className="text-[10px] font-semibold px-2 py-0.5 border bg-amber-50 text-amber-700 border-amber-200">
                                      Pending Approval
                                    </Badge>
                                  ) : (
                                    <Badge className="text-[10px] font-semibold px-2 py-0.5 border bg-slate-100 text-slate-600 border-slate-200">
                                      {formatStatus(r?.status)}
                                    </Badge>
                                  )}
                                </td>
                                <td className="px-5 py-3.5 text-xs text-gray-600">
                                  {isPending ? "—" : (
                                    <>
                                      {r?.cancelWithdrawDecisionBy?.name ?? "—"}
                                      {r?.cancelWithdrawDecisionAt && (
                                        <p className="text-[11px] text-gray-400">{new Date(r.cancelWithdrawDecisionAt).toLocaleDateString()}</p>
                                      )}
                                    </>
                                  )}
                                </td>
                                <td className="px-5 py-3.5">
                                  <div className="flex items-center justify-end gap-2">
                                    <Button
                                      size="sm"
                                      variant="ghost"
                                      className="h-8 w-8 p-0 text-slate-400 hover:text-indigo-600 hover:bg-indigo-50 rounded-full"
                                      onClick={() => handleOpenDetails(r)}
                                      title="View Details"
                                    >
                                      <Eye className="h-4 w-4" />
                                    </Button>
                                    {isPending && canApprove && (
                                      <>
                                        <Button
                                          size="sm"
                                          variant="outline"
                                          className="h-8 gap-1 text-slate-700 border-slate-200 hover:bg-slate-50 text-xs px-3 rounded-lg"
                                          onClick={() => openCwDecision(r, "REJECT")}
                                        >
                                          <XCircle className="h-3.5 w-3.5" /> Reject
                                        </Button>
                                        <Button
                                          size="sm"
                                          className="h-8 gap-1 bg-rose-600 hover:bg-rose-700 text-white text-xs px-3 rounded-lg"
                                          onClick={() => openCwDecision(r, "APPROVE")}
                                        >
                                          <CheckCircle className="h-3.5 w-3.5" /> Approve
                                        </Button>
                                      </>
                                    )}
                                  </div>
                                </td>
                              </tr>
                            );
                          })}
                        </tbody>
                      </table>
                    </div>
                    <PaginationComponent
                      currentPage={cwPage}
                      totalPages={cwTotalPages}
                      itemsPerPage={cwPageSize}
                      totalItems={cwTotal}
                      onPageChange={setCwPage}
                      onItemsPerPageChange={(v) => {
                        setCwPageSize(v);
                        setCwPage(1);
                      }}
                    />
                  </>
                )}
              </TabsContent>
            </div>
          </Tabs>
        </div>
      </div>

      <Dialog open={detailOpen} onOpenChange={setDetailOpen}>
        <DialogContent className="w-[95vw] sm:max-w-4xl lg:max-w-6xl max-h-[90vh] overflow-hidden flex flex-col rounded-3xl border border-slate-200 bg-white shadow-2xl p-0 gap-0">
          <div className="shrink-0 border-b border-slate-200 bg-slate-50/80 px-6 py-4">
            <div className="flex items-center gap-2">
              <span className="inline-flex items-center justify-center w-9 h-9 rounded-xl bg-violet-100 text-violet-600">
                <Eye className="h-4 w-4" />
              </span>
              <div>
                <DialogTitle className="text-lg font-semibold text-slate-900 m-0">
                  Performance Review Details
                </DialogTitle>
                <p className="text-sm text-slate-500 mt-0.5">
                  Full evaluation submitted
                </p>
              </div>
            </div>
          </div>

          {selectedReview ? (
            <div className="flex-1 overflow-y-auto p-8 space-y-8">
              <div className="grid grid-cols-1 lg:grid-cols-2 gap-8">
                <section className="rounded-2xl border border-slate-200/80 bg-white shadow-sm overflow-hidden">
                  <div className="px-4 py-3 border-b border-slate-100 bg-slate-50/50">
                    <h3 className="text-sm font-semibold text-slate-800 flex items-center gap-2">
                      <User className="h-4 w-4 text-slate-500" />
                      Employee
                    </h3>
                  </div>
                  <div className="p-6 space-y-4">
                    <p className="font-semibold text-slate-900 text-base">
                      {selectedReview?.employee?.fullName ?? "—"}
                    </p>
                    <div className="space-y-2">
                      <div className="flex items-center gap-2 text-sm">
                        <IdCard className="h-4 w-4 text-slate-400 shrink-0" />
                        <span className="text-slate-500">Employee No:</span>
                        <span className="font-medium text-slate-900">
                          {selectedReview?.employee?.employeeNo ??
                            selectedReview?.employee?.employees?.employeeNo ??
                            "—"}
                        </span>
                      </div>
                      <div className="flex items-start gap-2 text-sm">
                        <Mail className="h-4 w-4 text-slate-400 shrink-0 mt-0.5" />
                        <div className="min-w-0">
                          <span className="text-slate-500">Email: </span>
                          <span className="font-medium text-slate-900 break-all">
                            {selectedReview?.employee?.email ?? "—"}
                          </span>
                        </div>
                      </div>
                    </div>
                  </div>
                </section>

                <section className="rounded-2xl border border-slate-200/80 bg-white shadow-sm overflow-hidden">
                  <div className="px-4 py-3 border-b border-slate-100 bg-slate-50/50">
                    <h3 className="text-sm font-semibold text-slate-800 flex items-center gap-2">
                      <User className="h-4 w-4 text-slate-500" />
                      Supervisor
                    </h3>
                  </div>
                  <div className="p-6 space-y-4">
                    <p className="font-semibold text-slate-900 text-base">
                      {selectedReview?.supervisor?.fullName ?? "—"}
                    </p>
                    <div className="space-y-2">
                      <div className="flex items-center gap-2 text-sm">
                        <IdCard className="h-4 w-4 text-slate-400 shrink-0" />
                        <span className="text-slate-500">Employee No:</span>
                        <span className="font-medium text-slate-900">
                          {selectedReview?.supervisor?.employeeNo ??
                            selectedReview?.supervisor?.employees?.employeeNo ??
                            "—"}
                        </span>
                      </div>
                      <div className="flex items-start gap-2 text-sm">
                        <Mail className="h-4 w-4 text-slate-400 shrink-0 mt-0.5" />
                        <div className="min-w-0">
                          <span className="text-slate-500">Email: </span>
                          <span className="font-medium text-slate-900 break-all">
                            {selectedReview?.supervisor?.email ?? "—"}
                          </span>
                        </div>
                      </div>
                      <div className="flex items-center gap-2 text-sm">
                        <FileCheck className="h-4 w-4 text-slate-400 shrink-0" />
                        <span className="text-slate-500">Designation:</span>
                        <span className="font-medium text-slate-900">
                          {selectedReview?.supervisor?.designation?.title ??
                            selectedReview?.supervisor?.designationId ??
                            "—"}
                        </span>
                      </div>
                    </div>
                  </div>
                </section>
              </div>

              <div className="flex flex-wrap gap-3">
                <div className="inline-flex items-center gap-2 rounded-xl border border-slate-200 bg-slate-50/50 px-4 py-2.5">
                  <Star className="h-4 w-4 text-amber-500 fill-amber-500" />
                  <span className="text-sm text-slate-600">Rating</span>
                  <span className="font-semibold text-slate-900">
                    {selectedReview?.rating ?? "—"}
                  </span>
                </div>
                <div className="inline-flex items-center gap-2 rounded-xl border border-slate-200 bg-slate-50/50 px-4 py-2.5">
                  <Clock className="h-4 w-4 text-slate-500" />
                  <span className="text-sm text-slate-600">Period</span>
                  <span className="font-semibold text-slate-900">
                    {selectedReview?.reviewPeriod ?? "—"}
                  </span>
                </div>

                {selectedReview?.isSalaryAdjustmentRecommended && (
                  <div className="inline-flex items-center gap-2 rounded-xl border border-blue-200 bg-blue-50/50 px-4 py-2.5">
                    <DollarSign className="h-4 w-4 text-blue-600" />
                    <span className="text-sm text-blue-600">Salary Increase</span>
                    <span className="font-semibold text-blue-900">
                      {selectedReview?.salaryIncrementAmount
                        ? `${selectedReview.salaryIncrementAmount} ${selectedReview?.employee?.currencyType || "USD"}`
                        : "Pending decision"}
                    </span>
                  </div>
                )}

                <div className="inline-flex items-center gap-2 rounded-xl border border-slate-200 bg-slate-50/50 px-4 py-2.5">
                  <span
                    className={`inline-flex items-center px-2.5 py-1 rounded-full text-xs font-medium ${selectedReview?.status === "APPROVED_BY_DIVISION"
                      ? "bg-emerald-50 text-emerald-700 border border-emerald-100"
                      : "bg-amber-50 text-amber-700 border border-amber-100"
                      }`}
                  >
                    {selectedReview?.status === "APPROVED_BY_DIVISION"
                      ? "Approved"
                      : (selectedReview?.status ?? "Pending")}
                  </span>
                </div>
              </div>

              {selectedReview?.evaluationData?.criteria && (
                <section className="rounded-2xl border border-slate-200/80 bg-white shadow-sm overflow-hidden text-left">
                  <div className="px-4 py-3 border-b border-slate-100 bg-slate-50/50 text-left">
                    <h3 className="text-sm font-semibold text-slate-800 flex items-center gap-2">
                      <Star className="h-4 w-4 text-amber-500" />
                      Evaluation Criteria Scores
                    </h3>
                  </div>
                  <div className="p-4">
                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                      {[
                        { key: "attendance", label: "Attendance" },
                        { key: "punctuality", label: "Punctuality" },
                        { key: "knowledgeOfWork", label: "Knowledge of Work & Performance" },
                        { key: "acceptingResponsibilities", label: "Accepting Responsibilities" },
                        { key: "teamwork", label: "Teamwork" },
                        { key: "willingnessToImprove", label: "Willingness to Improve" },
                        { key: "adherenceToRules", label: "Adherence to Rules & Regulations" },
                        { key: "contributionToCompanyProgress", label: "Contribution to Company Progress" },
                      ].map((c) => {
                        const score = selectedReview.evaluationData.criteria[c.key];
                        const scoreNum = Number(score);
                        const scoreLabel = scoreNum === 1 ? "Poor" : scoreNum === 2 ? "Average" : scoreNum === 3 ? "Good" : scoreNum === 4 ? "Very Good" : scoreNum === 5 ? "Excellent" : "—";
                        const scoreColor = scoreNum >= 4 ? "text-emerald-700 bg-emerald-50 border-emerald-100" : scoreNum === 3 ? "text-blue-700 bg-blue-50 border-blue-100" : scoreNum >= 1 ? "text-amber-700 bg-amber-50 border-amber-100" : "text-slate-500 bg-slate-50 border-slate-100";
                        return (
                          <div key={c.key} className="flex items-center justify-between rounded-xl border border-slate-100 px-3 py-2.5 hover:bg-slate-50/50 transition-colors">
                            <span className="text-sm text-slate-700">{c.label}</span>
                            <span className={`inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full text-xs font-semibold border ${scoreColor}`}>
                              {score ?? "—"} · {scoreLabel}
                            </span>
                          </div>
                        );
                      })}
                    </div>
                  </div>
                </section>
              )}

              {selectedReview?.evaluationData && (
                <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
                  {selectedReview.evaluationData.meta && (
                    <section className="rounded-2xl border border-slate-200/80 bg-white shadow-sm overflow-hidden text-left">
                      <div className="px-4 py-3 border-b border-slate-100 bg-slate-50/50">
                        <h3 className="text-sm font-semibold text-slate-800 flex items-center gap-2">
                          <Calendar className="h-4 w-4 text-slate-500" />
                          Evaluation Info
                        </h3>
                      </div>
                      <div className="p-4 space-y-3">
                        {selectedReview.evaluationData.meta.evaluationDate && (
                          <div className="flex justify-between text-sm">
                            <span className="text-slate-500">Evaluation Date</span>
                            <span className="font-medium text-slate-900">{formatDate(selectedReview.evaluationData.meta.evaluationDate)}</span>
                          </div>
                        )}
                        {selectedReview.evaluationData.meta.periodLabel && (
                          <div className="flex justify-between text-sm">
                            <span className="text-slate-500">Evaluation Period</span>
                            <span className="font-medium text-slate-900">
                              {selectedReview.evaluationData.meta.periodLabel}
                              {selectedReview.evaluationData.meta.periodOtherText ? ` (${selectedReview.evaluationData.meta.periodOtherText})` : ""}
                            </span>
                          </div>
                        )}
                        {selectedReview.evaluationData.meta.evaluatorName && (
                          <div className="flex justify-between text-sm">
                            <span className="text-slate-500">Evaluated By</span>
                            <span className="font-medium text-slate-900">{selectedReview.evaluationData.meta.evaluatorName}</span>
                          </div>
                        )}
                        {selectedReview.evaluationData.meta.evaluatorDesignation && (
                          <div className="flex justify-between text-sm">
                            <span className="text-slate-500">Evaluator Designation</span>
                            <span className="font-medium text-slate-900">{selectedReview.evaluationData.meta.evaluatorDesignation}</span>
                          </div>
                        )}
                        {selectedReview.type && (
                          <div className="flex justify-between text-sm">
                            <span className="text-slate-500">Review Type</span>
                            <span className={`inline-flex items-center px-2 py-0.5 rounded-full text-xs font-medium border ${selectedReview.type === "PROBATION" ? "bg-purple-50 text-purple-700 border-purple-100" :
                              selectedReview.type === "CONTRACT_RENEWAL" ? "bg-blue-50 text-blue-700 border-blue-100" :
                                "bg-slate-50 text-slate-700 border-slate-200"
                              }`}>
                              {selectedReview.type === "PROBATION" ? "Probation" : selectedReview.type === "CONTRACT_RENEWAL" ? "Contract Renewal" : selectedReview.type}
                            </span>
                          </div>
                        )}
                      </div>
                    </section>
                  )}

                  {selectedReview.evaluationData.outcome && (
                    <section className="rounded-2xl border border-slate-200/80 bg-white shadow-sm overflow-hidden text-left">
                      <div className="px-4 py-3 border-b border-slate-100 bg-slate-50/50">
                        <h3 className="text-sm font-semibold text-slate-800 flex items-center gap-2">
                          <Award className="h-4 w-4 text-blue-500" />
                          Evaluation Outcome
                        </h3>
                      </div>
                      <div className="p-4 space-y-3">
                        <div className="flex justify-between text-sm">
                          <span className="text-slate-500">Promotion Recommended</span>
                          <span className={`font-medium ${selectedReview.evaluationData.outcome.promotionRecommended ? "text-emerald-600" : "text-slate-500"}`}>
                            {selectedReview.evaluationData.outcome.promotionRecommended ? "Yes" : "No"}
                          </span>
                        </div>
                        <div className="flex justify-between text-sm">
                          <span className="text-slate-500">Salary Adjustment</span>
                          <span className={`font-medium ${selectedReview.evaluationData.outcome.salaryAdjustmentRecommended ? "text-emerald-600" : "text-slate-500"}`}>
                            {selectedReview.evaluationData.outcome.salaryAdjustmentRecommended
                              ? `Recommended ${selectedReview.evaluationData.outcome.salaryIncrementAmount ? `(USD ${selectedReview.evaluationData.outcome.salaryIncrementAmount})` : ""}`
                              : "No"}
                          </span>
                        </div>
                        {selectedReview.evaluationData.outcome.probationStatus && (
                          <div className="flex justify-between text-sm">
                            <span className="text-slate-500">Probation Decision</span>
                            <span className={`inline-flex items-center px-2 py-0.5 rounded-full text-xs font-medium border ${selectedReview.evaluationData.outcome.probationStatus === "CONFIRMED" ? "bg-emerald-50 text-emerald-700 border-emerald-100" :
                              selectedReview.evaluationData.outcome.probationStatus === "EXTENDED" ? "bg-amber-50 text-amber-700 border-amber-100" :
                                "bg-red-50 text-red-700 border-red-100"
                              }`}>
                              {selectedReview.evaluationData.outcome.probationStatus === "CONFIRMED" ? "Confirmed" :
                                selectedReview.evaluationData.outcome.probationStatus === "EXTENDED" ? "Extended" : "Not Confirmed"}
                            </span>
                          </div>
                        )}
                        {selectedReview.evaluationData.outcome.effectiveDate && (
                          <div className="flex justify-between text-sm">
                            <span className="text-slate-500">Effective Date</span>
                            <span className="font-medium text-slate-900">{formatDate(selectedReview.evaluationData.outcome.effectiveDate)}</span>
                          </div>
                        )}
                      </div>
                    </section>
                  )}
                </div>
              )}

              <section className="rounded-2xl border border-slate-200/80 bg-white shadow-sm overflow-hidden text-left">
                <div className="px-4 py-3 border-b border-slate-100 bg-slate-50/50">
                  <h3 className="text-sm font-semibold text-slate-800 flex items-center gap-2">
                    <FileText className="h-4 w-4 text-slate-500" />
                    Supervisor Feedback
                  </h3>
                </div>
                <div className="p-4">
                  <pre className="whitespace-pre-wrap text-sm leading-relaxed text-slate-700 font-sans max-h-[40vh] overflow-y-auto rounded-lg bg-slate-50/50 p-4 border border-slate-100 text-left">
                    {selectedReview?.evaluationData?.meta?.feedback?.trim()
                      ? selectedReview.evaluationData.meta.feedback
                      : selectedReview?.remarks?.trim()
                        ? selectedReview.remarks
                        : "No detailed feedback submitted."}
                  </pre>
                </div>
              </section>
            </div>
          ) : null}

          {selectedReview && canApprove && selectedReview?.status === "PENDING_DIVISION_APPROVAL" && (
            <div className="shrink-0 border-t border-slate-200 bg-slate-50/80 px-6 py-4 flex justify-end gap-3">
              <Button
                variant="outline"
                onClick={() => handleOpenCorrection(selectedReview.id)}
                className="gap-2 text-amber-600 border-amber-200 hover:bg-amber-50"
              >
                <AlertCircle className="h-4 w-4" />
                Request Correction
              </Button>
              <Button
                onClick={() => {
                  handleApprove(selectedReview.id);
                }}
                disabled={approvingId === selectedReview.id}
                className="gap-2 bg-gradient-to-r from-emerald-600 to-green-600 hover:from-emerald-700 hover:to-green-700 text-white shadow-sm border-0"
              >
                {approvingId === selectedReview.id ? (
                  <Loader2 className="h-4 w-4 animate-spin" />
                ) : (
                  <>
                    <CheckCircle className="h-4 w-4" />
                    Approve Review
                  </>
                )}
              </Button>
            </div>
          )}
        </DialogContent>
      </Dialog>

      {canApprove && (
        <Dialog
          open={!!correctionId}
          onOpenChange={(open) => !open && setCorrectionId(null)}
        >
          <DialogContent className="max-w-md rounded-2xl border-0 bg-white shadow-2xl p-0 gap-0 overflow-hidden">
            <DialogHeader className="px-6 py-4 border-b border-gray-100 bg-gray-50/50">
              <div className="flex items-center gap-3">
                <div className="w-10 h-10 rounded-xl bg-amber-100 flex items-center justify-center shrink-0">
                  <AlertCircle className="h-5 w-5 text-amber-600" />
                </div>
                <div>
                  <DialogTitle className="text-lg font-bold text-gray-900 m-0">
                    Request Correction
                  </DialogTitle>
                  <p className="text-xs text-gray-500 mt-0.5 font-medium">
                    Provide feedback for the supervisor to adjust
                  </p>
                </div>
              </div>
            </DialogHeader>

            <div className="p-6 space-y-4">
              <p className="text-sm text-gray-600 leading-relaxed font-medium">
                Please specify what needs to be corrected. The supervisor will be
                notified and asked to update the review.
              </p>
              <div className="relative group">
                <textarea
                  value={correctionComment}
                  onChange={(e) => setCorrectionComment(e.target.value)}
                  placeholder="Specific instructions for correction..."
                  className="w-full h-40 p-4 rounded-xl border border-gray-200 text-sm focus:ring-2 focus:ring-amber-500/20 focus:border-amber-500 transition-all outline-none resize-none bg-gray-50/30 hover:bg-white focus:bg-white"
                />
                <div className="absolute right-3 bottom-3 text-[10px] text-gray-400 font-medium">
                  Reviewer feedback
                </div>
              </div>
            </div>

            <div className="p-4 px-6 border-t border-gray-100 bg-gray-50/30 flex gap-3 justify-end items-center">
              <Button
                variant="ghost"
                onClick={() => setCorrectionId(null)}
                disabled={submittingCorrection}
                className="text-gray-500 hover:text-gray-700 hover:bg-gray-100 rounded-xl transition-all"
              >
                Cancel
              </Button>
              <Button
                onClick={handleSubmitCorrection}
                disabled={submittingCorrection}
                className="px-6 bg-gradient-to-r from-amber-600 to-orange-600 hover:from-amber-700 hover:to-orange-700 text-white rounded-xl shadow-md border-0 gap-2 h-11 transition-all hover:scale-[1.02] active:scale-[0.98]"
              >
                {submittingCorrection ? (
                  <Loader2 className="h-4 w-4 animate-spin" />
                ) : (
                  <Mail className="h-4 w-4" />
                )}
                Send to Supervisor
              </Button>
            </div>
          </DialogContent>
        </Dialog>
      )}

      {canRequestCancelWithdraw && (
        <CancelWithdrawDialog
          open={cwOpen}
          onOpenChange={setCwOpen}
          submitting={cwSubmitting}
          subjectLabel={cwTarget ? `Performance review for ${cwTarget?.employee?.fullName ?? "this employee"}` : undefined}
          onSubmit={handleCancelWithdraw}
        />
      )}

      {canApprove && (
          <Dialog open={!!cwDecision} onOpenChange={(open) => !open && !cwDecisionSubmitting && setCwDecision(null)}>
            <DialogContent className="bg-white max-w-md rounded-2xl">
              <DialogHeader>
                <DialogTitle className="flex items-center gap-2 text-lg font-bold">
                  {cwDecision?.type === "APPROVE" ? (
                    <><CheckCircle className="h-5 w-5 text-rose-600" /> Approve {cwDecision?.item?.cancelWithdrawType === "WITHDRAW" ? "Withdrawal" : "Cancellation"}</>
                  ) : (
                    <><XCircle className="h-5 w-5 text-slate-600" /> Reject {cwDecision?.item?.cancelWithdrawType === "WITHDRAW" ? "Withdrawal" : "Cancellation"} Request</>
                  )}
                </DialogTitle>
              </DialogHeader>
              <div className="space-y-4 py-2">
                <p className="text-sm text-gray-600">
                  {cwDecision?.type === "APPROVE"
                    ? `This will mark the performance review for ${cwDecision?.item?.employee?.fullName ?? "this employee"} as cancelled.`
                    : `The request will be rejected and the review returns to its previous state.`}
                </p>
                <div className="space-y-1.5">
                  <label className="text-sm font-medium text-gray-700">Comment (optional)</label>
                  <textarea
                    value={cwDecisionComment}
                    onChange={(e) => setCwDecisionComment(e.target.value)}
                    placeholder="Add any comments..."
                    rows={3}
                    className="w-full p-3 rounded-xl border border-gray-200 text-sm focus:ring-2 focus:ring-indigo-500/20 focus:border-indigo-500 outline-none transition-all resize-none"
                  />
                </div>
              </div>
              <DialogFooter className="gap-2">
                <Button variant="outline" onClick={() => setCwDecision(null)} disabled={cwDecisionSubmitting}>
                  Close
                </Button>
                <Button
                  onClick={handleCwDecision}
                  disabled={cwDecisionSubmitting}
                  className={cwDecision?.type === "APPROVE" ? "bg-rose-600 hover:bg-rose-700 text-white gap-2" : "bg-slate-600 hover:bg-slate-700 text-white gap-2"}
                >
                  {cwDecisionSubmitting ? <Loader2 className="h-4 w-4 animate-spin" /> : cwDecision?.type === "APPROVE" ? <CheckCircle className="h-4 w-4" /> : <XCircle className="h-4 w-4" />}
                  {cwDecision?.type === "APPROVE" ? "Approve" : "Reject"}
                </Button>
              </DialogFooter>
            </DialogContent>
          </Dialog>
      )}
    </>
  );
}
