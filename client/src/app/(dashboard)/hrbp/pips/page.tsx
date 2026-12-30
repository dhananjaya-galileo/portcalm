"use client";

import { Suspense, useCallback, useEffect, useState } from "react";
import { HrGuard } from "@/components/modules/hrbp/HrGuard";
import { StatsCardBanner } from "@/components/common/useStatsCardFilter";
import { useHrbpApprovalsStatsCard } from "@/components/modules/hrbp/useHrbpApprovalsStatsCard";
import { HRIS_EMPLOYEE_APPROVAL_ROLES } from "@/config/hr-role.config";
import { Role } from "@/constants/roles";
import {
  getHrisPendingPips,
  getHrisApprovedPips,
  divisionApprovePip,
} from "@/api/hris";
import { useAuthStore } from "@/store/auth/auth.store";
import { ClipboardClock, CheckCircle, Loader2, Search } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import PaginationComponent from "@/components/modules/division-head/ui/PaginationComponent";
import toast from "react-hot-toast";

// Define interface for PIP data
interface PipData {
  id: string;
  employeeId?: string;
  employee?: {
    fullName?: string;
  };
  reason?: string;
  durationDays?: number;
  status?: string;
  isDivisionApproved?: boolean;
  divisionApprovedAt?: string;
  divisionComment?: string;
}

function PipsTable({
  data,
  loading,
  isHrApprovalRole,
  approvingId,
  onApprove,
  showApprove = false,
}: {
  data: PipData[];
  loading: boolean;
  isHrApprovalRole: boolean;
  approvingId: string | null;
  onApprove: (id: string) => void;
  showApprove?: boolean;
}) {
  if (loading) {
    return (
      <div className="flex items-center justify-center py-8">
        <Loader2 className="h-8 w-8 animate-spin text-violet-600" />
      </div>
    );
  }

  if (data.length === 0) {
    return (
      <div className="py-8 text-center">
        <p className="text-gray-500">No PIPs found</p>
      </div>
    );
  }

  return (
    <div className="overflow-x-auto">
      <table className="w-full text-sm">
        <thead className="bg-gray-50 text-gray-600">
          <tr>
            <th className="px-5 py-3 text-left font-medium">Employee</th>
            <th className="px-5 py-3 text-left font-medium">Reason</th>
            <th className="px-5 py-3 text-left font-medium">Duration</th>
            <th className="px-5 py-3 text-left font-medium">Status</th>
            {showApprove && isHrApprovalRole && (
              <th className="px-5 py-3 text-right font-medium">Action</th>
            )}
          </tr>
        </thead>
        <tbody className="divide-y divide-gray-200">
          {data.map((item: PipData, i: number) => (
            <tr
              key={item?.id ?? i}
              className="hover:bg-gray-50 transition-colors"
            >
              <td className="px-5 py-4 text-gray-900 font-medium">
                {item?.employee?.fullName ?? item?.employeeId ?? "—"}
              </td>
              <td className="px-5 py-4 text-gray-700 max-w-xs">
                <div className="line-clamp-2">{item?.reason ?? "—"}</div>
              </td>
              <td className="px-5 py-4 text-gray-700">
                {item?.durationDays ? `${item.durationDays} days` : "—"}
              </td>
              <td className="px-5 py-4">
                <span
                  className={`inline-flex items-center px-2.5 py-1 rounded-full text-xs font-medium ${item?.isDivisionApproved
                      ? "bg-green-100 text-green-800 border border-green-200"
                      : "bg-yellow-100 text-yellow-800 border border-yellow-200"
                    }`}
                >
                  {item?.isDivisionApproved
                    ? "Approved"
                    : (item?.status ?? "Pending")}
                </span>
              </td>
              {showApprove && isHrApprovalRole && (
                <td className="px-5 py-4 text-right">
                  {!item?.isDivisionApproved && (
                    <Button
                      size="sm"
                      variant="outline"
                      onClick={() => onApprove(item.id)}
                      disabled={approvingId === item.id}
                      className="border-violet-200 text-violet-700 hover:bg-violet-50 hover:border-violet-300"
                    >
                      {approvingId === item.id ? (
                        <Loader2 className="h-4 w-4 animate-spin" />
                      ) : (
                        <>
                          <CheckCircle className="h-4 w-4 mr-1" />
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

function HrManagerPipsPageContent() {
  const { statsCardOn, statsCardParams, statsCardLabel, clearStatsCard } =
    useHrbpApprovalsStatsCard();
  const auth = useAuthStore((s) => s.auth);
  const [pendingData, setPendingData] = useState<PipData[]>([]);
  const [approvedData, setApprovedData] = useState<PipData[]>([]);
  const [pendingLoading, setPendingLoading] = useState(true);
  const [approvedLoading, setApprovedLoading] = useState(false);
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
  const [activeTab, setActiveTab] = useState(isHrApprovalRole ? "approved" : "pending");

  const fetchPending = useCallback(async (page: number) => {
    setPendingLoading(true);
    try {
      const res = await getHrisPendingPips({
        ...statsCardParams,
        page,
        limit,
        search: search.trim() || undefined,
      });
      if (res?.success && res?.data) {
        setPendingData(Array.isArray(res.data) ? (res.data as PipData[]) : []);
        setPendingTotal(res.pagination?.total ?? res.data.length);
        setPendingTotalPages(res.pagination?.totalPages ?? 1);
      } else {
        setPendingData([]);
        setPendingTotal(0);
      }
    } catch (err) {
      console.error("Error fetching pending PIPs:", err);
      toast.error("Failed to load pending PIPs");
      setPendingData([]);
    } finally {
      setPendingLoading(false);
    }
  }, [limit, search, statsCardParams]);

  const fetchApproved = useCallback(async (page: number) => {
    setApprovedLoading(true);
    try {
      const res = await getHrisApprovedPips({
        page,
        limit,
        search: search.trim() || undefined,
      });
      if (res?.success && res?.data) {
        setApprovedData(Array.isArray(res.data) ? (res.data as PipData[]) : []);
        setApprovedTotal(res.pagination?.total ?? res.data.length);
        setApprovedTotalPages(res.pagination?.totalPages ?? 1);
      } else {
        setApprovedData([]);
        setApprovedTotal(0);
      }
    } catch (err) {
      console.error("Error fetching approved PIPs:", err);
      toast.error("Failed to load approved PIPs");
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
    if (activeTab === "approved") {
      fetchApproved(approvedPage);
    }
  }, [activeTab, fetchApproved, approvedPage]);

  const handleApprove = async (pipId: string) => {
    setApprovingId(pipId);
    try {
      const res = await divisionApprovePip(pipId);
      if (res?.success) {
        toast.success("PIP approved successfully");
        await fetchPending(pendingPage);
        if (activeTab === "approved") {
          await fetchApproved(approvedPage);
        }
      } else {
        toast.error(res?.message ?? "Failed to approve PIP");
      }
    } catch (err: any) {
      console.error("Approval error:", err);
      toast.error(err?.message ?? "Failed to approve PIP");
    } finally {
      setApprovingId(null);
    }
  };

  return (
    <HrGuard allowedRoles={HRIS_EMPLOYEE_APPROVAL_ROLES}>
      <div className="min-h-screen bg-gray-50 p-6 space-y-6">
        {statsCardOn && (
          <StatsCardBanner label={statsCardLabel} onClear={clearStatsCard} />
        )}
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
          <div>
            <span className="inline-flex items-center gap-2 px-3 py-1 rounded-full bg-violet-50 text-violet-700 text-xs font-medium border border-violet-100 mb-2">
              <ClipboardClock className="h-3 w-3" />
              {auth?.user?.role === Role.HRBP_HEAD
                ? "HRBP Head"
                : auth?.user?.role === Role.HRBP
                  ? "HRBP"
                  : "HR Manager"}
            </span>
            <h1 className="text-2xl font-bold text-gray-900">
              Performance Improvement Plans
            </h1>
            <p className="text-sm text-gray-600 mt-1">
              PIPs pending division head approval and approved history.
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

        <div className="bg-white border border-gray-200 rounded-2xl shadow-sm overflow-hidden flex flex-col">
          <Tabs value={activeTab} onValueChange={setActiveTab} className="flex-1 flex flex-col">
            <TabsList className="border-b border-gray-200 mx-4 mt-2">
              {!isHrApprovalRole && (
                <TabsTrigger value="pending" className="relative">
                  Pending
                  {pendingTotal > 0 && (
                    <span className="ml-2 bg-violet-100 text-violet-700 px-2 py-0.5 rounded-full text-xs">
                      {pendingTotal}
                    </span>
                  )}
                </TabsTrigger>
              )}
              <TabsTrigger value="approved">
                Approved
                {approvedTotal > 0 && (
                  <span className="ml-2 bg-green-100 text-green-700 px-2 py-0.5 rounded-full text-xs">
                    {approvedTotal}
                  </span>
                )}
              </TabsTrigger>
            </TabsList>

            {!isHrApprovalRole && (
              <TabsContent value="pending" className="mt-0 flex-1">
                <PipsTable
                  data={pendingData}
                  loading={pendingLoading}
                  isHrApprovalRole={isHrApprovalRole}
                  approvingId={approvingId}
                  onApprove={handleApprove}
                  showApprove={false}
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
            )}

            <TabsContent value="approved" className="mt-0 flex-1">
              <PipsTable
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
    </HrGuard>
  );
}

export default function HrManagerPipsPage() {
  return (
    <Suspense fallback={null}>
      <HrManagerPipsPageContent />
    </Suspense>
  );
}
