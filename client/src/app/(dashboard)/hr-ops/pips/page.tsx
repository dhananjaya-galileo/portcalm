"use client";

import { useCallback, useEffect, useState } from "react";
import { HrGuard } from "@/components/modules/hrbp/HrGuard";
import { Role } from "@/constants/roles";
import { getHrisPendingPips, divisionApprovePip } from "@/api/hris";
import { useAuthStore } from "@/store/auth/auth.store";
import { ClipboardClock, CheckCircle, Loader2, Search, User, Clock, ChevronRight } from "lucide-react";
import { Button } from "@/components/ui/button";
import toast from "react-hot-toast";
import { Input } from "@/components/ui/input";
import PaginationComponent from "@/components/modules/division-head/ui/PaginationComponent";

export default function HrOpsPipsPage() {
  const auth = useAuthStore((s) => s.auth);
  const [data, setData] = useState<any[]>([]);
  const [loading, setLoading] = useState(true);
  const [approvingId, setApprovingId] = useState<string | null>(null);

  // Pagination & Search
  const [searchTerm, setSearchTerm] = useState("");
  const [currentPage, setCurrentPage] = useState(1);
  const [limit, setLimit] = useState(10);
  const [total, setTotal] = useState(0);
  const [totalPages, setTotalPages] = useState(1);

  const isDivisionHead = auth?.user?.role === Role.DIVISION_HEAD;

  const fetchData = useCallback(async () => {
    setLoading(true);
    try {
      const res = await getHrisPendingPips({
        page: currentPage,
        limit,
        search: searchTerm.trim() || undefined
      });
      if (res?.success) {
        setData(res.data);
        setTotal(res.pagination?.total ?? res.data.length);
        setTotalPages(res.pagination?.totalPages ?? 1);
      }
    } catch (err) {
      console.error(err);
      toast.error("Failed to load PIPs");
    } finally {
      setLoading(false);
    }
  }, [currentPage, limit, searchTerm]);

  useEffect(() => {
    fetchData();
  }, [fetchData]);

  const handleApprove = async (pipId: string) => {
    setApprovingId(pipId);
    try {
      const res = await divisionApprovePip(pipId);
      if (res?.success) {
        toast.success("PIP approved");
        fetchData();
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
      <div className="min-h-screen bg-[#FDFDFF] p-6 space-y-6">
        <div className="mb-6 flex flex-col md:flex-row md:items-end md:justify-between gap-4">
          <div>
            <h1 className="text-3xl font-bold text-gray-900">Pending PIPs</h1>
            <p className="text-gray-600 mt-2 text-sm">Performance improvement plans awaiting division authorization.</p>
          </div>
          <div className="relative w-full md:w-[320px] group">
            <Search className="absolute left-4 top-1/2 -translate-y-1/2 h-4 w-4 text-slate-300 group-focus-within:text-orange-500 transition-colors" />
            <Input
              placeholder="Search employee or reason..."
              className="pl-11 pr-4 h-11 text-xs border-slate-200 bg-white rounded-2xl focus-visible:ring-offset-0 focus-visible:ring-2 focus-visible:ring-orange-500/20 transition-all shadow-sm font-medium"
              value={searchTerm}
              onChange={e => {
                setSearchTerm(e.target.value);
                setCurrentPage(1);
              }}
            />
          </div>
        </div>

        <div className="overflow-hidden rounded-2xl border border-slate-200/80 bg-white shadow-sm flex flex-col">
          {loading ? (
            <div className="py-10 space-y-4 px-6 flex-1">
              {[...Array(5)].map((_, i) => (
                <div key={i} className="h-16 rounded-2xl bg-slate-50 animate-pulse" style={{ animationDelay: `${i * 100}ms` }} />
              ))}
            </div>
          ) : data.length === 0 ? (
            <div className="flex-1 flex flex-col items-center justify-center py-24 text-center">
              <ClipboardClock className="h-16 w-16 text-slate-300" />
              <p className="mt-4 text-lg font-medium text-slate-700">No pending PIPs found</p>
              <p className="mt-2 text-sm text-slate-500">All clear for today</p>
            </div>
          ) : (
            <div className="flex flex-col flex-1">
              <div className="flex-1 overflow-x-auto">
                <table className="w-full">
                  <thead>
                    <tr className="border-b border-slate-200 bg-slate-50/80">
                      <th className="px-6 py-4 text-left text-xs font-semibold uppercase tracking-wider text-slate-600">Employee</th>
                      <th className="px-6 py-4 text-left text-xs font-semibold uppercase tracking-wider text-slate-600">Reason & Context</th>
                      <th className="px-6 py-4 text-left text-xs font-semibold uppercase tracking-wider text-slate-600 text-center">Duration</th>
                      <th className="px-6 py-4 text-left text-xs font-semibold uppercase tracking-wider text-slate-600">Status</th>
                      {isDivisionHead && (
                        <th className="px-6 py-4 text-right text-xs font-semibold uppercase tracking-wider text-slate-600 pr-6">Action</th>
                      )}
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100">
                    {data.map((item: any, i: number) => (
                      <tr key={item?.id ?? i} className="transition-colors hover:bg-slate-50/60">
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
                          <p className="text-sm text-slate-700 line-clamp-2 max-w-xs">{item?.reason ?? "—"}</p>
                        </td>
                        <td className="px-6 py-4 text-center">
                          <p className="flex items-center justify-center gap-2 text-sm text-slate-700">
                            <Clock className="h-3.5 w-3.5 shrink-0 text-slate-400" />
                            {item?.durationDays ?? "—"} Days
                          </p>
                        </td>
                        <td className="px-6 py-4">
                          <span
                            className={`inline-flex rounded-full px-3 py-1 text-xs font-medium ${item?.status === "SUCCESS"
                                ? "bg-emerald-100 text-emerald-800"
                                : item?.status === "PENDING"
                                  ? "bg-amber-100 text-amber-800"
                                  : "bg-slate-100 text-slate-600"
                              }`}
                          >
                            {item?.status ?? "—"}
                          </span>
                        </td>
                        {isDivisionHead && (
                          <td className="px-6 py-4 text-right pr-6">
                            <Button
                              variant="outline"
                              size="sm"
                              onClick={() => handleApprove(item.id)}
                              disabled={approvingId === item.id}
                              className="gap-2 cursor-pointer border-slate-300 hover:bg-slate-50"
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
                          </td>
                        )}
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>

              <div className="border-t border-slate-100 bg-slate-50/30 px-4 py-4 sm:px-6">
                <PaginationComponent
                  currentPage={currentPage}
                  totalPages={totalPages}
                  itemsPerPage={limit}
                  totalItems={total}
                  onPageChange={setCurrentPage}
                  onItemsPerPageChange={(v) => {
                    setLimit(v);
                    setCurrentPage(1);
                  }}
                />
              </div>
            </div>
          )}
        </div>
      </div>
    </HrGuard>
  );
}
