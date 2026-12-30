"use client";

import React, { useCallback, useEffect, useState, Suspense } from "react";
import { useRouter } from "next/navigation";
import {
  getMySubordinates,
  type SubordinateEmployee,
  type SubordinatesPagination,
} from "@/api/hris";
import { formatDepartmentName } from "@/utils/slug-id";
import { Users, Loader2, FileCheck, Search, Info, TrendingUp, Clock, Eye, AlertCircle, Pencil, CheckCircle2, XCircle, ChevronLeft, ChevronRight } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { Tooltip, TooltipContent, TooltipTrigger, TooltipProvider } from "@/components/ui/tooltip";
import {
  Pagination,
  PaginationContent,
  PaginationItem,
  PaginationLink,
  PaginationNext,
  PaginationPrevious,
} from "@/components/ui/pagination";
import { ExecutiveApprovalPageHeader } from "@/components/modules/executive/ExecutiveApprovalPageHeader";
import { useUrlFilters } from "@/hooks/useUrlFilters";

const PAGE_SIZE_OPTIONS = [5, 10, 20, 50];

const ADHOC_STATUS_LABELS: Record<string, { label: string; className: string; icon: any }> = {
  PENDING_EMPLOYEE_ACKNOWLEDGEMENT: { label: "Pending Ack", className: "bg-amber-50 text-amber-700 border-amber-200", icon: Clock },
  PENDING_DIVISION_APPROVAL: { label: "Pending DH", className: "bg-blue-50 text-blue-700 border-blue-200", icon: Eye },
  CORRECTION_REQUIRED: { label: "Corr. Req", className: "bg-rose-50 text-rose-700 border-rose-200", icon: AlertCircle },
  PENDING_EMPLOYEE_FINAL_SIGN_OFF: { label: "Final Sign-off", className: "bg-orange-50 text-orange-700 border-orange-200", icon: Pencil },
  PENDING_DIVISION_FINAL_APPROVAL: { label: "Final DH App", className: "bg-indigo-50 text-indigo-700 border-indigo-200", icon: Eye },
  APPROVED_BY_DIVISION: { label: "Sent to HR", className: "bg-emerald-50 text-emerald-700 border-emerald-200", icon: CheckCircle2 },
  REJECTED: { label: "Rejected", className: "bg-red-50 text-red-700 border-red-200", icon: XCircle },
};

function EmployeeSupervisorSubordinatesPageContent() {
  const router = useRouter();
  const [data, setData] = useState<SubordinateEmployee[]>([]);
  const [pagination, setPagination] = useState<SubordinatesPagination | null>(null);
  const [loading, setLoading] = useState(true);

  // Filters live in the URL query string (not component state) so they
  // survive navigating to a subordinate's review page and back.
  const { get, getNumber, setParams } = useUrlFilters();
  const searchQuery = get("search", "");
  const page = getNumber("page", 1);
  const limit = getNumber("limit", 10);

  const [searchInput, setSearchInput] = useState(searchQuery);
  useEffect(() => {
    setSearchInput(searchQuery);
  }, [searchQuery]);

  const setPage = (v: number) => setParams({ page: v }, { resetPage: false });

  const updatePagination = (newPage: number, newLimit?: number) => {
    if (newLimit !== undefined) {
      setParams({ page: newPage, limit: newLimit }, { resetPage: false });
    } else {
      setPage(newPage);
    }
  };

  const fetchData = useCallback(async () => {
    setLoading(true);
    try {
      const res = await getMySubordinates({
        search: searchQuery || undefined,
        page,
        limit,
      });
      if (res?.success) {
        setData(Array.isArray(res.data) ? res.data : []);
        setPagination(res.pagination ?? null);
      } else if (Array.isArray(res)) {
        setData(res);
      }
    } catch (err) {
      console.error(err);
      setData([]);
      setPagination(null);
    } finally {
      setLoading(false);
    }
  }, [searchQuery, page, limit]);

  useEffect(() => {
    fetchData();
  }, [fetchData]);

  // Debounced search
  useEffect(() => {
    const t = setTimeout(() => {
      if (searchInput !== searchQuery) setParams({ search: searchInput });
    }, 300);
    return () => clearTimeout(t);
  }, [searchInput]);

  const openReviewPage = (item: SubordinateEmployee) => {
    const latestReview = item.employeeReviews?.[0];
    let url = `/employee/supervisor/subordinates/${encodeURIComponent(item.id)}/review?name=${encodeURIComponent(item.fullName || "")}`;
    if (latestReview) {
      url += `&reviewId=${latestReview.id}`;
      if (latestReview.status === "CORRECTION_REQUIRED") {
        url += "&mode=correction";
      }
    }
    router.push(url);
  };

  const showPagination = pagination && pagination.total > 0;

  return (
    <div className="min-h-screen bg-slate-50/80 p-6 space-y-6">
      <ExecutiveApprovalPageHeader
        badge={
          <span className="inline-flex items-center gap-2 px-3 py-1.5 rounded-full bg-teal-50 text-teal-700 text-xs font-semibold border border-teal-100 mb-2">
            <Users className="h-3.5 w-3.5" />
            Supervision
          </span>
        }
        title="My Subordinates"
        description="Team members you supervise. Submit performance reviews or search by name, ID, or department."
      />

      {/* Search & controls */}
      <div className="bg-white rounded-2xl border border-slate-200/80 shadow-sm p-4 sm:p-5">
        <div className="flex flex-col sm:flex-row gap-3 sm:items-center sm:justify-between">
          <div className="relative flex-1 max-w-md">
            <Search className="absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-slate-400" />
            <input
              type="text"
              value={searchInput}
              onChange={(e) => setSearchInput(e.target.value)}
              placeholder="Search by name, employee ID, email, designation..."
              className="w-full pl-10 pr-4 py-2.5 rounded-xl border border-slate-200 bg-slate-50/50 text-sm placeholder:text-slate-400 focus:bg-white focus:border-teal-400 focus:ring-2 focus:ring-teal-400/20 outline-none transition"
            />
          </div>
        </div>
      </div>

      {/* Content */}
      <div className="space-y-4">
        {loading ? (
          <div className="bg-white rounded-2xl border border-slate-200/80 shadow-sm p-8 flex flex-col items-center justify-center gap-3 text-slate-500">
            <Loader2 className="h-8 w-8 animate-spin text-teal-500" />
            <span className="text-sm font-medium">Loading subordinates...</span>
          </div>
        ) : data.length === 0 ? (
          <div className="bg-white rounded-2xl border border-slate-200/80 shadow-sm p-8 text-center">
            <div className="inline-flex items-center justify-center w-14 h-14 rounded-full bg-slate-100 text-slate-400 mb-4">
              <Users className="h-7 w-7" />
            </div>
            <p className="text-slate-600 font-medium">
              {searchQuery ? "No matches for your search" : "No subordinates"}
            </p>
            <p className="text-sm text-slate-500 mt-1">
              {searchQuery ? "Try a different search term" : "Team members you supervise will appear here."}
            </p>
          </div>
        ) : (
          <div className="bg-white rounded-2xl border border-slate-200/80 shadow-sm overflow-hidden">
            <div className="overflow-x-auto">
              <table className="w-full text-sm">
                <thead className="bg-slate-50 text-slate-600 border-b border-slate-200">
                  <tr>
                    <th className="px-5 py-4 text-left font-bold text-xs uppercase tracking-wider">Name</th>
                    <th className="px-5 py-4 text-left font-bold text-xs uppercase tracking-wider">Employee No</th>
                    <th className="px-5 py-4 text-left font-bold text-xs uppercase tracking-wider">Email</th>
                    <th className="px-5 py-4 text-left font-bold text-xs uppercase tracking-wider">Type</th>
                    <th className="px-5 py-4 text-left font-bold text-xs uppercase tracking-wider">Designation</th>
                    <th className="px-5 py-4 text-left font-bold text-xs uppercase tracking-wider">Department</th>
                    <th className="px-5 py-4 text-left font-bold text-xs uppercase tracking-wider">Performance Status</th>
                    <th className="px-5 py-4 text-right font-bold text-xs uppercase tracking-wider">Action</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {data.map((item) => {
                    const latestReview = item.employeeReviews?.[0];
                    const isCorrection = latestReview?.status === "CORRECTION_REQUIRED";

                    return (
                      <tr key={item.id} className="hover:bg-slate-50/80 transition-colors">
                        <td className="px-5 py-4 font-semibold text-slate-900">
                          <div className="flex items-center gap-2">
                            {item.fullName ?? "—"}
                            {item.activeCarder === false && (
                              <TooltipProvider>
                                <Tooltip>
                                  <TooltipTrigger asChild>
                                    <span className="relative flex h-2 w-2">
                                      <span className="animate-ping absolute inline-flex h-full w-full rounded-full bg-rose-400 opacity-75"></span>
                                      <span className="relative inline-flex rounded-full h-2 w-2 bg-rose-500"></span>
                                    </span>
                                  </TooltipTrigger>
                                  <TooltipContent className="bg-slate-900 text-white border-none shadow-xl">
                                    <p className="text-xs font-semibold">Inactive Employee</p>
                                  </TooltipContent>
                                </Tooltip>
                              </TooltipProvider>
                            )}
                          </div>
                        </td>
                        <td className="px-5 py-4 text-slate-600 font-medium">{item.employeeNo ?? "—"}</td>
                        <td className="px-5 py-4 text-slate-600 font-medium">{item.email ?? "—"}</td>
                        <td className="px-5 py-4">
                          <Badge variant="outline" className={item.isExpat ? "bg-amber-50 text-amber-700 border-amber-200 font-bold text-[10px]" : "bg-blue-50 text-blue-700 border-blue-200 font-bold text-[10px]"}>
                            {item.isExpat ? "Expat" : "Local"}
                          </Badge>
                        </td>
                        <td className="px-5 py-4 text-slate-600 text-xs font-medium">{item.designation?.title ?? item.designationId ?? "—"}</td>
                        <td className="px-5 py-4 text-slate-600 text-xs font-medium">{formatDepartmentName(item.department?.name) || item.departmentId || "—"}</td>
                        <td className="px-5 py-4">
                          {latestReview ? (
                            <span className={`inline-flex items-center px-2 py-0.5 rounded-full text-[10px] font-bold tracking-tight border ${isCorrection ? "bg-rose-50 text-rose-700 border-rose-200" : "bg-amber-50 text-amber-700 border-amber-200"}`}>
                              {latestReview.status.replace(/_/g, " ")}
                            </span>
                          ) : (
                            <span className="text-[10px] text-slate-400 font-medium italic">No Review</span>
                          )}
                        </td>
                        <td className="px-5 py-4 text-right">
                          <div className="flex items-center justify-end gap-2">
                            {item.isReviewBlocked && (
                              <TooltipProvider>
                                <Tooltip>
                                  <TooltipTrigger asChild>
                                    <div className="p-1 rounded-full bg-slate-100 text-slate-400 cursor-help">
                                      <Info className="h-3.5 w-3.5" />
                                    </div>
                                  </TooltipTrigger>
                                  <TooltipContent side="left" className="bg-slate-900 text-white px-3 py-2 shadow-xl border-none">
                                    <p className="font-medium">
                                      {item.exitReason === "RESIGNED"
                                        ? "Employee has resigned."
                                        : item.activeCarder === false
                                          ? "Employee is inactive."
                                          : "Status: Discontinued / Terminated."}
                                    </p>
                                  </TooltipContent>
                                </Tooltip>
                              </TooltipProvider>
                            )}
                            <Button
                              size="sm"
                              disabled={item.isReviewBlocked}
                              className={
                                item.isReviewBlocked
                                  ? "h-8 bg-slate-100 text-slate-400 border border-slate-200 cursor-not-allowed opacity-60 rounded-lg"
                                  : isCorrection
                                    ? "h-8 bg-rose-600 hover:bg-rose-700 text-white rounded-lg shadow-lg shadow-rose-100"
                                    : latestReview
                                      ? "h-8 bg-blue-50 hover:bg-blue-100 text-blue-700 border border-blue-200 rounded-lg"
                                      : "h-8 bg-blue-600 hover:bg-blue-700 text-white rounded-lg"
                              }
                              onClick={() => !item.isReviewBlocked && openReviewPage(item)}
                            >
                              <FileCheck className="h-4 w-4 mr-1.5" />
                              {isCorrection ? "Correct" : latestReview ? "View" : "Review"}
                            </Button>
                          </div>
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>

            {/* Pagination Footer */}
            {showPagination && pagination && (
              <div className="px-6 py-5 border-t border-gray-100 bg-white flex flex-col sm:flex-row items-center justify-between gap-4">
                <div className="text-sm text-slate-500 font-medium">
                  Showing <span className="text-slate-900 font-bold">{(pagination.page - 1) * pagination.limit + 1}</span> to{" "}
                  <span className="text-slate-900 font-bold">{Math.min(pagination.page * pagination.limit, pagination.total)}</span> of{" "}
                  <span className="text-slate-900 font-bold">{pagination.total}</span> entries
                </div>

                <div className="flex items-center gap-6">
                  <div className="flex items-center gap-3">
                    <span className="text-sm text-slate-500 font-medium">Rows:</span>
                    <select
                      value={pagination.limit}
                      onChange={(e) => updatePagination(1, Number(e.target.value))}
                      className="h-9 px-2 rounded-lg border border-slate-200 bg-white text-sm font-semibold focus:outline-none focus:ring-2 focus:ring-blue-500/20 transition-all cursor-pointer"
                    >
                      {PAGE_SIZE_OPTIONS.map((opt) => (
                        <option key={opt} value={opt}>
                          {opt}
                        </option>
                      ))}
                    </select>
                  </div>

                  <Pagination className="w-auto m-0 justify-end">
                    <PaginationContent className="gap-1">
                      <PaginationItem>
                        <PaginationPrevious
                          href="#"
                          onClick={(e) => { e.preventDefault(); if (pagination.page > 1) updatePagination(pagination.page - 1); }}
                          className={pagination.page <= 1 ? "pointer-events-none opacity-40 h-9 px-3 rounded-lg" : "cursor-pointer h-9 px-3 rounded-lg border-slate-200 text-slate-600 hover:bg-slate-50"}
                        />
                      </PaginationItem>

                      {Array.from({ length: pagination.totalPages }, (_, i) => i + 1)
                        .filter(p => p === 1 || p === pagination.totalPages || Math.abs(p - pagination.page) <= 1)
                        .map((p, index, arr) => (
                          <React.Fragment key={p}>
                            {index > 0 && arr[index - 1] !== p - 1 && (
                              <PaginationItem>
                                <span className="px-2 text-slate-400">...</span>
                              </PaginationItem>
                            )}
                            <PaginationItem>
                              <PaginationLink
                                href="#"
                                onClick={(e) => { e.preventDefault(); updatePagination(p); }}
                                isActive={pagination.page === p}
                                className={`h-9 w-9 rounded-lg text-sm font-bold transition-all ${pagination.page === p
                                  ? "bg-blue-600 hover:bg-blue-700 text-white border-blue-600 shadow-md shadow-blue-100"
                                  : "border-slate-200 text-slate-600 hover:bg-slate-50"
                                  }`}
                              >
                                {p}
                              </PaginationLink>
                            </PaginationItem>
                          </React.Fragment>
                        ))}

                      <PaginationItem>
                        <PaginationNext
                          href="#"
                          onClick={(e) => { e.preventDefault(); if (pagination.page < pagination.totalPages) updatePagination(pagination.page + 1); }}
                          className={pagination.page >= pagination.totalPages ? "pointer-events-none opacity-40 h-9 px-3 rounded-lg" : "cursor-pointer h-9 px-3 rounded-lg border-slate-200 text-slate-600 hover:bg-slate-50"}
                        />
                      </PaginationItem>
                    </PaginationContent>
                  </Pagination>
                </div>
              </div>
            )}
          </div>
        )}
      </div>
    </div>
  );
}

export default function EmployeeSupervisorSubordinatesPage() {
  return (
    <Suspense fallback={<div className="p-6">Loading...</div>}>
      <EmployeeSupervisorSubordinatesPageContent />
    </Suspense>
  );
}