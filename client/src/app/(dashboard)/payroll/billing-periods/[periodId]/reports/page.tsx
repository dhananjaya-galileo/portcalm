"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import {
  FileText,
  ArrowLeft,
  Download,
  RefreshCw,
  ChevronLeft,
  ChevronRight,
} from "lucide-react";
import Link from "next/link";
import { useParams, useSearchParams } from "next/navigation";
import { exportExcel, exportPDF } from "@/app/(dashboard)/super-admin/billing-periods/billingExport";
import { toast } from "react-hot-toast";
import {
  getBillingPeriodById,
  listBillingReports,
  listBillingTransactions,
  generateBillingReports,
  getSuperAdminDivisionsForFilter,
  getBillingSubdivisions,
  getBillingSubdivisionName,
  getBillingReportApprovals,
  type BillingPeriod,
  type BillingReport,
  type BillingTransaction,
  type SuperAdminDivision,
  type BillingApprovalRecord,
} from "@/api/super-admin";
import { fetchAuthMe } from "@/api/auth";
import BillingApprovalSection from "@/components/modules/billing/BillingApprovalSection";
import { useBillingReportVersion, versionExportRows } from "@/components/modules/billing/useBillingReportVersion";
import BillingReportVersionPanel from "@/components/modules/billing/BillingReportVersionPanel";
import BillingVersionRowsTable from "@/components/modules/billing/BillingVersionRowsTable";
import { SearchableSelect } from "@/components/ui/searchable-select";
import { formatBillingMonth, formatDateShort as formatDate } from "@/utils/date-format";
import { formatReportDate, getReportDojDate } from "@/utils/rvpExportRows";
import { buildApprovalSignatures } from "@/utils/billingApprover";

// Only HRM and ONB categories are accessible for Payroll Head
const ALLOWED_CATEGORIES = ["HRM", "ONB"];

const STATUS_STYLES: Record<string, string> = {
  DRAFT: "bg-gray-100 text-gray-600",
  SUBMITTED: "bg-blue-50 text-blue-700",
  APPROVED: "bg-green-50 text-green-700",
  REJECTED: "bg-red-50 text-red-700",
};

function StatusBadge({ status }: { status: string }) {
  return (
    <span className={`inline-block px-2 py-0.5 rounded-full text-xs font-semibold ${STATUS_STYLES[status] ?? "bg-gray-100 text-gray-500"}`}>
      {status}
    </span>
  );
}

const CATEGORY_LABELS: Record<string, string> = {
  HRM: "HR Management Fee",
  ONB: "Onboarding Processing Fee",
};

export default function PayrollBillingPeriodReportsPage() {
  const params = useParams();
  const searchParams = useSearchParams();
  const periodId = typeof params?.periodId === "string" ? params.periodId : "";

  const preselectedDivision = searchParams?.get("division") ?? "";
  const preselectedCategory = searchParams?.get("category") ?? "";
  const preselectedSubdivision = searchParams?.get("subdivision") ?? "";
  const autoTriggered = useRef(false);

  const [period, setPeriod] = useState<BillingPeriod | null>(null);
  const [periodLoading, setPeriodLoading] = useState(true);

  const [reports, setReports] = useState<BillingReport[]>([]);
  const [divisions, setDivisions] = useState<SuperAdminDivision[]>([]);
  const [loading, setLoading] = useState(true);
  const [generating, setGenerating] = useState(false);

  const [reportPage, setReportPage] = useState(1);
  const reportLimit = 10;
  const [reportPagination, setReportPagination] = useState({ page: 1, limit: 10, total: 0, totalPages: 0 });

  const [selectedDivision, setSelectedDivision] = useState(preselectedDivision);
  const [selectedCategory, setSelectedCategory] = useState(preselectedCategory);
  const [employeeCategory, setEmployeeCategory] = useState<"" | "LOCAL" | "EXPAT">("");
  const [selectedSubdivision, setSelectedSubdivision] = useState(preselectedSubdivision);

  const [viewMode, setViewMode] = useState<"filter" | "detail">("filter");
  const [transactions, setTransactions] = useState<BillingTransaction[]>([]);
  const [loadingDetail, setLoadingDetail] = useState(false);
  const [exportingExcel, setExportingExcel] = useState(false);
  const [exportingPDF, setExportingPDF] = useState(false);

  const [detailPage, setDetailPage] = useState(1);
  const detailLimit = 20;
  const [detailPagination, setDetailPagination] = useState({ page: 1, limit: detailLimit, total: 0, totalPages: 0, localCount: 0, expatCount: 0 });
  const [subdivisionOptions, setSubdivisionOptions] = useState<string[]>([]);
  const [currentUser, setCurrentUser] = useState<{ id: string; role: string; name?: string; email?: string } | null>(null);
  const [reportApprovals, setReportApprovals] = useState<BillingApprovalRecord[]>([]);

  useEffect(() => {
    fetchAuthMe()
      .then((res: any) => setCurrentUser(res?.data ?? null))
      .catch(() => {});
  }, []);

  useEffect(() => {
    if (!periodId) return;
    setPeriodLoading(true);
    getBillingPeriodById(periodId)
      .then(setPeriod)
      .catch((err) => {
        toast.error(err instanceof Error ? err.message : "Failed to load billing period");
      })
      .finally(() => setPeriodLoading(false));
  }, [periodId]);

  useEffect(() => {
    if (!selectedDivision) {
      setSubdivisionOptions([]);
      if (!preselectedSubdivision) setSelectedSubdivision("");
      return;
    }
    getBillingSubdivisions(selectedDivision)
      .then((options) => {
        setSubdivisionOptions(options);
        if (preselectedSubdivision && options.includes(preselectedSubdivision)) {
          setSelectedSubdivision(preselectedSubdivision);
        }
      })
      .catch(() => {});
  }, [selectedDivision]);

  useEffect(() => {
    if (!preselectedDivision || !preselectedCategory || autoTriggered.current) return;
    if (!selectedDivision || !selectedCategory) return;
    if (loading || !reports.length) return;
    autoTriggered.current = true;
    fetchTransactionPage({ page: 1, goToDetail: true });
  }, [loading, reports.length]);

  useEffect(() => {
    if (!period) return;
    setLoading(true);
    Promise.all([
      listBillingReports({ billingPeriodId: period.id, page: reportPage, limit: reportLimit, billingCategory: ALLOWED_CATEGORIES.join(","), ...(preselectedDivision ? { divisionCode: preselectedDivision } : {}) }),
      getSuperAdminDivisionsForFilter(),
    ])
      .then(([reportsRes, divs]) => {
        // Filter to only HRM and ONB reports
        setReports(reportsRes.data.filter((r) => ALLOWED_CATEGORIES.includes(r.billingCategory)));
        setReportPagination(reportsRes.pagination);
        setDivisions(divs);
      })
      .catch((err) => toast.error(err instanceof Error ? err.message : "Failed to load"))
      .finally(() => setLoading(false));
  }, [period?.id, reportPage]);

  const availableDivisions = useMemo(() =>
    divisions.map((d) => ({ code: d.productCode, name: d.companyName })),
  [divisions]);

  const availableCategories = ALLOWED_CATEGORIES;

  const selectedReport = reports.find(
    (r) => r.divisionCode === selectedDivision
      && r.billingCategory === selectedCategory
      && (r.subdivisionCode ?? "") === selectedSubdivision,
  );
  const reportVersion = useBillingReportVersion(selectedReport, currentUser?.role);

  const selectedDivisionInfo = divisions.find((d) => d.productCode === selectedDivision);

  const handleGenerate = async () => {
    if (!period) return;
    setGenerating(true);
    try {
      const result = await generateBillingReports(period.id);
      const parts = [];
      if (result.created) parts.push(`${result.created} created`);
      toast.success(parts.length ? `Reports generated — ${parts.join(", ")}` : "No new reports to generate");
      setReportPage(1);
      const reportsRes = await listBillingReports({ billingPeriodId: period.id, page: 1, limit: reportLimit });
      setReports(reportsRes.data.filter((r) => ALLOWED_CATEGORIES.includes(r.billingCategory)));
      setReportPagination(reportsRes.pagination);
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Failed to generate reports");
    } finally {
      setGenerating(false);
    }
  };

  const fetchTransactionPage = async (opts: {
    subdivision?: string;
    empCategory?: "" | "LOCAL" | "EXPAT";
    page?: number;
    goToDetail?: boolean;
    divisionCode?: string;
    category?: string;
  }) => {
    const resolvedDivision = opts.divisionCode ?? selectedDivision;
    const resolvedCategory = opts.category ?? selectedCategory;
    if (!period || !resolvedDivision || !resolvedCategory) {
      toast.error("Please select both a division and a category");
      return;
    }
    const { subdivision = selectedSubdivision, empCategory = employeeCategory, page: pageNum = 1, goToDetail = false } = opts;
    const isExpat = empCategory === "EXPAT" ? true : empCategory === "LOCAL" ? false : undefined;
    setLoadingDetail(true);
    setDetailPage(pageNum);
    try {
      const res = await listBillingTransactions({
        billingPeriodId: period.id,
        billingCategory: resolvedCategory,
        divisionCode: resolvedDivision,
        page: pageNum,
        limit: detailLimit,
        ...(subdivision ? { subdivisionCode: subdivision } : {}),
        ...(isExpat !== undefined ? { isExpat } : {}),
      });
      setTransactions(res.data);
      setDetailPagination(res.pagination);
      if (goToDetail) setViewMode("detail");
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Failed to load employees");
    } finally {
      setLoadingDetail(false);
    }
  };

  const handleViewReport = async (subdivisionOverride?: string) => {
    const effectiveSubdivision = subdivisionOverride ?? selectedSubdivision;
    fetchTransactionPage({ subdivision: subdivisionOverride, page: 1, goToDetail: true });

    let matchedReport = reports.find(
      (r) => r.divisionCode === selectedDivision
        && r.billingCategory === selectedCategory
        && (r.subdivisionCode ?? "") === effectiveSubdivision,
    );
    if (!matchedReport && period) {
      try {
        const res = await listBillingReports({
          billingPeriodId: period.id,
          billingCategory: selectedCategory,
          divisionCode: selectedDivision,
          subdivisionCode: effectiveSubdivision,
          limit: 1,
          page: 1,
        });
        if (res.data.length > 0) {
          matchedReport = res.data[0];
          setReports((prev) => {
            const exists = prev.some((r) => r.id === matchedReport!.id);
            return exists ? prev : [...prev, matchedReport!];
          });
        }
      } catch { /* ignore */ }
    }
    if (matchedReport) {
      getBillingReportApprovals(matchedReport.id)
        .then((res) => setReportApprovals(res.approvals))
        .catch(() => {});
    }
  };

  if (periodLoading || !periodId) {
    return (
      <div className="max-w-4xl mx-auto py-12 text-center text-gray-500">
        Loading billing period...
      </div>
    );
  }

  if (!period) {
    return (
      <div className="max-w-4xl mx-auto py-12">
        <p className="text-red-600 mb-4">Billing period not found.</p>
        <Link
          href="/payroll/billing-periods"
          className="text-sm font-medium text-blue-600 hover:underline"
        >
          ← Back to Billing Periods
        </Link>
      </div>
    );
  }

  return (
    <div className="max-w-4xl mx-auto">
      <div className="mb-6 flex items-center justify-between">
        <div className="flex items-center gap-3">
          <Link
            href="/payroll/billing-periods"
            className="p-1.5 rounded-lg text-gray-500 hover:bg-gray-100 transition-colors"
            title="Back to Billing Periods"
          >
            <ArrowLeft size={20} />
          </Link>
          <div>
            <h1 className="text-xl font-semibold text-gray-900 flex items-center gap-2">
              <FileText size={20} className="text-blue-500" />
              Billing Reports
            </h1>
            <p className="text-sm text-gray-500 mt-0.5">
              {period.billingMonth} · {formatDate(period.startDate)} – {formatDate(period.endDate)}
            </p>
          </div>
        </div>
        <button
          onClick={handleGenerate}
          disabled={generating}
          className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-blue-600 text-white hover:bg-blue-700 disabled:opacity-50 text-xs font-medium transition-colors"
        >
          <RefreshCw size={13} className={generating ? "animate-spin" : ""} />
          {generating ? "Generating..." : "Generate Reports"}
        </button>
      </div>

      <div className="bg-white rounded-xl shadow border border-gray-100 overflow-hidden">
        <div className="px-6 py-5">
          {loading ? (
            <p className="text-center text-gray-400 py-12">Loading reports...</p>
          ) : viewMode === "filter" ? (
            reports.length === 0 ? (
              <div className="text-center py-12">
                <FileText size={40} className="mx-auto text-gray-200 mb-3" />
                <p className="text-gray-500 font-medium">No HRM or Onboarding billing reports yet</p>
                <p className="text-sm text-gray-400 mt-1">
                  Run billing then click &ldquo;Generate Reports&rdquo; to create report snapshots.
                </p>
              </div>
            ) : (
              <>
                <div className="bg-gray-50 rounded-xl p-4 mb-5">
                  <p className="text-xs font-semibold text-gray-500 uppercase tracking-wide mb-3">Filter Report</p>
                  <div className="grid grid-cols-2 gap-3">
                    <div>
                      <label className="block text-xs font-medium text-gray-600 mb-1">Division</label>
                      <SearchableSelect
                        options={availableDivisions.map((d) => ({ value: d.code, label: `${d.code} — ${d.name}` }))}
                        value={selectedDivision}
                        onValueChange={(v) => { setSelectedDivision(v); setSelectedCategory(""); setSelectedSubdivision(""); setEmployeeCategory(""); }}
                        placeholder="Select division..."
                        width="var(--radix-popover-trigger-width)"
                      />
                    </div>
                    <div>
                      <label className="block text-xs font-medium text-gray-600 mb-1">Sub-Division</label>
                      <SearchableSelect
                        options={subdivisionOptions.map((code) => ({ value: code, label: code }))}
                        value={selectedSubdivision}
                        onValueChange={setSelectedSubdivision}
                        placeholder="All Sub-Divisions"
                        disabled={!selectedDivision}
                        width="var(--radix-popover-trigger-width)"
                      />
                    </div>
                    <div className="col-span-2">
                      <label className="block text-xs font-medium text-gray-600 mb-1">Report Type</label>
                      <SearchableSelect
                        options={availableCategories.map((cat) => ({ value: cat, label: `${cat} — ${CATEGORY_LABELS[cat] ?? cat}` }))}
                        value={selectedCategory}
                        onValueChange={(v) => { setSelectedCategory(v); setEmployeeCategory(""); }}
                        placeholder="Select category..."
                        disabled={!selectedDivision}
                        width="var(--radix-popover-trigger-width)"
                      />
                    </div>
                  </div>
                  {selectedCategory && (
                    <div className="mt-3">
                      <label className="block text-xs font-medium text-gray-600 mb-1">Employee Category</label>
                      <SearchableSelect
                        options={[
                          { value: "", label: "All (Local + Expat)" },
                          { value: "LOCAL", label: "Local" },
                          { value: "EXPAT", label: "Expat" },
                        ]}
                        value={employeeCategory}
                        onValueChange={(v) => setEmployeeCategory(v as "" | "LOCAL" | "EXPAT")}
                        placeholder="All (Local + Expat)"
                        width="var(--radix-popover-trigger-width)"
                      />
                    </div>
                  )}
                  <div className="flex justify-end mt-3">
                    <button
                      onClick={() => handleViewReport()}
                      disabled={!selectedDivision || !selectedCategory || loadingDetail}
                      className="inline-flex items-center gap-1.5 px-4 py-2 rounded-lg bg-gray-900 text-white text-sm font-medium hover:bg-gray-800 disabled:opacity-40 transition-colors"
                    >
                      {loadingDetail ? "Loading..." : "View Report"}
                    </button>
                  </div>
                </div>

                <p className="text-xs font-semibold text-gray-500 uppercase tracking-wide mb-2">HRM & Onboarding Reports</p>
                <table className="w-full text-sm">
                  <thead>
                    <tr className="text-left text-xs font-semibold text-gray-400 uppercase tracking-wide border-b border-gray-100">
                      <th className="pb-2 pr-3">Division</th>
                      <th className="pb-2 pr-3">Sub-Division</th>
                      <th className="pb-2 pr-3">Category</th>
                      <th className="pb-2 pr-3 text-center">Employees</th>
                      <th className="pb-2 text-center">Status</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-gray-50">
                    {reports.map((report) => (
                      <tr
                        key={report.id}
                        className="hover:bg-gray-50 cursor-pointer transition-colors"
                        onClick={() => {
                          setSelectedDivision(report.divisionCode);
                          setSelectedSubdivision(report.subdivisionCode ?? "");
                          setSelectedCategory(report.billingCategory);
                        }}
                      >
                        <td className="py-3 pr-3 font-medium text-gray-800">{report.divisionCode}</td>
                        <td className="py-3 pr-3 text-gray-600">{report.subdivisionCode || "—"}</td>
                        <td className="py-3 pr-3 text-gray-600">{report.billingCategory}</td>
                        <td className="py-3 pr-3 text-center text-gray-600">{report.employeeCount}</td>
                        <td className="py-3 text-center">
                          <StatusBadge status={report.status} />
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>

                {reportPagination.totalPages > 1 && (
                  <div className="mt-4 pt-4 border-t border-gray-100 flex items-center justify-between text-sm text-gray-600">
                    <span>
                      Showing {(reportPagination.page - 1) * reportLimit + 1}–
                      {Math.min(reportPagination.page * reportLimit, reportPagination.total)} of {reportPagination.total}
                    </span>
                    <div className="flex items-center gap-1">
                      <button
                        onClick={() => setReportPage((p) => Math.max(1, p - 1))}
                        disabled={reportPagination.page === 1}
                        className="p-1.5 rounded-lg hover:bg-gray-100 disabled:opacity-40 disabled:cursor-not-allowed"
                      >
                        <ChevronLeft size={16} />
                      </button>
                      {Array.from({ length: reportPagination.totalPages }, (_, i) => i + 1)
                        .filter((p) => p === 1 || p === reportPagination.totalPages || Math.abs(p - reportPagination.page) <= 1)
                        .reduce<(number | "...")[]>((acc, p, idx, arr) => {
                          if (idx > 0 && p - (arr[idx - 1] as number) > 1) acc.push("...");
                          acc.push(p);
                          return acc;
                        }, [])
                        .map((item, idx) =>
                          item === "..." ? (
                            <span key={`ellipsis-${idx}`} className="px-1">…</span>
                          ) : (
                            <button
                              key={item}
                              onClick={() => setReportPage(item as number)}
                              className={`w-8 h-8 rounded-lg text-sm font-medium ${reportPagination.page === item ? "bg-gray-900 text-white" : "hover:bg-gray-100"}`}
                            >
                              {item}
                            </button>
                          )
                        )}
                      <button
                        onClick={() => setReportPage((p) => Math.min(reportPagination.totalPages, p + 1))}
                        disabled={reportPagination.page === reportPagination.totalPages}
                        className="p-1.5 rounded-lg hover:bg-gray-100 disabled:opacity-40 disabled:cursor-not-allowed"
                      >
                        <ChevronRight size={16} />
                      </button>
                    </div>
                  </div>
                )}
              </>
            )
          ) : (
            <>
              <div className="flex flex-wrap items-center justify-between gap-4 mb-4">
                <button
                  onClick={() => setViewMode("filter")}
                  className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-gray-600 hover:bg-gray-100 text-sm font-medium transition-colors"
                >
                  <ArrowLeft size={16} />
                  Back to reports list
                </button>
                <div className="flex items-center gap-2">
                  {(() => {
                    const fetchAllPages = async (
                      params: Parameters<typeof listBillingTransactions>[0],
                    ) => {
                      const pageSize = 500;
                      const first = await listBillingTransactions({ ...params, page: 1, limit: pageSize });
                      const totalPages = first.pagination?.totalPages ?? 1;
                      if (totalPages <= 1) return first.data;
                      const rest = await Promise.all(
                        Array.from({ length: totalPages - 1 }, (_, i) =>
                          listBillingTransactions({ ...params, page: i + 2, limit: pageSize }),
                        ),
                      );
                      return [...first.data, ...rest.flatMap((r) => r.data)];
                    };
                    const fetchAllAndExport = async (type: "excel" | "pdf") => {
                      const isExpat = employeeCategory === "EXPAT" ? true : employeeCategory === "LOCAL" ? false : undefined;
                      if (type === "excel") setExportingExcel(true); else setExportingPDF(true);
                      try {
                        const saved = reportVersion.data ? versionExportRows(reportVersion.data, employeeCategory) : null;
                        const rowsData = saved ? [] : await fetchAllPages({
                          billingPeriodId: period.id,
                          billingCategory: selectedCategory,
                          divisionCode: selectedDivision,
                          ...(selectedSubdivision ? { subdivisionCode: selectedSubdivision } : {}),
                          ...(isExpat !== undefined ? { isExpat } : {}),
                        });
                        const rows = saved?.rows ?? rowsData.map((tx, idx) => {
                          const entity = tx.candidate ?? tx.employee;
                          const selfVisa = entity?.visaImmigration?.find((v) => v.relationWithCandidate === "SELF") ?? entity?.visaImmigration?.[0];
                          const dojDate = getReportDojDate(selectedCategory, entity, selfVisa);
                          return {
                            no: idx + 1,
                            epf: entity?.employeeNo ?? "",
                            name: entity?.fullName ?? "",
                            nicOrPassport: entity?.nicOrPassport ?? "",
                            doj: dojDate ? formatReportDate(selectedCategory, dojDate) : "",
                            leIssuedDate: "",
                            expatOrLocal: entity?.isExpat ? "Expat" : "Local",
                          };
                        });
                        let approvals = reportApprovals;
                        if (approvals.length === 0 && selectedReport?.id) {
                          approvals = (await getBillingReportApprovals(selectedReport.id)).approvals;
                        }
                        const exportParams = {
                          category: selectedCategory as "HRM" | "ONB",
                          billingMonth: period.billingMonth,
                          endDate: period.endDate,
                          clientName: selectedDivisionInfo?.companyName ?? selectedDivision,
                          clientCode: selectedDivision,
                          clientDivision: selectedSubdivision || selectedDivision,
                          date: formatReportDate(selectedCategory, period.endDate),
                          rows,
                          approvalSignatures: buildApprovalSignatures(approvals),
                          employeeCategory,
                          lobName: await getBillingSubdivisionName(selectedDivision, selectedSubdivision),
                        };
                        if (type === "excel") exportExcel(exportParams); else exportPDF(exportParams);
                      } catch (err) {
                        toast.error(err instanceof Error ? err.message : "Export failed");
                      } finally {
                        if (type === "excel") setExportingExcel(false); else setExportingPDF(false);
                      }
                    };
                    return (
                      <>
                        <button
                          onClick={() => fetchAllAndExport("excel")}
                          disabled={exportingExcel}
                          className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-emerald-600 text-white hover:bg-emerald-700 text-xs font-semibold transition-colors shadow-sm disabled:opacity-60"
                        >
                          <Download size={13} /> {exportingExcel ? "Exporting…" : "Export Excel"}
                        </button>
                        <button
                          onClick={() => fetchAllAndExport("pdf")}
                          disabled={exportingPDF}
                          className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-rose-600 text-white hover:bg-rose-700 text-xs font-semibold transition-colors shadow-sm disabled:opacity-60"
                        >
                          <Download size={13} /> {exportingPDF ? "Exporting…" : "Export PDF"}
                        </button>
                      </>
                    );
                  })()}
                </div>
              </div>

              {/* Filters on detail view */}
              <div className="bg-gray-50 rounded-xl p-4 mb-4">
                <p className="text-xs font-semibold text-gray-500 uppercase tracking-wide mb-3">Filter report</p>
                <div className="flex flex-wrap items-end gap-3">
                  <div className="min-w-[140px]">
                    <label className="block text-xs font-medium text-gray-600 mb-1">Sub-Division</label>
                    <SearchableSelect
                      options={subdivisionOptions.map((code) => ({ value: code, label: code }))}
                      value={selectedSubdivision}
                      onValueChange={async (newSubdiv) => {
                        setSelectedSubdivision(newSubdiv);
                        fetchTransactionPage({ subdivision: newSubdiv, empCategory: employeeCategory, page: 1 });
                        // Find the matching report for the new subdivision, fetching from backend if not already loaded
                        let matchedReport = reports.find(
                          (r) => r.divisionCode === selectedDivision
                            && r.billingCategory === selectedCategory
                            && (r.subdivisionCode ?? "") === newSubdiv,
                        );
                        if (!matchedReport && period) {
                          try {
                            const res = await listBillingReports({
                              billingPeriodId: period.id,
                              billingCategory: selectedCategory,
                              divisionCode: selectedDivision,
                              subdivisionCode: newSubdiv,
                              limit: 1,
                              page: 1,
                            });
                            if (res.data.length > 0) {
                              matchedReport = res.data[0];
                              setReports((prev) => {
                                const exists = prev.some((r) => r.id === matchedReport!.id);
                                return exists ? prev : [...prev, matchedReport!];
                              });
                            }
                          } catch { /* ignore */ }
                        }
                      }}
                      placeholder="All Sub-Divisions"
                      width="var(--radix-popover-trigger-width)"
                    />
                  </div>
                  <div className="min-w-[140px]">
                    <label className="block text-xs font-medium text-gray-600 mb-1">Employee Category</label>
                    <SearchableSelect
                      options={[
                        { value: "", label: "All (Local + Expat)" },
                        { value: "LOCAL", label: "Local" },
                        { value: "EXPAT", label: "Expat" },
                      ]}
                      value={employeeCategory}
                      onValueChange={(v) => { const cat = v as "" | "LOCAL" | "EXPAT"; setEmployeeCategory(cat); fetchTransactionPage({ empCategory: cat, page: 1 }); }}
                      placeholder="All (Local + Expat)"
                      width="var(--radix-popover-trigger-width)"
                    />
                  </div>
                </div>
              </div>

              {selectedReport && (
                <BillingReportVersionPanel
                  report={selectedReport}
                  currentUser={currentUser}
                  version={reportVersion}
                  onReportChange={(updated) => setReports((prev) => prev.map((r) => r.id === updated.id ? updated : r))}
                />
              )}

              <div className="border border-gray-200 rounded-xl bg-white shadow-sm overflow-hidden text-sm">
                <div className="flex items-start justify-between px-6 pt-5 pb-3 border-b border-gray-100">
                  <div className="flex items-center gap-2">
                    <StatusBadge status={selectedReport?.status ?? "SUBMITTED"} />
                    {selectedSubdivision && (
                      <span className="text-xs text-gray-500 bg-gray-100 rounded-full px-2 py-0.5">
                        Sub-div: {selectedSubdivision}
                      </span>
                    )}
                    {employeeCategory && (
                      <span className="text-xs text-gray-500 bg-gray-100 rounded-full px-2 py-0.5">
                        {employeeCategory === "LOCAL" ? "Local" : "Expat"}
                      </span>
                    )}
                  </div>
                  <div className="text-right text-xs text-gray-500 leading-relaxed">
                    <p className="font-bold text-gray-800 text-sm">Port City BPO (Pvt) Ltd.</p>
                    <p>(Reg. No. PV 00286997)</p>
                    <p>2nd Floor, Aitken Spence Tower 2,</p>
                    <p>No 315, Vauxhall Street Colombo 02,</p>
                    <p>Sri Lanka</p>
                  </div>
                </div>

                <div className="bg-[#1e3a5f] text-white text-center py-3 px-6">
                  <p className="font-bold text-sm tracking-wide uppercase">
                    {(() => {
                      const month = formatBillingMonth(period.endDate.slice(0, 7));
                      const labels: Record<string, string> = {
                        HRM: `HUMAN RESOURCE MANAGEMENT FEE FOR ${month}`,
                        ONB: `ONBOARDING FEE FOR ${month}`,
                      };
                      return labels[selectedCategory] ?? `${selectedCategory} FOR ${month}`;
                    })()}
                  </p>
                </div>

                <div className="px-6 py-3 border-b border-gray-100 grid grid-cols-2 gap-x-8 gap-y-1 text-xs">
                  {[
                    ["Client Name", selectedDivisionInfo?.companyName ?? selectedDivision],
                    ["Client Code", selectedDivision],
                    ["Client Division", selectedSubdivision || selectedDivision],
                    ["Date", formatReportDate(selectedCategory, period.endDate)],
                  ].map(([label, val]) => (
                    <div key={String(label)} className="flex items-baseline gap-2">
                      <span className="font-semibold text-gray-700 w-28 shrink-0">{label}</span>
                      <span className="text-gray-400">:</span>
                      <span className="text-gray-800">{val}</span>
                    </div>
                  ))}
                </div>

                {reportVersion.data ? (
                  <BillingVersionRowsTable key={`${reportVersion.data.version}-${employeeCategory}`} category={selectedCategory} data={reportVersion.data} employeeCategory={employeeCategory} />
                ) : (
                <>
                <div className="overflow-x-auto">
                  <table className="w-full text-xs">
                    <thead>
                      <tr className="bg-[#1e3a5f] text-white">
                        <th className="px-3 py-2.5 text-center font-semibold w-10">No</th>
                        <th className="px-3 py-2.5 text-left font-semibold">EPF</th>
                        <th className="px-3 py-2.5 text-left font-semibold">Name</th>
                        <th className="px-3 py-2.5 text-left font-semibold">NIC / Passport</th>
                        <th className="px-3 py-2.5 text-left font-semibold">{selectedCategory === "ONB" ? "DOJ/HC" : "DOJ"}</th>
                        <th className="px-3 py-2.5 text-center font-semibold">Expat / Local</th>
                      </tr>
                    </thead>
                    <tbody>
                      {transactions.map((tx, idx) => {
                        const entity = tx.candidate ?? tx.employee;
                        const selfVisa = entity?.visaImmigration?.find((v) => v.relationWithCandidate === "SELF") ?? entity?.visaImmigration?.[0];
                        const isExpat = entity?.isExpat ?? false;
                        const rowNo = (detailPage - 1) * detailLimit + idx + 1;
                        const dojDate = getReportDojDate(selectedCategory, entity, selfVisa);
                        const doj = dojDate ? formatReportDate(selectedCategory, dojDate) : "—";
                        return (
                          <tr key={tx.id} className={idx % 2 === 0 ? "bg-[#f5f7fa]" : "bg-white"}>
                            <td className="px-3 py-2 text-center text-gray-500">{rowNo}</td>
                            <td className="px-3 py-2 font-mono text-gray-700">{entity?.employeeNo ?? "—"}</td>
                            <td className="px-3 py-2 font-medium text-gray-800">{entity?.fullName ?? "—"}</td>
                            <td className="px-3 py-2 font-mono text-gray-700">{entity?.nicOrPassport ?? "—"}</td>
                            <td className="px-3 py-2 text-gray-600">{doj}</td>
                            <td className="px-3 py-2 text-center">
                              <span className={`inline-block px-2 py-0.5 rounded-full text-[10px] font-semibold ${isExpat ? "bg-purple-100 text-purple-700" : "bg-green-100 text-green-700"}`}>
                                {isExpat ? "Expat" : "Local"}
                              </span>
                            </td>
                          </tr>
                        );
                      })}
                    </tbody>
                  </table>
                </div>

                <div className="px-6 py-4 border-t border-gray-100 flex justify-end">
                  <div className="bg-blue-50 rounded-lg px-5 py-3 text-xs min-w-48">
                    <p className="font-bold text-[#1e3a5f] text-center mb-2 uppercase tracking-wide text-[11px]">Breakdown</p>
                    <div className="space-y-1">
                      <div className="flex justify-between gap-8">
                        <span className="text-gray-600">Number of Locals</span>
                        <span className="font-semibold text-gray-800">{detailPagination.localCount}</span>
                      </div>
                      <div className="flex justify-between gap-8">
                        <span className="text-gray-600">Number of Expats</span>
                        <span className="font-semibold text-gray-800">{detailPagination.expatCount}</span>
                      </div>
                      <div className="flex justify-between gap-8 border-t border-blue-200 pt-1 mt-1">
                        <span className="font-bold text-[#1e3a5f]">Total</span>
                        <span className="font-bold text-[#1e3a5f]">{detailPagination.total}</span>
                      </div>
                    </div>
                  </div>
                </div>

                <div className="px-6 py-2 bg-gray-50 border-t border-gray-100 flex items-center justify-between text-xs text-gray-400">
                  <span>
                    {detailPagination.total} employee{detailPagination.total !== 1 ? "s" : ""} total
                  </span>
                  {detailPagination.totalPages > 1 && (
                    <div className="flex items-center gap-1">
                      <span className="text-gray-500">
                        Showing {(detailPage - 1) * detailLimit + 1}–
                        {Math.min(detailPage * detailLimit, detailPagination.total)} of {detailPagination.total}
                      </span>
                      <button
                        onClick={() => fetchTransactionPage({ page: detailPage - 1 })}
                        disabled={detailPage === 1 || loadingDetail}
                        className="p-1 rounded hover:bg-gray-200 disabled:opacity-40 disabled:cursor-not-allowed"
                      >
                        <ChevronLeft size={14} />
                      </button>
                      <span className="px-1 text-gray-600 font-medium">
                        Page {detailPage} of {detailPagination.totalPages}
                      </span>
                      <button
                        onClick={() => fetchTransactionPage({ page: detailPage + 1 })}
                        disabled={detailPage === detailPagination.totalPages || loadingDetail}
                        className="p-1 rounded hover:bg-gray-200 disabled:opacity-40 disabled:cursor-not-allowed"
                      >
                        <ChevronRight size={14} />
                      </button>
                    </div>
                  )}
                </div>
                </>
                )}
              </div>

              <BillingApprovalSection
                report={selectedReport ?? null}
                currentUser={currentUser}
                onStatusChange={(updatedReport) => {
                  setReports((prev) => prev.map((r) => r.id === updatedReport.id ? updatedReport : r));
                  getBillingReportApprovals(updatedReport.id)
                    .then((res) => setReportApprovals(res.approvals))
                    .catch(() => {});
                }}
              />
            </>
          )}
        </div>
      </div>
    </div>
  );
}