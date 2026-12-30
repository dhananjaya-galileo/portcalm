"use client";

import { useEffect, useState } from "react";
import { AlertTriangle, CheckCircle, Clock, RefreshCw, Send, XCircle } from "lucide-react";
import { toast } from "react-hot-toast";
import {
  approveBillingReportVersion,
  getBillingReportApprovals,
  regenerateBillingReport,
  rejectBillingReportVersion,
  sendBillingReportVersionForApproval,
  type BillingApprovalRecord,
  type BillingReport,
  type BillingReportVersionMissingRow,
} from "@/api/super-admin";
import type { BillingReportVersionState } from "./useBillingReportVersion";

// Mirrors backend VERSION_APPROVER_ROLES (billingApprovalRoles.config.ts)
const VERSION_APPROVER_ROLES: Record<string, string[]> = {
  HRM: ["GENERAL_HR_MANAGER"],
  ONB: ["GENERAL_HR_MANAGER"],
  LEP: ["GM"],
  RVP: ["GM"],
};

const VERSION_APPROVER_LABELS: Record<string, string> = {
  HRM: "General Manager – HR",
  ONB: "General Manager – HR",
  LEP: "General Manager",
  RVP: "General Manager",
};

const describeMissing = (rows: BillingReportVersionMissingRow[]) =>
  rows.map((m) => (m.epf ? `${m.name} (${m.epf})` : m.name)).join(", ");

interface Props {
  report: BillingReport;
  currentUser: { role: string } | null;
  version: BillingReportVersionState;
  onReportChange: (report: BillingReport) => void;
}

export default function BillingReportVersionPanel({ report, currentUser, version, onReportChange }: Props) {
  const [busy, setBusy] = useState(false);
  const [showRejectInput, setShowRejectInput] = useState(false);
  const [rejectReason, setRejectReason] = useState("");
  const [showSendInput, setShowSendInput] = useState(false);
  const [sendReason, setSendReason] = useState("");
  const [versionRejection, setVersionRejection] = useState<BillingApprovalRecord | null>(null);

  const category = report.billingCategory;
  const isVersioned = category in VERSION_APPROVER_ROLES;
  const approvalStatus = report.versionApprovalStatus ?? "NONE";
  const role = currentUser?.role ?? "";

  useEffect(() => {
    if (approvalStatus !== "REJECTED") return;
    getBillingReportApprovals(report.id)
      .then((res) => setVersionRejection(res.approvals.findLast((a) => a.isVersionApproval && a.action === "REJECTED") ?? null))
      .catch(() => {});
  }, [report.id, approvalStatus]);

  if (!isVersioned) return null;

  const { isFirstStepUser } = version;
  const isVersionApprover = VERSION_APPROVER_ROLES[category].includes(role);
  const isWithFirstStep = report.status === "SUBMITTED" || report.status === "REJECTED";
  const currentVersion = report.currentVersion ?? 1;
  const missing = (version.versions.find((v) => v.version === currentVersion)?.missingRows ?? []) as BillingReportVersionMissingRow[];
  const previousVersion = version.versions.find((v) => v.version === currentVersion)?.previousVersion;
  const previousLabel = previousVersion ? `V${previousVersion}` : "the previous version";

  const run = async (action: () => Promise<void>) => {
    setBusy(true);
    try {
      await action();
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Action failed");
    } finally {
      setBusy(false);
    }
  };

  const handleRegenerate = () =>
    run(async () => {
      const result = await regenerateBillingReport(report.id);
      const label = `V${result.report.currentVersion}`;
      if (result.outcome === "UNCHANGED") toast.success(`No changes, still ${label}`);
      else if (result.outcome === "REVERTED") toast.success(`Data matches ${label} again, back to ${label}`);
      else if (result.missing?.length) toast(`${label} is missing an employee and needs higher approval before submitting`, { icon: "⚠️" });
      else toast.success(result.outcome === "NEW_VERSION" ? `${label} created` : `${label} updated`);
      onReportChange({ ...report, ...result.report });
    });

  const handleSend = () =>
    run(async () => {
      const updated = await sendBillingReportVersionForApproval(report.id, sendReason.trim());
      toast.success("Sent for approval");
      setShowSendInput(false);
      setSendReason("");
      onReportChange({ ...report, ...updated });
    });

  const handleApprove = () =>
    run(async () => {
      const updated = await approveBillingReportVersion(report.id);
      toast.success(`V${currentVersion} approved`);
      onReportChange({ ...report, ...updated });
    });

  const handleReject = () =>
    run(async () => {
      const updated = await rejectBillingReportVersion(report.id, rejectReason.trim());
      toast.success(`V${currentVersion} not approved`);
      setShowRejectInput(false);
      setRejectReason("");
      onReportChange({ ...report, ...updated });
    });

  const sendForm = (
    <div className="mt-3 space-y-2">
      <textarea
        value={sendReason}
        onChange={(e) => setSendReason(e.target.value)}
        placeholder="Provide a reason for the exclusion..."
        rows={3}
        maxLength={1000}
        className="w-full border border-gray-300 rounded-lg px-3 py-2 text-sm bg-white focus:outline-none focus:ring-2 focus:ring-blue-400 resize-none"
      />
      <div className="flex gap-2">
        <button
          onClick={handleSend}
          disabled={busy || !sendReason.trim()}
          className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-blue-600 text-white hover:bg-blue-700 disabled:opacity-40 text-xs font-medium transition-colors"
        >
          <Send size={13} /> Send
        </button>
        <button
          onClick={() => setShowSendInput(false)}
          className="px-3 py-1.5 rounded-lg border border-gray-200 bg-white text-gray-600 hover:bg-gray-50 text-xs"
        >
          Cancel
        </button>
      </div>
    </div>
  );

  return (
    <div className="mb-4 space-y-3">
      <div className="flex flex-wrap items-center justify-between gap-3 bg-gray-50 rounded-xl px-4 py-3">
        <div className="flex flex-wrap items-center gap-2">
          <span className="text-xs font-semibold text-gray-500 uppercase tracking-wide">Version</span>
          {version.versions.length === 0 ? (
            <span className="text-xs font-semibold text-gray-700">V{currentVersion}</span>
          ) : (
            version.versions.map((v) => (
              <button
                key={v.version}
                onClick={() => version.setSelectedVersion(v.version)}
                className={`px-2.5 py-1 rounded-lg text-xs font-semibold transition-colors ${
                  version.selectedVersion === v.version
                    ? "bg-[#1e3a5f] text-white"
                    : "bg-white border border-gray-200 text-gray-600 hover:bg-gray-100"
                }`}
              >
                V{v.version}{v.version === currentVersion ? " (current)" : ""}
              </button>
            ))
          )}
        </div>
        {isFirstStepUser && approvalStatus !== "PENDING" && (
          <button
            onClick={handleRegenerate}
            disabled={busy || !isWithFirstStep}
            title={isWithFirstStep ? undefined : "A report can only be regenerated while it is with the first step"}
            className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-blue-600 text-white hover:bg-blue-700 disabled:opacity-50 disabled:cursor-not-allowed text-xs font-medium transition-colors"
          >
            <RefreshCw size={13} className={busy ? "animate-spin" : ""} />
            Regenerate
          </button>
        )}
      </div>

      {version.selectedVersion !== null && version.selectedVersion !== currentVersion && (
        <p className="text-xs text-amber-700 bg-amber-50 border border-amber-200 rounded-lg px-3 py-2">
          You are viewing V{version.selectedVersion}, an older version. The current version is V{currentVersion}.
        </p>
      )}

      {approvalStatus === "REQUIRED" && (
        <div className="bg-amber-50 border border-amber-200 rounded-lg px-4 py-3">
          <div className="flex items-start gap-2">
            <AlertTriangle size={16} className="text-amber-600 shrink-0 mt-0.5" />
            <div className="text-xs text-amber-800">
              <p className="font-semibold">V{currentVersion} needs approval from {VERSION_APPROVER_LABELS[category]} before it can be submitted.</p>
              <p className="mt-1">Missing compared with {previousLabel}: {describeMissing(missing)}</p>
            </div>
          </div>
          {isFirstStepUser && (showSendInput ? sendForm : (
            <button
              onClick={() => setShowSendInput(true)}
              disabled={busy}
              className="mt-3 inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-amber-600 text-white hover:bg-amber-700 disabled:opacity-50 text-xs font-medium transition-colors"
            >
              <Send size={13} /> Send for Approval
            </button>
          ))}
        </div>
      )}

      {approvalStatus === "PENDING" && (
        <div className="bg-blue-50 border border-blue-200 rounded-lg px-4 py-3">
          <div className="flex items-start gap-2">
            <Clock size={16} className="text-blue-600 shrink-0 mt-0.5" />
            <div className="text-xs text-blue-800">
              <p className="font-semibold">V{currentVersion} is waiting for approval from {VERSION_APPROVER_LABELS[category]}.</p>
              <p className="mt-1">Missing compared with {previousLabel}: {describeMissing(missing)}</p>
              {missing[0]?.reason && <p className="mt-1">Reason: {missing[0].reason}</p>}
            </div>
          </div>
          {isVersionApprover && (showRejectInput ? (
            <div className="mt-3 space-y-2">
              <textarea
                value={rejectReason}
                onChange={(e) => setRejectReason(e.target.value)}
                placeholder="Provide a reason for rejection..."
                rows={3}
                maxLength={1000}
                className="w-full border border-gray-300 rounded-lg px-3 py-2 text-sm bg-white focus:outline-none focus:ring-2 focus:ring-red-400 resize-none"
              />
              <div className="flex gap-2">
                <button
                  onClick={handleReject}
                  disabled={busy || !rejectReason.trim()}
                  className="px-3 py-1.5 rounded-lg bg-red-600 text-white hover:bg-red-700 disabled:opacity-40 text-xs font-medium transition-colors"
                >
                  Confirm Rejection
                </button>
                <button
                  onClick={() => setShowRejectInput(false)}
                  className="px-3 py-1.5 rounded-lg border border-gray-200 bg-white text-gray-600 hover:bg-gray-50 text-xs"
                >
                  Cancel
                </button>
              </div>
            </div>
          ) : (
            <div className="mt-3 flex gap-2">
              <button
                onClick={handleApprove}
                disabled={busy}
                className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-green-600 text-white hover:bg-green-700 disabled:opacity-50 text-xs font-medium transition-colors"
              >
                <CheckCircle size={13} /> Approve
              </button>
              <button
                onClick={() => setShowRejectInput(true)}
                disabled={busy}
                className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-red-600 text-white hover:bg-red-700 disabled:opacity-50 text-xs font-medium transition-colors"
              >
                <XCircle size={13} /> Reject
              </button>
            </div>
          ))}
        </div>
      )}

      {approvalStatus === "APPROVED" && report.status === "REJECTED" && (
        <div className="flex items-center gap-2 bg-green-50 border border-green-200 rounded-lg px-4 py-3 text-xs font-semibold text-green-700">
          <CheckCircle size={16} className="shrink-0" />
          V{currentVersion} is approved and can be submitted.
        </div>
      )}

      {approvalStatus === "REJECTED" && (
        <div className="bg-red-50 border border-red-200 rounded-lg px-4 py-3">
          <div className="flex items-start gap-2">
            <XCircle size={16} className="text-red-600 shrink-0 mt-0.5" />
            <div className="text-xs text-red-800">
              <p className="font-semibold">
                V{currentVersion} was not approved{versionRejection?.approverName ? ` by ${versionRejection.approverName}` : ""}.
              </p>
              {versionRejection?.notes && <p className="mt-1">Reason: {versionRejection.notes}</p>}
            </div>
          </div>
          {isFirstStepUser && (showSendInput ? sendForm : (
            <button
              onClick={() => setShowSendInput(true)}
              disabled={busy}
              className="mt-3 inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-red-600 text-white hover:bg-red-700 disabled:opacity-50 text-xs font-medium transition-colors"
            >
              <Send size={13} /> Send for Approval Again
            </button>
          ))}
        </div>
      )}
    </div>
  );
}
