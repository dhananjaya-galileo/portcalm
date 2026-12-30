"use client";

import { useState, useEffect, useCallback } from "react";
import Link from "next/link";
import {
  ArrowRight,
  Clock,
  CheckCircle,
  AlertCircle,
  Loader2,
  Search,
  RefreshCw,
  Wallet,
  FileText,
  Download,
} from "lucide-react";
import toast from "react-hot-toast";
import { exportPettyCashToExcel } from "@/utils/pettyCashExport";
import {
  getPettyCashList,
  getPettyCashStats,
  type PettyCashRecord,
  type PettyCashStatsResponse,
} from "@/api/petty-cash";

const PAGE_SIZE = 10;

const STATUS_OPTIONS = [
  { value: "", label: "All" },
  { value: "PENDING", label: "Pending" },
  { value: "ISSUED", label: "Issued" },
  { value: "SETTLED", label: "Settled" },
  { value: "REJECTED", label: "Rejected" },
];

const ROLE_LABELS: Record<string, string> = {
  VISA_TEAM: "Visa Team",
  SENIOR_MANAGER_HR: "Senior Manager HR",
  FINANCE: "Finance",
};

function getPendingApprovalStage(
  approvals?: { level: number; role: string; status: string }[],
): string {
  if (!approvals?.length) return "—";
  const pending = approvals.find((a) => a.status === "PENDING");
  if (!pending) return "All approved";
  return ROLE_LABELS[pending.role] || pending.role.replace(/_/g, " ");
}

type PettyCashViewVariant = "finance" | "executive";

interface PettyCashTableProps {
  variant?: PettyCashViewVariant;
}

export default function PettyCashTable({
  variant = "finance",
}: PettyCashTableProps) {
  const isExecutive = variant === "executive";
  const basePath = isExecutive
    ? "/executive/petty-cash"
    : "/finance/petty-cash";
  const [requests, setRequests] = useState<PettyCashRecord[]>([]);
  const [stats, setStats] = useState<PettyCashStatsResponse | null>(null);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [page, setPage] = useState(1);
  const [totalPages, setTotalPages] = useState(0);
  const [total, setTotal] = useState(0);
  const [statusFilter, setStatusFilter] = useState("");
  const [searchQuery, setSearchQuery] = useState("");
  const [searchInput, setSearchInput] = useState("");

  const fetchData = useCallback(async () => {
    try {
      setLoading(true);
      const res = await getPettyCashList({
        page,
        limit: PAGE_SIZE,
        search: searchQuery || undefined,
        status: statusFilter || undefined,
      });
      setRequests(res.data);
      setTotalPages(res.pagination.totalPages);
      setTotal(res.pagination.total);
    } catch {
      setRequests([]);
    } finally {
      setLoading(false);
    }
  }, [page, searchQuery, statusFilter]);

  const fetchStats = useCallback(async () => {
    try {
      const data = await getPettyCashStats();
      setStats(data);
    } catch {
      setStats(null);
    }
  }, []);

  useEffect(() => {
    fetchData();
  }, [fetchData]);

  useEffect(() => {
    fetchStats();
  }, [fetchStats]);

  const handleRefresh = async () => {
    setRefreshing(true);
    try {
      await Promise.all([fetchData(), fetchStats()]);
    } finally {
      setRefreshing(false);
    }
  };

  const handleSearch = (e: React.FormEvent) => {
    e.preventDefault();
    setSearchQuery(searchInput.trim());
    setPage(1);
  };

  const [exporting, setExporting] = useState(false);

  const handleExportExcel = async () => {
    if (exporting) return;
    try {
      setExporting(true);
      const pageSize = 100;
      const totalToFetch = total > 0 ? total : 100;
      const pagesCount = Math.max(1, Math.ceil(totalToFetch / pageSize));

      let allRecords: PettyCashRecord[] = [];
      if (pagesCount === 1) {
        const res = await getPettyCashList({
          page: 1,
          limit: pageSize,
          search: searchQuery || undefined,
          status: statusFilter || undefined,
        });
        allRecords = res.data ?? [];
      } else {
        const pagePromises = [];
        for (let p = 1; p <= pagesCount; p++) {
          pagePromises.push(
            getPettyCashList({
              page: p,
              limit: pageSize,
              search: searchQuery || undefined,
              status: statusFilter || undefined,
            }),
          );
        }
        const responses = await Promise.all(pagePromises);
        allRecords = responses.flatMap((r) => r.data ?? []);
      }

      if (allRecords.length === 0 && requests.length > 0) {
        allRecords = requests;
      }

      await exportPettyCashToExcel(
        allRecords,
        isExecutive ? "Petty Cash Approval" : "Petty Cash Management",
        isExecutive ? "Petty_Cash_Approval" : "Petty_Cash_Management",
      );
      toast.success(
        `Exported ${allRecords.length} petty cash records to Excel`,
      );
    } catch (err: unknown) {
      console.error("Export error:", err);
      const message =
        err instanceof Error ? err.message : "Failed to export petty cash records";
      toast.error(message);
    } finally {
      setExporting(false);
    }
  };

  const getStatusColor = (status: string) => {
    const colors: Record<string, string> = {
      PENDING: "bg-amber-50 text-amber-700 border-amber-200",
      APPROVED: "bg-emerald-50 text-emerald-700 border-emerald-200",
      REJECTED: "bg-red-50 text-red-700 border-red-200",
      ISSUED: "bg-blue-50 text-blue-700 border-blue-200",
      SETTLED: "bg-slate-50 text-slate-700 border-slate-200",
      OVERDUE: "bg-rose-50 text-rose-700 border-rose-200",
    };
    return colors[status] || "bg-gray-50 text-gray-700";
  };

  const getStatusIcon = (status: string) => {
    switch (status) {
      case "PENDING":
        return <Clock className="w-4 h-4" />;
      case "APPROVED":
      case "ISSUED":
      case "SETTLED":
        return <CheckCircle className="w-4 h-4" />;
      case "REJECTED":
      case "OVERDUE":
        return <AlertCircle className="w-4 h-4" />;
      default:
        return null;
    }
  };

  const formatDate = (dateStr: string) => {
    return new Date(dateStr).toLocaleDateString("en-US", {
      month: "short",
      day: "numeric",
      year: "numeric",
    });
  };

  const formatAmount = (val: number | string) => {
    return Number(val).toLocaleString("en-US", {
      minimumFractionDigits: 2,
      maximumFractionDigits: 2,
    });
  };

  return (
    <div className="bg-white rounded-2xl shadow-lg border border-gray-100 p-6">
      <div className="flex flex-col sm:flex-row justify-between items-start sm:items-center mb-6 gap-4">
        <div>
          <h2 className="text-2xl font-bold text-gray-900">
            {isExecutive ? "Petty Cash Approval" : "Petty Cash Management"}
          </h2>
          <p className="text-gray-600 mt-1">
            {isExecutive
              ? "Review and approve petty cash requests"
              : "Track and manage all petty cash transactions"}
          </p>
        </div>
        <div className="flex items-center gap-2">
          <button
            onClick={handleRefresh}
            disabled={loading || refreshing}
            className="inline-flex items-center gap-2 px-4 py-2 text-sm font-medium text-slate-700 bg-slate-100 hover:bg-slate-200 rounded-lg border border-slate-200 transition-colors disabled:opacity-60 disabled:cursor-not-allowed"
          >
            <RefreshCw
              className={`h-4 w-4 ${refreshing ? "animate-spin" : ""}`}
            />
            {refreshing ? "Refreshing..." : "Refresh"}
          </button>
          {!isExecutive && (
            <button
              type="button"
              onClick={handleExportExcel}
              disabled={loading || exporting}
              className="inline-flex items-center justify-center gap-2 px-4 py-2 rounded-lg border border-green-300 bg-green-50 text-sm font-medium text-green-700 shadow-sm hover:bg-green-100 transition-colors duration-200 shrink-0 disabled:opacity-50 cursor-pointer"
            >
              <Download
                className={`h-4 w-4 ${exporting ? "animate-spin" : ""}`}
              />
              {exporting ? "Exporting..." : "Export Excel"}
            </button>
          )}
        </div>
      </div>

      {/* Filters */}
      <div className="flex flex-col sm:flex-row gap-4 mb-6">
        <form onSubmit={handleSearch} className="flex gap-2 flex-1 max-w-md">
          <div className="relative flex-1">
            <Search className="absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-gray-400" />
            <input
              type="text"
              placeholder="Search by Ref No..."
              value={searchInput}
              onChange={(e) => setSearchInput(e.target.value)}
              className="w-full pl-9 pr-4 py-2 border border-gray-200 rounded-lg text-sm focus:ring-2 focus:ring-blue-100 focus:border-blue-400"
            />
          </div>
          <button
            type="submit"
            className="px-4 py-2 text-sm font-medium text-white bg-blue-600 hover:bg-blue-700 rounded-lg transition-colors"
          >
            Search
          </button>
          {searchQuery && (
            <button
              type="button"
              onClick={() => {
                setSearchInput("");
                setSearchQuery("");
                setPage(1);
              }}
              className="px-4 py-2 text-sm font-medium text-gray-600 hover:text-gray-800"
            >
              Clear
            </button>
          )}
        </form>
        <div className="flex items-center gap-2">
          <label className="text-sm font-medium text-gray-600">Status:</label>
          <select
            value={statusFilter}
            onChange={(e) => {
              setStatusFilter(e.target.value);
              setPage(1);
            }}
            className="px-3 py-2 border border-gray-200 rounded-lg text-sm focus:ring-2 focus:ring-blue-100 focus:border-blue-400 bg-white"
          >
            {STATUS_OPTIONS.map((opt) => (
              <option key={opt.value || "all"} value={opt.value}>
                {opt.label}
              </option>
            ))}
          </select>
        </div>
      </div>

      {/* Stats summary - global petty cash overview */}
      <div className="grid grid-cols-2 md:grid-cols-4 lg:grid-cols-6 gap-4 mb-8">
        <div className="bg-gradient-to-br from-blue-50 to-blue-100 rounded-xl p-4 border border-blue-100">
          <div className="flex items-center gap-2">
            <FileText className="h-5 w-5 text-blue-600" />
            <p className="text-sm text-blue-700 font-medium">Total Records</p>
          </div>
          <p className="text-2xl font-bold text-blue-900 mt-1">
            {stats?.total ?? "—"}
          </p>
          <p className="text-xs text-blue-600 mt-1">All petty cash</p>
        </div>
        <div className="bg-gradient-to-br from-amber-50 to-amber-100 rounded-xl p-4 border border-amber-100">
          <div className="flex items-center gap-2">
            <Clock className="h-5 w-5 text-amber-600" />
            <p className="text-sm text-amber-700 font-medium">Pending</p>
          </div>
          <p className="text-2xl font-bold text-amber-900 mt-1">
            {stats?.byStatus?.PENDING?.count ?? "—"}
          </p>
          <p className="text-xs text-amber-600 mt-1">Awaiting approval</p>
        </div>
        <div className="bg-gradient-to-br from-blue-50 to-indigo-100 rounded-xl p-4 border border-blue-100">
          <div className="flex items-center gap-2">
            <CheckCircle className="h-5 w-5 text-blue-600" />
            <p className="text-sm text-blue-700 font-medium">Issued</p>
          </div>
          <p className="text-2xl font-bold text-blue-900 mt-1">
            {stats?.byStatus?.ISSUED?.count ?? "—"}
          </p>
          <p className="text-xs text-blue-600 mt-1">Cash issued</p>
        </div>
        <div className="bg-gradient-to-br from-slate-50 to-slate-100 rounded-xl p-4 border border-slate-100">
          <div className="flex items-center gap-2">
            <CheckCircle className="h-5 w-5 text-slate-600" />
            <p className="text-sm text-slate-700 font-medium">Settled</p>
          </div>
          <p className="text-2xl font-bold text-slate-900 mt-1">
            {stats?.byStatus?.SETTLED?.count ?? "—"}
          </p>
          <p className="text-xs text-slate-600 mt-1">Closed</p>
        </div>
        <div className="bg-gradient-to-br from-red-50 to-red-100 rounded-xl p-4 border border-red-100">
          <div className="flex items-center gap-2">
            <AlertCircle className="h-5 w-5 text-red-600" />
            <p className="text-sm text-red-700 font-medium">Rejected</p>
          </div>
          <p className="text-2xl font-bold text-red-900 mt-1">
            {stats?.byStatus?.REJECTED?.count ?? "—"}
          </p>
          <p className="text-xs text-red-600 mt-1">Declined</p>
        </div>
        <div className="bg-gradient-to-br from-emerald-50 to-emerald-100 rounded-xl p-4 border border-emerald-100 col-span-2 md:col-span-1">
          <div className="flex items-center gap-2">
            <Wallet className="h-5 w-5 text-emerald-600" />
            <p className="text-sm text-emerald-700 font-medium">Total (USD)</p>
          </div>
          <p className="text-2xl font-bold text-emerald-900 mt-1">
            $ {stats ? formatAmount(stats.totalAmountUsd) : "—"}
          </p>
          <p className="text-xs text-emerald-600 mt-1">All records</p>
        </div>
      </div>

      {/* Filtered results info */}
      {(searchQuery || statusFilter) && (
        <p className="text-sm text-slate-500 mb-2">
          Table shows{" "}
          <span className="font-medium">
            {(page - 1) * PAGE_SIZE + 1}–
            {Math.min(page * PAGE_SIZE, total)}
          </span>{" "}
          of {total} matching records
          {statusFilter &&
            ` (${STATUS_OPTIONS.find((o) => o.value === statusFilter)?.label})`}
        </p>
      )}

      {/* Table */}
      <div className="overflow-x-auto rounded-xl border border-gray-200">
        {loading ? (
          <div className="flex justify-center py-16">
            <Loader2 className="h-8 w-8 animate-spin text-gray-400" />
          </div>
        ) : requests.length === 0 ? (
          <div className="text-center py-16 text-gray-500">
            <Clock className="h-12 w-12 mx-auto mb-3 text-gray-300" />
            <p>No petty cash records found</p>
            {(searchQuery || statusFilter) && (
              <p className="text-sm mt-2">
                Try adjusting your filter or search
              </p>
            )}
          </div>
        ) : (
          <table className="w-full">
            <thead className="bg-gray-50/80 backdrop-blur-sm">
              <tr className="border-b border-gray-200">
                <th className="text-left py-4 px-6 text-sm font-semibold text-gray-700">
                  Ref No
                </th>
                <th className="text-left py-4 px-6 text-sm font-semibold text-gray-700">
                  Type
                </th>
                <th className="text-left py-4 px-6 text-sm font-semibold text-gray-700">
                  Batch No
                </th>
                <th className="text-left py-4 px-6 text-sm font-semibold text-gray-700">
                  Date
                </th>
                <th className="text-left py-4 px-6 text-sm font-semibold text-gray-700">
                  Amount (USD)
                </th>
                <th className="text-left py-4 px-6 text-sm font-semibold text-gray-700">
                  Status
                </th>
                <th className="text-left py-4 px-6 text-sm font-semibold text-gray-700">
                  Pending At
                </th>
                <th className="text-left py-4 px-6 text-sm font-semibold text-gray-700">
                  Actions
                </th>
              </tr>
            </thead>
            <tbody className="divide-y divide-gray-100">
              {requests.map((request) => (
                <tr
                  key={request.id}
                  className="hover:bg-gray-50/50 transition-colors group"
                >
                  <td className="py-4 px-6">
                    <div className="flex items-center">
                      <div className="w-2 h-2 rounded-full bg-blue-500 mr-3 group-hover:scale-125 transition-transform" />
                      <span className="font-medium text-gray-900">
                        {request.pettyCashRefNo}
                      </span>
                    </div>
                  </td>
                  <td className="py-4 px-6 text-gray-700">
                    {request.workOrderType}
                  </td>
                  <td className="py-4 px-6 text-gray-700 font-mono text-sm">
                    {request.rvBatch?.batchNo ?? request.hcuBatch?.batchNo ?? request.leBatch?.batchNo ?? "—"}
                  </td>
                  <td className="py-4 px-6 text-gray-600">
                    {formatDate(request.createdAt)}
                  </td>
                  <td className="py-4 px-6">
                    <span className="font-semibold text-gray-900">
                      {formatAmount(request.amountUsd ?? 0)}
                    </span>
                  </td>
                  <td className="py-4 px-6">
                    <div
                      className={`inline-flex items-center gap-2 px-3 py-1.5 rounded-full border text-sm font-medium ${getStatusColor(
                        request.status,
                      )}`}
                    >
                      {getStatusIcon(request.status)}
                      {request.status.replace(/_/g, " ")}
                    </div>
                  </td>
                  <td className="py-4 px-6">
                    <span className="text-sm text-gray-600">
                      {request.status === "PENDING"
                        ? getPendingApprovalStage(request.approvals)
                        : "—"}
                    </span>
                  </td>
                  <td className="py-4 px-6">
                    <Link
                      href={`${basePath}/${request.id}`}
                      className="inline-flex items-center gap-2 px-4 py-2 rounded-lg bg-blue-600 text-white text-sm font-medium hover:bg-blue-700 transition-colors shadow-sm"
                    >
                      View Details
                      <ArrowRight className="w-4 h-4" />
                    </Link>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        )}
      </div>

      {/* Pagination */}
      {total > 0 && (
        <div className="flex flex-col sm:flex-row justify-between items-center mt-6 pt-6 border-t border-gray-100 gap-4">
          <p className="text-sm text-gray-600">
            Showing{" "}
            <span className="font-semibold">
              {(page - 1) * PAGE_SIZE + 1}-{Math.min(page * PAGE_SIZE, total)}
            </span>{" "}
            of <span className="font-semibold">{total}</span> records
          </p>
          <div className="flex items-center gap-2">
            <button
              onClick={() => setPage((p) => Math.max(1, p - 1))}
              disabled={page <= 1}
              className="px-3 py-1.5 text-sm font-medium text-gray-700 bg-gray-100 hover:bg-gray-200 rounded-lg transition-colors disabled:opacity-50 disabled:cursor-not-allowed"
            >
              Previous
            </button>
            <span className="px-3 py-1.5 text-sm text-gray-600">
              Page {page} of {Math.max(1, totalPages)}
            </span>
            <button
              onClick={() => setPage((p) => Math.min(totalPages, p + 1))}
              disabled={page >= totalPages}
              className="px-3 py-1.5 text-sm font-medium text-gray-700 bg-gray-100 hover:bg-gray-200 rounded-lg transition-colors disabled:opacity-50 disabled:cursor-not-allowed"
            >
              Next
            </button>
          </div>
        </div>
      )}
    </div>
  );
}
