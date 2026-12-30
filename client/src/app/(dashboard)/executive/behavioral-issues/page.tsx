"use client";

import { useEffect, useState, useCallback, useRef, Suspense } from "react";
import { Input } from "@/components/ui/input";
import { Button } from "@/components/ui/button";
import PaginationComponent from "@/components/modules/division-head/ui/PaginationComponent";
import { getBehavioralIssues, getBehavioralIssueLetterUrl } from "@/api/hris/behavioral-issue";
import { useRouter } from "next/navigation";
import { useUrlFilters } from "@/hooks/useUrlFilters";
import toast from "react-hot-toast";
import { downloadFileByKey } from "@/utils/download-file";
import { ModalPortal } from "@/components/ui/modal-portal";
import { AlertTriangle, Search, Loader2, Eye, X, Download, Clock, CheckCircle2, FileSignature } from "lucide-react";

const TABS = [
  {
    key: "PENDING_LETTER_APPROVAL",
    label: "Pending GM Approval",
    icon: Clock,
    color: "amber",
  },
  {
    key: "PENDING_EMPLOYEE_ACK",
    label: "Signed — Awaiting Ack",
    icon: FileSignature,
    color: "blue",
  },
  {
    key: "COMPLETED",
    label: "Issued & Completed",
    icon: CheckCircle2,
    color: "emerald",
  },
];

const OUTCOME_LABELS: Record<string, { label: string; color: string }> = {
  FIRST_WARNING: { label: "First Warning", color: "orange" },
  SUSPENSION: { label: "Suspension", color: "red" },
  CESSATION_OF_EMPLOYMENT: { label: "Cessation", color: "rose" },
  TERMINATION: { label: "Termination", color: "red" },
  DETAILED_TERMINATION: { label: "Detailed Termination", color: "red" },
  PIP: { label: "PIP", color: "blue" },
};

function ExecutiveBehavioralIssuesPageContent() {
  const router = useRouter();

  // Filters live in the URL query string (not component state) so they
  // survive navigating to an issue's detail page and back.
  const { get, getNumber, setParams } = useUrlFilters();
  const activeTab = get("tab", "PENDING_LETTER_APPROVAL");
  const search = get("search", "");
  const page = getNumber("page", 1);
  const limit = getNumber("limit", 10);

  const [searchInput, setSearchInput] = useState(search);
  useEffect(() => {
    setSearchInput(search);
  }, [search]);

  const setActiveTab = (v: string) => setParams({ tab: v });
  const setPage = (v: number) => setParams({ page: v }, { resetPage: false });
  const setLimit = (v: number) => setParams({ limit: v, page: 1 });

  const [data, setData] = useState<any[]>([]);
  const [loading, setLoading] = useState(true);
  const [total, setTotal] = useState(0);
  const [totalPages, setTotalPages] = useState(1);
  const [tabCounts, setTabCounts] = useState<Record<string, number>>({});
  const [pdfPreviewUrl, setPdfPreviewUrl] = useState<string | null>(null);
  const [loadingPreviewId, setLoadingPreviewId] = useState<string | null>(null);
  const [downloadingId, setDownloadingId] = useState<string | null>(null);

  const handleDownload = async (issueId: string, documentFileKey: string, outcomeType?: string, issueType?: string) => {
    setDownloadingId(issueId);
    try {
      const baseName = outcomeType || issueType || "Behavioral_Issue";
      const formattedName = baseName.split('_').map((word: string) => word.charAt(0).toUpperCase() + word.slice(1).toLowerCase()).join('_') + "_Letter";
      await downloadFileByKey(documentFileKey, formattedName);
      toast.success("Download started");
    } catch {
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
        status: activeTab,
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
  }, [page, limit, search, activeTab]);

  // Fetch counts for all tabs
  const fetchTabCounts = useCallback(async () => {
    try {
      const results = await Promise.all(
        TABS.map((tab) =>
          getBehavioralIssues({ page: 1, limit: 1, status: tab.key }).then((r) => ({
            key: tab.key,
            count: r?.pagination?.total ?? 0,
          }))
        )
      );
      const counts: Record<string, number> = {};
      results.forEach(({ key, count }) => { counts[key] = count; });
      setTabCounts(counts);
    } catch { /* silent */ }
  }, []);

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

  useEffect(() => {
    fetchTabCounts();
  }, [fetchTabCounts]);

  const handlePreview = async (issueId: string) => {
    setLoadingPreviewId(issueId);
    try {
      const res = await getBehavioralIssueLetterUrl(issueId);
      if (res?.success && res.url) {
        const url = new URL(res.url, window.location.origin);
        const key = url.searchParams.get("key");
        if (key) {
          const BASE_URL = process.env.NEXT_PUBLIC_API_URL || 'http://localhost:5000/api/v1';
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
    } catch {
      toast.error("Failed to load letter.");
    } finally {
      setLoadingPreviewId(null);
    }
  };

  const currentTab = TABS.find((t) => t.key === activeTab)!;

  return (
    <div className="min-h-screen bg-gray-50 p-4 md:p-8 space-y-6">
      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div className="mb-6">
          <h1 className="text-3xl font-bold text-gray-900">Behavioral Issues</h1>
          <p className="text-gray-600 mt-2 text-sm">
            Approve and issue formal letters for behavioral issues.
          </p>
        </div>

        {/* Search */}
        <div className="relative group w-full sm:w-64">
          <Search className="absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-gray-400 group-focus-within:text-amber-500 transition-colors" />
          <Input
            value={searchInput}
            onChange={(e) => handleSearchChange(e.target.value)}
            placeholder="Search employee..."
            className="pl-9 h-10 bg-white border-gray-200 focus:border-amber-500 rounded-xl transition-all shadow-sm"
          />
        </div>
      </div>

      {/* Tabs */}
      <div className="flex gap-2 flex-wrap">
        {TABS.map((tab) => {
          const Icon = tab.icon;
          const isActive = activeTab === tab.key;
          const count = tabCounts[tab.key] ?? 0;

          const colorMap: Record<string, string> = {
            amber: isActive
              ? "bg-amber-500 text-white border-amber-500 shadow-amber-100"
              : "bg-white text-amber-700 border-amber-200 hover:bg-amber-50",
            blue: isActive
              ? "bg-blue-600 text-white border-blue-600 shadow-blue-100"
              : "bg-white text-blue-700 border-blue-200 hover:bg-blue-50",
            emerald: isActive
              ? "bg-emerald-600 text-white border-emerald-600 shadow-emerald-100"
              : "bg-white text-emerald-700 border-emerald-200 hover:bg-emerald-50",
          };

          return (
            <button
              key={tab.key}
              onClick={() => setActiveTab(tab.key)}
              className={`inline-flex items-center gap-2 px-4 py-2 rounded-xl border font-semibold text-sm transition-all shadow-sm ${colorMap[tab.color]}`}
            >
              <Icon className="h-4 w-4" />
              {tab.label}
              {count > 0 && (
                <span className={`ml-1 px-1.5 py-0.5 rounded-full text-[10px] font-bold ${isActive ? "bg-white/20 text-white" : "bg-gray-100 text-gray-600"
                  }`}>
                  {count}
                </span>
              )}
            </button>
          );
        })}
      </div>

      {/* Table */}
      <div className="bg-white border border-gray-200 rounded-3xl shadow-sm overflow-hidden flex flex-col">
        <div className="flex-1 overflow-x-auto">
          <table className="w-full text-sm text-left">
            <thead className="bg-gray-50/50 text-gray-500">
              <tr>
                <th className="px-6 py-4 font-semibold uppercase tracking-wider text-[10px]">Employee ID</th>
                <th className="px-6 py-4 font-semibold uppercase tracking-wider text-[10px]">Employee</th>
                <th className="px-6 py-4 font-semibold uppercase tracking-wider text-[10px]">Outcome</th>
                <th className="px-6 py-4 font-semibold uppercase tracking-wider text-[10px]">Designation</th>
                <th className="px-6 py-4 font-semibold uppercase tracking-wider text-[10px]">Department</th>
                <th className="px-6 py-4 font-semibold uppercase tracking-wider text-[10px]">Issue Type</th>
                <th className="px-6 py-4 font-semibold uppercase tracking-wider text-[10px]">Status</th>
                <th className="px-6 py-4 font-semibold uppercase tracking-wider text-[10px] text-center">Letter</th>
                <th className="px-6 py-4 font-semibold uppercase tracking-wider text-[10px] text-right">Action</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-gray-100">
              {loading ? (
                Array.from({ length: 5 }).map((_, i) => (
                  <tr key={i}>
                    <td colSpan={9} className="px-6 py-4">
                      <div className="h-8 bg-gray-100 animate-pulse rounded-md w-full"></div>
                    </td>
                  </tr>
                ))
              ) : data.length === 0 ? (
                <tr>
                  <td colSpan={9} className="text-center py-16 text-gray-400 font-medium">
                    <currentTab.icon className="h-10 w-10 mx-auto mb-3 opacity-30" />
                    <p>No {currentTab.label.toLowerCase()} records found.</p>
                  </td>
                </tr>
              ) : (
                data.map((item) => {
                  const outcome = OUTCOME_LABELS[item.outcomeType] || { label: item.outcomeType?.replace(/_/g, " ") || "—", color: "gray" };
                  return (
                    <tr key={item.id} className="hover:bg-gray-50/30 transition-colors">
                      <td className="px-6 py-4">
                        <div className="text-xs font-semibold text-slate-500 uppercase tracking-tight">{item.employee?.employeeNo || "—"}</div>
                      </td>
                      <td className="px-6 py-4">
                        <div className=" text-slate-900">{item.employee?.fullName}</div>
                        <div className="text-[10px] text-slate-400 font-medium">{item.employee?.isExpat ? "Expat" : "Local"}</div>
                      </td>
                      <td className="px-6 py-4">
                        <span className={`inline-flex items-center px-2 py-0.5 rounded-full text-[10px] font-bold border ${outcome.color === "rose" ? "bg-rose-50 text-rose-700 border-rose-100" :
                          outcome.color === "red" ? "bg-red-50 text-red-700 border-red-100" :
                            outcome.color === "orange" ? "bg-orange-50 text-orange-700 border-orange-100" :
                              "bg-gray-50 text-gray-700 border-gray-100"
                          }`}>
                          {outcome.label}
                        </span>
                      </td>
                      <td className="px-6 py-4 text-slate-600 font-medium">
                        {item.employee?.designation?.title || "—"}
                      </td>
                      <td className="px-6 py-4 text-slate-600 font-medium">
                        {item.employee?.department?.name || "—"}
                      </td>
                      <td className="px-6 py-4">
                        <span className="bg-slate-50 text-slate-600 px-2 py-0.5 rounded-md text-[10px] font-bold border border-slate-100 uppercase">
                          {item.issueType?.replace(/_/g, " ")}
                        </span>
                      </td>
                      <td className="px-6 py-4">
                        <span className={`px-2.5 py-1 rounded-full text-[10px] font-bold border ${item.status === "COMPLETED"
                          ? "bg-emerald-50 text-emerald-700 border-emerald-100"
                          : item.status === "REJECTED"
                            ? "bg-rose-50 text-rose-700 border-rose-100"
                            : item.status === "PENDING_EMPLOYEE_ACK"
                              ? "bg-blue-50 text-blue-700 border-blue-100"
                              : "bg-amber-50 text-amber-700 border-amber-100"
                          }`}>
                          {item.status === "PENDING_LETTER_APPROVAL"
                            ? item.resolvedSignatory
                              ? `PENDING AT ${String(item.resolvedSignatory).toUpperCase()}`
                              : "PENDING GM SIGN"
                            : item.status === "PENDING_EMPLOYEE_ACK"
                              ? "PENDING ACK"
                              : item.status.replace(/_/g, " ")}
                        </span>
                      </td>
                      <td className="px-6 py-4">
                        <div className="flex items-center justify-center gap-2">
                          {item.documentFileKey ? (
                            <>
                              <Button
                                size="icon"
                                variant="outline"
                                onClick={() => handlePreview(item.id)}
                                disabled={loadingPreviewId === item.id}
                                className="h-9 w-9 rounded-xl border-slate-200 text-slate-600 hover:bg-blue-50 hover:text-blue-600 hover:border-blue-200 transition-all shadow-sm bg-white"
                                title="View Letter"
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
                                onClick={() => handleDownload(item.id, item.documentFileKey, item.outcomeType, item.issueType)}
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
                            <span className="text-xs text-slate-400 font-medium italic">—</span>
                          )}
                        </div>
                      </td>
                      <td className="px-6 py-4 text-right">
                        {activeTab === "PENDING_LETTER_APPROVAL" ? (
                          <Button
                            size="sm"
                            onClick={() => router.push(`/executive/behavioral-issues/${item.id}`)}
                            className="h-9 px-4 bg-amber-500 hover:bg-amber-600 text-white font-bold rounded-xl shadow-sm shadow-amber-100 transition-all active:scale-95 text-[11px] uppercase tracking-tight gap-1.5"
                          >
                            <FileSignature className="h-3.5 w-3.5" />
                            Sign Letter
                          </Button>
                        ) : (
                          <Button
                            size="sm"
                            onClick={() => router.push(`/executive/behavioral-issues/${item.id}`)}
                            className="h-9 px-4 bg-blue-600 hover:bg-blue-700 text-white font-bold rounded-xl shadow-sm shadow-blue-100 transition-all active:scale-95 text-[11px] uppercase tracking-tight"
                          >
                            View Case
                          </Button>
                        )}
                      </td>
                    </tr>
                  );
                })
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

      {/* PDF Preview Modal */}
      {pdfPreviewUrl && (
        <ModalPortal>
          <div className="fixed inset-0 z-[9999] flex items-center justify-center bg-black/60 backdrop-blur-sm p-2 sm:p-4">
            <div className="bg-white rounded-2xl shadow-2xl w-full max-w-7xl h-[95vh] flex flex-col overflow-hidden">
              <div className="flex items-center justify-between px-5 py-3 border-b">
                <h3 className="font-semibold text-gray-900">Behavioral Letter Preview</h3>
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
    </div>
  );
}

export default function ExecutiveBehavioralIssuesPage() {
  return (
    <Suspense fallback={<div className="p-6">Loading...</div>}>
      <ExecutiveBehavioralIssuesPageContent />
    </Suspense>
  );
}
