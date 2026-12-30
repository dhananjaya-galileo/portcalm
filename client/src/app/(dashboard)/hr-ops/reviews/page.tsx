"use client";

import { Suspense, useCallback, useEffect, useState } from "react";
import { HrGuard } from "@/components/modules/hrbp/HrGuard";
import {
  StatsCardBanner,
  useStatsCardFilter,
} from "@/components/common/useStatsCardFilter";

/** Dashboard stat card that links to this list with its date. */
const STATS_CARD_LABELS: Record<string, string> = {
  pendingReviews: "Pending Reviews",
};
import { Role } from "@/constants/roles";
import {
  getHrisPendingReviews,
  getHrisApprovedReviews,
  divisionApproveReview,
  divisionFinalApprovePerformanceReview,
} from "@/api/hris";
import { useAuthStore } from "@/store/auth/auth.store";
import { FileCheck, CheckCircle, Loader2, Search } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { Input } from "@/components/ui/input";
import PaginationComponent from "@/components/modules/division-head/ui/PaginationComponent";
import toast from "react-hot-toast";

function ReviewsTable({
  data,
  loading,
  isDivisionHead,
  approvingId,
  onApprove,
  showApprove = false,
}: {
  data: unknown[];
  loading: boolean;
  isDivisionHead: boolean;
  approvingId: string | null;
  onApprove: (id: string) => void;
  showApprove?: boolean;
}) {
  if (loading) {
    return (
      <div className="p-8 space-y-4">
        {[...Array(3)].map((_, i) => (
          <div key={i} className="h-12 w-full bg-gray-100 animate-pulse rounded-xl" />
        ))}
      </div>
    );
  }
  if (data.length === 0) {
    return <div className="py-10 px-6 text-center text-gray-500 font-medium">No reviews found</div>;
  }
  return (
    <div className="overflow-x-auto">
      <table className="w-full text-sm">
        <thead className="bg-gray-50/50 text-gray-500">
          <tr>
            <th className="px-5 py-4 text-left font-semibold uppercase tracking-wider text-[10px]">Employee</th>
            <th className="px-5 py-4 text-left font-semibold uppercase tracking-wider text-[10px]">Rating</th>
            <th className="px-5 py-4 text-left font-semibold uppercase tracking-wider text-[10px]">Period</th>
            <th className="px-5 py-4 text-left font-semibold uppercase tracking-wider text-[10px]">Status</th>
            {showApprove && isDivisionHead && (
              <th className="px-5 py-4 text-right font-semibold uppercase tracking-wider text-[10px]">Action</th>
            )}
          </tr>
        </thead>
        <tbody className="divide-y divide-gray-100">
          {data.map((item: any, i: number) => (
            <tr key={item?.id ?? i} className="hover:bg-gray-50/30 transition-colors">
              <td className="px-5 py-4">
                <div className="font-semibold text-gray-900">{item?.employee?.fullName ?? item?.employeeId ?? "—"}</div>
                <div className="text-[10px] text-gray-400 font-medium">{item?.employee?.employeeNo}</div>
              </td>
              <td className="px-5 py-4 text-gray-700 font-medium">{item?.rating ?? "—"}</td>
              <td className="px-5 py-4 text-gray-600">{item?.reviewPeriod ?? "—"}</td>
              <td className="px-5 py-4">
                <span className={`px-2.5 py-1 rounded-full text-[10px] font-bold ${item?.status?.includes("APPROVED") ? "bg-emerald-50 text-emerald-700 border border-emerald-100" : "bg-amber-50 text-amber-700 border border-amber-100"}`}>
                  {item?.status?.replace(/_/g, ' ') ?? "—"}
                </span>
              </td>
              {showApprove && isDivisionHead && (
                <td className="px-5 py-4 text-right">
                  {!item?.isDivisionApproved && (
                    <Button
                      size="sm"
                      onClick={() => onApprove(item.id)}
                      disabled={approvingId === item.id}
                      className="bg-indigo-600 hover:bg-indigo-700 text-white rounded-xl h-8 px-4 text-[11px] font-bold"
                    >
                      {approvingId === item.id ? (
                        <Loader2 className="h-4 w-4 animate-spin" />
                      ) : (
                        <>
                          <CheckCircle className="h-4 w-4 mr-1.5" />
                          {item.status === "PENDING_DIVISION_FINAL_APPROVAL" ? "Final Approve" : "Approve"}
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

function HrOpsReviewsContent() {
  const { statsCardOn, statsCardParams, statsCardLabel, clearStatsCard } =
    useStatsCardFilter(STATS_CARD_LABELS);
  const auth = useAuthStore((s) => s.auth);
  const [activeTab, setActiveTab] = useState("pending");
  const [pendingData, setPendingData] = useState<unknown[]>([]);
  const [approvedData, setApprovedData] = useState<unknown[]>([]);
  const [pendingLoading, setPendingLoading] = useState(true);
  const [approvedLoading, setApprovedLoading] = useState(false);
  const [approvingId, setApprovingId] = useState<string | null>(null);

  // Pagination & Search
  const [search, setSearch] = useState("");
  const [pendingPage, setPendingPage] = useState(1);
  const [approvedPage, setApprovedPage] = useState(1);
  const [limit, setLimit] = useState(10);
  const [pendingTotal, setPendingTotal] = useState(0);
  const [approvedTotal, setApprovedTotal] = useState(0);
  const [pendingTotalPages, setPendingTotalPages] = useState(1);
  const [approvedTotalPages, setApprovedTotalPages] = useState(1);

  const isDivisionHead = auth?.user?.role === Role.DIVISION_HEAD;

  const fetchPending = useCallback(async (page: number) => {
    setPendingLoading(true);
    try {
      const res = await getHrisPendingReviews({
        ...statsCardParams,
        page,
        limit,
        search: search.trim() || undefined,
      });
      if (res?.success && res?.data) {
        setPendingData(res.data);
        setPendingTotal(res.pagination?.total ?? res.data.length);
        setPendingTotalPages(res.pagination?.totalPages ?? 1);
      }
    } catch (err) {
      console.error(err);
    } finally {
      setPendingLoading(false);
    }
  }, [limit, search, statsCardParams]);

  const fetchApproved = useCallback(async (page: number) => {
    setApprovedLoading(true);
    try {
      const res = await getHrisApprovedReviews({ page, limit, search: search.trim() || undefined });
      if (res?.success && res?.data) {
        setApprovedData(res.data);
        setApprovedTotal(res.pagination?.total ?? res.data.length);
        setApprovedTotalPages(res.pagination?.totalPages ?? 1);
      }
    } catch (err) {
      console.error(err);
    } finally {
      setApprovedLoading(false);
    }
  }, [limit, search]);

  const fetchStats = useCallback(async () => {
    try {
      const searchParam = search.trim() || undefined;
      const [pRes, aRes] = await Promise.all([
        getHrisPendingReviews({
          ...statsCardParams,
          page: 1,
          limit: 1,
          search: searchParam,
        }),
        getHrisApprovedReviews({ page: 1, limit: 1, search: searchParam }),
      ]);
      if (pRes?.success) {
        setPendingTotal(pRes.pagination?.total ?? pRes.data?.length ?? 0);
      }
      if (aRes?.success) {
        setApprovedTotal(aRes.pagination?.total ?? aRes.data?.length ?? 0);
      }
    } catch (err) {
      console.error("Failed to fetch review stats", err);
    }
  }, [search, statsCardParams]);

  useEffect(() => {
    setPendingPage(1);
    setApprovedPage(1);
  }, [search, limit]);

  useEffect(() => {
    fetchStats();
  }, [fetchStats, limit]);

  useEffect(() => {
    if (activeTab === "pending") fetchPending(pendingPage);
    else fetchApproved(approvedPage);
  }, [activeTab, pendingPage, approvedPage, fetchPending, fetchApproved]);

  const handleApprove = async (reviewId: string) => {
    setApprovingId(reviewId);
    const review = pendingData.find((r: any) => r.id === reviewId) as any;
    try {
      let res;
      if (review?.status === "PENDING_DIVISION_FINAL_APPROVAL") {
        res = await divisionFinalApprovePerformanceReview(reviewId);
      } else {
        res = await divisionApproveReview(reviewId);
      }

      if (res?.success) {
        toast.success("Review approved");
        fetchPending(pendingPage);
        fetchStats();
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
    <HrGuard allowedRoles={[Role.HR_OPS, Role.DIVISION_HEAD]}>
      <div className="min-h-screen bg-gray-50 p-4 md:p-8 space-y-6">
        {statsCardOn && (
          <StatsCardBanner label={statsCardLabel} onClear={clearStatsCard} />
        )}
        <div className="mb-6 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
          <div>
            <span className="inline-flex items-center gap-2 px-3 py-1 rounded-full bg-teal-50 text-teal-700 text-[10px] font-bold border border-teal-100 mb-2 uppercase tracking-tight">
              <FileCheck className="h-3 w-3" />
              {isDivisionHead ? "Division Head" : "HR Ops"}
            </span>
            <h1 className="text-3xl font-bold text-gray-900">Performance Reviews</h1>
            <p className="text-gray-600 mt-2 text-sm">
              Manage and track performance evaluations for the division.
            </p>
          </div>

          <div className="relative group w-full sm:w-80">
            <Search className="absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-gray-400 group-focus-within:text-indigo-500 transition-colors" />
            <Input
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Search employee..."
              className="pl-9 h-11 bg-white border-gray-200 focus:border-indigo-500 rounded-xl transition-all shadow-sm"
            />
          </div>
        </div>

        <div className="bg-white border border-gray-200 rounded-3xl shadow-sm overflow-hidden flex flex-col">
          <Tabs value={activeTab} onValueChange={setActiveTab} className="flex-1 flex flex-col">
            <TabsList className="bg-gray-50/50 p-1.5 h-14 border-b border-gray-100 rounded-none w-full justify-start gap-1">
              <TabsTrigger
                value="pending"
                className="px-6 rounded-xl h-11 data-[state=active]:bg-white data-[state=active]:text-indigo-600 data-[state=active]:shadow-sm text-[11px] font-bold uppercase tracking-widest transition-all"
              >
                Pending ({pendingTotal})
              </TabsTrigger>
              <TabsTrigger
                value="approved"
                className="px-6 rounded-xl h-11 data-[state=active]:bg-white data-[state=active]:text-emerald-600 data-[state=active]:shadow-sm text-[11px] font-bold uppercase tracking-widest transition-all"
              >
                Approved ({approvedTotal})
              </TabsTrigger>
            </TabsList>

            <TabsContent value="pending" className="m-0 flex-1 flex flex-col outline-none">
              <div className="flex-1">
                <ReviewsTable
                  data={pendingData}
                  loading={pendingLoading}
                  isDivisionHead={isDivisionHead}
                  approvingId={approvingId}
                  onApprove={handleApprove}
                  showApprove
                />
              </div>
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

            <TabsContent value="approved" className="m-0 flex-1 flex flex-col outline-none">
              <div className="flex-1">
                <ReviewsTable
                  data={approvedData}
                  loading={approvedLoading}
                  isDivisionHead={isDivisionHead}
                  approvingId={approvingId}
                  onApprove={handleApprove}
                  showApprove={false}
                />
              </div>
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

export default function HrOpsReviewsPage() {
  return (
    <Suspense fallback={null}>
      <HrOpsReviewsContent />
    </Suspense>
  );
}
