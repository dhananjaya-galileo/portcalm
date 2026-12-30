"use client";

import { useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import { ArrowLeftRight, Clock, CheckCircle2, Eye, Loader2, LucideIcon } from "lucide-react";
import toast from "react-hot-toast";
import { Button } from "@/components/ui/button";
import { TransferRequest } from "@/api/transfer";

interface TransferPendingListProps {
  title: string;
  description: string;
  icon: LucideIcon;
  emptyMessage: string;
  fetcher: () => Promise<{ success: boolean; data: TransferRequest[] }>;
  actionLabel: string;
  actionHref: (transfer: TransferRequest) => string;
  /** When provided, a History tab is shown alongside Pending, listing already-submitted transfers */
  historyFetcher?: () => Promise<{ success: boolean; data: TransferRequest[] }>;
  historyEmptyMessage?: string;
  historyActionLabel?: string;
}

export function TransferPendingList({
  title,
  description,
  icon: Icon,
  emptyMessage,
  fetcher,
  actionLabel,
  actionHref,
  historyFetcher,
  historyEmptyMessage,
  historyActionLabel,
}: TransferPendingListProps) {
  const router = useRouter();
  const [tab, setTab] = useState<"pending" | "history">("pending");
  const [transfers, setTransfers] = useState<TransferRequest[]>([]);
  const [history, setHistory] = useState<TransferRequest[]>([]);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    const fetch = async () => {
      try {
        const [pendingRes, historyRes] = await Promise.all([
          fetcher(),
          historyFetcher ? historyFetcher() : Promise.resolve(null),
        ]);
        if (pendingRes?.success) setTransfers(pendingRes.data ?? []);
        if (historyRes?.success) setHistory(historyRes.data ?? []);
      } catch {
        toast.error("Failed to load transfers");
      } finally {
        setLoading(false);
      }
    };
    fetch();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const current = tab === "pending" ? transfers : history;
  const currentEmptyMessage = tab === "pending" ? emptyMessage : historyEmptyMessage ?? emptyMessage;
  const currentActionLabel = tab === "pending" ? actionLabel : historyActionLabel ?? "View";

  return (
    <div className="min-h-screen bg-gray-50 p-4 md:p-8">
      <div className="max-w-5xl mx-auto space-y-6">
        {/* Header */}
        <div className="flex items-center gap-4">
          <div className="h-11 w-11 rounded-full bg-linear-to-br from-indigo-100 to-indigo-50 flex items-center justify-center shrink-0">
            <Icon className="h-5 w-5 text-indigo-600" />
          </div>
          <div>
            <h1 className="text-2xl font-semibold text-gray-900 tracking-tight">{title}</h1>
            <p className="text-sm text-gray-500 mt-0.5">{description}</p>
          </div>
        </div>

        {historyFetcher && (
          <div className="flex gap-1 bg-white border border-gray-200 rounded-xl p-1 w-fit shadow-sm">
            {(["pending", "history"] as const).map((t) => (
              <button
                key={t}
                onClick={() => setTab(t)}
                className={`px-4 py-2 rounded-lg text-sm font-medium transition-colors cursor-pointer capitalize ${
                  tab === t ? "bg-indigo-600 text-white shadow-sm" : "text-gray-500 hover:text-gray-900 hover:bg-gray-50"
                }`}
              >
                {t === "pending" ? (
                  <span className="flex items-center gap-1.5">
                    <Clock className="h-3.5 w-3.5" /> Pending ({transfers.length})
                  </span>
                ) : (
                  <span className="flex items-center gap-1.5">
                    <CheckCircle2 className="h-3.5 w-3.5" /> History ({history.length})
                  </span>
                )}
              </button>
            ))}
          </div>
        )}

        <div className="bg-white border border-gray-200 rounded-3xl shadow-sm overflow-hidden">
          {loading ? (
            <div className="p-12 flex items-center justify-center">
              <Loader2 className="h-6 w-6 text-gray-400 animate-spin" />
            </div>
          ) : current.length === 0 ? (
            <div className="p-12 text-center">
              <div className="h-14 w-14 rounded-full bg-gray-100 flex items-center justify-center mx-auto mb-3">
                <ArrowLeftRight className="h-6 w-6 text-gray-300" />
              </div>
              <p className="text-gray-500 font-medium">{currentEmptyMessage}</p>
            </div>
          ) : (
            <table className="w-full text-sm">
              <thead className="bg-gray-50 border-b border-gray-100">
                <tr>
                  <th className="text-left px-6 py-3 font-semibold text-gray-500 text-xs uppercase tracking-wider">Employee</th>
                  <th className="text-left px-6 py-3 font-semibold text-gray-500 text-xs uppercase tracking-wider">Updated</th>
                  <th className="px-6 py-3" />
                </tr>
              </thead>
              <tbody className="divide-y divide-gray-100">
                {current.map((t) => (
                  <tr key={t.id} className="hover:bg-gray-50 transition-colors">
                    <td className="px-6 py-4">
                      <p className="font-semibold text-gray-900">{t.employee.fullName}</p>
                      <p className="text-xs text-gray-400">{t.employee.employeeNo ?? "—"}</p>
                    </td>
                    <td className="px-6 py-4 text-gray-500 text-xs">
                      {new Date(t.updatedAt).toLocaleDateString("en-GB")}
                    </td>
                    <td className="px-6 py-4 text-right">
                      <Button
                        size="sm"
                        variant="outline"
                        className="gap-1.5 cursor-pointer rounded-lg border-indigo-200 text-indigo-700 hover:bg-indigo-50"
                        onClick={() => router.push(actionHref(t))}
                      >
                        <Eye className="h-3.5 w-3.5" /> {currentActionLabel}
                      </Button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          )}
        </div>
      </div>
    </div>
  );
}
