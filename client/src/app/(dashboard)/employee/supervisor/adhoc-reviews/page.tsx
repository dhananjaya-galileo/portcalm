"use client";

import { useEffect, useState, useMemo } from "react";
import {
  getMySubordinates,
  getMyAdhocReviews,
  createAdhocReview,
  resubmitAdhocReview,
  requestAdhocCancelWithdraw,
  getDepartments,
} from "@/api/hris";
import { CancelWithdrawDialog } from "@/components/modules/shared/CancelWithdrawDialog";
import { getCurrentCycleStartDate } from "@/api/payroll";
import {
  TrendingUp,
  Loader2,
  Search,
  User,
  Plus,
  Star,
  CheckCircle2,
  Clock,
  AlertCircle,
  Eye,
  XCircle,
  Pencil,
  Info,
  ChevronsUpDown,
  Check,
  ChevronLeft,
  ChevronRight,
} from "lucide-react";
import { Tooltip, TooltipContent, TooltipTrigger, TooltipProvider } from "@/components/ui/tooltip";
import { ExecutiveApprovalPageHeader } from "@/components/modules/executive/ExecutiveApprovalPageHeader";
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
import {
  Pagination,
  PaginationContent,
  PaginationItem,
  PaginationLink,
  PaginationNext,
  PaginationPrevious,
} from "@/components/ui/pagination";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/popover";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { Checkbox } from "@/components/ui/checkbox";
import toast from "react-hot-toast";
import { useRouter } from "next/navigation";
import React from "react";

const STATUS_LABELS: Record<string, { label: string; className: string; icon: any }> = {
  PENDING_EMPLOYEE_ACKNOWLEDGEMENT: { label: "Pending Emp. Ack", className: "bg-amber-50 text-amber-700 border-amber-200", icon: Clock },
  PENDING_DIVISION_APPROVAL: { label: "Pending DH Approval", className: "bg-blue-50 text-blue-700 border-blue-200", icon: Eye },
  CORRECTION_REQUIRED: { label: "Correction Required", className: "bg-rose-50 text-rose-700 border-rose-200", icon: AlertCircle },
  PENDING_EMPLOYEE_FINAL_SIGN_OFF: { label: "Pending Final Sign-off", className: "bg-orange-50 text-orange-700 border-orange-200", icon: Pencil },
  PENDING_DIVISION_FINAL_APPROVAL: { label: "Pending Final DH Approval", className: "bg-indigo-50 text-indigo-700 border-indigo-200", icon: Eye },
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

const CRITERIA_LABELS = [
  { key: "attendance", label: "Attendance" },
  { key: "punctuality", label: "Punctuality" },
  { key: "knowledgeOfWork", label: "Knowledge of Work" },
  { key: "acceptingResponsibilities", label: "Accepting Responsibilities" },
  { key: "teamwork", label: "Teamwork" },
  { key: "willingnessToImprove", label: "Willingness to Improve" },
  { key: "adherenceToRules", label: "Adherence to Rules" },
  { key: "contributionToCompanyProgress", label: "Contribution to Progress" },
];

export default function SupervisorAdhocReviewsPage() {
  const router = useRouter();

  // Subordinates tab state
  const [subordinates, setSubordinates] = useState<any[]>([]);
  const [totalSubordinates, setTotalSubordinates] = useState(0);
  const [reviews, setReviews] = useState<any[]>([]);
  const [loading, setLoading] = useState(true);
  const [search, setSearch] = useState("");
  const [page, setPage] = useState(1);
  const [pageSize, setPageSize] = useState(10);

  // Top-level tab: browse subordinates, or browse my reviews by status (each backend-paginated)
  const [activeTab, setActiveTab] = useState<"subordinates" | "IN_PROGRESS" | "APPROVED" | "CANCELLED">("subordinates");
  const [reviewList, setReviewList] = useState<any[]>([]);
  const [reviewTotal, setReviewTotal] = useState(0);
  const [reviewPage, setReviewPage] = useState(1);
  const [reviewPageSize, setReviewPageSize] = useState(10);
  const [reviewLoading, setReviewLoading] = useState(false);

  // Designations for promotion dropdown
  const [designations, setDesignations] = useState<any[]>([]);
  // Create dialog
  const [createOpen, setCreateOpen] = useState(false);
  const [selectedEmployee, setSelectedEmployee] = useState<any>(null);
  const [resubmittingReviewId, setResubmittingReviewId] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);

  // Cancel / Withdraw dialog
  const [cwTarget, setCwTarget] = useState<any>(null);
  const [cwOpen, setCwOpen] = useState(false);
  const [cwSubmitting, setCwSubmitting] = useState(false);

  // Form state
  const [rating, setRating] = useState(3);
  const [remarks, setRemarks] = useState("");
  const [isPromotion, setIsPromotion] = useState(false);
  const [isSalaryAdj, setIsSalaryAdj] = useState(false);
  const [salaryAmount, setSalaryAmount] = useState("");
  const [designationId, setDesignationId] = useState("");
  const [effectiveDate, setEffectiveDate] = useState("");
  const [desigSearchQuery, setDesigSearchQuery] = useState("");
  const [openDesigCombobox, setOpenDesigCombobox] = useState(false);
  const [criteria, setCriteria] = useState<Record<string, number>>({
    attendance: 3, punctuality: 3, knowledgeOfWork: 3,
    acceptingResponsibilities: 3, teamwork: 3, willingnessToImprove: 3,
    adherenceToRules: 3, contributionToCompanyProgress: 3,
  });

  const fetchData = async () => {
    setLoading(true);
    try {
      const [subRes, revRes] = await Promise.all([
        getMySubordinates({
          page,
          limit: pageSize,
          search: search.trim() || undefined
        }),
        // Fetched broadly (not the per-status paginated endpoint) purely to join each
        // subordinate row with their latest review — team sizes are small, so this
        // stays cheap without needing a dedicated per-subordinate lookup endpoint.
        getMyAdhocReviews({ status: "ALL", limit: 1000 }),
      ]);
      setSubordinates(Array.isArray(subRes?.data) ? subRes.data : []);
      setTotalSubordinates(subRes?.pagination?.total ?? 0);
      setReviews(Array.isArray(revRes?.data) ? revRes.data : []);
    } catch (e) {
      console.error(e);
    } finally {
      setLoading(false);
    }
  };

  const fetchReviewsForTab = async () => {
    if (activeTab === "subordinates") return;
    setReviewLoading(true);
    try {
      const res = await getMyAdhocReviews({ status: activeTab, page: reviewPage, limit: reviewPageSize });
      setReviewList(Array.isArray(res?.data) ? res.data : []);
      setReviewTotal(res?.pagination?.total ?? 0);
    } catch (e) {
      console.error(e);
    } finally {
      setReviewLoading(false);
    }
  };

  useEffect(() => {
    fetchReviewsForTab();
  }, [activeTab, reviewPage, reviewPageSize]);

  const fetchDesignations = async () => {
    try {
      const res = await getDepartments();
      const desigs = (res?.data ?? []).flatMap((d: any) =>
        (d.designations ?? []).map((ds: any) => ({ ...ds, departmentId: d.id }))
      );
      setDesignations(desigs);
    } catch (_) { }
  };

  useEffect(() => {
    fetchDesignations();
  }, []);

  const fetchCycleStartDateForEmployee = async (emp: any): Promise<string> => {
    try {
      const now = new Date();
      const res = await getCurrentCycleStartDate(now.getMonth() + 1, now.getFullYear(), emp?.subdivisionCode);
      if (res?.data?.startDate) return res.data.startDate.split("T")[0];
    } catch (_) { }
    return "";
  };

  useEffect(() => {
    const timer = setTimeout(() => {
      fetchData();
    }, 300);
    return () => clearTimeout(timer);
  }, [page, pageSize, search]);

  const totalPages = Math.ceil(totalSubordinates / pageSize) || 1;

  const filteredDesignations = useMemo(() => {
    const empDeptId = selectedEmployee?.departmentId || selectedEmployee?.department?.id;
    const pool = designations.filter((d: any) => !empDeptId || d.departmentId === empDeptId);
    if (!desigSearchQuery.trim()) return pool;
    const q = desigSearchQuery.toLowerCase();
    return pool.filter(d =>
      (d.title || "").toLowerCase().includes(q) ||
      (d.level || "").toLowerCase().includes(q)
    );
  }, [designations, desigSearchQuery, selectedEmployee]);

  const openCreate = async (emp: any) => {
    setSelectedEmployee(emp);
    setRating(3);
    setRemarks("");
    setIsPromotion(false);
    setIsSalaryAdj(false);
    setSalaryAmount("");
    setDesignationId("");
    setEffectiveDate("");
    setCriteria({ attendance: 3, punctuality: 3, knowledgeOfWork: 3, acceptingResponsibilities: 3, teamwork: 3, willingnessToImprove: 3, adherenceToRules: 3, contributionToCompanyProgress: 3 });
    setResubmittingReviewId(null);
    setDesigSearchQuery("");
    setOpenDesigCombobox(false);
    setCreateOpen(true);
    const cycleStart = await fetchCycleStartDateForEmployee(emp);
    setEffectiveDate(cycleStart);
  };

  const openResubmit = async (emp: any, review: any) => {
    setSelectedEmployee(emp);
    setResubmittingReviewId(review.id);
    setRating(review.rating || 3);
    setRemarks(review.remarks || "");
    setIsPromotion(review.isPromotionRecommended || false);
    setIsSalaryAdj(review.isSalaryAdjustmentRecommended || false);
    setSalaryAmount(String(review.salaryIncrementAmount || ""));
    setDesignationId(review.recommendedDesignationId || "");
    setEffectiveDate("");

    if (review.evaluationData?.criteria) {
      setCriteria(review.evaluationData.criteria);
    }

    setCreateOpen(true);
    const cycleStart = await fetchCycleStartDateForEmployee(emp);
    setEffectiveDate(cycleStart);
  };

  const handleSubmit = async () => {
    if (!selectedEmployee) return;
    if (rating < 1 || rating > 5) { toast.error("Rating must be 1-5"); return; }
    if (!isSalaryAdj && !isPromotion) {
      toast.error("Please select at least one recommendation: Salary Adjustment or Promotion.");
      return;
    }
    if (isSalaryAdj && (!salaryAmount || isNaN(Number(salaryAmount)) || Number(salaryAmount) <= 0)) {
      toast.error("Enter a valid salary increment amount"); return;
    }
    if (isPromotion && !designationId) {
      toast.error("Please select a recommended designation for the promotion.");
      return;
    }
    setSubmitting(true);
    try {
      const payload = {
        employeeId: selectedEmployee.id,
        rating,
        reviewPeriod: `Adhoc - ${new Date().toLocaleDateString("en-US", { month: "long", year: "numeric" })}`,
        remarks,
        isPromotionRecommended: isPromotion,
        isSalaryAdjustmentRecommended: isSalaryAdj,
        salaryIncrementAmount: isSalaryAdj ? Number(salaryAmount) : undefined,
        recommendedDesignationId: isPromotion && designationId ? designationId : undefined,
        effectiveDate: effectiveDate || undefined,
        evaluation: {
          criteria,
          outcome: {
            promotionRecommended: isPromotion,
            salaryAdjustmentRecommended: isSalaryAdj,
            salaryIncrementAmount: isSalaryAdj ? Number(salaryAmount) : null,
            probationStatus: null,
            recommendedDesignationId: isPromotion && designationId ? designationId : undefined,
            effectiveDate: effectiveDate || undefined,
          },
          meta: {
            evaluationDate: new Date().toISOString().split("T")[0],
            periodLabel: "Ad-hoc Evaluation",
            feedback: remarks,
          },
        },
      };

      const res = resubmittingReviewId
        ? await resubmitAdhocReview(resubmittingReviewId, payload)
        : await createAdhocReview(payload);

      if ((res as any)?.success || (res as any)?.id) {
        toast.success(resubmittingReviewId ? "Adhoc review resubmitted!" : "Adhoc review submitted! Employee will be notified to acknowledge.");
        setCreateOpen(false);
        fetchData();
      } else {
        toast.error((res as any)?.message ?? "Failed to save review");
      }
    } catch (err: any) {
      toast.error(err?.message ?? "Failed to create review");
    } finally {
      setSubmitting(false);
    }
  };

  const getReviewForEmployee = (employeeId: string) =>
    reviews.find((r: any) => r?.employeeId === employeeId);

  const openCancelWithdraw = (review: any) => {
    setCwTarget(review);
    setCwOpen(true);
  };

  const handleCancelWithdraw = async (type: "CANCEL" | "WITHDRAW", reason: string) => {
    if (!cwTarget) return;
    setCwSubmitting(true);
    try {
      const res = await requestAdhocCancelWithdraw(cwTarget.id, reason, type);
      if ((res as any)?.success) {
        toast.success(
          `Request to ${type === "WITHDRAW" ? "withdraw" : "cancel"} submitted. Awaiting Division Head approval.`,
        );
        setCwOpen(false);
        fetchData();
      } else {
        toast.error((res as any)?.message ?? "Failed to submit request");
      }
    } catch (err: any) {
      toast.error(err?.message ?? "Failed to submit request");
    } finally {
      setCwSubmitting(false);
    }
  };

  return (
    <div className="min-h-screen bg-gradient-to-b from-slate-50 to-white">
      <div className="mx-auto space-y-6">

        <ExecutiveApprovalPageHeader
          badge={
            <span className="inline-flex items-center gap-2 px-3 py-1 rounded-full bg-violet-50 text-violet-700 text-xs font-medium border border-violet-100 mb-2">
              <TrendingUp className="h-3 w-3" />
              Supervisor · Adhoc Review
            </span>
          }
          title="Adhoc Performance Evaluations"
          description="Initiate salary / promotion recommendations for your subordinates outside regular cycles."
        />

        {/* Stats bar */}
        <div className="grid grid-cols-2 sm:grid-cols-5 gap-3">
          {[
            { label: "Subordinates", value: totalSubordinates, color: "bg-slate-50 border-slate-200 text-slate-700", tab: "subordinates" as const },
            { label: "In Progress", value: reviews.filter((r: any) => !TERMINAL_ADHOC_STATUSES.includes(r?.status)).length, color: "bg-amber-50 border-amber-200 text-amber-700", tab: "IN_PROGRESS" as const },
            { label: "Cancelled/Withdrawn", value: reviews.filter((r: any) => r?.status === "CANCELLED").length, color: "bg-rose-50 border-rose-200 text-rose-700", tab: "CANCELLED" as const },
            { label: "Approved", value: reviews.filter((r: any) => r?.status === "APPROVED_BY_DIVISION").length, color: "bg-emerald-50 border-emerald-200 text-emerald-700", tab: "APPROVED" as const },
            { label: "Total Reviews", value: reviews.length, color: "bg-violet-50 border-violet-200 text-violet-700", tab: null },
          ].map((s) => (
            <div
              key={s.label}
              className={`rounded-xl border p-4 ${s.color} ${s.tab ? "cursor-pointer transition-all hover:shadow-md hover:scale-[1.02] active:scale-[0.98]" : ""}`}
              onClick={() => {
                if (!s.tab) return;
                setActiveTab(s.tab);
                setReviewPage(1);
              }}
            >
              <p className="text-2xl font-bold">{s.value}</p>
              <p className="text-xs font-medium mt-0.5 opacity-80">{s.label}</p>
            </div>
          ))}
        </div>

        <Tabs value={activeTab} onValueChange={(v) => { setActiveTab(v as typeof activeTab); setReviewPage(1); }} className="w-full">
          <TabsList className="bg-slate-100 p-1 rounded-lg">
            <TabsTrigger value="subordinates" className="px-4 py-1.5 text-xs font-medium rounded-md data-[state=active]:bg-white data-[state=active]:shadow-sm">
              Subordinates
            </TabsTrigger>
            <TabsTrigger value="IN_PROGRESS" className="px-4 py-1.5 text-xs font-medium rounded-md data-[state=active]:bg-white data-[state=active]:shadow-sm">
              In Progress
            </TabsTrigger>
            <TabsTrigger value="CANCELLED" className="px-4 py-1.5 text-xs font-medium rounded-md data-[state=active]:bg-white data-[state=active]:shadow-sm">
              Cancelled / Withdrawn
            </TabsTrigger>
            <TabsTrigger value="APPROVED" className="px-4 py-1.5 text-xs font-medium rounded-md data-[state=active]:bg-white data-[state=active]:shadow-sm">
              Approved
            </TabsTrigger>
          </TabsList>

          <TabsContent value="subordinates" className="mt-4">
            {/* Subordinates Table */}
            <div className="bg-white rounded-xl border border-gray-200 shadow-sm overflow-hidden">
              <div className="px-5 py-4 border-b border-gray-100 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                <h2 className="text-sm font-semibold text-gray-800">My Subordinates</h2>
                <div className="relative w-full sm:w-72">
                  <Search className="absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-gray-400" />
                  <Input
                    placeholder="Search by name or ID..."
                    value={search}
                    onChange={(e) => { setSearch(e.target.value); setPage(1); }}
                    className="pl-9 h-9"
                  />
                </div>
              </div>

              {loading ? (
                <div className="p-12 flex flex-col items-center gap-3 text-gray-400">
                  <Loader2 className="h-8 w-8 animate-spin" />
                  <span>Loading subordinates...</span>
                </div>
              ) : subordinates.length === 0 ? (
                <div className="p-12 text-center text-gray-500">
                  <User className="h-12 w-12 mx-auto text-gray-300 mb-3" />
                  <p className="font-medium">No subordinates found</p>
                </div>
              ) : (
                <>
                  <div className="overflow-x-auto">
                    <table className="w-full text-sm">
                      <thead className="bg-slate-50/80 text-slate-500">
                        <tr>
                          <th className="px-5 py-3 text-left font-medium">Employee</th>
                          <th className="px-5 py-3 text-left font-medium">Employee No</th>
                          <th className="px-5 py-3 text-left font-medium">Designation</th>
                          <th className="px-5 py-3 text-left font-medium">Employee Type</th>
                          <th className="px-5 py-3 text-left font-medium">Email</th>
                          <th className="px-5 py-3 text-left font-medium">Adhoc Review Status</th>
                          <th className="px-5 py-3 text-right font-medium">Action</th>
                        </tr>
                      </thead>
                      <tbody>
                        {subordinates.map((emp: any, i: number) => {
                          const review = getReviewForEmployee(emp.id);
                          const isFinished = review?.isFinished;
                          const statusCfg = isFinished
                            ? { label: "Completed — GM Signed", className: "bg-emerald-100 text-emerald-800 border-emerald-200", icon: CheckCircle2 }
                            : review ? STATUS_LABELS[review.status] : null;
                          const StatusIcon = statusCfg?.icon;
                          const canCreate = !review || isFinished || review.status === "REJECTED" || review.status === "CANCELLED";
                          const isPendingCancel = review?.cancelWithdrawStatus === "PENDING_APPROVAL";
                          const canCancelWithdraw =
                            review && !isFinished && !TERMINAL_ADHOC_STATUSES.includes(review.status) && !isPendingCancel;
                          return (
                            <tr key={emp.id ? `${emp.id}-${i}` : i} className="border-t border-gray-100 hover:bg-slate-50/40 transition-colors">
                              <td className="px-5 py-3.5">
                                <div className="flex items-center gap-2.5">
                                  <span className="flex h-8 w-8 items-center justify-center rounded-full bg-violet-100 text-violet-700 font-bold text-xs flex-shrink-0">
                                    {emp?.fullName?.charAt(0) ?? "?"}
                                  </span>
                                  <div className="flex items-center gap-2">
                                    <span className="font-medium text-gray-900">{emp?.fullName ?? "—"}</span>
                                    {emp.activeCarder === false && (
                                      <TooltipProvider>
                                        <Tooltip>
                                          <TooltipTrigger asChild>
                                            <span className="relative flex h-2 w-2">
                                              <span className="animate-ping absolute inline-flex h-full w-full rounded-full bg-rose-400 opacity-75"></span>
                                              <span className="relative inline-flex rounded-full h-2 w-2 bg-rose-500"></span>
                                            </span>
                                          </TooltipTrigger>
                                          <TooltipContent className="bg-slate-900 text-white border-none shadow-xl">
                                            <p className="text-xs font-semibold">Inactive Employee</p>
                                          </TooltipContent>
                                        </Tooltip>
                                      </TooltipProvider>
                                    )}
                                  </div>
                                </div>
                              </td>
                              <td className="px-5 py-3.5 font-mono text-xs text-slate-500">
                                {emp?.employeeNo ?? emp?.employeeId ?? "—"}
                              </td>
                              <td className="px-5 py-3.5 text-gray-600 text-xs">
                                {emp?.designation?.title ?? "—"}
                              </td>
                              <td className="px-5 py-3.5">
                                <span className={`inline-flex items-center px-2 py-0.5 rounded-full text-[10px] font-semibold border ${emp?.isExpat ? "bg-blue-50 text-blue-700 border-blue-200" : "bg-emerald-50 text-emerald-700 border-emerald-200"}`}>
                                  {emp?.isExpat ? "Expat" : "Local"}
                                </span>
                              </td>
                              <td className="px-5 py-3.5 text-gray-600 text-xs">
                                {emp?.email ?? "—"}
                              </td>
                              <td className="px-5 py-3.5">
                                <div className="flex flex-col gap-1 items-start">
                                  {statusCfg && StatusIcon ? (
                                    <Badge className={`inline-flex items-center gap-1 text-[10px] font-semibold px-2 py-0.5 border ${statusCfg.className}`}>
                                      <StatusIcon className="h-3 w-3" />
                                      {statusCfg.label}
                                    </Badge>
                                  ) : (
                                    <span className="text-xs text-gray-400">No active review</span>
                                  )}
                                  {isPendingCancel && (
                                    <>
                                      <Badge className="inline-flex items-center gap-1 text-[10px] font-semibold px-2 py-0.5 border bg-orange-50 text-orange-700 border-orange-200">
                                        <Clock className="h-3 w-3" />
                                        {review?.cancelWithdrawType === "WITHDRAW" ? "Withdrawal" : "Cancellation"} Pending DH Approval
                                      </Badge>
                                      {review?.cancelWithdrawRequestedBy?.name && (
                                        <span className="text-[10px] text-gray-400">
                                          by {review.cancelWithdrawRequestedBy.name}
                                          {review.cancelWithdrawRequestedBy.role && ` (${CANCEL_WITHDRAW_ROLE_LABELS[review.cancelWithdrawRequestedBy.role] ?? review.cancelWithdrawRequestedBy.role})`}
                                        </span>
                                      )}
                                    </>
                                  )}
                                  {review?.status === "CANCELLED" && review?.cancelWithdrawRequestedBy?.name && (
                                    <span className="text-[10px] text-gray-400">
                                      by {review.cancelWithdrawRequestedBy.name}
                                      {review.cancelWithdrawRequestedBy.role && ` (${CANCEL_WITHDRAW_ROLE_LABELS[review.cancelWithdrawRequestedBy.role] ?? review.cancelWithdrawRequestedBy.role})`}
                                      {review?.cancelWithdrawRequestedAt && ` on ${new Date(review.cancelWithdrawRequestedAt).toLocaleDateString()}`}
                                    </span>
                                  )}
                                </div>
                              </td>
                              <td className="px-5 py-3.5 text-right">
                                <div className="flex items-center justify-end gap-2">
                                  {review?.status === "CORRECTION_REQUIRED" ? (
                                    <Button
                                      size="sm"
                                      variant="outline"
                                      className="h-8 gap-1.5 border-rose-200 text-rose-700 hover:bg-rose-50 text-xs px-3 rounded-lg animate-pulse"
                                      onClick={() => openResubmit(emp, review)}
                                      disabled={emp.activeCarder === false}
                                    >
                                      <AlertCircle className="h-3.5 w-3.5" /> Resubmit Correction
                                    </Button>
                                  ) : (
                                    <TooltipProvider>
                                      <Tooltip>
                                        <TooltipTrigger asChild>
                                          <div className="inline-block">
                                            <Button
                                              size="sm"
                                              variant={canCreate ? "default" : "outline"}
                                              className={canCreate
                                                ? "h-8 gap-1.5 bg-violet-600 hover:bg-violet-700 text-white text-xs px-3 rounded-lg"
                                                : "h-8 gap-1.5 text-xs px-3 rounded-lg"}
                                              onClick={() => (canCreate && emp.activeCarder !== false) ? openCreate(emp) : undefined}
                                              disabled={!canCreate || emp.activeCarder === false}
                                            >
                                              {canCreate ? <><Plus className="h-3.5 w-3.5" /> Initiate Review</> : <><Clock className="h-3.5 w-3.5" /> In Progress</>}
                                            </Button>
                                          </div>
                                        </TooltipTrigger>
                                        {emp.activeCarder === false && (
                                          <TooltipContent className="bg-slate-900 text-white border-none shadow-xl">
                                            <p className="text-xs font-semibold">Employee is inactive</p>
                                          </TooltipContent>
                                        )}
                                      </Tooltip>
                                    </TooltipProvider>
                                  )}
                                  {canCancelWithdraw && (
                                    <Button
                                      size="sm"
                                      variant="outline"
                                      className="h-8 gap-1.5 border-rose-200 text-rose-700 hover:bg-rose-50 text-xs px-3 rounded-lg"
                                      onClick={() => openCancelWithdraw(review)}
                                    >
                                      <XCircle className="h-3.5 w-3.5" /> Cancel / Withdraw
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

                  {/* Premium Pagination Footer */}
                  <div className="px-6 py-5 border-t border-gray-100 bg-white flex flex-col sm:flex-row items-center justify-between gap-4">
                    <div className="text-sm text-slate-500 font-medium">
                      Showing <span className="text-slate-900 font-bold">{totalSubordinates > 0 ? (page - 1) * pageSize + 1 : 0}</span> to{" "}
                      <span className="text-slate-900 font-bold">{Math.min(page * pageSize, totalSubordinates)}</span> of{" "}
                      <span className="text-slate-900 font-bold">{totalSubordinates}</span> entries
                    </div>

                    <div className="flex items-center gap-6">
                      <div className="flex items-center gap-3">
                        <span className="text-sm text-slate-500 font-medium">Rows:</span>
                        <select
                          value={pageSize}
                          onChange={(e) => {
                            setPageSize(Number(e.target.value));
                            setPage(1);
                          }}
                          className="h-9 px-2 rounded-lg border border-slate-200 bg-white text-sm font-semibold focus:outline-none focus:ring-2 focus:ring-blue-500/20 transition-all cursor-pointer"
                        >
                          {[5, 10, 20, 50].map((opt) => (
                            <option key={opt} value={opt}>{opt}</option>
                          ))}
                        </select>
                      </div>

                      <Pagination className="w-auto m-0 justify-end">
                        <PaginationContent className="gap-1">
                          <PaginationItem>
                            <PaginationPrevious
                              href="#"
                              onClick={(e) => { e.preventDefault(); if (page > 1) setPage(page - 1); }}
                              className={page <= 1 ? "pointer-events-none opacity-40 h-9 px-3 rounded-lg" : "cursor-pointer h-9 px-3 rounded-lg border-slate-200 text-slate-600 hover:bg-slate-50"}
                            />
                          </PaginationItem>

                          {Array.from({ length: totalPages }, (_, i) => i + 1)
                            .filter(p => p === 1 || p === totalPages || Math.abs(p - page) <= 1)
                            .map((p, index, arr) => (
                              <React.Fragment key={p}>
                                {index > 0 && arr[index - 1] !== p - 1 && (
                                  <PaginationItem>
                                    <span className="px-2 text-slate-400">...</span>
                                  </PaginationItem>
                                )}
                                <PaginationItem>
                                  <PaginationLink
                                    href="#"
                                    onClick={(e) => { e.preventDefault(); setPage(p); }}
                                    isActive={page === p}
                                    className={`h-9 w-9 rounded-lg text-sm font-bold transition-all ${page === p
                                      ? "bg-blue-600 hover:bg-blue-700 text-white border-blue-600 shadow-md shadow-blue-100"
                                      : "border-slate-200 text-slate-600 hover:bg-slate-50"
                                      }`}
                                  >
                                    {p}
                                  </PaginationLink>
                                </PaginationItem>
                              </React.Fragment>
                            ))}

                          <PaginationItem>
                            <PaginationNext
                              href="#"
                              onClick={(e) => { e.preventDefault(); if (page < totalPages) setPage(page + 1); }}
                              className={page >= totalPages ? "pointer-events-none opacity-40 h-9 px-3 rounded-lg" : "cursor-pointer h-9 px-3 rounded-lg border-slate-200 text-slate-600 hover:bg-slate-50"}
                            />
                          </PaginationItem>
                        </PaginationContent>
                      </Pagination>
                    </div>
                  </div>
                </>
              )}
            </div>
          </TabsContent>

          {(["IN_PROGRESS", "CANCELLED", "APPROVED"] as const).map((tab) => (
            <TabsContent key={tab} value={tab} className="mt-4">
              <div className="bg-white rounded-xl border border-gray-200 shadow-sm overflow-hidden">
                <div className="px-5 py-4 border-b border-gray-100">
                  <h2 className="text-sm font-semibold text-gray-800">
                    {tab === "IN_PROGRESS" ? "Reviews In Progress" : tab === "CANCELLED" ? "Cancelled / Withdrawn Reviews" : "Approved Reviews"}
                  </h2>
                </div>

                {reviewLoading ? (
                  <div className="p-12 flex flex-col items-center gap-3 text-gray-400">
                    <Loader2 className="h-8 w-8 animate-spin" />
                    <span>Loading reviews...</span>
                  </div>
                ) : reviewList.length === 0 ? (
                  <div className="p-12 text-center text-gray-500">
                    <TrendingUp className="h-12 w-12 mx-auto text-gray-300 mb-3" />
                    <p className="font-medium">No reviews found</p>
                  </div>
                ) : (
                  <>
                    <div className="overflow-x-auto">
                      <table className="w-full text-sm">
                        <thead className="bg-slate-50/80 text-slate-500">
                          <tr>
                            <th className="px-5 py-3 text-left font-medium">Employee</th>
                            <th className="px-5 py-3 text-left font-medium">Rating</th>
                            <th className="px-5 py-3 text-left font-medium">Period</th>
                            <th className="px-5 py-3 text-left font-medium">Status</th>
                            <th className="px-5 py-3 text-right font-medium">Action</th>
                          </tr>
                        </thead>
                        <tbody>
                          {reviewList.map((review: any) => {
                            const isFinished = review?.isFinished;
                            const statusCfg = isFinished
                              ? { label: "Completed — GM Signed", className: "bg-emerald-100 text-emerald-800 border-emerald-200", icon: CheckCircle2 }
                              : STATUS_LABELS[review.status];
                            const StatusIcon = statusCfg?.icon;
                            const isPendingCancel = review?.cancelWithdrawStatus === "PENDING_APPROVAL";
                            const canCancelWithdraw =
                              !isFinished && !TERMINAL_ADHOC_STATUSES.includes(review.status) && !isPendingCancel;
                            return (
                              <tr key={review.id} className="border-t border-gray-100 hover:bg-slate-50/40 transition-colors">
                                <td className="px-5 py-3.5">
                                  <div className="flex items-center gap-2.5">
                                    <span className="flex h-8 w-8 items-center justify-center rounded-full bg-violet-100 text-violet-700 font-bold text-xs flex-shrink-0">
                                      {review?.employee?.fullName?.charAt(0) ?? "?"}
                                    </span>
                                    <span className="font-medium text-gray-900">{review?.employee?.fullName ?? "—"}</span>
                                  </div>
                                </td>
                                <td className="px-5 py-3.5">
                                  <span className="inline-flex items-center gap-1 text-amber-600">
                                    <Star className="h-3.5 w-3.5 fill-amber-400" />
                                    {review?.rating ?? "—"}
                                  </span>
                                </td>
                                <td className="px-5 py-3.5 text-gray-600 text-xs">{review?.reviewPeriod ?? "—"}</td>
                                <td className="px-5 py-3.5">
                                  <div className="flex flex-col gap-1 items-start">
                                    {statusCfg && StatusIcon && (
                                      <Badge className={`inline-flex items-center gap-1 text-[10px] font-semibold px-2 py-0.5 border ${statusCfg.className}`}>
                                        <StatusIcon className="h-3 w-3" />
                                        {statusCfg.label}
                                      </Badge>
                                    )}
                                    {isPendingCancel && (
                                      <>
                                        <Badge className="inline-flex items-center gap-1 text-[10px] font-semibold px-2 py-0.5 border bg-orange-50 text-orange-700 border-orange-200">
                                          <Clock className="h-3 w-3" />
                                          {review?.cancelWithdrawType === "WITHDRAW" ? "Withdrawal" : "Cancellation"} Pending DH Approval
                                        </Badge>
                                        {review?.cancelWithdrawRequestedBy?.name && (
                                          <span className="text-[10px] text-gray-400">
                                            by {review.cancelWithdrawRequestedBy.name}
                                            {review.cancelWithdrawRequestedBy.role && ` (${CANCEL_WITHDRAW_ROLE_LABELS[review.cancelWithdrawRequestedBy.role] ?? review.cancelWithdrawRequestedBy.role})`}
                                          </span>
                                        )}
                                      </>
                                    )}
                                    {review?.status === "CANCELLED" && review?.cancelWithdrawRequestedBy?.name && (
                                      <span className="text-[10px] text-gray-400">
                                        by {review.cancelWithdrawRequestedBy.name}
                                        {review.cancelWithdrawRequestedBy.role && ` (${CANCEL_WITHDRAW_ROLE_LABELS[review.cancelWithdrawRequestedBy.role] ?? review.cancelWithdrawRequestedBy.role})`}
                                        {review?.cancelWithdrawRequestedAt && ` on ${new Date(review.cancelWithdrawRequestedAt).toLocaleDateString()}`}
                                      </span>
                                    )}
                                  </div>
                                </td>
                                <td className="px-5 py-3.5 text-right">
                                  <div className="flex items-center justify-end gap-2">
                                    {review?.status === "CORRECTION_REQUIRED" && (
                                      <Button
                                        size="sm"
                                        variant="outline"
                                        className="h-8 gap-1.5 border-rose-200 text-rose-700 hover:bg-rose-50 text-xs px-3 rounded-lg animate-pulse"
                                        onClick={() => openResubmit(review.employee, review)}
                                      >
                                        <AlertCircle className="h-3.5 w-3.5" /> Resubmit Correction
                                      </Button>
                                    )}
                                    {canCancelWithdraw && (
                                      <Button
                                        size="sm"
                                        variant="outline"
                                        className="h-8 gap-1.5 border-rose-200 text-rose-700 hover:bg-rose-50 text-xs px-3 rounded-lg"
                                        onClick={() => openCancelWithdraw(review)}
                                      >
                                        <XCircle className="h-3.5 w-3.5" /> Cancel / Withdraw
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

                    {/* Pagination Footer */}
                    <div className="px-6 py-5 border-t border-gray-100 bg-white flex flex-col sm:flex-row items-center justify-between gap-4">
                      <div className="text-sm text-slate-500 font-medium">
                        Showing <span className="text-slate-900 font-bold">{reviewTotal > 0 ? (reviewPage - 1) * reviewPageSize + 1 : 0}</span> to{" "}
                        <span className="text-slate-900 font-bold">{Math.min(reviewPage * reviewPageSize, reviewTotal)}</span> of{" "}
                        <span className="text-slate-900 font-bold">{reviewTotal}</span> entries
                      </div>

                      <div className="flex items-center gap-6">
                        <div className="flex items-center gap-3">
                          <span className="text-sm text-slate-500 font-medium">Rows:</span>
                          <select
                            value={reviewPageSize}
                            onChange={(e) => { setReviewPageSize(Number(e.target.value)); setReviewPage(1); }}
                            className="h-9 px-2 rounded-lg border border-slate-200 bg-white text-sm font-semibold focus:outline-none focus:ring-2 focus:ring-blue-500/20 transition-all cursor-pointer"
                          >
                            {[5, 10, 20, 50].map((opt) => (
                              <option key={opt} value={opt}>{opt}</option>
                            ))}
                          </select>
                        </div>

                        <Pagination className="w-auto m-0 justify-end">
                          <PaginationContent className="gap-1">
                            <PaginationItem>
                              <PaginationPrevious
                                href="#"
                                onClick={(e) => { e.preventDefault(); if (reviewPage > 1) setReviewPage(reviewPage - 1); }}
                                className={reviewPage <= 1 ? "pointer-events-none opacity-40 h-9 px-3 rounded-lg" : "cursor-pointer h-9 px-3 rounded-lg border-slate-200 text-slate-600 hover:bg-slate-50"}
                              />
                            </PaginationItem>
                            <PaginationItem>
                              <span className="px-3 text-sm font-semibold text-slate-700">
                                Page {reviewPage} of {Math.ceil(reviewTotal / reviewPageSize) || 1}
                              </span>
                            </PaginationItem>
                            <PaginationItem>
                              <PaginationNext
                                href="#"
                                onClick={(e) => { e.preventDefault(); if (reviewPage < Math.ceil(reviewTotal / reviewPageSize)) setReviewPage(reviewPage + 1); }}
                                className={reviewPage >= Math.ceil(reviewTotal / reviewPageSize) ? "pointer-events-none opacity-40 h-9 px-3 rounded-lg" : "cursor-pointer h-9 px-3 rounded-lg border-slate-200 text-slate-600 hover:bg-slate-50"}
                              />
                            </PaginationItem>
                          </PaginationContent>
                        </Pagination>
                      </div>
                    </div>
                  </>
                )}
              </div>
            </TabsContent>
          ))}
        </Tabs>

        {/* Create Adhoc Review Dialog */}
        <Dialog open={createOpen} onOpenChange={(o) => !submitting && setCreateOpen(o)}>
          <DialogContent className="bg-white max-w-2xl md:max-w-4xl lg:max-w-6xl max-h-[90vh] overflow-y-auto rounded-2xl">
            <DialogHeader>
              <DialogTitle className="text-xl font-bold flex items-center gap-2">
                <TrendingUp className="h-5 w-5 text-violet-600" />
                {resubmittingReviewId ? "Resubmit Adhoc Evaluation" : "Initiate Adhoc Performance Evaluation"}
              </DialogTitle>
              <DialogDescription>
                For <span className="font-semibold text-gray-800">{selectedEmployee?.fullName}</span> — salary adjustment or promotion recommendation.
              </DialogDescription>
            </DialogHeader>

            <div className="space-y-5 py-2">
              {resubmittingReviewId && reviews.find(r => r.id === resubmittingReviewId)?.correctionDetails && (
                <div className="p-3 bg-rose-50 border border-rose-100 rounded-xl">
                  <p className="text-xs font-bold text-rose-700 flex items-center gap-1 mb-1">
                    <AlertCircle className="h-3 w-3" /> Correction Requested by Division Head
                  </p>
                  <p className="text-sm text-rose-800 italic">
                    "{reviews.find(r => r.id === resubmittingReviewId)?.correctionDetails}"
                  </p>
                </div>
              )}
              {/* Rating */}
              <div className="space-y-1.5">
                <Label>Overall Rating (1–5) <span className="text-red-500">*</span></Label>
                <div className="flex items-center gap-2">
                  {[1, 2, 3, 4, 5].map(n => (
                    <button
                      key={n}
                      type="button"
                      onClick={() => setRating(n)}
                      className={`p-2 rounded-lg transition-all ${rating >= n ? "text-amber-500" : "text-gray-300"}`}
                    >
                      <Star className={`h-6 w-6 ${rating >= n ? "fill-amber-400" : ""}`} />
                    </button>
                  ))}
                  <span className="ml-2 text-sm font-semibold text-gray-700">{rating}/5</span>
                </div>
              </div>

              {/* Criteria scores */}
              <div className="space-y-2">
                <Label>Evaluation Criteria</Label>
                <div className="grid grid-cols-2 gap-3">
                  {CRITERIA_LABELS.map(({ key, label }) => (
                    <div key={key} className="flex items-center justify-between rounded-lg border border-slate-100 bg-slate-50 px-3 py-2">
                      <span className="text-xs text-slate-600">{label}</span>
                      <Select
                        value={String(criteria[key])}
                        onValueChange={(v) => setCriteria(prev => ({ ...prev, [key]: Number(v) }))}
                      >
                        <SelectTrigger className="w-16 h-7 text-xs">
                          <SelectValue />
                        </SelectTrigger>
                        <SelectContent>
                          {[1, 2, 3, 4, 5].map(n => <SelectItem key={n} value={String(n)}>{n}</SelectItem>)}
                        </SelectContent>
                      </Select>
                    </div>
                  ))}
                </div>
              </div>

              {/* Recommendations */}
              <div className="rounded-xl border border-slate-200 p-4 space-y-4">
                <p className="text-sm font-semibold text-slate-800">Recommendations <span className="text-red-500">*</span></p>
                <div className="flex flex-col sm:flex-row sm:items-start gap-6">
                  <div className="space-y-4 flex-1">
                    <div className="flex items-center gap-3">
                      <Checkbox
                        id="salary"
                        checked={isSalaryAdj}
                        onCheckedChange={(v) => setIsSalaryAdj(!!v)}
                      />
                      <Label htmlFor="salary" className="cursor-pointer font-normal text-sm">Salary Adjustment Recommended</Label>
                    </div>
                    {isSalaryAdj && (
                      <div className="ml-7 space-y-1.5">
                        <Label className="text-xs">Increment Amount <span className="text-red-500">*</span></Label>
                        <Input
                          type="number"
                          placeholder="e.g. 500"
                          value={salaryAmount}
                          onChange={(e) => setSalaryAmount(e.target.value)}
                          className="h-9"
                        />
                      </div>
                    )}
                  </div>

                  <div className="space-y-4 flex-1">
                    <div className="flex items-center gap-3">
                      <Checkbox
                        id="promo"
                        checked={isPromotion}
                        onCheckedChange={(v) => setIsPromotion(!!v)}
                      />
                      <Label htmlFor="promo" className="cursor-pointer font-normal text-sm">Promotion Recommended</Label>
                    </div>
                    {isPromotion && (
                      <div className="ml-7 space-y-1.5">
                        <Label className="text-xs">Recommended Designation</Label>
                        <Popover open={openDesigCombobox} onOpenChange={setOpenDesigCombobox}>
                          <PopoverTrigger asChild>
                            <Button
                              variant="outline"
                              role="combobox"
                              aria-expanded={openDesigCombobox}
                              className="w-full h-9 justify-between rounded-lg border-gray-200 hover:bg-gray-50 font-normal text-left px-3"
                            >
                              <span className="truncate">
                                {designationId
                                  ? designations.find(d => d.id === designationId)?.title || "Select designation..."
                                  : "Select designation..."}
                              </span>
                              <ChevronsUpDown className="ml-2 h-4 w-4 shrink-0 opacity-50" />
                            </Button>
                          </PopoverTrigger>
                          <PopoverContent className="w-[--radix-popover-trigger-width] p-0 rounded-xl shadow-lg border-gray-100" align="start">
                            <div className="flex items-center border-b px-3">
                              <Search className="mr-2 h-4 w-4 shrink-0 opacity-50 text-gray-500" />
                              <input
                                className="flex h-10 w-full rounded-md bg-transparent py-3 text-sm outline-none placeholder:text-gray-500"
                                placeholder="Search designations..."
                                value={desigSearchQuery}
                                onChange={(e) => setDesigSearchQuery(e.target.value)}
                              />
                            </div>
                            <div className="max-h-[220px] overflow-y-auto p-1 custom-scrollbar">
                              {filteredDesignations.length === 0 ? (
                                <p className="py-6 text-center text-sm text-gray-500">No designation found.</p>
                              ) : (
                                filteredDesignations.map((d: any) => (
                                  <div
                                    key={d.id}
                                    className={`relative flex w-full cursor-pointer select-none items-center rounded-lg py-2 px-3 text-sm outline-none transition-colors ${designationId === d.id
                                      ? "bg-violet-50 text-violet-700 font-medium"
                                      : "text-gray-700 hover:bg-gray-100"
                                      }`}
                                    onClick={() => {
                                      setDesignationId(d.id);
                                      setOpenDesigCombobox(false);
                                      setDesigSearchQuery("");
                                    }}
                                  >
                                    <div className="flex flex-col flex-1">
                                      <span>{d.title}</span>
                                      <span className={`text-[10px] font-medium ${designationId === d.id ? "text-violet-500/80" : "text-gray-400"}`}>
                                        {d.level}
                                      </span>
                                    </div>
                                    {designationId === d.id && (
                                      <Check className="ml-auto h-4 w-4 text-violet-600" />
                                    )}
                                  </div>
                                ))
                              )}
                            </div>
                          </PopoverContent>
                        </Popover>
                      </div>
                    )}
                  </div>
                </div>
              </div>

              {/* Effective Date */}
              <div className="space-y-1.5">
                <Label>Proposed Effective Date <span className="text-gray-400 text-xs">(optional)</span></Label>
                <Input
                  type="date"
                  value={effectiveDate}
                  onChange={() => { }}
                  className="h-9 cursor-not-allowed"
                  readOnly
                />
              </div>

              {/* Remarks */}
              <div className="space-y-1.5">
                <Label>Supervisor Remarks / Justification</Label>
                <Textarea
                  placeholder="Explain the basis for this recommendation..."
                  value={remarks}
                  onChange={(e) => setRemarks(e.target.value)}
                  rows={3}
                />
              </div>
            </div>

            <DialogFooter className="gap-2">
              <Button variant="outline" onClick={() => setCreateOpen(false)} disabled={submitting}>Cancel</Button>
              <Button
                onClick={handleSubmit}
                disabled={submitting || (!isSalaryAdj && !isPromotion)}
                className="bg-violet-600 hover:bg-violet-700 text-white gap-2"
              >
                {submitting ? <Loader2 className="h-4 w-4 animate-spin" /> : <TrendingUp className="h-4 w-4" />}
                {resubmittingReviewId ? "Resubmit for Final Sign-off" : "Submit"}
              </Button>
            </DialogFooter>
          </DialogContent>
        </Dialog>

        <CancelWithdrawDialog
          open={cwOpen}
          onOpenChange={setCwOpen}
          submitting={cwSubmitting}
          subjectLabel={cwTarget ? `Adhoc review for ${cwTarget?.employee?.fullName ?? "this employee"}` : undefined}
          onSubmit={handleCancelWithdraw}
        />

      </div>
    </div>
  );
}
