"use client";

import { useEffect, useState, useMemo, useRef, Suspense } from "react";
import {
  getMyReviews,
  resubmitPerformanceReview,
  requestPerformanceReviewCancelWithdraw,
} from "@/api/hris";
import { CancelWithdrawDialog } from "@/components/modules/shared/CancelWithdrawDialog";
import {
  FileCheck,
  Loader2,
  Search,
  ChevronLeft,
  ChevronRight,
  Star,
  Calendar,
  User,
  Hash,
  ClipboardList,
  GraduationCap,
  AlertCircle,
  Pencil,
  Eye,
  Clock,
  IdCard,
  Mail,
  FileText,
  CheckCircle2,
  XCircle,
  Ban,
} from "lucide-react";
import { useRouter } from "next/navigation";
import { useUrlFilters } from "@/hooks/useUrlFilters";
import { Input } from "@/components/ui/input";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { Label } from "@/components/ui/label";
import { Checkbox } from "@/components/ui/checkbox";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { ExecutiveApprovalPageHeader } from "@/components/modules/executive/ExecutiveApprovalPageHeader";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import toast from "react-hot-toast";

const PAGE_SIZES = [5, 10, 15, 20];
const STATUS_OPTIONS = [
  { value: "all", label: "All statuses" },
  { value: "DRAFT", label: "Draft" },
  { value: "PENDING_EMPLOYEE_ACKNOWLEDGEMENT", label: "Pending Emp Ack" },
  { value: "PENDING_DIVISION_APPROVAL", label: "Pending Div Head" },
  { value: "CORRECTION_REQUIRED", label: "Needs Correction" },
  { value: "APPROVED_BY_DIVISION", label: "Approved" },
  { value: "REJECTED", label: "Rejected" },
];

const REVIEW_TYPE_OPTIONS = [
  { value: "all", label: "All types" },
  { value: "PROBATION", label: "Probation" },
  { value: "CONTRACT_RENEWAL", label: "Contract Renewal" },
  { value: "ANNUAL_PERFORMANCE", label: "Annual Performance" },
];

const TERMINAL_REVIEW_STATUSES = ["APPROVED_BY_DIVISION", "REJECTED", "CANCELLED"];

import {
  Tooltip,
  TooltipContent,
  TooltipProvider,
  TooltipTrigger
} from "@/components/ui/tooltip";

function StatusBadge({ status }: { status: string }) {
  const config: Record<
    string,
    {
      variant: string;
      label: string;
      longLabel: string;
      icon: any;
      className: string;
    }
  > = {
    DRAFT: {
      variant: "outline",
      label: "Draft",
      longLabel: "Draft - Not yet submitted",
      icon: Pencil,
      className: "bg-slate-50 text-slate-600 border-slate-200"
    },
    PENDING_EMPLOYEE_ACKNOWLEDGEMENT: {
      variant: "secondary",
      label: "Emp Ack",
      longLabel: "Awaiting Employee Acknowledgment",
      icon: Clock,
      className: "bg-amber-50 text-amber-700 border-amber-200"
    },
    PENDING_DIVISION_APPROVAL: {
      variant: "secondary",
      label: "Div Head",
      longLabel: "Awaiting Division Head Approval",
      icon: Eye,
      className: "bg-blue-50 text-blue-700 border-blue-200"
    },
    CORRECTION_REQUIRED: {
      variant: "destructive",
      label: "Fix Needed",
      longLabel: "Correction Required by Division Head",
      icon: AlertCircle,
      className: "bg-rose-50 text-rose-700 border-rose-200"
    },
    APPROVED_BY_DIVISION: {
      variant: "success",
      label: "Approved",
      longLabel: "Fully Approved by Division Head",
      icon: CheckCircle2,
      className: "bg-emerald-50 text-emerald-700 border-emerald-200"
    },
    REJECTED: {
      variant: "destructive",
      label: "Rejected",
      longLabel: "Rejected / Discontinued",
      icon: XCircle,
      className: "bg-red-50 text-red-700 border-red-200"
    },
    CANCELLED: {
      variant: "outline",
      label: "Cancelled",
      longLabel: "Cancelled / Withdrawn",
      icon: Ban,
      className: "bg-slate-100 text-slate-600 border-slate-200"
    },
  };

  const c = config[status] ?? {
    variant: "outline",
    label: (status ?? "—").replace(/_/g, " ").slice(0, 10),
    longLabel: (status ?? "—").replace(/_/g, " "),
    icon: Clock,
    className: "bg-slate-50 text-slate-600 border-slate-200"
  };

  const Icon = c.icon;

  return (
    <TooltipProvider delayDuration={100}>
      <Tooltip>
        <TooltipTrigger asChild>
          <Badge
            variant={c.variant as any}
            className={`flex items-center gap-1 px-2 py-0.5 rounded-full font-bold text-[10px] uppercase tracking-wider cursor-help ${c.className}`}
          >
            <Icon className="h-3 w-3" />
            {c.label}
          </Badge>
        </TooltipTrigger>
        <TooltipContent className="bg-slate-900 text-white border-none text-[11px] font-medium py-1.5 px-3 rounded-lg shadow-xl">
          {c.longLabel}
        </TooltipContent>
      </Tooltip>
    </TooltipProvider>
  );
}

function EmployeeSupervisorReviewsPageContent() {
  const router = useRouter();
  const [data, setData] = useState<unknown[]>([]);
  const [loading, setLoading] = useState(true);

  // Filters live in the URL query string (not component state) so they
  // survive navigating to a resubmit form and back.
  const { get, getNumber, setParams } = useUrlFilters();
  const search = get("search", "");
  const statusFilter = get("status");
  const typeFilter = get("type");
  const page = getNumber("page", 1);
  const pageSize = getNumber("pageSize", 10);

  const [searchInput, setSearchInput] = useState(search);
  useEffect(() => {
    setSearchInput(search);
  }, [search]);

  const setStatusFilter = (v: string) => setParams({ status: v });
  const setTypeFilter = (v: string) => setParams({ type: v });
  const setPage = (v: number) => setParams({ page: v }, { resetPage: false });
  const setPageSize = (v: number) => setParams({ pageSize: v, page: 1 });

  const searchDebounceRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const handleSearchChange = (value: string) => {
    setSearchInput(value);
    if (searchDebounceRef.current) clearTimeout(searchDebounceRef.current);
    searchDebounceRef.current = setTimeout(() => {
      setParams({ search: value });
    }, 300);
  };

  const [confSubmitting, setConfSubmitting] = useState(false);

  // PIP modal
  const [pipModal, setPipModal] = useState<{ open: boolean; item: any | null }>(
    {
      open: false,
      item: null,
    },
  );
  const [pipDuration, setPipDuration] = useState(30);
  const [pipReason, setPipReason] = useState("");
  const [pipPerformanceGaps, setPipPerformanceGaps] = useState("");
  const [pipObjectives, setPipObjectives] = useState("");
  const [pipGoals, setPipGoals] = useState("");
  const [pipSuccessCriteria, setPipSuccessCriteria] = useState("");
  const [pipSupportingResources, setPipSupportingResources] = useState("");
  const [pipSubmitting, setPipSubmitting] = useState(false);

  // Detail modal
  const [detailOpen, setDetailOpen] = useState(false);
  const [selectedReviewDetail, setSelectedReviewDetail] = useState<any>(null);

  // Cancel / withdraw modal
  const [cwTarget, setCwTarget] = useState<any>(null);
  const [cwOpen, setCwOpen] = useState(false);
  const [cwSubmitting, setCwSubmitting] = useState(false);

  const fetchReviews = async () => {
    try {
      const res = await getMyReviews();
      if (res?.success && res?.data) {
        setData(Array.isArray(res.data) ? res.data : []);
      } else if (Array.isArray(res)) {
        setData(res);
      }
    } catch (err) {
      console.error(err);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    fetchReviews();
  }, []);

  const handleOpenResubmit = (item: any) => {
    // Navigate to the full form in correction mode
    const employeeId = item?.employeeId;
    if (!employeeId) {
      toast.error("Employee ID missing");
      return;
    }
    router.push(
      `/employee/supervisor/subordinates/${employeeId}/review?reviewId=${item.id}&mode=correction`,
    );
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
        fetchReviews();
      } else {
        toast.error((res as any)?.message ?? "Failed to submit request");
      }
    } catch (err: any) {
      toast.error(err?.message ?? "Failed to submit request");
    } finally {
      setCwSubmitting(false);
    }
  };

  const handleViewDetails = (item: any) => {
    setSelectedReviewDetail(item);
    setDetailOpen(true);
  };

  const handleOpenPip = (item: any) => {
    setPipModal({ open: true, item });
    // Reset PIP fields
    setPipDuration(30);
    setPipReason("");
    setPipPerformanceGaps("");
    setPipObjectives("");
    setPipGoals("");
    setPipSuccessCriteria("");
    setPipSupportingResources("");
  };

  const handleClosePip = () => {
    setPipModal({ open: false, item: null });
    setPipSubmitting(false);
  };

  const handleSubmitPip = async () => {
    if (!pipModal.item?.id) return;
    if (pipDuration < 1) {
      toast.error("Duration must be at least 1 day");
      return;
    }
    setPipSubmitting(true);
    try {
      // Import the creation API
      const { createPipFromReview } = await import("@/api/hris");
      const res = await createPipFromReview(pipModal.item.id, {
        durationDays: pipDuration,
        reason: pipReason.trim() || undefined,
        performanceGaps: pipPerformanceGaps.trim() || undefined,
        objectives: pipObjectives.trim() || undefined,
        goals: pipGoals.trim() || undefined,
        successCriteria: pipSuccessCriteria.trim() || undefined,
        supportingResources: pipSupportingResources.trim() || undefined,
      });

      if (res?.success ?? res?.pip) {
        toast.success("Employee PIP initiated successfully");
        handleClosePip();
        fetchReviews();
      } else {
        toast.error((res as any)?.message ?? "Failed to create PIP");
      }
    } catch (err: any) {
      toast.error(err?.message ?? "Failed to create PIP");
    } finally {
      setPipSubmitting(false);
    }
  };

  const filteredData = useMemo(() => {
    let list = [...data] as any[];
    if (search.trim()) {
      const q = search.trim().toLowerCase();
      list = list.filter(
        (item) =>
          (item?.employee?.fullName ?? "").toLowerCase().includes(q) ||
          (item?.employee?.employeeNo ?? "").toLowerCase().includes(q) ||
          (item?.employee?.employeeId ?? "").toLowerCase().includes(q),
      );
    }
    if (statusFilter !== "all") {
      list = list.filter((item) => item?.status === statusFilter);
    }
    if (typeFilter !== "all") {
      list = list.filter((item) => (item?.type || "PROBATION") === typeFilter);
    }
    return list;
  }, [data, search, statusFilter, typeFilter]);

  const paginatedData = useMemo(() => {
    const start = (page - 1) * pageSize;
    return filteredData.slice(start, start + pageSize);
  }, [filteredData, page, pageSize]);

  const totalPages = Math.ceil(filteredData.length / pageSize) || 1;
  const startItem = (page - 1) * pageSize + 1;
  const endItem = Math.min(page * pageSize, filteredData.length);

  const getEmployeeId = (item: any) => {
    const rawId =
      item?.employee?.employeeNo ||
      item?.employee?.employeeId ||
      item?.employeeId;
    return rawId ? rawId.toString() : "—";
  };


  return (
    <div className="min-h-screen bg-gradient-to-b from-slate-50 to-white p-6">
      <div className="max-w-6xl mx-auto space-y-6">
        <ExecutiveApprovalPageHeader
          badge={
            <span className="inline-flex items-center gap-2 px-3 py-1 rounded-full bg-emerald-50 text-emerald-700 text-xs font-medium border border-emerald-100 mb-2">
              <FileCheck className="h-3 w-3" />
              Supervisor
            </span>
          }
          title="My Reviews"
          description="Performance reviews you created for your team."
        />

        {/* Filters & search */}
        <div className="bg-white rounded-xl border border-gray-200 shadow-sm p-4">
          <div className="flex flex-col sm:flex-row gap-3">
            <div className="relative flex-1">
              <Search className="absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-gray-400" />
              <Input
                placeholder="Search by employee name or ID..."
                value={searchInput}
                onChange={(e) => handleSearchChange(e.target.value)}
                className="pl-9"
              />
            </div>
            <Select
              value={typeFilter}
              onValueChange={(v) => setTypeFilter(v)}
            >
              <SelectTrigger className="w-full sm:w-[160px]">
                <SelectValue placeholder="All types" />
              </SelectTrigger>
              <SelectContent>
                {REVIEW_TYPE_OPTIONS.map((o) => (
                  <SelectItem key={o.value} value={o.value}>
                    {o.label}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>

            <Select
              value={statusFilter}
              onValueChange={(v) => setStatusFilter(v)}
            >
              <SelectTrigger className="w-full sm:w-[150px]">
                <SelectValue placeholder="All statuses" />
              </SelectTrigger>
              <SelectContent>
                {STATUS_OPTIONS.map((o) => (
                  <SelectItem key={o.value} value={o.value}>
                    {o.label}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          </div>
        </div>

        {/* Table card */}
        <div className="bg-white rounded-xl border border-gray-200 shadow-sm overflow-hidden">
          {loading ? (
            <div className="p-12 flex flex-col items-center justify-center gap-3 text-gray-500">
              <Loader2 className="h-8 w-8 animate-spin" />
              <span>Loading reviews...</span>
            </div>
          ) : filteredData.length === 0 ? (
            <div className="p-12 text-center">
              <FileCheck className="h-12 w-12 mx-auto text-gray-300 mb-3" />
              <p className="text-gray-600 font-medium">No reviews found</p>
              <p className="text-sm text-gray-500 mt-1">
                {search || statusFilter !== "all"
                  ? "Try adjusting your filters."
                  : "Create reviews from My Subordinates."}
              </p>
            </div>
          ) : (
            <>
              <div className="overflow-x-auto">
                <table className="w-full text-sm">
                  <thead className="bg-slate-50/80 text-slate-600">
                    <tr>
                      <th className="px-5 py-3.5 text-left font-medium">
                        Employee No
                      </th>
                      <th className="px-5 py-3.5 text-left font-medium">
                        Employee
                      </th>
                      <th className="px-5 py-3.5 text-left font-medium">
                        Rating
                      </th>
                      <th className="px-5 py-3.5 text-left font-medium">
                        Type
                      </th>
                      <th className="px-5 py-3.5 text-left font-medium">
                        Period
                      </th>
                      <th className="px-5 py-3.5 text-left font-medium">
                        Status
                      </th>
                      <th className="px-5 py-3.5 text-left font-medium">
                        Date
                      </th>
                      <th className="px-5 py-3.5 text-right font-medium">
                        Actions
                      </th>
                    </tr>
                  </thead>
                  <tbody>
                    {paginatedData.map((item: any, i: number) => (
                      <tr
                        key={item?.id ?? i}
                        className="border-t border-gray-100 hover:bg-slate-50/50 transition-colors"
                      >
                        <td className="px-5 py-3.5">
                          <span className="inline-flex items-center gap-1.5 font-mono text-xs text-slate-600">
                            {getEmployeeId(item)}
                          </span>
                        </td>
                        <td className="px-5 py-3.5">
                          <span className="inline-flex items-center gap-2 text-gray-900 font-medium">
                            <span className="flex h-8 w-8 items-center justify-center rounded-full bg-emerald-100 text-emerald-700">
                              <User className="h-4 w-4" />
                            </span>
                            {item?.employee?.fullName ??
                              item?.employeeId ??
                              "—"}
                          </span>
                        </td>
                        <td className="px-5 py-3.5">
                          <span className="inline-flex items-center gap-1 text-amber-600">
                            <Star className="h-4 w-4 fill-amber-400" />
                            {item?.rating ?? "—"}
                          </span>
                        </td>
                        <td className="px-5 py-3.5">
                          <Badge
                            variant="outline"
                            className={`text-[10px] font-semibold tracking-wide ${(item?.type || "PROBATION") === "PROBATION"
                              ? "bg-blue-50 text-blue-700 border-blue-100"
                              : (item?.type || "PROBATION") === "CONTRACT_RENEWAL"
                                ? "bg-purple-50 text-purple-700 border-purple-100"
                                : "bg-slate-50 text-slate-700 border-slate-100"
                              }`}
                          >
                            {(item?.type || "PROBATION").replace(/_/g, " ")}
                          </Badge>
                        </td>
                        <td className="px-5 py-3.5 text-gray-700">
                          <span className="inline-flex items-center gap-1">
                            <Calendar className="h-3.5 w-3.5 text-gray-400" />
                            {item?.reviewPeriod ?? "—"}
                          </span>
                        </td>
                        <td className="px-5 py-3.5">
                          <StatusBadge status={item?.status ?? ""} />
                        </td>
                        <td className="px-5 py-3.5 text-gray-500 text-xs">
                          {item?.createdAt
                            ? new Date(item.createdAt).toLocaleDateString()
                            : "—"}
                        </td>
                        <td className="px-5 py-3.5 text-right">
                          <div className="flex items-center justify-end gap-2">
                            <Button
                              size="sm"
                              variant="ghost"
                              className="h-8 w-8 p-0 text-slate-400 hover:text-indigo-600 hover:bg-indigo-50 rounded-full"
                              onClick={() => handleViewDetails(item)}
                              title="View Review Details"
                            >
                              <Eye className="h-4 w-4" />
                            </Button>

                            {/* MANUAL PUSH TO PIP: Available ONLY AFTER Division Head approves the extension */}
                            {item?.evaluationData?.outcome?.probationStatus === "EXTENDED" &&
                              (item?.pips?.length ?? 0) === 0 && (
                                <Button
                                  size="sm"
                                  variant="outline"
                                  className="h-8 gap-1.5 text-amber-700 border-amber-200 hover:bg-amber-50 rounded-lg text-xs font-semibold px-3 disabled:opacity-50 disabled:cursor-not-allowed"
                                  onClick={() => handleOpenPip(item)}
                                  disabled={item?.status !== "APPROVED_BY_DIVISION"}
                                  title={item?.status === "APPROVED_BY_DIVISION" ? "Initiate Performance Improvement Plan" : "Waiting for Division Head Approval"}
                                >
                                  <ClipboardList className="h-3.5 w-3.5" />
                                  {item?.status === "APPROVED_BY_DIVISION" ? "Initiate PIP" : "Awaiting Approval"}
                                </Button>
                              )}

                            {/* IN PIP STATUS: Dynamic indicator based on PIP outcome */}
                            {item?.pips && item.pips.length > 0 && (() => {
                              const latestPip = item.pips[0];
                              const status = latestPip.status;

                              let config = {
                                label: "In PIP",
                                color: "text-amber-700 border-amber-200 bg-amber-50 hover:bg-amber-100",
                                icon: <ClipboardList className="h-3.5 w-3.5" />
                              };

                              if (status === "SUCCESS") {
                                config = {
                                  label: "PIP Success",
                                  color: "text-emerald-700 border-emerald-200 bg-emerald-50 hover:bg-emerald-100",
                                  icon: <CheckCircle2 className="h-3.5 w-3.5" />
                                };
                              } else if (status === "FAILED") {
                                config = {
                                  label: "PIP Failed",
                                  color: "text-rose-700 border-rose-200 bg-rose-50 hover:bg-rose-100",
                                  icon: <XCircle className="h-3.5 w-3.5" />
                                };
                              } else if (status === "EXTENDED") {
                                config = {
                                  label: " PIP Extended",
                                  color: "text-blue-700 border-blue-200 bg-blue-50 hover:bg-blue-100",
                                  icon: <Clock className="h-3.5 w-3.5" />
                                };
                              }

                              return (
                                <Button
                                  size="sm"
                                  variant="outline"
                                  className={`h-8 gap-1.5 rounded-lg text-xs font-bold px-3 transition-colors ${config.color}`}
                                  onClick={() => router.push(`/employee/supervisor/pips/${latestPip.id}`)}
                                >
                                  {config.icon}
                                  {config.label}
                                </Button>
                              );
                            })()}

                            {item?.status === "CORRECTION_REQUIRED" && (
                              <Button
                                size="sm"
                                variant="outline"
                                className="h-8 gap-1.5 text-rose-700 border-rose-200 hover:bg-rose-50 animate-pulse rounded-lg text-[10px] font-semibold"
                                onClick={() => handleOpenResubmit(item)}
                                title="Needs correction - click to edit and resubmit"
                              >
                                <Pencil className="h-3.5 w-3.5" />
                                Correct
                              </Button>
                            )}

                            {!TERMINAL_REVIEW_STATUSES.includes(item?.status) && (
                              item?.cancelWithdrawStatus === "PENDING_APPROVAL" ? (
                                <Badge className="h-8 flex items-center gap-1 text-[10px] font-semibold px-3 bg-amber-50 text-amber-700 border-amber-200">
                                  <Clock className="h-3.5 w-3.5" /> Cancel/Withdraw Pending
                                </Badge>
                              ) : (
                                <Button
                                  size="sm"
                                  variant="outline"
                                  className="h-8 gap-1 text-slate-600 border-slate-200 hover:bg-slate-50 text-xs px-3 rounded-lg"
                                  onClick={() => openCancelWithdraw(item)}
                                  title="Cancel or withdraw this review"
                                >
                                  <Ban className="h-3.5 w-3.5" />
                                  Cancel / Withdraw
                                </Button>
                              )
                            )}
                          </div>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>

              {/* Pagination */}
              <div className="border-t border-gray-100 bg-slate-50/30 px-5 py-4 flex flex-col sm:flex-row items-center justify-between gap-4">
                <div className="text-sm text-gray-600">
                  Showing{" "}
                  <span className="font-medium text-gray-900">{startItem}</span>
                  {" – "}
                  <span className="font-medium text-gray-900">
                    {endItem}
                  </span>{" "}
                  of{" "}
                  <span className="font-medium text-gray-900">
                    {filteredData.length}
                  </span>{" "}
                  reviews
                </div>
                <div className="flex items-center gap-3">
                  <div className="flex items-center gap-2">
                    <span className="text-sm text-gray-600">Rows:</span>
                    <Select
                      value={pageSize.toString()}
                      onValueChange={(v) => setPageSize(Number(v))}
                    >
                      <SelectTrigger className="w-[70px] h-8">
                        <SelectValue />
                      </SelectTrigger>
                      <SelectContent>
                        {PAGE_SIZES.map((s) => (
                          <SelectItem key={s} value={s.toString()}>
                            {s}
                          </SelectItem>
                        ))}
                      </SelectContent>
                    </Select>
                  </div>
                  <div className="flex items-center gap-1">
                    <Button
                      variant="outline"
                      size="icon"
                      className="h-8 w-8"
                      onClick={() => setPage(Math.max(1, page - 1))}
                      disabled={page === 1}
                    >
                      <ChevronLeft className="h-4 w-4" />
                    </Button>
                    <span className="px-3 py-1 text-sm font-medium text-gray-700">
                      {page} / {totalPages}
                    </span>
                    <Button
                      variant="outline"
                      size="icon"
                      className="h-8 w-8"
                      onClick={() =>
                        setPage(Math.min(totalPages, page + 1))
                      }
                      disabled={page === totalPages}
                    >
                      <ChevronRight className="h-4 w-4" />
                    </Button>
                  </div>
                </div>
              </div>
            </>
          )}
        </div>

        {/* Details Modal */}
        <Dialog open={detailOpen} onOpenChange={setDetailOpen}>
          <DialogContent className="w-[95vw] sm:max-w-4xl lg:max-w-5xl max-h-[90vh] overflow-hidden flex flex-col rounded-3xl border border-slate-200 bg-white shadow-2xl p-0 gap-0">
            <div className="shrink-0 border-b border-slate-200 bg-slate-50/80 px-6 py-4">
              <div className="flex items-center gap-2">
                <span className="inline-flex items-center justify-center w-9 h-9 rounded-xl bg-indigo-100 text-indigo-600">
                  <Eye className="h-4 w-4" />
                </span>
                <div>
                  <DialogTitle className="text-lg font-semibold text-slate-900 m-0">
                    Performance Review Details
                  </DialogTitle>
                  <p className="text-sm text-slate-500 mt-0.5">
                    Evaluation submitted for {selectedReviewDetail?.employee?.fullName}
                  </p>
                </div>
              </div>
            </div>

            {selectedReviewDetail ? (
              <div className="flex-1 overflow-y-auto p-6 space-y-6 text-left">
                <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
                  <section className="rounded-2xl border border-slate-200 bg-white shadow-sm p-5">
                    <h3 className="text-sm font-semibold text-slate-800 flex items-center gap-2 mb-4">
                      <User className="h-4 w-4 text-indigo-500" />
                      Employee Information
                    </h3>
                    <div className="space-y-3">
                      <div className="flex justify-between text-sm">
                        <span className="text-slate-500">Name</span>
                        <span className="font-medium text-slate-900">{selectedReviewDetail.employee?.fullName}</span>
                      </div>
                      <div className="flex justify-between text-sm">
                        <span className="text-slate-500">Employee ID</span>
                        <span className="font-mono text-xs">{getEmployeeId(selectedReviewDetail)}</span>

                      </div>
                      <div className="flex justify-between text-sm">
                        <span className="text-slate-500">Department</span>
                        <span className="font-medium text-slate-900">{selectedReviewDetail.employee?.department?.name || "—"}</span>
                      </div>
                    </div>
                  </section>

                  <section className="rounded-2xl border border-slate-200 bg-white shadow-sm p-5">
                    <h3 className="text-sm font-semibold text-slate-800 flex items-center gap-2 mb-4">
                      <Calendar className="h-4 w-4 text-indigo-500" />
                      Review Information
                    </h3>
                    <div className="space-y-3">
                      <div className="flex justify-between text-sm">
                        <span className="text-slate-500">Review Type</span>
                        <Badge variant="outline" className="text-[10px]">{selectedReviewDetail.type?.replace(/_/g, " ")}</Badge>
                      </div>
                      <div className="flex justify-between text-sm">
                        <span className="text-slate-500">Status</span>
                        <StatusBadge status={selectedReviewDetail.status} />
                      </div>
                      <div className="flex justify-between text-sm">
                        <span className="text-slate-500">Period</span>
                        <span className="font-medium text-slate-900">{selectedReviewDetail.reviewPeriod}</span>
                      </div>
                    </div>
                  </section>
                </div>

                <div className="grid grid-cols-3 gap-4">
                  <div className="rounded-2xl border border-slate-100 bg-slate-50 p-4 text-center">
                    <Star className="h-5 w-5 text-amber-500 fill-amber-500 mx-auto mb-1" />
                    <p className="text-[10px] uppercase tracking-wider text-slate-500 font-bold">Rating</p>
                    <p className="text-xl font-bold text-slate-900">{selectedReviewDetail.rating}</p>
                  </div>
                  <div className="rounded-2xl border border-slate-100 bg-slate-50 p-4 text-center">
                    <Clock className="h-5 w-5 text-indigo-500 mx-auto mb-1" />
                    <p className="text-[10px] uppercase tracking-wider text-slate-500 font-bold">Submitted</p>
                    <p className="text-xs font-bold text-slate-900">{new Date(selectedReviewDetail.createdAt).toLocaleDateString()}</p>
                  </div>
                  <div className="rounded-2xl border border-slate-100 bg-slate-50 p-4 text-center">
                    <FileText className="h-5 w-5 text-emerald-500 mx-auto mb-1" />
                    <p className="text-[10px] uppercase tracking-wider text-slate-500 font-bold">Outcome</p>
                    <p className="text-[10px] font-bold text-slate-900 truncate">
                      {selectedReviewDetail.evaluationData?.outcome?.probationStatus || "PROCESSED"}
                    </p>
                  </div>
                </div>

                {selectedReviewDetail.evaluationData?.criteria && (
                  <section className="rounded-2xl border border-slate-200 bg-white">
                    <div className="px-5 py-3 border-b border-slate-100 bg-slate-50/30">
                      <h3 className="text-sm font-semibold text-slate-800 flex items-center gap-2">
                        <Star className="h-4 w-4 text-amber-500" />
                        Evaluation Scores
                      </h3>
                    </div>
                    <div className="p-4 grid grid-cols-1 sm:grid-cols-2 gap-3">
                      {Object.entries(selectedReviewDetail.evaluationData.criteria).map(([key, score]: [string, any]) => (
                        <div key={key} className="flex justify-between items-center px-3 py-2 border border-slate-50 rounded-xl bg-white text-xs">
                          <span className="text-slate-500 capitalize">{key.replace(/([A-Z])/g, ' $1')}</span>
                          <span className="font-bold text-indigo-600">{score} / 5</span>
                        </div>
                      ))}
                    </div>
                  </section>
                )}

                {selectedReviewDetail.remarks && (
                  <section className="rounded-2xl border border-slate-200 bg-white p-5">
                    <h3 className="text-sm font-semibold text-slate-800 mb-3">Supervisor Remarks</h3>
                    <div className="text-sm text-slate-600 bg-slate-50 rounded-xl p-4 whitespace-pre-wrap leading-relaxed border border-slate-100">
                      {selectedReviewDetail.remarks}
                    </div>
                  </section>
                )}
              </div>
            ) : (
              <div className="p-20 text-center text-slate-400">
                <Loader2 className="h-8 w-8 animate-spin mx-auto mb-4" />
                <span>Loading details...</span>
              </div>
            )}

            <div className="shrink-0 border-t border-slate-100 p-4 flex justify-end bg-slate-50/50">
              <Button onClick={() => setDetailOpen(false)} className="bg-indigo-600 text-white rounded-xl px-8">
                Close
              </Button>
            </div>
          </DialogContent>
        </Dialog>

        {/* PIP Modal */}
        <Dialog
          open={pipModal.open}
          onOpenChange={(o) => !o && handleClosePip()}
        >
          <DialogContent className="bg-white max-w-2xl">
            <DialogHeader>
              <DialogTitle className="text-xl font-bold flex items-center gap-2">
                <ClipboardList className="h-5 w-5 text-amber-500" />
                Initiate Employee PIP System
              </DialogTitle>
              <DialogDescription>
                Initiate a formal Performance Improvement Plan for{" "}
                <span className="font-semibold">{pipModal.item?.employee?.fullName}</span>.
                This will create a new tracking record in the PIP management system.
              </DialogDescription>
            </DialogHeader>
            <div className="max-h-[60vh] overflow-y-auto pr-2 py-4 space-y-4">
              <div className="grid grid-cols-2 gap-4">
                <div className="space-y-2">
                  <Label htmlFor="pip-duration">Duration (days) *</Label>
                  <Input
                    id="pip-duration"
                    type="number"
                    min={1}
                    value={pipDuration}
                    onChange={(e) => setPipDuration(Number(e.target.value) || 0)}
                    className="rounded-xl"
                  />
                </div>
                <div className="space-y-2">
                  <Label htmlFor="pip-reason">Primary Reason</Label>
                  <Input
                    id="pip-reason"
                    placeholder="e.g. Low performance rating"
                    value={pipReason}
                    onChange={(e) => setPipReason(e.target.value)}
                    className="rounded-xl"
                  />
                </div>
              </div>

              <div className="space-y-2">
                <Label htmlFor="pip-gaps">Identified Performance Gaps *</Label>
                <textarea
                  id="pip-gaps"
                  className="min-h-[100px] w-full rounded-xl border border-slate-200 p-3 text-sm focus:ring-2 focus:ring-amber-500/20 focus:border-amber-500 outline-none transition-all"
                  placeholder="Clearly state the areas where improvement is needed..."
                  value={pipPerformanceGaps}
                  onChange={(e) => setPipPerformanceGaps(e.target.value)}
                  required
                />
              </div>

              <div className="grid grid-cols-2 gap-4">
                <div className="space-y-2">
                  <Label htmlFor="pip-goals">SMART Goals *</Label>
                  <textarea
                    id="pip-goals"
                    className="min-h-[120px] w-full rounded-xl border border-slate-200 p-3 text-sm focus:ring-2 focus:ring-amber-500/20 focus:border-amber-500 outline-none transition-all"
                    placeholder="Specific, Measurable, Achievable, Relevant, Time-bound..."
                    value={pipGoals}
                    onChange={(e) => setPipGoals(e.target.value)}
                    required
                  />
                </div>
                <div className="space-y-2">
                  <Label htmlFor="pip-success">Success Criteria *</Label>
                  <textarea
                    id="pip-success"
                    className="min-h-[120px] w-full rounded-xl border border-slate-200 p-3 text-sm focus:ring-2 focus:ring-amber-500/20 focus:border-amber-500 outline-none transition-all"
                    placeholder="How will success be measured at the end of this PIP?"
                    value={pipSuccessCriteria}
                    onChange={(e) => setPipSuccessCriteria(e.target.value)}
                    required
                  />
                </div>
              </div>
            </div>
            <DialogFooter className="pt-4 border-t border-slate-100">
              <Button
                variant="ghost"
                onClick={handleClosePip}
                disabled={pipSubmitting}
                className="rounded-xl"
              >
                Cancel
              </Button>
              <Button
                onClick={handleSubmitPip}
                disabled={pipSubmitting}
                className="bg-amber-500 hover:bg-amber-600 text-white rounded-xl shadow-lg shadow-amber-500/20 px-6"
              >
                {pipSubmitting ? (
                  <>
                    <Loader2 className="h-4 w-4 animate-spin mr-2" />
                    Initiating...
                  </>
                ) : (
                  "Confirm PIP Initiation"
                )}
              </Button>
            </DialogFooter>
          </DialogContent>
        </Dialog>

        <CancelWithdrawDialog
          open={cwOpen}
          onOpenChange={setCwOpen}
          submitting={cwSubmitting}
          subjectLabel={cwTarget ? `Performance review for ${cwTarget?.employee?.fullName ?? "this employee"}` : undefined}
          onSubmit={handleCancelWithdraw}
        />
      </div>
    </div>
  );
}

export default function EmployeeSupervisorReviewsPage() {
  return (
    <Suspense fallback={<div className="p-6">Loading...</div>}>
      <EmployeeSupervisorReviewsPageContent />
    </Suspense>
  );
}
