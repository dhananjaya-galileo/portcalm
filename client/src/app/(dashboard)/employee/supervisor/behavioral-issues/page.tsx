"use client";

import { useEffect, useState, useCallback, useRef, Suspense } from "react";
import { AlertTriangle, Plus, Search, Loader2, ArrowUpDown, Mail, Eye } from "lucide-react";
import { Input } from "@/components/ui/input";
import { Button } from "@/components/ui/button";
import PaginationComponent from "@/components/modules/division-head/ui/PaginationComponent";
import { getBehavioralIssues } from "@/api/hris/behavioral-issue";
import { useRouter } from "next/navigation";
import { useUrlFilters } from "@/hooks/useUrlFilters";
import { ExecutiveApprovalPageHeader } from "@/components/modules/executive/ExecutiveApprovalPageHeader";

function SupervisorBehavioralIssuesPageContent() {
  const router = useRouter();
  const [data, setData] = useState<any[]>([]);
  const [loading, setLoading] = useState(true);

  // Filters live in the URL query string (not component state) so they
  // survive navigating to an issue's detail page and back.
  const { get, getNumber, setParams } = useUrlFilters();
  const search = get("search", "");
  const page = getNumber("page", 1);
  const limit = getNumber("limit", 10);
  const status = get("status");
  const [total, setTotal] = useState(0);
  const [totalPages, setTotalPages] = useState(1);
  const [counts, setCounts] = useState({ all: 0, pending: 0, completed: 0, rejected: 0, cancelled: 0 });

  const [searchInput, setSearchInput] = useState(search);
  useEffect(() => {
    setSearchInput(search);
  }, [search]);

  const setStatus = (v: string) => setParams({ status: v });
  const setPage = (v: number) => setParams({ page: v }, { resetPage: false });
  const setLimit = (v: number) => setParams({ limit: v, page: 1 });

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

        // For counts, we might need a separate call or the backend to provide them.
        // For now, let's update the 'all' count from total if on 'all' tab
        if (status === "all") {
          setCounts(prev => ({ ...prev, all: res.pagination.total }));
        } else if (status === "PENDING") {
          setCounts(prev => ({ ...prev, pending: res.pagination.total }));
        } else if (status === "COMPLETED") {
          setCounts(prev => ({ ...prev, completed: res.pagination.total }));
        } else if (status === "REJECTED") {
          setCounts(prev => ({ ...prev, rejected: res.pagination.total }));
        } else if (status === "CANCELLED") {
          setCounts(prev => ({ ...prev, cancelled: res.pagination.total }));
        }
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
    <>
      <div className="min-h-screen bg-gray-50 p-4 md:p-8 space-y-6">
        <ExecutiveApprovalPageHeader
          title="Subordinate Behavioral Issues"
          description="Track and manage behavioral or disciplinary issues raised for your team."
        >
          <div className="flex items-center gap-3 w-full sm:w-auto">
            <div className="relative group flex-1 sm:w-64">
              <Search className="absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-gray-400 group-focus-within:text-rose-500 transition-colors" />
              <Input
                value={searchInput}
                onChange={(e) => handleSearchChange(e.target.value)}
                placeholder="Search..."
                className="pl-9 h-10 bg-white border-gray-200 focus:border-rose-500 rounded-xl transition-all shadow-sm"
              />
            </div>
            <Button
              onClick={() => router.push("/employee/supervisor/behavioral-issues/new")}
              className="h-10 px-4 rounded-xl font-semibold bg-blue-600 hover:bg-blue-700 text-white shadow-sm"
            >
              <Plus className="h-4 w-4 mr-2" />
              Raise Request
            </Button>
          </div>
        </ExecutiveApprovalPageHeader>

        <div className="flex flex-col md:flex-row md:items-center justify-between gap-4">
          <div className="flex bg-slate-100/50 p-1.5 rounded-2xl border border-slate-200/50 w-fit">
            <button
              onClick={() => setStatus("all")}
              className={`px-6 py-2 rounded-xl text-xs font-semibold transition-all duration-300 flex items-center gap-2 ${status === "all"
                ? "bg-white text-rose-600 shadow-sm border border-slate-200/60"
                : "text-slate-500 hover:text-slate-700 hover:bg-slate-200/30 border border-transparent"
                }`}
            >
              All Records
              {counts.all > 0 && (
                <span className={`px-1.5 py-0.5 rounded-lg text-[10px] ${status === 'all' ? 'bg-rose-50 text-rose-600' : 'bg-slate-200 text-slate-600'}`}>
                  {counts.all}
                </span>
              )}
            </button>
            <button
              onClick={() => setStatus("PENDING")}
              className={`px-6 py-2 rounded-xl text-xs font-semibold transition-all duration-300 flex items-center gap-2 ${status === "PENDING"
                ? "bg-white text-rose-600 shadow-sm border border-slate-200/60"
                : "text-slate-500 hover:text-slate-700 hover:bg-slate-200/30 border border-transparent"
                }`}
            >
              Pending Approval
              {counts.pending > 0 && (
                <span className={`px-1.5 py-0.5 rounded-lg text-[10px] ${status === 'PENDING' ? 'bg-rose-50 text-rose-600' : 'bg-slate-200 text-slate-600'}`}>
                  {counts.pending}
                </span>
              )}
            </button>
            <button
              onClick={() => setStatus("COMPLETED")}
              className={`px-6 py-2 rounded-xl text-xs font-semibold transition-all duration-300 flex items-center gap-2 ${status === "COMPLETED"
                ? "bg-white text-rose-600 shadow-sm border border-slate-200/60"
                : "text-slate-500 hover:text-slate-700 hover:bg-slate-200/30 border border-transparent"
                }`}
            >
              Completed
              {counts.completed > 0 && (
                <span className={`px-1.5 py-0.5 rounded-lg text-[10px] ${status === 'COMPLETED' ? 'bg-rose-50 text-rose-600' : 'bg-slate-200 text-slate-600'}`}>
                  {counts.completed}
                </span>
              )}
            </button>
            <button
              onClick={() => setStatus("REJECTED")}
              className={`px-6 py-2 rounded-xl text-xs font-semibold transition-all duration-300 flex items-center gap-2 ${status === "REJECTED"
                ? "bg-white text-rose-600 shadow-sm border border-slate-200/60"
                : "text-slate-500 hover:text-slate-700 hover:bg-slate-200/30 border border-transparent"
                }`}
            >
              Rejected
              {counts.rejected > 0 && (
                <span className={`px-1.5 py-0.5 rounded-lg text-[10px] ${status === 'REJECTED' ? 'bg-rose-50 text-rose-600' : 'bg-slate-200 text-slate-600'}`}>
                  {counts.rejected}
                </span>
              )}
            </button>
            <button
              onClick={() => setStatus("CANCELLED")}
              className={`px-6 py-2 rounded-xl text-xs font-semibold transition-all duration-300 flex items-center gap-2 ${status === "CANCELLED"
                ? "bg-white text-rose-600 shadow-sm border border-slate-200/60"
                : "text-slate-500 hover:text-slate-700 hover:bg-slate-200/30 border border-transparent"
                }`}
            >
              Cancelled/Withdrawn
              {counts.cancelled > 0 && (
                <span className={`px-1.5 py-0.5 rounded-lg text-[10px] ${status === 'CANCELLED' ? 'bg-rose-50 text-rose-600' : 'bg-slate-200 text-slate-600'}`}>
                  {counts.cancelled}
                </span>
              )}
            </button>
          </div>
        </div>

        <div className="bg-white border border-gray-200 rounded-3xl shadow-sm overflow-hidden flex flex-col">
          <div className="flex-1 overflow-x-auto">
            <table className="w-full text-sm text-left">
              <thead className="bg-white text-slate-500 border-b border-slate-200">
                <tr>
                  <th className="px-6 py-4 font-bold uppercase tracking-wider text-[11px] whitespace-nowrap">
                    <div className="flex items-center gap-1.5">EMPLOYEE <ArrowUpDown className="h-3 w-3 opacity-50" /></div>
                  </th>
                  <th className="px-6 py-4 font-bold uppercase tracking-wider text-[11px] whitespace-nowrap">
                    <div className="flex items-center gap-1.5">EMPLOYEE NO <ArrowUpDown className="h-3 w-3 opacity-50" /></div>
                  </th>
                  <th className="px-6 py-4 font-bold uppercase tracking-wider text-[11px] whitespace-nowrap">
                    <div className="flex items-center gap-1.5">TYPE <ArrowUpDown className="h-3 w-3 opacity-50" /></div>
                  </th>
                  <th className="px-6 py-4 font-bold uppercase tracking-wider text-[11px] whitespace-nowrap">
                    <div className="flex items-center gap-1.5">DESIGNATION <ArrowUpDown className="h-3 w-3 opacity-50" /></div>
                  </th>
                  <th className="px-6 py-4 font-bold uppercase tracking-wider text-[11px] whitespace-nowrap">
                    <div className="flex items-center gap-1.5">DEPARTMENT <ArrowUpDown className="h-3 w-3 opacity-50" /></div>
                  </th>
                  <th className="px-6 py-4 font-bold uppercase tracking-wider text-[11px] whitespace-nowrap">
                    <div className="flex items-center gap-1.5">ISSUE TYPE <ArrowUpDown className="h-3 w-3 opacity-50" /></div>
                  </th>
                  <th className="px-6 py-4 font-bold uppercase tracking-wider text-[11px] whitespace-nowrap">
                    <div className="flex items-center gap-1.5">STATUS <ArrowUpDown className="h-3 w-3 opacity-50" /></div>
                  </th>
                  <th className="px-6 py-4 font-bold uppercase tracking-wider text-[11px] text-right whitespace-nowrap">
                    ACTIONS
                  </th>
                </tr>
              </thead>
              <tbody className="divide-y divide-gray-100">
                {loading ? (
                  Array.from({ length: 5 }).map((_, i) => (
                    <tr key={i}>
                      <td colSpan={8} className="px-6 py-4 text-center">
                        <div className="h-8 bg-gray-100 animate-pulse rounded-md w-full"></div>
                      </td>
                    </tr>
                  ))
                ) : data.length === 0 ? (
                  <tr>
                    <td colSpan={8} className="text-center py-12 text-gray-400 font-medium italic">
                      No matching records found.
                    </td>
                  </tr>
                ) : (
                  data.map((item) => (
                    <tr key={item.id} className="hover:bg-slate-50/50 transition-colors border-b border-slate-100 last:border-0 group">
                      <td className="px-6 py-5 whitespace-nowrap">
                        <div className="flex items-center gap-3">
                          <div className="h-9 w-9 rounded-full bg-slate-200 overflow-hidden shrink-0">
                            <img src={item.employee?.avatar || `https://ui-avatars.com/api/?name=${item.employee?.fullName}&background=random`} alt="" className="h-full w-full object-cover" />
                          </div>
                          <div className="flex flex-col">
                            <span className="font-semibold text-slate-800 text-sm group-hover:text-blue-600 transition-colors">{item.employee?.fullName}</span>
                            <span className="text-[11px] text-slate-500 flex items-center gap-1 mt-0.5"><Mail className="h-3 w-3"/> {item.employee?.workEmail || item.employee?.email || "No Email"}</span>
                          </div>
                        </div>
                      </td>
                      <td className="px-6 py-5 whitespace-nowrap">
                        <div className="text-xs font-medium text-slate-600 uppercase tracking-tight">{item.employee?.employeeNo || "—"}</div>
                      </td>
                      <td className="px-6 py-5 whitespace-nowrap">
                        <span className="inline-flex items-center px-3 py-1 rounded-full text-[11px] font-semibold border border-slate-300 text-slate-700 bg-white shadow-sm">
                          {item.employee?.isExpat ? "Expat" : "Local"}
                        </span>
                      </td>
                      <td className="px-6 py-5 text-slate-700 font-medium whitespace-nowrap text-sm">
                        {item.employee?.designation?.title || "—"}
                      </td>
                      <td className="px-6 py-5 text-slate-700 font-medium whitespace-nowrap text-sm">
                        {item.employee?.department?.name || "—"}
                      </td>
                      <td className="px-6 py-5 whitespace-nowrap">
                        <span className="inline-flex items-center px-3 py-1 rounded-full text-[11px] font-semibold border border-slate-200 text-slate-600 bg-slate-50">
                          {item.issueType.replace(/_/g, " ")}
                        </span>
                      </td>
                      <td className="px-6 py-5 whitespace-nowrap">
                        {item.cancelWithdrawStatus === "PENDING_APPROVAL" ? (
                          <span className="inline-flex items-center px-3 py-1 rounded-full text-[11px] font-semibold bg-amber-50 text-amber-700 border border-amber-200">
                            {item.cancelWithdrawType === "WITHDRAW" ? "WITHDRAWAL" : "CANCELLATION"} REQUESTED
                          </span>
                        ) : (
                          <span className={`inline-flex items-center px-3 py-1 rounded-full text-[11px] font-semibold ${item.status === "COMPLETED" || item.status === "APPROVED"
                            ? "bg-blue-50 text-blue-600 border border-transparent"
                            : item.status === "REJECTED"
                              ? "bg-rose-50 text-rose-600 border border-transparent"
                              : item.status === "CANCELLED"
                                ? "bg-slate-100 text-slate-600 border border-transparent"
                                : "bg-blue-50 text-blue-600 border border-transparent"
                            }`}>
                            {item.status === "PENDING_INITIAL_APPROVAL" ? "PENDING DIVISION HEAD APPROVAL" : item.status === "CANCELLED" ? (item.cancelWithdrawType === "WITHDRAW" ? "WITHDRAWN" : "CANCELLED") : item.status.replace(/_/g, " ")}
                          </span>
                        )}
                      </td>
                      <td className="px-6 py-5 text-right whitespace-nowrap">
                        <Button
                          variant="outline"
                          size="sm"
                          onClick={() => router.push(`/employee/supervisor/behavioral-issues/${item.id}`)}
                          className="h-8 px-4 rounded-full border-slate-200 text-slate-700 hover:bg-slate-50 shadow-sm font-semibold text-xs flex items-center gap-1.5 ml-auto"
                        >
                          <Eye className="h-3.5 w-3.5" />
                          View
                        </Button>
                      </td>
                    </tr>
                  ))
                )}
              </tbody>
            </table>
          </div>

          {!loading && total > 0 && (
            <div className="p-4 border-t border-gray-100 bg-gray-50/30">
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
    </>
  );
}

export default function SupervisorBehavioralIssuesPage() {
  return (
    <Suspense fallback={<div className="p-6">Loading...</div>}>
      <SupervisorBehavioralIssuesPageContent />
    </Suspense>
  );
}
