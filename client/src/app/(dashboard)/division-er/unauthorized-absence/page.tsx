"use client";

import { useEffect, useState, useCallback, Suspense } from "react";
import { AlertTriangle, Search, Plus } from "lucide-react";
import { Input } from "@/components/ui/input";
import { Button } from "@/components/ui/button";
import PaginationComponent from "@/components/modules/division-head/ui/PaginationComponent";
import { getUnauthorizedAbsenceCases } from "@/api/hris/unauthorized-absence";
import { getAbsenceStatusBadge } from "@/lib/unauthorized-absence-status";
import { useRouter } from "next/navigation";
import { useUrlFilters } from "@/hooks/useUrlFilters";

function DivisionErUnauthorizedAbsencePageContent() {
  const router = useRouter();
  const [data, setData] = useState<any[]>([]);
  const [loading, setLoading] = useState(true);

  // Filters live in the URL query string (not component state) so they
  // survive navigating to a case's detail page and back.
  const { get, getNumber, setParams } = useUrlFilters();
  const page = getNumber("page", 1);
  const limit = getNumber("limit", 10);
  const status = get("status");
  const [total, setTotal] = useState(0);
  const [totalPages, setTotalPages] = useState(1);

  const setPage = (v: number) => setParams({ page: v }, { resetPage: false });
  const setLimit = (v: number) => setParams({ limit: v, page: 1 });
  const setStatus = (v: string) => setParams({ status: v });

  const fetchCases = useCallback(async () => {
    setLoading(true);
    try {
      const res = await getUnauthorizedAbsenceCases({
        page,
        limit,
        status: status === "all" ? undefined : status,
      });
      if (res?.success) {
        setData(res.data);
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
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div className="mb-6">
          <h1 className="text-3xl font-bold text-gray-900">Unauthorized Absence Cases</h1>
          <p className="text-gray-600 mt-2 text-sm">
            Open and track unauthorized absence cases for employees in your division.
          </p>
        </div>

        <Button
          onClick={() => router.push("/division-er/unauthorized-absence/new")}
          className="h-10 px-4 rounded-xl font-bold bg-blue-600 hover:bg-blue-700 text-white shadow-sm shadow-blue-100 transition-all active:scale-95 w-fit"
        >
          <Plus className="h-4 w-4 mr-2" />
          Open Case
        </Button>
      </div>

      <div className="flex bg-slate-200/50 p-1 rounded-2xl w-fit overflow-x-auto">
        {["all", "CONTACT_PENDING", "CONTACT_ATTEMPTED", "CLOSED_RETURNED_TO_WORK", "CLOSED_TERMINATED"].map((tab) => (
          <button
            key={tab}
            onClick={() => setStatus(tab)}
            className={`px-4 py-2 rounded-xl text-xs font-bold transition-all duration-300 whitespace-nowrap ${
              status === tab
                ? "bg-white text-blue-600 shadow-sm"
                : "text-slate-500 hover:text-slate-700 hover:bg-slate-200/30"
            }`}
          >
            {tab === "all" ? "All" : tab.replace(/_/g, " ")}
          </button>
        ))}
      </div>

      <div className="bg-white border border-slate-200 rounded-3xl shadow-sm overflow-hidden min-h-[500px] flex flex-col">
        <div className="flex-1 overflow-x-auto">
          <table className="w-full text-sm text-left">
            <thead className="bg-slate-50/50 text-slate-500 border-b border-slate-100">
              <tr>
                <th className="px-6 py-5 font-bold uppercase tracking-wider text-[11px] whitespace-nowrap">Employee</th>
                <th className="px-6 py-5 font-bold uppercase tracking-wider text-[11px] whitespace-nowrap">Employee No</th>
                <th className="px-6 py-5 font-bold uppercase tracking-wider text-[11px] whitespace-nowrap">Absence Start</th>
                <th className="px-6 py-5 font-bold uppercase tracking-wider text-[11px] whitespace-nowrap">Opened On</th>
                <th className="px-6 py-5 font-bold uppercase tracking-wider text-[11px] whitespace-nowrap text-center">Status</th>
                <th className="px-6 py-5 font-bold uppercase tracking-wider text-[11px] text-right whitespace-nowrap">Action</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-200/50">
              {loading ? (
                Array.from({ length: 5 }).map((_, i) => (
                  <tr key={i}>
                    <td colSpan={6} className="px-6 py-5">
                      <div className="h-10 bg-slate-50 animate-pulse rounded-xl w-full"></div>
                    </td>
                  </tr>
                ))
              ) : data.length === 0 ? (
                <tr>
                  <td colSpan={6} className="text-center py-20 text-slate-400 font-medium italic">
                    No unauthorized absence cases found.
                  </td>
                </tr>
              ) : (
                data.map((item) => {
                  const badge = getAbsenceStatusBadge(item.status);
                  return (
                    <tr key={item.id} className="hover:bg-slate-50/60 transition-colors">
                      <td className="px-6 py-5 font-semibold text-slate-900">{item.employee?.fullName}</td>
                      <td className="px-6 py-5 text-slate-600">{item.employee?.employeeNo || "—"}</td>
                      <td className="px-6 py-5 text-slate-600">
                        {item.absenceStartDate ? new Date(item.absenceStartDate).toLocaleDateString() : "—"}
                      </td>
                      <td className="px-6 py-5 text-slate-600">
                        {item.caseOpenedAt ? new Date(item.caseOpenedAt).toLocaleDateString() : "—"}
                      </td>
                      <td className="px-6 py-5 text-center">
                        <span
                          className={`inline-flex items-center px-2.5 py-1 rounded-full text-[10px] font-bold border uppercase tracking-tight ${badge.className}`}
                        >
                          {badge.label}
                        </span>
                      </td>
                      <td className="px-6 py-5 text-right">
                        <Button
                          variant="outline"
                          onClick={() => router.push(`/division-er/unauthorized-absence/${item.id}`)}
                          className="border-slate-200 text-slate-700 hover:bg-slate-50 shadow-sm font-bold text-xs px-4 h-9 rounded-xl"
                        >
                          View
                        </Button>
                      </td>
                    </tr>
                  );
                })
              )}
            </tbody>
          </table>
        </div>

        {!loading && data.length > 0 && (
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

export default function DivisionErUnauthorizedAbsencePage() {
  return (
    <Suspense fallback={<div className="p-6">Loading...</div>}>
      <DivisionErUnauthorizedAbsencePageContent />
    </Suspense>
  );
}
