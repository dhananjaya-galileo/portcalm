"use client";

import { useEffect, useState, useMemo } from "react";
import { getMyConfirmations } from "@/api/hris";
import {
  GraduationCap,
  Loader2,
  User,
  Star,
  Calendar,
  Search,
  ChevronLeft,
  ChevronRight,
} from "lucide-react";
import { format } from "date-fns";
import { Input } from "@/components/ui/input";
import { Button } from "@/components/ui/button";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { ExecutiveApprovalPageHeader } from "@/components/modules/executive/ExecutiveApprovalPageHeader";

export default function EmployeeSupervisorConfirmationsPage() {
  const [data, setData] = useState<any[]>([]);
  const [loading, setLoading] = useState(true);
  const [search, setSearch] = useState("");
  const [page, setPage] = useState(1);
  const [pageSize, setPageSize] = useState(10);

  useEffect(() => {
    const fetch = async () => {
      try {
        const res = await getMyConfirmations();
        if (res?.success && res?.data) {
          setData(Array.isArray(res.data) ? res.data : []);
        } else if (Array.isArray(res)) {
          setData(res);
        }
      } catch (err) {
        console.error(err);
      } finally {
        setLoading(false);
      }
    };
    fetch();
  }, []);

  const formatDate = (dateStr: string | null | undefined) => {
    if (!dateStr) return "—";
    try {
      const d = new Date(dateStr);
      return isNaN(d.getTime()) ? "—" : format(d, "MMM d, yyyy");
    } catch {
      return "—";
    }
  };

  const filteredData = useMemo(() => {
    let list = [...data];
    if (search.trim()) {
      const q = search.trim().toLowerCase();
      list = list.filter(
        (item) =>
          (item?.employee?.fullName ?? "").toLowerCase().includes(q) ||
          (item?.employee?.employeeNo ?? "").toLowerCase().includes(q) ||
          (item?.employee?.employeeId ?? "").toLowerCase().includes(q)
      );
    }
    return list;
  }, [data, search]);

  const paginatedData = useMemo(() => {
    const start = (page - 1) * pageSize;
    return filteredData.slice(start, start + pageSize);
  }, [filteredData, page, pageSize]);

  const totalPages = Math.ceil(filteredData.length / pageSize) || 1;
  const startItem = (page - 1) * pageSize + 1;
  const endItem = Math.min(page * pageSize, filteredData.length);

  return (
    <div className="min-h-screen bg-gradient-to-b from-gray-50 to-white p-6">
      <ExecutiveApprovalPageHeader
        badge={
          <span className="inline-flex items-center gap-2 px-3 py-1.5 rounded-full bg-gradient-to-r from-emerald-50 to-teal-50 text-emerald-700 text-xs font-semibold border border-emerald-100 mb-2">
            <GraduationCap className="h-3.5 w-3.5" />
            Supervisor
          </span>
        }
        title={
          <>
            My{" "}
            <span className="bg-black bg-clip-text text-transparent">
              Confirmations
            </span>
          </>
        }
        description="Probation confirmations you submitted for your team"
      />

      <div className="space-y-4">
        {/* Search Bar */}
        <div className="bg-white p-4 rounded-xl border border-gray-200 shadow-sm">
          <div className="relative max-w-md">
            <Search className="absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-gray-400" />
            <Input
              placeholder="Search by employee name or ID..."
              value={search}
              onChange={(e) => {
                setSearch(e.target.value);
                setPage(1);
              }}
              className="pl-9 bg-gray-50/50 border-gray-200 focus:bg-white transition-all rounded-xl"
            />
          </div>
        </div>

        <div className="bg-white rounded-2xl border border-gray-200 shadow-sm overflow-hidden">
          {loading ? (
            <div className="p-12 space-y-4">
              {[...Array(5)].map((_, i) => (
                <div
                  key={i}
                  className="h-16 rounded-xl bg-gray-100 animate-pulse"
                  style={{ animationDelay: `${i * 100}ms` }}
                />
              ))}
            </div>
          ) : filteredData.length === 0 ? (
            <div className="py-16 px-6 text-center">
              <div className="mx-auto w-14 h-14 rounded-2xl bg-emerald-100 flex items-center justify-center mb-4">
                <GraduationCap className="h-7 w-7 text-emerald-600" />
              </div>
              <p className="text-gray-600 font-medium">No confirmations yet</p>
              <p className="text-sm text-gray-500 mt-1">
                {search.trim() ? "No results found for your search." : "Probation confirmations you submit for your team will appear here."}
              </p>
            </div>
          ) : (
            <>
              <div className="overflow-x-auto -mx-1">
                <table className="w-full text-sm">
                  <thead>
                    <tr className="text-left text-gray-500 border-b border-gray-100">
                      <th className="px-5 py-4 text-xs font-semibold uppercase tracking-wider">
                        Employee
                      </th>
                      <th className="px-5 py-4 text-xs font-semibold uppercase tracking-wider">
                        Rating
                      </th>
                      <th className="px-5 py-4 text-xs font-semibold uppercase tracking-wider">
                        Status
                      </th>
                      <th className="px-5 py-4 text-xs font-semibold uppercase tracking-wider">
                        Recommended
                      </th>
                      <th className="px-5 py-4 text-xs font-semibold uppercase tracking-wider">
                        Date
                      </th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-gray-100">
                    {paginatedData.map((item: any, i: number) => (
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
                            className={`inline-flex items-center px-2.5 py-1 rounded-full text-xs font-medium border ${item?.isDivisionApproved
                                ? "bg-emerald-50 text-emerald-700 border-emerald-100"
                                : "bg-amber-50 text-amber-700 border-amber-100"
                              }`}
                          >
                            {item?.isDivisionApproved ? "Approved" : "Pending"}
                          </span>
                        </td>
                        <td className="px-5 py-4 text-gray-600 italic">
                          {item?.recommendedStatus ?? "—"}
                        </td>
                        <td className="px-5 py-4">
                          <span className="inline-flex items-center gap-1.5 text-gray-600">
                            <Calendar className="h-4 w-4 text-gray-400" />
                            {formatDate(item?.createdAt)}
                          </span>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>

              {/* Pagination Section */}
              <div className="px-6 py-4 border-t border-gray-100 bg-gray-50/30 flex flex-col sm:flex-row items-center justify-between gap-4">
                <div className="text-sm text-gray-500 font-medium">
                  Showing <span className="text-gray-900">{startItem}</span> –{" "}
                  <span className="text-gray-900">{endItem}</span> of{" "}
                  <span className="text-gray-900">{filteredData.length}</span>
                </div>

                <div className="flex items-center gap-6">
                  <div className="flex items-center gap-2">
                    <span className="text-sm text-gray-500 font-medium whitespace-nowrap">
                      Rows
                    </span>
                    <Select
                      value={pageSize.toString()}
                      onValueChange={(v) => {
                        setPageSize(Number(v));
                        setPage(1);
                      }}
                    >
                      <SelectTrigger className="w-[70px] h-8 bg-white border-gray-200 rounded-lg">
                        <SelectValue />
                      </SelectTrigger>
                      <SelectContent>
                        {[10, 25, 50].map((s) => (
                          <SelectItem key={s} value={s.toString()}>
                            {s}
                          </SelectItem>
                        ))}
                      </SelectContent>
                    </Select>
                  </div>

                  <div className="flex items-center gap-2">
                    <Button
                      variant="outline"
                      size="icon"
                      className="h-8 w-8 rounded-lg bg-white border-gray-200"
                      onClick={() => setPage((p) => Math.max(1, p - 1))}
                      disabled={page === 1}
                    >
                      <ChevronLeft className="h-4 w-4" />
                    </Button>

                    <div className="flex items-center gap-1">
                      {[...Array(totalPages)].map((_, i) => {
                        const p = i + 1;
                        if (
                          totalPages > 5 &&
                          p !== 1 &&
                          p !== totalPages &&
                          Math.abs(p - page) > 1
                        ) {
                          if (p === 2 || p === totalPages - 1)
                            return (
                              <span key={p} className="text-gray-400 px-1">
                                ...
                              </span>
                            );
                          return null;
                        }

                        return (
                          <Button
                            key={p}
                            variant={page === p ? "default" : "ghost"}
                            size="sm"
                            className={`h-8 w-8 rounded-lg text-xs font-bold ${
                              page === p
                                ? "bg-emerald-600 text-white hover:bg-emerald-700"
                                : "text-gray-600 hover:bg-gray-100"
                            }`}
                            onClick={() => setPage(p)}
                          >
                            {p}
                          </Button>
                        );
                      })}
                    </div>

                    <Button
                      variant="outline"
                      size="icon"
                      className="h-8 w-8 rounded-lg bg-white border-gray-200"
                      onClick={() => setPage((p) => Math.min(totalPages, p + 1))}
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