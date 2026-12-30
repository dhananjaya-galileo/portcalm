"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { RefreshCw, CheckCircle2, XCircle, Clock, User, Eye } from "lucide-react";
import toast from "react-hot-toast";
import {
  getRejoinPendingCandidates,
  approveRejoinCandidate,
  rejectRejoinCandidate,
  type RejoinApprovalCandidate,
} from "@/api/hrbp";

type Tab = "pending" | "approved" | "rejected";

// Isolated per-tab component — mounted fresh on every tab switch via key={tab}.
// This guarantees zero stale state between tabs.
function TabContent({ tab }: { tab: Tab }) {
  const [candidates, setCandidates] = useState<RejoinApprovalCandidate[]>([]);
  const [loading, setLoading] = useState(true);
  const [rejectId, setRejectId] = useState<string | null>(null);
  const [rejectComment, setRejectComment] = useState("");
  const [actionLoading, setActionLoading] = useState<string | null>(null);

  const load = async () => {
    setLoading(true);
    try {
      const res = await getRejoinPendingCandidates(tab);
      setCandidates(res?.data ?? []);
    } catch {
      toast.error("Failed to fetch rejoin approvals");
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
      const res = await approveRejoinCandidate(candidateId);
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
      const res = await rejectRejoinCandidate(rejectId, rejectComment.trim());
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
        {[1, 2, 3].map((i) => (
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
        <p className="text-gray-500 text-sm">
          No {tab} rejoin requests found for your subdivision.
        </p>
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
              <div className="h-10 w-10 rounded-full bg-amber-100 flex items-center justify-center flex-shrink-0">
                <User className="h-5 w-5 text-amber-600" />
              </div>
              <div className="min-w-0">
                <div className="flex items-center gap-2 flex-wrap">
                  <span className="font-medium text-gray-900 text-sm">{candidate.candidateName}</span>
                  <span className="text-xs font-medium text-amber-700 bg-amber-100 px-2 py-0.5 rounded-full">REJOIN</span>
                  <span className="text-xs text-gray-500 bg-gray-100 px-2 py-0.5 rounded-full">{candidate.candidateType}</span>
                </div>
                {candidate.email && <p className="text-xs text-gray-500 mt-0.5">{candidate.email}</p>}
                <div className="flex flex-wrap gap-3 mt-1">
                  {candidate.previousSubdivisionCode && (
                    <span className="text-xs text-gray-400">
                      Prev subdivision: <span className="font-medium">{candidate.previousSubdivisionCode}</span>
                    </span>
                  )}
                  {candidate.divisionCode && (
                    <span className="text-xs text-gray-400">
                      New division: <span className="font-medium">{candidate.divisionCode}</span>
                    </span>
                  )}
                </div>
                {candidate.hrbpComment && (
                  <p className="text-xs text-gray-500 mt-1 italic">&ldquo;{candidate.hrbpComment}&rdquo;</p>
                )}
                {candidate.hrbpActedAt && (
                  <p className="text-xs text-gray-400 mt-0.5">
                    {new Date(candidate.hrbpActedAt).toLocaleDateString("en-GB", {
                      day: "2-digit", month: "short", year: "numeric",
                    })}
                  </p>
                )}
              </div>
            </div>

            <div className="flex items-center gap-2 flex-shrink-0">
              <Link
                href={`/hrbp/candidates/${candidate.candidateId}`}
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
                    onClick={() => { setRejectId(candidate.candidateId); setRejectComment(""); }}
                    disabled={!!actionLoading}
                    className="px-3 py-1.5 text-xs font-medium text-red-700 border border-red-200 hover:bg-red-50 rounded-lg transition disabled:opacity-50"
                  >
                    Reject
                  </button>
                </>
              )}

              {tab !== "pending" && (
                <span className={`text-xs font-medium px-3 py-1 rounded-full ${
                  tab === "approved" ? "bg-green-100 text-green-700" : "bg-red-100 text-red-700"
                }`}>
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
            <h3 className="text-base font-semibold text-gray-900 mb-1">Reject Rejoin Request</h3>
            <p className="text-xs text-gray-500 mb-3">Please provide a reason for rejection.</p>
            <textarea
              rows={3}
              placeholder="Reason for rejection (required)"
              value={rejectComment}
              onChange={(e) => setRejectComment(e.target.value)}
              className="w-full border border-gray-300 rounded-lg px-3 py-2 text-sm focus:ring-2 focus:ring-red-400 focus:border-red-400 outline-none resize-none"
            />
            <div className="flex gap-3 mt-4">
              <button
                onClick={() => { setRejectId(null); setRejectComment(""); }}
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

export default function RejoinApprovalsPage() {
  const [activeTab, setActiveTab] = useState<Tab>("pending");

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
            <div className="h-10 w-10 rounded-lg bg-amber-100 flex items-center justify-center">
              <RefreshCw className="h-5 w-5 text-amber-600" />
            </div>
            <div>
              <h1 className="text-2xl font-bold text-gray-900">Rejoin Approvals</h1>
              <p className="text-gray-500 text-sm mt-0.5">Review rejoin requests from your previous subdivision</p>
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

        {/* key={activeTab} forces a full remount on tab switch — zero stale state */}
        <TabContent key={activeTab} tab={activeTab} />

      </div>
    </div>
  );
}
