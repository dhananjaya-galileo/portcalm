"use client";

import { useCallback, useEffect, useState } from "react";
import { HrGuard } from "@/components/modules/hrbp/HrGuard";
import { Role } from "@/constants/roles";
import {
  getHrisPendingConfirmations,
  getHrisApprovedConfirmations,
  divisionApproveConfirmation,
  requestConfirmationCorrections,
} from "@/api/hris";
import { useAuthStore } from "@/store/auth/auth.store";
import {
  GraduationCap,
  CheckCircle,
  Loader2,
  Clock,
  ChevronRight,
  User,
  Star,
  X,
  Search,
} from "lucide-react";
import { Button } from "@/components/ui/button";
import { Tabs, TabsContent } from "@/components/ui/tabs";
import toast from "react-hot-toast";
import { ModalPortal } from "@/components/ui/modal-portal";
import { Input } from "@/components/ui/input";
import PaginationComponent from "@/components/modules/division-head/ui/PaginationComponent";

function ConfirmationsTable({
  data,
  loading,
  isDivisionHead,
  approvingId,
  requestingId,
  onApprove,
  onRequestCorrections,
  showApprove = false,
  pagination,
  onPageChange,
  onLimitChange,
}: {
  data: unknown[];
  loading: boolean;
  isDivisionHead: boolean;
  approvingId: string | null;
  requestingId: string | null;
  onApprove: (id: string) => void;
  onRequestCorrections?: (id: string) => void;
  showApprove?: boolean;
  pagination?: any;
  onPageChange: (page: number) => void;
  onLimitChange: (limit: number) => void;
}) {
  if (loading) {
    return (
      <div className="py-10 space-y-4 px-6">
        {[...Array(5)].map((_, i) => (
          <div
            key={i}
            className="h-16 rounded-xl bg-gray-100 animate-pulse"
            style={{ animationDelay: `${i * 100}ms` }}
          />
        ))}
      </div>
    );
  }
  if (data.length === 0) {
    return (
      <div className="flex-1 flex flex-col items-center justify-center py-24 text-center">
        <GraduationCap className="h-16 w-16 text-slate-300" />
        <p className="mt-4 text-lg font-medium text-slate-700">No confirmations yet</p>
        <p className="mt-2 text-sm text-slate-500">
          {showApprove
            ? "Probation confirmations awaiting your approval will appear here"
            : "Approved confirmations will appear here"}
        </p>
      </div>
    );
  }
  return (
  <div className="flex flex-col">
    <div className="flex-1 overflow-x-auto">
      <table className="w-full text-sm">
        <thead>
          <tr className="border-b border-slate-200 bg-slate-50/80">
            <th className="px-6 py-4 text-left text-xs font-semibold uppercase tracking-wider text-slate-600">
              Employee
            </th>
            <th className="px-6 py-4 text-left text-xs font-semibold uppercase tracking-wider text-slate-600">
              Rating
            </th>
            <th className="px-6 py-4 text-center text-xs font-semibold uppercase tracking-wider text-slate-600">
              Status
            </th>
            <th className="px-6 py-4 text-left text-xs font-semibold uppercase tracking-wider text-slate-600">
              Recommended
            </th>
            {showApprove && isDivisionHead && (
              <th className="px-6 py-4 text-right text-xs font-semibold uppercase tracking-wider text-slate-600 pr-6">
                Action
              </th>
            )}
          </tr>
        </thead>
        <tbody className="divide-y divide-slate-100">
          {data.map((item: any, i: number) => (
            <tr
              key={item?.id ?? i}
              className="transition-colors hover:bg-slate-50/60"
            >
              <td className="px-6 py-4">
                <div className="flex items-center gap-4">
                  <div className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl bg-gradient-to-br from-slate-100 to-slate-200/80">
                    <User className="h-5 w-5 text-slate-600" />
                  </div>
                  <div>
                    <p className="font-semibold text-slate-900">
                      {item?.employee?.fullName ?? item?.employeeId ?? "—"}
                    </p>
                    <p className="text-xs text-slate-500">
                      {item?.employee?.employeeNo}
                    </p>
                  </div>
                </div>
              </td>
              <td className="px-6 py-4">
                <p className="flex items-center gap-2 text-sm text-slate-700">
                  <Star className="h-3.5 w-3.5 text-amber-500 fill-amber-500" />
                  {item?.ratingSnapshot ?? "—"} / 5
                </p>
              </td>
              <td className="px-6 py-4 text-center">
                <span
                  className={`inline-flex rounded-full px-3 py-1 text-xs font-medium ${
                    item?.isDivisionApproved
                      ? "bg-emerald-100 text-emerald-800"
                      : item?.isDivisionRequestedCorrections
                      ? "bg-rose-100 text-rose-800"
                      : "bg-amber-100 text-amber-800"
                  }`}
                >
                  {item?.isDivisionApproved
                    ? "Approved"
                    : item?.isDivisionRequestedCorrections
                    ? "CORRECT"
                    : "Pending"}
                </span>
              </td>
              <td className="px-6 py-4 text-sm text-slate-700">
                {item?.recommendedStatus ?? "—"}
              </td>
              {showApprove && isDivisionHead && (
                <td className="px-6 py-4 text-right pr-6">
                  {!item?.isDivisionApproved && (
                    <div className="flex items-center justify-end gap-2">
                      <Button
                        size="sm"
                        variant="outline"
                        onClick={() => onRequestCorrections?.(item.id)}
                        disabled={requestingId === item.id}
                        className="gap-2 cursor-pointer border-slate-300 hover:bg-slate-50 text-rose-600 hover:text-rose-700"
                      >
                        {requestingId === item.id ? <Loader2 className="h-4 w-4 animate-spin" /> : "Correction"}
                      </Button>
                      <Button
                        size="sm"
                        variant="outline"
                        onClick={() => onApprove(item.id)}
                        disabled={approvingId === item.id}
                        className="gap-2 cursor-pointer border-slate-300 hover:bg-slate-50"
                      >
                        {approvingId === item.id ? (
                          <Loader2 className="h-4 w-4 animate-spin" />
                        ) : (
                          <>
                            <CheckCircle className="h-4 w-4 text-emerald-600" />
                            <span className="text-emerald-700">Approve</span>
                          </>
                        )}
                      </Button>
                    </div>
                  )}
                </td>
              )}
            </tr>
          ))}
        </tbody>
      </table>
    </div>

    {pagination && pagination.total > 0 && (
      <div className="border-t border-slate-100 bg-slate-50/30 px-4 py-4 sm:px-6">
        <PaginationComponent
          currentPage={pagination.page}
          totalPages={pagination.totalPages}
          itemsPerPage={pagination.limit}
          totalItems={pagination.total}
          onPageChange={onPageChange}
          onItemsPerPageChange={onLimitChange}
        />
      </div>
    )}
  </div>
);
}

export default function HrOpsConfirmationsPage() {
  const auth = useAuthStore((s) => s.auth);
  const [data, setData] = useState<unknown[]>([]);
  const [loading, setLoading] = useState(true);
  const [activeTab, setActiveTab] = useState<"pending" | "approved" | any>("pending");
  const [approvingId, setApprovingId] = useState<string | null>(null);
  const [requestingId, setRequestingId] = useState<string | null>(null);
  const [correctionsModalOpen, setCorrectionsModalOpen] = useState(false);
  const [correctionsTargetId, setCorrectionsTargetId] = useState<string | null>(null);
  const [correctionsComment, setCorrectionsComment] = useState("");

  // Stats counts
  const [pendingCount, setPendingCount] = useState(0);
  const [approvedCount, setApprovedCount] = useState(0);

  // Pagination & Search
  const [searchTerm, setSearchTerm] = useState("");
  const [currentPage, setCurrentPage] = useState(1);
  const [limit, setLimit] = useState(10);
  const [pagination, setPagination] = useState<any>(null);

  const isDivisionHead = auth?.user?.role === Role.DIVISION_HEAD;

  const fetchStats = useCallback(async () => {
    try {
      const [pRes, aRes] = await Promise.all([
        getHrisPendingConfirmations({ limit: 1 }),
        getHrisApprovedConfirmations({ limit: 1 })
      ]);
      setPendingCount(pRes.pagination?.total ?? (pRes.success ? pRes.data.length : 0));
      setApprovedCount(aRes.pagination?.total ?? (aRes.success ? aRes.data.length : 0));
    } catch (err) {
      console.error("Failed to fetch confirmation stats", err);
    }
  }, []);

  const fetchData = useCallback(async () => {
    setLoading(true);
    try {
      const params = {
        page: currentPage,
        limit,
        search: searchTerm.trim() || undefined
      };
      const res = activeTab === "pending"
        ? await getHrisPendingConfirmations(params)
        : await getHrisApprovedConfirmations(params);

      if (res?.success) {
        setData(res.data);
        setPagination(res.pagination);
      }
    } catch (err) {
      console.error(err);
      toast.error("Failed to load confirmations");
    } finally {
      setLoading(false);
    }
  }, [activeTab, currentPage, limit, searchTerm]);

  useEffect(() => {
    fetchData();
    fetchStats();
  }, [fetchData, fetchStats]);

  const handleApprove = async (confirmationId: string) => {
    setApprovingId(confirmationId);
    try {
      const res = await divisionApproveConfirmation(confirmationId);
      if (res?.success) {
        toast.success("Confirmation approved");
        fetchData();
        fetchStats();
      } else {
        toast.error(res?.message ?? "Failed to approve");
      }
    } catch (err: any) {
      toast.error(err?.message ?? "Failed to approve");
    } finally {
      setApprovingId(null);
    }
  };

  const openCorrectionsModal = (confirmationId: string) => {
    setCorrectionsTargetId(confirmationId);
    setCorrectionsComment("");
    setCorrectionsModalOpen(true);
  };

  const closeCorrectionsModal = () => {
    setCorrectionsModalOpen(false);
    setCorrectionsTargetId(null);
    setCorrectionsComment("");
  };

  const handleRequestCorrections = async () => {
    if (!correctionsTargetId) return;
    setRequestingId(correctionsTargetId);
    try {
      const res = await requestConfirmationCorrections(
        correctionsTargetId,
        correctionsComment,
      );
      if (res?.success) {
        toast.success("Corrections requested");
        fetchData();
        fetchStats();
      } else {
        toast.error(res?.message ?? "Failed to request corrections");
      }
    } catch (err: any) {
      toast.error(err?.message ?? "Failed to request corrections");
    } finally {
      setRequestingId(null);
      closeCorrectionsModal();
    }
  };

  return (
    <HrGuard allowedRoles={[Role.HR_OPS, Role.DIVISION_HEAD]}>
      <div className="min-h-screen bg-[#FDFDFF] p-6 space-y-6">
        {/* Header */}
        <div className="mb-6 flex flex-col md:flex-row md:items-end md:justify-between gap-4">
          <div>
            <h1 className="text-3xl font-bold text-gray-900">Probation Confirmations</h1>
            <p className="text-gray-600 mt-2 text-sm">Review and authorize probation completion records for your division.</p>
          </div>
          <div className="relative w-full md:w-[320px] group">
            <Search className="absolute left-4 top-1/2 -translate-y-1/2 h-4 w-4 text-slate-300 group-focus-within:text-emerald-500 transition-colors" />
            <Input
              placeholder="Search employee or No..."
              className="pl-11 pr-4 h-11 text-xs border-slate-200 bg-white rounded-2xl focus-visible:ring-offset-0 focus-visible:ring-2 focus-visible:ring-emerald-500/20 transition-all shadow-sm font-medium"
              value={searchTerm}
              onChange={e => {
                setSearchTerm(e.target.value);
                setCurrentPage(1);
              }}
            />
          </div>
        </div>

        {/* Summary stats */}
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
          <button
            type="button"
            onClick={() => { setActiveTab("pending"); setCurrentPage(1); }}
            className={`relative group overflow-hidden rounded-3xl border p-5 text-left transition-all duration-300 ${activeTab === "pending"
                ? "border-emerald-100 bg-emerald-50/30 shadow-xl shadow-emerald-100/20"
                : "border-slate-100 bg-white hover:border-emerald-100"
              }`}
          >
            <div className="relative flex items-center justify-between">
              <div className="flex items-center gap-4">
                <div className={`w-12 h-12 rounded-2xl flex items-center justify-center shadow-lg transition-transform group-hover:scale-105 ${activeTab === 'pending' ? 'bg-amber-500 text-white' : 'bg-slate-50 text-slate-400'}`}>
                  <Clock className="h-6 w-6" />
                </div>
                <div>
                  <p className="text-[10px] font-bold text-slate-400 uppercase tracking-widest leading-none mb-1">
                    Pending approval
                  </p>
                  <p className="text-2xl font-bold text-slate-900">
                    {pendingCount}
                  </p>
                </div>
              </div>
              <ChevronRight className={`h-5 w-5 transition-transform ${activeTab === 'pending' ? 'text-amber-500 rotate-90' : 'text-slate-300'}`} />
            </div>
          </button>

          <button
            type="button"
            onClick={() => { setActiveTab("approved"); setCurrentPage(1); }}
            className={`relative group overflow-hidden rounded-3xl border p-5 text-left transition-all duration-300 ${activeTab === "approved"
                ? "border-emerald-100 bg-emerald-50/30 shadow-xl shadow-emerald-100/20"
                : "border-slate-100 bg-white hover:border-emerald-100"
              }`}
          >
            <div className="relative flex items-center justify-between">
              <div className="flex items-center gap-4">
                <div className={`w-12 h-12 rounded-2xl flex items-center justify-center shadow-lg transition-transform group-hover:scale-105 ${activeTab === 'approved' ? 'bg-emerald-600 text-white' : 'bg-slate-50 text-slate-400'}`}>
                  <CheckCircle className="h-6 w-6" />
                </div>
                <div>
                  <p className="text-[10px] font-bold text-slate-400 uppercase tracking-widest leading-none mb-1">
                    Confirmed
                  </p>
                  <p className="text-2xl font-bold text-slate-900">
                    {approvedCount}
                  </p>
                </div>
              </div>
              <ChevronRight className={`h-5 w-5 transition-transform ${activeTab === 'approved' ? 'text-emerald-600 rotate-90' : 'text-slate-300'}`} />
            </div>
          </button>
        </div>

        {/* Main content table */}
        <div className="overflow-hidden rounded-2xl border border-slate-200/80 bg-white shadow-sm flex flex-col">
          <ConfirmationsTable
            data={data}
            loading={loading}
            isDivisionHead={isDivisionHead}
            approvingId={approvingId}
            requestingId={requestingId}
            onApprove={handleApprove}
            onRequestCorrections={openCorrectionsModal}
            showApprove={activeTab === "pending"}
            pagination={pagination}
            onPageChange={setCurrentPage}
            onLimitChange={setLimit}
          />
        </div>

        {correctionsModalOpen && (
          <ModalPortal>
            <div
              className="fixed inset-0 bg-slate-900/40 backdrop-blur-sm z-40 animate-in fade-in duration-300"
              onClick={closeCorrectionsModal}
            />
            <div className="fixed inset-0 flex items-center justify-center p-4 z-50 pointer-events-none">
              <div className="bg-white rounded-[32px] shadow-2xl w-full max-w-sm overflow-hidden animate-in fade-in zoom-in slide-in-from-bottom-4 duration-300 pointer-events-auto border-0">
                <div className="bg-rose-500 h-1.5 w-full" />
                <div className="p-6 space-y-5">
                  <div className="flex items-center justify-between">
                    <div className="flex items-center gap-3">
                      <div className="p-2.5 bg-rose-50 rounded-2xl">
                        <Clock className="h-5 w-5 text-rose-600" />
                      </div>
                      <h2 className="text-lg font-bold text-slate-900 tracking-tight">
                        Correction Required
                      </h2>
                    </div>
                    <button
                      onClick={closeCorrectionsModal}
                      className="p-1 text-slate-400 hover:bg-slate-50 rounded-lg transition-colors"
                    >
                      <X className="h-4 w-4" />
                    </button>
                  </div>

                  <div className="space-y-4">
                    <div className="bg-slate-50/80 rounded-2xl p-4 border border-slate-100 text-xs text-slate-600 font-medium leading-relaxed">
                      Specify the reasons or required adjustments for this probation record. The supervisor will be notified to revise and resubmit.
                    </div>

                    <div>
                      <textarea
                        value={correctionsComment}
                        onChange={(e) => setCorrectionsComment(e.target.value)}
                        rows={4}
                        className="w-full px-4 py-3 text-sm border border-slate-200 rounded-2xl focus:ring-2 focus:ring-rose-500/20 focus:border-rose-500 transition-all resize-none font-medium placeholder:text-slate-300"
                        placeholder="e.g. Please verify the attendance percentage..."
                      />
                    </div>
                  </div>

                  <div className="flex flex-col sm:flex-row gap-2 pt-2 text-[10px] font-bold uppercase tracking-widest h-11">
                    <button
                      onClick={closeCorrectionsModal}
                      className="flex-1 px-4 rounded-xl text-slate-500 hover:bg-slate-50 transition-all"
                    >
                      Cancel
                    </button>
                    <button
                      onClick={handleRequestCorrections}
                      disabled={!correctionsTargetId || requestingId === correctionsTargetId}
                      className="flex-1 px-6 rounded-xl text-white bg-rose-600 hover:bg-rose-700 shadow-lg shadow-rose-100 transition-all disabled:opacity-50 disabled:scale-95 flex items-center justify-center gap-2"
                    >
                      {requestingId === correctionsTargetId ? (
                        <Loader2 className="h-4 w-4 animate-spin" />
                      ) : (
                        "Send Request"
                      )}
                    </button>
                  </div>
                </div>
              </div>
            </div>
          </ModalPortal>
        )}
      </div>
    </HrGuard>
  );
}
