"use client";

import { useCallback, useEffect, useState } from "react";
import { ShieldAlert, ShieldCheck, Loader2, AlertTriangle } from "lucide-react";

type Candidate = {
  id: string;
  fullName: string;
  positionAppliedFor?: string;
  designation?: { id: string; title: string };
  nationality?: string;
};

interface Props {
  fetcher: (params: { limit: number; page: number }) => Promise<any>;
}

const PAGE_SIZE = 5;

export default function PoliceClearancePendingWidget({ fetcher }: Props) {
  const [loading, setLoading] = useState(true);
  const [loadingMore, setLoadingMore] = useState(false);
  const [candidates, setCandidates] = useState<Candidate[]>([]);
  const [totalCount, setTotalCount] = useState(0);
  const [page, setPage] = useState(1);

  const loadInitial = useCallback(async () => {
    setLoading(true);
    try {
      const res = await fetcher({ limit: PAGE_SIZE, page: 1 });
      const data = res?.data ?? res;
      const items: Candidate[] = data?.items ?? [];
      setCandidates(Array.isArray(items) ? items : []);
      setTotalCount(data?.totalCount ?? items.length);
      setPage(1);
    } catch {
      setCandidates([]);
      setTotalCount(0);
    } finally {
      setLoading(false);
    }
  }, [fetcher]);

  useEffect(() => {
    loadInitial();
  }, [loadInitial]);

  const loadMore = async () => {
    setLoadingMore(true);
    try {
      const nextPage = page + 1;
      const res = await fetcher({ limit: PAGE_SIZE, page: nextPage });
      const data = res?.data ?? res;
      const items: Candidate[] = data?.items ?? [];
      if (Array.isArray(items) && items.length > 0) {
        setCandidates((prev) => [...prev, ...items]);
        setPage(nextPage);
      }
    } catch {
      // silently fail — existing list stays intact
    } finally {
      setLoadingMore(false);
    }
  };

  const remaining = totalCount - candidates.length;

  if (loading) {
    return (
      <div className="rounded-2xl border border-amber-200 bg-amber-50/40 p-5 animate-pulse">
        <div className="flex items-center gap-3 mb-4">
          <div className="h-10 w-10 rounded-xl bg-amber-200" />
          <div className="h-4 w-48 bg-amber-200 rounded" />
          <div className="ml-auto h-6 w-10 bg-amber-200 rounded-full" />
        </div>
        <div className="space-y-3">
          {[1, 2, 3].map((i) => (
            <div key={i} className="flex items-center gap-3">
              <div className="h-8 w-8 rounded-full bg-amber-200 shrink-0" />
              <div className="flex-1 space-y-1.5">
                <div className="h-3.5 bg-amber-100 rounded w-1/3" />
                <div className="h-3 bg-amber-100 rounded w-1/4" />
              </div>
              <div className="h-6 w-28 bg-amber-200 rounded-full" />
            </div>
          ))}
        </div>
      </div>
    );
  }

  if (totalCount === 0) {
    return (
      <div className="rounded-2xl border border-emerald-200 bg-emerald-50/40 px-5 py-4 flex items-center gap-4">
        <div className="p-2.5 rounded-xl bg-emerald-100">
          <ShieldCheck className="h-5 w-5 text-emerald-600" />
        </div>
        <div>
          <p className="text-sm font-semibold text-emerald-800">Police Clearance – All Clear</p>
          <p className="text-xs text-emerald-600 mt-0.5">
            No expat candidates are pending police clearance upload right now.
          </p>
        </div>
      </div>
    );
  }

  return (
    <div className="rounded-2xl border border-amber-200 bg-white shadow-sm overflow-hidden">
      {/* Header */}
      <div className="flex items-center gap-3 px-5 py-4 bg-amber-50 border-b border-amber-100">
        <div className="p-2.5 rounded-xl bg-gradient-to-br from-amber-400 to-orange-500 shadow">
          <ShieldAlert className="h-5 w-5 text-white" />
        </div>
        <div className="flex-1 min-w-0">
          <p className="text-sm font-semibold text-gray-900">Awaiting Police Clearance</p>
          <p className="text-xs text-amber-700 mt-0.5">
            Expat candidates with offer letter sent but police clearance not yet uploaded
          </p>
        </div>
        <span className="inline-flex items-center justify-center min-w-[2rem] h-7 px-2.5 rounded-full bg-amber-500 text-white text-xs font-bold shadow-sm">
          {totalCount}
        </span>
      </div>

      {/* Candidate rows */}
      <div className="divide-y divide-gray-100">
        {candidates.map((c) => (
          <div
            key={c.id}
            className="flex items-center gap-3 px-5 py-3 hover:bg-amber-50/30 transition-colors"
          >
            <div className="h-8 w-8 rounded-full bg-gradient-to-br from-amber-100 to-orange-100 flex items-center justify-center shrink-0">
              <span className="text-xs font-semibold text-amber-700">
                {(c.fullName ?? "?").charAt(0).toUpperCase()}
              </span>
            </div>

            <div className="flex-1 min-w-0">
              <p className="text-sm font-medium text-gray-900 truncate">{c.fullName}</p>
              <p className="text-xs text-gray-500 truncate">
                {c.designation?.title ?? c.positionAppliedFor ?? "—"}
                {c.nationality ? ` · ${c.nationality}` : ""}
              </p>
            </div>

            <span className="inline-flex items-center gap-1 px-2.5 py-1 rounded-full text-xs font-medium bg-amber-100 text-amber-800 shrink-0">
              <AlertTriangle className="h-3 w-3" />
              Awaiting Upload
            </span>
          </div>
        ))}
      </div>

      {/* Footer – load more button */}
      {remaining > 0 && (
        <div className="px-5 py-3 bg-amber-50/60 border-t border-amber-100 flex items-center justify-between">
          <p className="text-xs text-amber-700">
            Showing {candidates.length} of {totalCount} candidates
          </p>
          <button
            onClick={loadMore}
            disabled={loadingMore}
            className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-semibold text-amber-800 bg-amber-100 hover:bg-amber-200 disabled:opacity-60 disabled:cursor-not-allowed transition-colors"
          >
            {loadingMore ? (
              <Loader2 className="h-3.5 w-3.5 animate-spin" />
            ) : null}
            {loadingMore ? "Loading..." : `Show ${Math.min(remaining, PAGE_SIZE)} more`}
          </button>
        </div>
      )}
    </div>
  );
}
