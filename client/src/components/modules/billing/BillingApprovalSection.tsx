"use client";

import { useEffect, useState } from "react";
import { CheckCircle, XCircle, Clock, ChevronDown, ChevronUp } from "lucide-react";
import { toast } from "react-hot-toast";
import {
  getBillingReportApprovals,
  approveBillingReport,
  rejectBillingReport,
  getApprovalFlow,
  type BillingReport,
  type BillingApprovalRecord,
  type BillingApprovalFlowStep,
  type BillingApprovalFlowType,
} from "@/api/super-admin";
import { approverDesignation, pendingStepOrder } from "@/utils/billingApprover";

const CATEGORY_TO_FLOW_TYPE: Record<string, BillingApprovalFlowType> = {
  LEP: "LEP",
  RVP: "RVP",
  ONB: "ONB",
  HRM: "HRM",
  HR_REVENUE: "HR_REVENUE",
  VISA_REVENUE: "VISA_REVENUE",
};

// Mirror backend ROLE_APPROVAL_OVERRIDES (billing.service.ts): General HR Manager can
// also act on reports sitting at the Senior Manager HR or GM step.
const ROLE_APPROVAL_OVERRIDES: Record<string, string[]> = {
  GENERAL_HR_MANAGER: ["SENIOR_MANAGER_HR", "GM"],
};

// Mirror backend NO_STAND_IN_ROLES: the GM step of LEP/RVP/Visa Revenue is the GM's alone.
const NO_STAND_IN_ROLES: Record<string, string[]> = {
  LEP: ["GM"],
  RVP: ["GM"],
  VISA_REVENUE: ["GM"],
};

// Mirror backend isAcceptOnlyStep: Finance's step on the revenue reports can be accepted but never rejected.
const ACCEPT_ONLY_CATEGORIES = ["HR_REVENUE", "VISA_REVENUE"];
const ACCEPT_ONLY_ROLES = ["FINANCE_TEAM", "FINANCE_HEAD"];

function isAcceptOnlyStep(category: string, allowedRoles: string[]): boolean {
  return ACCEPT_ONLY_CATEGORIES.includes(category) && allowedRoles.some((r) => ACCEPT_ONLY_ROLES.includes(r));
}

export function getEffectiveApprovalRoles(userRole: string, category: string): string[] {
  const excluded = NO_STAND_IN_ROLES[category] ?? [];
  return [userRole, ...(ROLE_APPROVAL_OVERRIDES[userRole] ?? []).filter((r) => !excluded.includes(r))];
}

// When someone acts on a step through an override (e.g. General HR Manager on the
// Senior Manager HR step), show their own role with the step it was done on behalf of.
// Any other role mismatch means the flow was reordered after the approval, so just show
// the approver's own role rather than claiming they stood in for the current step.
function actingStepLabel(stepLabel: string, allowedRoles: string[] | undefined, actingRole?: string | null): string {
  if (!actingRole || !allowedRoles || allowedRoles.includes(actingRole)) return stepLabel;
  const isStandIn = (ROLE_APPROVAL_OVERRIDES[actingRole] ?? []).some((r) => allowedRoles.includes(r));
  if (!isStandIn) return approverDesignation(actingRole) ?? stepLabel;
  return `${approverDesignation(actingRole)} (on behalf of ${stepLabel})`;
}
import SignatureModal from "./SignatureModal";
import type { SignaturePayload } from "./SignatureModal";

interface CurrentUser {
  id: string;
  role: string;
  name?: string;
  email?: string;
}

interface Props {
  report: BillingReport | null;
  currentUser: CurrentUser | null;
  onStatusChange?: (newReport: BillingReport) => void;
}

function formatDateTime(iso: string) {
  return new Date(iso).toLocaleDateString("en-GB", {
    day: "2-digit", month: "short", year: "numeric",
    hour: "2-digit", minute: "2-digit",
  });
}

export default function BillingApprovalSection({ report, currentUser, onStatusChange }: Props) {
  const [flowSteps, setFlowSteps] = useState<BillingApprovalFlowStep[]>([]);
  const [approvals, setApprovals] = useState<BillingApprovalRecord[]>([]);
  const [loading, setLoading] = useState(false);
  const [sigModalOpen, setSigModalOpen] = useState(false);
  const [pendingAction, setPendingAction] = useState<"approve" | "reject" | null>(null);
  const [rejectReason, setRejectReason] = useState("");
  const [showRejectInput, setShowRejectInput] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [historyExpanded, setHistoryExpanded] = useState(true);

  useEffect(() => {
    if (!report) return;
    const flowType = CATEGORY_TO_FLOW_TYPE[report.billingCategory];
    if (!flowType) return;
    getApprovalFlow(flowType).then(setFlowSteps).catch(() => {});
  }, [report?.billingCategory]);

  useEffect(() => {
    if (!report) return;
    setLoading(true);
    getBillingReportApprovals(report.id)
      .then((res) => setApprovals(res.approvals))
      .catch(() => {})
      .finally(() => setLoading(false));
  }, [report?.id, report?.status, report?.versionApprovalStatus]);

  if (!report) return null;

  const isRejected = report.status === "REJECTED";
  const isFullyApproved = report.status === "APPROVED";

  // Mirror backend resolveCurrentStep: SUBMITTED with no currentStepOrder, or REJECTED → step 0
  const effectiveStepOrder = pendingStepOrder(report, flowSteps);

  const latestRejection = approvals.findLast((a) => a.action === "REJECTED" && !a.isVersionApproval);

  const currentStepIndex = (() => {
    if (effectiveStepOrder === null || flowSteps.length === 0) return -1;
    return flowSteps.findIndex((s) => s.order === effectiveStepOrder);
  })();

  const currentStepConfig = currentStepIndex >= 0 ? flowSteps[currentStepIndex] : null;
  // First step is the submitter (e.g. Analyst): it submits the report and cannot reject
  const isFirstStep = currentStepIndex === 0;
  const isAcceptStep = !!currentStepConfig && isAcceptOnlyStep(report.billingCategory, currentStepConfig.allowedRoles);
  const approveLabel = isFirstStep ? "Submit" : isAcceptStep ? "Accept" : "Approve";

  const canActNow =
    currentStepConfig &&
    !isFullyApproved &&
    currentUser?.role &&
    currentUser.role !== "SUPER_ADMIN" &&
    getEffectiveApprovalRoles(currentUser.role, report.billingCategory).some((r) => currentStepConfig.allowedRoles.includes(r));

  const handleApproveClick = () => {
    if (report.versionApprovalStatus === "PENDING") {
      toast.error("This report is waiting for approval from a higher authority");
      return;
    }
    if (report.versionApprovalStatus === "REQUIRED" || report.versionApprovalStatus === "REJECTED") {
      toast.error("This report needs approval from a higher authority");
      return;
    }
    setShowRejectInput(false);
    setPendingAction("approve");
    setSigModalOpen(true);
  };

  const handleRejectClick = () => {
    setShowRejectInput(true);
    setPendingAction("reject");
  };

  const handleSignatureConfirm = async (payload: SignaturePayload) => {
    if (!report || !pendingAction) return;
    setSubmitting(true);
    try {
      if (pendingAction === "approve") {
        const res = await approveBillingReport(report.id, {
          signatureBase64: payload.signatureBase64,
          useProfileSignature: payload.useProfileSignature,
        });
        setApprovals((res as any).approvals ?? []);
        onStatusChange?.(res as any);
        toast.success(
          isFirstStep ? "Report submitted successfully" : isAcceptStep ? "Report accepted successfully" : "Report approved successfully",
        );
      }
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Action failed");
    } finally {
      setSubmitting(false);
      setPendingAction(null);
    }
  };

  const handleRejectSubmit = async () => {
    if (!report || !rejectReason.trim()) {
      toast.error("Please provide a rejection reason");
      return;
    }
    setSubmitting(true);
    try {
      const res = await rejectBillingReport(report.id, { reason: rejectReason.trim() });
      setApprovals((res as any).approvals ?? []);
      onStatusChange?.(res as any);
      toast.success(flowSteps[0] ? `Report rejected and sent back to ${flowSteps[0].label}` : "Report rejected");
      setShowRejectInput(false);
      setRejectReason("");
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Action failed");
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="mt-6 border border-gray-200 rounded-xl bg-white overflow-hidden">
      <div className="px-5 py-4 border-b border-gray-100 bg-gray-50">
        <p className="text-xs font-semibold text-gray-500 uppercase tracking-wide">Approval Flow</p>
      </div>

      {/* Step progress */}
      <div className="px-5 py-5">
        {flowSteps.length === 0 ? (
          <p className="text-sm text-gray-400 text-center py-2">No approval flow configured.</p>
        ) : (
          <div className="flex items-start gap-0">
            {flowSteps.map((s, idx) => {
              // approvals are oldest-first; use the latest record per step so a
              // reject-then-rework cycle shows who approved it most recently
              const stepApproval = approvals.findLast((a) => a.stepOrder === s.order && a.action === "APPROVED");
              const stepRejection = approvals.findLast((a) => a.stepOrder === s.order && a.action === "REJECTED");
              const isCurrent = !isFullyApproved && s.order === effectiveStepOrder;
              // A step is "done" only if we've moved past it (not sent back to it)
              const isDone = isFullyApproved
                ? !!stepApproval
                : effectiveStepOrder !== null && s.order < effectiveStepOrder;
              // Show rejection marker only for steps that are neither done nor current
              const isRejectedStep = !isDone && !isCurrent && !!stepRejection;

              return (
                <div key={s.id} className="flex-1 flex flex-col items-center relative">
                  {/* Connector line */}
                  {idx < flowSteps.length - 1 && (
                    <div className={`absolute top-4 left-1/2 w-full h-0.5 ${
                      isDone ? "bg-green-400" : isRejectedStep ? "bg-red-300" : "bg-gray-200"
                    }`} style={{ left: "50%", width: "100%" }} />
                  )}

                  {/* Circle icon */}
                  <div className={`relative z-10 w-8 h-8 rounded-full flex items-center justify-center border-2 transition-all ${
                    isDone ? "bg-green-500 border-green-500" :
                    isRejectedStep ? "bg-red-500 border-red-500" :
                    isCurrent ? "bg-blue-600 border-blue-600" :
                    "bg-white border-gray-300"
                  }`}>
                    {isDone ? <CheckCircle size={18} className="text-white" /> :
                     isRejectedStep ? <XCircle size={18} className="text-white" /> :
                     isCurrent ? <Clock size={18} className="text-white" /> :
                     <span className="text-xs font-bold text-gray-400">{idx + 1}</span>}
                  </div>

                  {/* Label */}
                  <div className="mt-2 text-center px-1">
                    <p className={`text-xs font-semibold ${
                      isDone ? "text-green-600" :
                      isRejectedStep ? "text-red-600" :
                      isCurrent ? "text-blue-600" :
                      "text-gray-400"
                    }`}>{isDone && stepApproval
                      ? actingStepLabel(s.label, s.allowedRoles, stepApproval.approverRole)
                      : s.label}</p>
                    {isDone && stepApproval && (
                      <p className="text-[10px] text-gray-400 mt-0.5 leading-tight">{stepApproval.approverName ?? "—"}</p>
                    )}
                    {isRejectedStep && stepRejection && (
                      <p className="text-[10px] text-red-400 mt-0.5 leading-tight">{stepRejection.approverName ?? "—"}</p>
                    )}
                    {isCurrent && (
                      <p className="text-[10px] text-blue-400 mt-0.5 leading-tight">Awaiting</p>
                    )}
                  </div>
                </div>
              );
            })}
          </div>
        )}

        {/* Fully approved badge */}
        {isFullyApproved && (
          <div className="mt-4 flex items-center justify-center gap-2 bg-green-50 border border-green-200 rounded-lg py-2.5 px-4">
            <CheckCircle size={16} className="text-green-600" />
            <span className="text-sm font-semibold text-green-700">Fully Approved</span>
          </div>
        )}

        {/* Rejected badge */}
        {isRejected && (
          <div className="mt-4 bg-red-50 border border-red-200 rounded-lg py-2.5 px-4">
            <div className="flex items-center gap-2">
              <XCircle size={16} className="text-red-600" />
              <span className="text-sm font-semibold text-red-700">Rejected</span>
            </div>
            {latestRejection && (
              <p className="text-xs text-red-600 mt-1 ml-6">
                By {latestRejection.approverName ?? "Unknown"} at the {latestRejection.stepLabel} stage on {formatDateTime(latestRejection.approvedAt)}
                {latestRejection.version ? ` (V${latestRejection.version})` : ""}
              </p>
            )}
            {report.rejectionReason && (
              <p className="text-xs text-red-500 mt-1 ml-6">Reason: {report.rejectionReason}</p>
            )}
          </div>
        )}
      </div>

      {/* Action buttons — shown only to the correct role */}
      {canActNow && (
        <div className="px-5 pb-5">
          <div className="bg-blue-50 border border-blue-100 rounded-xl p-4">
            <p className="text-xs font-semibold text-blue-700 mb-3">
              Your turn to {isAcceptStep ? "accept" : "review"} — {actingStepLabel(currentStepConfig.label, currentStepConfig.allowedRoles, currentUser?.role)}
            </p>

            {showRejectInput ? (
              <div className="space-y-2">
                <textarea
                  value={rejectReason}
                  onChange={(e) => setRejectReason(e.target.value)}
                  placeholder="Provide a reason for rejection..."
                  rows={3}
                  className="w-full border border-gray-300 rounded-lg px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-red-400 resize-none"
                />
                <div className="flex gap-2">
                  <button
                    onClick={() => handleRejectSubmit()}
                    disabled={!rejectReason.trim() || submitting}
                    className="flex-1 py-2 rounded-lg bg-red-600 text-white text-sm font-medium hover:bg-red-700 disabled:opacity-40 transition-colors">
                    {submitting ? "Rejecting..." : "Confirm Rejection"}
                  </button>
                  <button
                    onClick={() => { setShowRejectInput(false); setPendingAction(null); }}
                    className="px-4 py-2 rounded-lg border border-gray-200 text-sm text-gray-600 hover:bg-gray-50">
                    Cancel
                  </button>
                </div>
              </div>
            ) : (
              <div className="flex gap-3">
                <button
                  onClick={handleApproveClick}
                  disabled={submitting}
                  className="flex-1 inline-flex items-center justify-center gap-1.5 py-2.5 rounded-lg bg-green-600 text-white text-sm font-semibold hover:bg-green-700 disabled:opacity-40 transition-colors shadow-sm">
                  <CheckCircle size={15} /> {approveLabel}
                </button>
                {!isFirstStep && !isAcceptStep && (
                  <button
                    onClick={handleRejectClick}
                    disabled={submitting}
                    className="flex-1 inline-flex items-center justify-center gap-1.5 py-2.5 rounded-lg bg-red-600 text-white text-sm font-semibold hover:bg-red-700 disabled:opacity-40 transition-colors shadow-sm">
                    <XCircle size={15} /> Reject
                  </button>
                )}
              </div>
            )}
          </div>
        </div>
      )}

      {/* Approval history */}
      {approvals.length > 0 && (
        <div className="border-t border-gray-100">
          <button
            onClick={() => setHistoryExpanded((v) => !v)}
            className="w-full flex items-center justify-between px-5 py-3 text-xs font-semibold text-gray-500 uppercase tracking-wide hover:bg-gray-50 transition-colors">
            <span>Approval History ({approvals.length})</span>
            {historyExpanded ? <ChevronUp size={14} /> : <ChevronDown size={14} />}
          </button>

          {historyExpanded && (
            <div className="px-5 pb-5 space-y-4">
              {approvals.map((a) => (
                <div key={a.id} className={`rounded-xl border p-4 ${
                  a.action === "APPROVED" ? "border-green-100 bg-green-50" : "border-red-100 bg-red-50"
                }`}>
                  <div className="flex items-start justify-between gap-4">
                    <div className="flex-1">
                      <div className="flex items-center gap-2 mb-1">
                        {a.action === "APPROVED"
                          ? <CheckCircle size={14} className="text-green-600 shrink-0" />
                          : <XCircle size={14} className="text-red-600 shrink-0" />}
                        <span className={`text-xs font-bold uppercase tracking-wide ${
                          a.action === "APPROVED" ? "text-green-700" : "text-red-700"
                        }`}>{a.action}</span>
                        {a.version && (
                          <span className="px-1.5 py-0.5 rounded bg-white border border-gray-200 text-[10px] font-semibold text-gray-600">V{a.version}</span>
                        )}
                        <span className="text-xs text-gray-400">· {actingStepLabel(
                          a.stepLabel,
                          flowSteps.find((s) => s.order === a.stepOrder)?.allowedRoles,
                          a.approverRole,
                        )}</span>
                      </div>
                      <p className="text-sm font-semibold text-gray-800">{a.approverName ?? "Unknown"}</p>
                      <p className="text-xs text-gray-500">{approverDesignation(a.approverRole) ?? "—"}</p>
                      {a.notes && (
                        <p className="text-xs text-gray-500 mt-1 italic">"{a.notes}"</p>
                      )}
                      <p className="text-xs text-gray-400 mt-1">{formatDateTime(a.approvedAt)}</p>
                    </div>

                    {/* Signature */}
                    {a.signatureData && (
                      <div className="border border-gray-200 rounded-lg bg-white p-2 shrink-0" style={{ width: 120 }}>
                        <p className="text-[10px] text-gray-400 mb-1 text-center uppercase tracking-wide">Signature</p>
                        <img
                          src={a.signatureData}
                          alt="Signature"
                          className="w-full object-contain"
                          style={{ maxHeight: 48 }}
                        />
                      </div>
                    )}
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>
      )}

      {loading && (
        <div className="px-5 pb-4 text-xs text-gray-400 text-center">Loading approvals...</div>
      )}

      <SignatureModal
        open={sigModalOpen}
        onClose={() => { setSigModalOpen(false); setPendingAction(null); }}
        onConfirm={handleSignatureConfirm}
      />
    </div>
  );
}
