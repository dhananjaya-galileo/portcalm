"use client";

import { useEffect, useMemo, useState } from "react";
import { useParams, useRouter, useSearchParams } from "next/navigation";
import {
  createPerformanceReview,
  resubmitPerformanceReview,
  getPerformanceReviewById,
  getMySubordinates,
  getSubordinateById,
  getDepartments,
  type SubordinateEmployee,
  type PerformanceEvaluationCriteria,
  type PerformanceEvaluationOutcome,
} from "@/api/hris";
import { getEmployeeByEmail } from "@/api/employee";
import { getCurrentCycleStartDate } from "@/api/payroll";
import {
  ArrowLeft,
  CheckCircle2,
  Loader2,
  UserRound,
  AlertCircle,
} from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { useAuthStore } from "@/store/auth/auth.store";
import toast from "react-hot-toast";
import { extractId } from "@/utils/slug-id";

const getDefaultReviewPeriod = () =>
  `${new Date().getFullYear()}-Q${Math.ceil((new Date().getMonth() + 1) / 3)}`;

type CriteriaForm = {
  attendance: string;
  punctuality: string;
  knowledgeOfWork: string;
  acceptingResponsibilities: string;
  teamwork: string;
  willingnessToImprove: string;
  adherenceToRules: string;
  contributionToCompanyProgress: string;
};

const CRITERIA_ROWS: Array<{ key: keyof CriteriaForm; label: string }> = [
  { key: "attendance", label: "1. Attendance" },
  { key: "punctuality", label: "2. Punctuality" },
  { key: "knowledgeOfWork", label: "3. Knowledge of work & performance" },
  { key: "acceptingResponsibilities", label: "4. Accepting Responsibilities" },
  { key: "teamwork", label: "5. Teamwork" },
  { key: "willingnessToImprove", label: "6. Willingness to improve" },
  {
    key: "adherenceToRules",
    label:
      "7. Adherence to company rules & regulations including Quality Management System",
  },
  {
    key: "contributionToCompanyProgress",
    label: "8. Contribution to Company Progress",
  },
];

export default function SupervisorSubordinateReviewPage() {
  const router = useRouter();
  const params = useParams<{ employeeId: string }>();
  const authUser = useAuthStore((s) => s.auth?.user);

  const employeeId = params?.employeeId ? extractId(params.employeeId) : "";
  const searchParams = useSearchParams();
  const reviewId = searchParams.get("reviewId");
  const mode = searchParams.get("mode");
  const [employee, setEmployee] = useState<SubordinateEmployee | null>(null);
  const [loadingEmployee, setLoadingEmployee] = useState(true);
  const [loadingReview, setLoadingReview] = useState(false);
  const [correctionComment, setCorrectionComment] = useState("");
  const [reviewStatus, setReviewStatus] = useState<string | null>(null);

  const isReadOnly = useMemo(() => {
    if (!reviewId) return false;
    if (loadingReview) return true;
    if (reviewStatus === "CORRECTION_REQUIRED") {
      return mode !== "correction";
    }
    if (reviewStatus === "DRAFT") return false;
    return true;
  }, [reviewId, reviewStatus, mode, loadingReview]);

  const dateOfJoining = useMemo(() => {
    const dateOfJoiningRaw = employee?.commencementDate ?? "";
    if (!dateOfJoiningRaw) return "";
    const d = new Date(dateOfJoiningRaw);
    return Number.isNaN(d.getTime())
      ? dateOfJoiningRaw
      : d.toLocaleDateString();
  }, [employee?.commencementDate]);

  const [reviewPeriod, setReviewPeriod] = useState(getDefaultReviewPeriod());
  const [evaluationDate, setEvaluationDate] = useState(
    new Date().toISOString().slice(0, 10),
  );
  const [reviewType, setReviewType] = useState<"PROBATION" | "CONTRACT_RENEWAL" | "ANNUAL_PERFORMANCE">("PROBATION");
  const [periodType, setPeriodType] = useState<
    "TWO_WEEKS" | "ONE_MONTH" | "THREE_MONTHS" | "SIX_MONTHS" | "OTHER"
  >("THREE_MONTHS");
  const [periodOtherText, setPeriodOtherText] = useState("");
  const [feedback, setFeedback] = useState("");
  const [evaluatorName, setEvaluatorName] = useState("");
  const [evaluatorDesignation, setEvaluatorDesignation] = useState("");
  const [criteria, setCriteria] = useState<CriteriaForm>({
    attendance: "",
    punctuality: "",
    knowledgeOfWork: "",
    acceptingResponsibilities: "",
    teamwork: "",
    willingnessToImprove: "",
    adherenceToRules: "",
    contributionToCompanyProgress: "",
  });
  const [outcome, setOutcome] = useState<PerformanceEvaluationOutcome>({
    promotionRecommended: false,
    salaryAdjustmentRecommended: false,
    salaryIncrementAmount: 0,
    probationStatus: null,
    contractAction: null,
    contractPeriod: 1, // Default to 1 year
    effectiveDate: new Date().toISOString().slice(0, 10),
  });
  const [designations, setDesignations] = useState<any[]>([]);
  const [loadingDesignations, setLoadingDesignations] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const isExtended = outcome.probationStatus === "EXTENDED";
  const isDiscontinued = outcome.probationStatus === "NOT_CONFIRMED" || outcome.contractAction === "DISCONTINUE";

  useEffect(() => {
    if (isExtended || isDiscontinued) {
      setOutcome((prev) => ({
        ...prev,
        promotionRecommended: false,
        salaryAdjustmentRecommended: false,
      }));
    }
  }, [isExtended, isDiscontinued]);

  const selectedCriteriaCount = useMemo(
    () => Object.values(criteria).filter(Boolean).length,
    [criteria],
  );

  const previewAverageScore = useMemo(() => {
    const vals = Object.values(criteria)
      .map((v) => Number(v))
      .filter((n) => Number.isFinite(n) && n >= 1 && n <= 5);
    if (vals.length === 0) return null;
    return vals.reduce((sum, n) => sum + n, 0) / vals.length;
  }, [criteria]);

  const isContractEndReached = useMemo(() => {
    if (!employee?.contractEndDate) return false;
    const endDate = new Date(employee.contractEndDate);
    const today = new Date();
    endDate.setHours(0, 0, 0, 0);
    today.setHours(0, 0, 0, 0);
    return today >= endDate;
  }, [employee?.contractEndDate]);

  const probationEndDate = useMemo(() => {
    if (!employee?.commencementDate || !employee?.probationPeriod) return null;
    const date = new Date(employee.commencementDate);
    const days = parseInt(String(employee.probationPeriod), 10);
    if (Number.isNaN(days)) return null;
    date.setDate(date.getDate() + days);
    return date;
  }, [employee?.commencementDate, employee?.probationPeriod]);

  const isProbationEndReached = useMemo(() => {
    if (!probationEndDate) return true;
    const today = new Date();
    today.setHours(0, 0, 0, 0);
    const end = new Date(probationEndDate);
    end.setHours(0, 0, 0, 0);
    return today >= end;
  }, [probationEndDate]);

  const isFormValid = useMemo(() => {
    // 0. Employee must be active
    if (employee?.activeCarder === false) return false;

    // 1. Must complete all evaluation criteria
    if (selectedCriteriaCount < 8) return false;

    // 2. Must select an outcome
    if (reviewType === "PROBATION") {
      if (!outcome.probationStatus) return false;
      // 3. Must be eligible for probation review (date reached)
      if (!isProbationEndReached) return false;
    } else if (reviewType === "CONTRACT_RENEWAL") {
      if (!outcome.contractAction) return false;
      if (outcome.contractAction === "RENEW" && !outcome.contractPeriod) return false;
      // 4. Must be eligible for contract renewal (date reached)
      if (!isContractEndReached) return false;
    }

    // 5. Basic evaluator details (usually prefilled but good to check)
    if (!evaluatorName.trim() || !evaluatorDesignation.trim()) return false;

    return true;
  }, [selectedCriteriaCount, reviewType, outcome.probationStatus, outcome.contractAction, isContractEndReached, isProbationEndReached, evaluatorName, evaluatorDesignation]);

  // 🔥 Guard: Reset outcomes if rating contradicts the decision
  useEffect(() => {
    if (reviewType === "PROBATION" && previewAverageScore !== null) {
      if (outcome.probationStatus === "CONFIRMED" && previewAverageScore < 3) {
        setOutcome(prev => ({ ...prev, probationStatus: null }));
        toast.error("Confirmation reset: Rating below 3.0 required for confirmation");
      } else if (outcome.probationStatus === "EXTENDED" && previewAverageScore >= 3) {
        setOutcome(prev => ({ ...prev, probationStatus: null }));
        toast.error("Extension reset: Rating above 3.0 suggests confirmation instead of extension");
      }
    }
  }, [previewAverageScore, reviewType, outcome.probationStatus]);

  const filteredDesignations = useMemo(() => {
    if (!employee?.departmentId) return [];
    return designations.filter(
      (d: any) => d.departmentId === employee.departmentId,
    );
  }, [designations, employee?.departmentId]);

  useEffect(() => {
    const loadEmployee = async () => {
      if (!employeeId) {
        setLoadingEmployee(false);
        return;
      }
      setLoadingEmployee(true);
      try {
        const res = await getSubordinateById(employeeId);
        if (res?.success && res.data) {
          setEmployee(res.data);
        } else {
          setEmployee(null);
        }
      } catch (error) {
        console.error("Failed to load employee details:", error);
        setEmployee(null);
      } finally {
        setLoadingEmployee(false);
      }
    };
    loadEmployee();
  }, [employeeId]);

  useEffect(() => {
    const loadReview = async () => {
      if (!reviewId) return;

      setLoadingReview(true);
      try {
        const res = await getPerformanceReviewById(reviewId);
        if (res?.success && res.data) {
          const rev = res.data;
          setReviewStatus(rev.status);
          setCorrectionComment(rev.divisionComment ?? "");
          setReviewPeriod(rev.reviewPeriod ?? "");
          setEvaluationDate(
            rev.createdAt ? new Date(rev.createdAt).toISOString().slice(0, 10) : "",
          );

          if (rev.evaluationData) {
            const ed = rev.evaluationData;
            if (rev.type) setReviewType(rev.type);
            if (ed.criteria) {
              setCriteria(
                Object.keys(ed.criteria).reduce((acc, k) => {
                  acc[k as keyof CriteriaForm] = String(ed.criteria[k]);
                  return acc;
                }, {} as CriteriaForm),
              );
            }
            if (ed.outcome) {
              setOutcome(ed.outcome);
            }
            if (ed.meta) {
              setFeedback(ed.meta.feedback ?? "");
              setEvaluatorName(ed.meta.evaluatorName ?? "");
              setEvaluatorDesignation(ed.meta.evaluatorDesignation ?? "");

              const labelMap: any = {
                "Two Weeks": "TWO_WEEKS",
                "One Month": "ONE_MONTH",
                "Three Months": "THREE_MONTHS",
                "Six Months": "SIX_MONTHS",
                "Other": "OTHER",
              };
              setPeriodType(labelMap[ed.meta.periodLabel] ?? "THREE_MONTHS");
              setPeriodOtherText(ed.meta.periodOtherText ?? "");
            }
          } else {
            setFeedback(rev.remarks ?? "");
          }
        }
      } catch (err) {
        console.error("Failed to load review for correction:", err);
        toast.error("Could not load review data for correction");
      } finally {
        setLoadingReview(false);
      }
    };
    loadReview();
  }, [mode, reviewId]);

  useEffect(() => {
    if (!authUser) return;

    const autoName =
      authUser.name ?? authUser.fullName ?? authUser.username ?? "";
    const autoDesignation =
      authUser.designation?.title ??
      authUser.designation ??
      authUser.jobTitle ??
      authUser.title ??
      "";

    if (!evaluatorName.trim()) {
      setEvaluatorName(autoName);
    }
    if (!evaluatorDesignation.trim() && autoDesignation) {
      setEvaluatorDesignation(autoDesignation);
    }
  }, [authUser, evaluatorDesignation, evaluatorName]);

  useEffect(() => {
    const loadSupervisorDesignation = async () => {
      try {
        const res = await getEmployeeByEmail();
        const designation =
          res?.data?.designation?.title ?? res?.data?.designation ?? "";
        if (designation) {
          setEvaluatorDesignation((prev) => (prev.trim() ? prev : designation));
        }
      } catch (error) {
        console.error(error);
      }
    };
    loadSupervisorDesignation();
  }, []);

  useEffect(() => {
    const loadDesignations = async () => {
      setLoadingDesignations(true);
      try {
        const res = await getDepartments();
        if (res?.success && Array.isArray(res.data)) {
          const allDesignations = res.data.flatMap((dept) => dept.designations);
          setDesignations(allDesignations);
        }
      } catch (error) {
        console.error("Failed to load designations:", error);
      } finally {
        setLoadingDesignations(false);
      }
    };
    loadDesignations();
  }, []);

  useEffect(() => {
    if (reviewId || !employee) return;
    const fetchCycleStartDate = async () => {
      try {
        const now = new Date();
        const subdivisionCode = (employee as any)?.subdivisionCode as string | undefined;
        const res = await getCurrentCycleStartDate(now.getMonth() + 1, now.getFullYear(), subdivisionCode);
        if (res?.data?.startDate) {
          setOutcome((prev) => ({ ...prev, effectiveDate: res.data.startDate!.split("T")[0] }));
        }
      } catch (_) {}
    };
    fetchCycleStartDate();
  }, [reviewId, employee]);

  const handleSubmitReview = async () => {
    if (!employeeId) {
      toast.error("Invalid employee");
      return;
    }

    const period = reviewPeriod.trim() || getDefaultReviewPeriod();
    if (!period) {
      toast.error("Please enter a review period");
      return;
    }

    const numericCriteria: PerformanceEvaluationCriteria = {
      attendance: parseInt(criteria.attendance, 10),
      punctuality: parseInt(criteria.punctuality, 10),
      knowledgeOfWork: parseInt(criteria.knowledgeOfWork, 10),
      acceptingResponsibilities: parseInt(
        criteria.acceptingResponsibilities,
        10,
      ),
      teamwork: parseInt(criteria.teamwork, 10),
      willingnessToImprove: parseInt(criteria.willingnessToImprove, 10),
      adherenceToRules: parseInt(criteria.adherenceToRules, 10),
      contributionToCompanyProgress: parseInt(
        criteria.contributionToCompanyProgress,
        10,
      ),
    };

    const values = Object.values(numericCriteria);
    if (values.some((v) => Number.isNaN(v) || v < 1 || v > 5)) {
      toast.error("Please enter all criteria ratings between 1 and 5");
      return;
    }

    const overallRatingNumerator = values.reduce((sum, v) => sum + v, 0);
    const overallRating = Math.round(overallRatingNumerator / values.length);
    const preciseRating = overallRatingNumerator / values.length;

    // 🔥 VALIDATION: Rating vs Decision consistency
    if (reviewType === "PROBATION") {
      if (outcome.probationStatus === "CONFIRMED" && preciseRating < 3) {
        toast.error("Confirmation requires a minimum rating of 3.0. Please select Extended or Not Confirmed instead.");
        return;
      }
      if (outcome.probationStatus === "EXTENDED" && preciseRating >= 3) {
        toast.error("Extension is only for ratings below 3.0. Since the employee has 3.0+, please select Probation Confirmed.");
        return;
      }
    }

    if (reviewType === "CONTRACT_RENEWAL") {
      if (!employee?.contractEndDate) {
        toast.error("Employee does not have a contract end date set. Contact HR to verify contract status.");
        return;
      }
      const endDate = new Date(employee.contractEndDate);
      const today = new Date();
      endDate.setHours(0, 0, 0, 0);
      today.setHours(0, 0, 0, 0);

      if (today < endDate) {
        toast.error("You cannot submit a contract renewal review before the contract end date has been reached.");
        return;
      }
    }

    if (outcome.promotionRecommended) {
      if (!outcome.recommendedDesignationId) {
        toast.error("Please select a recommended designation");
        return;
      }
      if (!outcome.effectiveDate) {
        toast.error("Please select an effective date for promotion");
        return;
      }
    }

    const periodLabelMap: Record<typeof periodType, string> = {
      TWO_WEEKS: "Two Weeks",
      ONE_MONTH: "One Month",
      THREE_MONTHS: "Three Months",
      SIX_MONTHS: "Six Months",
      OTHER: "Other",
    };

    setSubmitting(true);
    try {
      const payload = {
        employeeId,
        rating: overallRating,
        remarks: feedback.trim() || undefined,
        reviewPeriod: period,
        type: reviewType,
        evaluation: {
          criteria: numericCriteria,
          outcome,
          meta: {
            evaluationDate,
            periodLabel: periodLabelMap[periodType],
            periodOtherText:
              periodType === "OTHER"
                ? periodOtherText.trim() || undefined
                : undefined,
            feedback: feedback.trim() || undefined,
            evaluatorName: evaluatorName.trim() || undefined,
            evaluatorDesignation: evaluatorDesignation.trim() || undefined,
          },
        },
      };

      let res;
      if (mode === "correction" && reviewId) {
        res = await resubmitPerformanceReview(reviewId, payload);
      } else {
        res = await createPerformanceReview(payload);
      }

      if (res?.success) {
        toast.success(
          mode === "correction"
            ? "Review resubmitted successfully"
            : "Review submitted successfully",
        );
        router.push("/employee/supervisor/reviews");
        return;
      }
      toast.error(res?.message ?? "Failed to submit review");
    } catch (err: unknown) {
      toast.error(
        (err as { message?: string })?.message ?? "Failed to submit review",
      );
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="min-h-screen bg-linear-to-b from-slate-50 to-white p-4 sm:p-6">
      <div className="max-w-7xl mx-auto space-y-6">
        <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
          <div>
            <div className="inline-flex items-center gap-2 rounded-full border border-teal-100 bg-teal-50 px-3 py-1 text-xs font-semibold text-teal-700 mb-3">
              <CheckCircle2 className="h-3.5 w-3.5" />
              Employee Performance Evaluation
            </div>
            <h1 className="text-2xl sm:text-3xl font-bold tracking-tight text-slate-900">
              {isReadOnly ? "View Performance Review" : mode === "correction" ? "Correct Performance Review" : "Submit Performance Review"}
            </h1>
            <p className="text-sm text-slate-600 mt-1">
              {isReadOnly
                ? "This review has been submitted and is currently in the approval workflow."
                : "Complete the form carefully to submit a complete supervisor evaluation."}
            </p>
          </div>
          <Button variant="outline" onClick={() => router.back()}>
            <ArrowLeft className="h-4 w-4 mr-2" />
            Back to Subordinates
          </Button>
        </div>

        {loadingReview && (
          <div className="p-4 rounded-xl border border-slate-200 bg-white shadow-sm flex items-center gap-3">
            <Loader2 className="h-4 w-4 animate-spin text-teal-500" />
            <span className="text-sm font-medium text-slate-600">Loading review data...</span>
          </div>
        )}

        {mode === "correction" && correctionComment && (
          <div className="p-4 rounded-xl border border-amber-200 bg-amber-50 shadow-sm animate-in fade-in slide-in-from-top-4 duration-500">
            <div className="flex gap-3">
              <div className="flex-shrink-0 mt-0.5">
                <AlertCircle className="h-5 w-5 text-amber-600" />
              </div>
              <div className="space-y-1">
                <h3 className="text-sm font-semibold text-amber-900 uppercase tracking-tight">
                  Correction Requested by Division Head
                </h3>
                <p className="text-sm text-amber-800 leading-relaxed italic">
                  "{correctionComment}"
                </p>
              </div>
            </div>
          </div>
        )}

        {employee?.activeCarder === false && (
          <div className="p-5 rounded-2xl border border-rose-200 bg-rose-50 shadow-sm animate-in fade-in slide-in-from-top-4 duration-500">
            <div className="flex gap-4">
              <div className="flex-shrink-0">
                <div className="bg-rose-100 p-2 rounded-full">
                  <AlertCircle className="h-6 w-6 text-rose-600" />
                </div>
              </div>
              <div className="space-y-1.5">
                <h3 className="text-lg font-bold text-rose-900 uppercase tracking-tight">
                  Employee Inactive
                </h3>
                <p className="text-sm text-rose-800 leading-relaxed font-medium">
                  This employee is currently inactive in the system. Performance reviews and other supervisor actions are blocked for inactive staff.
                </p>
              </div>
            </div>
          </div>
        )}

        <div className="grid grid-cols-1 xl:grid-cols-12 gap-6">
          <div className="xl:col-span-8 space-y-6">
            <section className="rounded-2xl border border-slate-200 bg-white shadow-sm p-5 sm:p-6">
              <h2 className="text-base font-semibold text-slate-900 mb-4">
                Employee Details
              </h2>
              {loadingEmployee ? (
                <div className="flex items-center gap-2 text-sm text-slate-600">
                  <Loader2 className="h-4 w-4 animate-spin" />
                  Loading employee details...
                </div>
              ) : null}
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div className="grid gap-1.5">
                  <Label>Name of Employee</Label>
                  <Input value={employee?.fullName ?? ""} disabled />
                </div>
                <div className="grid gap-1.5">
                  <Label>Employee No</Label>
                  <Input value={employee?.employeeNo ?? ""} disabled />
                </div>
                <div className="grid gap-1.5">
                  <Label>Designation</Label>
                  <Input
                    value={
                      employee?.designation?.title ??
                      employee?.designationId ??
                      ""
                    }
                    disabled
                  />
                </div>
                <div className="grid gap-1.5">
                  <Label>Date of Joining</Label>
                  <Input value={dateOfJoining} disabled />
                </div>
                <div className="grid gap-1.5">
                  <Label>Contract End Date</Label>
                  <Input
                    value={employee?.contractEndDate ? new Date(employee.contractEndDate).toLocaleDateString() : "N/A"}
                    className={!employee?.contractEndDate ? "text-slate-400 italic" : "font-bold text-amber-600"}
                    disabled
                  />
                </div>
              </div>
            </section>

            <section className="rounded-2xl border border-slate-200 bg-white shadow-sm p-5 sm:p-6">
              <h2 className="text-base font-semibold text-slate-900 mb-4">
                Evaluation Setup
              </h2>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div className="grid gap-1.5">
                  <Label htmlFor="evaluationDate">Date of Evaluation</Label>
                  <Input
                    id="evaluationDate"
                    type="date"
                    value={evaluationDate}
                    onChange={(e) => setEvaluationDate(e.target.value)}
                    disabled={isReadOnly}
                  />
                </div>
                <div className="grid gap-1.5">
                  <Label>Period of Evaluation</Label>
                  <div className="flex flex-col gap-2">
                    <select
                      className="rounded-md border border-slate-200 bg-white px-3 py-2 text-sm disabled:opacity-50"
                      value={periodType}
                      onChange={(e) =>
                        setPeriodType(
                          e.target.value as
                          | "TWO_WEEKS"
                          | "ONE_MONTH"
                          | "THREE_MONTHS"
                          | "SIX_MONTHS"
                          | "OTHER",
                        )
                      }
                      disabled={isReadOnly}
                    >
                      <option value="TWO_WEEKS">Two Weeks</option>
                      <option value="ONE_MONTH">One Month</option>
                      <option value="THREE_MONTHS">Three Months</option>
                      <option value="SIX_MONTHS">Six Months</option>
                      <option value="OTHER">Other</option>
                    </select>
                    {periodType === "OTHER" && (
                      <Input
                        placeholder="Specify other period"
                        value={periodOtherText}
                        onChange={(e) => setPeriodOtherText(e.target.value)}
                        disabled={isReadOnly}
                      />
                    )}
                  </div>
                </div>
              </div>
              <div className="grid gap-1.5 mt-4">
                <Label htmlFor="reviewPeriod">
                  System Review Period (e.g. 2026-Q1)
                </Label>
                <Input
                  id="reviewPeriod"
                  value={reviewPeriod}
                  onChange={(e) => setReviewPeriod(e.target.value)}
                  disabled={isReadOnly}
                />
              </div>

              <div className="grid gap-1.5 mt-4">
                <Label>Evaluation Type</Label>
                <div className="flex flex-wrap gap-4 mt-2 text-sm">
                  {[
                    { value: "PROBATION", label: "Probation Evaluation" },
                    { value: "CONTRACT_RENEWAL", label: "Contract Renewal" },
                  ].map((it) => (
                    <label
                      key={it.value}
                      className={`inline-flex items-center gap-2 rounded-lg border px-3 py-2 cursor-pointer transition-colors ${reviewType === it.value
                        ? "border-teal-500 bg-teal-50"
                        : "border-slate-200 bg-white hover:border-teal-200"
                        }`}
                    >
                      <input
                        type="radio"
                        name="reviewType"
                        value={it.value}
                        className="h-4 w-4 accent-teal-600 disabled:opacity-50"
                        checked={reviewType === it.value}
                        onChange={() => setReviewType(it.value as any)}
                        disabled={isReadOnly}
                      />
                      <span className={reviewType === it.value ? "text-teal-900 font-medium" : "text-slate-600"}>
                        {it.label}
                      </span>
                    </label>
                  ))}
                </div>
              </div>
            </section>

            <section className="rounded-2xl border border-slate-200 bg-white shadow-sm p-5 sm:p-6">
              <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-2 mb-4">
                <h2 className="text-base font-semibold text-slate-900">
                  Evaluation Criteria
                </h2>
                <p className="text-xs text-slate-500">
                  Select one rating per criterion.
                </p>
              </div>

              <div className="overflow-x-auto">
                <div className="min-w-190">
                  <div className="grid grid-cols-7 gap-2 text-xs font-semibold text-slate-600 mb-2 px-2">
                    <div className="col-span-2">Criteria</div>
                    <div className="text-center">Poor</div>
                    <div className="text-center">Average</div>
                    <div className="text-center">Good</div>
                    <div className="text-center">Very Good</div>
                    <div className="text-center">Excellent</div>
                  </div>

                  <div className="space-y-2">
                    {CRITERIA_ROWS.map((item) => (
                      <div
                        key={item.key}
                        className="grid grid-cols-7 gap-2 items-center rounded-xl border border-slate-100 p-2.5 hover:border-teal-200 hover:bg-teal-50/30 transition-colors"
                      >
                        <div className="col-span-2 text-sm text-slate-800">
                          {item.label}
                        </div>
                        {[
                          { value: "1", label: "Poor" },
                          { value: "2", label: "Average" },
                          { value: "3", label: "Good" },
                          { value: "4", label: "Very Good" },
                          { value: "5", label: "Excellent" },
                        ].map((opt) => (
                          <label
                            key={`${item.key}-${opt.value}`}
                            className="flex items-center justify-center"
                            title={opt.label}
                          >
                            <input
                              type="radio"
                              name={`criteria-${item.key}`}
                              value={opt.value}
                              className="h-4 w-4 accent-teal-600 disabled:opacity-50"
                              checked={criteria[item.key] === opt.value}
                              onChange={(e) =>
                                setCriteria((prev) => ({
                                  ...prev,
                                  [item.key]: e.target.value,
                                }))
                              }
                              disabled={isReadOnly}
                            />
                          </label>
                        ))}
                      </div>
                    ))}
                  </div>
                </div>
              </div>
            </section>

            <section className="rounded-2xl border border-slate-200 bg-white shadow-sm p-5 sm:p-6 space-y-4">
              <h2 className="text-base font-semibold text-slate-900">
                Feedback & Evaluator Details
              </h2>

              <div className="grid gap-2">
                <Label htmlFor="feedback">Feedback</Label>
                <Textarea
                  id="feedback"
                  value={feedback}
                  onChange={(e) => setFeedback(e.target.value)}
                  placeholder="Write clear supervisor feedback..."
                  rows={4}
                  disabled={isReadOnly}
                />
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div className="grid gap-1.5">
                  <Label htmlFor="evaluatorName">
                    Evaluation done by - Name
                  </Label>
                  <Input
                    id="evaluatorName"
                    value={evaluatorName}
                    onChange={(e) => setEvaluatorName(e.target.value)}
                    placeholder="Supervisor name"
                    disabled={isReadOnly}
                  />
                </div>
                <div className="grid gap-1.5">
                  <Label htmlFor="evaluatorDesignation">
                    Evaluation done by - Designation
                  </Label>
                  <Input
                    id="evaluatorDesignation"
                    value={evaluatorDesignation}
                    onChange={(e) => setEvaluatorDesignation(e.target.value)}
                    placeholder="Supervisor designation"
                    disabled={isReadOnly}
                  />
                </div>
              </div>
            </section>

            <section className="rounded-2xl border border-slate-200 bg-white shadow-sm p-5 sm:p-6">
              <h2 className="text-base font-semibold text-slate-900 mb-4">
                Evaluation Outcome
              </h2>

              {/* Decision Section moved to top */}
              {reviewType === "PROBATION" && (
                <div className="mb-6">
                  <Label className="text-xs text-slate-600">
                    Probation Decision
                  </Label>
                  
                  {isProbationEndReached ? (
                    <div className="flex flex-wrap gap-4 mt-2 text-sm animate-in fade-in slide-in-from-top-2 duration-500">
                      {[
                        { value: "CONFIRMED", label: "Probation Confirmed" },
                        { value: "EXTENDED", label: "Probation Extended" },
                        {
                          value: "NOT_CONFIRMED",
                          label: "Probation Not Confirmed",
                        },
                      ].map((item) => (
                        <div key={item.value} className="flex flex-col gap-1.5">
                          <label
                            className={`inline-flex items-center gap-2 rounded-lg border px-3 py-2 cursor-pointer transition-colors ${outcome.probationStatus === item.value
                              ? "border-amber-500 bg-amber-50"
                              : "border-slate-200 bg-white hover:border-amber-200"
                              } ${(item.value === "CONFIRMED" && previewAverageScore !== null && previewAverageScore < 3) ||
                                (item.value === "EXTENDED" && previewAverageScore !== null && previewAverageScore >= 3)
                                ? "opacity-50 grayscale-[0.5]"
                                : ""
                              }`}
                          >
                            <input
                              type="radio"
                              name="probationStatus"
                              value={item.value}
                              className={`h-4 w-4 accent-amber-600 ${((item.value === "CONFIRMED" && previewAverageScore !== null && previewAverageScore < 3) ||
                                  (item.value === "EXTENDED" && previewAverageScore !== null && previewAverageScore >= 3))
                                  ? "opacity-30" : "disabled:opacity-50"
                                }`}
                              checked={outcome.probationStatus === item.value}
                              onChange={() => {
                                if (item.value === "CONFIRMED" && previewAverageScore !== null && previewAverageScore < 3) {
                                  toast.error("Cannot confirm employee with rating below 3.0. Please select Extended or Not Confirmed.");
                                  return;
                                }
                                if (item.value === "EXTENDED" && previewAverageScore !== null && previewAverageScore >= 3) {
                                  toast.error("Extension is for ratings below 3.0. This employee qualifies for confirmation.");
                                  return;
                                }
                                setOutcome((prev) => ({
                                  ...prev,
                                  probationStatus: item.value as any,
                                }))
                              }}
                              disabled={isReadOnly}
                            />
                            <span className={outcome.probationStatus === item.value ? "text-amber-900 font-medium" : "text-slate-600"}>
                              {item.label}
                              {item.value === "CONFIRMED" && previewAverageScore !== null && previewAverageScore < 3 && (
                                <span className="ml-1 text-[9px] text-rose-500 font-bold uppercase">(Blocked: Rating {previewAverageScore.toFixed(1)} &lt; 3.0)</span>
                              )}
                              {item.value === "EXTENDED" && previewAverageScore !== null && previewAverageScore >= 3 && (
                                <span className="ml-1 text-[9px] text-amber-600 font-bold uppercase">(Blocked: Rating {previewAverageScore.toFixed(1)} &ge; 3.0)</span>
                              )}
                            </span>
                          </label>
                          {item.value === "EXTENDED" && outcome.probationStatus === "EXTENDED" && previewAverageScore !== null && previewAverageScore < 3 && (
                            <div className="text-[10px] text-amber-600 font-medium flex items-center gap-1 px-1">
                              <AlertCircle className="h-2.5 w-2.5" />
                              Will trigger automatic PIP flow
                            </div>
                          )}
                        </div>
                      ))}
                    </div>
                  ) : (
                    <div className="mt-3 p-5 rounded-2xl border border-teal-100 bg-teal-50/50 flex flex-col items-center justify-center text-center gap-2 animate-in fade-in zoom-in-95 duration-500 shadow-sm">
                        <div className="h-10 w-10 rounded-full bg-teal-100 flex items-center justify-center mb-1">
                            <AlertCircle className="h-5 w-5 text-teal-600 animate-pulse" />
                        </div>
                        <p className="text-sm font-bold text-teal-900 uppercase tracking-tight">Probation Period Active</p>
                        <p className="text-xs text-teal-700/80 max-w-xs leading-relaxed">
                          This employee is still under probation. Conclusion options will appear on or after 
                          <span className="font-bold underline ml-1">
                             {probationEndDate ? probationEndDate.toLocaleDateString(undefined, { dateStyle: 'long' }) : 'the end date'}
                          </span>.
                        </p>
                    </div>
                  )}
                </div>
              )}

              {reviewType === "CONTRACT_RENEWAL" && (
                <div className="mb-6">
                  <div className="flex items-center justify-between">
                    <Label className="text-xs text-slate-600">
                      Contract Renewal Decision
                    </Label>
                  </div>

                  {isContractEndReached ? (
                    <>
                      <div className="flex flex-wrap gap-4 mt-2 text-sm animate-in fade-in slide-in-from-top-2 duration-500">
                        {[
                          { value: "RENEW", label: "Renew Contract" },
                          { value: "DISCONTINUE", label: "Discontinue Contract" },
                        ].map((item) => (
                          <label
                            key={item.value}
                            className={`inline-flex items-center gap-2 rounded-lg border px-3 py-2 cursor-pointer transition-colors ${outcome.contractAction === item.value
                              ? "border-blue-500 bg-blue-50"
                              : "border-slate-200 bg-white hover:border-blue-200"
                              }`}
                          >
                            <input
                              type="radio"
                              name="contractAction"
                              value={item.value}
                              className="h-4 w-4 accent-blue-600 disabled:opacity-50"
                              checked={outcome.contractAction === item.value}
                              onChange={() =>
                                setOutcome((prev) => ({
                                  ...prev,
                                  contractAction: item.value as any,
                                }))
                              }
                              disabled={isReadOnly}
                            />
                            <span className={outcome.contractAction === item.value ? "text-blue-900 font-medium" : "text-slate-600"}>
                              {item.label}
                            </span>
                          </label>
                        ))}
                      </div>

                      {outcome.contractAction === "RENEW" && (
                        <div className="mt-4 p-4 rounded-xl border border-blue-100 bg-blue-50/30 animate-in fade-in slide-in-from-top-2 duration-300">
                          <div className="grid gap-1.5">
                            <Label className="text-xs font-semibold text-blue-900 uppercase tracking-tight">Contract Renewal Period</Label>
                            <select
                              className="w-full rounded-md border border-slate-200 bg-white px-3 py-2 text-sm focus:outline-hidden focus:ring-2 focus:ring-blue-500"
                              value={outcome.contractPeriod}
                              onChange={(e) =>
                                setOutcome((prev) => ({
                                  ...prev,
                                  contractPeriod: parseInt(e.target.value, 10),
                                }))
                              }
                              disabled={isReadOnly}
                            >
                              <option value={1}>1 Year</option>
                              <option value={2}>2 Years</option>
                              <option value={3}>3 Years</option>
                              <option value={4}>4 Years</option>
                              <option value={5}>5 Years</option>
                            </select>
                            <p className="text-[10px] text-blue-600 italic">
                              Select the number of years for the new contract. This will be used to calculate the new contract end date.
                            </p>
                          </div>
                        </div>
                      )}
                    </>
                  ) : (
                    <div className="mt-3 p-5 rounded-2xl border border-rose-100 bg-rose-50/50 flex flex-col items-center justify-center text-center gap-2 animate-in fade-in zoom-in-95 duration-500 shadow-sm">
                      <div className="h-10 w-10 rounded-full bg-rose-100 flex items-center justify-center mb-1">
                        <AlertCircle className="h-5 w-5 text-rose-600 animate-pulse" />
                      </div>
                      <p className="text-sm font-bold text-rose-900 uppercase tracking-tight">Decision Period Not Reached</p>
                      <p className="text-xs text-rose-700/80 max-w-xs leading-relaxed">
                        Decision options will automatically appear when the contract ends on <span className="font-bold underline">{employee?.contractEndDate ? new Date(employee.contractEndDate).toLocaleDateString(undefined, { dateStyle: 'long' }) : "the scheduled date"}</span>.
                      </p>
                    </div>
                  )}
                </div>
              )}

              {/* Checkbox options */}
              <div className="space-y-4 text-sm border-t border-slate-100 pt-5">
                <div>
                  <label className={`flex items-center gap-2 ${(isExtended || isDiscontinued) ? "opacity-50 cursor-not-allowed" : "cursor-pointer"}`}>
                    <input
                      type="checkbox"
                      checked={outcome.promotionRecommended}
                      disabled={isExtended || isDiscontinued || isReadOnly}
                      className="h-4 w-4 accent-teal-600 disabled:opacity-50"
                      onChange={(e) =>
                        setOutcome((prev) => ({
                          ...prev,
                          promotionRecommended: e.target.checked,
                        }))
                      }
                    />
                    <span className={(isExtended || isDiscontinued) ? "text-slate-400" : "text-slate-700"}>
                      Promotion Recommended {(isExtended || isDiscontinued) && <span className="text-[10px] italic">(Disabled when probation is extended or contract is discontinued)</span>}
                    </span>
                  </label>

                  {outcome.promotionRecommended && (
                    <div className="ml-6 mt-3 space-y-3 p-3 rounded-xl border border-teal-100 bg-teal-50/30 animate-in fade-in slide-in-from-left-2 duration-300">
                      <div className="grid gap-1.5">
                        <Label className="text-xs font-semibold text-teal-900">Recommended Designation</Label>
                        <select
                          className="w-full rounded-md border border-slate-200 bg-white px-3 py-2 text-sm focus:outline-hidden focus:ring-2 focus:ring-teal-500"
                          value={outcome.recommendedDesignationId}
                          onChange={(e) =>
                            setOutcome((prev) => ({
                              ...prev,
                              recommendedDesignationId: e.target.value,
                            }))
                          }
                          disabled={isReadOnly}
                        >
                          <option value="">Select New Designation</option>
                          {filteredDesignations.map((d: any) => (
                            <option key={d.id} value={d.id}>
                              {d.title} {d.level ? `(${d.level})` : ""}
                            </option>
                          ))}
                        </select>
                      </div>
                    </div>
                  )}
                </div>

                <label className={`flex items-center gap-2 ${(isExtended || isDiscontinued) ? "opacity-50 cursor-not-allowed" : "cursor-pointer"}`}>
                  <input
                    type="checkbox"
                    checked={outcome.salaryAdjustmentRecommended}
                    disabled={isExtended || isDiscontinued || isReadOnly}
                    className="h-4 w-4 accent-teal-600 disabled:opacity-50"
                    onChange={(e) =>
                      setOutcome((prev) => ({
                        ...prev,
                        salaryAdjustmentRecommended: e.target.checked,
                      }))
                    }
                  />
                  <span className={(isExtended || isDiscontinued) ? "text-slate-400" : "text-slate-700"}>
                    Salary Adjustment Recommended {(isExtended || isDiscontinued) && <span className="text-[10px] italic">(Disabled when probation is extended or contract is discontinued)</span>}
                  </span>
                </label>

                {outcome.salaryAdjustmentRecommended && (
                  <div className="ml-6 mt-3 space-y-3 p-3 rounded-xl border border-blue-100 bg-blue-50/30 animate-in fade-in slide-in-from-left-2 duration-300">
                    <div className="grid gap-1.5">
                      <Label className="text-xs font-semibold text-blue-900 uppercase tracking-tight">Recommended Salary Increase (Amount)</Label>
                      <Input
                        type="number"
                        placeholder="Enter amount to increase"
                        className="bg-white focus:ring-blue-500"
                        value={outcome.salaryIncrementAmount || ""}
                        onChange={(e) =>
                          setOutcome((prev) => ({
                            ...prev,
                            salaryIncrementAmount: parseFloat(e.target.value) || 0,
                          }))
                        }
                        onWheel={(e) => e.currentTarget.blur()}
                        disabled={isReadOnly}
                      />
                      <p className="text-[10px] text-blue-600 italic">
                        This amount will be forwarded for approval and automatically pre-filled during letter generation.
                      </p>
                    </div>
                  </div>
                )}
              </div>

              {/* Effective Date - Always visible and separate */}
              <div className="mt-6 p-4 rounded-xl border border-slate-200 bg-slate-50 shadow-sm space-y-3">
                <div className="grid gap-1.5">
                  <Label className="text-xs font-semibold text-slate-700 uppercase tracking-wider">
                    {
                      (outcome.probationStatus === "NOT_CONFIRMED" || outcome.contractAction === "DISCONTINUE")
                        ? "Final Working Date"
                        : "Effective Date of Action"
                    }
                  </Label>
                  <Input
                    type="date"
                    className="bg-white focus:ring-teal-500 cursor-not-allowed"
                    value={outcome.effectiveDate}
                    onChange={() => {}}
                    placeholder="Select effective date"
                    readOnly
                  />
                  <p className="text-[10px] text-slate-500 italic">
                    This date will be automatically mapped to HRIS letter generation (Promotion, Confirmation, or Allowance).
                  </p>
                </div>
              </div>


            </section>
          </div>

          <aside className="xl:col-span-4">
            <div className="xl:sticky xl:top-6 space-y-4">
              <div className="rounded-2xl border border-slate-200 bg-white shadow-sm p-5">
                <h3 className="text-sm font-semibold text-slate-900 mb-3">
                  Progress Summary
                </h3>
                <div className="space-y-3">
                  <div>
                    <div className="flex items-center justify-between text-xs text-slate-600 mb-1">
                      <span>Criteria completed</span>
                      <span>{selectedCriteriaCount}/8</span>
                    </div>
                    <div className="h-2 rounded-full bg-slate-100">
                      <div
                        className="h-2 rounded-full bg-teal-500 transition-all"
                        style={{
                          width: `${(selectedCriteriaCount / 8) * 100}%`,
                        }}
                      />
                    </div>
                  </div>

                  <div className="rounded-xl border border-slate-100 bg-slate-50 p-3">
                    <p className="text-xs text-slate-500">
                      Current average score
                    </p>
                    <p className="text-2xl font-bold text-slate-900 mt-1">
                      {previewAverageScore
                        ? previewAverageScore.toFixed(2)
                        : "--"}
                    </p>
                    <p className="text-xs text-slate-500 mt-1">
                      Automatically rounded when submitted.
                    </p>
                  </div>

                  <div className="rounded-xl border border-slate-100 bg-slate-50 p-3">
                    <p className="text-xs text-slate-500 mb-1">Employee</p>
                    <p className="text-sm font-medium text-slate-900 flex items-center gap-2">
                      <UserRound className="h-4 w-4 text-slate-500" />
                      {employee?.fullName || "Not loaded"}
                    </p>
                    <p className="text-xs text-slate-500 mt-1">
                      ID: {employee?.employeeNo || "N/A"}
                    </p>
                  </div>
                </div>
              </div>

              <div className="rounded-2xl border border-slate-200 bg-white shadow-sm p-4">
                <div className="flex gap-2">
                  <Button
                    variant="outline"
                    onClick={() => router.back()}
                    disabled={submitting}
                    className="flex-1"
                  >
                    Cancel
                  </Button>
                  <Button
                    onClick={handleSubmitReview}
                    disabled={submitting || isReadOnly || !isFormValid}
                    className={`flex-1 transition-all ${isReadOnly || !isFormValid
                        ? "bg-slate-100 text-slate-400 cursor-not-allowed border border-slate-200"
                        : "bg-teal-600 hover:bg-teal-700 text-white shadow-lg active:scale-95"
                      }`}
                  >
                    {submitting ? (
                      <>
                        <Loader2 className="h-4 w-4 mr-2 animate-spin" />
                        {mode === "correction" ? "Resubmitting..." : "Submitting..."}
                      </>
                    ) : isReadOnly ? (
                      "View Only"
                    ) : mode === "correction" ? (
                      "Resubmit Review"
                    ) : (
                      "Submit Review"
                    )}
                  </Button>
                </div>
              </div>
            </div>
          </aside>
        </div>
      </div>
    </div>
  );
}