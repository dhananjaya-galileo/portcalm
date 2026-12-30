"use client";

import { useEffect, useState } from "react";
import { useParams, useRouter, useSearchParams } from "next/navigation";
import {
  ClipboardClock,
  Loader2,
  User,
  Calendar,
  CheckCircle2,
  XCircle,
  Clock,
  AlertCircle,
  ChevronLeft,
  Search,
  ArrowRight,
  Target,
  FileText,
  GraduationCap,
  Star,
} from "lucide-react";
import {
  getPipById,
  reviewPip,
  extendPip,
  pushReviewToConfirmation,
  updatePipProgress,
  addMidPointReview,
} from "@/api/hris";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import toast from "react-hot-toast";

export default function SupervisorPipDetailPage() {
  const { pipId } = useParams();
  const router = useRouter();
  const [pip, setPip] = useState<any>(null);
  const [loading, setLoading] = useState(true);

  // Review Modal
  const [reviewModalOpen, setReviewModalOpen] = useState(false);
  const [improved, setImproved] = useState<boolean | null>(null);
  const [reviewRating, setReviewRating] = useState(3);
  const [reviewNotes, setReviewNotes] = useState("");
  const [submittingReview, setSubmittingReview] = useState(false);

  // Extension Modal
  const [extendModalOpen, setExtendModalOpen] = useState(false);
  const [extendDays, setExtendDays] = useState(30);
  const [submittingExtension, setSubmittingExtension] = useState(false);

  // Confirmation Modal
  const [confModalOpen, setConfModalOpen] = useState(false);
  const [confComment, setConfComment] = useState("");
  const [confSalaryIncrement, setConfSalaryIncrement] = useState(false);
  const [confPromotion, setConfPromotion] = useState(false);
  const [submittingConfirmation, setSubmittingConfirmation] = useState(false);

  // Progress Modal
  const [progressModalOpen, setProgressModalOpen] = useState(false);
  const [progressNote, setProgressNote] = useState("");
  const [submittingProgress, setSubmittingProgress] = useState(false);

  // Mid-Point Modal
  const [midPointModalOpen, setMidPointModalOpen] = useState(false);
  const [midPointNotes, setMidPointNotes] = useState("");
  const [submittingMidPoint, setSubmittingMidPoint] = useState(false);

  const fetchPip = async () => {
    try {
      const res = await getPipById(pipId as string);
      if (res?.success && res?.data) {
        setPip(res.data);
      } else if (res) {
        setPip(res);
      }
    } catch (err) {
      console.error("Failed to fetch PIP:", err);
      toast.error("Failed to load PIP details");
    } finally {
      setLoading(false);
    }
  };

  const searchParams = useSearchParams();
  const action = searchParams.get("action");

  useEffect(() => {
    if (pipId) fetchPip();
  }, [pipId]);

  useEffect(() => {
    if (pip && action) {
      if (action === "review") {
        const improvedParam = searchParams.get("improved");
        setImproved(improvedParam === "false" ? false : true);
        setReviewModalOpen(true);
      } else if (action === "extend") {
        setExtendModalOpen(true);
      } else if (action === "confirm") {
        setConfModalOpen(true);
      }

      // Clear the query parameters so the modal doesn't reopen on subsequent data refreshes
      const url = new URL(window.location.href);
      url.searchParams.delete("action");
      url.searchParams.delete("improved");
      window.history.replaceState({}, "", url.pathname);
    }
  }, [pip, action, searchParams]);

  const handleReview = async () => {
    if (improved === null) return;
    setSubmittingReview(true);
    try {
      const res = await reviewPip(pipId as string, {
        improved,
        notes: reviewNotes,
        rating: improved && !pip.behavioralIssueId ? reviewRating : undefined,
      });
      if (res?.success) {
        toast.success("PIP reviewed successfully");
        setReviewModalOpen(false);
        fetchPip();
      } else {
        toast.error(res?.message || "Failed to review PIP");
      }
    } catch (err: any) {
      toast.error(
        err?.response?.data?.message || err?.message || "Error reviewing PIP",
      );
    } finally {
      setSubmittingReview(false);
    }
  };

  const handleExtend = async () => {
    setSubmittingExtension(true);
    try {
      const res = await extendPip(pipId as string, { extendDays });
      if (res?.success || res?.id) {
        toast.success("PIP extended successfully");
        setExtendModalOpen(false);
        fetchPip();
      } else {
        toast.error((res as any)?.message || "Failed to extend PIP");
      }
    } catch (err: any) {
      toast.error(
        err?.response?.data?.message || err?.message || "Error extending PIP",
      );
    } finally {
      setSubmittingExtension(false);
    }
  };

  const handleSubmitConfirmation = async () => {
    if (!pip?.reviewId) return;
    setSubmittingConfirmation(true);
    try {
      const res = await pushReviewToConfirmation(pip.reviewId, {
        comment: confComment.trim() || undefined,
        salaryIncrement: confSalaryIncrement,
        promotion: confPromotion,
        autoApprove: true, // 🔥 AUTO-CONFIRM after PIP success
      });
      if (res?.success || (res as any)?.data) {
        toast.success("Push to Confirmation sent successfully!");
        setConfModalOpen(false);
        router.push("/employee/supervisor/confirmations");
      } else {
        toast.error((res as any)?.message || "Failed to submit confirmation");
      }
    } catch (err: any) {
      toast.error(
        err?.response?.data?.message ||
          err?.message ||
          "Failed to submit confirmation",
      );
    } finally {
      setSubmittingConfirmation(false);
    }
  };

  const handleUpdateProgress = async () => {
    if (!progressNote.trim()) return;
    setSubmittingProgress(true);
    try {
      const res = await updatePipProgress(pipId as string, {
        note: progressNote,
      });
      if (res?.success) {
        toast.success("Progress updated successfully");
        setProgressModalOpen(false);
        setProgressNote("");
        fetchPip();
      }
    } catch (err) {
      toast.error("Failed to update progress");
    } finally {
      setSubmittingProgress(false);
    }
  };

  const handleAddMidPointReview = async () => {
    if (!midPointNotes.trim()) return;
    setSubmittingMidPoint(true);
    try {
      const res = await addMidPointReview(pipId as string, {
        notes: midPointNotes,
      });
      if (res?.success) {
        toast.success("Mid-point review added");
        setMidPointModalOpen(false);
        setMidPointNotes("");
        fetchPip();
      }
    } catch (err) {
      toast.error("Failed to add mid-point review");
    } finally {
      setSubmittingMidPoint(false);
    }
  };

  const isExpired = () => {
    if (!pip?.endDate) return false;
    return new Date() >= new Date(pip.endDate);
  };

  if (loading) {
    return (
      <div className="min-h-screen flex items-center justify-center bg-slate-50">
        <Loader2 className="h-8 w-8 animate-spin text-amber-500" />
      </div>
    );
  }

  if (!pip) {
    return (
      <div className="min-h-screen flex flex-col items-center justify-center bg-slate-50 gap-4">
        <AlertCircle className="h-12 w-12 text-slate-400" />
        <h2 className="text-xl font-bold text-slate-800">PIP not found</h2>
        <Button variant="outline" onClick={() => router.back()}>
          Go Back
        </Button>
      </div>
    );
  }

  const isCompleted = ["SUCCESS", "FAILED", "CLOSED"].includes(pip.status);
  const isAwaitingAck = !pip.isEmployeeAcknowledged;
  const isImproved =
    pip.status === "SUCCESS" ||
    (pip.status === "CLOSED" && pip.isImproved === true);
  const isConfirmationInitiated = (pip?.review?.confirmations || []).some(
    (c: any) => !["REJECTED", "CANCELLED"].includes(c.status),
  );

  return (
    <div className="min-h-screen bg-slate-50/50 font-inter">
      {/* Sticky Header */}
      <div className=" top-0 z-50 bg-slate-50/50 pt-6 px-6">
        <header className="max-w-6xl mx-auto bg-white/90 backdrop-blur-md border border-slate-200/80 shadow-sm transition-all duration-300 px-6 py-4 rounded-xl">
          <div className="flex flex-col md:flex-row md:items-center justify-between ">
            <div className="flex items-center gap-4">
              <Button
                variant="ghost"
                size="icon"
                className="h-9 w-9 rounded-full hover:bg-slate-100 flex-shrink-0 transition-colors"
                onClick={() => router.back()}
              >
                <ChevronLeft className="h-5 w-5 text-slate-600" />
              </Button>
              <div>
                <div className="flex items-center gap-2 mb-0.5">
                  <div className="h-1 w-1 rounded-full bg-slate-200" />
                  {pip.status === "ACTIVE" && (
                    <Badge className="bg-amber-100 text-amber-700 hover:bg-amber-100 shadow-none text-[10px] font-bold px-1.5 py-0 border-transparent">
                      ACTIVE
                    </Badge>
                  )}
                  {pip.status === "CLOSED" && (
                    <Badge className="bg-emerald-100 text-emerald-700 hover:bg-emerald-100 shadow-none text-[10px] font-bold px-1.5 py-0 border-transparent">
                      CLOSED
                    </Badge>
                  )}
                  {pip.status === "EXTENDED" && (
                    <Badge className="bg-blue-100 text-blue-700 hover:bg-blue-100 shadow-none text-[10px] font-bold px-1.5 py-0 border-transparent">
                      EXTENDED
                    </Badge>
                  )}
                  {pip.status === "SUCCESS" && (
                    <Badge className="bg-emerald-100 text-emerald-700 hover:bg-emerald-100 shadow-none text-[10px] font-bold px-1.5 py-0 border-transparent">
                      SUCCESS
                    </Badge>
                  )}
                  {pip.status === "FAILED" && (
                    <Badge className="bg-rose-100 text-rose-700 hover:bg-rose-100 shadow-none text-[10px] font-bold px-1.5 py-0 border-transparent">
                      FAILED
                    </Badge>
                  )}
                </div>
                <h1 className="text-xl font-semibold text-slate-900 tracking-tight leading-none">
                  {pip.employee?.fullName}
                </h1>
              </div>
            </div>

            <div className="flex items-center gap-2.5">
              {isImproved &&
                !isConfirmationInitiated &&
                !pip.behavioralIssueId && (
                  <Button
                    onClick={() => setConfModalOpen(true)}
                    className="bg-emerald-600 hover:bg-emerald-700 text-white gap-2 font-bold px-5 h-10 shadow-lg shadow-emerald-200"
                  >
                    <GraduationCap className="h-4 w-4" />
                    Initialize Probation Confirmation
                  </Button>
                )}

              {!isCompleted && (
                <div className="flex items-center gap-2">
                  <Button
                    variant="outline"
                    onClick={() => setProgressModalOpen(true)}
                    className="border-slate-200 text-slate-600 hover:bg-slate-50 gap-2 font-bold px-4 h-10"
                  >
                    <ArrowRight className="h-4 w-4 text-slate-400 rotate-270" />
                    Add Progress
                  </Button>

                  {!pip.midPointReviewDate && (
                    <Button
                      variant="outline"
                      onClick={() => setMidPointModalOpen(true)}
                      className="border-blue-200 text-blue-600 hover:bg-blue-50 gap-2 font-bold px-4 h-10"
                    >
                      <Star className="h-4 w-4" />
                      Mid-Point Review
                    </Button>
                  )}

                  <Button
                    onClick={() => {
                      if (!isExpired()) {
                        toast.error(
                          "PIP period not ended. You can only close after the end date.",
                        );
                        return;
                      }
                      setImproved(true);
                      setReviewModalOpen(true);
                    }}
                    className="bg-emerald-600 hover:bg-emerald-700 text-white gap-2 font-semibold px-5 h-10 shadow-lg shadow-emerald-200 transition-all active:scale-95"
                  >
                    <CheckCircle2 className="h-4 w-4" />
                    {pip.behavioralIssueId ? "PIP Close" : "PIP Success"}
                  </Button>

                  {!pip.behavioralIssueId && (
                    <Button
                      onClick={() => {
                        if (!isExpired()) {
                          toast.error(
                            "PIP period not ended. You can only fail after the end date.",
                          );
                          return;
                        }
                        setImproved(false);
                        setReviewModalOpen(true);
                      }}
                      className="bg-rose-600 hover:bg-rose-700 text-white gap-2 font-bold px-5 h-10 shadow-lg shadow-rose-200 transition-all active:scale-95"
                    >
                      <XCircle className="h-4 w-4" />
                      Discontinue Employee
                    </Button>
                  )}

                  <Button
                    variant="outline"
                    onClick={() => {
                      if (!isExpired()) {
                        toast.error(
                          "PIP period not ended. You can only extend after the current end date.",
                        );
                        return;
                      }
                      setExtendModalOpen(true);
                    }}
                    className="border-slate-200 text-slate-600 hover:bg-slate-50 gap-2 font-bold px-4 h-10 transition-all"
                  >
                    <Clock className="h-4 w-4 text-slate-400" />
                    Extend
                  </Button>
                </div>
              )}
            </div>
          </div>
        </header>
      </div>

      <div className="max-w-6xl mx-auto p-6 grid grid-cols-1 lg:grid-cols-3 gap-6">
        {/* Main Content */}
        <div className="lg:col-span-2 space-y-6">
          {/* Employee & Job Info */}
          <div className="bg-white rounded-2xl border border-slate-200 shadow-sm p-6">
            <h3 className="text-sm font-bold text-slate-400 uppercase tracking-wider mb-6 flex items-center gap-2">
              <User className="h-4 w-4" />
              Employee Profile
            </h3>
            <div className="grid grid-cols-1 md:grid-cols-2 gap-8">
              <div className="space-y-4">
                <div>
                  <Label className="text-slate-500 text-xs font-medium">
                    FULL NAME
                  </Label>
                  <p className="text-slate-900 font-bold text-lg">
                    {pip.employee?.fullName}
                  </p>
                </div>
                <div>
                  <Label className="text-slate-500 text-xs font-medium">
                    EMPLOYEE NO
                  </Label>
                  <p className="text-slate-900 font-semibold">
                    {pip.employee?.employeeNo ||
                      pip.employee?.employeeId ||
                      "—"}
                  </p>
                </div>
              </div>
              <div className="space-y-4">
                <div>
                  <Label className="text-slate-500 text-xs font-medium">
                    GRADE
                  </Label>
                  <Badge
                    variant="outline"
                    className="mt-1 bg-slate-50 text-slate-700 border-slate-200"
                  >
                    Grade {pip.employee?.grade || "N/A"}
                  </Badge>
                </div>
                <div className="flex items-center justify-between">
                  <div>
                    <Label className="text-slate-500 text-xs font-medium">
                      EMPLOYMENT STATUS
                    </Label>
                    <p className="text-slate-900 font-semibold">
                      {pip.employee?.employmentStatus?.replace(/_/g, " ")}
                    </p>
                  </div>
                  {isImproved &&
                    !isConfirmationInitiated &&
                    !pip.behavioralIssueId && (
                      <Button
                        size="sm"
                        onClick={() => setConfModalOpen(true)}
                        className="bg-emerald-100 text-emerald-700 hover:bg-emerald-200 border-none shadow-none font-bold gap-1.5 h-8 px-3 rounded-lg"
                      >
                        <CheckCircle2 className="h-3.5 w-3.5" />
                        Confirm Employee
                      </Button>
                    )}
                  {isConfirmationInitiated && !pip.behavioralIssueId && (
                    <Badge className="bg-emerald-50 text-emerald-600 border-emerald-100 font-bold h-7">
                      CONFIRMATION INITIATED
                    </Badge>
                  )}
                </div>
              </div>
            </div>
          </div>

          {/* PIP Details (New Workflow Fields) */}
          <div className="bg-white rounded-2xl border border-slate-200 shadow-sm overflow-hidden">
            <div className="p-6 border-b border-slate-50 bg-slate-50/30">
              <h3 className="text-sm font-bold text-slate-900 uppercase tracking-wider flex items-center gap-2">
                <Target className="h-4 w-4 text-blue-500" />
                Performance Improvement Plan Details
              </h3>
            </div>

            <div className="p-6 space-y-8">
              <div className="grid gap-3 p-4 bg-amber-50/50 rounded-xl border border-amber-100">
                <span className="text-[10px] font-bold text-amber-700 uppercase tracking-widest">
                  Initial Reason / Context
                </span>
                <p className="text-sm text-slate-700 leading-relaxed font-medium">
                  "{pip.reason}"
                </p>
              </div>

              <div className="grid gap-6">
                <div className="grid gap-2">
                  <Label className="text-slate-500 text-[10px] font-bold uppercase tracking-widest">
                    Performance Gaps
                  </Label>
                  <div className="p-4 bg-slate-50 rounded-xl border border-slate-100 text-sm text-slate-800 whitespace-pre-wrap leading-relaxed shadow-inner font-medium">
                    {pip.performanceGaps || "Not specified."}
                  </div>
                </div>

                <div className="grid sm:grid-cols-2 gap-6">
                  <div className="grid gap-2">
                    <Label className="text-slate-500 text-[10px] font-bold uppercase tracking-widest">
                      PIP Objectives
                    </Label>
                    <div className="p-4 bg-slate-50 rounded-xl border border-slate-100 text-sm text-slate-800 whitespace-pre-wrap leading-relaxed">
                      {pip.objectives || "Not specified."}
                    </div>
                  </div>
                  <div className="grid gap-2">
                    <Label className="text-slate-500 text-[10px] font-bold uppercase tracking-widest">
                      Supporting Resources
                    </Label>
                    <div className="p-4 bg-slate-50 rounded-xl border border-slate-100 text-sm text-slate-800 whitespace-pre-wrap leading-relaxed">
                      {pip.supportingResources || "Not specified."}
                    </div>
                  </div>
                </div>

                <div className="grid sm:grid-cols-2 gap-6">
                  <div className="grid gap-2">
                    <Label className="text-blue-600 text-[10px] font-bold uppercase tracking-widest">
                      Specific Goals
                    </Label>
                    <div className="p-4 bg-blue-50/30 rounded-2xl border border-blue-100 text-sm text-slate-900 whitespace-pre-wrap leading-relaxed font-semibold">
                      {pip.goals || "Not specified."}
                    </div>
                  </div>
                  <div className="grid gap-2">
                    <Label className="text-emerald-600 text-[10px] font-bold uppercase tracking-widest">
                      Success Criteria
                    </Label>
                    <div className="p-4 bg-emerald-50/30 rounded-2xl border border-emerald-100 text-sm text-slate-900 whitespace-pre-wrap leading-relaxed font-semibold">
                      {pip.successCriteria || "Not specified."}
                    </div>
                  </div>
                </div>
              </div>
            </div>
          </div>

          {/* Progress Tracking Timeline */}
          <div className="bg-white rounded-2xl border border-slate-200 shadow-sm overflow-hidden">
            <div className="p-6 border-b border-slate-50 bg-slate-50/30 flex items-center justify-between">
              <h3 className="text-sm font-bold text-slate-900 uppercase tracking-wider flex items-center gap-2">
                <Clock className="h-4 w-4 text-amber-500" />
                Progress Monitoring
              </h3>
              {!isCompleted && (
                <Button
                  size="sm"
                  variant="ghost"
                  onClick={() => setProgressModalOpen(true)}
                  className="text-xs font-bold text-amber-600 hover:text-amber-700 hover:bg-amber-50"
                >
                  + Add Update
                </Button>
              )}
            </div>

            <div className="p-6">
              {!pip.progressUpdates || pip.progressUpdates.length === 0 ? (
                <div className="p-8 text-center text-slate-400">
                  <p className="text-xs font-medium">
                    No progress updates recorded yet.
                  </p>
                </div>
              ) : (
                <div className="space-y-6 relative before:absolute before:inset-0 before:left-2 before:w-0.5 before:bg-slate-100">
                  {pip.progressUpdates
                    .slice()
                    .reverse()
                    .map((update: any, i: number) => (
                      <div key={i} className="flex gap-4 relative pl-8">
                        <div className="absolute left-0 top-1.5 w-4 h-4 rounded-full border-4 border-white bg-amber-400 shadow-sm" />
                        <div className="flex-1">
                          <div className="flex items-center justify-between mb-1">
                            <span className="text-[11px] font-bold text-slate-400 uppercase tracking-wider">
                              {new Date(update.date).toLocaleDateString()}
                            </span>
                          </div>
                          <p className="text-sm text-slate-700 bg-slate-50 p-3 rounded-xl border border-slate-100">
                            {update.note}
                          </p>
                        </div>
                      </div>
                    ))}
                </div>
              )}
            </div>
          </div>

          {/* Mid-Point Review Section */}
          {(pip.midPointReviewDate || (!isCompleted && !isAwaitingAck)) && (
            <div className="bg-white rounded-2xl border border-slate-200 shadow-sm overflow-hidden">
              <div className="p-6 border-b border-slate-50 bg-slate-50/30">
                <h3 className="text-sm font-bold text-slate-900 uppercase tracking-wider flex items-center gap-2">
                  <Star className="h-4 w-4 text-blue-500" />
                  Mid-Point Review
                </h3>
              </div>
              <div className="p-6">
                {pip.midPointReviewDate ? (
                  <div className="p-5 bg-blue-50/50 rounded-2xl border border-blue-100">
                    <div className="flex items-center justify-between mb-3">
                      <Badge className="bg-blue-600 text-white border-none text-[10px] font-bold">
                        CONDUCTED
                      </Badge>
                      <span className="text-[10px] text-blue-400 font-bold uppercase">
                        {new Date(pip.midPointReviewDate).toLocaleDateString()}
                      </span>
                    </div>
                    <p className="text-sm text-slate-800 leading-relaxed font-medium">
                      {pip.midPointReviewNotes}
                    </p>
                  </div>
                ) : (
                  <div className="text-center p-6 border-2 border-dashed border-slate-100 rounded-2xl">
                    <p className="text-xs text-slate-400 font-bold uppercase mb-4">
                      Awaiting Mid-Point Feedback
                    </p>
                    <Button
                      variant="outline"
                      onClick={() => setMidPointModalOpen(true)}
                      className="rounded-xl border-blue-200 text-blue-600 hover:bg-blue-50 font-bold px-6"
                    >
                      Conduct Mid-Point Review Now
                    </Button>
                  </div>
                )}
              </div>
            </div>
          )}

          {/* Acknowledgements Timeline */}
          <div className="bg-white rounded-2xl border border-slate-200 shadow-sm p-6 overflow-hidden relative">
            <h3 className="text-sm font-bold text-slate-400 uppercase tracking-wider mb-8 flex items-center gap-2">
              <CheckCircle2 className="h-4 w-4" />
              Acknowledgment Pipeline
            </h3>

            <div className="space-y-8 relative before:absolute before:inset-0 before:left-[17px] before:w-0.5 before:bg-slate-100 before:pointer-events-none">
              {/* Initiation Acknowledgement */}
              <div className="flex gap-4 relative">
                <div
                  className={`w-9 h-9 rounded-full flex items-center justify-center shrink-0 z-10 ${pip.isEmployeeAcknowledged ? "bg-emerald-500 text-white" : "bg-slate-100 text-slate-400"}`}
                >
                  {pip.isEmployeeAcknowledged ? (
                    <CheckCircle2 className="h-5 w-5" />
                  ) : (
                    <Clock className="h-5 w-5" />
                  )}
                </div>
                <div className="flex-1 pb-4">
                  <p className="font-bold text-slate-900 leading-none mb-1">
                    PIP Initiation
                  </p>
                  <p className="text-xs text-slate-500 mb-2">
                    Employee signs off on the performance plan
                  </p>
                  {pip.isEmployeeAcknowledged ? (
                    <div className="bg-slate-50 p-3 rounded-lg border border-slate-100">
                      <p className="text-xs text-slate-700 italic">
                        "{pip.employeeComment || "No comment provided"}"
                      </p>
                      <p className="text-[10px] text-slate-400 font-bold mt-2 font-mono">
                        ACKNOWLEDGED ON{" "}
                        {new Date(pip.employeeAcknowledgedAt).toLocaleString()}
                      </p>
                    </div>
                  ) : (
                    <Badge
                      variant="secondary"
                      className="bg-slate-100 text-slate-500"
                    >
                      PENDING ACTION
                    </Badge>
                  )}
                </div>
              </div>
            </div>
          </div>
        </div>

        {/* Sidebar Info */}
        <div className="space-y-6">
          {/* Validity Status */}
          <div className="bg-white rounded-2xl border border-slate-200 shadow-sm p-6">
            <h3 className="text-sm font-bold text-slate-500 mb-4">
              PIP Timeline
            </h3>
            <div className="space-y-5">
              <div className="flex items-center gap-4">
                <div className="w-10 h-10 rounded-xl bg-slate-50 flex items-center justify-center shrink-0">
                  <Calendar className="h-5 w-5 text-slate-400" />
                </div>
                <div>
                  <p className="text-[10px] text-slate-400 font-bold uppercase tracking-wider">
                    Start Date
                  </p>
                  <p className="text-sm font-bold text-slate-900">
                    {new Date(pip.startDate).toLocaleDateString()}
                  </p>
                </div>
              </div>
              <div className="flex items-center gap-4">
                <div className="w-10 h-10 rounded-xl bg-slate-50 flex items-center justify-center shrink-0">
                  <Clock className="h-5 w-5 text-slate-400" />
                </div>
                <div>
                  <p className="text-[10px] text-slate-400 font-bold uppercase tracking-wider">
                    End Date
                  </p>
                  <p
                    className={`text-sm font-bold ${isExpired() ? "text-rose-600" : "text-slate-900"}`}
                  >
                    {new Date(pip.endDate).toLocaleDateString()}
                  </p>
                </div>
              </div>
              <div className="flex items-center gap-4">
                <div className="w-10 h-10 rounded-xl bg-slate-50 flex items-center justify-center shrink-0">
                  <ArrowRight className="h-5 w-5 text-slate-400" />
                </div>
                <div>
                  <p className="text-[10px] text-slate-400 font-bold uppercase tracking-wider">
                    Duration
                  </p>
                  <p className="text-sm font-bold text-slate-900">
                    {pip.durationDays} Days
                  </p>
                </div>
              </div>
            </div>

            {!isCompleted && isExpired() && (
              <div className="mt-6 p-4 bg-rose-50 border border-rose-100 rounded-xl flex items-start gap-3">
                <AlertCircle className="h-4 w-4 text-rose-500 shrink-0 mt-0.5" />
                <p className="text-xs text-rose-700 font-medium">
                  {" "}
                  The PIP period has expired. Please submit a review to proceed.
                </p>
              </div>
            )}
          </div>

          {/* Performance Snapshot */}
          {pip.review && (
            <div className="bg-white rounded-2xl border border-slate-200 shadow-sm p-6 overflow-hidden relative">
              <div className="absolute right-0 top-0 opacity-10 translate-x-1/4 -translate-y-1/4">
                <FileText className="h-32 w-32" />
              </div>
              <h3 className="text-sm font-bold text-slate-500 mb-4">
                Original Review
              </h3>
              <div className="space-y-4 relative z-10">
                <div className="flex items-center justify-between">
                  <span className="text-[13px] text-slate-600">Rating</span>
                  <span className="inline-flex items-center gap-1 font-bold text-amber-600 bg-amber-50 px-2 py-0.5 rounded-lg border border-amber-100">
                    <Star className="h-3.5 w-3.5 fill-amber-400" />
                    {pip.review.rating}/5
                  </span>
                </div>
                <div className="flex items-center justify-between">
                  <span className="text-[13px] text-slate-600">Period</span>
                  <span className="font-bold text-slate-900 text-sm">
                    {pip.review.reviewPeriod}
                  </span>
                </div>
              </div>
            </div>
          )}
        </div>
      </div>

      {/* Review Modal */}
      <Dialog open={reviewModalOpen} onOpenChange={setReviewModalOpen}>
        <DialogContent className="max-w-sm bg-white rounded-xl p-0 overflow-hidden border-none shadow-2xl">
          <div
            className={`${improved ? "bg-emerald-600" : "bg-rose-600"} p-5 text-white overflow-hidden relative transition-colors duration-300`}
          >
            {improved ? (
              <CheckCircle2 className="absolute right-0 bottom-0 h-24 w-24 opacity-10 translate-x-1/4 translate-y-1/4" />
            ) : (
              <XCircle className="absolute right-0 bottom-0 h-24 w-24 opacity-10 translate-x-1/4 translate-y-1/4" />
            )}
            <DialogTitle className="text-lg font-bold flex items-center gap-2">
              <div className="w-8 h-8 rounded-lg bg-white/10 flex items-center justify-center">
                {improved ? (
                  <CheckCircle2 className="h-5 w-5 text-white" />
                ) : (
                  <XCircle className="h-5 w-5 text-white" />
                )}
              </div>
              {improved ? "PIP Close (Success)" : "PIP Not Confirmed"}
            </DialogTitle>
            <DialogDescription className="text-white/80 mt-1.5 text-xs leading-relaxed">
              {improved
                ? `Marking ${pip.employee?.fullName} as successfully improved.`
                : `Identifying ${pip.employee?.fullName} as not improved.`}
            </DialogDescription>
          </div>

          <div className="p-4 space-y-4">
            {/* Removed redundant toggle - state is determined by the button clicked */}

            {improved === true && !pip.behavioralIssueId && (
              <div className="space-y-2.5 animate-in slide-in-from-top-2 duration-200">
                <Label className="text-slate-700 font-bold text-[13px]">
                  New Performance Rating
                </Label>
                <Select
                  value={reviewRating.toString()}
                  onValueChange={(val) => setReviewRating(Number(val))}
                >
                  <SelectTrigger className="w-full h-11 bg-slate-50 border-slate-200 rounded-xl focus:ring-amber-500/20 focus:border-amber-500 transition-all">
                    <div className="flex items-center gap-2">
                      <Star className="h-4 w-4 text-amber-500 fill-amber-400" />
                      <SelectValue placeholder="Select rating" />
                    </div>
                  </SelectTrigger>
                  <SelectContent className="rounded-xl border-slate-200 shadow-xl overflow-hidden">
                    <SelectItem
                      value="3"
                      className="py-3 focus:bg-amber-50 focus:text-amber-900 cursor-pointer"
                    >
                      <div className="flex items-center gap-2">
                        <span className="font-bold text-slate-900">
                          3 — Satisfactory
                        </span>
                      </div>
                    </SelectItem>
                    <SelectItem
                      value="4"
                      className="py-3 focus:bg-amber-50 focus:text-amber-900 cursor-pointer"
                    >
                      <div className="flex items-center gap-2">
                        <span className="font-bold text-slate-900">
                          4 — Very Good
                        </span>
                      </div>
                    </SelectItem>
                    <SelectItem
                      value="5"
                      className="py-3 focus:bg-amber-50 focus:text-amber-900 cursor-pointer"
                    >
                      <div className="flex items-center gap-2">
                        <span className="font-bold text-slate-900">
                          5 — Exceptional
                        </span>
                      </div>
                    </SelectItem>
                  </SelectContent>
                </Select>
                <p className="text-[10px] text-slate-500 font-medium px-1">
                  Rating must be 3 or above to qualify for confirmation.
                </p>
              </div>
            )}

            <div className="space-y-2">
              <Label className="text-slate-700 font-bold text-[13px]">
                {improved ? "Success Remarks" : "Discontinuation Reason"}
              </Label>
              <Textarea
                placeholder={
                  improved
                    ? "Detail the improvements observed..."
                    : "Explain why the employee failed to improve..."
                }
                value={reviewNotes}
                onChange={(e) => setReviewNotes(e.target.value)}
                className="rounded-xl border-slate-200 min-h-[80px] text-sm bg-slate-50/30 focus:bg-white transition-colors"
                required
              />
              {!improved && (
                <div className="p-2.5 bg-amber-50 border border-amber-100 rounded-lg flex items-start gap-2">
                  <AlertCircle className="h-3.5 w-3.5 text-amber-500 shrink-0 mt-0.5" />
                  <p className="text-[10px] text-amber-700 font-medium leading-tight">
                    Confirming "Not Improved" will immediately trigger the
                    employee discontinuation process.
                  </p>
                </div>
              )}
            </div>
          </div>

          <div className="p-4 bg-slate-50 flex gap-2.5">
            <Button
              variant="outline"
              className="flex-1 rounded-xl font-bold h-10 text-sm"
              onClick={() => setReviewModalOpen(false)}
              disabled={submittingReview}
            >
              Cancel
            </Button>
            <Button
              className={`flex-1 ${improved ? "bg-emerald-600 hover:bg-emerald-700" : "bg-rose-600 hover:bg-rose-700"} text-white rounded-xl font-bold h-10 text-sm shadow-md transition-colors`}
              onClick={handleReview}
              disabled={submittingReview}
            >
              {submittingReview ? (
                <Loader2 className="h-4 w-4 animate-spin" />
              ) : improved ? (
                "Save Success"
              ) : (
                "Discontinue Employee"
              )}
            </Button>
          </div>
        </DialogContent>
      </Dialog>

      {/* Extension Modal */}
      <Dialog open={extendModalOpen} onOpenChange={setExtendModalOpen}>
        <DialogContent className="max-w-sm bg-white rounded-3xl p-0 overflow-hidden border-none shadow-2xl">
          <div className="bg-slate-900 p-5 text-white overflow-hidden relative">
            <Clock className="absolute right-0 bottom-0 h-24 w-24 opacity-10 translate-x-1/4 translate-y-1/4" />
            <DialogTitle className="text-lg font-bold flex items-center gap-2">
              <div className="w-8 h-8 rounded-lg bg-white/10 flex items-center justify-center">
                <Clock className="h-5 w-5 text-blue-400" />
              </div>
              Extend PIP Period
            </DialogTitle>
            <DialogDescription className="text-slate-400 mt-1.5 text-xs">
              Add more days to the improvement period
            </DialogDescription>
          </div>

          <div className="p-4 space-y-4">
            <div className="space-y-3">
              <Label className="text-slate-700 font-bold text-[13px]">
                Additional Days
              </Label>
              <div className="flex items-center gap-3 bg-slate-50 p-4 rounded-xl border border-slate-100">
                <Clock className="h-6 w-6 text-blue-500" />
                <div className="flex-1">
                  <Input
                    type="number"
                    min="1"
                    max="180"
                    value={extendDays}
                    onChange={(e) => setExtendDays(Number(e.target.value))}
                    className="h-10 text-xl font-bold bg-transparent border-none focus-visible:ring-0 px-0"
                  />
                  <p className="text-[10px] text-slate-400 font-bold uppercase tracking-wider">
                    DAYS TO EXTEND
                  </p>
                </div>
              </div>
              <p className="text-[10px] text-slate-500 leading-relaxed px-1">
                New end date:
                <span className="font-bold text-slate-700">
                  {" "}
                  {new Date(
                    new Date(pip.endDate).getTime() +
                      extendDays * 24 * 60 * 60 * 1000,
                  ).toLocaleDateString()}
                </span>
              </p>
            </div>
          </div>

          <div className="p-4 bg-slate-50 flex gap-2.5">
            <Button
              variant="outline"
              className="flex-1 rounded-xl font-bold h-10 text-sm"
              onClick={() => setExtendModalOpen(false)}
              disabled={submittingExtension}
            >
              Cancel
            </Button>
            <Button
              className="flex-1 bg-slate-900 hover:bg-slate-800 text-white rounded-xl font-bold h-10 text-sm shadow-md"
              onClick={handleExtend}
              disabled={submittingExtension || !extendDays}
            >
              {submittingExtension ? (
                <Loader2 className="h-4 w-4 animate-spin" />
              ) : (
                "Confirm Extension"
              )}
            </Button>
          </div>
        </DialogContent>
      </Dialog>

      {/* Push to Confirmation Modal */}
      <Dialog open={confModalOpen} onOpenChange={setConfModalOpen}>
        <DialogContent className="max-w-sm bg-white rounded-3xl p-0 overflow-hidden border-none shadow-2xl">
          <div className="bg-slate-900 p-5 text-white overflow-hidden relative">
            <GraduationCap className="absolute right-0 bottom-0 h-24 w-24 opacity-10 translate-x-1/4 translate-y-1/4" />
            <DialogTitle className="text-lg font-bold flex items-center gap-2">
              <div className="w-8 h-8 rounded-lg bg-white/10 flex items-center justify-center">
                <CheckCircle2 className="h-5 w-5 text-emerald-400" />
              </div>
              Confirm Probation
            </DialogTitle>
            <DialogDescription className="text-slate-400 mt-1.5 text-xs">
              Employee has successfully completed their PIP
            </DialogDescription>
          </div>

          <div className="p-4 space-y-4">
            <div className="space-y-3">
              <div className="flex items-center gap-2 p-2.5 bg-emerald-50 rounded-xl border border-emerald-100">
                <Star className="h-3.5 w-3.5 text-emerald-600 fill-emerald-600" />
                <span className="text-[10px] font-bold text-emerald-800 uppercase tracking-wide">
                  PIP Performance: SUCCESS
                </span>
              </div>

              <div className="space-y-2.5">
                <Label className="text-slate-700 font-bold text-[13px]">
                  Supervisor Recommendation
                </Label>
                <div className="space-y-2">
                  <label className="flex items-center gap-2.5 p-2.5 bg-slate-50 rounded-xl border border-slate-100 cursor-pointer hover:bg-slate-100 transition-colors">
                    <input
                      type="checkbox"
                      checked={confSalaryIncrement}
                      onChange={(e) => setConfSalaryIncrement(e.target.checked)}
                      className="h-3.5 w-3.5 rounded border-slate-300 text-emerald-600 focus:ring-emerald-500"
                    />
                    <div>
                      <span className="text-[13px] font-bold text-slate-800">
                        Salary Increment
                      </span>
                      <p className="text-[9px] text-slate-500 uppercase font-bold tracking-tight">
                        Based on appraisal
                      </p>
                    </div>
                  </label>

                  <label className="flex items-center gap-2.5 p-2.5 bg-slate-50 rounded-xl border border-slate-100 cursor-pointer hover:bg-slate-100 transition-colors">
                    <input
                      type="checkbox"
                      checked={confPromotion}
                      onChange={(e) => setConfPromotion(e.target.checked)}
                      className="h-3.5 w-3.5 rounded border-slate-300 text-emerald-600 focus:ring-emerald-500"
                    />
                    <div>
                      <span className="text-[13px] font-bold text-slate-800">
                        Recommend Promotion
                      </span>
                      <p className="text-[9px] text-slate-500 uppercase font-bold tracking-tight">
                        Higher grade/role
                      </p>
                    </div>
                  </label>
                </div>
              </div>

              <div className="space-y-1.5">
                <Label className="text-slate-700 font-bold text-[13px]">
                  Confirmation Remarks
                </Label>
                <Textarea
                  placeholder="Justification for permanent status..."
                  value={confComment}
                  onChange={(e) => setConfComment(e.target.value)}
                  className="rounded-xl border-slate-200 min-h-[80px] text-sm"
                />
              </div>
            </div>
          </div>

          <div className="p-4 bg-slate-50 flex gap-2.5">
            <Button
              variant="outline"
              className="flex-1 rounded-xl font-bold h-10 text-sm"
              onClick={() => setConfModalOpen(false)}
              disabled={submittingConfirmation}
            >
              Cancel
            </Button>
            <Button
              className="flex-1 bg-emerald-600 hover:bg-emerald-700 text-white rounded-xl font-bold h-10 text-sm shadow-md"
              onClick={handleSubmitConfirmation}
              disabled={submittingConfirmation}
            >
              {submittingConfirmation ? (
                <Loader2 className="h-4 w-4 animate-spin" />
              ) : (
                "Confirm Employee"
              )}
            </Button>
          </div>
        </DialogContent>
      </Dialog>
      {/* Progress Update Modal */}
      <Dialog open={progressModalOpen} onOpenChange={setProgressModalOpen}>
        <DialogContent className="max-w-sm bg-white rounded-3xl p-0 overflow-hidden border-none shadow-2xl">
          <div className="bg-amber-500 p-5 text-white overflow-hidden relative">
            <Clock className="absolute right-0 bottom-0 h-24 w-24 opacity-10 translate-x-1/4 translate-y-1/4" />
            <DialogTitle className="text-lg font-bold">
              Add Progress Update
            </DialogTitle>
            <DialogDescription className="text-amber-50 mt-1 text-xs">
              Record ongoing performance observations
            </DialogDescription>
          </div>
          <div className="p-5 space-y-4">
            <div className="space-y-2">
              <Label className="text-slate-700 font-bold text-[13px]">
                Observation / Feedback
              </Label>
              <Textarea
                placeholder="What has been observed since the last update?..."
                value={progressNote}
                onChange={(e) => setProgressNote(e.target.value)}
                className="rounded-xl border-slate-200 min-h-[120px] text-sm focus:ring-amber-500/20"
                required
              />
            </div>
          </div>
          <div className="p-4 bg-slate-50 flex gap-2.5">
            <Button
              variant="outline"
              className="flex-1 rounded-xl font-bold h-11"
              onClick={() => setProgressModalOpen(false)}
            >
              Cancel
            </Button>
            <Button
              className="flex-1 bg-amber-600 hover:bg-amber-700 text-white rounded-xl font-bold h-11 shadow-lg shadow-amber-200"
              onClick={handleUpdateProgress}
              disabled={submittingProgress || !progressNote.trim()}
            >
              {submittingProgress ? (
                <Loader2 className="h-4 w-4 animate-spin" />
              ) : (
                "Save Update"
              )}
            </Button>
          </div>
        </DialogContent>
      </Dialog>

      {/* Mid-Point Review Modal */}
      <Dialog open={midPointModalOpen} onOpenChange={setMidPointModalOpen}>
        <DialogContent className="max-w-md bg-white rounded-3xl p-0 overflow-hidden border-none shadow-2xl">
          <div className="bg-blue-600 p-6 text-white overflow-hidden relative">
            <Star className="absolute right-0 bottom-0 h-24 w-24 opacity-10 translate-x-1/4 translate-y-1/4" />
            <DialogTitle className="text-xl font-bold tracking-tight">
              Mid-Point Review
            </DialogTitle>
            <DialogDescription className="text-blue-50 mt-1.5 text-xs font-medium uppercase tracking-wider">
              Formal checkpoint for PIP progress
            </DialogDescription>
          </div>
          <div className="p-6 space-y-5">
            <div className="p-4 bg-blue-50/50 rounded-2xl border border-blue-100 flex items-start gap-3">
              <AlertCircle className="h-5 w-5 text-blue-500 shrink-0 mt-0.5" />
              <p className="text-xs text-blue-700 leading-relaxed font-medium">
                {" "}
                This review should be conducted after a 1-on-1 discussion with
                the employee about their progress against the set goals.
              </p>
            </div>
            <div className="space-y-2.5">
              <Label className="text-slate-700 font-bold text-[13px] uppercase tracking-wide">
                Review Notes & Next Steps
              </Label>
              <Textarea
                placeholder="Summarize the mid-point discussion and progress..."
                value={midPointNotes}
                onChange={(e) => setMidPointNotes(e.target.value)}
                className="rounded-2xl border-slate-200 min-h-[150px] text-sm bg-slate-50/30 focus:bg-white transition-all shadow-inner"
                required
              />
            </div>
          </div>
          <div className="p-5 bg-slate-50 flex gap-3">
            <Button
              variant="outline"
              className="flex-1 rounded-2xl font-bold h-12"
              onClick={() => setMidPointModalOpen(false)}
            >
              Later
            </Button>
            <Button
              className="flex-1 bg-blue-600 hover:bg-blue-700 text-white rounded-2xl font-bold h-12 shadow-xl shadow-blue-200"
              onClick={handleAddMidPointReview}
              disabled={submittingMidPoint || !midPointNotes.trim()}
            >
              {submittingMidPoint ? (
                <Loader2 className="h-4 w-4 animate-spin" />
              ) : (
                "Complete Review"
              )}
            </Button>
          </div>
        </DialogContent>
      </Dialog>
    </div>
  );
}
