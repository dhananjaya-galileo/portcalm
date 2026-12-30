"use client";

import React, { useEffect, useState } from "react";
import {
  Plus, Calendar, X, Play, Eye, AlertCircle, Search, ChevronLeft, ChevronRight,
  CheckCircle, XCircle, Clock, RotateCcw, Download,
} from "lucide-react";
import { useAuthStore } from "@/store/auth/auth.store";
import { Role } from "@/constants/roles";
import { useRouter } from "next/navigation";
import { toast } from "react-hot-toast";
import {
  listBillingPeriods,
  createBillingPeriod,
  runBilling,
  getMyBillingApprovalsPaged,
  getPendingApprovalBillingReportsPaged,
  type BillingPeriod,
  type BillingReport,
  type BillingRunResult,
  type MyBillingApproval,
} from "@/api/super-admin";
import { generateBillingByDateRange, type GenerateBillingResult } from "@/api/executives";
import BulkDownloadModal from "@/components/modules/billing/BulkDownloadModal";
import { ModalPortal } from "@/components/ui/modal-portal";
import { formatDateShort as formatDate } from "@/utils/date-format";

function RunResultPanel({
  result,
  onClose,
}: {
  result: BillingRunResult;
  onClose: () => void;
}) {
  const hasErrors = result.errors.length > 0;
  const alreadyProcessed = result.created === 0 && result.skipped > 0 && !hasErrors;
  const isSuccess = result.created > 0 && !hasErrors;

  const statusMessage = hasErrors
    ? `Billing completed with ${result.errors.length} issue${result.errors.length > 1 ? "s" : ""}. Please review the details below.`
    : alreadyProcessed
    ? "This billing period has already been processed. No new transactions were added."
    : isSuccess
    ? `Billing processed successfully. ${result.created} employee transaction${result.created > 1 ? "s" : ""} recorded for this period.`
    : "Billing run completed. No transactions were found to process for this period.";

  return (
    <ModalPortal>
      <div className="fixed inset-0 bg-black/60 backdrop-blur-sm flex items-center justify-center p-2 sm:p-4 z-50 animate-fadeIn">
        <div className="bg-white rounded-2xl shadow-2xl w-full max-w-lg flex flex-col">
          <div className="flex items-center justify-between px-6 py-4 border-b border-gray-100">
            <div>
              <h2 className="text-lg font-semibold text-gray-900">Billing Run — {result.billingMonth}</h2>
              <p className={`text-sm mt-0.5 ${hasErrors ? "text-red-500" : alreadyProcessed ? "text-amber-500" : "text-green-600"}`}>
                {hasErrors ? "Completed with issues" : alreadyProcessed ? "Already up to date" : isSuccess ? "Completed successfully" : "Nothing to process"}
              </p>
            </div>
            <button onClick={onClose} className="p-2 rounded-lg text-gray-400 hover:bg-gray-100 transition-colors">
              <X size={18} />
            </button>
          </div>
          <div className="px-6 py-5 space-y-4">
            <p className="text-sm text-gray-600 leading-relaxed">{statusMessage}</p>
            <div className="grid grid-cols-3 gap-3">
              <div className="text-center bg-gray-50 rounded-xl p-3">
                <p className="text-2xl font-bold text-gray-900">{result.created}</p>
                <p className="text-xs text-gray-500 mt-1">Employees Billed</p>
              </div>
              <div className="text-center bg-gray-50 rounded-xl p-3">
                <p className="text-2xl font-bold text-gray-900">{result.skipped}</p>
                <p className="text-xs text-gray-500 mt-1">Already Billed</p>
              </div>
              <div className={`text-center rounded-xl p-3 ${hasErrors ? "bg-red-50" : "bg-gray-50"}`}>
                <p className={`text-2xl font-bold ${hasErrors ? "text-red-600" : "text-gray-900"}`}>{result.errors.length}</p>
                <p className={`text-xs mt-1 ${hasErrors ? "text-red-500" : "text-gray-500"}`}>Failed</p>
              </div>
            </div>
            {hasErrors && (
              <div className="bg-red-50 border border-red-100 rounded-xl p-4 space-y-2 max-h-48 overflow-auto">
                <p className="text-xs font-semibold text-red-700 flex items-center gap-1">
                  <AlertCircle size={14} /> Failed Entries
                </p>
                {result.errors.map((e, i) => (
                  <div key={i} className="text-xs text-red-600">
                    <span className="font-medium">{e.category}</span> · Employee {e.employeeId}: {e.error}
                  </div>
                ))}
              </div>
            )}
          </div>
          <div className="px-6 py-4 border-t border-gray-100">
            <button onClick={onClose}
              className="w-full py-2 text-sm font-medium text-gray-600 border border-gray-300 rounded-lg hover:bg-gray-50 transition-colors">
              Close
            </button>
          </div>
        </div>
      </div>
    </ModalPortal>
  );
}

function PaginationBar({
  page,
  totalPages,
  totalCount,
  limit,
  onPageChange,
}: {
  page: number;
  totalPages: number;
  totalCount: number;
  limit: number;
  onPageChange: (page: number) => void;
}) {
  return (
    <div className="px-6 py-3 border-t border-gray-100 flex items-center justify-between text-sm text-gray-600">
      <span>Showing {(page - 1) * limit + 1}–{Math.min(page * limit, totalCount)} of {totalCount}</span>
      <div className="flex items-center gap-1">
        <button onClick={() => onPageChange(Math.max(1, page - 1))} disabled={page === 1}
          className="p-1.5 rounded-lg hover:bg-gray-100 disabled:opacity-40 disabled:cursor-not-allowed">
          <ChevronLeft size={16} />
        </button>
        {Array.from({ length: totalPages }, (_, i) => i + 1)
          .filter((p) => p === 1 || p === totalPages || Math.abs(p - page) <= 1)
          .reduce<(number | "...")[]>((acc, p, idx, arr) => {
            if (idx > 0 && p - (arr[idx - 1] as number) > 1) acc.push("...");
            acc.push(p); return acc;
          }, [])
          .map((item, idx) =>
            item === "..." ? (
              <span key={`ellipsis-${idx}`} className="px-1">…</span>
            ) : (
              <button key={item} onClick={() => onPageChange(item as number)}
                className={`w-8 h-8 rounded-lg text-sm font-medium ${page === item ? "bg-gray-900 text-white" : "hover:bg-gray-100"}`}>
                {item}
              </button>
            )
          )}
        <button onClick={() => onPageChange(Math.min(totalPages, page + 1))} disabled={page === totalPages}
          className="p-1.5 rounded-lg hover:bg-gray-100 disabled:opacity-40 disabled:cursor-not-allowed">
          <ChevronRight size={16} />
        </button>
      </div>
    </div>
  );
}

const ALLOWED_CATEGORIES = ["HRM", "ONB"];
const PENDING_PAGE_SIZE = 12;
const HISTORY_PAGE_SIZE = 15;

const CATEGORY_LABELS: Record<string, string> = {
  LEP: "Landing Endorsement",
  RVP: "Resident Visa",
  ONB: "Onboarding",
  HRM: "HR Management",
  HR_REVENUE: "HR Revenue Report",
  VISA_REVENUE: "Visa Revenue Report",
};

const STATUS_COLORS: Record<string, string> = {
  APPROVED: "bg-green-50 text-green-700 border-green-200",
  REJECTED: "bg-red-50 text-red-700 border-red-200",
  IN_PROGRESS: "bg-indigo-50 text-indigo-700 border-indigo-200",
  SUBMITTED: "bg-blue-50 text-blue-700 border-blue-200",
  DRAFT: "bg-gray-100 text-gray-600 border-gray-200",
};

function ApprovalHistoryCard({ a, onViewReport }: { a: MyBillingApproval; onViewReport: (report: any) => void }) {
  const report = (a as any).billingReport ?? (a as any).report;
  if (!report) return null;
  return (
    <div className={`rounded-xl border p-4 flex flex-col gap-2 ${
      a.action === "APPROVED" ? "bg-green-50/60 border-green-100" : "bg-red-50/60 border-red-100"
    }`}>
      <div className="flex items-start justify-between gap-2">
        <div className="flex items-center gap-1.5">
          {a.action === "APPROVED" ? (
            <CheckCircle size={14} className="text-green-600 shrink-0" />
          ) : (
            <XCircle size={14} className="text-red-600 shrink-0" />
          )}
          <span className={`text-xs font-bold uppercase tracking-wide ${
            a.action === "APPROVED" ? "text-green-700" : "text-red-700"
          }`}>
            {a.action === "APPROVED" ? "Approved" : "Rejected"}
          </span>
        </div>
        <span className={`text-[10px] font-semibold px-2 py-0.5 rounded-full border ${
          STATUS_COLORS[report.status] ?? "bg-gray-100 text-gray-500 border-gray-200"
        }`}>
          {report.status.replace("_", " ")}
        </span>
      </div>
      <div>
        <p className="text-sm font-semibold text-gray-800">
          {CATEGORY_LABELS[report.billingCategory] ?? report.billingCategory}
        </p>
        <p className="text-xs text-gray-500 mt-0.5">
          {report.divisionCode} · {report.billingPeriod.billingMonth}
        </p>
      </div>
      <div className="flex items-center justify-between text-xs text-gray-500">
        <div className="flex items-center gap-1">
          <Clock size={11} />
          <span>{a.stepLabel}</span>
        </div>
        <span>{report.employeeCount} emp.</span>
      </div>
      {a.notes && (
        <p className="text-[11px] text-gray-500 italic border-t border-gray-200 pt-2 mt-1 line-clamp-2">
          "{a.notes}"
        </p>
      )}
      <div className="flex items-end justify-between gap-2 pt-2 border-t border-gray-200">
        {a.signatureData ? (
          <div className="bg-white border border-gray-200 rounded-lg px-2 py-1">
            <p className="text-[9px] text-gray-400 uppercase tracking-wide mb-0.5 text-center">Signature</p>
            <img src={a.signatureData} alt="Signature" className="h-7 object-contain" />
          </div>
        ) : <span />}
        <p className="text-[10px] text-gray-400 text-right leading-tight">{formatDate(a.approvedAt)}</p>
      </div>
      <button
        onClick={() => onViewReport(report)}
        className="mt-1 inline-flex items-center justify-center gap-1.5 px-3 py-1.5 rounded-lg bg-gray-100 text-gray-600 hover:bg-gray-200 text-xs font-medium transition-colors w-full"
      >
        <Eye size={12} /> View Report
      </button>
    </div>
  );
}

export default function PayrollBillingPeriodsPage() {
  const [activeTab, setActiveTab] = useState<"periods" | "pending" | "correction" | "history">("periods");
  const userRole = useAuthStore((s) => s.auth?.user?.role) as Role | undefined;
  const canSeeCorrections = userRole === Role.PAYROLL_ANALYST || userRole === Role.PAYROLL_HEAD;
  const canBulkDownload = userRole === Role.PAYROLL_ANALYST || userRole === Role.PAYROLL_HEAD;
  const [showBulkDownloadModal, setShowBulkDownloadModal] = useState(false);

  // Billing Periods tab state
  const [periods, setPeriods] = useState<BillingPeriod[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [search, setSearch] = useState("");
  const [billingMonthFilter, setBillingMonthFilter] = useState("");
  const [page, setPage] = useState(1);
  const [totalPages, setTotalPages] = useState(1);
  const [totalCount, setTotalCount] = useState(0);
  const limit = 10;
  const [showCreate, setShowCreate] = useState(false);
  const [createStartDate, setCreateStartDate] = useState("");
  const [createEndDate, setCreateEndDate] = useState("");
  const [creating, setCreating] = useState(false);
  const [generatingId, setGeneratingId] = useState<string | null>(null);
  const [runResult, setRunResult] = useState<BillingRunResult | null>(null);
  const [showGenerateModal, setShowGenerateModal] = useState(false);
  const [generateStartDate, setGenerateStartDate] = useState("");
  const [generateEndDate, setGenerateEndDate] = useState("");
  const [generating, setGenerating] = useState(false);
  const [generateResult, setGenerateResult] = useState<GenerateBillingResult | null>(null);
  const [filterStartDate, setFilterStartDate] = useState("");
  const [filterEndDate, setFilterEndDate] = useState("");

  // Pending for Approval tab state
  const [pendingReports, setPendingReports] = useState<BillingReport[]>([]);
  const [pendingLoading, setPendingLoading] = useState(true);
  const [pendingPage, setPendingPage] = useState(1);
  const [pendingTotalPages, setPendingTotalPages] = useState(1);
  const [pendingCount, setPendingCount] = useState(0);

  // Request for Correction tab state (Analyst and Payroll Head)
  const [correctionReports, setCorrectionReports] = useState<BillingReport[]>([]);
  const [correctionLoading, setCorrectionLoading] = useState(true);
  const [correctionPage, setCorrectionPage] = useState(1);
  const [correctionTotalPages, setCorrectionTotalPages] = useState(1);
  const [correctionCount, setCorrectionCount] = useState(0);

  // History tab state
  const [myApprovals, setMyApprovals] = useState<MyBillingApproval[]>([]);
  const [historyLoading, setHistoryLoading] = useState(true);
  const [historyPage, setHistoryPage] = useState(1);
  const [historyTotalPages, setHistoryTotalPages] = useState(1);
  const [historyCount, setHistoryCount] = useState(0);

  const router = useRouter();

  const fetchPeriods = async (
    currentPage: number,
    currentSearch: string,
    currentMonth: string,
    currentStartDate: string,
    currentEndDate: string,
  ) => {
    try {
      setLoading(true);
      const result = await listBillingPeriods({
        page: currentPage,
        limit,
        search: currentSearch.trim() || undefined,
        billingMonth: currentMonth || undefined,
        startDate: currentStartDate || undefined,
        endDate: currentEndDate || undefined,
      });
      setPeriods(result.data);
      setTotalPages(result.pagination.totalPages);
      setTotalCount(result.pagination.total);
    } catch (err) {
      const msg = err instanceof Error ? err.message : "Failed to load billing periods";
      setError(msg);
      toast.error(msg);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    fetchPeriods(page, search, billingMonthFilter, filterStartDate, filterEndDate);
  }, [page, search, billingMonthFilter, filterStartDate, filterEndDate]);

  useEffect(() => {
    setPendingLoading(true);
    // Returned reports have their own tab for these roles, so keep them out of Pending
    getPendingApprovalBillingReportsPaged({
      page: pendingPage,
      limit: PENDING_PAGE_SIZE,
      categories: ALLOWED_CATEGORIES,
      returned: canSeeCorrections ? false : undefined,
    })
      .then((result) => {
        setPendingReports(result.data);
        setPendingTotalPages(Math.max(1, result.pagination.totalPages));
        setPendingCount(result.pagination.total);
      })
      .catch(() => toast.error("Failed to load pending approvals"))
      .finally(() => setPendingLoading(false));
  }, [pendingPage, canSeeCorrections]);

  useEffect(() => {
    if (!canSeeCorrections) return;
    setCorrectionLoading(true);
    getPendingApprovalBillingReportsPaged({
      page: correctionPage,
      limit: PENDING_PAGE_SIZE,
      categories: ALLOWED_CATEGORIES,
      returned: true,
    })
      .then((result) => {
        setCorrectionReports(result.data);
        setCorrectionTotalPages(Math.max(1, result.pagination.totalPages));
        setCorrectionCount(result.pagination.total);
      })
      .catch(() => toast.error("Failed to load correction requests"))
      .finally(() => setCorrectionLoading(false));
  }, [correctionPage, canSeeCorrections]);

  useEffect(() => {
    setHistoryLoading(true);
    getMyBillingApprovalsPaged({ page: historyPage, limit: HISTORY_PAGE_SIZE })
      .then((result) => {
        setMyApprovals(result.data);
        setHistoryTotalPages(Math.max(1, result.pagination.totalPages));
        setHistoryCount(result.pagination.total);
      })
      .catch(() => {})
      .finally(() => setHistoryLoading(false));
  }, [historyPage]);

  const handleCreate = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!createStartDate || !createEndDate) { toast.error("Please select both start and end dates"); return; }
    if (createEndDate <= createStartDate) { toast.error("End date must be after start date"); return; }
    try {
      setCreating(true);
      const billingMonth = createStartDate.slice(0, 7);
      await createBillingPeriod({ startDate: createStartDate, endDate: createEndDate, billingMonth });
      toast.success("Billing period created");
      setShowCreate(false);
      setCreateStartDate(""); setCreateEndDate("");
      setPage(1);
      fetchPeriods(1, search, billingMonthFilter, filterStartDate, filterEndDate);
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Failed to create billing period");
    } finally { setCreating(false); }
  };

  const handleGenerate = async (period: BillingPeriod) => {
    try {
      setGeneratingId(period.id);
      const result = await runBilling(period.id);
      setRunResult(result);
      toast.success(`Billing generated: ${result.created} transactions created`);
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Failed to generate billing");
    } finally { setGeneratingId(null); }
  };

  const handleGenerateByDateRange = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!generateStartDate || !generateEndDate) { toast.error("Please select both start and end dates"); return; }
    if (generateEndDate <= generateStartDate) { toast.error("End date must be after start date"); return; }
    try {
      setGenerating(true);
      const result = await generateBillingByDateRange(generateStartDate, generateEndDate);
      setGenerateResult(result);
      setShowGenerateModal(false);
      setGenerateStartDate(""); setGenerateEndDate("");
      setPage(1);
      fetchPeriods(1, search, billingMonthFilter, filterStartDate, filterEndDate);
      toast.success(`Billing generated — ${result.created} transactions created`);
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Failed to generate billing");
    } finally { setGenerating(false); }
  };

  // Build history grouped by billing period (for the current page only)
  const historyPeriodMap = new Map<string, {
    billingMonth: string; startDate: string; endDate: string; approvals: MyBillingApproval[];
  }>();
  for (const a of myApprovals) {
    const report = (a as any).billingReport ?? (a as any).report;
    if (!report) continue;
    const pid = report.billingPeriodId;
    if (!historyPeriodMap.has(pid)) {
      historyPeriodMap.set(pid, {
        billingMonth: report.billingPeriod.billingMonth,
        startDate: report.billingPeriod.startDate,
        endDate: report.billingPeriod.endDate,
        approvals: [],
      });
    }
    historyPeriodMap.get(pid)!.approvals.push(a);
  }
  const historyPeriods = [...historyPeriodMap.entries()].sort((a, b) =>
    b[1].billingMonth.localeCompare(a[1].billingMonth),
  );

  return (
    <div className="max-w-6xl mx-auto">
      {runResult && <RunResultPanel result={runResult} onClose={() => setRunResult(null)} />}
      {generateResult && <RunResultPanel result={{ ...generateResult, errors: generateResult.errors ?? [] }} onClose={() => setGenerateResult(null)} />}
      {showBulkDownloadModal && <BulkDownloadModal onClose={() => setShowBulkDownloadModal(false)} />}

      <div className="mb-6 flex items-center justify-between">
        <div>
          <h1 className="text-3xl font-bold text-gray-900">Billing Periods</h1>
          <p className="text-gray-600 mt-1">Manage billing periods and view HRM / Onboarding reports</p>
        </div>
        {activeTab === "periods" && (
          <div className="flex items-center gap-3">
            {canBulkDownload && (
              <button
                onClick={() => setShowBulkDownloadModal(true)}
                className="inline-flex items-center px-4 py-2 bg-white text-gray-700 border border-gray-300 rounded-lg hover:bg-gray-50 transition-colors text-sm font-medium"
              >
                <Download size={16} className="mr-2" />
                Bulk Download
              </button>
            )}
            <button
              onClick={() => setShowGenerateModal(true)}
              className="inline-flex items-center px-4 py-2 bg-blue-600 text-white rounded-lg hover:bg-blue-700 transition-colors text-sm font-medium"
            >
              <Play size={16} className="mr-2" />
              Generate Billing
            </button>
            <button
              onClick={() => setShowCreate(true)}
              className="inline-flex items-center px-4 py-2 bg-gray-900 text-white rounded-lg hover:bg-gray-800 transition-colors text-sm font-medium"
            >
              <Plus size={18} className="mr-2" />
              New Period
            </button>
          </div>
        )}
      </div>

      {/* Tab bar */}
      <div className="flex gap-1 mb-6 border-b border-gray-200">
        <button
          onClick={() => setActiveTab("periods")}
          className={`px-5 py-2.5 text-sm font-medium rounded-t-lg transition-colors ${
            activeTab === "periods"
              ? "bg-white border border-b-white border-gray-200 text-gray-900 -mb-px"
              : "text-gray-500 hover:text-gray-700"
          }`}
        >
          Billing Periods
        </button>
        <button
          onClick={() => setActiveTab("pending")}
          className={`px-5 py-2.5 text-sm font-medium rounded-t-lg transition-colors flex items-center gap-2 ${
            activeTab === "pending"
              ? "bg-white border border-b-white border-gray-200 text-gray-900 -mb-px"
              : "text-gray-500 hover:text-gray-700"
          }`}
        >
          Pending for Approval
          {pendingCount > 0 && (
            <span className={`text-[11px] font-semibold px-1.5 py-0.5 rounded-full ${
              activeTab === "pending" ? "bg-amber-100 text-amber-700" : "bg-gray-100 text-gray-500"
            }`}>
              {pendingCount}
            </span>
          )}
        </button>
        {canSeeCorrections && (
          <button
            onClick={() => setActiveTab("correction")}
            className={`px-5 py-2.5 text-sm font-medium rounded-t-lg transition-colors flex items-center gap-2 ${
              activeTab === "correction"
                ? "bg-white border border-b-white border-gray-200 text-gray-900 -mb-px"
                : "text-gray-500 hover:text-gray-700"
            }`}
          >
            Request for Correction
            {correctionCount > 0 && (
              <span className={`text-[11px] font-semibold px-1.5 py-0.5 rounded-full ${
                activeTab === "correction" ? "bg-red-100 text-red-700" : "bg-gray-100 text-gray-500"
              }`}>
                {correctionCount}
              </span>
            )}
          </button>
        )}
        <button
          onClick={() => setActiveTab("history")}
          className={`px-5 py-2.5 text-sm font-medium rounded-t-lg transition-colors flex items-center gap-2 ${
            activeTab === "history"
              ? "bg-white border border-b-white border-gray-200 text-gray-900 -mb-px"
              : "text-gray-500 hover:text-gray-700"
          }`}
        >
          History
          {historyCount > 0 && (
            <span className={`text-[11px] font-semibold px-1.5 py-0.5 rounded-full ${
              activeTab === "history" ? "bg-gray-200 text-gray-700" : "bg-gray-100 text-gray-500"
            }`}>
              {historyCount}
            </span>
          )}
        </button>
      </div>

      {/* ── Billing Periods tab ── */}
      {activeTab === "periods" && (
        <>
          {/* Generate Billing Modal */}
          {showGenerateModal && (
            <ModalPortal>
              <div className="fixed inset-0 bg-black/60 backdrop-blur-sm flex items-center justify-center p-2 sm:p-4 z-50 animate-fadeIn">
                <div className="bg-white rounded-2xl shadow-2xl w-full max-w-md">
                  <div className="flex items-center justify-between px-6 py-4 border-b border-gray-100">
                    <div>
                      <h2 className="text-lg font-semibold text-gray-900 flex items-center gap-2">
                        <Play size={18} className="text-blue-500" /> Generate Billing
                      </h2>
                      <p className="text-sm text-gray-500 mt-0.5">Creates a billing period and runs the billing engine for the date range.</p>
                    </div>
                    <button onClick={() => { setShowGenerateModal(false); setGenerateStartDate(""); setGenerateEndDate(""); }}
                      className="p-2 rounded-lg text-gray-400 hover:bg-gray-100 transition-colors"><X size={18} /></button>
                  </div>
                  <form id="generate-form" onSubmit={handleGenerateByDateRange} className="px-6 py-5 space-y-4">
                    <div>
                      <label className="block text-sm font-medium text-gray-700 mb-1">Start Date</label>
                      <input type="date" value={generateStartDate} onChange={(e) => setGenerateStartDate(e.target.value)}
                        className="w-full border border-gray-300 rounded-lg px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-blue-500" required />
                    </div>
                    <div>
                      <label className="block text-sm font-medium text-gray-700 mb-1">End Date</label>
                      <input type="date" value={generateEndDate} min={generateStartDate || undefined} onChange={(e) => setGenerateEndDate(e.target.value)}
                        className="w-full border border-gray-300 rounded-lg px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-blue-500" required />
                    </div>
                  </form>
                  <div className="px-6 py-4 border-t border-gray-100 flex gap-3 justify-end">
                    <button type="button" onClick={() => { setShowGenerateModal(false); setGenerateStartDate(""); setGenerateEndDate(""); }}
                      className="px-4 py-2 text-sm text-gray-600 border border-gray-300 rounded-lg hover:bg-gray-50">Cancel</button>
                    <button type="submit" form="generate-form" disabled={generating}
                      className="inline-flex items-center gap-2 px-4 py-2 text-sm bg-blue-600 text-white rounded-lg hover:bg-blue-700 disabled:opacity-50">
                      <Play size={14} className={generating ? "animate-pulse" : ""} />
                      {generating ? "Generating..." : "Generate"}
                    </button>
                  </div>
                </div>
              </div>
            </ModalPortal>
          )}

          {/* New Period Modal */}
          {showCreate && (
            <ModalPortal>
              <div className="fixed inset-0 bg-black/60 backdrop-blur-sm flex items-center justify-center p-2 sm:p-4 z-50 animate-fadeIn">
                <div className="bg-white rounded-2xl shadow-2xl w-full max-w-md">
                  <div className="flex items-center justify-between px-6 py-4 border-b border-gray-100">
                    <div>
                      <h2 className="text-lg font-semibold text-gray-900 flex items-center gap-2">
                        <Plus size={18} className="text-gray-700" /> New Billing Period
                      </h2>
                      <p className="text-sm text-gray-500 mt-0.5">Creates a billing period for the selected date range.</p>
                    </div>
                    <button onClick={() => { setShowCreate(false); setCreateStartDate(""); setCreateEndDate(""); }}
                      className="p-2 rounded-lg text-gray-400 hover:bg-gray-100 transition-colors"><X size={18} /></button>
                  </div>
                  <form id="create-form" onSubmit={handleCreate} className="px-6 py-5 space-y-4">
                    <div>
                      <label className="block text-sm font-medium text-gray-700 mb-1">Start Date</label>
                      <input type="date" value={createStartDate} onChange={(e) => setCreateStartDate(e.target.value)}
                        className="w-full border border-gray-300 rounded-lg px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-blue-500" required />
                    </div>
                    <div>
                      <label className="block text-sm font-medium text-gray-700 mb-1">End Date</label>
                      <input type="date" value={createEndDate} min={createStartDate || undefined} onChange={(e) => setCreateEndDate(e.target.value)}
                        className="w-full border border-gray-300 rounded-lg px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-blue-500" required />
                    </div>
                  </form>
                  <div className="px-6 py-4 border-t border-gray-100 flex gap-3 justify-end">
                    <button type="button" onClick={() => { setShowCreate(false); setCreateStartDate(""); setCreateEndDate(""); }}
                      className="px-4 py-2 text-sm text-gray-600 border border-gray-300 rounded-lg hover:bg-gray-50">Cancel</button>
                    <button type="submit" form="create-form" disabled={creating}
                      className="inline-flex items-center gap-2 px-4 py-2 text-sm bg-gray-900 text-white rounded-lg hover:bg-gray-800 disabled:opacity-50">
                      <Plus size={14} /> {creating ? "Creating..." : "Create"}
                    </button>
                  </div>
                </div>
              </div>
            </ModalPortal>
          )}

          {/* Filter bar */}
          <div className="flex flex-wrap items-center gap-3 mb-4">
            <div className="relative flex-1 min-w-48">
              <Search size={15} className="absolute left-3 top-1/2 -translate-y-1/2 text-gray-400" />
              <input type="text" placeholder="Search billing periods..." value={search}
                onChange={(e) => { setSearch(e.target.value); setPage(1); }}
                className="w-full pl-9 pr-3 py-2 border border-gray-300 rounded-lg text-sm focus:outline-none focus:ring-2 focus:ring-blue-500" />
            </div>
            <div className="flex items-center gap-2">
              <label className="text-sm text-gray-600 whitespace-nowrap">Month:</label>
              <input type="month" value={billingMonthFilter} onChange={(e) => { setBillingMonthFilter(e.target.value); setPage(1); }}
                className="border border-gray-300 rounded-lg px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-blue-500" />
            </div>
            <div className="flex items-center gap-2">
              <label className="text-sm text-gray-600 whitespace-nowrap">From:</label>
              <input type="date" value={filterStartDate} onChange={(e) => { setFilterStartDate(e.target.value); setPage(1); }}
                className="border border-gray-300 rounded-lg px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-blue-500" />
            </div>
            <div className="flex items-center gap-2">
              <label className="text-sm text-gray-600 whitespace-nowrap">To:</label>
              <input type="date" value={filterEndDate} min={filterStartDate || undefined} onChange={(e) => { setFilterEndDate(e.target.value); setPage(1); }}
                className="border border-gray-300 rounded-lg px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-blue-500" />
            </div>
            {(search || billingMonthFilter || filterStartDate || filterEndDate) && (
              <button onClick={() => { setSearch(""); setBillingMonthFilter(""); setFilterStartDate(""); setFilterEndDate(""); setPage(1); }}
                className="text-sm text-gray-500 hover:text-gray-700 underline">Clear filters</button>
            )}
          </div>

          {loading && <div className="bg-white rounded-xl shadow p-8 text-center text-gray-500">Loading billing periods...</div>}
          {error && !loading && <div className="bg-red-50 border border-red-200 rounded-xl p-4 text-red-700">{error}</div>}
          {!loading && !error && periods.length === 0 && (
            <div className="bg-white rounded-xl shadow p-8 text-center text-gray-500">
              {search || billingMonthFilter || filterStartDate || filterEndDate
                ? "No billing periods match your filters."
                : "No billing periods yet. Create your first one to get started."}
            </div>
          )}
          {!loading && !error && periods.length > 0 && (
            <div className="bg-white rounded-xl shadow overflow-hidden">
              <table className="w-full text-sm">
                <thead>
                  <tr className="border-b border-gray-200 bg-gray-50 text-left text-xs font-semibold text-gray-500 uppercase tracking-wide">
                    <th className="px-6 py-3">Billing Month</th>
                    <th className="px-6 py-3">Start Date</th>
                    <th className="px-6 py-3">End Date</th>
                    <th className="px-6 py-3">Created</th>
                    <th className="px-6 py-3 text-right">Actions</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-gray-100">
                  {periods.map((period) => (
                    <tr key={period.id} className="hover:bg-gray-50 transition-colors">
                      <td className="px-6 py-4">
                        <div className="flex items-center gap-2">
                          <Calendar size={16} className="text-blue-500 flex-shrink-0" />
                          <span className="font-medium text-gray-900">{period.billingMonth}</span>
                        </div>
                      </td>
                      <td className="px-6 py-4 text-gray-700">{formatDate(period.startDate)}</td>
                      <td className="px-6 py-4 text-gray-700">{formatDate(period.endDate)}</td>
                      <td className="px-6 py-4 text-gray-400">{formatDate(period.createdAt)}</td>
                      <td className="px-6 py-4 text-right">
                        <div className="flex items-center justify-end gap-2">
                          <button onClick={() => handleGenerate(period)} disabled={generatingId === period.id}
                            className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-blue-50 text-blue-700 hover:bg-blue-100 disabled:opacity-50 text-xs font-medium transition-colors"
                            title="Run billing engine to generate transactions">
                            <Play size={13} />
                            {generatingId === period.id ? "Running..." : "Generate"}
                          </button>
                          <button onClick={() => router.push(`/payroll/billing-periods/${period.id}/reports`)}
                            className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-gray-100 text-gray-600 hover:bg-gray-200 text-xs font-medium transition-colors"
                            title="View HRM and Onboarding billing reports">
                            <Eye size={13} /> View Reports
                          </button>
                        </div>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
              {totalPages > 1 && (
                <PaginationBar page={page} totalPages={totalPages} totalCount={totalCount} limit={limit} onPageChange={setPage} />
              )}
            </div>
          )}
        </>
      )}

      {/* ── Pending for Approval tab ── */}
      {activeTab === "pending" && (
        <>
          {pendingLoading && (
            <div className="bg-white rounded-xl shadow p-8 text-center text-gray-500">Loading pending approvals...</div>
          )}
          {!pendingLoading && pendingReports.length === 0 && (
            <div className="bg-white rounded-xl shadow p-8 text-center text-gray-500">
              No reports pending your approval.
            </div>
          )}
          {!pendingLoading && pendingReports.length > 0 && (
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
              {pendingReports.map((report) => (
                <div key={report.id} className="bg-white rounded-xl border border-amber-100 shadow-sm p-4 flex flex-col gap-3">
                  <div className="flex items-start justify-between gap-2">
                    <span className="text-[10px] font-semibold px-2 py-0.5 rounded-full border bg-amber-50 text-amber-700 border-amber-200">
                      PENDING APPROVAL
                    </span>
                    <span className="text-[10px] font-semibold px-2 py-0.5 rounded-full border bg-blue-50 text-blue-700 border-blue-200">
                      {report.status.replace("_", " ")}
                    </span>
                  </div>
                  <div>
                    <p className="text-sm font-semibold text-gray-800">
                      {CATEGORY_LABELS[report.billingCategory] ?? report.billingCategory}
                    </p>
                    <p className="text-xs text-gray-500 mt-0.5">
                      {report.divisionCode} · {report.billingPeriod.billingMonth}
                    </p>
                  </div>
                  <div className="flex items-center justify-between text-xs text-gray-500">
                    <div className="flex items-center gap-1">
                      <Calendar size={11} />
                      <span>{formatDate(report.billingPeriod.startDate)} → {formatDate(report.billingPeriod.endDate)}</span>
                    </div>
                    <span>{report.employeeCount} emp.</span>
                  </div>
                  <button
                    onClick={() => router.push(`/payroll/billing-periods/${report.billingPeriodId}/reports?division=${report.divisionCode}&category=${report.billingCategory}${report.subdivisionCode ? `&subdivision=${report.subdivisionCode}` : ""}`)}
                    className="mt-auto inline-flex items-center justify-center gap-1.5 px-3 py-2 rounded-lg bg-amber-50 text-amber-700 hover:bg-amber-100 text-xs font-medium transition-colors w-full"
                  >
                    <Eye size={13} /> Review & Approve
                  </button>
                </div>
              ))}
            </div>
          )}
          {!pendingLoading && pendingTotalPages > 1 && (
            <div className="mt-4 bg-white rounded-xl shadow overflow-hidden">
              <PaginationBar
                page={pendingPage}
                totalPages={pendingTotalPages}
                totalCount={pendingCount}
                limit={PENDING_PAGE_SIZE}
                onPageChange={(p) => { setPendingPage(p); window.scrollTo({ top: 0, behavior: "smooth" }); }}
              />
            </div>
          )}
        </>
      )}

      {/* ── Request for Correction tab (Analyst and Payroll Head) ── */}
      {canSeeCorrections && activeTab === "correction" && (
        <>
          {correctionLoading && (
            <div className="bg-white rounded-xl shadow p-8 text-center text-gray-500">Loading correction requests...</div>
          )}
          {!correctionLoading && correctionReports.length === 0 && (
            <div className="bg-white rounded-xl shadow p-8 text-center text-gray-500">
              No reports returned for correction.
            </div>
          )}
          {!correctionLoading && correctionReports.length > 0 && (
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
              {correctionReports.map((report) => {
                const rejection = report.approvals?.[0];
                return (
                  <div key={report.id} className="bg-white rounded-xl border border-red-100 shadow-sm p-4 flex flex-col gap-3">
                    <div className="flex items-start justify-between gap-2">
                      <span className="text-[10px] font-semibold px-2 py-0.5 rounded-full border bg-red-50 text-red-700 border-red-200">
                        CORRECTION REQUESTED
                      </span>
                      {rejection && (
                        <span className="text-[10px] text-gray-400">{formatDate(rejection.approvedAt)}</span>
                      )}
                    </div>
                    <div>
                      <p className="text-sm font-semibold text-gray-800">
                        {CATEGORY_LABELS[report.billingCategory] ?? report.billingCategory}
                      </p>
                      <p className="text-xs text-gray-500 mt-0.5">
                        {report.divisionCode} · {report.billingPeriod.billingMonth}
                      </p>
                    </div>
                    <div className="flex items-center justify-between text-xs text-gray-500">
                      <div className="flex items-center gap-1">
                        <Calendar size={11} />
                        <span>{formatDate(report.billingPeriod.startDate)} → {formatDate(report.billingPeriod.endDate)}</span>
                      </div>
                      <span>{report.employeeCount} emp.</span>
                    </div>
                    {rejection && (
                      <p className="text-xs text-gray-600">
                        Returned by <span className="font-medium text-gray-800">{rejection.approverName}</span>
                        {rejection.stepLabel ? ` · ${rejection.stepLabel}` : ""}
                      </p>
                    )}
                    {report.rejectionReason && (
                      <p className="text-[11px] text-red-700 bg-red-50/60 border border-red-100 rounded-lg px-2.5 py-1.5 line-clamp-3">
                        "{report.rejectionReason}"
                      </p>
                    )}
                    <button
                      onClick={() => router.push(`/payroll/billing-periods/${report.billingPeriodId}/reports?division=${report.divisionCode}&category=${report.billingCategory}${report.subdivisionCode ? `&subdivision=${report.subdivisionCode}` : ""}`)}
                      className="mt-auto inline-flex items-center justify-center gap-1.5 px-3 py-2 rounded-lg bg-red-50 text-red-700 hover:bg-red-100 text-xs font-medium transition-colors w-full"
                    >
                      <RotateCcw size={13} /> Review & Correct
                    </button>
                  </div>
                );
              })}
            </div>
          )}
          {!correctionLoading && correctionTotalPages > 1 && (
            <div className="mt-4 bg-white rounded-xl shadow overflow-hidden">
              <PaginationBar
                page={correctionPage}
                totalPages={correctionTotalPages}
                totalCount={correctionCount}
                limit={PENDING_PAGE_SIZE}
                onPageChange={(p) => { setCorrectionPage(p); window.scrollTo({ top: 0, behavior: "smooth" }); }}
              />
            </div>
          )}
        </>
      )}

      {/* ── History tab ── */}
      {activeTab === "history" && (
        <>
          {historyLoading && (
            <div className="bg-white rounded-xl shadow p-8 text-center text-gray-500">Loading history...</div>
          )}
          {!historyLoading && historyPeriods.length === 0 && (
            <div className="bg-white rounded-xl shadow p-8 text-center text-gray-500">
              No approval history yet.
            </div>
          )}
          {!historyLoading && historyPeriods.length > 0 && (
            <div className="space-y-6">
              {historyPeriods.map(([periodId, period]) => (
                <div key={periodId} className="bg-white rounded-xl shadow border border-gray-100 overflow-hidden">
                  <div className="flex items-center justify-between px-6 py-4 border-b border-gray-100 bg-gray-50">
                    <div className="flex items-center gap-3">
                      <div className="w-8 h-8 rounded-lg bg-green-100 flex items-center justify-center">
                        <CheckCircle size={16} className="text-green-600" />
                      </div>
                      <div>
                        <p className="text-sm font-semibold text-gray-900 flex items-center gap-2">
                          <Calendar size={14} className="text-blue-500" />
                          {period.billingMonth}
                        </p>
                        <p className="text-xs text-gray-500 mt-0.5">
                          {formatDate(period.startDate)} → {formatDate(period.endDate)} · {period.approvals.length} report{period.approvals.length !== 1 ? "s" : ""}
                        </p>
                      </div>
                    </div>
                    <button
                      onClick={() => router.push(`/payroll/billing-periods/${periodId}/reports`)}
                      className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-gray-100 text-gray-600 hover:bg-gray-200 text-xs font-medium transition-colors"
                    >
                      <Eye size={13} /> View Reports
                    </button>
                  </div>
                  <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3 p-5">
                    {period.approvals.map((a) => (
                      <ApprovalHistoryCard
                        key={a.id}
                        a={a}
                        onViewReport={(report) =>
                          router.push(`/payroll/billing-periods/${report.billingPeriodId}/reports?division=${report.divisionCode}&category=${report.billingCategory}${report.subdivisionCode ? `&subdivision=${report.subdivisionCode}` : ""}`)
                        }
                      />
                    ))}
                  </div>
                </div>
              ))}
            </div>
          )}
          {!historyLoading && historyTotalPages > 1 && (
            <div className="mt-4 bg-white rounded-xl shadow overflow-hidden">
              <PaginationBar
                page={historyPage}
                totalPages={historyTotalPages}
                totalCount={historyCount}
                limit={HISTORY_PAGE_SIZE}
                onPageChange={(p) => { setHistoryPage(p); window.scrollTo({ top: 0, behavior: "smooth" }); }}
              />
            </div>
          )}
        </>
      )}
    </div>
  );
}
