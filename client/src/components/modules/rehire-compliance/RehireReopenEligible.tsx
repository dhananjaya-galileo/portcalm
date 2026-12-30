"use client";

import { useEffect, useState } from "react";
import { RefreshCw, User, History, ListChecks } from "lucide-react";
import toast from "react-hot-toast";
import {
  getReopenEligibleCandidates,
  getReopenHistoryCandidates,
  initiateRehireReopen,
  type RehireApprovalCandidate,
} from "@/api/rehire-compliance";

type Tab = "eligible" | "history";

function EligibleTab() {
  const [candidates, setCandidates] = useState<RehireApprovalCandidate[]>([]);
  const [loading, setLoading] = useState(true);
  const [actionLoading, setActionLoading] = useState<string | null>(null);

  const load = async () => {
    setLoading(true);
    try {
      const res = await getReopenEligibleCandidates();
      setCandidates(res?.data ?? []);
    } catch {
      toast.error("Failed to fetch reopen-eligible candidates");
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    load();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const handleReopen = async (candidateId: string) => {
    setActionLoading(candidateId);
    try {
      const res = await initiateRehireReopen(candidateId);
      if (res.success) {
        toast.success(res.message || "Reopened successfully");
        load();
      } else {
        toast.error((res as any).message || "Reopen failed");
      }
    } catch (err: any) {
      toast.error(err.message || "Reopen failed");
    } finally {
      setActionLoading(null);
    }
  };

  if (loading) {
    return (
      <div className="bg-white rounded-xl border border-gray-200 p-10 text-center text-gray-500">
        Loading...
      </div>
    );
  }

  if (candidates.length === 0) {
    return (
      <div className="bg-white rounded-xl border border-dashed border-gray-300 p-10 text-center text-gray-400">
        No rejected rehire requests are currently eligible for reopening.
      </div>
    );
  }

  return (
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
                  REJECTED
                </span>
                <span className="text-xs text-gray-500 bg-gray-100 px-2 py-0.5 rounded-full">
                  {candidate.candidateType}
                </span>
              </div>
              {candidate.nicOrPassport && (
                <span className="text-xs text-gray-400">
                  {candidate.isPassport ? "Passport" : "NIC"}:{" "}
                  <span className="font-medium">{candidate.nicOrPassport}</span>
                </span>
              )}
            </div>
          </div>

          <button
            onClick={() => handleReopen(candidate.candidateId)}
            disabled={actionLoading === candidate.candidateId}
            className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium text-white bg-gray-900 hover:bg-gray-800 rounded-lg transition disabled:opacity-50"
          >
            <RefreshCw size={13} />
            {actionLoading === candidate.candidateId ? "Reopening..." : "Reopen"}
          </button>
        </div>
      ))}
    </div>
  );
}

const REOPEN_STATUS_STYLE: Record<string, string> = {
  PENDING: "text-amber-700 bg-amber-100",
  APPROVED: "text-green-700 bg-green-100",
  REJECTED: "text-red-700 bg-red-100",
};

function HistoryTab() {
  const [candidates, setCandidates] = useState<RehireApprovalCandidate[]>([]);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    const load = async () => {
      setLoading(true);
      try {
        const res = await getReopenHistoryCandidates();
        setCandidates(res?.data ?? []);
      } catch {
        toast.error("Failed to fetch reopen history");
      } finally {
        setLoading(false);
      }
    };
    load();
  }, []);

  if (loading) {
    return (
      <div className="bg-white rounded-xl border border-gray-200 p-10 text-center text-gray-500">
        Loading...
      </div>
    );
  }

  if (candidates.length === 0) {
    return (
      <div className="bg-white rounded-xl border border-dashed border-gray-300 p-10 text-center text-gray-400">
        No rehire requests have been reopened yet.
      </div>
    );
  }

  return (
    <div className="space-y-3">
      {candidates.map((candidate) => {
        const status = candidate.reopenStatus ?? "PENDING";
        return (
          <div
            key={candidate.id}
            className="bg-white border border-gray-200 rounded-xl p-4 flex items-center justify-between gap-4"
          >
            <div className="flex items-center gap-3 min-w-0">
              <div className="h-10 w-10 rounded-full bg-gray-100 flex items-center justify-center flex-shrink-0">
                <User className="h-5 w-5 text-gray-500" />
              </div>
              <div className="min-w-0">
                <div className="flex items-center gap-2 flex-wrap">
                  <span className="font-medium text-gray-900 text-sm">{candidate.candidateName}</span>
                  <span className="text-xs text-gray-500 bg-gray-100 px-2 py-0.5 rounded-full">
                    {candidate.candidateType}
                  </span>
                </div>
                {status === "PENDING" && candidate.stageLabel && (
                  <span className="text-xs text-gray-400">
                    Awaiting: <span className="font-medium">{candidate.stageLabel}</span>
                  </span>
                )}
              </div>
            </div>

            <span
              className={`text-xs font-medium px-3 py-1 rounded-full flex-shrink-0 ${
                REOPEN_STATUS_STYLE[status]
              }`}
            >
              {status === "PENDING" ? "In Progress" : status === "APPROVED" ? "Approved" : "Rejected"}
            </span>
          </div>
        );
      })}
    </div>
  );
}

export default function RehireReopenEligible() {
  const [activeTab, setActiveTab] = useState<Tab>("eligible");

  const tabs: { key: Tab; label: string; icon: React.ReactNode; color: string }[] = [
    { key: "eligible", label: "Eligible", icon: <ListChecks className="h-4 w-4" />, color: "text-gray-900 border-gray-900 bg-gray-50" },
    { key: "history", label: "History", icon: <History className="h-4 w-4" />, color: "text-gray-900 border-gray-900 bg-gray-50" },
  ];

  return (
    <div className="max-w-3xl mx-auto">
      <div className="mb-6">
        <h1 className="text-3xl font-bold text-gray-900">Rehire Reopen</h1>
        <p className="text-gray-600 mt-1">
          Rejected rehire-compliance requests eligible to be reopened, routing to the
          General Manager (HR) → General Manager (Operations) → Manager (HR) chain.
        </p>
      </div>

      <div className="flex gap-2 border-b border-gray-200 mb-6">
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

      {activeTab === "eligible" ? <EligibleTab /> : <HistoryTab />}
    </div>
  );
}
