"use client";

import { useEffect, useState, useCallback, useRef, Suspense } from "react";
import { HrGuard } from "@/components/modules/hrbp/HrGuard";
import { Role } from "@/constants/roles";
import { AlertTriangle, Search, Filter, ArrowUpDown, Mail } from "lucide-react";
import { Input } from "@/components/ui/input";
import { Button } from "@/components/ui/button";
import PaginationComponent from "@/components/modules/division-head/ui/PaginationComponent";
import {
  getBehavioralIssues,
  getBehavioralIssueLetterUrl,
} from "@/api/hris/behavioral-issue";
import { useRouter } from "next/navigation";
import { useUrlFilters } from "@/hooks/useUrlFilters";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { Eye, Loader2, X, FileText, Download } from "lucide-react";
import { ModalPortal } from "@/components/ui/modal-portal";
import toast from "react-hot-toast";
import { downloadFileByKey } from "@/utils/download-file";

function HrOpsBehavioralIssuesPageContent() {
  const router = useRouter();
  const [data, setData] = useState<any[]>([]);
  const [loading, setLoading] = useState(true);

  // Filters live in the URL query string (not component state) so they
  // survive navigating to an issue's detail page and back.
  const { get, getNumber, setParams } = useUrlFilters();
  const search = get("search", "");
  const status = get("status", "PENDING");
  const page = getNumber("page", 1);
  const limit = getNumber("limit", 10);
  const [total, setTotal] = useState(0);
  const [totalPages, setTotalPages] = useState(1);

  const [searchInput, setSearchInput] = useState(search);
  useEffect(() => {
    setSearchInput(search);
  }, [search]);

  const setStatus = (v: string) => setParams({ status: v });
  const setPage = (v: number) => setParams({ page: v }, { resetPage: false });
  const setLimit = (v: number) => setParams({ limit: v, page: 1 });
  const [pdfPreviewUrl, setPdfPreviewUrl] = useState<string | null>(null);
  const [loadingPreviewId, setLoadingPreviewId] = useState<string | null>(null);
  const [downloadingId, setDownloadingId] = useState<string | null>(null);

  const handleDownload = async (
    issueId: string,
    documentFileKey: string,
    outcomeType?: string,
    issueType?: string,
  ) => {
    setDownloadingId(issueId);
    try {
      const baseName = outcomeType || issueType || "Behavioral_Issue";
      const formattedName =
        baseName
          .split("_")
          .map(
            (word) =>
              word.charAt(0).toUpperCase() + word.slice(1).toLowerCase(),
          )
          .join("_") + "_Letter";
      await downloadFileByKey(documentFileKey, formattedName);
      toast.success("Download started");
    } catch (error) {
      toast.error("Failed to download letter.");
    } finally {
      setDownloadingId(null);
    }
  };

  const fetchIssues = useCallback(async () => {
    setLoading(true);
    try {
      const res = await getBehavioralIssues({
        page,
        limit,
        search: search.trim() || undefined,
        status: status !== "ALL" ? status : undefined,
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

  const handlePreview = async (issueId: string) => {
    setLoadingPreviewId(issueId);
    try {
      const res = await getBehavioralIssueLetterUrl(issueId);
      if (res?.success && res.url) {
        const url = new URL(res.url, window.location.origin);
        const key = url.searchParams.get("key");
        if (key) {
          const BASE_URL =
            process.env.NEXT_PUBLIC_API_URL || "http://localhost:5000/api/v1";

          const response = await fetch(
            `${BASE_URL}/file/view?key=${encodeURIComponent(key)}`,
            { credentials: "include" },
          );

          if (!response.ok) throw new Error("Failed to fetch PDF");

          const blob = await response.blob();
          const blobUrl = URL.createObjectURL(blob);
          setPdfPreviewUrl(blobUrl);
        } else {
          toast.error("Invalid letter URL.");
        }
      } else {
        toast.error("Letter not available yet.");
      }
    } catch (err) {
      toast.error("Failed to load letter.");
    } finally {
      setLoadingPreviewId(null);
    }
  };

  return (
    <HrGuard allowedRoles={[Role.HR_OPS, Role.HR_MANAGER]}>
      <div className="min-h-screen bg-gray-50 p-4 md:p-8 space-y-6">
        <div className="mb-6 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
          <div>
            <span className="inline-flex items-center gap-2 px-3 py-1 rounded-full bg-rose-50 text-rose-700 text-[10px] font-bold border border-rose-100 mb-2 uppercase tracking-tight">
              <AlertTriangle className="h-3 w-3" />
              HR Operations
            </span>
            <h1 className="text-3xl font-bold text-gray-900">
              Behavioral Issues
            </h1>
            <p className="text-gray-600 mt-2 text-sm">
              Manage and investigate disciplinary requests and actions.
            </p>
          </div>

          <div className="flex flex-col sm:flex-row items-center gap-3 w-full sm:w-auto">
            <div className="flex items-center gap-2 w-full sm:w-48">
              <Filter className="h-4 w-4 text-gray-400 shrink-0" />
              <Select value={status} onValueChange={setStatus}>
                <SelectTrigger className="h-11 bg-white border-gray-200 rounded-xl shadow-sm focus:ring-rose-500">
                  <SelectValue placeholder="Filter Status" />
                </SelectTrigger>
                <SelectContent className="rounded-xl border-gray-100 shadow-xl">
                  <SelectItem value="ALL">All Items</SelectItem>
                  <SelectItem value="PENDING">Pending Action</SelectItem>
                  <SelectItem value="COMPLETED">Completed</SelectItem>
                </SelectContent>
              </Select>
            </div>

            <div className="relative group w-full sm:w-80">
              <Search className="absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-gray-400 group-focus-within:text-rose-500 transition-colors" />
              <Input
                value={searchInput}
                onChange={(e) => handleSearchChange(e.target.value)}
                placeholder="Search employee..."
                className="pl-9 h-11 bg-white border-gray-200 focus:border-rose-500 rounded-xl transition-all shadow-sm"
              />
            </div>
          </div>
        </div>

        <div className="bg-white rounded-xl border border-gray-100 shadow-sm overflow-hidden">
          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse">
              <thead className="bg-white text-slate-500 border-b border-slate-200">
                <tr>
                  <th className="px-6 py-4 font-bold uppercase tracking-wider text-[11px] whitespace-nowrap">
                    <div className="flex items-center gap-1.5">
                      EMPLOYEE <ArrowUpDown className="h-3 w-3 opacity-50" />
                    </div>
                  </th>
                  <th className="px-6 py-4 font-bold uppercase tracking-wider text-[11px] whitespace-nowrap">
                    <div className="flex items-center gap-1.5">
                      EMPLOYEE NO <ArrowUpDown className="h-3 w-3 opacity-50" />
                    </div>
                  </th>
                  <th className="px-6 py-4 font-bold uppercase tracking-wider text-[11px] whitespace-nowrap">
                    <div className="flex items-center gap-1.5">
                      TYPE <ArrowUpDown className="h-3 w-3 opacity-50" />
                    </div>
                  </th>
                  <th className="px-6 py-4 font-bold uppercase tracking-wider text-[11px] whitespace-nowrap">
                    <div className="flex items-center gap-1.5">
                      DESIGNATION <ArrowUpDown className="h-3 w-3 opacity-50" />
                    </div>
                  </th>
                  <th className="px-6 py-4 font-bold uppercase tracking-wider text-[11px] whitespace-nowrap">
                    <div className="flex items-center gap-1.5">
                      DEPARTMENT <ArrowUpDown className="h-3 w-3 opacity-50" />
                    </div>
                  </th>
                  <th className="px-6 py-4 font-bold uppercase tracking-wider text-[11px] whitespace-nowrap">
                    <div className="flex items-center gap-1.5">
                      ISSUE TYPE <ArrowUpDown className="h-3 w-3 opacity-50" />
                    </div>
                  </th>
                  <th className="px-6 py-4 font-bold uppercase tracking-wider text-[11px] whitespace-nowrap">
                    <div className="flex items-center gap-1.5">
                      STATUS <ArrowUpDown className="h-3 w-3 opacity-50" />
                    </div>
                  </th>
                  <th className="px-6 py-4 font-bold uppercase tracking-wider text-[11px] text-center whitespace-nowrap">
                    LETTER
                  </th>
                  <th className="px-6 py-4 font-bold uppercase tracking-wider text-[11px] text-right whitespace-nowrap">
                    ACTIONS
                  </th>
                </tr>
              </thead>
              <tbody className="divide-y divide-gray-100">
                {loading ? (
                  Array.from({ length: 5 }).map((_, i) => (
                    <tr key={i} className="animate-pulse">
                      <td colSpan={9} className="px-6 py-8">
                        <div className="h-4 bg-gray-100 rounded-lg w-full"></div>
                      </td>
                    </tr>
                  ))
                ) : data.length === 0 ? (
                  <tr>
                    <td
                      colSpan={9}
                      className="px-6 py-8 text-center text-gray-400 font-medium italic"
                    >
                      No behavioral issues found
                    </td>
                  </tr>
                ) : (
                  data.map((item) => (
                    <tr
                      key={item.id}
                      className="hover:bg-slate-50/50 transition-colors border-b border-slate-100 last:border-0"
                    >
                      <td className="px-6 py-5 whitespace-nowrap">
                        <div className="flex items-center gap-3">
                          <div className="h-9 w-9 rounded-full bg-slate-200 overflow-hidden shrink-0">
                            <img
                              src={
                                item.employee?.avatar ||
                                `https://ui-avatars.com/api/?name=${item.employee?.fullName}&background=random`
                              }
                              alt=""
                              className="h-full w-full object-cover"
                            />
                          </div>
                          <div className="flex flex-col">
                            <span className="font-semibold text-slate-800 text-sm">
                              {item.employee?.fullName}
                            </span>
                            <span className="text-[11px] text-slate-500 flex items-center gap-1 mt-0.5">
                              <Mail className="h-3 w-3" />{" "}
                              {item.employee?.workEmail ||
                                item.employee?.email ||
                                "No Email"}
                            </span>
                          </div>
                        </div>
                      </td>
                      <td className="px-6 py-5 whitespace-nowrap">
                        <div className="text-xs font-medium text-slate-600 uppercase tracking-tight">
                          {item.employee?.employeeNo || "—"}
                        </div>
                      </td>
                      <td className="px-6 py-5 whitespace-nowrap">
                        <span className="inline-flex items-center px-3 py-1 rounded-full text-[11px] font-semibold border border-slate-300 text-slate-700 bg-white shadow-sm">
                          {item.employee?.isExpat ? "Expat" : "Local"}
                        </span>
                      </td>
                      <td className="px-6 py-5 whitespace-nowrap text-sm text-slate-700 font-medium">
                        {item.employee?.designation?.title || "—"}
                      </td>
                      <td className="px-6 py-5 whitespace-nowrap text-sm text-slate-700 font-medium">
                        {item.employee?.department?.name || "—"}
                      </td>
                      <td className="px-6 py-5 whitespace-nowrap">
                        <span className="inline-flex items-center px-3 py-1 rounded-full text-[11px] font-semibold border border-slate-200 text-slate-600 bg-slate-50">
                          {item.issueType.replace(/_/g, " ")}
                        </span>
                      </td>
                      <td className="px-6 py-5 whitespace-nowrap">
                        <span
                          className={`inline-flex items-center px-3 py-1 rounded-full text-[11px] font-semibold ${
                            item.status === "COMPLETED" ||
                            item.status === "APPROVED"
                              ? "bg-blue-50 text-blue-600 border border-transparent"
                              : item.status === "REJECTED"
                                ? "bg-rose-50 text-rose-600 border border-transparent"
                                : "bg-blue-50 text-blue-600 border border-transparent"
                          }`}
                        >
                          {item.status === "PENDING_INITIAL_APPROVAL"
                            ? "PENDING DIVISION HEAD APPROVAL"
                            : item.status.replace(/_/g, " ")}
                        </span>
                      </td>
                      <td className="px-6 py-4 whitespace-nowrap">
                        <div className="flex items-center justify-center gap-2">
                          {item.documentFileKey ? (
                            <>
                              <Button
                                size="icon"
                                variant="outline"
                                onClick={() => handlePreview(item.id)}
                                disabled={loadingPreviewId === item.id}
                                className="h-9 w-9 rounded-xl border-slate-200 text-slate-600 hover:bg-blue-50 hover:text-blue-600 hover:border-blue-200 transition-all shadow-sm bg-white"
                                title="View Generated Letter"
                              >
                                {loadingPreviewId === item.id ? (
                                  <Loader2 className="h-4 w-4 animate-spin text-blue-500" />
                                ) : (
                                  <Eye className="h-4 w-4" />
                                )}
                              </Button>
                              <Button
                                size="icon"
                                variant="outline"
                                onClick={() =>
                                  handleDownload(
                                    item.id,
                                    item.documentFileKey,
                                    item.outcomeType,
                                    item.issueType,
                                  )
                                }
                                disabled={downloadingId === item.id}
                                className="h-9 w-9 rounded-xl border-slate-200 text-slate-600 hover:bg-emerald-50 hover:text-emerald-600 hover:border-emerald-200 transition-all shadow-sm bg-white"
                                title="Download Letter"
                              >
                                {downloadingId === item.id ? (
                                  <Loader2 className="h-4 w-4 animate-spin text-emerald-500" />
                                ) : (
                                  <Download className="h-4 w-4" />
                                )}
                              </Button>
                            </>
                          ) : (
                            <span className="text-xs text-slate-400 font-medium italic">
                              —
                            </span>
                          )}
                        </div>
                      </td>
                      <td className="px-6 py-5 text-right whitespace-nowrap">
                        <Button
                          variant="outline"
                          size="sm"
                          onClick={() =>
                            router.push(`/hr-ops/behavioral-issues/${item.id}`)
                          }
                          className="h-8 px-4 rounded-full border-slate-200 text-slate-700 hover:bg-slate-50 shadow-sm font-semibold text-xs flex items-center gap-1.5 ml-auto"
                        >
                          <Eye className="h-3.5 w-3.5" />
                          {item.status === "COMPLETED" ? "View" : "Review"}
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

      {pdfPreviewUrl && (
        <ModalPortal>
          <div className="fixed inset-0 z-[9999] flex items-center justify-center bg-black/60 backdrop-blur-sm p-2 sm:p-4">
            <div className="bg-white rounded-2xl shadow-2xl w-full max-w-7xl h-[95vh] flex flex-col overflow-hidden">
              <div className="flex items-center justify-between px-5 py-3 border-b">
                <h3 className="font-semibold text-gray-900">
                  Behavioral Letter Preview
                </h3>
                <Button
                  variant="ghost"
                  size="sm"
                  onClick={() => {
                    if (pdfPreviewUrl) URL.revokeObjectURL(pdfPreviewUrl);
                    setPdfPreviewUrl(null);
                  }}
                >
                  <X className="h-4 w-4" />
                </Button>
              </div>
              <iframe
                src={pdfPreviewUrl}
                className="flex-1 w-full rounded-b-2xl"
                title="Behavioral Letter PDF"
              />
            </div>
          </div>
        </ModalPortal>
      )}
    </HrGuard>
  );
}

export default function HrOpsBehavioralIssuesPage() {
  return (
    <Suspense fallback={<div className="p-6">Loading...</div>}>
      <HrOpsBehavioralIssuesPageContent />
    </Suspense>
  );
}
