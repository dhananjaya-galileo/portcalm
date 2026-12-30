"use client";

import React, { useEffect, useState } from "react";
import {
  Plus, Calendar, X, Play, Eye, AlertCircle, Search, ChevronLeft, ChevronRight, TriangleAlert, Download,
} from "lucide-react";
import { useRouter } from "next/navigation";
import { toast } from "react-hot-toast";
import {
  listBillingPeriods,
  createBillingPeriod,
  runBilling,
  type BillingPeriod,
  type BillingRunResult,
} from "@/api/super-admin";
import { generateBillingByDateRange, type GenerateBillingResult } from "@/api/executives";
import { ModalPortal } from "@/components/ui/modal-portal";
import { formatDateShort as formatDate } from "@/utils/date-format";
import ApprovedBillingReportsTab from "./ApprovedBillingReportsTab";
import { ApprovalHistoryTab, CorrectionRequestsTab } from "./BillingReviewTabs";
import BulkDownloadModal from "./BulkDownloadModal";



// ─── Status badge ──────────────────────────────────────────────────────────────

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

// ─── Run Result Panel ──────────────────────────────────────────────────────────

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
          {/* Plain-language summary */}
          <p className="text-sm text-gray-600 leading-relaxed">{statusMessage}</p>

          {/* Stats */}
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

          {/* Error details */}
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
          <button
            onClick={onClose}
            className="w-full py-2 text-sm font-medium text-gray-600 border border-gray-300 rounded-lg hover:bg-gray-50 transition-colors"
          >
            Close
          </button>
        </div>
      </div>
    </div>
    </ModalPortal>
  );
}

// ─── Main Page ─────────────────────────────────────────────────────────────────

export default function BillingPeriodsListPage({
  basePath,
  showApprovedTab = false,
  showCorrectionTab = false,
  showHistoryTab = false,
  showBulkDownload = false,
  readOnly = false,
}: {
  basePath: string;
  showApprovedTab?: boolean;
  showCorrectionTab?: boolean;
  showHistoryTab?: boolean;
  showBulkDownload?: boolean;
  /** Hides Generate Billing, New Period and the per-period Generate. */
  readOnly?: boolean;
}) {
  const [activeTab, setActiveTab] = useState<"periods" | "approved" | "correction" | "history">("periods");
  const [correctionCount, setCorrectionCount] = useState(0);
  const [historyCount, setHistoryCount] = useState(0);
  const [periods, setPeriods] = useState<BillingPeriod[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  // Filters
  const [search, setSearch] = useState("");
  const [billingMonthFilter, setBillingMonthFilter] = useState("");

  // Pagination
  const [page, setPage] = useState(1);
  const [totalPages, setTotalPages] = useState(1);
  const [totalCount, setTotalCount] = useState(0);
  const limit = 10;

  // Create form
  const [showCreate, setShowCreate] = useState(false);
  const [createStartDate, setCreateStartDate] = useState("");
  const [createEndDate, setCreateEndDate] = useState("");
  const [creating, setCreating] = useState(false);


  // Generate billing (transactions) — per-period run
  const [generatingId, setGeneratingId] = useState<string | null>(null);
  const [runResult, setRunResult] = useState<BillingRunResult | null>(null);

  // Generate billing by date range (POST /billing/generate)
  const [showGenerateModal, setShowGenerateModal] = useState(false);
  const [generateStartDate, setGenerateStartDate] = useState("");
  const [generateEndDate, setGenerateEndDate] = useState("");
  const [generating, setGenerating] = useState(false);
  const [generateResult, setGenerateResult] = useState<GenerateBillingResult | null>(null);

  const [showBulkDownloadModal, setShowBulkDownloadModal] = useState(false);

  // Date range filter
  const [filterStartDate, setFilterStartDate] = useState("");
  const [filterEndDate, setFilterEndDate] = useState("");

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

  // Reset to page 1 when filters change
  const handleSearchChange = (val: string) => {
    setSearch(val);
    setPage(1);
  };

  const handleMonthFilterChange = (val: string) => {
    setBillingMonthFilter(val);
    setPage(1);
  };

  const handleCreate = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!createStartDate || !createEndDate) {
      toast.error("Please select both start and end dates");
      return;
    }
    if (createEndDate <= createStartDate) {
      toast.error("End date must be after start date");
      return;
    }
    try {
      setCreating(true);
      const billingMonth = createEndDate.slice(0, 7);
      await createBillingPeriod({ startDate: createStartDate, endDate: createEndDate, billingMonth });
      toast.success("Billing period created");
      setShowCreate(false);
      setCreateStartDate("");
      setCreateEndDate("");
      setPage(1);
      fetchPeriods(1, search, billingMonthFilter, filterStartDate, filterEndDate);
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Failed to create billing period");
    } finally {
      setCreating(false);
    }
  };


  const handleGenerate = async (period: BillingPeriod) => {
    try {
      setGeneratingId(period.id);
      const result = await runBilling(period.id);
      setRunResult(result);
      toast.success(`Billing generated: ${result.created} transactions created`);
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Failed to generate billing");
    } finally {
      setGeneratingId(null);
    }
  };

  const handleGenerateByDateRange = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!generateStartDate || !generateEndDate) {
      toast.error("Please select both start and end dates");
      return;
    }
    if (generateEndDate <= generateStartDate) {
      toast.error("End date must be after start date");
      return;
    }
    try {
      setGenerating(true);
      const result = await generateBillingByDateRange(generateStartDate, generateEndDate);
      setGenerateResult(result);
      setShowGenerateModal(false);
      setGenerateStartDate("");
      setGenerateEndDate("");
      setPage(1);
      fetchPeriods(1, search, billingMonthFilter, filterStartDate, filterEndDate);
      toast.success(`Billing generated — ${result.created} transactions created`);
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Failed to generate billing");
    } finally {
      setGenerating(false);
    }
  };

  const tabs: { id: typeof activeTab; label: string; count?: number }[] = [
    { id: "periods", label: "Billing Periods" },
    ...(showApprovedTab ? [{ id: "approved" as const, label: "Approved Reports" }] : []),
    ...(showCorrectionTab ? [{ id: "correction" as const, label: "Request for Correction", count: correctionCount }] : []),
    ...(showHistoryTab ? [{ id: "history" as const, label: "History", count: historyCount }] : []),
  ];

  return (
    <div className="max-w-6xl mx-auto">
      {/* Modals */}
      {runResult && <RunResultPanel result={runResult} onClose={() => setRunResult(null)} />}
      {generateResult && <RunResultPanel result={{ ...generateResult, errors: generateResult.errors ?? [] }} onClose={() => setGenerateResult(null)} />}
      {showBulkDownloadModal && <BulkDownloadModal onClose={() => setShowBulkDownloadModal(false)} />}

      <div className="mb-8 flex items-center justify-between">
        <div>
          <h1 className="text-3xl font-bold text-gray-900">Billing Periods</h1>
          <p className="text-gray-600 mt-1">
            {readOnly ? "View billing periods and reports" : "Manage billing periods for payroll and invoicing"}
          </p>
        </div>
        {activeTab === "periods" && (
          <div className="flex items-center gap-3">
            {showBulkDownload && (
              <button
                onClick={() => setShowBulkDownloadModal(true)}
                className="inline-flex items-center px-4 py-2 bg-white text-gray-700 border border-gray-300 rounded-lg hover:bg-gray-50 transition-colors text-sm font-medium"
              >
                <Download size={16} className="mr-2" />
                Bulk Download
              </button>
            )}
            {!readOnly && (
              <>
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
              </>
            )}
          </div>
        )}
      </div>

      {/* Tab bar */}
      {tabs.length > 1 && (
        <div className="flex gap-1 mb-6 border-b border-gray-200">
          {tabs.map(({ id, label, count }) => (
            <button
              key={id}
              onClick={() => setActiveTab(id)}
              className={`px-5 py-2.5 text-sm font-medium rounded-t-lg transition-colors flex items-center gap-2 ${
                activeTab === id
                  ? "bg-white border border-b-white border-gray-200 text-gray-900 -mb-px"
                  : "text-gray-500 hover:text-gray-700"
              }`}
            >
              {label}
              {!!count && (
                <span className="text-[11px] font-semibold px-1.5 py-0.5 rounded-full bg-gray-100 text-gray-500">
                  {count}
                </span>
              )}
            </button>
          ))}
        </div>
      )}

      {activeTab === "approved" && <ApprovedBillingReportsTab basePath={basePath} />}

      {/* Kept mounted while hidden so the tab bar can show their counts */}
      {showCorrectionTab && (
        <div className={activeTab === "correction" ? "" : "hidden"}>
          <CorrectionRequestsTab basePath={basePath} onCountChange={setCorrectionCount} />
        </div>
      )}
      {showHistoryTab && (
        <div className={activeTab === "history" ? "" : "hidden"}>
          <ApprovalHistoryTab basePath={basePath} onCountChange={setHistoryCount} />
        </div>
      )}

      {activeTab === "periods" && (<>

      {/* Generate Billing by Date Range Modal */}
      {showGenerateModal && (
        <ModalPortal>
          <div className="fixed inset-0 bg-black/60 backdrop-blur-sm flex items-center justify-center p-2 sm:p-4 z-50 animate-fadeIn">
          <div className="bg-white rounded-2xl shadow-2xl w-full max-w-md">
            <div className="flex items-center justify-between px-6 py-4 border-b border-gray-100">
              <div>
                <h2 className="text-lg font-semibold text-gray-900 flex items-center gap-2">
                  <Play size={18} className="text-blue-500" />
                  Generate Billing
                </h2>
                <p className="text-sm text-gray-500 mt-0.5">
                  Creates a billing period and runs the billing engine for the date range.
                </p>
              </div>
              <button
                onClick={() => { setShowGenerateModal(false); setGenerateStartDate(""); setGenerateEndDate(""); }}
                className="p-2 rounded-lg text-gray-400 hover:bg-gray-100 transition-colors"
              >
                <X size={18} />
              </button>
            </div>

            <form id="generate-form" onSubmit={handleGenerateByDateRange} className="px-6 py-5 space-y-4">
              <div>
                <label className="block text-sm font-medium text-gray-700 mb-1">Start Date</label>
                <input
                  type="date"
                  value={generateStartDate}
                  onChange={(e) => setGenerateStartDate(e.target.value)}
                  className="w-full border border-gray-300 rounded-lg px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-blue-500"
                  required
                />
              </div>
              <div>
                <label className="block text-sm font-medium text-gray-700 mb-1">End Date</label>
                <input
                  type="date"
                  value={generateEndDate}
                  min={generateStartDate || undefined}
                  onChange={(e) => setGenerateEndDate(e.target.value)}
                  className="w-full border border-gray-300 rounded-lg px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-blue-500"
                  required
                />
              </div>

              {/* Multi-month warning */}
              {generateStartDate && generateEndDate && (() => {
                const s = new Date(generateStartDate);
                const e = new Date(generateEndDate);
                const monthDiff = (e.getFullYear() * 12 + e.getMonth()) - (s.getFullYear() * 12 + s.getMonth());
                const spansMultipleMonths = monthDiff > 1;
                if (!spansMultipleMonths) return null;
                return (
                  <div className="flex gap-2.5 bg-amber-50 border border-amber-200 rounded-xl px-4 py-3">
                    <TriangleAlert size={16} className="text-amber-500 flex-shrink-0 mt-0.5" />
                    <div className="text-xs text-amber-800 leading-relaxed">
                      <span className="font-semibold">Multi-month range detected.</span> HR Management Fee (HRM) is a monthly fee — it will only be charged <span className="font-semibold">once</span> for this entire range instead of once per month. For accurate HRM billing, run billing <span className="font-semibold">month by month</span>.
                    </div>
                  </div>
                );
              })()}
            </form>

            <div className="px-6 py-4 border-t border-gray-100 flex gap-3 justify-end">
              <button
                type="button"
                onClick={() => { setShowGenerateModal(false); setGenerateStartDate(""); setGenerateEndDate(""); }}
                className="px-4 py-2 text-sm text-gray-600 border border-gray-300 rounded-lg hover:bg-gray-50"
              >
                Cancel
              </button>
              <button
                type="submit"
                form="generate-form"
                disabled={generating}
                className="inline-flex items-center gap-2 px-4 py-2 text-sm bg-blue-600 text-white rounded-lg hover:bg-blue-700 disabled:opacity-50"
              >
                <Play size={14} className={generating ? "animate-pulse" : ""} />
                {generating ? "Generating..." : "Generate"}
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
          <input
            type="text"
            placeholder="Search billing periods..."
            value={search}
            onChange={(e) => handleSearchChange(e.target.value)}
            className="w-full pl-9 pr-3 py-2 border border-gray-300 rounded-lg text-sm focus:outline-none focus:ring-2 focus:ring-blue-500"
          />
        </div>
        <div className="flex items-center gap-2">
          <label className="text-sm text-gray-600 whitespace-nowrap">Month:</label>
          <input
            type="month"
            value={billingMonthFilter}
            onChange={(e) => handleMonthFilterChange(e.target.value)}
            className="border border-gray-300 rounded-lg px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-blue-500"
          />
        </div>
        <div className="flex items-center gap-2">
          <label className="text-sm text-gray-600 whitespace-nowrap">From:</label>
          <input
            type="date"
            value={filterStartDate}
            onChange={(e) => { setFilterStartDate(e.target.value); setPage(1); }}
            className="border border-gray-300 rounded-lg px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-blue-500"
          />
        </div>
        <div className="flex items-center gap-2">
          <label className="text-sm text-gray-600 whitespace-nowrap">To:</label>
          <input
            type="date"
            value={filterEndDate}
            min={filterStartDate || undefined}
            onChange={(e) => { setFilterEndDate(e.target.value); setPage(1); }}
            className="border border-gray-300 rounded-lg px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-blue-500"
          />
        </div>
        {(search || billingMonthFilter || filterStartDate || filterEndDate) && (
          <button
            onClick={() => { setSearch(""); setBillingMonthFilter(""); setFilterStartDate(""); setFilterEndDate(""); setPage(1); }}
            className="text-sm text-gray-500 hover:text-gray-700 underline"
          >
            Clear filters
          </button>
        )}
      </div>

      {/* New Period Modal */}
      {showCreate && (
        <ModalPortal>
          <div className="fixed inset-0 bg-black/60 backdrop-blur-sm flex items-center justify-center p-2 sm:p-4 z-50 animate-fadeIn">
            <div className="bg-white rounded-2xl shadow-2xl w-full max-w-md">
              <div className="flex items-center justify-between px-6 py-4 border-b border-gray-100">
                <div>
                  <h2 className="text-lg font-semibold text-gray-900 flex items-center gap-2">
                    <Plus size={18} className="text-gray-700" />
                    New Billing Period
                  </h2>
                  <p className="text-sm text-gray-500 mt-0.5">
                    Creates a billing period for the selected month.
                  </p>
                </div>
                <button
                  onClick={() => { setShowCreate(false); setCreateStartDate(""); setCreateEndDate(""); }}
                  className="p-2 rounded-lg text-gray-400 hover:bg-gray-100 transition-colors"
                >
                  <X size={18} />
                </button>
              </div>

              <form id="create-form" onSubmit={handleCreate} className="px-6 py-5 space-y-4">
                <div>
                  <label className="block text-sm font-medium text-gray-700 mb-1">Start Date</label>
                  <input
                    type="date"
                    value={createStartDate}
                    onChange={(e) => setCreateStartDate(e.target.value)}
                    className="w-full border border-gray-300 rounded-lg px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-blue-500"
                    required
                  />
                </div>
                <div>
                  <label className="block text-sm font-medium text-gray-700 mb-1">End Date</label>
                  <input
                    type="date"
                    value={createEndDate}
                    min={createStartDate || undefined}
                    onChange={(e) => setCreateEndDate(e.target.value)}
                    className="w-full border border-gray-300 rounded-lg px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-blue-500"
                    required
                  />
                </div>
              </form>

              <div className="px-6 py-4 border-t border-gray-100 flex gap-3 justify-end">
                <button
                  type="button"
                  onClick={() => { setShowCreate(false); setCreateStartDate(""); setCreateEndDate(""); }}
                  className="px-4 py-2 text-sm text-gray-600 border border-gray-300 rounded-lg hover:bg-gray-50"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  form="create-form"
                  disabled={creating}
                  className="inline-flex items-center gap-2 px-4 py-2 text-sm bg-gray-900 text-white rounded-lg hover:bg-gray-800 disabled:opacity-50"
                >
                  <Plus size={14} />
                  {creating ? "Creating..." : "Create"}
                </button>
              </div>
            </div>
          </div>
        </ModalPortal>
      )}

      {loading && (
        <div className="bg-white rounded-xl shadow p-8 text-center text-gray-500">
          Loading billing periods...
        </div>
      )}

      {error && !loading && (
        <div className="bg-red-50 border border-red-200 rounded-xl p-4 text-red-700">
          {error}
        </div>
      )}

      {!loading && !error && periods.length === 0 && (
        <div className="bg-white rounded-xl shadow p-8 text-center text-gray-500">
          {search || billingMonthFilter
            ? "No billing periods match your filters."
            : readOnly
            ? "No billing periods yet."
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
                        {/* Step 1: Generate billing transactions */}
                        {!readOnly && (
                          <button
                            onClick={() => handleGenerate(period)}
                            disabled={generatingId === period.id}
                            className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-blue-50 text-blue-700 hover:bg-blue-100 disabled:opacity-50 text-xs font-medium transition-colors"
                            title="Run billing engine to generate transactions"
                          >
                            <Play size={13} />
                            {generatingId === period.id ? "Running..." : "Generate"}
                          </button>
                        )}

                        {/* Step 2: View billing reports */}
                        <button
                          onClick={() => router.push(`${basePath}/billing-periods/${period.id}/reports`)}
                          className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-gray-100 text-gray-600 hover:bg-gray-200 text-xs font-medium transition-colors"
                          title="View billing reports for this period"
                        >
                          <Eye size={13} />
                          View Reports
                        </button>

                      </div>
                    </td>
                  </tr>
              ))}
            </tbody>
          </table>

          {/* Pagination */}
          {totalPages > 1 && (
            <div className="px-6 py-3 border-t border-gray-100 flex items-center justify-between text-sm text-gray-600">
              <span>
                Showing {(page - 1) * limit + 1}–{Math.min(page * limit, totalCount)} of {totalCount}
              </span>
              <div className="flex items-center gap-1">
                <button
                  onClick={() => setPage((p) => Math.max(1, p - 1))}
                  disabled={page === 1}
                  className="p-1.5 rounded-lg hover:bg-gray-100 disabled:opacity-40 disabled:cursor-not-allowed"
                >
                  <ChevronLeft size={16} />
                </button>
                {Array.from({ length: totalPages }, (_, i) => i + 1)
                  .filter((p) => p === 1 || p === totalPages || Math.abs(p - page) <= 1)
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
                        onClick={() => setPage(item as number)}
                        className={`w-8 h-8 rounded-lg text-sm font-medium ${page === item ? "bg-gray-900 text-white" : "hover:bg-gray-100"}`}
                      >
                        {item}
                      </button>
                    )
                  )}
                <button
                  onClick={() => setPage((p) => Math.min(totalPages, p + 1))}
                  disabled={page === totalPages}
                  className="p-1.5 rounded-lg hover:bg-gray-100 disabled:opacity-40 disabled:cursor-not-allowed"
                >
                  <ChevronRight size={16} />
                </button>
              </div>
            </div>
          )}
        </div>
      )}
      </>)}
    </div>
  );
}
