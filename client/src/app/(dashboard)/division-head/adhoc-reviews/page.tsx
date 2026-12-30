"use client";

import { useEffect, useState, useMemo } from "react";
import {
  getPendingAdhocReviews,
  getApprovedAdhocReviews,
  divisionApproveAdhocReview,
  requestAdhocCorrection,
  getAdhocCancelWithdrawals,
  approveAdhocCancelWithdraw,
  rejectAdhocCancelWithdraw,
  requestAdhocCancelWithdraw,
} from "@/api/hris";
import { CancelWithdrawDialog } from "@/components/modules/shared/CancelWithdrawDialog";
import PaginationComponent from "@/components/modules/division-head/ui/PaginationComponent";
import {
  TrendingUp,
  Loader2,
  Search,
  User,
  CheckCircle2,
  XCircle,
  Clock,
  AlertCircle,
  Eye,
  Pencil,
  Star,
  ChevronLeft,
  ChevronRight,
  Building2,
} from "lucide-react";
import { Input } from "@/components/ui/input";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
  DialogDescription,
  DialogFooter,
} from "@/components/ui/dialog";
import { Textarea } from "@/components/ui/textarea";
import { Label } from "@/components/ui/label";
import {
  Tabs,
  TabsContent,
  TabsList,
  TabsTrigger,
} from "@/components/ui/tabs";
import toast from "react-hot-toast";

const STATUS_LABELS: Record<string, { label: string; className: string; icon: any }> = {
  PENDING_EMPLOYEE_ACKNOWLEDGEMENT: { label: "Pending Emp. Ack", className: "bg-amber-50 text-amber-700 border-amber-200", icon: Clock },
  PENDING_DIVISION_APPROVAL: { label: "Awaiting Your Approval", className: "bg-blue-50 text-blue-700 border-blue-200", icon: Eye },
  CORRECTION_REQUIRED: { label: "Correction Sent", className: "bg-rose-50 text-rose-700 border-rose-200", icon: AlertCircle },
  PENDING_EMPLOYEE_FINAL_SIGN_OFF: { label: "Pending Employee Final Sign-off", className: "bg-orange-50 text-orange-700 border-orange-200", icon: Pencil },
  PENDING_DIVISION_FINAL_APPROVAL: { label: "Awaiting Your Final Approval", className: "bg-indigo-50 text-indigo-700 border-indigo-200", icon: Eye },
  APPROVED_BY_DIVISION: { label: "Approved — Sent to HR Ops", className: "bg-emerald-50 text-emerald-700 border-emerald-200", icon: CheckCircle2 },
  REJECTED: { label: "Rejected", className: "bg-red-50 text-red-700 border-red-200", icon: XCircle },
  CANCELLED: { label: "Cancelled / Withdrawn", className: "bg-slate-100 text-slate-600 border-slate-200", icon: XCircle },
};

const TERMINAL_ADHOC_STATUSES = ["APPROVED_BY_DIVISION", "REJECTED", "CANCELLED"];

const CANCEL_WITHDRAW_ROLE_LABELS: Record<string, string> = {
  EMPLOYEE: "Supervisor/Employee",
  DIVISION_HEAD: "Division Head",
  HR_OPS: "HR Ops",
  HR_MANAGER: "HR Manager",
};

export default function DivisionHeadAdhocReviewsPage() {
  const [reviews, setReviews] = useState<any[]>([]);
  const [approvedReviews, setApprovedReviews] = useState<any[]>([]);
  const [activeTab, setActiveTab] = useState("pending");
  const [loading, setLoading] = useState(true);
  const [search, setSearch] = useState("");
  const [page, setPage] = useState(1);
  const [pageSize, setPageSize] = useState(10);

  // Cancel/withdraw — pending + decided, paginated server-side
  const [cwData, setCwData] = useState<any[]>([]);
  const [cwTotal, setCwTotal] = useState(0);
  const [cwTotalPages, setCwTotalPages] = useState(1);
  const [cwPage, setCwPage] = useState(1);
  const [cwPageSize, setCwPageSize] = useState(10);
  const [cwLoading, setCwLoading] = useState(true);

  // Detail + action modal
  const [selected, setSelected] = useState<any>(null);
  const [detailOpen, setDetailOpen] = useState(false);
  const [actionType, setActionType] = useState<"approve" | "correct" | "approveCancel" | "rejectCancel" | null>(null);
  const [comment, setComment] = useState("");
  const [submitting, setSubmitting] = useState(false);

  // Cancel / withdraw on behalf
  const [cwTarget, setCwTarget] = useState<any>(null);
  const [cwOpen, setCwOpen] = useState(false);
  const [cwSubmitting, setCwSubmitting] = useState(false);

  const fetchReviews = async () => {
    setLoading(true);
    try {
      const [pendingData, approvedData] = await Promise.all([
        getPendingAdhocReviews(),
        getApprovedAdhocReviews(),
      ]);
      setReviews(Array.isArray(pendingData) ? pendingData : []);
      setApprovedReviews(Array.isArray(approvedData) ? approvedData : []);
    } catch (e) {
      console.error(e);
    } finally {
      setLoading(false);
    }
  };

  const fetchCancelWithdrawals = async () => {
    setCwLoading(true);
    try {
      const res = await getAdhocCancelWithdrawals({ page: cwPage, limit: cwPageSize, search: search || undefined });
      setCwData(Array.isArray(res?.data) ? res.data : []);
      setCwTotal(res?.pagination?.total ?? 0);
      setCwTotalPages(res?.pagination?.totalPages ?? 1);
    } catch (e) {
      console.error(e);
    } finally {
      setCwLoading(false);
    }
  };

  useEffect(() => { fetchReviews(); }, []);
  useEffect(() => { fetchCancelWithdrawals(); }, [cwPage, cwPageSize, search]);

  const currentList = useMemo(() => {
    if (activeTab === "pending") {
      return reviews.filter(
        (r) =>
          r?.status === "PENDING_DIVISION_APPROVAL" ||
          r?.status === "PENDING_DIVISION_FINAL_APPROVAL"
      );
    }
    if (activeTab === "approved") {
      return approvedReviews;
    }
    return [...reviews, ...approvedReviews];
  }, [activeTab, reviews, approvedReviews]);

  const filtered = useMemo(() => {
    if (!search.trim()) return currentList;
    const q = search.toLowerCase();
    return currentList.filter(
      (r) =>
        r?.employee?.fullName?.toLowerCase().includes(q) ||
        r?.employee?.employeeNo?.toLowerCase().includes(q),
    );
  }, [currentList, search]);

  const paginated = useMemo(() => {
    const start = (page - 1) * pageSize;
    return filtered.slice(start, start + pageSize);
  }, [filtered, page]);

  const totalPages = Math.ceil(filtered.length / pageSize) || 1;

  const pendingCount = reviews.filter(
    (r) => r?.status === "PENDING_DIVISION_APPROVAL" || r?.status === "PENDING_DIVISION_FINAL_APPROVAL",
  ).length;

  const approvedCount = approvedReviews.length;

  const openAction = (review: any, type: "approve" | "correct" | "approveCancel" | "rejectCancel") => {
    setSelected(review);
    setActionType(type);
    setComment("");
    setDetailOpen(true);
  };

  const openDetail = (review: any) => {
    setSelected(review);
    setActionType(null);
    setComment("");
    setDetailOpen(true);
  };

  const handleAction = async () => {
    if (!selected) return;
    setSubmitting(true);
    try {
      let res: any;
      if (actionType === "approve") {
        res = await divisionApproveAdhocReview(selected.id, comment);
        if (res?.success || res?.id || res?.data) {
          toast.success("Adhoc review approved! HR Ops will be notified.");
        } else {
          toast.error(res?.message ?? "Approval failed");
        }
      } else if (actionType === "correct") {
        if (!comment.trim()) { toast.error("Please provide correction details"); setSubmitting(false); return; }
        res = await requestAdhocCorrection(selected.id, comment);
        if (res?.success || res?.id || res?.data) {
          toast.success("Correction request sent to Supervisor.");
        } else {
          toast.error(res?.message ?? "Failed to request correction");
        }
      } else if (actionType === "approveCancel") {
        res = await approveAdhocCancelWithdraw(selected.id, comment);
        if (res?.success) {
          toast.success("Cancel/withdraw request approved.");
        } else {
          toast.error(res?.message ?? "Failed to approve request");
        }
      } else if (actionType === "rejectCancel") {
        res = await rejectAdhocCancelWithdraw(selected.id, comment);
        if (res?.success) {
          toast.success("Cancel/withdraw request rejected.");
        } else {
          toast.error(res?.message ?? "Failed to reject request");
        }
      }
      setDetailOpen(false);
      fetchReviews();
      fetchCancelWithdrawals();
    } catch (err: any) {
      toast.error(err?.message ?? "Action failed");
    } finally {
      setSubmitting(false);
    }
  };

  const openCancelOnBehalf = (review: any) => {
    setCwTarget(review);
    setCwOpen(true);
  };

  const handleCancelOnBehalf = async (type: "CANCEL" | "WITHDRAW", reason: string) => {
    if (!cwTarget) return;
    setCwSubmitting(true);
    try {
      const res = await requestAdhocCancelWithdraw(cwTarget.id, reason, type);
      if ((res as any)?.success) {
        toast.success(`Review ${type === "WITHDRAW" ? "withdrawn" : "cancelled"}.`);
        setCwOpen(false);
        fetchReviews();
        fetchCancelWithdrawals();
      } else {
        toast.error((res as any)?.message ?? "Failed to submit request");
      }
    } catch (err: any) {
      toast.error(err?.message ?? "Failed to submit request");
    } finally {
      setCwSubmitting(false);
    }
  };

  const canAct = (r: any) =>
    r?.status === "PENDING_DIVISION_APPROVAL" || r?.status === "PENDING_DIVISION_FINAL_APPROVAL";

  return (
    <div className="min-h-screen bg-gradient-to-b from-slate-50 to-white">
      <div className=" mx-auto space-y-6">

        {/* Header */}
        <div>
          <span className="inline-flex items-center gap-2 px-3 py-1 rounded-full bg-indigo-50 text-indigo-700 text-xs font-medium border border-indigo-100 mb-2">
            <Building2 className="h-3 w-3" />
            Division Head · Adhoc Reviews
          </span>
          <h1 className="text-2xl font-bold text-gray-900">Adhoc Performance Evaluations</h1>
          <p className="text-sm text-gray-500 mt-1">
            Review and approve salary adjustment / promotion recommendations from your supervisors.
          </p>
        </div>

        {/* Stats */}
        <div className="grid grid-cols-1 sm:grid-cols-4 gap-3">
          {[
            { label: "Pending Approval", value: pendingCount, color: "bg-blue-50 border-blue-200 text-blue-700" },
            { label: "Cancel/Withdraw Requests", value: cwTotal, color: "bg-orange-50 border-orange-200 text-orange-700" },
            { label: "Approved", value: approvedCount, color: "bg-emerald-50 border-emerald-200 text-emerald-700" },
            { label: "Total", value: reviews.length + approvedReviews.length, color: "bg-slate-50 border-slate-200 text-slate-700" },
          ].map((s) => (
            <div
              key={s.label}
              className={`rounded-xl border p-4 cursor-pointer transition-all hover:shadow-md hover:scale-[1.02] active:scale-[0.98] ${s.color}`}
              onClick={() => {
                if (s.label === "Approved") setActiveTab("approved");
                else if (s.label === "Pending Approval") setActiveTab("pending");
                else if (s.label === "Cancel/Withdraw Requests") setActiveTab("cancelRequests");
                else setActiveTab("all");
                setPage(1);
                setCwPage(1);
              }}
            >
              <p className="text-2xl font-bold">{s.value}</p>
              <p className="text-xs font-medium mt-0.5 opacity-80">{s.label}</p>
            </div>
          ))}
        </div>

        {/* Tabs Section */}
        <Tabs value={activeTab} onValueChange={(v) => { setActiveTab(v); setPage(1); setCwPage(1); }} className="w-full">
          <div className="bg-white rounded-xl border border-gray-200 shadow-sm overflow-hidden">
            <div className="px-5 py-4 border-b border-gray-100 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
              <TabsList className="bg-slate-100 p-1 rounded-lg">
                <TabsTrigger value="pending" className="px-4 py-1.5 text-xs font-medium rounded-md data-[state=active]:bg-white data-[state=active]:shadow-sm">
                  Pending
                </TabsTrigger>
                <TabsTrigger value="cancelRequests" className="px-4 py-1.5 text-xs font-medium rounded-md data-[state=active]:bg-white data-[state=active]:shadow-sm">
                  Cancel/Withdraw {cwTotal > 0 && `(${cwTotal})`}
                </TabsTrigger>
                <TabsTrigger value="approved" className="px-4 py-1.5 text-xs font-medium rounded-md data-[state=active]:bg-white data-[state=active]:shadow-sm">
                  Approved
                </TabsTrigger>
                <TabsTrigger value="all" className="px-4 py-1.5 text-xs font-medium rounded-md data-[state=active]:bg-white data-[state=active]:shadow-sm">
                  All
                </TabsTrigger>
              </TabsList>
              <div className="relative w-full sm:w-72">
                <Search className="absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-gray-400" />
                <Input
                  placeholder="Search by employee name..."
                  value={search}
                  onChange={(e) => { setSearch(e.target.value); setPage(1); setCwPage(1); }}
                  className="pl-9 h-9"
                />
              </div>
            </div>

            <TabsContent value="pending" className="mt-0">
              {loading ? (
                <div className="py-10 flex flex-col items-center gap-3 text-gray-400">
                  <Loader2 className="h-8 w-8 animate-spin" />
                  <span>Loading reviews...</span>
                </div>
              ) : filtered.length === 0 ? (
                <div className="py-10 text-center text-gray-500">
                  <TrendingUp className="h-12 w-12 mx-auto text-gray-300 mb-3" />
                  <p className="font-medium">No pending adhoc reviews found</p>
                  <p className="text-sm mt-1 text-gray-400">Supervisors initiate these from their dashboard.</p>
                </div>
              ) : (
                <ReviewTable paginated={paginated} page={page} totalPages={totalPages} totalCount={filtered.length} pageSize={pageSize} setPage={setPage} setPageSize={setPageSize} openDetail={openDetail} openAction={openAction} canAct={canAct} openCancelOnBehalf={openCancelOnBehalf} />
              )}
            </TabsContent>

            <TabsContent value="approved" className="mt-0">
              {loading ? (
                <div className="py-10 flex flex-col items-center gap-3 text-gray-400">
                  <Loader2 className="h-8 w-8 animate-spin" />
                  <span>Loading history...</span>
                </div>
              ) : filtered.length === 0 ? (
                <div className="py-10 text-center text-gray-500">
                  <Clock className="h-12 w-12 mx-auto text-gray-300 mb-3" />
                  <p className="font-medium">No approved reviews history found</p>
                  <p className="text-sm mt-1 text-gray-400">Reviews you approve will appear here.</p>
                </div>
              ) : (
                <ReviewTable paginated={paginated} page={page} totalPages={totalPages} totalCount={filtered.length} pageSize={pageSize} setPage={setPage} setPageSize={setPageSize} openDetail={openDetail} openAction={openAction} canAct={canAct} openCancelOnBehalf={openCancelOnBehalf} />
              )}
            </TabsContent>

            <TabsContent value="all" className="mt-0">
              {loading ? (
                <div className="py-10 flex flex-col items-center gap-3 text-gray-400">
                  <Loader2 className="h-8 w-8 animate-spin" />
                  <span>Loading all reviews...</span>
                </div>
              ) : filtered.length === 0 ? (
                <div className="py-10 text-center text-gray-500">
                  <TrendingUp className="h-12 w-12 mx-auto text-gray-300 mb-3" />
                  <p className="font-medium">No adhoc reviews found</p>
                </div>
              ) : (
                <ReviewTable paginated={paginated} page={page} totalPages={totalPages} totalCount={filtered.length} pageSize={pageSize} setPage={setPage} setPageSize={setPageSize} openDetail={openDetail} openAction={openAction} canAct={canAct} openCancelOnBehalf={openCancelOnBehalf} />
              )}
            </TabsContent>

            <TabsContent value="cancelRequests" className="mt-0">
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
                                  <Badge className={`text-[10px] font-semibold px-2 py-0.5 border ${STATUS_LABELS[r?.status]?.className ?? "bg-slate-50 text-slate-600 border-slate-200"}`}>
                                    {STATUS_LABELS[r?.status]?.label ?? r?.status}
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
                                    onClick={() => openDetail(r)}
                                    title="View Details"
                                  >
                                    <Eye className="h-4 w-4" />
                                  </Button>
                                  {isPending && (
                                    <>
                                      <Button
                                        size="sm"
                                        variant="outline"
                                        className="h-8 gap-1 text-slate-700 border-slate-200 hover:bg-slate-50 text-xs px-3 rounded-lg"
                                        onClick={() => openAction(r, "rejectCancel")}
                                      >
                                        <XCircle className="h-3.5 w-3.5" /> Reject
                                      </Button>
                                      <Button
                                        size="sm"
                                        className="h-8 gap-1 bg-rose-600 hover:bg-rose-700 text-white text-xs px-3 rounded-lg"
                                        onClick={() => openAction(r, "approveCancel")}
                                      >
                                        <CheckCircle2 className="h-3.5 w-3.5" /> Approve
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
                    onItemsPerPageChange={(v: number) => {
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

      {/* Detail / Action Dialog */}
      <Dialog open={detailOpen} onOpenChange={(o) => !submitting && setDetailOpen(o)}>
        <DialogContent className="bg-white max-w-lg rounded-2xl">
          <DialogHeader>
            <DialogTitle className="flex items-center gap-2 text-lg font-bold">
              {actionType === "approve" && <><CheckCircle2 className="h-5 w-5 text-emerald-600" /> Approve Adhoc Review</>}
              {actionType === "correct" && <><AlertCircle className="h-5 w-5 text-rose-600" /> Request Correction</>}
              {actionType === "approveCancel" && <><CheckCircle2 className="h-5 w-5 text-rose-600" /> Approve {selected?.cancelWithdrawType === "WITHDRAW" ? "Withdrawal" : "Cancellation"}</>}
              {actionType === "rejectCancel" && <><XCircle className="h-5 w-5 text-slate-600" /> Reject {selected?.cancelWithdrawType === "WITHDRAW" ? "Withdrawal" : "Cancellation"} Request</>}
              {!actionType && <><Eye className="h-5 w-5 text-indigo-600" /> Review Details</>}
            </DialogTitle>
            <div className="mt-1 flex flex-col gap-0.5">
              <DialogDescription className="flex items-center gap-2">
                <span className="font-semibold text-gray-800">{selected?.employee?.fullName}</span>
                <span className="text-gray-400">|</span>
                <span>{selected?.employee?.designation?.title ?? "—"}</span>
              </DialogDescription>
              {selected?.supervisor && (
                <div className="text-[11px] text-gray-500 flex items-center gap-1.5">
                  <User className="h-3 w-3" />
                  <span>Initiated by: <b>{selected.supervisor.fullName}</b></span>
                  <span className="text-gray-300">•</span>
                  <span>{selected.supervisor.designation?.title ?? "—"}</span>
                </div>
              )}
              {selected?.cancelWithdrawRequestedBy && (
                <div className="text-[11px] text-rose-600 flex items-center gap-1.5">
                  <XCircle className="h-3 w-3" />
                  <span>
                    {selected?.cancelWithdrawType === "WITHDRAW" ? "Withdrawn" : "Cancelled"} by: <b>{selected.cancelWithdrawRequestedBy.name}</b>
                    {selected.cancelWithdrawRequestedBy.role && (
                      <span className="text-gray-400"> ({CANCEL_WITHDRAW_ROLE_LABELS[selected.cancelWithdrawRequestedBy.role] ?? selected.cancelWithdrawRequestedBy.role})</span>
                    )}
                  </span>
                </div>
              )}
            </div>
          </DialogHeader>

          <div className="space-y-4 py-2">
            {/* Summary */}
            <div className="rounded-xl border border-slate-100 bg-slate-50 p-4 space-y-2 text-sm">
              <div className="flex justify-between">
                <span className="text-slate-500">Rating</span>
                <span className="font-semibold flex items-center gap-1">
                  <Star className="h-3.5 w-3.5 text-amber-400 fill-amber-400" />
                  {selected?.rating}/5
                </span>
              </div>
              <div className="flex justify-between">
                <span className="text-slate-500">Salary Increment</span>
                <span className="font-semibold text-green-700">
                  {selected?.isSalaryAdjustmentRecommended ? `+${selected?.salaryIncrementAmount ?? "?"} ${selected?.employee?.currencyType || "USD"}` : "No"}
                </span>
              </div>
              <div className="flex justify-between">
                <span className="text-slate-500">Promotion</span>
                <span className="font-semibold text-purple-700">
                  {selected?.isPromotionRecommended ? "Yes" : "No"}
                </span>
              </div>
              <div className="flex justify-between">
                <span className="text-slate-500">Effective Date</span>
                <span className="font-semibold">
                  {selected?.effectiveDate ? new Date(selected.effectiveDate).toLocaleDateString() : "—"}
                </span>
              </div>
              <div className="flex justify-between">
                <span className="text-slate-500">Status</span>
                <span className="font-semibold text-indigo-700">{selected?.status?.replace(/_/g, " ")}</span>
              </div>
            </div>

            {selected?.remarks && (
              <div className="rounded-xl border border-slate-100 bg-white p-4">
                <p className="text-xs font-semibold text-slate-500 mb-1.5">Supervisor Remarks</p>
                <p className="text-sm text-slate-700 whitespace-pre-wrap">{selected.remarks}</p>
              </div>
            )}

            {selected?.cancelWithdrawReason && (
              <div className="rounded-xl border border-rose-100 bg-rose-50 p-4">
                <p className="text-xs font-semibold text-rose-700 mb-1.5">
                  {selected?.cancelWithdrawType === "WITHDRAW" ? "Withdrawal" : "Cancellation"} Request Reason
                </p>
                <p className="text-sm text-rose-800 whitespace-pre-wrap">{selected.cancelWithdrawReason}</p>
              </div>
            )}

            {actionType && (
              <div className="space-y-1.5">
                <Label>
                  {actionType === "correct" ? "Correction Details (required)" : "Comment (optional)"}
                </Label>
                <Textarea
                  placeholder={actionType === "correct" ? "Specify what needs to be corrected..." : "Add any comments..."}
                  value={comment}
                  onChange={(e) => setComment(e.target.value)}
                  rows={3}
                />
              </div>
            )}
          </div>

          <DialogFooter className="gap-2">
            <Button variant="outline" onClick={() => setDetailOpen(false)} disabled={submitting}>
              {actionType ? "Cancel" : "Close"}
            </Button>
            {actionType === "correct" && (
              <Button
                onClick={handleAction}
                disabled={submitting}
                className="bg-rose-600 hover:bg-rose-700 text-white gap-2"
              >
                {submitting ? <Loader2 className="h-4 w-4 animate-spin" /> : <AlertCircle className="h-4 w-4" />}
                Send Correction Request
              </Button>
            )}
            {actionType === "approve" && (
              <Button
                onClick={handleAction}
                disabled={submitting}
                className="bg-emerald-600 hover:bg-emerald-700 text-white gap-2"
              >
                {submitting ? <Loader2 className="h-4 w-4 animate-spin" /> : <CheckCircle2 className="h-4 w-4" />}
                {selected?.status === "PENDING_DIVISION_FINAL_APPROVAL" ? "Final Approve" : "Approve"}
              </Button>
            )}
            {actionType === "rejectCancel" && (
              <Button
                onClick={handleAction}
                disabled={submitting}
                className="bg-slate-600 hover:bg-slate-700 text-white gap-2"
              >
                {submitting ? <Loader2 className="h-4 w-4 animate-spin" /> : <XCircle className="h-4 w-4" />}
                Reject Request
              </Button>
            )}
            {actionType === "approveCancel" && (
              <Button
                onClick={handleAction}
                disabled={submitting}
                className="bg-rose-600 hover:bg-rose-700 text-white gap-2"
              >
                {submitting ? <Loader2 className="h-4 w-4 animate-spin" /> : <CheckCircle2 className="h-4 w-4" />}
                Approve {selected?.cancelWithdrawType === "WITHDRAW" ? "Withdrawal" : "Cancellation"}
              </Button>
            )}
          </DialogFooter>
        </DialogContent>
      </Dialog>

      <CancelWithdrawDialog
        open={cwOpen}
        onOpenChange={setCwOpen}
        submitting={cwSubmitting}
        subjectLabel={cwTarget ? `Adhoc review for ${cwTarget?.employee?.fullName ?? "this employee"}` : undefined}
        onSubmit={handleCancelOnBehalf}
      />
    </div>
  );
}

function ReviewTable({ paginated, page, totalPages, totalCount, pageSize, setPage, setPageSize, openDetail, openAction, canAct, openCancelOnBehalf }: any) {
  return (
    <>
      <div className="overflow-x-auto">
        <table className="w-full text-sm">
          <thead className="bg-slate-50/80 text-slate-500">
            <tr>
              <th className="px-5 py-3 text-left font-medium">Employee</th>
              <th className="px-5 py-3 text-left font-medium text-nowrap">Designation</th>
              <th className="px-5 py-3 text-left font-medium">Rating</th>
              <th className="px-5 py-3 text-left font-medium">Recommendations</th>
              <th className="px-5 py-3 text-left font-medium">Status</th>
              <th className="px-5 py-3 text-right font-medium">Actions</th>
            </tr>
          </thead>
          <tbody>
            {paginated.map((r: any, i: number) => {
              const cfg = STATUS_LABELS[r?.status] ?? { label: r?.status, className: "bg-slate-50 text-slate-600 border-slate-200", icon: Clock };
              const Icon = cfg.icon;
              const isFinalApproval = r?.status === "PENDING_DIVISION_FINAL_APPROVAL";
              return (
                <tr key={r?.id ?? i} className="border-t border-gray-100 hover:bg-slate-50/40 transition-colors">
                  <td className="px-5 py-3.5">
                    <div className="flex items-center gap-2.5">
                      <span className="flex h-8 w-8 items-center justify-center rounded-full bg-indigo-100 text-indigo-700 font-bold text-xs flex-shrink-0">
                        {r?.employee?.fullName?.charAt(0) ?? "?"}
                      </span>
                      <div>
                        <p className="font-medium text-gray-900">{r?.employee?.fullName ?? "—"}</p>
                        <p className="text-xs text-gray-400 font-mono">{r?.employee?.employeeNo ?? r?.employeeId ?? "—"}</p>
                      </div>
                    </div>
                  </td>
                  <td className="px-5 py-3.5 text-gray-600 text-xs">
                    {r?.employee?.designation?.title ?? "—"}
                  </td>
                  <td className="px-5 py-3.5">
                    <span className="inline-flex items-center gap-1 text-amber-600">
                      <Star className="h-3.5 w-3.5 fill-amber-400" />
                      {r?.rating ?? "—"}
                    </span>
                  </td>
                  <td className="px-5 py-3.5">
                    <div className="flex flex-wrap gap-1">
                      {r?.isSalaryAdjustmentRecommended && (
                        <Badge className="text-[10px] bg-green-50 text-green-700 border-green-200 border font-medium px-1.5">
                          Salary +{r?.salaryIncrementAmount ?? "?"} {r?.employee?.currencyType || "USD"}
                        </Badge>
                      )}
                      {r?.isPromotionRecommended && (
                        <Badge className="text-[10px] bg-purple-50 text-purple-700 border-purple-200 border font-medium px-1.5">
                          Promotion
                        </Badge>
                      )}
                      {!r?.isSalaryAdjustmentRecommended && !r?.isPromotionRecommended && (
                        <span className="text-xs text-gray-400">None</span>
                      )}
                    </div>
                  </td>
                  <td className="px-5 py-3.5">
                    <Badge className={`inline-flex items-center gap-1 text-[10px] font-semibold px-2 py-0.5 border ${cfg.className}`}>
                      <Icon className="h-3 w-3" />
                      {isFinalApproval ? "Final Approval Required" : cfg.label}
                    </Badge>
                  </td>
                  <td className="px-5 py-3.5">
                    <div className="flex items-center justify-end gap-2">
                      <Button
                        size="sm"
                        variant="ghost"
                        className="h-8 w-8 p-0 text-slate-400 hover:text-indigo-600 hover:bg-indigo-50 rounded-full"
                        onClick={() => openDetail(r)}
                        title="View Details"
                      >
                        <Eye className="h-4 w-4" />
                      </Button>
                      {canAct(r) && (
                        <>
                          <Button
                            size="sm"
                            variant="outline"
                            className="h-8 gap-1 text-rose-700 border-rose-200 hover:bg-rose-50 text-xs px-3 rounded-lg"
                            onClick={() => openAction(r, "correct")}
                          >
                            <AlertCircle className="h-3.5 w-3.5" />
                            Request Correction
                          </Button>
                          <Button
                            size="sm"
                            className="h-8 gap-1 bg-emerald-600 hover:bg-emerald-700 text-white text-xs px-3 rounded-lg"
                            onClick={() => openAction(r, "approve")}
                          >
                            <CheckCircle2 className="h-3.5 w-3.5" />
                            {isFinalApproval ? "Final Approve" : "Approve"}
                          </Button>
                        </>
                      )}
                      {!TERMINAL_ADHOC_STATUSES.includes(r?.status) && r?.cancelWithdrawStatus !== "PENDING_APPROVAL" && (
                        <Button
                          size="sm"
                          variant="outline"
                          className="h-8 gap-1 text-slate-600 border-slate-200 hover:bg-slate-50 text-xs px-3 rounded-lg"
                          onClick={() => openCancelOnBehalf(r)}
                          title="Cancel or withdraw this review on behalf of the supervisor"
                        >
                          <XCircle className="h-3.5 w-3.5" />
                          Cancel / Withdraw
                        </Button>
                      )}
                    </div>
                  </td>
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>

      {/* Pagination */}
      <PaginationComponent
        currentPage={page}
        totalPages={totalPages}
        itemsPerPage={pageSize}
        totalItems={totalCount}
        onPageChange={setPage}
        onItemsPerPageChange={(v) => {
          setPageSize(v);
          setPage(1);
        }}
      />
    </>
  );
}