"use client";

import { useEffect, useState } from "react";
import { Calendar, CheckCircle2, ChevronLeft, ChevronRight, Eye } from "lucide-react";
import { useRouter } from "next/navigation";
import { toast } from "react-hot-toast";
import { listBillingReports, type BillingReport } from "@/api/super-admin";
import { formatDateShort as formatDate } from "@/utils/date-format";

const CATEGORY_LABELS: Record<string, string> = {
  LEP: "Landing Endorsement Processing",
  RVP: "Resident Visa Processing",
  ONB: "Onboarding Processing Fee",
  HRM: "HR Management Fee",
};

// HR Revenue reports are excluded from this tab, so "All" still filters to these categories.
const ALL_CATEGORIES = Object.keys(CATEGORY_LABELS).join(",");

const PAGE_SIZE = 10;

function formatAmount(amount: string) {
  const n = Number(amount);
  return Number.isFinite(n) ? n.toLocaleString(undefined, { minimumFractionDigits: 2, maximumFractionDigits: 2 }) : amount;
}

export default function ApprovedBillingReportsTab({ basePath }: { basePath: string }) {
  const [reports, setReports] = useState<BillingReport[]>([]);
  const [loading, setLoading] = useState(true);
  const [category, setCategory] = useState("");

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
    listBillingReports({
      status: "APPROVED",
      billingCategory: category || ALL_CATEGORIES,
      page,
      limit: PAGE_SIZE,
    })
      .then((res) => {
        setReports(res.data);
        setTotalPages(Math.max(1, res.pagination.totalPages));
        setTotalCount(res.pagination.total);
      })
      .catch((err) => toast.error(err instanceof Error ? err.message : "Failed to load approved reports"))
      .finally(() => setLoading(false));
  }, [page, category]);

  return (
    <>
      {/* Filter bar */}
      <div className="flex flex-wrap items-center gap-3 mb-4">
        <div className="flex items-center gap-2">
          <label className="text-sm text-gray-600 whitespace-nowrap">Category:</label>
          <select
            value={category}
            onChange={(e) => { setLoading(true); setCategory(e.target.value); setPage(1); }}
            className="border border-gray-300 rounded-lg px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-blue-500"
          >
            <option value="">All categories</option>
            {Object.entries(CATEGORY_LABELS).map(([code, label]) => (
              <option key={code} value={code}>{code} — {label}</option>
            ))}
          </select>
        </div>
      </div>

      {loading && (
        <div className="bg-white rounded-xl shadow p-8 text-center text-gray-500">
          Loading approved reports...
        </div>
      )}

      {!loading && reports.length === 0 && (
        <div className="bg-white rounded-xl shadow p-8 text-center text-gray-500">
          {category ? "No approved reports for this category." : "No approved billing reports yet."}
        </div>
      )}

      {!loading && reports.length > 0 && (
        <div className="bg-white rounded-xl shadow overflow-hidden">
          <table className="w-full text-sm">
            <thead>
              <tr className="border-b border-gray-200 bg-gray-50 text-left text-xs font-semibold text-gray-500 uppercase tracking-wide">
                <th className="px-6 py-3">Billing Month</th>
                <th className="px-6 py-3">Division</th>
                <th className="px-6 py-3">Category</th>
                <th className="px-6 py-3 text-right">Employees</th>
                <th className="px-6 py-3 text-right">Total Amount</th>
                <th className="px-6 py-3">Approved On</th>
                <th className="px-6 py-3 text-right">Actions</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-gray-100">
              {reports.map((report) => (
                <tr key={report.id} className="hover:bg-gray-50 transition-colors">
                  <td className="px-6 py-4">
                    <div className="flex items-center gap-2">
                      <Calendar size={16} className="text-blue-500 flex-shrink-0" />
                      <span className="font-medium text-gray-900">{report.billingPeriod?.billingMonth ?? "—"}</span>
                    </div>
                  </td>
                  <td className="px-6 py-4 text-gray-700">
                    {report.divisionCode || "—"}
                    {report.subdivisionCode && <span className="text-gray-400"> / {report.subdivisionCode}</span>}
                  </td>
                  <td className="px-6 py-4">
                    <span className="font-medium text-gray-900">{report.billingCategory}</span>
                    <p className="text-xs text-gray-400">{CATEGORY_LABELS[report.billingCategory] ?? ""}</p>
                  </td>
                  <td className="px-6 py-4 text-right text-gray-700">{report.employeeCount}</td>
                  <td className="px-6 py-4 text-right font-medium text-gray-900">{formatAmount(report.totalAmount)}</td>
                  <td className="px-6 py-4 text-gray-700">
                    <span className="inline-flex items-center gap-1.5">
                      <CheckCircle2 size={14} className="text-green-600" />
                      {formatDate(report.updatedAt)}
                    </span>
                  </td>
                  <td className="px-6 py-4 text-right">
                    <button
                      onClick={() => {
                        const qs = new URLSearchParams({
                          division: report.divisionCode,
                          subdivision: report.subdivisionCode ?? "",
                          category: report.billingCategory,
                        });
                        router.push(`${basePath}/billing-periods/${report.billingPeriodId}/reports?${qs.toString()}`);
                      }}
                      className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-gray-100 text-gray-600 hover:bg-gray-200 text-xs font-medium transition-colors"
                      title="View this report"
                    >
                      <Eye size={13} />
                      View
                    </button>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>

          {totalPages > 1 && (
            <div className="px-6 py-3 border-t border-gray-100 flex items-center justify-between text-sm text-gray-600">
              <span>
                Showing {(page - 1) * PAGE_SIZE + 1}–{Math.min(page * PAGE_SIZE, totalCount)} of {totalCount}
              </span>
              <div className="flex items-center gap-1">
                <button
                  onClick={() => goToPage(Math.max(1, page - 1))}
                  disabled={page === 1}
                  className="p-1.5 rounded-lg hover:bg-gray-100 disabled:opacity-40 disabled:cursor-not-allowed"
                >
                  <ChevronLeft size={16} />
                </button>
                <span className="px-2">Page {page} of {totalPages}</span>
                <button
                  onClick={() => goToPage(Math.min(totalPages, page + 1))}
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
    </>
  );
}
