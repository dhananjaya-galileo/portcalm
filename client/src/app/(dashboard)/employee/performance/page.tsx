"use client";

import { useEffect, useState } from "react";
import {
  getEmployeePendingConfirmations,
  employeeAcknowledgeConfirmation,
  getEmployeePendingPips,
  employeeAcknowledgePip,
  getEmployeePendingReviews,
  acknowledgePerformanceReview,
  getEmployeePendingAdhocReviews,
  acknowledgeAdhocReview,
  adhocEmployeeFinalSignOff,
  requestAdhocCancelWithdraw,
  getEmployeePerformanceHistory,
} from "@/api/hris";
import { ModalPortal } from "@/components/ui/modal-portal";
import { CancelWithdrawDialog } from "@/components/modules/shared/CancelWithdrawDialog";
import {
  Award,
  ClipboardClock,
  Loader2,
  X,
  CheckCircle,
  FileText,
  Calendar,
  Star,
  User,
  Eye,
  Mail,
  IdCard,
  Clock,
  AlertCircle,
  ChevronRight,
  TrendingUp,
  History,
} from "lucide-react";
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Button } from "@/components/ui/button";
import toast from "react-hot-toast";
import { format } from "date-fns";

// Helper function to get last 4 digits of employee ID
const getEmployeeIdLast4 = (employee: any) => {
  const fullId = employee?.employeeId ?? employee?.employees?.employeeId ?? "—";
  if (fullId === "—" || typeof fullId !== "string") return "—";
  const last4 = fullId.slice(-4);
  return `${last4}`;
};

export default function EmployeePerformancePage() {
  const [confirmations, setConfirmations] = useState<any[]>([]);
  const [pips, setPips] = useState<any[]>([]);
  const [reviews, setReviews] = useState<any[]>([]);
  const [adhocReviews, setAdhocReviews] = useState<any[]>([]);
  const [historyData, setHistoryData] = useState<{
    reviews: any[];
    confirmations: any[];
    pips: any[];
    adhocReviews: any[];
  }>({ reviews: [], confirmations: [], pips: [], adhocReviews: [] });
  const [sectionTabs, setSectionTabs] = useState({
    reviews: 'pending' as 'pending' | 'history',
    adhoc: 'pending' as 'pending' | 'history',
    confirmations: 'pending' as 'pending' | 'history',
    pips: 'pending' as 'pending' | 'history'
  });
  const [loading, setLoading] = useState(true);

  // Modals state
  const [modalType, setModalType] = useState<"confirmation" | "pip" | "review" | "adhoc" | "adhoc_final" | null>(
    null,
  );
  const [selectedItem, setSelectedItem] = useState<any | null>(null);
  const [comment, setComment] = useState("");
  const [isOneOnOneDiscussion, setIsOneOnOneDiscussion] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [selectedReview, setSelectedReview] = useState<any | null>(null);
  const [detailOpen, setDetailOpen] = useState(false);
  const [detailSource, setDetailSource] = useState<"review" | "confirmation" | "pip" | "adhoc">("review");
  const [detailOriginalItem, setDetailOriginalItem] = useState<any | null>(null);

  // Cancel / Withdraw (adhoc review)
  const [cwTarget, setCwTarget] = useState<any>(null);
  const [cwOpen, setCwOpen] = useState(false);
  const [cwSubmitting, setCwSubmitting] = useState(false);

  useEffect(() => {
    fetchData();
  }, []);

  const fetchData = async () => {
    setLoading(true);
    try {
      const results = await Promise.allSettled([
        getEmployeePendingConfirmations(),
        getEmployeePendingPips(),
        getEmployeePendingReviews(),
        getEmployeePendingAdhocReviews(),
        getEmployeePerformanceHistory(),
      ]);

      const [confRes, pipRes, reviewRes, adhocRes, historyRes] = results;

      // Handle Confirmations
      if (confRes.status === 'fulfilled' && (confRes.value as any)?.success) {
        setConfirmations(Array.isArray((confRes.value as any).data) ? (confRes.value as any).data : []);
      } else if (confRes.status === 'fulfilled' && Array.isArray(confRes.value)) {
        setConfirmations(confRes.value as any);
      }

      // Handle PIPs
      if (pipRes.status === 'fulfilled' && (pipRes.value as any)?.success) {
        setPips(Array.isArray((pipRes.value as any).data) ? (pipRes.value as any).data : []);
      } else if (pipRes.status === 'fulfilled' && Array.isArray(pipRes.value)) {
        setPips(pipRes.value as any);
      }

      // Handle Reviews
      if (reviewRes.status === 'fulfilled' && (reviewRes.value as any)?.success && (reviewRes.value as any)?.data) {
        const reviewData = (reviewRes.value as any).data;

        // Get confirmation data to exclude reviews already in confirmation track
        const confData = (confRes.status === 'fulfilled' && (confRes.value as any)?.success)
          ? (confRes.value as any).data
          : (confRes.status === 'fulfilled' ? confRes.value : []);

        const confReviewIds = new Set(
          (Array.isArray(confData) ? confData : [])
            .map((c: any) => c.reviewId)
            .filter(Boolean)
        );

        const filtered = Array.isArray(reviewData)
          ? reviewData.filter((r: any) =>
            r.status === "PENDING_EMPLOYEE_ACKNOWLEDGEMENT" &&
            !confReviewIds.has(r.id)
          )
          : [];
        setReviews(filtered);
      }

      // Handle Adhoc Reviews
      if (adhocRes.status === 'fulfilled' && (adhocRes.value as any)?.success) {
        setAdhocReviews((adhocRes.value as any).data || []);
      }

      // Handle History
      if (historyRes.status === 'fulfilled' && (historyRes.value as any)?.success) {
        setHistoryData((historyRes.value as any).data);
      }


      // Log errors
      results.forEach((res, i) => {
        if (res.status === 'rejected') {
          console.error(`Endpoint ${i} failed:`, res.reason);
        }
      });

    } catch (err) {
      console.error("Dashboard fetch error:", err);
      toast.error("Failed to fetch some performance data");
    } finally {
      setLoading(false);
    }
  };

  const handleOpenAcknowledgeConfirmation = (item: any) => {
    setSelectedItem(item);
    setModalType("confirmation");
    setComment("I acknowledge my confirmation review.");
    setIsOneOnOneDiscussion(false);
    setError(null);
  };

  const handleOpenAcknowledgePip = (item: any) => {
    setSelectedItem(item);
    setModalType("pip");
    setComment("I acknowledge the PIP plan.");
    setError(null);
  };

  const handleOpenAcknowledgeReview = (item: any) => {
    setSelectedItem(item);
    setModalType("review");
    setComment("I acknowledge my performance review.");
    setIsOneOnOneDiscussion(false);
    setError(null);
  };

  const handleOpenAcknowledgeAdhoc = (item: any) => {
    setSelectedItem(item);
    const isFinal = item.status === "PENDING_EMPLOYEE_FINAL_SIGN_OFF";
    setModalType(isFinal ? "adhoc_final" : "adhoc");
    setComment(isFinal ? "I give my final sign-off on this adhoc review." : "I acknowledge my adhoc performance review.");
    setIsOneOnOneDiscussion(false);
    setError(null);
  };



  const openCancelWithdrawAdhoc = (item: any) => {
    setCwTarget(item);
    setCwOpen(true);
  };

  const handleCancelWithdrawAdhoc = async (type: "CANCEL" | "WITHDRAW", reason: string) => {
    if (!cwTarget) return;
    setCwSubmitting(true);
    try {
      const res = await requestAdhocCancelWithdraw(cwTarget.id, reason, type);
      if ((res as any)?.success) {
        toast.success("Rejection request submitted. Awaiting Division Head approval.");
        setCwOpen(false);
        await fetchData();
      } else {
        toast.error((res as any)?.message ?? "Failed to submit request");
      }
    } catch (err: any) {
      toast.error(err?.message ?? "Failed to submit request");
    } finally {
      setCwSubmitting(false);
    }
  };

  const handleOpenDetails = (item: any, source: "review" | "confirmation" | "pip" | "adhoc" = "review", originalItem?: any) => {
    setSelectedReview(item);
    setDetailSource(source);
    setDetailOriginalItem(originalItem || item);
    setDetailOpen(true);
  };

  const closeModal = () => {
    setModalType(null);
    setSelectedItem(null);
    setError(null);
  };

  const handleSubmitAcknowledge = async () => {
    if (!selectedItem || !modalType) return;

    setSubmitting(true);
    setError(null);

    const isConf = modalType === "confirmation";
    const toastId = toast.loading(
      isConf
        ? "Acknowledging Confirmation..."
        : modalType === "review" || modalType === "adhoc" || modalType === "adhoc_final"
          ? "Acknowledging Review..."
          : "Acknowledging PIP...",
    );

    try {
      let res;
      if (isConf) {
        res = await employeeAcknowledgeConfirmation(
          selectedItem.id,
          comment,
          isOneOnOneDiscussion,
        );
      } else if (modalType === "review") {
        res = await acknowledgePerformanceReview(
          selectedItem.id,
          comment,
          isOneOnOneDiscussion,
        );
      } else if (modalType === "adhoc") {
        res = await acknowledgeAdhocReview(
          selectedItem.id,
          comment,
          isOneOnOneDiscussion,
        );
      } else if (modalType === "adhoc_final") {
        res = await adhocEmployeeFinalSignOff(
          selectedItem.id,
          comment,
        );
      } else if (modalType === "pip") {
        res = await employeeAcknowledgePip(selectedItem.id, comment);
      }

      if (res?.success) {
        toast.success(res?.message || "Acknowledged successfully!", {
          id: toastId,
        });
        await fetchData();
        closeModal();
      } else {
        const errorMessage = res?.message || "Failed to acknowledge";
        toast.error(errorMessage, { id: toastId });
        setError(errorMessage);
      }
    } catch (err: any) {
      console.error(err);
      const errorMessage =
        err?.response?.data?.message ||
        err?.message ||
        "An error occurred. Please try again.";
      toast.error(errorMessage, { id: toastId });
      setError(errorMessage);
    } finally {
      setSubmitting(false);
    }
  };

  const formatDate = (dateStr: string | null | undefined) => {
    if (!dateStr) return "—";
    try {
      const d = new Date(dateStr);
      return isNaN(d.getTime()) ? "—" : format(d, "MMM d, yyyy");
    } catch {
      return "—";
    }
  };

  return (
    <>
      <div className="min-h-screen bg-gray-50/30">
        {/* Header */}
        <div className="border-b border-gray-200 bg-white shadow-sm -mx-6 -mt-6 mb-8">
          <div className="max-w-[1600px] mx-auto px-6 py-8 flex flex-col md:flex-row md:items-center justify-between gap-6">
            <div>
              <div className="flex items-center gap-2 mb-2">
                <span className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-blue-50 text-blue-700 text-[10px] font-bold uppercase tracking-wider border border-blue-100">
                  <Award className="h-3 w-3" />
                  Performance Dashboard
                </span>
              </div>
              <h1 className="text-2xl sm:text-3xl font-bold text-gray-900 tracking-tight flex items-center gap-3">
                My Performance
              </h1>
              <p className="text-sm text-gray-500 mt-1 font-medium">
                Track your evaluations and complete pending acknowledgements
              </p>
            </div>

          </div>
        </div>

        <div className="max-w-[1600px] mx-auto -mx-6 px-6 pb-12 space-y-8">
          {/* Performance Reviews Section */}
          <div className="bg-white rounded-2xl border border-gray-200 shadow-sm overflow-hidden">
            <div className="px-5 py-4 border-b border-gray-100 bg-gray-50/50 flex items-center justify-between">
              <div className="flex items-center gap-4">
                <h2 className="text-lg font-semibold text-gray-900 flex items-center gap-2">
                  <FileText className="h-5 w-5 text-blue-500" />
                  Performance Reviews
                </h2>
                <div className="flex bg-gray-200/50 p-1 rounded-xl">
                  <button
                    onClick={() => setSectionTabs(prev => ({ ...prev, reviews: 'pending' }))}
                    className={`px-3 py-1 text-[10px] font-bold rounded-lg transition-all ${sectionTabs.reviews === 'pending' ? 'bg-white text-blue-600 shadow-sm' : 'text-gray-500 hover:text-gray-700'}`}
                  >
                    Pending {reviews.length > 0 && `(${reviews.length})`}
                  </button>
                  <button
                    onClick={() => setSectionTabs(prev => ({ ...prev, reviews: 'history' }))}
                    className={`px-3 py-1 text-[10px] font-bold rounded-lg transition-all ${sectionTabs.reviews === 'history' ? 'bg-white text-blue-600 shadow-sm' : 'text-gray-500 hover:text-gray-700'}`}
                  >
                    History {historyData.reviews.length > 0 && `(${historyData.reviews.length})`}
                  </button>
                </div>
              </div>
            </div>

            {sectionTabs.reviews === 'pending' ? (
              loading ? (
                <div className="p-12 space-y-4">
                  {[...Array(2)].map((_, i) => (
                    <div
                      key={i}
                      className="h-16 rounded-xl bg-gray-100 animate-pulse"
                      style={{ animationDelay: `${i * 100}ms` }}
                    />
                  ))}
                </div>
              ) : reviews.length === 0 ? (
                <div className="py-12 px-6 text-center">
                  <div className="mx-auto w-12 h-12 rounded-2xl bg-gray-50 flex items-center justify-center mb-3">
                    <FileText className="h-6 w-6 text-gray-400" />
                  </div>
                  <p className="text-gray-500 font-medium">
                    No pending performance reviews
                  </p>
                </div>
              ) : (
                <div className="overflow-x-auto">
                  <table className="w-full text-sm">
                    <thead>
                      <tr className="text-left bg-gray-50/50">
                        <th className="px-5 py-3.5 text-xs font-semibold text-gray-500 uppercase">
                          Supervisor
                        </th>
                        <th className="px-5 py-3.5 text-xs font-semibold text-gray-500 uppercase">
                          Rating
                        </th>
                        <th className="px-5 py-3.5 text-xs font-semibold text-gray-500 uppercase">
                          Period
                        </th>
                        <th className="px-5 py-3.5 text-xs font-semibold text-gray-500 uppercase">
                          Status
                        </th>
                        <th className="px-5 py-3.5 text-right text-xs font-semibold text-gray-500 uppercase">
                          Action
                        </th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-gray-100">
                      {reviews.map((item: any, i: number) => (
                        <tr
                          key={item?.id ?? i}
                          className="group hover:bg-gray-50/80 transition-colors"
                        >
                          <td className="px-5 py-4">
                            <span className="font-medium text-gray-900">
                              {item?.supervisor?.fullName || "Supervisor"}
                            </span>
                          </td>
                          <td className="px-5 py-4">
                            <span className="inline-flex items-center gap-1.5 text-gray-700">
                              <Star className="h-4 w-4 text-amber-500 fill-amber-500" />
                              {item?.rating || "—"}
                            </span>
                          </td>
                          <td className="px-5 py-4 text-gray-600">
                            {item?.reviewPeriod || "—"}
                          </td>
                          <td className="px-5 py-4">
                            <span className="inline-flex items-center px-2.5 py-1 rounded-full text-xs font-medium bg-amber-50 text-amber-700 border border-amber-100">
                              {item?.status === "PENDING_EMPLOYEE_ACKNOWLEDGEMENT"
                                ? "Awaiting Acknowledgement"
                                : item?.status.replace(/_/g, " ")}
                            </span>
                          </td>
                          <td className="px-5 py-4 text-right">
                            <div className="flex items-center justify-end gap-2">
                              <button
                                onClick={() => handleOpenDetails(item)}
                                className="inline-flex items-center gap-1.5 px-2.5 py-1.5 bg-white border border-gray-200 text-gray-600 hover:bg-gray-50 hover:text-blue-600 hover:border-blue-200 text-xs font-medium rounded-lg transition-colors"
                                title="View Review Details"
                              >
                                <Eye className="h-3.5 w-3.5" />
                                View
                              </button>
                              <button
                                onClick={() => handleOpenAcknowledgeReview(item)}
                                className="inline-flex items-center px-3 py-1.5 bg-amber-600 hover:bg-amber-700 text-white text-xs font-medium rounded-lg transition-colors shadow-sm"
                              >
                                Review & Acknowledge
                              </button>
                            </div>
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              )
            ) : (
              <div className="p-6">
                {historyData.reviews.length === 0 ? (
                  <div className="py-12 text-center bg-gray-50/50 rounded-2xl border border-dashed border-gray-200">
                    <History className="mx-auto h-8 w-8 text-gray-300 mb-2" />
                    <p className="text-sm text-gray-500 font-medium">No performance review history</p>
                  </div>
                ) : (
                  <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
                    {historyData.reviews.map((item, idx) => (
                      <div key={idx} className="bg-white rounded-xl border border-gray-100 p-4 shadow-sm hover:shadow-md transition-all relative overflow-hidden group">
                        <div className="absolute top-3 right-3">
                          <div className="bg-gray-50 rounded-lg px-2 py-0.5 border border-gray-100 flex items-center gap-1">
                            <Star className="h-3 w-3 text-amber-400 fill-amber-400" />
                            <span className="text-[10px] font-bold text-gray-700">{item.rating || "—"}</span>
                          </div>
                        </div>
                        <div className="flex items-center gap-3 mb-3">
                          <div className="p-2 bg-blue-50 text-blue-600 rounded-lg">
                            <FileText className="h-3.5 w-3.5" />
                          </div>
                          <div>
                            <span className="text-[10px] text-gray-400 font-bold uppercase tracking-wider block">Performance Review</span>
                            <span className="text-[10px] text-gray-500 font-semibold flex items-center gap-1">
                              <Calendar className="h-3 w-3" />
                              {formatDate(item.updatedAt || item.createdAt)}
                            </span>
                          </div>
                        </div>
                        <h3 className="text-sm font-bold text-gray-900 mb-2 line-clamp-1">{item.reviewPeriod || "Evaluation"}</h3>
                        <div className="flex items-center gap-1.5 text-xs text-gray-500 mb-4 font-medium">
                          <User className="h-3 w-3" />
                          <span>Supervisor: <span className="text-gray-900 font-bold">{item.supervisor?.fullName || "—"}</span></span>
                        </div>
                        <button
                          onClick={() => {
                            setSelectedReview(item);
                            setDetailSource("review");
                            setDetailOriginalItem(item);
                            setDetailOpen(true);
                          }}
                          className="w-full py-2 bg-blue-50 text-blue-600 rounded-lg text-[10px] font-bold hover:bg-blue-600 hover:text-white transition-all flex items-center justify-center gap-2"
                        >
                          <Eye className="h-3.5 w-3.5" />
                          View Details
                        </button>
                      </div>
                    ))}
                  </div>
                )}
              </div>
            )}
          </div>

          {/* Adhoc Performance Reviews Section */}
          <div className="bg-white rounded-2xl border border-gray-200 shadow-sm overflow-hidden">
            <div className="px-5 py-4 border-b border-gray-100 bg-gray-50/50 flex items-center justify-between">
              <div className="flex items-center gap-4">
                <h2 className="text-lg font-semibold text-gray-900 flex items-center gap-2">
                  <TrendingUp className="h-5 w-5 text-violet-500" />
                  Adhoc Reviews
                </h2>
                <div className="flex bg-gray-200/50 p-1 rounded-xl">
                  <button
                    onClick={() => setSectionTabs(prev => ({ ...prev, adhoc: 'pending' }))}
                    className={`px-3 py-1 text-[10px] font-bold rounded-lg transition-all ${sectionTabs.adhoc === 'pending' ? 'bg-white text-blue-600 shadow-sm' : 'text-gray-500 hover:text-gray-700'}`}
                  >
                    Pending {adhocReviews.length > 0 && `(${adhocReviews.length})`}
                  </button>
                  <button
                    onClick={() => setSectionTabs(prev => ({ ...prev, adhoc: 'history' }))}
                    className={`px-3 py-1 text-[10px] font-bold rounded-lg transition-all ${sectionTabs.adhoc === 'history' ? 'bg-white text-blue-600 shadow-sm' : 'text-gray-500 hover:text-gray-700'}`}
                  >
                    History {historyData.adhocReviews.length > 0 && `(${historyData.adhocReviews.length})`}
                  </button>
                </div>
              </div>
            </div>

            {sectionTabs.adhoc === 'pending' ? (
              loading ? (
                <div className="p-12 space-y-4">
                  {[...Array(2)].map((_, i) => (
                    <div
                      key={i}
                      className="h-16 rounded-xl bg-gray-100 animate-pulse"
                      style={{ animationDelay: `${i * 100}ms` }}
                    />
                  ))}
                </div>
              ) : adhocReviews.length === 0 ? (
                <div className="py-12 px-6 text-center">
                  <div className="mx-auto w-12 h-12 rounded-2xl bg-gray-50 flex items-center justify-center mb-3">
                    <TrendingUp className="h-6 w-6 text-gray-400" />
                  </div>
                  <p className="text-gray-500 font-medium">
                    No pending adhoc reviews
                  </p>
                </div>
              ) : (
                <div className="overflow-x-auto">
                  <table className="w-full text-sm">
                    <thead>
                      <tr className="text-left bg-gray-50/50">
                        <th className="px-5 py-3.5 text-xs font-semibold text-gray-500 uppercase">
                          Supervisor
                        </th>
                        <th className="px-5 py-3.5 text-xs font-semibold text-gray-500 uppercase">
                          Rating
                        </th>
                        <th className="px-5 py-3.5 text-xs font-semibold text-gray-500 uppercase">
                          Period
                        </th>
                        <th className="px-5 py-3.5 text-xs font-semibold text-gray-500 uppercase">
                          Status
                        </th>
                        <th className="px-5 py-3.5 text-right text-xs font-semibold text-gray-500 uppercase">
                          Action
                        </th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-gray-100">
                      {adhocReviews.map((item: any, i: number) => {
                        const isPendingCancel = item?.cancelWithdrawStatus === "PENDING_APPROVAL";
                        return (
                          <tr
                            key={item?.id ?? i}
                            className="group hover:bg-gray-50/80 transition-colors"
                          >
                            <td className="px-5 py-4">
                              <span className="font-medium text-gray-900">
                                {item?.supervisor?.fullName || "Supervisor"}
                              </span>
                            </td>
                            <td className="px-5 py-4">
                              <span className="inline-flex items-center gap-1.5 text-gray-700">
                                <Star className="h-4 w-4 text-amber-500 fill-amber-500" />
                                {item?.rating || "—"}
                              </span>
                            </td>
                            <td className="px-5 py-4 text-gray-600">
                              {item?.reviewPeriod || "—"}
                            </td>
                            <td className="px-5 py-4">
                              <div className="flex flex-col gap-1 items-start">
                                <span className={`inline-flex items-center px-2.5 py-1 rounded-full text-xs font-medium border ${item.status === "PENDING_EMPLOYEE_FINAL_SIGN_OFF"
                                  ? "bg-orange-50 text-orange-700 border-orange-100"
                                  : "bg-amber-50 text-amber-700 border-amber-100"
                                  }`}>
                                  {item?.status === "PENDING_EMPLOYEE_FINAL_SIGN_OFF"
                                    ? "Final Sign-off Required"
                                    : "Awaiting Acknowledgement"}
                                </span>
                                {isPendingCancel && (
                                  <span className="inline-flex items-center px-2.5 py-1 rounded-full text-xs font-medium border bg-rose-50 text-rose-700 border-rose-100">
                                    {item?.cancelWithdrawType === "WITHDRAW" ? "Withdrawal" : "Cancellation"} Pending DH Approval
                                  </span>
                                )}
                              </div>
                            </td>
                            <td className="px-5 py-4 text-right">
                              <div className="flex items-center justify-end gap-2">
                                <button
                                  onClick={() => handleOpenDetails(item, "adhoc")}
                                  className="inline-flex items-center gap-1.5 px-2.5 py-1.5 bg-white border border-gray-200 text-gray-600 hover:bg-gray-50 hover:text-blue-600 hover:border-blue-200 text-xs font-medium rounded-lg transition-colors"
                                  title="View Review Details"
                                >
                                  <Eye className="h-3.5 w-3.5" />
                                  View
                                </button>
                                {!isPendingCancel && (
                                  <>
                                    <button
                                      onClick={() => handleOpenAcknowledgeAdhoc(item)}
                                      className={`inline-flex items-center px-3 py-1.5 text-white text-xs font-medium rounded-lg transition-colors shadow-sm ${item.status === "PENDING_EMPLOYEE_FINAL_SIGN_OFF"
                                        ? "bg-orange-600 hover:bg-orange-700"
                                        : "bg-amber-600 hover:bg-amber-700"
                                        }`}
                                    >
                                      {item.status === "PENDING_EMPLOYEE_FINAL_SIGN_OFF" ? "Final Sign-off" : "Review & Acknowledge"}
                                    </button>
                                    <button
                                      onClick={() => openCancelWithdrawAdhoc(item)}
                                      className="inline-flex items-center gap-1.5 px-2.5 py-1.5 bg-white border border-rose-200 text-rose-700 hover:bg-rose-50 text-xs font-medium rounded-lg transition-colors"
                                      title="Reject this review"
                                    >
                                      Reject
                                    </button>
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
              )
            ) : (
              <div className="p-6">
                {historyData.adhocReviews.length === 0 ? (
                  <div className="py-12 text-center bg-gray-50/50 rounded-2xl border border-dashed border-gray-200">
                    <History className="mx-auto h-8 w-8 text-gray-300 mb-2" />
                    <p className="text-sm text-gray-500 font-medium">No adhoc review history</p>
                  </div>
                ) : (
                  <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
                    {historyData.adhocReviews.map((item, idx) => (
                      <div key={idx} className="bg-white rounded-xl border border-gray-100 p-4 shadow-sm hover:shadow-md transition-all relative overflow-hidden group">
                        <div className="absolute top-3 right-3">
                          <div className="bg-gray-50 rounded-lg px-2 py-0.5 border border-gray-100 flex items-center gap-1">
                            <Star className="h-3 w-3 text-amber-400 fill-amber-400" />
                            <span className="text-[10px] font-bold text-gray-700">{item.rating || "—"}</span>
                          </div>
                        </div>
                        <div className="flex items-center gap-3 mb-3">
                          <div className="p-2 bg-purple-50 text-purple-600 rounded-lg">
                            <TrendingUp className="h-3.5 w-3.5" />
                          </div>
                          <div>
                            <span className="text-[10px] text-gray-400 font-bold uppercase tracking-wider block">Adhoc Review</span>
                            <span className="text-[10px] text-gray-500 font-semibold flex items-center gap-1">
                              <Calendar className="h-3 w-3" />
                              {formatDate(item.updatedAt || item.createdAt)}
                            </span>
                          </div>
                        </div>
                        <h3 className="text-sm font-bold text-gray-900 mb-2 line-clamp-1">{item.reviewPeriod || "Performance Update"}</h3>
                        <div className="flex items-center gap-1.5 text-xs text-gray-500 mb-4 font-medium">
                          <User className="h-3 w-3" />
                          <span>Supervisor: <span className="text-gray-900 font-bold">{item.supervisor?.fullName || "—"}</span></span>
                        </div>
                        <button
                          onClick={() => {
                            setSelectedReview(item);
                            setDetailSource("review");
                            setDetailOriginalItem(item);
                            setDetailOpen(true);
                          }}
                          className="w-full py-2 bg-purple-50 text-purple-600 rounded-lg text-[10px] font-bold hover:bg-purple-600 hover:text-white transition-all flex items-center justify-center gap-2"
                        >
                          <Eye className="h-3.5 w-3.5" />
                          View Details
                        </button>
                      </div>
                    ))}
                  </div>
                )}
              </div>
            )}
          </div>

          {/* Confirmations Section */}
          <div className="bg-white rounded-2xl border border-gray-200 shadow-sm overflow-hidden">
            <div className="px-5 py-4 border-b border-gray-100 bg-gray-50/50 flex items-center justify-between">
              <div className="flex items-center gap-4">
                <h2 className="text-lg font-semibold text-gray-900 flex items-center gap-2">
                  <CheckCircle className="h-5 w-5 text-emerald-500" />
                  Confirmations
                </h2>
                <div className="flex bg-gray-200/50 p-1 rounded-xl">
                  <button
                    onClick={() => setSectionTabs(prev => ({ ...prev, confirmations: 'pending' }))}
                    className={`px-3 py-1 text-[10px] font-bold rounded-lg transition-all ${sectionTabs.confirmations === 'pending' ? 'bg-white text-blue-600 shadow-sm' : 'text-gray-500 hover:text-gray-700'}`}
                  >
                    Pending {confirmations.length > 0 && `(${confirmations.length})`}
                  </button>
                  <button
                    onClick={() => setSectionTabs(prev => ({ ...prev, confirmations: 'history' }))}
                    className={`px-3 py-1 text-[10px] font-bold rounded-lg transition-all ${sectionTabs.confirmations === 'history' ? 'bg-white text-blue-600 shadow-sm' : 'text-gray-500 hover:text-gray-700'}`}
                  >
                    History {historyData.confirmations.length > 0 && `(${historyData.confirmations.length})`}
                  </button>
                </div>
              </div>
            </div>

            {sectionTabs.confirmations === 'pending' ? (
              loading ? (
                <div className="p-12 space-y-4">
                  {[...Array(2)].map((_, i) => (
                    <div
                      key={i}
                      className="h-16 rounded-xl bg-gray-100 animate-pulse"
                      style={{ animationDelay: `${i * 100}ms` }}
                    />
                  ))}
                </div>
              ) : confirmations.length === 0 ? (
                <div className="py-12 px-6 text-center">
                  <div className="mx-auto w-12 h-12 rounded-2xl bg-gray-50 flex items-center justify-center mb-3">
                    <Award className="h-6 w-6 text-gray-400" />
                  </div>
                  <p className="text-gray-500 font-medium">
                    No pending confirmations
                  </p>
                </div>
              ) : (
                <div className="overflow-x-auto">
                  <table className="w-full text-sm">
                    <thead>
                      <tr className="text-left bg-gray-50/50">
                        <th className="px-5 py-3.5 text-xs font-semibold text-gray-500 uppercase">
                          Reviewer
                        </th>
                        <th className="px-5 py-3.5 text-xs font-semibold text-gray-500 uppercase">
                          Rating
                        </th>
                        <th className="px-5 py-3.5 text-xs font-semibold text-gray-500 uppercase">
                          Status
                        </th>
                        <th className="px-5 py-3.5 text-xs font-semibold text-gray-500 uppercase">
                          Date
                        </th>
                        <th className="px-5 py-3.5 text-right text-xs font-semibold text-gray-500 uppercase">
                          Action
                        </th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-gray-100">
                      {confirmations.map((item: any, i: number) => (
                        <tr
                          key={item?.id ?? i}
                          className="group hover:bg-gray-50/80 transition-colors"
                        >
                          <td className="px-5 py-4">
                            <span className="font-medium text-gray-900">
                              {item?.review?.supervisor?.fullName ||
                                "Supervisor"}
                            </span>
                          </td>
                          <td className="px-5 py-4">
                            <span className="inline-flex items-center gap-1.5 text-gray-700">
                              <Star className="h-4 w-4 text-amber-500 fill-amber-500" />
                              {item?.review?.rating ||
                                item?.ratingSnapshot ||
                                "—"}
                            </span>
                          </td>
                          <td className="px-5 py-4">
                            <span className="inline-flex items-center px-2.5 py-1 rounded-full text-xs font-medium border bg-amber-50 text-amber-700 border-amber-100">
                              Pending Acknowledgement
                            </span>
                          </td>
                          <td className="px-5 py-4 text-gray-600">
                            {formatDate(item?.createdAt)}
                          </td>
                          <td className="px-5 py-4 text-right">
                            <div className="flex items-center justify-end gap-2">
                              <button
                                onClick={() => handleOpenDetails(item?.review || item, "confirmation", item)}
                                className="inline-flex items-center gap-1.5 px-2.5 py-1.5 bg-white border border-gray-200 text-gray-600 hover:bg-gray-50 hover:text-blue-600 hover:border-blue-200 text-xs font-medium rounded-lg transition-colors"
                                title="View Review Details"
                              >
                                <Eye className="h-3.5 w-3.5" />
                                View
                              </button>
                              <button
                                onClick={() =>
                                  handleOpenAcknowledgeConfirmation(item)
                                }
                                className="inline-flex items-center px-3 py-1.5 bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-medium rounded-lg transition-colors shadow-sm"
                              >
                                Acknowledge
                              </button>
                            </div>
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              )
            ) : (
              <div className="p-6">
                {historyData.confirmations.length === 0 ? (
                  <div className="py-12 text-center bg-gray-50/50 rounded-2xl border border-dashed border-gray-200">
                    <History className="mx-auto h-8 w-8 text-gray-300 mb-2" />
                    <p className="text-sm text-gray-500 font-medium">No confirmation history</p>
                  </div>
                ) : (
                  <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
                    {historyData.confirmations.map((item, idx) => (
                      <div key={idx} className="bg-white rounded-xl border border-gray-100 p-4 shadow-sm hover:shadow-md transition-all relative overflow-hidden group">
                        <div className="absolute top-3 right-3">
                          <div className="bg-gray-50 rounded-lg px-2 py-0.5 border border-gray-100 flex items-center gap-1">
                            <Star className="h-3 w-3 text-amber-400 fill-amber-400" />
                            <span className="text-[10px] font-bold text-gray-700">{item.review?.rating || item.ratingSnapshot || "—"}</span>
                          </div>
                        </div>
                        <div className="flex items-center gap-3 mb-3">
                          <div className="p-2 bg-emerald-50 text-emerald-600 rounded-lg">
                            <CheckCircle className="h-3.5 w-3.5" />
                          </div>
                          <div>
                            <span className="text-[10px] text-gray-400 font-bold uppercase tracking-wider block">Confirmation</span>
                            <span className="text-[10px] text-gray-500 font-semibold flex items-center gap-1">
                              <Calendar className="h-3 w-3" />
                              {formatDate(item.updatedAt || item.createdAt)}
                            </span>
                          </div>
                        </div>
                        <h3 className="text-sm font-bold text-gray-900 mb-2 line-clamp-1">{item.recommendedStatus || "Probation Confirmation"}</h3>
                        <div className="flex items-center gap-1.5 text-xs text-gray-500 mb-4 font-medium">
                          <User className="h-3 w-3" />
                          <span>Supervisor: <span className="text-gray-900 font-bold">{item.review?.supervisor?.fullName || "—"}</span></span>
                        </div>
                        <button
                          onClick={() => {
                            setSelectedReview(item.review || item);
                            setDetailSource("confirmation");
                            setDetailOriginalItem(item);
                            setDetailOpen(true);
                          }}
                          className="w-full py-2 bg-emerald-50 text-emerald-600 rounded-lg text-[10px] font-bold hover:bg-emerald-600 hover:text-white transition-all flex items-center justify-center gap-2"
                        >
                          <Eye className="h-3.5 w-3.5" />
                          View Details
                        </button>
                      </div>
                    ))}
                  </div>
                )}
              </div>
            )}
          </div>

          {/* PIPs Section */}
          <div className="bg-white rounded-2xl border border-gray-200 shadow-sm overflow-hidden">
            <div className="px-5 py-4 border-b border-gray-100 bg-gray-50/50 flex items-center justify-between">
              <div className="flex items-center gap-4">
                <h2 className="text-lg font-semibold text-gray-900 flex items-center gap-2">
                  <ClipboardClock className="h-5 w-5 text-amber-500" />
                  PIPs
                </h2>
                <div className="flex bg-gray-200/50 p-1 rounded-xl">
                  <button
                    onClick={() => setSectionTabs(prev => ({ ...prev, pips: 'pending' }))}
                    className={`px-3 py-1 text-[10px] font-bold rounded-lg transition-all ${sectionTabs.pips === 'pending' ? 'bg-white text-blue-600 shadow-sm' : 'text-gray-500 hover:text-gray-700'}`}
                  >
                    Pending {pips.length > 0 && `(${pips.length})`}
                  </button>
                  <button
                    onClick={() => setSectionTabs(prev => ({ ...prev, pips: 'history' }))}
                    className={`px-3 py-1 text-[10px] font-bold rounded-lg transition-all ${sectionTabs.pips === 'history' ? 'bg-white text-blue-600 shadow-sm' : 'text-gray-500 hover:text-gray-700'}`}
                  >
                    History {historyData.pips.length > 0 && `(${historyData.pips.length})`}
                  </button>
                </div>
              </div>
            </div>

            {sectionTabs.pips === 'pending' ? (
              loading ? (
                <div className="p-12 space-y-4">
                  {[...Array(2)].map((_, i) => (
                    <div
                      key={i}
                      className="h-16 rounded-xl bg-gray-100 animate-pulse"
                      style={{ animationDelay: `${i * 100}ms` }}
                    />
                  ))}
                </div>
              ) : pips.length === 0 ? (
                <div className="py-12 px-6 text-center">
                  <div className="mx-auto w-12 h-12 rounded-2xl bg-gray-50 flex items-center justify-center mb-3">
                    <ClipboardClock className="h-6 w-6 text-gray-400" />
                  </div>
                  <p className="text-gray-500 font-medium">No pending PIPs</p>
                </div>
              ) : (
                <div className="overflow-x-auto">
                  <table className="w-full text-sm">
                    <thead>
                      <tr className="text-left bg-gray-50/50">
                        <th className="px-5 py-3.5 text-xs font-semibold text-gray-500 uppercase">
                          Reason
                        </th>
                        <th className="px-5 py-3.5 text-xs font-semibold text-gray-500 uppercase">
                          Duration
                        </th>
                        <th className="px-5 py-3.5 text-xs font-semibold text-gray-500 uppercase">
                          Status
                        </th>
                        <th className="px-5 py-3.5 text-xs font-semibold text-gray-500 uppercase">
                          Date
                        </th>
                        <th className="px-5 py-3.5 text-right text-xs font-semibold text-gray-500 uppercase">
                          Action
                        </th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-gray-100">
                      {pips.map((item: any, i: number) => (
                        <tr
                          key={item?.id ?? i}
                          className="group hover:bg-gray-50/80 transition-colors"
                        >
                          <td className="px-5 py-4 text-gray-800 line-clamp-2 max-w-xs">
                            {item?.reason || "—"}
                          </td>
                          <td className="px-5 py-4 text-gray-700">
                            {item?.durationDays} days
                          </td>
                          <td className="px-5 py-4">
                            <span className="inline-flex items-center px-2.5 py-1 rounded-full text-xs font-medium border bg-amber-50 text-amber-700 border-amber-100">
                              Initial Acknowledgment
                            </span>
                          </td>
                          <td className="px-5 py-4 text-gray-600">
                            {formatDate(item?.createdAt)}
                          </td>
                          <td className="px-5 py-4 text-right">
                            <div className="flex items-center justify-end gap-2">
                              <button
                                onClick={() => handleOpenDetails(item?.review || item, "pip", item)}
                                className="inline-flex items-center gap-1.5 px-2.5 py-1.5 bg-white border border-gray-200 text-gray-600 hover:bg-gray-50 hover:text-blue-600 hover:border-blue-200 text-xs font-medium rounded-lg transition-colors"
                                title="View PIP Details"
                              >
                                <Eye className="h-3.5 w-3.5" />
                                View
                              </button>
                              <button
                                onClick={() => handleOpenAcknowledgePip(item)}
                                className="inline-flex items-center px-3 py-1.5 bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-medium rounded-lg transition-colors shadow-sm"
                              >
                                Acknowledge
                              </button>
                            </div>
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              )
            ) : (
              <div className="p-6">
                {historyData.pips.length === 0 ? (
                  <div className="py-12 text-center bg-gray-50/50 rounded-2xl border border-dashed border-gray-200">
                    <History className="mx-auto h-8 w-8 text-gray-300 mb-2" />
                    <p className="text-sm text-gray-500 font-medium">No PIP history</p>
                  </div>
                ) : (
                  <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
                    {historyData.pips.map((item, idx) => (
                      <div key={idx} className="bg-white rounded-xl border border-gray-100 p-4 shadow-sm hover:shadow-md transition-all relative overflow-hidden group">
                        <div className="absolute top-3 right-3">
                          <div className="bg-gray-50 rounded-lg px-2 py-0.5 border border-gray-100 flex items-center gap-1">
                            <Star className="h-3 w-3 text-amber-400 fill-amber-400" />
                            <span className="text-[10px] font-bold text-gray-700">{item.review?.rating || "—"}</span>
                          </div>
                        </div>
                        <div className="flex items-center gap-3 mb-3">
                          <div className="p-2 bg-amber-50 text-amber-600 rounded-lg">
                            <ClipboardClock className="h-3.5 w-3.5" />
                          </div>
                          <div>
                            <span className="text-[10px] text-gray-400 font-bold uppercase tracking-wider block">PIP</span>
                            <span className="text-[10px] text-gray-500 font-semibold flex items-center gap-1">
                              <Calendar className="h-3 w-3" />
                              {formatDate(item.updatedAt || item.createdAt)}
                            </span>
                          </div>
                        </div>
                        <h3 className="text-sm font-bold text-gray-900 mb-2 line-clamp-1">{item.durationDays ? `${item.durationDays} Days Plan` : "Performance Plan"}</h3>
                        <div className="flex items-center gap-1.5 text-xs text-gray-500 mb-4 font-medium">
                          <User className="h-3 w-3" />
                          <span>Supervisor: <span className="text-gray-900 font-bold">{item.supervisor?.fullName || "—"}</span></span>
                        </div>
                        <button
                          onClick={() => {
                            setSelectedReview(item.review || item);
                            setDetailSource("pip");
                            setDetailOriginalItem(item);
                            setDetailOpen(true);
                          }}
                          className="w-full py-2 bg-amber-50 text-amber-600 rounded-lg text-[10px] font-bold hover:bg-amber-600 hover:text-white transition-all flex items-center justify-center gap-2"
                        >
                          <Eye className="h-3.5 w-3.5" />
                          View Details
                        </button>
                      </div>
                    ))}
                  </div>
                )}
              </div>
            )}
          </div>


        </div>

        {/* Modal for Acknowledgment */}
        {modalType && (
          <ModalPortal>
            <div
              className="fixed inset-0 bg-black/40 backdrop-blur-sm z-40"
              onClick={closeModal}
            />
            <div className="fixed inset-0 flex items-center justify-center p-4 z-50 pointer-events-none">
              <div className="bg-white rounded-xl shadow-xl w-full max-w-md overflow-hidden animate-in fade-in zoom-in duration-200 pointer-events-auto">
                <div className="flex items-center justify-between px-5 py-4 border-b border-gray-100">
                  <div className="flex items-center gap-2">
                    <div className="p-1.5 bg-blue-50 rounded-lg">
                      <FileText className="h-4 w-4 text-blue-600" />
                    </div>
                    <h2 className="text-base font-semibold text-gray-900">
                      {modalType === "confirmation"
                        ? "Acknowledge Confirmation"
                        : modalType === "review" || modalType === "adhoc" || modalType === "adhoc_final"
                          ? "Acknowledge Performance Review"
                          : "Acknowledge PIP"}
                    </h2>
                  </div>
                  <button
                    onClick={closeModal}
                    className="p-1.5 hover:bg-gray-100 rounded-lg transition-colors"
                  >
                    <X className="h-4 w-4 text-gray-500" />
                  </button>
                </div>

                <div className="p-5 space-y-4">
                  {error && (
                    <div className="p-2.5 bg-red-50 border border-red-100 rounded-lg">
                      <p className="text-xs text-red-600">{error}</p>
                    </div>
                  )}

                  {/* Outcome Summary for Acknowledgment */}
                  {(modalType === "confirmation" || modalType === "review" || modalType === "adhoc" || modalType === "adhoc_final") && selectedItem?.evaluationData?.outcome && (
                    <div className="rounded-xl border border-blue-100 bg-blue-50/30 p-4 space-y-2">
                      <h3 className="text-xs font-bold text-blue-700 uppercase tracking-wider flex items-center gap-2">
                        <Award className="h-3.5 w-3.5" />
                        Evaluation Outcome
                      </h3>
                      <div className="space-y-1.5">
                        {selectedItem.evaluationData.outcome.probationStatus && (
                          <div className="flex justify-between text-sm">
                            <span className="text-slate-500">Probation Decision:</span>
                            <span className={`font-bold ${selectedItem.evaluationData.outcome.probationStatus === "CONFIRMED" ? "text-emerald-700" :
                              selectedItem.evaluationData.outcome.probationStatus === "EXTENDED" ? "text-amber-700" : "text-rose-700"
                              }`}>
                              {selectedItem.evaluationData.outcome.probationStatus}
                            </span>
                          </div>
                        )}
                        <div className="flex justify-between text-sm">
                          <span className="text-slate-500">Promotion:</span>
                          <span className="font-medium text-slate-900">
                            {selectedItem.evaluationData.outcome.promotionRecommended ? "Recommended" : "Not Recommended"}
                          </span>
                        </div>
                        <div className="flex justify-between text-sm">
                          <span className="text-slate-500">Salary Adjustment:</span>
                          <span className="font-medium text-slate-900">
                            {selectedItem.evaluationData.outcome.salaryAdjustmentRecommended ? "Recommended" : "None"}
                          </span>
                        </div>
                      </div>
                    </div>
                  )}

                  {(modalType === "confirmation" || modalType === "review" || modalType === "adhoc" || modalType === "adhoc_final") && (
                    <div className="space-y-3">
                      <div className="bg-gray-50 rounded-lg p-3 border border-gray-100 text-sm text-gray-600">
                        {modalType === "confirmation"
                          ? "By acknowledging this, you agree that you have reviewed your probation confirmation and the performance review context associated with it."
                          : modalType === "adhoc_final"
                            ? "By providing your final sign-off, you confirm that you have reviewed the final version of this adhoc evaluation and the changes made."
                            : "By acknowledging this, you agree that you have reviewed your performance evaluation and discussed the results with your supervisor."}
                      </div>
                      {((modalType === "confirmation") || (modalType === "review") || (modalType === "adhoc")) && (
                        <label className="flex items-start gap-2">
                          <input
                            type="checkbox"
                            checked={isOneOnOneDiscussion}
                            onChange={(e) =>
                              setIsOneOnOneDiscussion(e.target.checked)
                            }
                            className="mt-1 h-4 w-4 rounded border-gray-300 text-blue-600 focus:ring-blue-500"
                          />
                          <span className="text-sm text-gray-700">
                            I confirm that a one-to-one discussion with my
                            supervisor has taken place.
                          </span>
                        </label>
                      )}
                    </div>
                  )}

                  {modalType === "pip" && (
                    <div className="bg-gray-50 rounded-lg p-3 border border-gray-100 text-sm text-gray-600">
                      By acknowledging this, you agree that you have reviewed
                      the Performance Improvement Plan mapped out for your role.
                    </div>
                  )}


                  <div>
                    <label className="block text-xs font-medium text-gray-700 mb-1">
                      Comment / Remarks (Optional)
                    </label>
                    <textarea
                      value={comment}
                      onChange={(e) => setComment(e.target.value)}
                      rows={3}
                      className="w-full px-3 py-2 text-sm border border-gray-200 rounded-lg focus:ring-1 focus:ring-blue-500 focus:border-blue-500 resize-none"
                      placeholder="Add an optional comment..."
                    />
                  </div>
                </div>

                <div className="flex items-center gap-2 px-5 py-3 bg-gray-50 border-t border-gray-100">
                  <button
                    onClick={closeModal}
                    disabled={submitting}
                    className="flex-1 px-3 py-2 font-medium text-gray-700 bg-white border border-gray-200 rounded-lg hover:bg-gray-50 transition-colors disabled:opacity-50 text-sm"
                  >
                    Cancel
                  </button>
                  <button
                    onClick={handleSubmitAcknowledge}
                    disabled={submitting}
                    className="flex-1 px-3 py-2 font-medium text-white bg-blue-600 rounded-lg hover:bg-blue-700 transition-colors disabled:opacity-50 disabled:cursor-not-allowed flex items-center justify-center gap-1 text-sm"
                  >
                    {submitting ? (
                      <>
                        <Loader2 className="h-4 w-4 animate-spin" />
                        Submitting...
                      </>
                    ) : (
                      "Acknowledge & Submit"
                    )}
                  </button>
                </div>
              </div>
            </div>
          </ModalPortal>
        )}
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
                  Full evaluation submitted by supervisor
                </p>
              </div>
            </div>
          </div>

          {selectedReview ? (
            <div className="flex-1 overflow-y-auto p-8 space-y-8 text-left">
              <div className="grid grid-cols-1 lg:grid-cols-2 gap-8">
                <section className="rounded-2xl border border-slate-200/80 bg-white shadow-sm overflow-hidden">
                  <div className="px-4 py-3 border-b border-slate-100 bg-slate-50/50 text-left">
                    <h3 className="text-sm font-semibold text-slate-800 flex items-center gap-2">
                      <User className="h-4 w-4 text-slate-500" />
                      Employee
                    </h3>
                  </div>
                  <div className="p-6 space-y-4 text-left">
                    <p className="font-semibold text-slate-900 text-base">
                      {selectedReview?.employee?.fullName ?? "—"}
                    </p>
                    <div className="space-y-2">
                      <div className="flex items-center gap-2 text-sm text-left">
                        <IdCard className="h-4 w-4 text-slate-400 shrink-0" />
                        <span className="text-slate-500">Employee No:</span>
                        <span className="font-medium text-slate-900">
                          {getEmployeeIdLast4(selectedReview?.employee)}
                        </span>
                      </div>
                      <div className="flex items-start gap-2 text-sm text-left">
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

                <section className="rounded-2xl border border-slate-200/80 bg-white shadow-sm overflow-hidden text-left">
                  <div className="px-4 py-3 border-b border-slate-100 bg-slate-50/50 text-left">
                    <h3 className="text-sm font-semibold text-slate-800 flex items-center gap-2">
                      <User className="h-4 w-4 text-slate-500" />
                      Supervisor
                    </h3>
                  </div>
                  <div className="p-6 space-y-4 text-left">
                    <p className="font-semibold text-slate-900 text-base">
                      {selectedReview?.supervisor?.fullName ?? "—"}
                    </p>
                    <div className="space-y-2">
                      <div className="flex items-center gap-2 text-sm text-left">
                        <IdCard className="h-4 w-4 text-slate-400 shrink-0" />
                        <span className="text-slate-500">Employee No:</span>
                        <span className="font-medium text-slate-900">
                          {getEmployeeIdLast4(selectedReview?.supervisor)}
                        </span>
                      </div>
                      <div className="flex items-start gap-2 text-sm text-left">
                        <Mail className="h-4 w-4 text-slate-400 shrink-0 mt-0.5" />
                        <div className="min-w-0 text-left">
                          <span className="text-slate-500">Email: </span>
                          <span className="font-medium text-slate-900 break-all">
                            {selectedReview?.supervisor?.email ?? "—"}
                          </span>
                        </div>
                      </div>
                      <div className="flex items-center gap-2 text-sm text-left">
                        <FileText className="h-4 w-4 text-slate-400 shrink-0" />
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
                  <span className="font-semibold text-slate-900 text-left">
                    {selectedReview?.rating ??
                      selectedReview?.ratingSnapshot ??
                      "—"}
                  </span>
                </div>
                <div className="inline-flex items-center gap-2 rounded-xl border border-slate-200 bg-slate-50/50 px-4 py-2.5">
                  <Clock className="h-4 w-4 text-slate-500" />
                  <span className="text-sm text-slate-600">Period</span>
                  <span className="font-semibold text-slate-900 text-left">
                    {selectedReview?.reviewPeriod ??
                      (selectedReview?.durationDays
                        ? `${selectedReview.durationDays} days`
                        : "—")}
                  </span>
                </div>
                <div className="inline-flex items-center gap-2 rounded-xl border border-slate-200 bg-slate-50/50 px-4 py-2.5">
                  <span
                    className={`inline-flex items-center px-2.5 py-1 rounded-full text-xs font-medium ${selectedReview?.isDivisionApproved ||
                      selectedReview?.status === "CLOSED"
                      ? "bg-emerald-50 text-emerald-700 border border-emerald-100"
                      : "bg-amber-50 text-amber-700 border border-amber-100"
                      }`}
                  >
                    {selectedReview?.isDivisionApproved
                      ? "Approved"
                      : (selectedReview?.status ?? "Pending")}
                  </span>
                </div>
              </div>

              {/* Evaluation Criteria Scores */}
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

              {/* Evaluation Meta & Outcome */}
              {selectedReview?.evaluationData && (
                <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
                  {/* Evaluation Meta */}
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

                  {/* Outcome */}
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

              {/* Feedback / Remarks / PIP Details */}
              <section className="rounded-2xl border border-slate-200/80 bg-white shadow-sm overflow-hidden text-left">
                <div className="px-4 py-3 border-b border-slate-100 bg-slate-50/50 text-left">
                  <h3 className="text-sm font-semibold text-slate-800 flex items-center gap-2">
                    <FileText className="h-4 w-4 text-slate-500" />
                    {detailSource === "pip"
                      ? "Performance Improvement Plan (PIP) Details"
                      : selectedReview?.reason
                        ? "PIP Reason & Details"
                        : "Supervisor Feedback"}
                  </h3>
                </div>
                <div className="p-6 space-y-6 text-left">
                  {detailSource === "pip" ? (
                    <div className="grid gap-6">
                      <div className="grid gap-2">
                        <span className="text-xs font-bold text-amber-600 uppercase tracking-wider">Performance Gaps</span>
                        <p className="text-sm text-slate-700 bg-slate-50 p-3 rounded-lg border border-slate-100 whitespace-pre-wrap">
                          {selectedReview?.performanceGaps || "No specific gaps defined."}
                        </p>
                      </div>
                      <div className="grid sm:grid-cols-2 gap-4">
                        <div className="grid gap-2">
                          <span className="text-xs font-bold text-blue-600 uppercase tracking-wider">Objectives</span>
                          <p className="text-sm text-slate-700 bg-slate-50 p-3 rounded-lg border border-slate-100 whitespace-pre-wrap font-medium">
                            {selectedReview?.objectives || "Not specified."}
                          </p>
                        </div>
                        <div className="grid gap-2">
                          <span className="text-xs font-bold text-blue-600 uppercase tracking-wider">Resources</span>
                          <p className="text-sm text-slate-700 bg-slate-50 p-3 rounded-lg border border-slate-100 whitespace-pre-wrap font-medium">
                            {selectedReview?.supportingResources || "Not specified."}
                          </p>
                        </div>
                      </div>
                      <div className="grid sm:grid-cols-2 gap-4">
                        <div className="grid gap-2">
                          <span className="text-xs font-bold text-emerald-600 uppercase tracking-wider">Goals</span>
                          <p className="text-sm text-emerald-900 bg-emerald-50/30 p-4 rounded-xl border border-emerald-100/50 whitespace-pre-wrap font-medium shadow-sm">
                            {selectedReview?.goals || "No goals defined."}
                          </p>
                        </div>
                        <div className="grid gap-2">
                          <span className="text-xs font-bold text-emerald-600 uppercase tracking-wider">Success Criteria</span>
                          <p className="text-sm text-emerald-900 bg-emerald-50/30 p-4 rounded-xl border border-emerald-100/50 whitespace-pre-wrap font-medium shadow-sm">
                            {selectedReview?.successCriteria || "No criteria defined."}
                          </p>
                        </div>
                      </div>
                    </div>
                  ) : (
                    <pre className="whitespace-pre-wrap text-sm leading-relaxed text-slate-700 font-sans max-h-[40vh] overflow-y-auto rounded-lg bg-slate-50/50 p-4 border border-slate-100 text-left">
                      {selectedReview?.evaluationData?.meta?.feedback?.trim()
                        ? selectedReview.evaluationData.meta.feedback
                        : selectedReview?.remarks?.trim()
                          ? selectedReview.remarks
                          : selectedReview?.reason?.trim()
                            ? selectedReview.reason
                            : selectedReview?.comment?.trim()
                              ? selectedReview.comment
                              : "No detailed feedback submitted."}
                    </pre>
                  )}
                </div>
              </section>
            </div>
          ) : null}

          <div className="shrink-0 border-t border-slate-200 bg-slate-50/80 px-6 py-4 flex justify-end gap-3">
            <Button
              variant="outline"
              onClick={() => setDetailOpen(false)}
              className="rounded-xl"
            >
              Close View
            </Button>
            {detailSource === "review" && !selectedReview?.isEmployeeAcknowledged && (
              <Button
                onClick={() => {
                  handleOpenAcknowledgeReview(selectedReview);
                  setDetailOpen(false);
                }}
                className="gap-2 bg-blue-600 hover:bg-blue-700 text-white shadow-sm border-0 rounded-xl"
              >
                <CheckCircle className="h-4 w-4" />
                Proceed to Acknowledge
              </Button>
            )}
            {detailSource === "confirmation" && (
              <Button
                onClick={() => {
                  handleOpenAcknowledgeConfirmation(detailOriginalItem);
                  setDetailOpen(false);
                }}
                className="gap-2 bg-blue-600 hover:bg-blue-700 text-white shadow-sm border-0 rounded-xl"
              >
                <CheckCircle className="h-4 w-4" />
                Proceed to Acknowledge
              </Button>
            )}
            {detailSource === "pip" && (
              <Button
                onClick={() => {
                  handleOpenAcknowledgePip(detailOriginalItem);
                  setDetailOpen(false);
                }}
                className="gap-2 bg-blue-600 hover:bg-blue-700 text-white shadow-sm border-0 rounded-xl"
              >
                <CheckCircle className="h-4 w-4" />
                Proceed to Acknowledge
              </Button>
            )}
          </div>
        </DialogContent>
      </Dialog>

      <CancelWithdrawDialog
        open={cwOpen}
        onOpenChange={setCwOpen}
        submitting={cwSubmitting}
        subjectLabel={cwTarget ? `Adhoc review by ${cwTarget?.supervisor?.fullName ?? "your supervisor"}` : undefined}
        onSubmit={handleCancelWithdrawAdhoc}
        fixedType="CANCEL"
        title="Reject Request"
        submitLabel="Submit"
      />
    </>
  );
}