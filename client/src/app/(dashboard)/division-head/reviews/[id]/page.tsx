"use client";

import { use, useCallback, useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import { HrGuard } from "@/components/modules/hrbp/HrGuard";
import { HRIS_EMPLOYEE_APPROVAL_ROLES } from "@/config/hr-role.config";
import { Role } from "@/constants/roles";
import {
  getPerformanceReviewById,
  divisionApproveReview,
  requestPerformanceCorrection,
} from "@/api/hris";
import { useAuthStore } from "@/store/auth/auth.store";
import {
  FileCheck,
  CheckCircle,
  Loader2,
  Star,
  User,
  IdCard,
  Mail,
  DollarSign,
  Award,
  Calendar,
  AlertCircle,
  ArrowLeft,
} from "lucide-react";
import { Button } from "@/components/ui/button";
import { Skeleton } from "@/components/ui/skeleton";
import { Alert, AlertDescription, AlertTitle } from "@/components/ui/alert";
import { AlertDialog, AlertDialogAction, AlertDialogContent, AlertDialogDescription, AlertDialogFooter, AlertDialogHeader, AlertDialogTitle } from "@/components/ui/alert-dialog";
import toast from "react-hot-toast";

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

export default function ReviewDetailPage({ params }: { params: Promise<{ id: string }> }) {
  const router = useRouter();
  const auth = useAuthStore((s) => s.auth);
  const [review, setReview] = useState<any | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [approvingId, setApprovingId] = useState<string | null>(null);
  const [correctionOpen, setCorrectionOpen] = useState(false);
  const [correctionComment, setCorrectionComment] = useState("");
  const [submittingCorrection, setSubmittingCorrection] = useState(false);

  const { id } = use(params);
  const reviewId = id;
  const isDivisionHead = auth?.user?.role === Role.DIVISION_HEAD;

  const fetchReview = useCallback(async () => {
    setLoading(true);
    setError("");
    try {
      const res = await getPerformanceReviewById(reviewId);
      if (res?.success && res?.data) {
        setReview(res.data);
      } else {
        setError("Review not found");
        setReview(null);
      }
    } catch (err: any) {
      setError(err?.message || "Failed to load review");
      setReview(null);
    } finally {
      setLoading(false);
    }
  }, [reviewId]);

  useEffect(() => {
    fetchReview();
  }, [fetchReview]);

  const handleApprove = async () => {
    if (!reviewId) return;
    setApprovingId(reviewId);
    try {
      const res = await divisionApproveReview(reviewId);
      if (res?.success) {
        toast.success("Review approved");
        router.push("/division-head/reviews");
      } else {
        toast.error(res?.message ?? "Failed to approve");
      }
    } catch (err: any) {
      toast.error(err?.message ?? "Failed to approve");
    } finally {
      setApprovingId(null);
    }
  };

  const handleSubmitCorrection = async () => {
    if (!correctionComment.trim()) {
      toast.error("Please provide a comment for the correction");
      return;
    }
    setSubmittingCorrection(true);
    try {
      const res = await requestPerformanceCorrection(reviewId, correctionComment);
      if (res?.success) {
        toast.success("Correction requested successfully");
        setCorrectionOpen(false);
        router.push("/division-head/reviews");
      } else {
        toast.error(res?.message ?? "Failed to request correction");
      }
    } catch (err: any) {
      toast.error(err?.message ?? "Failed to request correction");
    } finally {
      setSubmittingCorrection(false);
    }
  };

  if (loading) {
    return (
      <div className="min-h-screen bg-gradient-to-b from-gray-50 to-white">
        <div className="mx-auto max-w-5xl p-4 md:p-6 space-y-6">
          <Skeleton className="h-10 w-48 rounded-xl bg-gray-200" />
          <Skeleton className="h-64 w-full rounded-xl bg-gray-200" />
          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            <Skeleton className="h-64 rounded-xl bg-gray-200" />
            <Skeleton className="h-64 rounded-xl bg-gray-200" />
          </div>
        </div>
      </div>
    );
  }

  if (error || !review) {
    return (
      <div className="min-h-screen bg-gradient-to-b from-gray-50 to-white">
        <div className="mx-auto max-w-5xl p-4 md:p-6 space-y-6">
          <Button
            variant="ghost"
            onClick={() => router.back()}
            className="gap-2 text-gray-600 hover:text-gray-900"
          >
            <ArrowLeft className="h-4 w-4" />
            Back
          </Button>
          <Alert variant="destructive" className="bg-red-50 border-red-200">
            <AlertTitle className="text-red-800">Error Loading Review</AlertTitle>
            <AlertDescription className="text-red-700">
              {error || "Review not found"}
            </AlertDescription>
          </Alert>
        </div>
      </div>
    );
  }

  const scoreColor = (scoreNum: number) => {
    if (scoreNum >= 4) return "text-emerald-700 bg-emerald-50 border-emerald-100";
    if (scoreNum === 3) return "text-blue-700 bg-blue-50 border-blue-100";
    if (scoreNum >= 1) return "text-amber-700 bg-amber-50 border-amber-100";
    return "text-slate-500 bg-slate-50 border-slate-100";
  };

  return (
    <HrGuard allowedRoles={HRIS_EMPLOYEE_APPROVAL_ROLES}>
      <div className="min-h-screen bg-gradient-to-b from-gray-50 to-white">
        <div className="mx-auto max-w-5xl p-4 md:p-6 space-y-6">
          <Button
            variant="ghost"
            onClick={() => router.push("/division-head/reviews")}
            className="gap-2 text-gray-600 hover:text-gray-900"
          >
            <ArrowLeft className="h-4 w-4" />
            Back to Reviews
          </Button>

          <div className="flex flex-wrap items-center gap-3">
            <span className="inline-flex items-center gap-2 rounded-xl border border-slate-200 bg-slate-50/50 px-4 py-2.5">
              <Star className="h-4 w-4 text-amber-500 fill-amber-500" />
              <span className="text-sm text-slate-600">Rating</span>
              <span className="font-semibold text-slate-900">{review?.rating ?? "—"}</span>
            </span>
            <div className="inline-flex items-center gap-2 rounded-xl border border-slate-200 bg-slate-50/50 px-4 py-2.5">
              <Calendar className="h-4 w-4 text-slate-500" />
              <span className="text-sm text-slate-600">Period</span>
              <span className="font-semibold text-slate-900">{review?.reviewPeriod ?? "—"}</span>
            </div>
            {review?.isSalaryAdjustmentRecommended && (
              <div className="inline-flex items-center gap-2 rounded-xl border border-blue-200 bg-blue-50/50 px-4 py-2.5">
                <DollarSign className="h-4 w-4 text-blue-600" />
                <span className="text-sm text-blue-600">Salary Increase</span>
                <span className="font-semibold text-blue-900">
                  {review?.salaryIncrementAmount
                    ? `${review.salaryIncrementAmount} ${review?.employee?.currencyType || "USD"}`
                    : "Pending decision"}
                </span>
              </div>
            )}
            <div className="inline-flex items-center gap-2 rounded-xl border border-slate-200 bg-slate-50/50 px-4 py-2.5">
              <span
                className={`inline-flex items-center px-2.5 py-1 rounded-full text-xs font-medium ${
                  review?.status === "APPROVED_BY_DIVISION"
                    ? "bg-emerald-50 text-emerald-700 border border-emerald-100"
                    : "bg-amber-50 text-amber-700 border border-amber-100"
                }`}
              >
                {review?.status === "APPROVED_BY_DIVISION"
                  ? "Approved"
                  : review?.status ?? "Pending"}
              </span>
            </div>
          </div>

          <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
            <section className="rounded-2xl border border-slate-200/80 bg-white shadow-sm overflow-hidden">
              <div className="px-4 py-3 border-b border-slate-100 bg-slate-50/50">
                <h3 className="text-sm font-semibold text-slate-800 flex items-center gap-2">
                  <User className="h-4 w-4 text-slate-500" />
                  Employee
                </h3>
              </div>
              <div className="p-6 space-y-4">
                <p className="font-semibold text-slate-900 text-base">
                  {review?.employee?.fullName ?? "—"}
                </p>
                <div className="space-y-2">
                  <div className="flex items-center gap-2 text-sm">
                    <IdCard className="h-4 w-4 text-slate-400 shrink-0" />
                    <span className="text-slate-500">Employee No:</span>
                    <span className="font-medium text-slate-900">
                      {review?.employee?.employeeNo ??
                        review?.employee?.employees?.employeeNo ??
                        "—"}
                    </span>
                  </div>
                  <div className="flex items-start gap-2 text-sm">
                    <Mail className="h-4 w-4 text-slate-400 shrink-0 mt-0.5" />
                    <div className="min-w-0">
                      <span className="text-slate-500">Email: </span>
                      <span className="font-medium text-slate-900 break-all">
                        {review?.employee?.email ?? "—"}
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
                  {review?.supervisor?.fullName ?? "—"}
                </p>
                <div className="space-y-2">
                  <div className="flex items-center gap-2 text-sm">
                    <IdCard className="h-4 w-4 text-slate-400 shrink-0" />
                    <span className="text-slate-500">Employee No:</span>
                    <span className="font-medium text-slate-900">
                      {review?.supervisor?.employeeNo ??
                        review?.supervisor?.employees?.employeeNo ??
                        "—"}
                    </span>
                  </div>
                  <div className="flex items-start gap-2 text-sm">
                    <Mail className="h-4 w-4 text-slate-400 shrink-0 mt-0.5" />
                    <div className="min-w-0">
                      <span className="text-slate-500">Email: </span>
                      <span className="font-medium text-slate-900 break-all">
                        {review?.supervisor?.email ?? "—"}
                      </span>
                    </div>
                  </div>
                  <div className="flex items-center gap-2 text-sm">
                    <FileCheck className="h-4 w-4 text-slate-400 shrink-0" />
                    <span className="text-slate-500">Designation:</span>
                    <span className="font-medium text-slate-900">
                      {review?.supervisor?.designation?.title ??
                        review?.supervisor?.designationId ??
                        "—"}
                    </span>
                  </div>
                </div>
              </div>
            </section>
          </div>

          {review?.evaluationData?.criteria && (
            <section className="rounded-2xl border border-slate-200/80 bg-white shadow-sm overflow-hidden">
              <div className="px-4 py-3 border-b border-slate-100 bg-slate-50/50">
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
                    const score = review.evaluationData.criteria[c.key];
                    const scoreNum = Number(score);
                    const scoreLabel =
                      scoreNum === 1
                        ? "Poor"
                        : scoreNum === 2
                          ? "Average"
                          : scoreNum === 3
                            ? "Good"
                            : scoreNum === 4
                              ? "Very Good"
                              : scoreNum === 5
                                ? "Excellent"
                                : "—";
                    return (
                      <div
                        key={c.key}
                        className="flex items-center justify-between rounded-xl border border-slate-100 px-3 py-2.5 hover:bg-slate-50/50 transition-colors"
                      >
                        <span className="text-sm text-slate-700">{c.label}</span>
                        <span
                          className={`inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full text-xs font-semibold border ${scoreColor(scoreNum)}`}
                        >
                          {score ?? "—"} · {scoreLabel}
                        </span>
                      </div>
                    );
                  })}
                </div>
              </div>
            </section>
          )}

          {review?.evaluationData && (
            <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
              {review.evaluationData.meta && (
                <section className="rounded-2xl border border-slate-200/80 bg-white shadow-sm overflow-hidden">
                  <div className="px-4 py-3 border-b border-slate-100 bg-slate-50/50">
                    <h3 className="text-sm font-semibold text-slate-800 flex items-center gap-2">
                      <Calendar className="h-4 w-4 text-slate-500" />
                      Evaluation Info
                    </h3>
                  </div>
                  <div className="p-4 space-y-3">
                    {review.evaluationData.meta.evaluationDate && (
                      <div className="flex justify-between text-sm">
                        <span className="text-slate-500">Evaluation Date</span>
                        <span className="font-medium text-slate-900">
                          {formatDate(review.evaluationData.meta.evaluationDate)}
                        </span>
                      </div>
                    )}
                    {review.evaluationData.meta.periodLabel && (
                      <div className="flex justify-between text-sm">
                        <span className="text-slate-500">Review Period</span>
                        <span className="font-medium text-slate-900">
                          {review.evaluationData.meta.periodLabel}
                          {review.evaluationData.meta.periodOtherText
                            ? ` (${review.evaluationData.meta.periodOtherText})`
                            : ""}
                        </span>
                      </div>
                    )}
                    {review.evaluationData.meta.evaluatorName && (
                      <div className="flex justify-between text-sm">
                        <span className="text-slate-500">Evaluated By</span>
                        <span className="font-medium text-slate-900">
                          {review.evaluationData.meta.evaluatorName}
                        </span>
                      </div>
                    )}
                    {review.evaluationData.meta.evaluatorDesignation && (
                      <div className="flex justify-between text-sm">
                        <span className="text-slate-500">Evaluator Designation</span>
                        <span className="font-medium text-slate-900">
                          {review.evaluationData.meta.evaluatorDesignation}
                        </span>
                      </div>
                    )}
                    {review.type && (
                      <div className="flex justify-between text-sm">
                        <span className="text-slate-500">Review Type</span>
                        <span
                          className={`inline-flex items-center px-2 py-0.5 rounded-full text-xs font-medium border ${
                            review.type === "PROBATION"
                              ? "bg-purple-50 text-purple-700 border-purple-100"
                              : review.type === "CONTRACT_RENEWAL"
                                ? "bg-blue-50 text-blue-700 border-blue-100"
                                : "bg-slate-50 text-slate-700 border-slate-200"
                          }`}
                        >
                          {review.type === "PROBATION"
                            ? "Probation"
                            : review.type === "CONTRACT_RENEWAL"
                              ? "Contract Renewal"
                              : review.type}
                        </span>
                      </div>
                    )}
                  </div>
                </section>
              )}

              {review.evaluationData.outcome && (
                <section className="rounded-2xl border border-slate-200/80 bg-white shadow-sm overflow-hidden">
                  <div className="px-4 py-3 border-b border-slate-100 bg-slate-50/50">
                    <h3 className="text-sm font-semibold text-slate-800 flex items-center gap-2">
                      <Award className="h-4 w-4 text-blue-500" />
                      Evaluation Outcome
                    </h3>
                  </div>
                  <div className="p-4 space-y-3">
                    <div className="flex justify-between text-sm">
                      <span className="text-slate-500">Promotion Recommended</span>
                      <span
                        className={`font-medium ${review.evaluationData.outcome.promotionRecommended ? "text-emerald-600" : "text-slate-500"}`}
                      >
                        {review.evaluationData.outcome.promotionRecommended ? "Yes" : "No"}
                      </span>
                    </div>
                    <div className="flex justify-between text-sm">
                      <span className="text-slate-500">Salary Adjustment</span>
                      <span
                        className={`font-medium ${review.evaluationData.outcome.salaryAdjustmentRecommended ? "text-emerald-600" : "text-slate-500"}`}
                      >
                        {review.evaluationData.outcome.salaryAdjustmentRecommended
                          ? `Recommended ${review.evaluationData.outcome.salaryIncrementAmount ? `(USD ${review.evaluationData.outcome.salaryIncrementAmount})` : ""}`
                          : "No"}
                      </span>
                    </div>
                    {review.evaluationData.outcome.probationStatus && (
                      <div className="flex justify-between text-sm">
                        <span className="text-slate-500">Probation Decision</span>
                        <span
                          className={`inline-flex items-center px-2 py-0.5 rounded-full text-xs font-medium border ${
                            review.evaluationData.outcome.probationStatus === "CONFIRMED"
                              ? "bg-emerald-50 text-emerald-700 border-emerald-100"
                              : review.evaluationData.outcome.probationStatus === "EXTENDED"
                                ? "bg-amber-50 text-amber-700 border-amber-100"
                                : "bg-red-50 text-red-700 border-red-100"
                          }`}
                        >
                          {review.evaluationData.outcome.probationStatus === "CONFIRMED"
                            ? "Confirmed"
                            : review.evaluationData.outcome.probationStatus === "EXTENDED"
                              ? "Extended"
                              : "Not Confirmed"}
                        </span>
                      </div>
                    )}
                    {review.evaluationData.outcome.effectiveDate && (
                      <div className="flex justify-between text-sm">
                        <span className="text-slate-500">Effective Date</span>
                        <span className="font-medium text-slate-900">
                          {formatDate(review.evaluationData.outcome.effectiveDate)}
                        </span>
                      </div>
                    )}
                  </div>
                </section>
              )}
            </div>
          )}

          <section className="rounded-2xl border border-slate-200/80 bg-white shadow-sm overflow-hidden">
            <div className="px-4 py-3 border-b border-slate-100 bg-slate-50/50">
              <h3 className="text-sm font-semibold text-slate-800 flex items-center gap-2">
                <FileCheck className="h-4 w-4 text-slate-500" />
                Supervisor Feedback
              </h3>
            </div>
            <div className="p-4">
              <pre className="whitespace-pre-wrap text-sm leading-relaxed text-slate-700 font-sans max-h-[40vh] overflow-y-auto rounded-lg bg-slate-50/50 p-4 border border-slate-100">
                {review?.evaluationData?.meta?.feedback?.trim()
                  ? review.evaluationData.meta.feedback
                  : review?.remarks?.trim()
                    ? review.remarks
                    : "No detailed feedback submitted."}
              </pre>
            </div>
          </section>

          {isDivisionHead && review?.status === "PENDING_DIVISION_APPROVAL" && (
            <div className="flex flex-wrap justify-end gap-3 pt-2">
              <Button
                variant="outline"
                onClick={() => setCorrectionOpen(true)}
                className="gap-2 text-amber-600 border-amber-200 hover:bg-amber-50"
              >
                <AlertCircle className="h-4 w-4" />
                Request Correction
              </Button>
              <Button
                onClick={handleApprove}
                disabled={approvingId === review.id}
                className="gap-2 bg-gradient-to-r from-emerald-600 to-green-600 hover:from-emerald-700 hover:to-green-700 text-white shadow-sm border-0"
              >
                {approvingId === review.id ? (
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
        </div>

        <AlertDialog open={correctionOpen} onOpenChange={setCorrectionOpen}>
          <AlertDialogContent className="max-w-md rounded-2xl border-0 bg-white shadow-2xl p-0 gap-0 overflow-hidden">
            <AlertDialogHeader className="px-6 py-4 border-b border-gray-100 bg-gray-50/50">
              <div className="flex items-center gap-3">
                <div className="w-10 h-10 rounded-xl bg-amber-100 flex items-center justify-center shrink-0">
                  <AlertCircle className="h-5 w-5 text-amber-600" />
                </div>
                <div>
                  <AlertDialogTitle className="text-lg font-bold text-gray-900 m-0">
                    Request Correction
                  </AlertDialogTitle>
                  <p className="text-xs text-gray-500 mt-0.5 font-medium">
                    Provide feedback for the supervisor to adjust
                  </p>
                </div>
              </div>
            </AlertDialogHeader>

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
                onClick={() => setCorrectionOpen(false)}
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
          </AlertDialogContent>
        </AlertDialog>
      </div>
    </HrGuard>
  );
}
