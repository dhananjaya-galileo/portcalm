"use client";

import { useRouter } from "next/navigation";
import {
  ClipboardList,
  AlertCircle,
  CheckCircle,
  RotateCcw,
  FileEdit,
} from "lucide-react";

type Props = {
  total: number;
  pending: number;
  approved?: number;
  reverted?: number;
  correctionRequested?: number;
};

export default function OverviewCard({
  total,
  pending,
  approved = 0,
  reverted = 0,
  correctionRequested = 0,
}: Props) {
  const router = useRouter();

  return (
    <div className="bg-white rounded-2xl border border-gray-200 shadow-sm p-5">
      <h2 className="text-lg font-semibold text-gray-900 mb-4">At a glance</h2>
      <div className="space-y-4">
        <button
          type="button"
          onClick={() => router.push("/division-head/total")}
          className="w-full flex items-center gap-3 p-3 rounded-xl bg-gray-50 border border-gray-100 hover:bg-gray-100/80 transition-all text-left"
        >
          <div className="shrink-0 w-10 h-10 rounded-lg bg-blue-100 flex items-center justify-center">
            <ClipboardList className="h-5 w-5 text-blue-600" />
          </div>
          <div>
            <p className="text-sm font-medium text-gray-900">
              {total} total application{total !== 1 ? "s" : ""} in your division
            </p>
            <p className="text-xs text-gray-500 mt-0.5">
              View and manage all candidates
            </p>
          </div>
        </button>

        {pending > 0 && (
          <button
            type="button"
            onClick={() => router.push("/division-head/pending")}
            className="w-full flex items-center gap-3 p-3 rounded-xl bg-amber-50 border border-amber-100 hover:bg-amber-100/80 transition-all text-left"
          >
            <div className="shrink-0 w-10 h-10 rounded-lg bg-amber-200 flex items-center justify-center">
              <AlertCircle className="h-5 w-5 text-amber-700" />
            </div>
            <div>
              <p className="text-sm font-medium text-amber-900">
                {pending} pending review{pending !== 1 ? "s" : ""}
              </p>
              <p className="text-xs text-amber-700 mt-0.5">
                Click to review and take action
              </p>
            </div>
          </button>
        )}

        <div className="grid grid-cols-3 gap-3 pt-2">
          <button
            type="button"
            onClick={() => router.push("/division-head/approved")}
            className="flex items-center gap-2 p-3 rounded-xl bg-emerald-50 border border-emerald-100 hover:bg-emerald-100/80 transition-all text-left"
          >
            <CheckCircle className="h-5 w-5 text-emerald-600 shrink-0" />
            <div className="min-w-0">
              <p className="text-sm font-medium text-emerald-900">
                {approved} approved
              </p>
            </div>
          </button>
          <button
            type="button"
            onClick={() => router.push("/division-head/reverted")}
            className="flex items-center gap-2 p-3 rounded-xl bg-rose-50 border border-rose-100 hover:bg-rose-100/80 transition-all text-left"
          >
            <RotateCcw className="h-5 w-5 text-rose-600 shrink-0" />
            <div className="min-w-0">
              <p className="text-sm font-medium text-rose-900">
                {reverted} reverted
              </p>
            </div>
          </button>
          <button
            type="button"
            onClick={() => router.push("/division-head/corrections")}
            className="flex items-center gap-2 p-3 rounded-xl bg-violet-50 border border-violet-100 hover:bg-violet-100/80 transition-all text-left"
          >
            <FileEdit className="h-5 w-5 text-violet-600 shrink-0" />
            <div className="min-w-0">
              <p className="text-sm font-medium text-violet-900">
                {correctionRequested} correction
                {correctionRequested !== 1 ? "s" : ""}
              </p>
            </div>
          </button>
        </div>
      </div>
    </div>
  );
}
