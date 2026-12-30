"use client";

import { useEffect, useState } from "react";
import { Eye, Clock, FileText, CheckCircle, XCircle, History } from "lucide-react";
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
    hour: "2-digit",
    minute: "2-digit",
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

type Tab = "pending" | "history";

export default function ExecutiveBillingApprovalsPage() {
  const [tab, setTab] = useState<Tab>("pending");
  const [reports, setReports] = useState<BillingReport[]>([]);
  const [history, setHistory] = useState<MyBillingApproval[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const router = useRouter();

  useEffect(() => {
    setLoading(true);
    setError(null);
    if (tab === "pending") {
      getPendingApprovalBillingReports()
        .then((data) => setReports(data.filter((r) => r.billingCategory !== "HR_REVENUE" && r.billingCategory !== "VISA_REVENUE")))
        .catch((err) => setError(err instanceof Error ? err.message : "Failed to load"))
        .finally(() => setLoading(false));
    } else {
      getMyBillingApprovals()
        .then((data) => setHistory(data.filter((r) => r.report.billingCategory !== "HR_REVENUE" && r.report.billingCategory !== "VISA_REVENUE")))
        .catch((err) => setError(err instanceof Error ? err.message : "Failed to load"))
        .finally(() => setLoading(false));
    }
  }, [tab]);

  return (
    <div className="max-w-6xl mx-auto">
      <div className="mb-6">
        <h1 className="text-3xl font-bold text-gray-900">Billing Approvals</h1>
        <p className="text-gray-600 mt-1">
          {tab === "pending" ? "Reports pending your approval" : "Your approval history"}
        </p>
      </div>

      {/* Tabs */}
      <div className="flex gap-1 mb-6 border-b border-gray-200">
        <button
          onClick={() => setTab("pending")}
          className={`px-4 py-2.5 text-sm font-medium rounded-t-lg transition-colors -mb-px border-b-2 ${
            tab === "pending"
              ? "border-blue-600 text-blue-600 bg-white"
              : "border-transparent text-gray-500 hover:text-gray-700"
          }`}
        >
          <span className="flex items-center gap-2">
            <Clock size={14} />
            Pending Approvals
          </span>
        </button>
        <button
          onClick={() => setTab("history")}
          className={`px-4 py-2.5 text-sm font-medium rounded-t-lg transition-colors -mb-px border-b-2 ${
            tab === "history"
              ? "border-blue-600 text-blue-600 bg-white"
              : "border-transparent text-gray-500 hover:text-gray-700"
          }`}
        >
          <span className="flex items-center gap-2">
            <History size={14} />
            Approval History
          </span>
        </button>
      </div>

      {loading && (
        <div className="bg-white rounded-xl shadow p-8 text-center text-gray-500">
          Loading reports...
        </div>
      )}

      {error && !loading && (
        <div className="bg-red-50 border border-red-200 rounded-xl p-4 text-red-700">{error}</div>
      )}

      {/* Pending tab */}
      {!loading && !error && tab === "pending" && (
        <>
          {reports.length === 0 ? (
            <div className="bg-white rounded-xl shadow p-12 text-center">
              <div className="flex flex-col items-center gap-3">
                <div className="w-12 h-12 rounded-full bg-gray-100 flex items-center justify-center">
                  <Clock size={22} className="text-gray-400" />
                </div>
                <p className="text-gray-600 font-medium">No pending approvals</p>
                <p className="text-sm text-gray-400">There are no billing reports awaiting your approval right now.</p>
              </div>
            </div>
          ) : (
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
                    <th className="px-6 py-3">Pending At</th>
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
                            <p className="font-medium text-gray-900">{report.billingPeriod.billingMonth}</p>
                            <p className="text-xs text-gray-400">
                              {formatDate(report.billingPeriod.startDate)} – {formatDate(report.billingPeriod.endDate)}
                            </p>
                          </div>
                        </div>
                      </td>
                      <td className="px-6 py-4 text-gray-700">
                        {CATEGORY_LABELS[report.billingCategory] ?? report.billingCategory}
                      </td>
                      <td className="px-6 py-4 text-gray-700 font-mono text-xs">{report.divisionCode}</td>
                      <td className="px-6 py-4 text-gray-700 font-mono text-xs">{report.subdivisionCode || "—"}</td>
                      <td className="px-6 py-4 text-center text-gray-600">{report.employeeCount}</td>
                      <td className="px-6 py-4 text-center">
                        <span className={`inline-block px-2 py-0.5 rounded-full text-xs font-semibold ${STATUS_STYLES[report.status] ?? "bg-gray-100 text-gray-500"}`}>
                          {report.status.replace("_", " ")}
                        </span>
                      </td>
                      <td className="px-6 py-4 text-xs text-gray-500">{report.currentStepLabel ?? "—"}</td>
                      <td className="px-6 py-4 text-right">
                        <button
                          onClick={() =>
                            router.push(
                              `/executive/billing-periods/${report.billingPeriodId}/reports?division=${report.divisionCode}&category=${report.billingCategory}&subdivision=${report.subdivisionCode ?? ""}`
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

      {/* History tab */}
      {!loading && !error && tab === "history" && (
        <>
          {history.length === 0 ? (
            <div className="bg-white rounded-xl shadow p-12 text-center">
              <div className="flex flex-col items-center gap-3">
                <div className="w-12 h-12 rounded-full bg-gray-100 flex items-center justify-center">
                  <History size={22} className="text-gray-400" />
                </div>
                <p className="text-gray-600 font-medium">No approval history</p>
                <p className="text-sm text-gray-400">You haven&apos;t approved or rejected any billing reports yet.</p>
              </div>
            </div>
          ) : (
            <div className="bg-white rounded-xl shadow overflow-hidden">
              <table className="w-full text-sm">
                <thead>
                  <tr className="border-b border-gray-200 bg-gray-50 text-left text-xs font-semibold text-gray-500 uppercase tracking-wide">
                    <th className="px-6 py-3">Billing Period</th>
                    <th className="px-6 py-3">Category</th>
                    <th className="px-6 py-3">Division</th>
                    <th className="px-6 py-3">LOB Code</th>
                    <th className="px-6 py-3">Step</th>
                    <th className="px-6 py-3 text-center">Action</th>
                    <th className="px-6 py-3 text-center">Report Status</th>
                    <th className="px-6 py-3">Date</th>
                    <th className="px-6 py-3 text-right">View</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-gray-100">
                  {history.map((item) => (
                    <tr key={item.id} className="hover:bg-gray-50 transition-colors">
                      <td className="px-6 py-4">
                        <div className="flex items-center gap-2">
                          <FileText size={15} className="text-blue-500 flex-shrink-0" />
                          <div>
                            <p className="font-medium text-gray-900">{item.report.billingPeriod.billingMonth}</p>
                            <p className="text-xs text-gray-400">
                              {formatDate(item.report.billingPeriod.startDate)} – {formatDate(item.report.billingPeriod.endDate)}
                            </p>
                          </div>
                        </div>
                      </td>
                      <td className="px-6 py-4 text-gray-700">
                        {CATEGORY_LABELS[item.report.billingCategory] ?? item.report.billingCategory}
                      </td>
                      <td className="px-6 py-4 text-gray-700 font-mono text-xs">{item.report.divisionCode}</td>
                      <td className="px-6 py-4 text-gray-700 font-mono text-xs">
                        {item.report.subdivisionCode || "—"}
                      </td>
                      <td className="px-6 py-4 text-gray-600 text-xs">{item.stepLabel}</td>
                      <td className="px-6 py-4 text-center">
                        {item.action === "APPROVED" ? (
                          <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-xs font-semibold bg-green-50 text-green-700">
                            <CheckCircle size={11} /> Approved
                          </span>
                        ) : (
                          <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-xs font-semibold bg-red-50 text-red-700">
                            <XCircle size={11} /> Rejected
                          </span>
                        )}
                      </td>
                      <td className="px-6 py-4 text-center">
                        <span className={`inline-block px-2 py-0.5 rounded-full text-xs font-semibold ${STATUS_STYLES[item.report.status] ?? "bg-gray-100 text-gray-500"}`}>
                          {item.report.status.replace("_", " ")}
                        </span>
                      </td>
                      <td className="px-6 py-4 text-xs text-gray-500">{formatDateTime(item.approvedAt)}</td>
                      <td className="px-6 py-4 text-right">
                        <button
                          onClick={() =>
                            router.push(
                              `/executive/billing-periods/${item.report.billingPeriodId}/reports?division=${item.report.divisionCode}&category=${item.report.billingCategory}&subdivision=${item.report.subdivisionCode ?? ""}`
                            )
                          }
                          className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-gray-100 text-gray-600 hover:bg-gray-200 text-xs font-medium transition-colors"
                        >
                          <Eye size={13} /> View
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
