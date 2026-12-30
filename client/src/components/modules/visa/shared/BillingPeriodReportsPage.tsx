"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import { FileText, ArrowLeft, Download, RefreshCw, ChevronLeft, ChevronRight } from "lucide-react";
import Link from "next/link";
import { useParams, useSearchParams } from "next/navigation";
import { exportExcel, exportPDF, type ExportRow } from "@/app/(dashboard)/super-admin/billing-periods/billingExport";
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
import { useBillingReportVersion, useMatchedBillingReport, versionExportRows } from "@/components/modules/billing/useBillingReportVersion";
import BillingReportVersionPanel from "@/components/modules/billing/BillingReportVersionPanel";
import BillingVersionRowsTable from "@/components/modules/billing/BillingVersionRowsTable";
import { SearchableSelect } from "@/components/ui/searchable-select";
import { formatBillingMonth, formatDateShort as formatDate } from "@/utils/date-format";
import { getRvpRemark, getVisaDuration } from "@/utils/rvpRemark";
import { buildEmployeeRows, buildDependentRows, formatReportDate, getReportDojDate } from "@/utils/rvpExportRows";
import { buildApprovalSignatures } from "@/utils/billingApprover";

const DEFAULT_CATEGORIES = ["LEP", "RVP"];

const STATUS_STYLES: Record<string, string> = {
  DRAFT: "bg-gray-100 text-gray-600",
  SUBMITTED: "bg-blue-50 text-blue-700",
  IN_PROGRESS: "bg-indigo-50 text-indigo-700",
  APPROVED: "bg-green-50 text-green-700",
  REJECTED: "bg-red-50 text-red-700",
};

const STATUS_LABELS: Record<string, string> = {
  DRAFT: "Draft",
  SUBMITTED: "Submitted",
  IN_PROGRESS: "In Progress",
  APPROVED: "Approved",
  REJECTED: "Rejected",
};

function StatusBadge({ status }: { status: string }) {
  return (
    <span className={`inline-block px-2 py-0.5 rounded-full text-xs font-semibold ${STATUS_STYLES[status] ?? "bg-gray-100 text-gray-500"}`}>
      {STATUS_LABELS[status] ?? status}
    </span>
  );
}

const CATEGORY_LABELS: Record<string, string> = {
  LEP: "Landing Endorsement Processing",
  RVP: "Resident Visa Processing",
  ONB: "Onboarding",
  HRM: "HR Management",
  HR_REVENUE: "HR Revenue Report",
  VISA_REVENUE: "Visa Revenue Report",
};

// viewOnly: hides Generate Reports plus the approval and version actions, whatever the user's role.
export default function BillingPeriodReportsPage({ basePath, allowedCategories = DEFAULT_CATEGORIES, readonlyFields = false, hideGenerate = false, viewOnly = false }: { basePath: string; allowedCategories?: string[]; readonlyFields?: boolean; hideGenerate?: boolean; viewOnly?: boolean }) {
  const params = useParams();
  const searchParams = useSearchParams();
  const periodId = typeof params?.periodId === "string" ? params.periodId : "";

  // Pre-selected division/category/subdivision passed from the approvals list
  const preselectedDivision = searchParams?.get("division") ?? "";
  const preselectedCategory = searchParams?.get("category") ?? "";
  const preselectedSubdivision = searchParams?.get("subdivision") ?? "";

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
  const [selectedSubdivision, setSelectedSubdivision] = useState("");
  const [viewMode, setViewMode] = useState<"filter" | "detail">("filter");
  const [transactions, setTransactions] = useState<BillingTransaction[]>([]);
  const [loadingDetail, setLoadingDetail] = useState(false);
  const [exportingExcel, setExportingExcel] = useState(false);
  const [exportingPDF, setExportingPDF] = useState(false);

  const [detailPage, setDetailPage] = useState(1);
  const detailLimit = 20;
  const [detailPagination, setDetailPagination] = useState({ page: 1, limit: detailLimit, total: 0, totalPages: 0 });
  // Dependents are separate BillingTransaction rows now (see billingEngine.service.ts),
  // each with their own period eligibility — so they paginate independently of employees.
  const [dependentTransactions, setDependentTransactions] = useState<BillingTransaction[]>([]);
  const [dependentPage, setDependentPage] = useState(1);
  const [loadingDependents, setLoadingDependents] = useState(false);
  const [dependentPagination, setDependentPagination] = useState({ page: 1, limit: detailLimit, total: 0, totalPages: 0 });
  const [subdivisionOptions, setSubdivisionOptions] = useState<string[]>([]);
  const [currentUser, setCurrentUser] = useState<{
    id: string; role: string; name?: string; email?: string;
    getDivisionDetails?: { productCode: string; subdivisions?: { lobCode: string }[] }[];
  } | null>(null);
  const [reportApprovals, setReportApprovals] = useState<BillingApprovalRecord[]>([]);
  const [detailTab, setDetailTab] = useState<"employee" | "dependents">("employee");
  const autoTriggered = useRef(false);

  const { selectedReport, ensureReport, syncFetchedReport } = useMatchedBillingReport(period?.id, reports, {
    divisionCode: selectedDivision,
    subdivisionCode: selectedSubdivision,
    billingCategory: selectedCategory,
  });
  const actingUser = viewOnly ? null : currentUser;
  const reportVersion = useBillingReportVersion(selectedReport, actingUser?.role);

  useEffect(() => {
    if (!selectedReport?.id) { setReportApprovals([]); return; }
    getBillingReportApprovals(selectedReport.id)
      .then((res) => setReportApprovals(res.approvals))
      .catch(() => {});
  }, [selectedReport?.id]);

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
      .catch((err) => toast.error(err instanceof Error ? err.message : "Failed to load billing period"))
      .finally(() => setPeriodLoading(false));
  }, [periodId]);

  useEffect(() => {
    if (!selectedDivision) { setSubdivisionOptions([]); setSelectedSubdivision(""); return; }
    getBillingSubdivisions(selectedDivision)
      .then((options) => {
        setSubdivisionOptions(options);
        if (preselectedSubdivision && options.includes(preselectedSubdivision)) {
          setSelectedSubdivision(preselectedSubdivision);
        } else if (preselectedDivision) {
          const userMatch = options.find((o) => userSubdivisionCodes.has(o));
          if (userMatch) setSelectedSubdivision(userMatch);
          else if (options.length === 1) setSelectedSubdivision(options[0]);
        }
      })
      .catch(() => {});
  }, [selectedDivision]);

  useEffect(() => {
    if (!preselectedDivision || !preselectedCategory || autoTriggered.current) return;
    if (!selectedDivision || !selectedCategory) return;
    if (loading || !reports.length) return;
    if (preselectedSubdivision && !selectedSubdivision) return;
    autoTriggered.current = true;
    fetchTransactionPage({ page: 1, goToDetail: true });
    ensureReport();
  }, [selectedSubdivision, loading, reports.length]);

  useEffect(() => {
    if (!period) return;
    setLoading(true);
    Promise.all([
      listBillingReports({ billingPeriodId: period.id, page: reportPage, limit: reportLimit, billingCategory: allowedCategories.join(","), ...(preselectedDivision ? { divisionCode: preselectedDivision } : {}) }),
      getSuperAdminDivisionsForFilter(),
    ])
      .then(([reportsRes, divs]) => {
        setReports(reportsRes.data);
        setReportPagination(reportsRes.pagination);
        setDivisions(divs);
      })
      .catch((err) => toast.error(err instanceof Error ? err.message : "Failed to load"))
      .finally(() => setLoading(false));
  }, [period?.id, reportPage]);


  const userDivisionCodes = useMemo(() =>
    new Set((currentUser?.getDivisionDetails ?? []).map((d) => d.productCode)),
  [currentUser]);

  const userSubdivisionCodes = useMemo(() =>
    new Set((currentUser?.getDivisionDetails ?? []).flatMap((d) => (d.subdivisions ?? []).map((s) => s.lobCode))),
  [currentUser]);

  const visibleReports = useMemo(() =>
    userDivisionCodes.size > 0
      ? reports.filter((r) => {
          if (!userDivisionCodes.has(r.divisionCode)) return false;
          if (userSubdivisionCodes.size > 0) return userSubdivisionCodes.has(r.subdivisionCode);
          return true;
        })
      : reports,
  [reports, userDivisionCodes, userSubdivisionCodes]);

  const availableDivisions = useMemo(() => {
    const pool = userDivisionCodes.size > 0 ? divisions.filter((d) => userDivisionCodes.has(d.productCode)) : divisions;
    return pool.map((d) => ({ code: d.productCode, name: d.companyName }));
  }, [divisions, userDivisionCodes]);

  const availableCategories = useMemo(
    () => (selectedDivision ? allowedCategories : []),
    [selectedDivision, allowedCategories],
  );

  const selectedDivisionInfo = divisions.find((d) => d.productCode === selectedDivision);

  const showDependentsTab = selectedCategory === "LEP" || selectedCategory === "RVP";

  useEffect(() => {
    setDetailTab("employee");
  }, [selectedCategory, selectedSubdivision, viewMode]);

  const handleGenerate = async () => {
    if (!period) return;
    setGenerating(true);
    try {
      const result = await generateBillingReports(period.id);
      const parts = [];
      if (result.created) parts.push(`${result.created} created`);
      toast.success(parts.length ? `Reports generated — ${parts.join(", ")}` : "No new reports to generate");
      setReportPage(1);
      const reportsRes = await listBillingReports({ billingPeriodId: period.id, page: 1, limit: reportLimit, billingCategory: allowedCategories.join(",") });
      setReports(reportsRes.data);
      setReportPagination(reportsRes.pagination);
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Failed to generate reports");
    } finally { setGenerating(false); }
  };

  const fetchTransactionPage = async (opts: {
    subdivision?: string;
    page?: number;
    goToDetail?: boolean;
  }) => {
    if (!period || !selectedDivision || !selectedCategory) {
      toast.error("Please select both a division and a category");
      return;
    }
    const { subdivision = selectedSubdivision, page: pageNum = 1, goToDetail = false } = opts;

    setLoadingDetail(true);
    setDetailPage(pageNum);
    try {
      const res = await listBillingTransactions({
        billingPeriodId: period.id,
        billingCategory: selectedCategory,
        divisionCode: selectedDivision,
        page: pageNum,
        limit: detailLimit,
        isDependent: false,
        ...(subdivision ? { subdivisionCode: subdivision } : {}),
      });
      setTransactions(res.data);
      setDetailPagination(res.pagination);
      if (goToDetail) setViewMode("detail");
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Failed to load employees");
    } finally {
      setLoadingDetail(false);
    }

    if (selectedCategory === "LEP" || selectedCategory === "RVP") {
      fetchDependentPage({ subdivision, page: 1 });
    } else {
      setDependentTransactions([]);
      setDependentPagination({ page: 1, limit: detailLimit, total: 0, totalPages: 0 });
    }
  };

  // Dependents are separate transaction rows (own period eligibility), so they're
  // fetched and paginated independently of the employee list above.
  const fetchDependentPage = async (opts: { subdivision?: string; page?: number }) => {
    if (!period || !selectedDivision || !selectedCategory) return;
    const { subdivision = selectedSubdivision, page: pageNum = 1 } = opts;
    setLoadingDependents(true);
    setDependentPage(pageNum);
    try {
      const res = await listBillingTransactions({
        billingPeriodId: period.id,
        billingCategory: selectedCategory,
        divisionCode: selectedDivision,
        page: pageNum,
        limit: detailLimit,
        isDependent: true,
        ...(subdivision ? { subdivisionCode: subdivision } : {}),
      });
      setDependentTransactions(res.data);
      setDependentPagination(res.pagination);
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Failed to load dependents");
    } finally {
      setLoadingDependents(false);
    }
  };

  const handleViewReport = () => Promise.all([
    fetchTransactionPage({ page: 1, goToDetail: true }),
    ensureReport(),
  ]);

  if (periodLoading || !periodId) {
    return <div className="max-w-4xl mx-auto py-12 text-center text-gray-500">Loading billing period...</div>;
  }
  if (!period) {
    return (
      <div className="max-w-4xl mx-auto py-12">
        <p className="text-red-600 mb-4">Billing period not found.</p>
        <Link href={`${basePath}/billing-periods`} className="text-sm font-medium text-blue-600 hover:underline">← Back to Billing Periods</Link>
      </div>
    );
  }

  return (
    <div className="max-w-4xl mx-auto">
      <div className="mb-6 flex items-center justify-between">
        <div className="flex items-center gap-3">
          <Link href={`${basePath}/billing-periods`} className="p-1.5 rounded-lg text-gray-500 hover:bg-gray-100 transition-colors" title="Back to Billing Periods">
            <ArrowLeft size={20} />
          </Link>
          <div>
            <h1 className="text-xl font-semibold text-gray-900 flex items-center gap-2">
              <FileText size={20} className="text-blue-500" /> Billing Reports
            </h1>
            <p className="text-sm text-gray-500 mt-0.5">{period.billingMonth} · {formatDate(period.startDate)} – {formatDate(period.endDate)}</p>
          </div>
        </div>
        {!hideGenerate && !viewOnly && (
          <button onClick={handleGenerate} disabled={generating}
            className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-blue-600 text-white hover:bg-blue-700 disabled:opacity-50 text-xs font-medium transition-colors">
            <RefreshCw size={13} className={generating ? "animate-spin" : ""} />
            {generating ? "Generating..." : "Generate Reports"}
          </button>
        )}
      </div>

      <div className="bg-white rounded-xl shadow border border-gray-100 overflow-hidden">
        <div className="px-6 py-5">
          {loading ? (
            <p className="text-center text-gray-400 py-12">Loading reports...</p>
          ) : viewMode === "filter" ? (
            reports.length === 0 ? (
              <div className="text-center py-12">
                <FileText size={40} className="mx-auto text-gray-200 mb-3" />
                <p className="text-gray-500 font-medium">No LE or RV billing reports yet</p>
                <p className="text-sm text-gray-400 mt-1">Run billing to generate report snapshots.</p>
              </div>
            ) : (
              <>
                <div className="bg-gray-50 rounded-xl p-4 mb-5">
                  <p className="text-xs font-semibold text-gray-500 uppercase tracking-wide mb-3">Filter Report</p>
                  <div className="grid grid-cols-2 gap-3">
                    <div>
                      <label className="block text-xs font-medium text-gray-600 mb-1">Division</label>
                      {(readonlyFields && preselectedDivision) ? (
                        <div className="w-full border border-gray-200 rounded-lg px-3 py-2 text-sm bg-gray-100 text-gray-700 cursor-not-allowed select-none">
                          {(() => { const d = availableDivisions.find((d) => d.code === selectedDivision); return d ? `${d.code} — ${d.name}` : selectedDivision; })()}
                        </div>
                      ) : (
                        <SearchableSelect
                          options={availableDivisions.map((d) => ({ value: d.code, label: `${d.code} — ${d.name}` }))}
                          value={selectedDivision}
                          onValueChange={(v) => { setSelectedDivision(v); setSelectedCategory(""); setSelectedSubdivision(""); }}
                          placeholder="Select division..."
                          width="var(--radix-popover-trigger-width)"
                        />
                      )}
                    </div>
                    <div>
                      <label className="block text-xs font-medium text-gray-600 mb-1">Sub-Division</label>
                      {(readonlyFields && preselectedDivision) ? (
                        <div className="w-full border border-gray-200 rounded-lg px-3 py-2 text-sm bg-gray-100 text-gray-700 cursor-not-allowed select-none">
                          {selectedSubdivision || "All Sub-Divisions"}
                        </div>
                      ) : (
                        <SearchableSelect
                          options={subdivisionOptions.map((code) => ({ value: code, label: code }))}
                          value={selectedSubdivision}
                          onValueChange={setSelectedSubdivision}
                          placeholder="All Sub-Divisions"
                          disabled={!selectedDivision}
                          width="var(--radix-popover-trigger-width)"
                        />
                      )}
                    </div>
                    <div className="col-span-2">
                      <label className="block text-xs font-medium text-gray-600 mb-1">Report Type</label>
                      {(readonlyFields && preselectedCategory) ? (
                        <div className="w-full border border-gray-200 rounded-lg px-3 py-2 text-sm bg-gray-100 text-gray-700 cursor-not-allowed select-none">
                          {selectedCategory} — {CATEGORY_LABELS[selectedCategory] ?? selectedCategory}
                        </div>
                      ) : (
                        <SearchableSelect
                          options={availableCategories.map((cat) => ({ value: cat, label: `${cat} — ${CATEGORY_LABELS[cat] ?? cat}` }))}
                          value={selectedCategory}
                          onValueChange={setSelectedCategory}
                          placeholder="Select category..."
                          disabled={!selectedDivision}
                          width="var(--radix-popover-trigger-width)"
                        />
                      )}
                    </div>
                  </div>
                  <div className="flex justify-end mt-3">
                    <button onClick={handleViewReport} disabled={!selectedDivision || !selectedCategory || loadingDetail}
                      className="inline-flex items-center gap-1.5 px-4 py-2 rounded-lg bg-gray-900 text-white text-sm font-medium hover:bg-gray-800 disabled:opacity-40 transition-colors">
                      {loadingDetail ? "Loading..." : "View Report"}
                    </button>
                  </div>
                </div>

                <p className="text-xs font-semibold text-gray-500 uppercase tracking-wide mb-2">
                  {allowedCategories.length > 2
                    ? "Billing Reports"
                    : `${allowedCategories.map((c) => CATEGORY_LABELS[c] ?? c).join(" & ")} Reports`}
                </p>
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
                    {visibleReports.filter((r) => r.divisionCode !== "HR_REVENUE" && r.divisionCode !== "VISA_REVENUE").map((report) => (
                      <tr key={report.id} className="hover:bg-gray-50 cursor-pointer transition-colors"
                        onClick={() => { setSelectedDivision(report.divisionCode); setSelectedSubdivision(report.subdivisionCode); setSelectedCategory(report.billingCategory); }}>
                        <td className="py-3 pr-3 font-medium text-gray-800">{report.divisionCode}</td>
                        <td className="py-3 pr-3 text-gray-600">{report.subdivisionCode || "—"}</td>
                        <td className="py-3 pr-3 text-gray-600">{report.billingCategory}</td>
                        <td className="py-3 pr-3 text-center text-gray-600">{report.employeeCount}</td>
                        <td className="py-3 text-center"><StatusBadge status={report.status} /></td>
                      </tr>
                    ))}
                  </tbody>
                </table>

                {reportPagination.totalPages > 1 && (
                  <div className="mt-4 pt-4 border-t border-gray-100 flex items-center justify-between text-sm text-gray-600">
                    <span>Showing {(reportPagination.page - 1) * reportLimit + 1}–{Math.min(reportPagination.page * reportLimit, reportPagination.total)} of {reportPagination.total}</span>
                    <div className="flex items-center gap-1">
                      <button onClick={() => setReportPage((p) => Math.max(1, p - 1))} disabled={reportPagination.page === 1}
                        className="p-1.5 rounded-lg hover:bg-gray-100 disabled:opacity-40 disabled:cursor-not-allowed"><ChevronLeft size={16} /></button>
                      {Array.from({ length: reportPagination.totalPages }, (_, i) => i + 1)
                        .filter((p) => p === 1 || p === reportPagination.totalPages || Math.abs(p - reportPagination.page) <= 1)
                        .reduce<(number | "...")[]>((acc, p, idx, arr) => {
                          if (idx > 0 && p - (arr[idx - 1] as number) > 1) acc.push("...");
                          acc.push(p); return acc;
                        }, [])
                        .map((item, idx) =>
                          item === "..." ? <span key={`e-${idx}`} className="px-1">…</span> : (
                            <button key={item} onClick={() => setReportPage(item as number)}
                              className={`w-8 h-8 rounded-lg text-sm font-medium ${reportPagination.page === item ? "bg-gray-900 text-white" : "hover:bg-gray-100"}`}>
                              {item}
                            </button>
                          )
                        )}
                      <button onClick={() => setReportPage((p) => Math.min(reportPagination.totalPages, p + 1))} disabled={reportPagination.page === reportPagination.totalPages}
                        className="p-1.5 rounded-lg hover:bg-gray-100 disabled:opacity-40 disabled:cursor-not-allowed"><ChevronRight size={16} /></button>
                    </div>
                  </div>
                )}
              </>
            )
          ) : (
            <>
              <div className="flex flex-wrap items-center justify-between gap-4 mb-4">
                <button onClick={() => setViewMode("filter")}
                  className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-gray-600 hover:bg-gray-100 text-sm font-medium transition-colors">
                  <ArrowLeft size={16} /> Back to reports list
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
                      if (type === "excel") setExportingExcel(true); else setExportingPDF(true);
                      try {
                        const saved = reportVersion.data ? versionExportRows(reportVersion.data) : null;
                        const [employeeData, dependentData] = saved ? [[], []] : await Promise.all([
                          fetchAllPages({
                            billingPeriodId: period.id,
                            billingCategory: selectedCategory,
                            divisionCode: selectedDivision,
                            isDependent: false,
                            ...(selectedSubdivision ? { subdivisionCode: selectedSubdivision } : {}),
                          }),
                          showDependentsTab
                            ? fetchAllPages({
                                billingPeriodId: period.id,
                                billingCategory: selectedCategory,
                                divisionCode: selectedDivision,
                                isDependent: true,
                                ...(selectedSubdivision ? { subdivisionCode: selectedSubdivision } : {}),
                              })
                            : Promise.resolve([]),
                        ]);
                        const rows = saved?.rows ?? buildEmployeeRows(employeeData, period.startDate, period.endDate, selectedCategory);
                        const dependentRows = saved?.dependentRows ?? buildDependentRows(dependentData, period.startDate, period.endDate);
                        let approvals = reportApprovals;
                        if (approvals.length === 0 && selectedReport?.id) {
                          const fresh = await getBillingReportApprovals(selectedReport.id);
                          approvals = fresh.approvals;
                          setReportApprovals(fresh.approvals);
                        }
                        const exportParams = {
                          category: selectedCategory as "HRM" | "LEP" | "RVP" | "ONB",
                          billingMonth: period.billingMonth,
                          endDate: period.endDate,
                          clientName: selectedDivisionInfo?.companyName ?? selectedDivision,
                          clientCode: selectedDivision,
                          clientDivision: selectedReport?.subdivisionCode || selectedSubdivision,
                          date: formatReportDate(selectedCategory, period.endDate),
                          rows,
                          dependentRows,
                          approvalSignatures: buildApprovalSignatures(approvals),
                          lobName: await getBillingSubdivisionName(selectedDivision, selectedReport?.subdivisionCode || selectedSubdivision),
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
                        <button onClick={() => fetchAllAndExport("excel")} disabled={exportingExcel}
                          className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-emerald-600 text-white hover:bg-emerald-700 text-xs font-semibold transition-colors shadow-sm disabled:opacity-60">
                          <Download size={13} /> {exportingExcel ? "Exporting..." : "Export Excel"}
                        </button>
                        <button onClick={() => fetchAllAndExport("pdf")} disabled={exportingPDF}
                          className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-rose-600 text-white hover:bg-rose-700 text-xs font-semibold transition-colors shadow-sm disabled:opacity-60">
                          <Download size={13} /> {exportingPDF ? "Exporting..." : "Export PDF"}
                        </button>
                      </>
                    );
                  })()}
                </div>
              </div>

              <div className="bg-gray-50 rounded-xl p-4 mb-4">
                <p className="text-xs font-semibold text-gray-500 uppercase tracking-wide mb-3">Filter report</p>
                <div className="flex flex-wrap items-end gap-3">
                  <div className="min-w-[140px]">
                    <label className="block text-xs font-medium text-gray-600 mb-1">Sub-Division</label>
                    {readonlyFields ? (
                      <div className="w-full border border-gray-200 rounded-lg px-3 py-2 text-sm bg-gray-100 text-gray-700 cursor-not-allowed select-none">
                        {selectedSubdivision || "All Sub-Divisions"}
                      </div>
                    ) : (
                      <SearchableSelect
                        options={subdivisionOptions.map((code) => ({ value: code, label: code }))}
                        value={selectedSubdivision}
                        onValueChange={(newSubdiv) => {
                          setSelectedSubdivision(newSubdiv);
                          fetchTransactionPage({ subdivision: newSubdiv, page: 1 });
                          ensureReport({ subdivisionCode: newSubdiv });
                        }}
                        placeholder="All Sub-Divisions"
                        width="var(--radix-popover-trigger-width)"
                      />
                    )}
                  </div>
                </div>
              </div>

              {selectedReport && (
                <BillingReportVersionPanel
                  report={selectedReport}
                  currentUser={actingUser}
                  version={reportVersion}
                  onReportChange={(updated) => {
                    setReports((prev) => prev.map((r) => r.id === updated.id ? updated : r));
                    syncFetchedReport(updated);
                  }}
                />
              )}

              <div className="border border-gray-200 rounded-xl bg-white shadow-sm overflow-hidden text-sm">
                <div className="flex items-start justify-between px-6 pt-5 pb-3 border-b border-gray-100">
                  <div className="flex items-center gap-2">
                    <StatusBadge status={selectedReport?.status ?? "SUBMITTED"} />
                    {selectedSubdivision && (
                      <span className="text-xs text-gray-500 bg-gray-100 rounded-full px-2 py-0.5">Sub-div: {selectedSubdivision}</span>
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
                      const month = formatBillingMonth(period.billingMonth);
                      const labels: Record<string, string> = { LEP: `VISA FEE FOR ${month}`, RVP: `VISA FEE FOR ${month}`, ONB: `ONBOARDING FEE FOR ${month}`, HRM: `HUMAN RESOURCE MANAGEMENT FEE FOR ${month}` };
                      return labels[selectedCategory] ?? `${selectedCategory} FOR ${month}`;
                    })()}
                  </p>
                </div>

                <div className="px-6 py-3 border-b border-gray-100 grid grid-cols-2 gap-x-8 gap-y-1 text-xs">
                  {[
                    ["Client Name", selectedDivisionInfo?.companyName ?? selectedDivision],
                    ["Client Code", selectedDivision],
                    ["Client Division", selectedReport?.subdivisionCode || selectedSubdivision],
                    ["Date", formatReportDate(selectedCategory, period.endDate)],
                  ].map(([label, val]) => (
                    <div key={String(label)} className="flex items-baseline gap-2">
                      <span className="font-semibold text-gray-700 w-28 shrink-0">{label}</span>
                      <span className="text-gray-400">:</span>
                      <span className="text-gray-800">{val}</span>
                    </div>
                  ))}
                </div>

                {selectedCategory === "LEP" && (
                  <div className="px-6 py-2 border-b border-gray-100 bg-blue-50">
                    <p className="text-xs font-semibold text-blue-800 uppercase tracking-wide">Landing Endorsement Issued</p>
                  </div>
                )}

                {selectedCategory === "RVP" && (
                  <div className="px-6 py-2 border-b border-gray-100 bg-blue-50">
                    <p className="text-xs font-semibold text-blue-800 uppercase tracking-wide">Resident Visa Stamped</p>
                  </div>
                )}

                {reportVersion.data ? (
                  <BillingVersionRowsTable key={reportVersion.data.version} category={selectedCategory} data={reportVersion.data} />
                ) : (
                <>
                {showDependentsTab && (
                  <div className="flex items-center gap-1 px-6 pt-3 border-b border-gray-100">
                    {([
                      ["employee", "Employee"],
                      ["dependents", "Dependents"],
                    ] as const).map(([key, label]) => (
                      <button key={key} onClick={() => setDetailTab(key)}
                        className={`px-3 py-1.5 text-xs font-semibold rounded-t-lg border-b-2 transition-colors ${
                          detailTab === key
                            ? "border-blue-600 text-blue-700 bg-blue-50/60"
                            : "border-transparent text-gray-500 hover:text-gray-700"
                        }`}>
                        {label} {key === "employee" ? `(${detailPagination.total})` : `(${dependentPagination.total})`}
                      </button>
                    ))}
                  </div>
                )}

                {detailTab === "employee" && (
                  <div className="overflow-x-auto">
                    <table className="w-full text-xs">
                      <thead>
                        <tr className="bg-[#1e3a5f] text-white">
                          <th className="px-3 py-2.5 text-center font-semibold w-10">No</th>
                          <th className="px-3 py-2.5 text-left font-semibold">EPF</th>
                          <th className="px-3 py-2.5 text-left font-semibold">Name</th>
                          <th className="px-3 py-2.5 text-left font-semibold">NIC / Passport</th>
                          {selectedCategory === "LEP" && <th className="px-3 py-2.5 text-left font-semibold">LE Issued Date</th>}
                          {selectedCategory !== "LEP" && (
                            <th className="px-3 py-2.5 text-left font-semibold">{selectedCategory === "ONB" ? "DOJ/HC" : "DOJ"}</th>
                          )}
                          {selectedCategory === "RVP" && (
                            <>
                              <th className="px-3 py-2.5 text-left font-semibold">Remark</th>
                              <th className="px-3 py-2.5 text-left font-semibold">Visa Duration</th>
                            </>
                          )}
                        </tr>
                      </thead>
                      <tbody>
                        {transactions.map((tx, idx) => {
                          const entity = tx.candidate ?? tx.employee;
                          const selfVisa = entity?.visaImmigration?.find((v) => v.relationWithCandidate === "SELF") ?? entity?.visaImmigration?.[0];
                          const leIssueDate = tx.billedLeDate ?? selfVisa?.landingEndorsementReissuedDate ?? selfVisa?.landingEndorsementIssuedDate;
                          const dojDate = getReportDojDate(selectedCategory, entity, selfVisa);
                          const rowNo = (detailPage - 1) * detailLimit + idx + 1;
                          return (
                            <tr key={tx.id} className={idx % 2 === 0 ? "bg-[#f5f7fa]" : "bg-white"}>
                              <td className="px-3 py-2 text-center text-gray-500">{rowNo}</td>
                              <td className="px-3 py-2 font-mono text-gray-700">{entity?.employeeNo ?? "—"}</td>
                              <td className="px-3 py-2 font-medium text-gray-800">{entity?.fullName ?? "—"}</td>
                              <td className="px-3 py-2 font-mono text-gray-700">{entity?.nicOrPassport ?? "—"}</td>
                              {selectedCategory === "LEP" && (
                                <td className="px-3 py-2 text-gray-600">{leIssueDate ? formatDate(leIssueDate) : "—"}</td>
                              )}
                              {selectedCategory !== "LEP" && (
                                <td className="px-3 py-2 text-gray-600">{dojDate ? formatReportDate(selectedCategory, dojDate) : "—"}</td>
                              )}
                              {selectedCategory === "RVP" && (
                                <>
                                  <td className="px-3 py-2 text-gray-600">{getRvpRemark(selfVisa, period.startDate, period.endDate, tx.billedRv, tx.penalties)}</td>
                                  <td className="px-3 py-2 text-gray-600">{getVisaDuration(tx.billedRv, selfVisa, tx.penalties)}</td>
                                </>
                              )}
                            </tr>
                          );
                        })}
                      </tbody>
                    </table>
                  </div>
                )}

                {detailTab === "dependents" && (
                  <div className="overflow-x-auto">
                    <table className="w-full text-xs">
                      <thead>
                        <tr className="bg-[#1e3a5f] text-white">
                          <th className="px-3 py-2.5 text-center font-semibold w-10">No</th>
                          <th className="px-3 py-2.5 text-left font-semibold">EPF</th>
                          <th className="px-3 py-2.5 text-left font-semibold">Name</th>
                          <th className="px-3 py-2.5 text-left font-semibold">NIC / Passport</th>
                          {selectedCategory !== "LEP" && <th className="px-3 py-2.5 text-left font-semibold">DOJ</th>}
                          {selectedCategory === "LEP" && <th className="px-3 py-2.5 text-left font-semibold">LE Issued Date</th>}
                          {selectedCategory === "RVP" && (
                            <>
                              <th className="px-3 py-2.5 text-left font-semibold">Remark</th>
                              <th className="px-3 py-2.5 text-left font-semibold">Visa Duration</th>
                            </>
                          )}
                        </tr>
                      </thead>
                      <tbody>
                        {dependentTransactions.length === 0 ? (
                          <tr>
                            <td colSpan={7} className="px-3 py-6 text-center text-gray-400">No dependents in this report.</td>
                          </tr>
                        ) : (
                          dependentTransactions.map((tx, idx) => {
                            const dep = tx.dependent;
                            const leIssueDate = tx.billedLeDate ?? dep?.landingEndorsementReissuedDate ?? dep?.landingEndorsementIssuedDate;
                            const rowNo = (dependentPage - 1) * detailLimit + idx + 1;
                            return (
                              <tr key={tx.id} className={idx % 2 === 0 ? "bg-[#f5f7fa]" : "bg-white"}>
                                <td className="px-3 py-2 text-center text-gray-500">{rowNo}</td>
                                <td className="px-3 py-2 text-gray-600">Dependent</td>
                                <td className="px-3 py-2 font-medium text-gray-800">{dep?.passportFullName || "—"}</td>
                                <td className="px-3 py-2 font-mono text-gray-700">{dep?.passportNumber || "—"}</td>
                                {selectedCategory !== "LEP" && <td className="px-3 py-2 text-gray-600">Dependent</td>}
                                {selectedCategory === "LEP" && (
                                  <td className="px-3 py-2 text-gray-600">{leIssueDate ? formatDate(leIssueDate) : "—"}</td>
                                )}
                                {selectedCategory === "RVP" && (
                                  <>
                                    <td className="px-3 py-2 text-gray-600">{dep ? getRvpRemark(dep, period.startDate, period.endDate, tx.billedRv, tx.penalties) : "—"}</td>
                                    <td className="px-3 py-2 text-gray-600">{getVisaDuration(tx.billedRv, dep, tx.penalties)}</td>
                                  </>
                                )}
                              </tr>
                            );
                          })
                        )}
                      </tbody>
                    </table>
                  </div>
                )}

                <div className="px-6 py-2 bg-gray-50 border-t border-gray-100 flex items-center justify-between text-xs text-gray-400">
                  <span>
                    {detailTab === "employee"
                      ? `${detailPagination.total} employee${detailPagination.total !== 1 ? "s" : ""} total`
                      : `${dependentPagination.total} dependent${dependentPagination.total !== 1 ? "s" : ""} total`}
                  </span>
                  {detailTab === "employee" && detailPagination.totalPages > 1 && (
                    <div className="flex items-center gap-1">
                      <span className="text-gray-500">
                        Showing {(detailPage - 1) * detailLimit + 1}–{Math.min(detailPage * detailLimit, detailPagination.total)} of {detailPagination.total}
                      </span>
                      <button onClick={() => fetchTransactionPage({ page: detailPage - 1 })} disabled={detailPage === 1 || loadingDetail}
                        className="p-1 rounded hover:bg-gray-200 disabled:opacity-40 disabled:cursor-not-allowed"><ChevronLeft size={14} /></button>
                      <span className="px-1 text-gray-600 font-medium">Page {detailPage} of {detailPagination.totalPages}</span>
                      <button onClick={() => fetchTransactionPage({ page: detailPage + 1 })} disabled={detailPage === detailPagination.totalPages || loadingDetail}
                        className="p-1 rounded hover:bg-gray-200 disabled:opacity-40 disabled:cursor-not-allowed"><ChevronRight size={14} /></button>
                    </div>
                  )}
                  {detailTab === "dependents" && dependentPagination.totalPages > 1 && (
                    <div className="flex items-center gap-1">
                      <span className="text-gray-500">
                        Showing {(dependentPage - 1) * detailLimit + 1}–{Math.min(dependentPage * detailLimit, dependentPagination.total)} of {dependentPagination.total}
                      </span>
                      <button onClick={() => fetchDependentPage({ page: dependentPage - 1 })} disabled={dependentPage === 1 || loadingDependents}
                        className="p-1 rounded hover:bg-gray-200 disabled:opacity-40 disabled:cursor-not-allowed"><ChevronLeft size={14} /></button>
                      <span className="px-1 text-gray-600 font-medium">Page {dependentPage} of {dependentPagination.totalPages}</span>
                      <button onClick={() => fetchDependentPage({ page: dependentPage + 1 })} disabled={dependentPage === dependentPagination.totalPages || loadingDependents}
                        className="p-1 rounded hover:bg-gray-200 disabled:opacity-40 disabled:cursor-not-allowed"><ChevronRight size={14} /></button>
                    </div>
                  )}
                </div>
                </>
                )}
              </div>

              <BillingApprovalSection
                report={selectedReport ?? null}
                currentUser={actingUser}
                onStatusChange={(updatedReport) => {
                  setReports((prev) => prev.map((r) => r.id === updatedReport.id ? updatedReport : r));
                  syncFetchedReport(updatedReport);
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