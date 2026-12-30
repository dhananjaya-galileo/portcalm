"use client";

import { useEffect, useState } from "react";
import { Calendar, CheckCircle, ChevronLeft, ChevronRight, Clock, Eye, RotateCcw, XCircle } from "lucide-react";
import { useRouter } from "next/navigation";
import { toast } from "react-hot-toast";
import {
  getApprovalFlow,
  getMyBillingApprovalsPaged,
  getPendingApprovalBillingReportsPaged,
  type BillingReport,
  type MyBillingApproval,
} from "@/api/super-admin";
import { formatDateShort as formatDate } from "@/utils/date-format";
import { getEffectiveApprovalRoles } from "./BillingApprovalSection";

const CATEGORY_LABELS: Record<string, string> = {
  LEP: "Landing Endorsement Processing",
  RVP: "Resident Visa Processing",
  ONB: "Onboarding Processing Fee",
  HRM: "HR Management Fee",
  HR_REVENUE: "HR Revenue Report",
  VISA_REVENUE: "Visa Revenue Report",
};

// HR Revenue reports are handled on their own page, so they stay out of the correction list.
const CORRECTION_CATEGORIES = ["LEP", "RVP", "ONB", "HRM"] as const;

const CORRECTION_PAGE_SIZE = 12;
const HISTORY_PAGE_SIZE = 15;

function reportUrl(
  basePath: string,
  report: { billingPeriodId: string; divisionCode: string; subdivisionCode: string | null; billingCategory: string },
) {
  const qs = new URLSearchParams({
    division: report.divisionCode,
    subdivision: report.subdivisionCode ?? "",
    category: report.billingCategory,
  });
  return `${basePath}/billing-periods/${report.billingPeriodId}/reports?${qs.toString()}`;
}

function Pager({
  page,
  totalPages,
  totalCount,
  pageSize,
  onPageChange,
}: {
  page: number;
  totalPages: number;
  totalCount: number;
  pageSize: number;
  onPageChange: (page: number) => void;
}) {
  return (
    <div className="mt-4 bg-white rounded-xl shadow px-6 py-3 flex items-center justify-between text-sm text-gray-600">
      <span>
        Showing {(page - 1) * pageSize + 1}–{Math.min(page * pageSize, totalCount)} of {totalCount}
      </span>
      <div className="flex items-center gap-1">
        <button
          onClick={() => onPageChange(Math.max(1, page - 1))}
          disabled={page === 1}
          className="p-1.5 rounded-lg hover:bg-gray-100 disabled:opacity-40 disabled:cursor-not-allowed"
        >
          <ChevronLeft size={16} />
        </button>
        <span className="px-2">Page {page} of {totalPages}</span>
        <button
          onClick={() => onPageChange(Math.min(totalPages, page + 1))}
          disabled={page === totalPages}
          className="p-1.5 rounded-lg hover:bg-gray-100 disabled:opacity-40 disabled:cursor-not-allowed"
        >
          <ChevronRight size={16} />
        </button>
      </div>
    </div>
  );
}

// Rejected reports go back to the flow's first step, so correction work exists only for a
// role the Super Admin has set as step 1 of a flow.
export function useIsFirstStepRole(role?: string) {
  const [isFirstStep, setIsFirstStep] = useState(false);

  useEffect(() => {
    if (!role) return;
    let stale = false;
    Promise.all(CORRECTION_CATEGORIES.map((category) => getApprovalFlow(category)))
      .then((flows) => {
        if (stale) return;
        setIsFirstStep(
          flows.some((steps, i) =>
            getEffectiveApprovalRoles(role, CORRECTION_CATEGORIES[i]).some((r) => steps[0]?.allowedRoles.includes(r)),
          ),
        );
      })
      .catch(() => {});
    return () => { stale = true; };
  }, [role]);

  return isFirstStep;
}

// Reports returned to the signed-in user's first step for correction.
export function CorrectionRequestsTab({
  basePath,
  onCountChange,
}: {
  basePath: string;
  onCountChange?: (count: number) => void;
}) {
  const [reports, setReports] = useState<BillingReport[]>([]);
  const [loading, setLoading] = useState(true);
  const [page, setPage] = useState(1);
  const [totalPages, setTotalPages] = useState(1);
  const [totalCount, setTotalCount] = useState(0);

  const router = useRouter();

  const goToPage = (p: number) => {
    if (p === page) return;
    setLoading(true);
    setPage(p);
  };

  useEffect(() => {
    getPendingApprovalBillingReportsPaged({
      page,
      limit: CORRECTION_PAGE_SIZE,
      categories: [...CORRECTION_CATEGORIES],
      returned: true,
    })
      .then((res) => {
        setReports(res.data);
        setTotalPages(Math.max(1, res.pagination.totalPages));
        setTotalCount(res.pagination.total);
        onCountChange?.(res.pagination.total);
      })
      .catch((err) => toast.error(err instanceof Error ? err.message : "Failed to load correction requests"))
      .finally(() => setLoading(false));
  }, [page, onCountChange]);

  if (loading) {
    return <div className="bg-white rounded-xl shadow p-8 text-center text-gray-500">Loading correction requests...</div>;
  }

  if (reports.length === 0) {
    return <div className="bg-white rounded-xl shadow p-8 text-center text-gray-500">No reports returned for correction.</div>;
  }

  return (
    <>
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
        {reports.map((report) => {
          const rejection = report.approvals?.[0];
          return (
            <div key={report.id} className="bg-white rounded-xl border border-red-100 shadow-sm p-4 flex flex-col gap-3">
              <div className="flex items-start justify-between gap-2">
                <span className="text-[10px] font-semibold px-2 py-0.5 rounded-full border bg-red-50 text-red-700 border-red-200">
                  CORRECTION REQUESTED
                </span>
                {rejection && <span className="text-[10px] text-gray-400">{formatDate(rejection.approvedAt)}</span>}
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
                  &ldquo;{report.rejectionReason}&rdquo;
                </p>
              )}
              <button
                onClick={() => router.push(reportUrl(basePath, report))}
                className="mt-auto inline-flex items-center justify-center gap-1.5 px-3 py-2 rounded-lg bg-red-50 text-red-700 hover:bg-red-100 text-xs font-medium transition-colors w-full"
              >
                <RotateCcw size={13} /> Review & Correct
              </button>
            </div>
          );
        })}
      </div>
      {totalPages > 1 && (
        <Pager page={page} totalPages={totalPages} totalCount={totalCount} pageSize={CORRECTION_PAGE_SIZE} onPageChange={goToPage} />
      )}
    </>
  );
}

// The signed-in user's own approve/reject actions, grouped by billing period.
export function ApprovalHistoryTab({
  basePath,
  onCountChange,
}: {
  basePath: string;
  onCountChange?: (count: number) => void;
}) {
  const [approvals, setApprovals] = useState<MyBillingApproval[]>([]);
  const [loading, setLoading] = useState(true);
  const [page, setPage] = useState(1);
  const [totalPages, setTotalPages] = useState(1);
  const [totalCount, setTotalCount] = useState(0);

  const router = useRouter();

  const goToPage = (p: number) => {
    if (p === page) return;
    setLoading(true);
    setPage(p);
  };

  useEffect(() => {
    getMyBillingApprovalsPaged({ page, limit: HISTORY_PAGE_SIZE })
      .then((res) => {
        setApprovals(res.data);
        setTotalPages(Math.max(1, res.pagination.totalPages));
        setTotalCount(res.pagination.total);
        onCountChange?.(res.pagination.total);
      })
      .catch((err) => toast.error(err instanceof Error ? err.message : "Failed to load approval history"))
      .finally(() => setLoading(false));
  }, [page, onCountChange]);

  if (loading) {
    return <div className="bg-white rounded-xl shadow p-8 text-center text-gray-500">Loading history...</div>;
  }

  if (approvals.length === 0) {
    return <div className="bg-white rounded-xl shadow p-8 text-center text-gray-500">No approval history yet.</div>;
  }

  const periodMap = new Map<string, { period: MyBillingApproval["report"]["billingPeriod"]; approvals: MyBillingApproval[] }>();
  for (const a of approvals) {
    const pid = a.report.billingPeriodId;
    if (!periodMap.has(pid)) periodMap.set(pid, { period: a.report.billingPeriod, approvals: [] });
    periodMap.get(pid)!.approvals.push(a);
  }
  const periods = [...periodMap.entries()].sort((a, b) => b[1].period.billingMonth.localeCompare(a[1].period.billingMonth));

  return (
    <>
      <div className="space-y-6">
        {periods.map(([periodId, group]) => (
          <div key={periodId} className="bg-white rounded-xl shadow border border-gray-100 overflow-hidden">
            <div className="flex items-center justify-between px-6 py-4 border-b border-gray-100 bg-gray-50">
              <div>
                <p className="text-sm font-semibold text-gray-900 flex items-center gap-2">
                  <Calendar size={14} className="text-blue-500" />
                  {group.period.billingMonth}
                </p>
                <p className="text-xs text-gray-500 mt-0.5">
                  {formatDate(group.period.startDate)} → {formatDate(group.period.endDate)} · {group.approvals.length} report{group.approvals.length !== 1 ? "s" : ""}
                </p>
              </div>
            </div>
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3 p-5">
              {group.approvals.map((a) => {
                const approved = a.action === "APPROVED";
                return (
                  <div
                    key={a.id}
                    className={`rounded-xl border p-4 flex flex-col gap-2 ${approved ? "bg-green-50/60 border-green-100" : "bg-red-50/60 border-red-100"}`}
                  >
                    <div className="flex items-center justify-between gap-2">
                      <div className="flex items-center gap-1.5">
                        {approved ? <CheckCircle size={14} className="text-green-600 shrink-0" /> : <XCircle size={14} className="text-red-600 shrink-0" />}
                        <span className={`text-xs font-bold uppercase tracking-wide ${approved ? "text-green-700" : "text-red-700"}`}>
                          {approved ? "Approved" : "Rejected"}
                        </span>
                      </div>
                      <span className="text-[10px] text-gray-400">{formatDate(a.approvedAt)}</span>
                    </div>
                    <div>
                      <p className="text-sm font-semibold text-gray-800">
                        {CATEGORY_LABELS[a.report.billingCategory] ?? a.report.billingCategory}
                      </p>
                      <p className="text-xs text-gray-500 mt-0.5">{a.report.divisionCode}</p>
                    </div>
                    <div className="flex items-center justify-between text-xs text-gray-500">
                      <div className="flex items-center gap-1">
                        <Clock size={11} />
                        <span>{a.stepLabel}</span>
                      </div>
                      <span>{a.report.employeeCount} emp.</span>
                    </div>
                    {a.notes && (
                      <p className="text-[11px] text-gray-500 italic border-t border-gray-200 pt-2 mt-1 line-clamp-2">
                        &ldquo;{a.notes}&rdquo;
                      </p>
                    )}
                    <button
                      onClick={() => router.push(reportUrl(basePath, a.report))}
                      className="mt-1 inline-flex items-center justify-center gap-1.5 px-3 py-1.5 rounded-lg bg-gray-100 text-gray-600 hover:bg-gray-200 text-xs font-medium transition-colors w-full"
                    >
                      <Eye size={12} /> View Report
                    </button>
                  </div>
                );
              })}
            </div>
          </div>
        ))}
      </div>
      {totalPages > 1 && (
        <Pager page={page} totalPages={totalPages} totalCount={totalCount} pageSize={HISTORY_PAGE_SIZE} onPageChange={goToPage} />
      )}
    </>
  );
}
