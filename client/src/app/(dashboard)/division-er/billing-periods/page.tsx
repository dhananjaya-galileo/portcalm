"use client";

import { useEffect, useState } from "react";
import { Eye, Clock, FileText, CheckCircle, XCircle, Calendar } from "lucide-react";
import { useRouter } from "next/navigation";
import {
  getPendingApprovalBillingReports,
  getMyBillingApprovals,
  type BillingReport,
  type MyBillingApproval,
} from "@/api/super-admin";
import { formatDateShort as formatDate } from "@/utils/date-format";

function formatDateTime(iso: string) {
  return new Date(iso).toLocaleDateString("en-GB", {
    day: "2-digit",
    month: "short",
    year: "numeric",
  });
}

const CATEGORY_LABELS: Record<string, string> = {
  LEP: "Landing Endorsement",
  RVP: "Resident Visa",
  ONB: "Onboarding",
  HRM: "HR Management",
  HR_REVENUE: "HR Revenue Report",
  VISA_REVENUE: "Visa Revenue Report",
};

const STATUS_STYLES: Record<string, string> = {
  SUBMITTED: "bg-blue-50 text-blue-700",
  IN_PROGRESS: "bg-indigo-50 text-indigo-700",
  APPROVED: "bg-green-50 text-green-700",
  REJECTED: "bg-red-50 text-red-700",
  DRAFT: "bg-gray-100 text-gray-600",
};

const STATUS_COLORS: Record<string, string> = {
  APPROVED: "bg-green-50 text-green-700 border-green-200",
  REJECTED: "bg-red-50 text-red-700 border-red-200",
  IN_PROGRESS: "bg-indigo-50 text-indigo-700 border-indigo-200",
  SUBMITTED: "bg-blue-50 text-blue-700 border-blue-200",
  DRAFT: "bg-gray-100 text-gray-600 border-gray-200",
};

function ApprovalHistoryCard({ a }: { a: MyBillingApproval }) {
  const router = useRouter();
  return (
    <div
      className={`rounded-xl border p-4 flex flex-col gap-2 ${
        a.action === "APPROVED"
          ? "bg-green-50/60 border-green-100"
          : "bg-red-50/60 border-red-100"
      }`}
    >
      <div className="flex items-start justify-between gap-2">
        <div className="flex items-center gap-1.5">
          {a.action === "APPROVED" ? (
            <CheckCircle size={14} className="text-green-600 shrink-0" />
          ) : (
            <XCircle size={14} className="text-red-600 shrink-0" />
          )}
          <span
            className={`text-xs font-bold uppercase tracking-wide ${
              a.action === "APPROVED" ? "text-green-700" : "text-red-700"
            }`}
          >
            {a.action === "APPROVED" ? "Approved" : "Rejected"}
          </span>
        </div>
        <span
          className={`text-[10px] font-semibold px-2 py-0.5 rounded-full border ${
            STATUS_COLORS[a.report.status] ?? "bg-gray-100 text-gray-500 border-gray-200"
          }`}
        >
          {a.report.status.replace("_", " ")}
        </span>
      </div>

      <div>
        <p className="text-sm font-semibold text-gray-800">
          {CATEGORY_LABELS[a.report.billingCategory] ?? a.report.billingCategory}
        </p>
        <p className="text-xs text-gray-500 mt-0.5">
          {a.report.divisionCode} · {a.report.billingPeriod.billingMonth}
        </p>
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
          "{a.notes}"
        </p>
      )}

      <div className="flex items-end justify-between gap-2 mt-auto pt-2 border-t border-gray-200">
        {a.signatureData ? (
          <div className="bg-white border border-gray-200 rounded-lg px-2 py-1">
            <p className="text-[9px] text-gray-400 uppercase tracking-wide mb-0.5 text-center">
              Signature
            </p>
            <img src={a.signatureData} alt="Signature" className="h-7 object-contain" />
          </div>
        ) : (
          <span />
        )}
        <p className="text-[10px] text-gray-400 text-right leading-tight">
          {formatDateTime(a.approvedAt)}
        </p>
      </div>

      <button
        onClick={() =>
          router.push(
            `/division-er/billing-periods/${a.report.billingPeriodId}/reports?division=${a.report.divisionCode}&category=${a.report.billingCategory}&subdivision=${a.report.subdivisionCode ?? ""}`
          )
        }
        className="text-[11px] text-blue-600 hover:underline font-medium mt-1 text-left"
      >
        View billing period →
      </button>
    </div>
  );
}

function HistoryTab({
  approvals,
  loading,
}: {
  approvals: MyBillingApproval[];
  loading: boolean;
}) {
  if (loading) {
    return (
      <div className="bg-white rounded-xl shadow p-8 text-center text-gray-500">
        Loading history...
      </div>
    );
  }

  const validApprovals = approvals.filter((a) => a.report != null);

  if (validApprovals.length === 0) {
    return (
      <div className="bg-white rounded-xl shadow p-12 text-center">
        <div className="flex flex-col items-center gap-3">
          <div className="w-12 h-12 rounded-full bg-gray-100 flex items-center justify-center">
            <Clock size={22} className="text-gray-400" />
          </div>
          <p className="text-gray-600 font-medium">No history yet</p>
          <p className="text-sm text-gray-400">
            Your approval and rejection actions will appear here.
          </p>
        </div>
      </div>
    );
  }

  // Group by billing period
  const periodMap = new Map<
    string,
    {
      billingMonth: string;
      startDate: string;
      endDate: string;
      approvals: MyBillingApproval[];
    }
  >();
  for (const a of validApprovals) {
    const pid = a.report.billingPeriodId;
    if (!periodMap.has(pid)) {
      periodMap.set(pid, {
        billingMonth: a.report.billingPeriod.billingMonth,
        startDate: a.report.billingPeriod.startDate,
        endDate: a.report.billingPeriod.endDate,
        approvals: [],
      });
    }
    periodMap.get(pid)!.approvals.push(a);
  }

  const periods = [...periodMap.entries()].sort((a, b) =>
    b[1].billingMonth.localeCompare(a[1].billingMonth)
  );

  return (
    <div className="space-y-6">
      {periods.map(([periodId, period]) => {
        const approvedCount = period.approvals.filter((a) => a.action === "APPROVED").length;
        const rejectedCount = period.approvals.filter((a) => a.action === "REJECTED").length;
        return (
          <div
            key={periodId}
            className="bg-white rounded-xl shadow border border-gray-100 overflow-hidden"
          >
            <div className="flex items-center justify-between px-6 py-4 border-b border-gray-100 bg-gray-50">
              <div className="flex items-center gap-3">
                <div className="w-8 h-8 rounded-lg bg-blue-100 flex items-center justify-center">
                  <Calendar size={16} className="text-blue-600" />
                </div>
                <div>
                  <p className="text-sm font-semibold text-gray-900 flex items-center gap-2">
                    <Calendar size={14} className="text-blue-500" />
                    {period.billingMonth}
                  </p>
                  <p className="text-xs text-gray-500 mt-0.5">
                    {formatDate(period.startDate)} → {formatDate(period.endDate)} ·{" "}
                    {approvedCount > 0 && (
                      <span className="text-green-600 font-medium">{approvedCount} approved</span>
                    )}
                    {approvedCount > 0 && rejectedCount > 0 && ", "}
                    {rejectedCount > 0 && (
                      <span className="text-red-600 font-medium">{rejectedCount} rejected</span>
                    )}
                  </p>
                </div>
              </div>
            </div>
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3 p-5">
              {period.approvals.map((a) => (
                <ApprovalHistoryCard key={a.id} a={a} />
              ))}
            </div>
          </div>
        );
      })}
    </div>
  );
}

export default function DivisionErBillingApprovalsPage() {
  const [activeTab, setActiveTab] = useState<"pending" | "history">("pending");
  const [reports, setReports] = useState<BillingReport[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [myApprovals, setMyApprovals] = useState<MyBillingApproval[]>([]);
  const [approvalsLoading, setApprovalsLoading] = useState(true);
  const router = useRouter();

  useEffect(() => {
    getPendingApprovalBillingReports()
      .then(setReports)
      .catch((err) => setError(err instanceof Error ? err.message : "Failed to load"))
      .finally(() => setLoading(false));
  }, []);

  useEffect(() => {
    getMyBillingApprovals()
      .then(setMyApprovals)
      .catch(() => {})
      .finally(() => setApprovalsLoading(false));
  }, []);

  const historyCount = myApprovals.length;

  return (
    <div className="max-w-6xl mx-auto">
      <div className="mb-6">
        <h1 className="text-3xl font-bold text-gray-900">Billing Approvals</h1>
        <p className="text-gray-600 mt-1">Reports pending your approval</p>
      </div>

      <div className="flex gap-1 mb-6 border-b border-gray-200">
        <button
          onClick={() => setActiveTab("pending")}
          className={`px-5 py-2.5 text-sm font-medium rounded-t-lg transition-colors flex items-center gap-2 ${
            activeTab === "pending"
              ? "bg-white border border-b-white border-gray-200 text-gray-900 -mb-px"
              : "text-gray-500 hover:text-gray-700"
          }`}
        >
          Pending Approvals
          {reports.length > 0 && (
            <span
              className={`text-[11px] font-semibold px-1.5 py-0.5 rounded-full ${
                activeTab === "pending"
                  ? "bg-blue-100 text-blue-700"
                  : "bg-gray-100 text-gray-500"
              }`}
            >
              {reports.length}
            </span>
          )}
        </button>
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
            <span
              className={`text-[11px] font-semibold px-1.5 py-0.5 rounded-full ${
                activeTab === "history"
                  ? "bg-green-100 text-green-700"
                  : "bg-gray-100 text-gray-500"
              }`}
            >
              {historyCount}
            </span>
          )}
        </button>
      </div>

      {activeTab === "history" && (
        <HistoryTab approvals={myApprovals} loading={approvalsLoading} />
      )}

      {activeTab === "pending" && (
        <>
          {loading && (
            <div className="bg-white rounded-xl shadow p-8 text-center text-gray-500">
              Loading reports...
            </div>
          )}

          {error && !loading && (
            <div className="bg-red-50 border border-red-200 rounded-xl p-4 text-red-700">
              {error}
            </div>
          )}

          {!loading && !error && reports.length === 0 && (
            <div className="bg-white rounded-xl shadow p-12 text-center">
              <div className="flex flex-col items-center gap-3">
                <div className="w-12 h-12 rounded-full bg-gray-100 flex items-center justify-center">
                  <Clock size={22} className="text-gray-400" />
                </div>
                <p className="text-gray-600 font-medium">No pending approvals</p>
                <p className="text-sm text-gray-400">
                  There are no billing reports awaiting your approval right now.
                </p>
              </div>
            </div>
          )}

          {!loading && !error && reports.length > 0 && (
            <div className="bg-white rounded-xl shadow overflow-hidden">
              <table className="w-full text-sm">
                <thead>
                  <tr className="border-b border-gray-200 bg-gray-50 text-left text-xs font-semibold text-gray-500 uppercase tracking-wide">
                    <th className="px-6 py-3">Billing Period</th>
                    <th className="px-6 py-3">Category</th>
                    <th className="px-6 py-3">Division</th>
                    <th className="px-6 py-3">LOB Code</th>
                    <th className="px-6 py-3 text-center">Employees</th>
                    <th className="px-6 py-3 text-center">Status</th>
                    <th className="px-6 py-3 text-right">Actions</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-gray-100">
                  {reports.map((report) => (
                    <tr key={report.id} className="hover:bg-gray-50 transition-colors">
                      <td className="px-6 py-4">
                        <div className="flex items-center gap-2">
                          <FileText size={15} className="text-blue-500 flex-shrink-0" />
                          <div>
                            <p className="font-medium text-gray-900">
                              {report.billingPeriod.billingMonth}
                            </p>
                            <p className="text-xs text-gray-400">
                              {formatDate(report.billingPeriod.startDate)} –{" "}
                              {formatDate(report.billingPeriod.endDate)}
                            </p>
                          </div>
                        </div>
                      </td>
                      <td className="px-6 py-4 text-gray-700">
                        {CATEGORY_LABELS[report.billingCategory] ?? report.billingCategory}
                      </td>
                      <td className="px-6 py-4 text-gray-700 font-mono text-xs">
                        {report.divisionCode}
                      </td>
                      <td className="px-6 py-4 text-gray-700 font-mono text-xs">
                        {report.subdivisionCode || "—"}
                      </td>
                      <td className="px-6 py-4 text-center text-gray-600">
                        {report.employeeCount}
                      </td>
                      <td className="px-6 py-4 text-center">
                        <span
                          className={`inline-block px-2 py-0.5 rounded-full text-xs font-semibold ${
                            STATUS_STYLES[report.status] ?? "bg-gray-100 text-gray-500"
                          }`}
                        >
                          {report.status.replace("_", " ")}
                        </span>
                      </td>
                      <td className="px-6 py-4 text-right">
                        <button
                          onClick={() =>
                            router.push(
                              `/division-er/billing-periods/${report.billingPeriodId}/reports?division=${report.divisionCode}&category=${report.billingCategory}&subdivision=${report.subdivisionCode ?? ""}`
                            )
                          }
                          className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-gray-100 text-gray-600 hover:bg-gray-200 text-xs font-medium transition-colors"
                        >
                          <Eye size={13} /> Review
                        </button>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </>
      )}
    </div>
  );
}
