"use client";

import { useState } from "react";
import { ChevronLeft, ChevronRight } from "lucide-react";
import type { BillingReportVersionDetail, BillingReportVersionRow } from "@/api/super-admin";
import { versionExportRows } from "./useBillingReportVersion";

const PAGE_SIZE = 20;

interface Props {
  category: string;
  data: BillingReportVersionDetail;
  employeeCategory?: "" | "LOCAL" | "EXPAT";
}

// The report table for a saved version, used in place of the live transaction table.
export default function BillingVersionRowsTable({ category, data, employeeCategory = "" }: Props) {
  const [tab, setTab] = useState<"employee" | "dependents">("employee");
  const [requestedPage, setPage] = useState(1);

  const showDependents = category === "LEP" || category === "RVP";
  const showExpatColumn = category === "HRM" || category === "ONB";
  const { rows: employeeRows, dependentRows } = versionExportRows(data, employeeCategory);
  const rows: BillingReportVersionRow[] = tab === "employee" ? employeeRows : dependentRows;
  const totalPages = Math.max(1, Math.ceil(rows.length / PAGE_SIZE));
  // A regenerate can shrink the rows under the page being viewed
  const page = Math.min(requestedPage, totalPages);
  const pageRows = rows.slice((page - 1) * PAGE_SIZE, page * PAGE_SIZE);

  return (
    <>
      {showDependents && (
        <div className="flex items-center gap-1 px-6 pt-3 border-b border-gray-100">
          {([
            ["employee", "Employee", employeeRows.length],
            ["dependents", "Dependents", dependentRows.length],
          ] as const).map(([key, label, count]) => (
            <button
              key={key}
              onClick={() => { setTab(key); setPage(1); }}
              className={`px-3 py-1.5 text-xs font-semibold rounded-t-lg border-b-2 transition-colors ${
                tab === key
                  ? "border-blue-600 text-blue-700 bg-blue-50/60"
                  : "border-transparent text-gray-500 hover:text-gray-700"
              }`}
            >
              {label} ({count})
            </button>
          ))}
        </div>
      )}

      <div className="overflow-x-auto">
        <table className="w-full text-xs">
          <thead>
            <tr className="bg-[#1e3a5f] text-white">
              <th className="px-3 py-2.5 text-center font-semibold w-10">No</th>
              <th className="px-3 py-2.5 text-left font-semibold">EPF</th>
              <th className="px-3 py-2.5 text-left font-semibold">Name</th>
              <th className="px-3 py-2.5 text-left font-semibold">NIC / Passport</th>
              {category === "LEP" && <th className="px-3 py-2.5 text-left font-semibold">LE Issued Date</th>}
              {category !== "LEP" && (
                <th className="px-3 py-2.5 text-left font-semibold">{category === "ONB" ? "DOJ/HC" : "DOJ"}</th>
              )}
              {showExpatColumn && <th className="px-3 py-2.5 text-center font-semibold">Expat / Local</th>}
              {category === "RVP" && (
                <>
                  <th className="px-3 py-2.5 text-left font-semibold">Remark</th>
                  <th className="px-3 py-2.5 text-left font-semibold">Visa Duration</th>
                </>
              )}
            </tr>
          </thead>
          <tbody>
            {pageRows.length === 0 ? (
              <tr>
                <td colSpan={7} className="px-3 py-6 text-center text-gray-400">
                  {tab === "employee" ? "No employees in this version." : "No dependents in this version."}
                </td>
              </tr>
            ) : (
              pageRows.map((row, idx) => (
                <tr key={row.entityKey} className={idx % 2 === 0 ? "bg-[#f5f7fa]" : "bg-white"}>
                  <td className="px-3 py-2 text-center text-gray-500">{row.no}</td>
                  <td className="px-3 py-2 font-mono text-gray-700">{row.epf || "—"}</td>
                  <td className="px-3 py-2 font-medium text-gray-800">{row.name || "—"}</td>
                  <td className="px-3 py-2 font-mono text-gray-700">{row.nicOrPassport || "—"}</td>
                  {category === "LEP" && <td className="px-3 py-2 text-gray-600">{row.leIssuedDate || "—"}</td>}
                  {category !== "LEP" && <td className="px-3 py-2 text-gray-600">{row.doj || "—"}</td>}
                  {showExpatColumn && (
                    <td className="px-3 py-2 text-center">
                      <span className={`inline-block px-2 py-0.5 rounded-full text-[10px] font-semibold ${row.expatOrLocal === "Expat" ? "bg-purple-100 text-purple-700" : "bg-green-100 text-green-700"}`}>
                        {row.expatOrLocal || "—"}
                      </span>
                    </td>
                  )}
                  {category === "RVP" && (
                    <>
                      <td className="px-3 py-2 text-gray-600">{row.remark || "—"}</td>
                      <td className="px-3 py-2 text-gray-600">{row.visaDuration || "—"}</td>
                    </>
                  )}
                </tr>
              ))
            )}
          </tbody>
        </table>
      </div>

      {showExpatColumn && (
        <div className="px-6 py-4 border-t border-gray-100 flex justify-end">
          <div className="bg-blue-50 rounded-lg px-5 py-3 text-xs min-w-48">
            <p className="font-bold text-[#1e3a5f] text-center mb-2 uppercase tracking-wide text-[11px]">Breakdown</p>
            <div className="space-y-1">
              <div className="flex justify-between gap-8">
                <span className="text-gray-600">Number of Locals</span>
                <span className="font-semibold text-gray-800">{data.employeeRows.filter((r) => r.expatOrLocal === "Local").length}</span>
              </div>
              <div className="flex justify-between gap-8">
                <span className="text-gray-600">Number of Expats</span>
                <span className="font-semibold text-gray-800">{data.employeeRows.filter((r) => r.expatOrLocal === "Expat").length}</span>
              </div>
              <div className="flex justify-between gap-8 border-t border-blue-200 pt-1 mt-1">
                <span className="font-bold text-[#1e3a5f]">Total</span>
                <span className="font-bold text-[#1e3a5f]">{data.employeeRows.length}</span>
              </div>
            </div>
          </div>
        </div>
      )}

      <div className="px-6 py-2 bg-gray-50 border-t border-gray-100 flex items-center justify-between text-xs text-gray-400">
        <span>{rows.length} {tab === "employee" ? "employee" : "dependent"}{rows.length !== 1 ? "s" : ""} total</span>
        {totalPages > 1 && (
          <div className="flex items-center gap-1">
            <button
              onClick={() => setPage(page - 1)}
              disabled={page === 1}
              className="p-1 rounded hover:bg-gray-200 disabled:opacity-40 disabled:cursor-not-allowed"
            >
              <ChevronLeft size={14} />
            </button>
            <span className="px-1 text-gray-600 font-medium">Page {page} of {totalPages}</span>
            <button
              onClick={() => setPage(page + 1)}
              disabled={page === totalPages}
              className="p-1 rounded hover:bg-gray-200 disabled:opacity-40 disabled:cursor-not-allowed"
            >
              <ChevronRight size={14} />
            </button>
          </div>
        )}
      </div>
    </>
  );
}
