"use client";

import { Ban, CheckCircle2, RotateCcw, XCircle } from "lucide-react";
import { Badge } from "@/components/ui/badge";
import type { ApprovalTransaction } from "@/api/division-er";

function fmtDate(val: string | null | undefined) {
  if (!val) return "—";
  return new Date(val).toLocaleDateString("en-GB", {
    day: "2-digit",
    month: "short",
    year: "numeric",
  });
}

export function ApprovalTimeline({ transactions }: { transactions: ApprovalTransaction[] }) {
  if (transactions.length === 0) return null;
  return (
    <div className="mt-4">
      <p className="text-xs font-semibold text-gray-500 uppercase tracking-wide mb-3">
        Approval Trail
      </p>
      <div className="relative pl-5">
        <div className="absolute left-1.5 top-0 bottom-0 w-px bg-gray-200" />
        <div className="space-y-3">
          {transactions.map((tx) => {
            const isApproved = tx.action === "APPROVED";
            const isResubmitted = tx.action === "RESUBMITTED";
            const isCancelled = tx.action === "CANCELLED";
            const dotColor = isApproved
              ? "bg-emerald-500"
              : isResubmitted
                ? "bg-blue-500"
                : isCancelled
                  ? "bg-gray-400"
                  : "bg-red-400";
            const badgeStyle = isApproved
              ? "bg-emerald-100 text-emerald-700 border-emerald-200"
              : isResubmitted
                ? "bg-blue-100 text-blue-700 border-blue-200"
                : isCancelled
                  ? "bg-gray-100 text-gray-600 border-gray-200"
                  : "bg-red-100 text-red-700 border-red-200";
            return (
              <div key={tx.id} className="flex items-start gap-3">
                <div
                  className={`w-3 h-3 rounded-full ${dotColor} shrink-0 mt-0.5 -ml-4.25 z-10 ring-2 ring-white`}
                />
                <div className="flex-1 min-w-0">
                  <div className="flex flex-wrap items-center gap-2">
                    <Badge className={`text-xs ${badgeStyle}`}>
                      {isApproved ? (
                        <><CheckCircle2 className="w-3 h-3 mr-1" />Approved</>
                      ) : isResubmitted ? (
                        <><RotateCcw className="w-3 h-3 mr-1" />Resubmitted</>
                      ) : isCancelled ? (
                        <><Ban className="w-3 h-3 mr-1" />Cancelled</>
                      ) : (
                        <><XCircle className="w-3 h-3 mr-1" />Rejected</>
                      )}
                    </Badge>
                    <span className="text-xs text-gray-500">Step {tx.stepOrder}</span>
                    {tx.user && (
                      <span className="text-xs font-medium text-gray-700">
                        {tx.user.name ?? tx.user.email}
                      </span>
                    )}
                    {tx.user?.role && (
                      <span className="text-xs text-gray-500 bg-gray-100 border border-gray-200 rounded-full px-2 py-0.5">
                        {tx.user.role}
                      </span>
                    )}
                    <span className="text-xs text-gray-400">{fmtDate(tx.actedAt)}</span>
                  </div>
                  {tx.comment && (
                    <p className="text-xs text-gray-500 mt-1 italic">"{tx.comment}"</p>
                  )}
                </div>
              </div>
            );
          })}
        </div>
      </div>
    </div>
  );
}
