"use client";

import { useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import { ArrowLeftRight, Plus, Clock, CheckCircle2, XCircle, Eye } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { getMyTransfers, TransferRequest } from "@/api/transfer";
import toast from "react-hot-toast";

const STATUS_CONFIG: Record<string, { label: string; className: string; icon: React.ReactNode }> = {
  IN_PROGRESS: { label: "In Progress", className: "bg-blue-100 text-blue-700", icon: <Clock className="h-3 w-3" /> },
  APPROVED: { label: "Approved", className: "bg-green-100 text-green-700", icon: <CheckCircle2 className="h-3 w-3" /> },
  REJECTED: { label: "Rejected", className: "bg-red-100 text-red-700", icon: <XCircle className="h-3 w-3" /> },
  CANCELLED: { label: "Cancelled", className: "bg-gray-100 text-gray-600", icon: <XCircle className="h-3 w-3" /> },
};

export default function HrbpTransfersPage() {
  const router = useRouter();
  const [transfers, setTransfers] = useState<TransferRequest[]>([]);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    fetchTransfers();
  }, []);

  const fetchTransfers = async () => {
    try {
      setLoading(true);
      const res = await getMyTransfers();
      if (res?.success) setTransfers(res.data ?? []);
    } catch {
      toast.error("Failed to load transfers");
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="p-6 space-y-6">
      {/* Header */}
      <div className="flex items-center justify-between">
        <div className="flex items-center gap-3">
          <div className="p-2 rounded-lg bg-blue-50">
            <ArrowLeftRight className="h-5 w-5 text-blue-600" />
          </div>
          <div>
            <h1 className="text-xl font-bold text-gray-900">Internal Transfers</h1>
            <p className="text-sm text-gray-500">Manage employee subdivision transfers</p>
          </div>
        </div>
        <Button
          onClick={() => router.push("/hrbp/transfers/new")}
          className="bg-blue-600 hover:bg-blue-700 text-white gap-2 cursor-pointer"
        >
          <Plus className="h-4 w-4" />
          Initiate Transfer
        </Button>
      </div>

      {/* Summary cards */}
      <div className="grid grid-cols-2 sm:grid-cols-4 gap-4">
        {(["IN_PROGRESS", "APPROVED", "REJECTED", "CANCELLED"] as const).map((s) => {
          const count = transfers.filter((t) => t.status === s).length;
          const cfg = STATUS_CONFIG[s];
          return (
            <div key={s} className="bg-white rounded-xl border p-4 flex items-center gap-3">
              <span className={`p-2 rounded-lg ${cfg.className}`}>{cfg.icon}</span>
              <div>
                <p className="text-xs text-gray-500">{cfg.label}</p>
                <p className="text-xl font-bold text-gray-900">{count}</p>
              </div>
            </div>
          );
        })}
      </div>

      {/* Table */}
      <div className="bg-white rounded-xl border overflow-hidden">
        {loading ? (
          <div className="p-8 text-center text-gray-400">Loading...</div>
        ) : transfers.length === 0 ? (
          <div className="p-12 text-center">
            <ArrowLeftRight className="h-10 w-10 text-gray-300 mx-auto mb-3" />
            <p className="text-gray-500 font-medium">No transfer requests yet</p>
            <p className="text-sm text-gray-400 mt-1">Click &quot;Initiate Transfer&quot; to start one</p>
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
              {transfers.map((t) => {
                const cfg = STATUS_CONFIG[t.status];
                return (
                  <tr key={t.id} className="hover:bg-gray-50 transition-colors">
                    <td className="px-4 py-3">
                      <p className="font-medium text-gray-900">{t.employee.fullName}</p>
                      <p className="text-xs text-gray-400">{t.employee.employeeNo ?? "—"}</p>
                    </td>
                    <td className="px-4 py-3 text-gray-600">{t.fromSubdivisionCode}</td>
                    <td className="px-4 py-3 text-gray-600">{t.toSubdivisionCode}</td>
                    <td className="px-4 py-3">
                      <Badge className={`gap-1 text-xs ${cfg.className}`}>
                        {cfg.icon} {cfg.label}
                      </Badge>
                    </td>
                    <td className="px-4 py-3 text-gray-400 text-xs">
                      {new Date(t.createdAt).toLocaleDateString("en-GB")}
                    </td>
                    <td className="px-4 py-3">
                      <Button
                        size="sm"
                        variant="ghost"
                        className="gap-1 cursor-pointer"
                        onClick={() => router.push(`/hrbp/transfers/${t.id}`)}
                      >
                        <Eye className="h-3.5 w-3.5" /> View
                      </Button>
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        )}
      </div>
    </div>
  );
}
