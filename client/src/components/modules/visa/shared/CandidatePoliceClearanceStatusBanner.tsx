"use client";

import { useEffect, useState } from "react";
import {
  ShieldCheck,
  ShieldAlert,
  ShieldX,
  Loader2,
  User,
  Users,
} from "lucide-react";

type Dependent = {
  relation: string;
  fullName: string | null;
  passportNumber: string | null;
  hasPoliceClearance: boolean;
};

type PoliceClearanceStatus = {
  candidateId: string;
  candidateName: string;
  candidateHasPoliceClearance: boolean;
  allCleared: boolean;
  dependents: Dependent[];
};

interface Props {
  candidateId: string;
  isExpat: boolean;
  fetcher: (candidateId: string) => Promise<any>;
}

const RELATION_LABEL: Record<string, string> = {
  SPOUSE: "Spouse",
  CHILD: "Child",
  DEPENDENT: "Dependent",
  SELF: "Self",
};

function relationLabel(relation: string) {
  return RELATION_LABEL[relation] ?? relation;
}

export default function CandidatePoliceClearanceStatusBanner({
  candidateId,
  isExpat,
  fetcher,
}: Props) {
  const [loading, setLoading] = useState(true);
  const [status, setStatus] = useState<PoliceClearanceStatus | null>(null);

  useEffect(() => {
    if (!isExpat || !candidateId) {
      setLoading(false);
      return;
    }
    setLoading(true);
    fetcher(candidateId)
      .then((res) => {
        const data = res?.data ?? res;
        if (data?.candidateId) setStatus(data as PoliceClearanceStatus);
      })
      .catch(() => setStatus(null))
      .finally(() => setLoading(false));
  }, [candidateId, isExpat, fetcher]);

  // Not an expat — nothing to show
  if (!isExpat) return null;

  if (loading) {
    return (
      <div className="mx-6 mt-4 rounded-xl border border-gray-200 bg-gray-50 px-4 py-3 flex items-center gap-3 animate-pulse">
        <div className="h-8 w-8 rounded-full bg-gray-200 shrink-0" />
        <div className="flex-1 space-y-1.5">
          <div className="h-3.5 bg-gray-200 rounded w-40" />
          <div className="h-3 bg-gray-200 rounded w-56" />
        </div>
      </div>
    );
  }

  if (!status) return null;

  const missing = [
    ...(!status.candidateHasPoliceClearance
      ? [{ label: "Candidate", name: status.candidateName }]
      : []),
    ...status.dependents
      .filter((d) => !d.hasPoliceClearance)
      .map((d) => ({
        label: relationLabel(d.relation),
        name: d.fullName ?? "—",
      })),
  ];

  if (status.allCleared) {
    return (
      <div className="mx-6 mt-4 rounded-xl border border-emerald-200 bg-emerald-50 px-4 py-3 flex items-center gap-3">
        <div className="p-1.5 rounded-full bg-emerald-100 shrink-0">
          <ShieldCheck className="h-5 w-5 text-emerald-600" />
        </div>
        <div>
          <p className="text-sm font-semibold text-emerald-800">
            Police Clearance — All Uploaded
          </p>
          <p className="text-xs text-emerald-600 mt-0.5">
            Candidate and all dependents have uploaded police clearance.
          </p>
        </div>
      </div>
    );
  }

  const hasDependentsMissing = missing.some((m) => m.label !== "Candidate");

  return (
    <div className="mx-6 mt-4 rounded-xl border border-amber-200 bg-amber-50 overflow-hidden">
      {/* Header row */}
      <div className="flex items-center gap-3 px-4 py-3 border-b border-amber-100">
        <div className="p-1.5 rounded-full bg-amber-100 shrink-0">
          {hasDependentsMissing ? (
            <ShieldX className="h-5 w-5 text-amber-600" />
          ) : (
            <ShieldAlert className="h-5 w-5 text-amber-600" />
          )}
        </div>
        <div className="flex-1 min-w-0">
          <p className="text-sm font-semibold text-amber-900">
            Police Clearance Pending
          </p>
          <p className="text-xs text-amber-700 mt-0.5">
            {missing.length === 1
              ? `${missing[0].label} has not uploaded police clearance yet.`
              : `${missing.length} people have not uploaded police clearance yet.`}
          </p>
        </div>
        <span className="inline-flex items-center justify-center h-6 min-w-[1.5rem] px-2 rounded-full bg-amber-500 text-white text-xs font-bold shrink-0">
          {missing.length}
        </span>
      </div>

      {/* Missing persons list */}
      <div className="divide-y divide-amber-100">
        {missing.map((m, i) => (
          <div key={i} className="flex items-center gap-3 px-4 py-2.5">
            <div className="p-1.5 rounded-full bg-white border border-amber-200 shrink-0">
              {m.label === "Candidate" ? (
                <User className="h-3.5 w-3.5 text-amber-500" />
              ) : (
                <Users className="h-3.5 w-3.5 text-amber-500" />
              )}
            </div>
            <div className="flex-1 min-w-0">
              <span className="text-xs font-semibold text-amber-800 uppercase tracking-wide">
                {m.label}
              </span>
              <p className="text-sm text-gray-700 truncate">{m.name}</p>
            </div>
            <span className="text-xs text-amber-600 font-medium shrink-0">
              Not uploaded
            </span>
          </div>
        ))}
      </div>
    </div>
  );
}
