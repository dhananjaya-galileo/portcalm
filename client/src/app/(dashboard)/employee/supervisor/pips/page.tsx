"use client";

import { useEffect, useState, useMemo, useRef, Suspense } from "react";
import {
  ClipboardClock,
  Loader2,
  ChevronRight,
  ChevronLeft,
  Search,
  Calendar,
  User,
  Eye
} from "lucide-react";
import { getMyPips } from "@/api/hris";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import Link from "next/link";
import toast from "react-hot-toast";
import { ExecutiveApprovalPageHeader } from "@/components/modules/executive/ExecutiveApprovalPageHeader";
import { useUrlFilters } from "@/hooks/useUrlFilters";

const PAGE_SIZES = [5, 10, 15, 20];

function SupervisorPipsPageContent() {
  const [pips, setPips] = useState<any[]>([]);
  const [loading, setLoading] = useState(true);

  // Filters live in the URL query string (not component state) so they
  // survive navigating to a PIP's detail page and back.
  const { get, getNumber, setParams } = useUrlFilters();
  const searchQuery = get("search", "");
  const page = getNumber("page", 1);
  const pageSize = getNumber("pageSize", 10);

  const [searchInput, setSearchInput] = useState(searchQuery);
  useEffect(() => {
    setSearchInput(searchQuery);
  }, [searchQuery]);

  const setPage = (v: number) => setParams({ page: v }, { resetPage: false });
  const setPageSize = (v: number) => setParams({ pageSize: v, page: 1 });

  const searchDebounceRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const handleSearchChange = (value: string) => {
    setSearchInput(value);
    if (searchDebounceRef.current) clearTimeout(searchDebounceRef.current);
    searchDebounceRef.current = setTimeout(() => {
      setParams({ search: value });
    }, 300);
  };

  useEffect(() => {
    const fetch = async () => {
      try {
        const res = await getMyPips();
        if (res?.success && res?.data) {
          setPips(res.data);
        }
      } catch (err) {
        console.error("Failed to fetch PIPs:", err);
      } finally {
        setLoading(false);
      }
    };
    fetch();
  }, []);

  const filteredPips = useMemo(() => {
    return pips.filter((pip) =>
      pip.employee?.fullName?.toLowerCase().includes(searchQuery.toLowerCase()) ||
      pip.employee?.employeeId?.toLowerCase().includes(searchQuery.toLowerCase()) ||
      pip.employee?.employeeNo?.toLowerCase().includes(searchQuery.toLowerCase())
    );
  }, [pips, searchQuery]);

  const paginatedData = useMemo(() => {
    const start = (page - 1) * pageSize;
    return filteredPips.slice(start, start + pageSize);
  }, [filteredPips, page, pageSize]);

  const totalPages = Math.ceil(filteredPips.length / pageSize) || 1;
  const startItem = (page - 1) * pageSize + 1;
  const endItem = Math.min(page * pageSize, filteredPips.length);

  const getStatusBadge = (status: string) => {
    switch (status) {
      case "ACTIVE":
        return <Badge className="bg-amber-100 text-amber-700 hover:bg-amber-100 border-amber-200 uppercase text-[10px] font-bold tracking-wider">Active PIP</Badge>;
      case "COMPLETED":
        return <Badge className="bg-emerald-100 text-emerald-700 hover:bg-emerald-100 border-emerald-200 uppercase text-[10px] font-bold tracking-wider">Completed</Badge>;
      case "EXTENDED":
        return <Badge className="bg-blue-100 text-blue-700 hover:bg-blue-100 border-blue-200 uppercase text-[10px] font-bold tracking-wider">Extended</Badge>;
      case "PENDING_REVIEW":
        return <Badge className="bg-purple-100 text-purple-700 hover:bg-purple-100 border-purple-200 uppercase text-[10px] font-bold tracking-wider">Pending Review</Badge>;
      case "SUCCESS":
        return <Badge className="bg-emerald-100 text-emerald-700 hover:bg-emerald-100 border-emerald-200 uppercase text-[10px] font-bold tracking-wider">Success</Badge>;
      case "FAILED":
        return <Badge className="bg-rose-100 text-rose-700 hover:bg-rose-100 border-rose-200 uppercase text-[10px] font-bold tracking-wider">Failed</Badge>;
      default:
        return <Badge variant="outline" className="uppercase text-[10px] font-bold tracking-wider">{status.replace(/_/g, " ")}</Badge>;
    }
  };

  return (
    <div className="min-h-screen bg-slate-50/50 p-6 space-y-6">
      <ExecutiveApprovalPageHeader
        badge={
          <span className="inline-flex items-center gap-2 px-3 py-1.5 rounded-full bg-amber-50 text-amber-700 text-xs font-semibold border border-amber-100 mb-2">
            <ClipboardClock className="h-3.5 w-3.5" />
            Supervisor
          </span>
        }
        title="My PIPs"
        description="Performance improvement plans for your team members"
      />

      <div className="space-y-4">
        {/* Filters */}
        <div className="bg-white rounded-xl border border-slate-200 shadow-sm p-4">
          <div className="relative w-full max-w-md">
            <Search className="absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-slate-400" />
            <input
              type="text"
              value={searchInput}
              onChange={(e) => handleSearchChange(e.target.value)}
              placeholder="Search by employee name or number..."
              className="w-full pl-10 pr-4 py-2.5 rounded-xl border border-slate-200 bg-white text-sm placeholder:text-slate-400 focus:border-amber-400 focus:ring-2 focus:ring-amber-400/20 outline-none transition"
            />
          </div>
        </div>

        {/* Table Card */}
        <div className="bg-white rounded-xl border border-slate-200 shadow-sm overflow-hidden font-inter">
          {loading ? (
            <div className="p-12 flex flex-col items-center justify-center gap-3 text-slate-500">
              <Loader2 className="h-8 w-8 animate-spin text-amber-500" />
              <span className="text-sm font-medium">Loading PIPs...</span>
            </div>
          ) : filteredPips.length === 0 ? (
            <div className="p-20 flex flex-col items-center justify-center text-center">
              <div className="w-16 h-16 rounded-2xl bg-amber-50 flex items-center justify-center mb-6">
                <ClipboardClock className="h-8 w-8 text-amber-500" />
              </div>
              <h2 className="text-xl font-bold text-slate-900 mb-2">No PIPs found</h2>
              <p className="text-slate-500 max-w-xs mx-auto">
                {searchQuery ? "Try adjusting your search query." : "Performance improvement plans you create will appear here."}
              </p>
            </div>
          ) : (
            <>
              <div className="overflow-x-auto">
                <table className="w-full text-sm">
                  <thead className="bg-slate-50/80 text-slate-600">
                    <tr>
                      <th className="px-5 py-3.5 text-left font-semibold">Employee No</th>
                      <th className="px-5 py-3.5 text-left font-semibold">Employee</th>
                      <th className="px-5 py-3.5 text-left font-semibold">PIP Period</th>
                      <th className="px-5 py-3.5 text-left font-semibold">Duration</th>
                      <th className="px-5 py-3.5 text-left font-semibold">Original Rating</th>
                      <th className="px-5 py-3.5 text-left font-semibold">Status</th>
                      <th className="px-5 py-3.5 text-right font-semibold">Actions</th>
                    </tr>
                  </thead>
                  <tbody>
                    {paginatedData.map((pip) => (
                      <tr
                        key={pip.id}
                        className="border-t border-slate-100 hover:bg-slate-50/50 transition-colors"
                      >
                        <td className="px-5 py-3.5">
                          <span className="font-mono text-xs text-slate-600">
                            {pip.employee?.employeeNo || pip.employee?.employeeId || "—"}
                          </span>
                        </td>
                        <td className="px-5 py-3.5">
                          <div className="flex items-center gap-3">
                            <span className="flex h-8 w-8 items-center justify-center rounded-full bg-amber-100 text-amber-700">
                              <User className="h-4 w-4" />
                            </span>
                            <span className="font-semibold text-slate-900">
                              {pip.employee?.fullName}
                            </span>
                          </div>
                        </td>
                        <td className="px-5 py-3.5">
                          <span className="inline-flex items-center gap-1.5 text-slate-600">
                            <Calendar className="h-3.5 w-3.5 text-slate-400" />
                            {new Date(pip.startDate).toLocaleDateString()} - {new Date(pip.endDate).toLocaleDateString()}
                          </span>
                        </td>
                        <td className="px-5 py-3.5 text-slate-600">
                          {pip.durationDays} Days
                        </td>
                        <td className="px-5 py-3.5">
                          {pip.review ? (
                            <span className="text-slate-600">
                              {pip.review.rating}/5
                            </span>
                          ) : "—"}
                        </td>
                        <td className="px-5 py-3.5">
                          {getStatusBadge(pip.status)}
                        </td>
                        <td className="px-5 py-3.5 text-right">
                          <div className="flex items-center justify-end">
                            {/* View Details Button - Main Action */}
                            <Link href={`/employee/supervisor/pips/${pip.id}`}>
                              <Button
                                size="sm"
                                variant="outline"
                                className="h-8 cursor-pointer gap-1.5 text-slate-600 border-slate-200 hover:bg-slate-50 rounded-lg px-3"
                              >
                                <Eye className="h-4 w-4" />
                                <span className="text-[11px] font-bold">View Details</span>
                              </Button>
                            </Link>
                          </div>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>

              {/* Pagination */}
              <div className="border-t border-slate-100 bg-slate-50/30 px-5 py-4 flex flex-col sm:flex-row items-center justify-between gap-4 text-xs font-medium">
                <div className="text-slate-500">
                  Showing{" "}
                  <span className="text-slate-900">{startItem}</span>
                  {" – "}
                  <span className="text-slate-900">{endItem}</span>{" "}
                  of{" "}
                  <span className="text-slate-900">{filteredPips.length}</span>{" "}
                  plans
                </div>
                <div className="flex items-center gap-4">
                  <div className="flex items-center gap-2">
                    <span className="text-slate-500">Rows:</span>
                    <Select
                      value={pageSize.toString()}
                      onValueChange={(v) => setPageSize(Number(v))}
                    >
                      <SelectTrigger className="w-[70px] h-8 bg-white">
                        <SelectValue />
                      </SelectTrigger>
                      <SelectContent>
                        {PAGE_SIZES.map((s) => (
                          <SelectItem key={s} value={s.toString()}>
                            {s}
                          </SelectItem>
                        ))}
                      </SelectContent>
                    </Select>
                  </div>
                  <div className="flex items-center gap-1.5">
                    <Button
                      variant="outline"
                      size="icon"
                      className="h-8 w-8 bg-white"
                      onClick={() => setPage(Math.max(1, page - 1))}
                      disabled={page === 1}
                    >
                      <ChevronLeft className="h-4 w-4" />
                    </Button>
                    <span className="px-2 text-slate-700">
                      {page} / {totalPages}
                    </span>
                    <Button
                      variant="outline"
                      size="icon"
                      className="h-8 w-8 bg-white"
                      onClick={() => setPage(Math.min(totalPages, page + 1))}
                      disabled={page === totalPages}
                    >
                      <ChevronRight className="h-4 w-4" />
                    </Button>
                  </div>
                </div>
              </div>
            </>
          )}
        </div>
      </div>
    </div>
  );
}

export default function SupervisorPipsPage() {
  return (
    <Suspense fallback={<div className="p-6">Loading...</div>}>
      <SupervisorPipsPageContent />
    </Suspense>
  );
}
