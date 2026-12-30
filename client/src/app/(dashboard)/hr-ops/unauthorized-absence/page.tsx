"use client";

import { useEffect, useState, useCallback, Suspense } from "react";
import { HrGuard } from "@/components/modules/hrbp/HrGuard";
import { Role } from "@/constants/roles";
import { Button } from "@/components/ui/button";
import PaginationComponent from "@/components/modules/division-head/ui/PaginationComponent";
import { getUnauthorizedAbsenceCases } from "@/api/hris/unauthorized-absence";
import { getAbsenceStatusBadge } from "@/lib/unauthorized-absence-status";
import { useRouter } from "next/navigation";
import { useUrlFilters } from "@/hooks/useUrlFilters";

function HrOpsUnauthorizedAbsenceList() {
  const router = useRouter();
  const [data, setData] = useState<any[]>([]);
  const [loading, setLoading] = useState(true);

  // Filters live in the URL query string (not component state) so they
  // survive navigating to a case's detail page and back.
  const { get, getNumber, setParams } = useUrlFilters();
  const page = getNumber("page", 1);
  const limit = getNumber("limit", 10);
  // "all" is a real, non-default tab here (default is "pending"), so it
  // can't use useUrlFilters' "all" = delete-param convention — store it as
  // "ALL" in the URL to keep the param present when that tab is selected.
  const status = get("status", "pending") === "ALL" ? "all" : get("status", "pending");
  const [total, setTotal] = useState(0);
  const [totalPages, setTotalPages] = useState(1);

  const setPage = (v: number) => setParams({ page: v }, { resetPage: false });
  const setLimit = (v: number) => setParams({ limit: v, page: 1 });
  const setStatus = (v: string) => setParams({ status: v === "all" ? "ALL" : v });

  const PENDING_HR_STATUSES = [
    "FIRST_NOTICE_PENDING_HR_PROCESSING",
    "FINAL_NOTICE_PENDING_HR_PROCESSING",
    "TERMINATION_PENDING_HR_PROCESSING",
    "FINAL_NOTICE_ISSUED",
  ];

  const fetchCases = useCallback(async () => {
    setLoading(true);
    try {
      const res = await getUnauthorizedAbsenceCases({
        page,
        limit,
        status: status === "all" || status === "pending" ? undefined : status,
      });
      if (res?.success) {
        let rows = res.data;
        if (status === "pending") {
          rows = rows.filter((r: any) => PENDING_HR_STATUSES.includes(r.status));
        }
        setData(rows);
        setTotal(res.pagination.total);
        setTotalPages(res.pagination.totalPages);
      }
    } catch (err) {
      console.error(err);
    } finally {
      setLoading(false);
    }
  }, [page, limit, status]);

  useEffect(() => {
    fetchCases();
  }, [fetchCases]);

  return (
    <div className="min-h-screen bg-gray-50 p-4 md:p-8 space-y-6">
      <div className="mb-6">
        <h1 className="text-3xl font-bold text-gray-900">Unauthorized Absence — HR Processing</h1>
        <p className="text-gray-600 mt-2 text-sm">Generate notice letters, route for GM approval, and dispatch registered post.</p>
      </div>

      <div className="flex bg-slate-200/50 p-1 rounded-2xl w-fit">
        {["pending", "all"].map((tab) => (
          <button
            key={tab}
            onClick={() => setStatus(tab)}
            className={`px-6 py-2 rounded-xl text-xs font-bold transition-all duration-300 ${
              status === tab ? "bg-white text-blue-600 shadow-sm" : "text-slate-500 hover:text-slate-700 hover:bg-slate-200/30"
            }`}
          >
            {tab.charAt(0).toUpperCase() + tab.slice(1)}
          </button>
        ))}
      </div>

      <div className="bg-white border border-slate-200 rounded-3xl shadow-sm overflow-hidden min-h-[500px] flex flex-col">
        <div className="flex-1 overflow-x-auto">
          <table className="w-full text-sm text-left">
            <thead className="bg-slate-50/50 text-slate-500 border-b border-slate-100">
              <tr>
                <th className="px-6 py-5 font-bold uppercase tracking-wider text-[11px]">Employee</th>
                <th className="px-6 py-5 font-bold uppercase tracking-wider text-[11px]">Absence Start</th>
                <th className="px-6 py-5 font-bold uppercase tracking-wider text-[11px] text-center">Status</th>
                <th className="px-6 py-5 font-bold uppercase tracking-wider text-[11px] text-right">Action</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-200/50">
              {loading ? (
                Array.from({ length: 5 }).map((_, i) => (
                  <tr key={i}>
                    <td colSpan={4} className="px-6 py-5">
                      <div className="h-10 bg-slate-50 animate-pulse rounded-xl w-full"></div>
                    </td>
                  </tr>
                ))
              ) : data.length === 0 ? (
                <tr>
                  <td colSpan={4} className="text-center py-20 text-slate-400 font-medium italic">
                    No cases found.
                  </td>
                </tr>
              ) : (
                data.map((item) => {
                  const badge = getAbsenceStatusBadge(item.status);
                  return (
                    <tr key={item.id} className="hover:bg-slate-50/60 transition-colors">
                      <td className="px-6 py-5 font-semibold text-slate-900">{item.employee?.fullName}</td>
                      <td className="px-6 py-5 text-slate-600">{new Date(item.absenceStartDate).toLocaleDateString()}</td>
                      <td className="px-6 py-5 text-center">
                        <span className={`inline-flex items-center px-2.5 py-1 rounded-full text-[10px] font-bold border uppercase tracking-tight ${badge.className}`}>
                          {badge.label}
                        </span>
                      </td>
                      <td className="px-6 py-5 text-right">
                        <Button
                          variant="outline"
                          onClick={() => router.push(`/hr-ops/unauthorized-absence/${item.id}`)}
                          className="border-slate-200 text-slate-700 hover:bg-slate-50 shadow-sm font-bold text-xs px-4 h-9 rounded-xl"
                        >
                          Process
                        </Button>
                      </td>
                    </tr>
                  );
                })
              )}
            </tbody>
          </table>
        </div>

        {!loading && data.length > 0 && status === "all" && (
          <PaginationComponent
            currentPage={page}
            totalPages={totalPages}
            itemsPerPage={limit}
            totalItems={total}
            onPageChange={setPage}
            onItemsPerPageChange={setLimit}
          />
        )}
      </div>
    </div>
  );
}

export default function HrOpsUnauthorizedAbsencePage() {
  return (
    <HrGuard allowedRoles={[Role.HR_OPS, Role.HR_MANAGER]}>
      <Suspense fallback={<div className="p-6">Loading...</div>}>
        <HrOpsUnauthorizedAbsenceList />
      </Suspense>
    </HrGuard>
  );
}
