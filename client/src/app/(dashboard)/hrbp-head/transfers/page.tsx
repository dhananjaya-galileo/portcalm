"use client";

import { useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import { ArrowLeftRight, Clock, CheckCircle2, Eye } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import {
  getHrbpHeadPendingTransfers,
  getHrbpHeadTransferHistory,
  TransferRequest,
} from "@/api/transfer";
import toast from "react-hot-toast";

type Tab = "pending" | "history";

export default function HrbpHeadTransfersPage() {
  const router = useRouter();
  const [tab, setTab] = useState<Tab>("pending");
  const [pending, setPending] = useState<TransferRequest[]>([]);
  const [history, setHistory] = useState<TransferRequest[]>([]);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    loadData();
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const loadData = async () => {
    try {
      setLoading(true);
      const [pendRes, histRes] = await Promise.all([
        getHrbpHeadPendingTransfers(),
        getHrbpHeadTransferHistory(),
      ]);
      if (pendRes?.success) setPending(pendRes.data ?? []);
      if (histRes?.success) setHistory(histRes.data ?? []);
    } catch {
      toast.error("Failed to load transfers");
    } finally {
      setLoading(false);
    }
  };

  const current = tab === "pending" ? pending : history;

  return (
    <div className="p-6 space-y-6">
      {/* Header */}
      <div className="flex items-center gap-3">
        <div className="p-2 rounded-lg bg-blue-50">
          <ArrowLeftRight className="h-5 w-5 text-blue-600" />
        </div>
        <div>
          <h1 className="text-xl font-bold text-gray-900">Internal Transfers</h1>
          <p className="text-sm text-gray-500">Pending transfer requests from your subdivision</p>
        </div>
      </div>

      {/* Tabs */}
      <div className="flex gap-1 bg-gray-100 rounded-lg p-1 w-fit">
        {(["pending", "history"] as Tab[]).map((t) => (
          <button
            key={t}
            onClick={() => setTab(t)}
            className={`px-4 py-2 rounded-md text-sm font-medium transition-colors cursor-pointer capitalize ${
              tab === t ? "bg-white shadow text-gray-900" : "text-gray-500 hover:text-gray-700"
            }`}
          >
            {t === "pending" ? (
              <span className="flex items-center gap-1.5">
                <Clock className="h-3.5 w-3.5" /> Pending ({pending.length})
              </span>
            ) : (
              <span className="flex items-center gap-1.5">
                <CheckCircle2 className="h-3.5 w-3.5" /> History ({history.length})
              </span>
            )}
          </button>
        ))}
      </div>

      {/* Table */}
      <div className="bg-white rounded-xl border overflow-hidden">
        {loading ? (
          <div className="p-8 text-center text-gray-400">Loading...</div>
        ) : current.length === 0 ? (
          <div className="p-12 text-center">
            <ArrowLeftRight className="h-10 w-10 text-gray-300 mx-auto mb-3" />
            <p className="text-gray-500 font-medium">No {tab} transfers</p>
          </div>
        ) : (
          <table className="w-full text-sm">
            <thead className="bg-gray-50 border-b">
              <tr>
                <th className="text-left px-4 py-3 font-medium text-gray-600">Employee</th>
                <th className="text-left px-4 py-3 font-medium text-gray-600">From</th>
                <th className="text-left px-4 py-3 font-medium text-gray-600">To</th>
                <th className="text-left px-4 py-3 font-medium text-gray-600">Status</th>
                <th className="text-left px-4 py-3 font-medium text-gray-600">Date</th>
                <th className="px-4 py-3" />
              </tr>
            </thead>
            <tbody className="divide-y">
              {current.map((t) => (
                <tr key={t.id} className="hover:bg-gray-50 transition-colors">
                  <td className="px-4 py-3">
                    <p className="font-medium text-gray-900">{t.employee.fullName}</p>
                    <p className="text-xs text-gray-400">{t.employee.employeeNo ?? "—"}</p>
                  </td>
                  <td className="px-4 py-3 text-gray-600">{t.fromSubdivisionCode}</td>
                  <td className="px-4 py-3 text-gray-600">{t.toSubdivisionCode}</td>
                  <td className="px-4 py-3">
                    <Badge className={
                      t.status === "APPROVED" ? "bg-green-100 text-green-700" :
                      t.status === "REJECTED" ? "bg-red-100 text-red-700" :
                      "bg-amber-100 text-amber-700"
                    }>
                      {t.status === "IN_PROGRESS" ? "In Progress" : t.status}
                    </Badge>
                  </td>
                  <td className="px-4 py-3 text-gray-400 text-xs">
                    {new Date(t.createdAt).toLocaleDateString("en-GB")}
                  </td>
                  <td className="px-4 py-3 text-right">
                    <Button
                      size="sm"
                      variant="outline"
                      className="gap-1 cursor-pointer"
                      onClick={() => router.push(`/hrbp-head/transfers/${t.id}`)}
                    >
                      <Eye className="h-3.5 w-3.5" /> {tab === "pending" ? "Review" : "View"}
                    </Button>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        )}
      </div>
    </div>
  );
}
