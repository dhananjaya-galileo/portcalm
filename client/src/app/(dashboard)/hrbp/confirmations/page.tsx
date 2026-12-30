"use client";

import { Suspense, useCallback, useEffect, useState } from "react";
import { HrGuard } from "@/components/modules/hrbp/HrGuard";
import { StatsCardBanner } from "@/components/common/useStatsCardFilter";
import { useHrbpApprovalsStatsCard } from "@/components/modules/hrbp/useHrbpApprovalsStatsCard";
import { HRIS_EMPLOYEE_APPROVAL_ROLES } from "@/config/hr-role.config";
import { Role } from "@/constants/roles";
import {
  getHrisPendingConfirmations,
  getHrisApprovedConfirmations,
  divisionApproveConfirmation,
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
  Search,
} from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Tabs, TabsContent } from "@/components/ui/tabs";
import PaginationComponent from "@/components/modules/division-head/ui/PaginationComponent";
import toast from "react-hot-toast";

function ConfirmationsTable({
  data,
  loading,
  isHrApprovalRole,
  approvingId,
  onApprove,
  showApprove = false,
}: {
  data: unknown[];
  loading: boolean;
  isHrApprovalRole: boolean;
  approvingId: string | null;
  onApprove: (id: string) => void;
  showApprove?: boolean;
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
      <div className="py-8 px-6 text-center">
        <div className="mx-auto w-14 h-14 rounded-2xl bg-gray-100 flex items-center justify-center mb-4">
          <GraduationCap className="h-7 w-7 text-gray-400" />
        </div>
        <p className="text-gray-600 font-medium">No confirmations yet</p>
        <p className="text-sm text-gray-500 mt-1">
          {showApprove
            ? "Probation confirmations awaiting your approval will appear here"
            : "Approved confirmations will appear here"}
        </p>
      </div>
    );
  }
  return (
    <div className="overflow-x-auto -mx-1">
      <table className="w-full text-sm">
        <thead>
          <tr className="text-left">
            <th className="px-5 py-3.5 text-xs font-semibold text-gray-500 uppercase tracking-wider">
              Employee
            </th>
            <th className="px-5 py-3.5 text-xs font-semibold text-gray-500 uppercase tracking-wider">
              Rating
            </th>
            <th className="px-5 py-3.5 text-xs font-semibold text-gray-500 uppercase tracking-wider">
              Status
            </th>
            <th className="px-5 py-3.5 text-xs font-semibold text-gray-500 uppercase tracking-wider">
              Recommended
            </th>
            {showApprove && isHrApprovalRole && (
              <th className="px-5 py-3.5 text-right text-xs font-semibold text-gray-500 uppercase tracking-wider">
                Action
              </th>
            )}
          </tr>
        </thead>
        <tbody className="divide-y divide-gray-100">
          {data.map((item: any, i: number) => (
            <tr
              key={item?.id ?? i}
              className="group hover:bg-gray-50/80 transition-colors"
            >
              <td className="px-5 py-4">
                <div className="flex items-center gap-3">
                  <div className="w-9 h-9 rounded-lg bg-gradient-to-br from-emerald-100 to-teal-100 flex items-center justify-center shrink-0">
                    <User className="h-4 w-4 text-emerald-600" />
                  </div>
                  <span className="font-medium text-gray-900">
                    {item?.employee?.fullName ?? item?.employeeId ?? "—"}
                  </span>
                </div>
              </td>
              <td className="px-5 py-4">
                <span className="inline-flex items-center gap-1.5 text-gray-700">
                  <Star className="h-4 w-4 text-amber-500 fill-amber-500" />
                  {item?.ratingSnapshot ?? "—"}
                </span>
              </td>
              <td className="px-5 py-4">
                <span
                  className={`inline-flex items-center px-2.5 py-1 rounded-full text-xs font-medium ${item?.isDivisionApproved
                      ? "bg-emerald-50 text-emerald-700 border border-emerald-100"
                      : "bg-amber-50 text-amber-700 border border-amber-100"
                    }`}
                >
                  {item?.isDivisionApproved ? "Approved" : "Pending"}
                </span>
              </td>
              <td className="px-5 py-4 text-gray-600">
                {item?.recommendedStatus ?? "—"}
              </td>
              {showApprove && isHrApprovalRole && (
                <td className="px-5 py-4 text-right">
                  {!item?.isDivisionApproved && (
                    <Button
                      size="sm"
                      onClick={() => onApprove(item.id)}
                      disabled={approvingId === item.id}
                      className="gap-2 bg-gradient-to-r from-emerald-600 to-green-600 hover:from-emerald-700 hover:to-green-700 text-white shadow-sm border-0"
                    >
                      {approvingId === item.id ? (
                        <Loader2 className="h-4 w-4 animate-spin" />
                      ) : (
                        <>
                          <CheckCircle className="h-4 w-4" />
                          Approve
                        </>
                      )}
                    </Button>
                  )}
                </td>
              )}
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}

function HrManagerConfirmationsPageContent() {
  const { statsCardOn, statsCardParams, statsCardLabel, clearStatsCard } =
    useHrbpApprovalsStatsCard();
  const auth = useAuthStore((s) => s.auth);
  const [pendingData, setPendingData] = useState<unknown[]>([]);
  const [approvedData, setApprovedData] = useState<unknown[]>([]);
  const [pendingLoading, setPendingLoading] = useState(true);
  const [approvedLoading, setApprovedLoading] = useState(false);
  const [activeTab, setActiveTab] = useState("pending");
  const [approvingId, setApprovingId] = useState<string | null>(null);

  const [search, setSearch] = useState("");
  const [pendingPage, setPendingPage] = useState(1);
  const [approvedPage, setApprovedPage] = useState(1);
  const [limit, setLimit] = useState(10);
  const [pendingTotal, setPendingTotal] = useState(0);
  const [approvedTotal, setApprovedTotal] = useState(0);
  const [pendingTotalPages, setPendingTotalPages] = useState(1);
  const [approvedTotalPages, setApprovedTotalPages] = useState(1);

  const isHrApprovalRole =
    auth?.user?.role === Role.HRBP ||
    auth?.user?.role === Role.HRBP_HEAD ||
    auth?.user?.role === Role.HR_MANAGER ||
    auth?.user?.role === Role.HR_OPS;

  const fetchPending = useCallback(async (page: number) => {
    setPendingLoading(true);
    try {
      const res = await getHrisPendingConfirmations({
        ...statsCardParams,
        page,
        limit,
        search: search.trim() || undefined,
      });
      if (res?.success && res?.data) {
        setPendingData(Array.isArray(res.data) ? res.data : []);
        setPendingTotal(res.pagination?.total ?? res.data.length);
        setPendingTotalPages(res.pagination?.totalPages ?? 1);
      } else if (Array.isArray(res)) {
        setPendingData(res);
        setPendingTotal(res.length);
      } else {
        setPendingData([]);
        setPendingTotal(0);
      }
    } catch (err) {
      console.error(err);
      setPendingData([]);
    } finally {
      setPendingLoading(false);
    }
  }, [limit, search, statsCardParams]);

  const fetchApproved = useCallback(async (page: number) => {
    setApprovedLoading(true);
    try {
      const res = await getHrisApprovedConfirmations({
        page,
        limit,
        search: search.trim() || undefined,
      });
      if (res?.success && res?.data) {
        setApprovedData(Array.isArray(res.data) ? res.data : []);
        setApprovedTotal(res.pagination?.total ?? res.data.length);
        setApprovedTotalPages(res.pagination?.totalPages ?? 1);
      } else if (Array.isArray(res)) {
        setApprovedData(res);
        setApprovedTotal(res.length);
      } else {
        setApprovedData([]);
        setApprovedTotal(0);
      }
    } catch (err) {
      console.error(err);
      setApprovedData([]);
    } finally {
      setApprovedLoading(false);
    }
  }, [limit, search]);

  useEffect(() => {
    setPendingPage(1);
    setApprovedPage(1);
  }, [search, limit]);

  useEffect(() => {
    fetchPending(pendingPage);
  }, [fetchPending, pendingPage]);

  useEffect(() => {
    fetchApproved(approvedPage);
  }, [fetchApproved, approvedPage]);

  const handleApprove = async (confirmationId: string) => {
    setApprovingId(confirmationId);
    try {
      const res = await divisionApproveConfirmation(confirmationId);
      if (res?.success) {
        toast.success("Confirmation approved");
        fetchPending(pendingPage);
        if (activeTab === "approved") fetchApproved(approvedPage);
      } else {
        toast.error(res?.message ?? "Failed to approve");
      }
    } catch (err: any) {
      toast.error(err?.message ?? "Failed to approve");
    } finally {
      setApprovingId(null);
    }
  };

  return (
    <HrGuard allowedRoles={HRIS_EMPLOYEE_APPROVAL_ROLES}>
      <div className="min-h-screen bg-gradient-to-b from-gray-50 to-white">
        {statsCardOn && (
          <div className="px-6 pt-4"><StatsCardBanner label={statsCardLabel} onClear={clearStatsCard} /></div>
        )}
        {/* Header */}
        <div className="px-6 py-6 border-b border-gray-100 bg-white/80 backdrop-blur-sm">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
            <div className="mb-6">
              <h1 className="text-3xl font-bold text-gray-900">Probation Confirmations</h1>
              <p className="text-gray-600 mt-2 text-sm">
                Review and approve probation confirmations for your division
              </p>
            </div>

            <div className="relative max-w-sm w-full">
              <Search className="absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-gray-400" />
              <Input
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                placeholder="Search employee name or ID..."
                className="pl-9 h-10 bg-white border-gray-200"
              />
            </div>
          </div>
        </div>

        <div className="p-6 space-y-6">
          {/* Summary stats */}
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <button
              type="button"
              onClick={() => setActiveTab("pending")}
              className={`relative group overflow-hidden rounded-2xl border p-5 text-left transition-all duration-300 hover:scale-[1.01] hover:shadow-lg ${activeTab === "pending"
                  ? "border-amber-300 bg-gradient-to-br from-amber-50 to-orange-50 shadow-md"
                  : "border-gray-200 bg-white hover:border-amber-200"
                }`}
            >
              <div className="absolute inset-0 bg-gradient-to-br from-amber-500/5 to-orange-500/5 opacity-0 group-hover:opacity-100 transition-opacity" />
              <div className="relative flex items-center justify-between">
                <div className="flex items-center gap-4">
                  <div className="w-12 h-12 rounded-xl bg-gradient-to-br from-amber-500 to-orange-600 flex items-center justify-center shadow-lg">
                    <Clock className="h-6 w-6 text-white" />
                  </div>
                  <div>
                    <p className="text-sm font-medium text-gray-500">
                      Pending approval
                    </p>
                    <p className="text-2xl font-bold text-gray-900">
                      {pendingTotal}
                    </p>
                  </div>
                </div>
                <ChevronRight className="h-5 w-5 text-gray-400 group-hover:text-amber-600 transition-colors" />
              </div>
            </button>
            <button
              type="button"
              onClick={() => setActiveTab("approved")}
              className={`relative group overflow-hidden rounded-2xl border p-5 text-left transition-all duration-300 hover:scale-[1.01] hover:shadow-lg ${activeTab === "approved"
                  ? "border-emerald-300 bg-gradient-to-br from-emerald-50 to-green-50 shadow-md"
                  : "border-gray-200 bg-white hover:border-emerald-200"
                }`}
            >
              <div className="absolute inset-0 bg-gradient-to-br from-emerald-500/5 to-green-500/5 opacity-0 group-hover:opacity-100 transition-opacity" />
              <div className="relative flex items-center justify-between">
                <div className="flex items-center gap-4">
                  <div className="w-12 h-12 rounded-xl bg-gradient-to-br from-emerald-500 to-green-600 flex items-center justify-center shadow-lg">
                    <CheckCircle className="h-6 w-6 text-white" />
                  </div>
                  <div>
                    <p className="text-sm font-medium text-gray-500">
                      Approved
                    </p>
                    <p className="text-2xl font-bold text-gray-900">
                      {approvedTotal}
                    </p>
                  </div>
                </div>
                <ChevronRight className="h-5 w-5 text-gray-400 group-hover:text-emerald-600 transition-colors" />
              </div>
            </button>
          </div>

          {/* Main content card - cards above are the tab switchers */}
          <div className="bg-white rounded-2xl border border-gray-200 shadow-sm overflow-hidden">
            <Tabs value={activeTab} onValueChange={setActiveTab}>
              <TabsContent value="pending" className="mt-0 p-0 flex-1 flex flex-col">
                <ConfirmationsTable
                  data={pendingData}
                  loading={pendingLoading}
                  isHrApprovalRole={isHrApprovalRole}
                  approvingId={approvingId}
                  onApprove={handleApprove}
                  showApprove
                />
                {pendingTotal > 0 && (
                  <div className="p-4 border-t border-gray-100">
                    <PaginationComponent
                      currentPage={pendingPage}
                      totalPages={pendingTotalPages}
                      itemsPerPage={limit}
                      totalItems={pendingTotal}
                      onPageChange={setPendingPage}
                      onItemsPerPageChange={(v) => {
                        setLimit(v);
                        setPendingPage(1);
                      }}
                    />
                  </div>
                )}
              </TabsContent>
              <TabsContent value="approved" className="mt-0 p-0 flex-1 flex flex-col">
                <ConfirmationsTable
                  data={approvedData}
                  loading={approvedLoading}
                  isHrApprovalRole={isHrApprovalRole}
                  approvingId={approvingId}
                  onApprove={handleApprove}
                  showApprove={false}
                />
                {approvedTotal > 0 && (
                  <div className="p-4 border-t border-gray-100">
                    <PaginationComponent
                      currentPage={approvedPage}
                      totalPages={approvedTotalPages}
                      itemsPerPage={limit}
                      totalItems={approvedTotal}
                      onPageChange={setApprovedPage}
                      onItemsPerPageChange={(v) => {
                        setLimit(v);
                        setApprovedPage(1);
                      }}
                    />
                  </div>
                )}
              </TabsContent>
            </Tabs>
          </div>
        </div>
      </div>
    </HrGuard>
  );
}

export default function HrManagerConfirmationsPage() {
  return (
    <Suspense fallback={null}>
      <HrManagerConfirmationsPageContent />
    </Suspense>
  );
}
