"use client";

import { Suspense, useEffect, useState } from "react";
import Link from "next/link";
import { useUrlFilters } from "@/hooks/useUrlFilters";
import { RefreshCw, User, Eye, Clock, CheckCircle2, XCircle } from "lucide-react";
import toast from "react-hot-toast";
import {
  getReopenPendingApprovals,
  approveReopenStage,
  rejectReopenStage,
  type RehireApprovalCandidate,
} from "@/api/rehire-compliance";

type Tab = "pending" | "approved" | "rejected";

function TabContent({ tab, basePath }: { tab: Tab; basePath: string }) {
  const [candidates, setCandidates] = useState<RehireApprovalCandidate[]>([]);
  const [loading, setLoading] = useState(true);
  const [rejectId, setRejectId] = useState<string | null>(null);
  const [rejectComment, setRejectComment] = useState("");
  const [actionLoading, setActionLoading] = useState<string | null>(null);

  const load = async () => {
    setLoading(true);
    try {
      const res = await getReopenPendingApprovals(tab);
      setCandidates(res?.data ?? []);
    } catch {
      toast.error("Failed to fetch reopen approvals");
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    load();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const handleApprove = async (candidateId: string) => {
    setActionLoading(candidateId);
    try {
      const res = await approveReopenStage(candidateId);
      if (res.success) {
        toast.success(res.message || "Approved successfully");
        load();
      } else {
        toast.error((res as any).message || "Approval failed");
      }
    } catch (err: any) {
      toast.error(err.message || "Approval failed");
    } finally {
      setActionLoading(null);
    }
  };

  const handleRejectConfirm = async () => {
    if (!rejectId || !rejectComment.trim()) return;
    setActionLoading(rejectId);
    try {
      const res = await rejectReopenStage(rejectId, rejectComment.trim());
      if (res.success) {
        toast.success(res.message || "Rejected successfully");
        setRejectId(null);
        setRejectComment("");
        load();
      } else {
        toast.error((res as any).message || "Rejection failed");
      }
    } catch (err: any) {
      toast.error(err.message || "Rejection failed");
    } finally {
      setActionLoading(null);
    }
  };

  if (loading) {
    return (
      <div className="space-y-3">
        {[1, 2].map((i) => (
          <div key={i} className="bg-white border border-gray-200 rounded-xl p-4 animate-pulse">
            <div className="flex items-center gap-3">
              <div className="h-10 w-10 rounded-full bg-gray-200" />
              <div className="flex-1 space-y-2">
                <div className="h-4 bg-gray-200 rounded w-1/3" />
                <div className="h-3 bg-gray-100 rounded w-1/2" />
              </div>
            </div>
          </div>
        ))}
      </div>
    );
  }

  if (candidates.length === 0) {
    return (
      <div className="bg-white border border-gray-200 rounded-xl p-12 text-center">
        <RefreshCw className="h-10 w-10 text-gray-300 mx-auto mb-3" />
        <p className="text-gray-500 text-sm">No {tab} reopened rehire requests.</p>
      </div>
    );
  }

  return (
    <>
      <div className="space-y-3">
        {candidates.map((candidate) => (
          <div
            key={candidate.id}
            className="bg-white border border-gray-200 rounded-xl p-4 flex items-center justify-between gap-4"
          >
            <div className="flex items-center gap-3 min-w-0">
              <div className="h-10 w-10 rounded-full bg-red-100 flex items-center justify-center flex-shrink-0">
                <User className="h-5 w-5 text-red-600" />
              </div>
              <div className="min-w-0">
                <div className="flex items-center gap-2 flex-wrap">
                  <span className="font-medium text-gray-900 text-sm">{candidate.candidateName}</span>
                  <span className="text-xs font-medium text-red-700 bg-red-100 px-2 py-0.5 rounded-full">
                    REHIRE REOPEN
                  </span>
                  <span className="text-xs text-gray-500 bg-gray-100 px-2 py-0.5 rounded-full">
                    {candidate.candidateType}
                  </span>
                </div>
                {candidate.previousSubdivisionCode && (
                  <span className="text-xs text-gray-400">
                    Prev subdivision: <span className="font-medium">{candidate.previousSubdivisionCode}</span>
                  </span>
                )}
                {candidate.comment && (
                  <p className="text-xs text-gray-500 mt-1 italic">&ldquo;{candidate.comment}&rdquo;</p>
                )}
                {candidate.actedAt && (
                  <p className="text-xs text-gray-400 mt-0.5">
                    {new Date(candidate.actedAt).toLocaleDateString("en-GB", {
                      day: "2-digit",
                      month: "short",
                      year: "numeric",
                    })}
                  </p>
                )}
              </div>
            </div>

            <div className="flex items-center gap-2 flex-shrink-0">
              <Link
                href={`${basePath}/candidates/${candidate.candidateId}`}
                className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium text-gray-700 border border-gray-200 hover:bg-gray-50 rounded-lg transition"
              >
                <Eye className="h-3.5 w-3.5" />
                View
              </Link>

              {tab === "pending" && (
                <>
                  <button
                    onClick={() => handleApprove(candidate.candidateId)}
                    disabled={actionLoading === candidate.candidateId}
                    className="px-3 py-1.5 text-xs font-medium text-white bg-green-600 hover:bg-green-700 rounded-lg transition disabled:opacity-50"
                  >
                    {actionLoading === candidate.candidateId ? "..." : "Approve"}
                  </button>
                  <button
                    onClick={() => {
                      setRejectId(candidate.candidateId);
                      setRejectComment("");
                    }}
                    disabled={!!actionLoading}
                    className="px-3 py-1.5 text-xs font-medium text-red-700 border border-red-200 hover:bg-red-50 rounded-lg transition disabled:opacity-50"
                  >
                    Reject
                  </button>
                </>
              )}

              {tab !== "pending" && (
                <span
                  className={`text-xs font-medium px-3 py-1 rounded-full ${
                    tab === "approved" ? "bg-green-100 text-green-700" : "bg-red-100 text-red-700"
                  }`}
                >
                  {tab === "approved" ? "Approved" : "Rejected"}
                </span>
              )}
            </div>
          </div>
        ))}
      </div>

      {rejectId && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4">
          <div className="bg-white rounded-xl shadow-2xl max-w-sm w-full p-6">
            <h3 className="text-base font-semibold text-gray-900 mb-1">Reject Reopen Request</h3>
            <p className="text-xs text-gray-500 mb-3">
              Rejecting at this stage permanently rejects the request — it cannot be reopened again.
            </p>
            <textarea
              rows={3}
              placeholder="Reason for rejection (required)"
              value={rejectComment}
              onChange={(e) => setRejectComment(e.target.value)}
              className="w-full border border-gray-300 rounded-lg px-3 py-2 text-sm focus:ring-2 focus:ring-red-400 focus:border-red-400 outline-none resize-none"
            />
            <div className="flex gap-3 mt-4">
              <button
                onClick={() => {
                  setRejectId(null);
                  setRejectComment("");
                }}
                disabled={!!actionLoading}
                className="flex-1 px-4 py-2 text-sm font-medium text-gray-700 bg-gray-100 hover:bg-gray-200 rounded-lg transition disabled:opacity-50"
              >
                Cancel
              </button>
              <button
                onClick={handleRejectConfirm}
                disabled={!!actionLoading || !rejectComment.trim()}
                className="flex-1 px-4 py-2 text-sm font-medium text-white bg-red-600 hover:bg-red-700 rounded-lg transition disabled:opacity-50"
              >
                {actionLoading ? "Rejecting..." : "Confirm Reject"}
              </button>
            </div>
          </div>
        </div>
      )}
    </>
  );
}

/**
 * Shared reopen-chain approval queue — used by General Manager (HR),
 * General Manager (Operations), and Manager (HR) dashboards. All three see
 * the same candidates one at a time as the request moves through the chain;
 * the backend enforces which role may act on the current stage.
 *
 * `basePath` picks the right "View" destination for whichever dashboard this
 * is mounted under (`/executive` or `/hr-manager`), since those are two
 * separate, role-isolated route prefixes at the frontend middleware level.
 */
function RehireReopenApprovalsContent({ basePath }: { basePath: string }) {
  // Lives in the URL query string (not component state) so it survives
  // navigating to a candidate's detail page and back.
  const { get, setParams } = useUrlFilters();
  const activeTab = get("tab", "pending") as Tab;
  const setActiveTab = (v: Tab) => setParams({ tab: v });

  const tabs: { key: Tab; label: string; icon: React.ReactNode; color: string }[] = [
    { key: "pending", label: "Pending", icon: <Clock className="h-4 w-4" />, color: "text-amber-600 border-amber-500 bg-amber-50" },
    { key: "approved", label: "Approved", icon: <CheckCircle2 className="h-4 w-4" />, color: "text-green-600 border-green-500 bg-green-50" },
    { key: "rejected", label: "Rejected", icon: <XCircle className="h-4 w-4" />, color: "text-red-600 border-red-500 bg-red-50" },
  ];

  return (
    <div className="min-h-screen bg-gray-50">
      <div className="mx-auto max-w-5xl p-4 md:p-6 space-y-6">
        <div className="bg-white border border-gray-200 rounded-xl shadow-sm p-6">
          <div className="flex items-center gap-3">
            <div className="h-10 w-10 rounded-lg bg-red-100 flex items-center justify-center">
              <RefreshCw className="h-5 w-5 text-red-600" />
            </div>
            <div>
              <h1 className="text-2xl font-bold text-gray-900">Rehire Reopen Approvals</h1>
              <p className="text-gray-500 text-sm mt-0.5">
                General Manager (HR) → General Manager (Operations) → Manager (HR) — a rejected
                rehire request reopened for final review, with full previous-employment visibility.
              </p>
            </div>
          </div>
        </div>

        <div className="flex gap-2 border-b border-gray-200">
          {tabs.map((tab) => (
            <button
              key={tab.key}
              onClick={() => setActiveTab(tab.key)}
              className={`flex items-center gap-2 px-5 py-2.5 text-sm font-medium border-b-2 transition-colors -mb-px ${
                activeTab === tab.key
                  ? tab.color + " border-current"
                  : "text-gray-500 border-transparent hover:text-gray-700"
              }`}
            >
              {tab.icon}
              {tab.label}
            </button>
          ))}
        </div>

        <TabContent key={activeTab} tab={activeTab} basePath={basePath} />
      </div>
    </div>
  );
}

export default function RehireReopenApprovals({ basePath }: { basePath: string }) {
  return (
    <Suspense fallback={<div className="p-6">Loading rehire reopen approvals...</div>}>
      <RehireReopenApprovalsContent basePath={basePath} />
    </Suspense>
  );
}
