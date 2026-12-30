"use client";

import { useEffect, useState, useCallback, useRef, Suspense } from "react";
import { AlertTriangle, Search, Plus, FileText, FileSignature, Loader2 } from "lucide-react";
import { Input } from "@/components/ui/input";
import { Button } from "@/components/ui/button";
import PaginationComponent from "@/components/modules/division-head/ui/PaginationComponent";
import { getBehavioralIssues } from "@/api/hris/behavioral-issue";
import { useRouter } from "next/navigation";
import { useUrlFilters } from "@/hooks/useUrlFilters";

function DivisionErBehavioralIssuesContent() {
  const router = useRouter();
  const [data, setData] = useState<any[]>([]);
  const [loading, setLoading] = useState(true);

  // Filters live in the URL query string (not component state) so they
  // survive navigating to a case's detail page and back.
  const { get, getNumber, setParams } = useUrlFilters();
  const search = get("search", "");
  const page = getNumber("page", 1);
  const limit = getNumber("limit", 10);
  const status = get("status");
  const [total, setTotal] = useState(0);
  const [totalPages, setTotalPages] = useState(1);

  const [searchInput, setSearchInput] = useState(search);
  useEffect(() => {
    setSearchInput(search);
  }, [search]);

  const setPage = (v: number) => setParams({ page: v }, { resetPage: false });
  const setLimit = (v: number) => setParams({ limit: v, page: 1 });
  const setStatus = (v: string) => setParams({ status: v });

  const fetchIssues = useCallback(async () => {
    setLoading(true);
    try {
      const res = await getBehavioralIssues({
        page,
        limit,
        search: search.trim() || undefined,
        status: status === "all" ? undefined : status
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
  }, [page, limit, search, status]);

  const searchDebounceRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const handleSearchChange = (value: string) => {
    setSearchInput(value);
    if (searchDebounceRef.current) clearTimeout(searchDebounceRef.current);
    searchDebounceRef.current = setTimeout(() => {
      setParams({ search: value });
    }, 350);
  };

  useEffect(() => {
    fetchIssues();
  }, [fetchIssues]);

  return (
    <div className="min-h-screen bg-gray-50 p-4 md:p-8 space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div className="mb-6">
          <h1 className="text-3xl font-bold text-gray-900">Behavioral Issue Management</h1>
          <p className="text-gray-600 mt-2 text-sm">Monitor and initiate behavioral reviews for employees in your division.</p>
        </div>

        <div className="flex items-center gap-3 w-full sm:w-auto">
          <div className="relative group flex-1 sm:w-64">
            <Search className="absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-slate-400 group-focus-within:text-blue-500 transition-colors" />
            <Input
              value={searchInput}
              onChange={(e) => handleSearchChange(e.target.value)}
              placeholder="Search employee..."
              className="pl-9 h-10 bg-white border-slate-200 focus:border-blue-500 rounded-xl transition-all shadow-sm"
            />
          </div>
          <Button
            onClick={() => router.push("/division-er/behavioral-issues/new")}
            className="h-10 px-4 rounded-xl font-bold bg-blue-600 hover:bg-blue-700 text-white shadow-sm shadow-blue-100 transition-all active:scale-95"
          >
            <Plus className="h-4 w-4 mr-2" />
            Raise Request
          </Button>
        </div>
      </div>

      <div className="flex bg-slate-200/50 p-1 rounded-2xl w-fit">
        {["all", "PENDING", "COMPLETED"].map((tab) => (
          <button
            key={tab}
            onClick={() => setStatus(tab)}
            className={`px-6 py-2 rounded-xl text-xs font-bold transition-all duration-300 ${
              status === tab
                ? "bg-white text-blue-600 shadow-sm"
                : "text-slate-500 hover:text-slate-700 hover:bg-slate-200/30"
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
                <th className="px-6 py-5 font-bold uppercase tracking-wider text-[11px] whitespace-nowrap">Name</th>
                <th className="px-6 py-5 font-bold uppercase tracking-wider text-[11px] whitespace-nowrap">Employee No</th>
                <th className="px-6 py-5 font-bold uppercase tracking-wider text-[11px] whitespace-nowrap">Email</th>
                <th className="px-6 py-5 font-bold uppercase tracking-wider text-[11px] whitespace-nowrap text-center">Type</th>
                <th className="px-6 py-5 font-bold uppercase tracking-wider text-[11px] whitespace-nowrap">Issue Type</th>
                <th className="px-6 py-5 font-bold uppercase tracking-wider text-[11px] whitespace-nowrap text-center">Review Status</th>
                <th className="px-6 py-5 font-bold uppercase tracking-wider text-[11px] text-right whitespace-nowrap">Action</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-200/50">
              {loading ? (
                Array.from({ length: 5 }).map((_, i) => (
                  <tr key={i}>
                    <td colSpan={7} className="px-6 py-5">
                      <div className="h-10 bg-slate-50 animate-pulse rounded-xl w-full"></div>
                    </td>
                  </tr>
                ))
              ) : data.length === 0 ? (
                <tr>
                  <td colSpan={7} className="text-center py-20 text-slate-400 font-medium italic">
                    No behavioral records found.
                  </td>
                </tr>
              ) : (
                data.map((item) => (
                  <tr key={item.id} className="hover:bg-blue-50/20 transition-all duration-200 group">
                    <td className="px-6 py-5 whitespace-nowrap">
                      <div className="font-bold text-slate-900 group-hover:text-blue-600 transition-colors">
                        {item.employee?.fullName}
                      </div>
                    </td>
                    <td className="px-6 py-5 whitespace-nowrap font-semibold text-slate-500 tracking-tight">
                      {item.employee?.employeeNo}
                    </td>
                    <td className="px-6 py-5 whitespace-nowrap font-medium text-slate-500">
                      {item.employee?.email || "—"}
                    </td>
                    <td className="px-6 py-5 whitespace-nowrap text-center">
                      <span className={`inline-flex items-center px-3 py-1 rounded-full text-[10px] font-bold border shadow-sm ${
                        item.employee?.isExpat 
                          ? "bg-amber-50 text-amber-600 border-amber-100" 
                          : "bg-blue-50 text-blue-600 border-blue-100"
                      }`}>
                        {item.employee?.isExpat ? "Expat" : "Local"}
                      </span>
                    </td>
                    <td className="px-6 py-5 whitespace-nowrap">
                      <span className="bg-slate-100 text-slate-700 px-3 py-1 rounded-lg text-[10px] font-bold uppercase tracking-tight border border-slate-200">
                        {item.issueType.replace(/_/g, " ")}
                      </span>
                    </td>
                    <td className="px-6 py-5 whitespace-nowrap text-center">
                      <span className={`px-2.5 py-1 rounded-full text-[10px] font-bold border shadow-sm ${
                        item.status === "COMPLETED" || item.status === "APPROVED"
                          ? "bg-emerald-50 text-emerald-700 border-emerald-100" 
                          : item.status === "REJECTED"
                          ? "bg-rose-50 text-rose-700 border-rose-100"
                          : "bg-amber-50 text-amber-700 border-amber-100"
                      }`}>
                        {item.status.replace(/_/g, " ")}
                      </span>
                    </td>
                    <td className="px-6 py-5 text-right whitespace-nowrap">
                      {item.status === "PENDING_INITIAL_APPROVAL" ? (
                        <Button
                          size="sm"
                          onClick={() => router.push(`/division-er/behavioral-issues/${item.id}`)}
                          className="h-10 px-5 bg-emerald-600 hover:bg-emerald-700 text-white font-bold rounded-xl shadow-sm transition-all flex items-center gap-2 ml-auto"
                        >
                          <FileSignature className="h-4 w-4" />
                          Start Review
                        </Button>
                      ) : (
                        <Button
                          size="sm"
                          onClick={() => router.push(`/division-er/behavioral-issues/${item.id}`)}
                          className="h-10 px-5 bg-white border-2 border-blue-500 text-blue-600 hover:bg-blue-50 font-bold rounded-xl transition-all flex items-center gap-2 ml-auto"
                        >
                          <FileText className="h-4 w-4" />
                          Details
                        </Button>
                      )}
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>

        {!loading && total > 0 && (
          <div className="p-4 border-t border-slate-100 bg-slate-50/30">
            <PaginationComponent
              currentPage={page}
              totalPages={totalPages}
              itemsPerPage={limit}
              totalItems={total}
              onPageChange={setPage}
              onItemsPerPageChange={(v) => setLimit(v)}
            />
          </div>
        )}
      </div>
    </div>
  );
}

export default function DivisionErBehavioralIssuesPage() {
  return (
    <Suspense fallback={<div className="p-6">Loading behavioral issues...</div>}>
      <DivisionErBehavioralIssuesContent />
    </Suspense>
  );
}
