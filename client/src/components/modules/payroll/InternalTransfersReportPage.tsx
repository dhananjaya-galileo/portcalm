"use client";

import { useCallback, useEffect, useMemo, useState } from "react";
import {
  ArrowLeftRight,
  Eye,
  FileSpreadsheet,
  FileText,
  Loader2,
  Search,
} from "lucide-react";
import toast from "react-hot-toast";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { SearchableSelect } from "@/components/ui/searchable-select";
import {
  exportInternalTransfersReport,
  getPayrollSubdivisions,
  InternalTransferReportRow,
  InternalTransferReportStatusFilter,
  previewInternalTransfersReport,
  SubdivisionOption,
} from "@/api/payroll";
import { downloadBlob } from "@/utils/downloadBlob";

const MONTHS = [
  "January",
  "February",
  "March",
  "April",
  "May",
  "June",
  "July",
  "August",
  "September",
  "October",
  "November",
  "December",
];

const ALL_VALUE = "__ALL__";
const CURRENT_YEAR = new Date().getFullYear();
const YEARS = Array.from({ length: 6 }, (_, idx) => CURRENT_YEAR - 3 + idx);

const STATUS_OPTIONS: { value: InternalTransferReportStatusFilter; label: string }[] = [
  { value: "COMPLETED", label: "Completed Transfers" },
  { value: "IN_PROGRESS", label: "In Progress Transfers" },
  { value: "ALL", label: "All Transfers" },
];

type ColumnGroup = "EMPLOYEE" | "CURRENT" | "NEW" | "TRANSFER";

const TABLE_COLUMNS: {
  key: keyof InternalTransferReportRow;
  label: string;
  group: ColumnGroup;
  isDate?: boolean;
}[] = [
  { key: "employeeNo", label: "Employee ID", group: "EMPLOYEE" },
  { key: "fullName", label: "Full Name", group: "EMPLOYEE" },
  { key: "nicOrPassport", label: "NIC / Passport No", group: "EMPLOYEE" },
  { key: "employmentStatus", label: "Employment Status", group: "EMPLOYEE" },

  { key: "currentDivision", label: "Division", group: "CURRENT" },
  { key: "currentClientLob", label: "Client / LOB", group: "CURRENT" },
  { key: "currentSubdivision", label: "Subdivision", group: "CURRENT" },
  { key: "currentDepartment", label: "Department", group: "CURRENT" },
  { key: "currentDesignation", label: "Designation", group: "CURRENT" },
  { key: "currentReportingManager", label: "Reporting Manager / Supervisor", group: "CURRENT" },

  { key: "newDivision", label: "Transferred Division", group: "NEW" },
  { key: "newClientLob", label: "Transferred Client / LOB", group: "NEW" },
  { key: "newSubdivision", label: "Transferred Subdivision", group: "NEW" },
  { key: "newDepartment", label: "Transferred Department", group: "NEW" },
  { key: "newDesignation", label: "Transferred Designation", group: "NEW" },
  { key: "newReportingManager", label: "Transferred Reporting Manager / Supervisor", group: "NEW" },

  { key: "effectiveDate", label: "Transfer Effective Date", group: "TRANSFER", isDate: true },
  { key: "requestDate", label: "Request Date", group: "TRANSFER", isDate: true },
  { key: "reason", label: "Reason for Transfer", group: "TRANSFER" },
  { key: "transferType", label: "Transfer Type", group: "TRANSFER" },
];

const GROUP_HEADERS: {
  group: ColumnGroup;
  label: string;
  colSpan: number;
  headerClass: string;
  subHeaderClass: string;
}[] = [
  {
    group: "EMPLOYEE",
    label: "Employee Details",
    colSpan: 4,
    headerClass: "bg-slate-800 text-white",
    subHeaderClass: "bg-slate-100 text-slate-800",
  },
  {
    group: "CURRENT",
    label: "Current Employment Details",
    colSpan: 6,
    headerClass: "bg-amber-800 text-white",
    subHeaderClass: "bg-amber-50 text-amber-950",
  },
  {
    group: "NEW",
    label: "New Employment Details",
    colSpan: 6,
    headerClass: "bg-teal-800 text-white",
    subHeaderClass: "bg-teal-50 text-teal-950",
  },
  {
    group: "TRANSFER",
    label: "Transfer Details",
    colSpan: 4,
    headerClass: "bg-blue-800 text-white",
    subHeaderClass: "bg-blue-50 text-blue-950",
  },
];

const GROUP_SUBHEADER_CLASS: Record<ColumnGroup, string> = {
  EMPLOYEE: "bg-slate-100 text-slate-800",
  CURRENT: "bg-amber-50 text-amber-950",
  NEW: "bg-teal-50 text-teal-950",
  TRANSFER: "bg-blue-50 text-blue-950",
};

function formatDisplayDate(isoDate: string): string {
  if (!isoDate) return "—";
  const parsed = new Date(`${isoDate}T00:00:00Z`);
  if (Number.isNaN(parsed.getTime())) return isoDate;
  return parsed.toLocaleDateString("en-GB", {
    day: "2-digit",
    month: "short",
    year: "numeric",
    timeZone: "UTC",
  });
}

function formatCellValue(
  row: InternalTransferReportRow,
  col: (typeof TABLE_COLUMNS)[number],
): string {
  const raw = row[col.key];
  if (!raw) return "—";
  return col.isDate ? formatDisplayDate(String(raw)) : String(raw);
}

function getErrorMessage(err: unknown, fallback: string): string {
  if (err instanceof Error && err.message) return err.message;
  if (typeof err === "object" && err !== null && "message" in err) {
    const msg = (err as { message?: unknown }).message;
    if (typeof msg === "string" && msg) return msg;
  }
  return fallback;
}

export default function InternalTransfersReportPage() {
  const [subdivisions, setSubdivisions] = useState<SubdivisionOption[]>([]);
  const [month, setMonth] = useState<number>(new Date().getMonth() + 1);
  const [year, setYear] = useState<number>(CURRENT_YEAR);
  const [divisionId, setDivisionId] = useState<string>(ALL_VALUE);
  const [subdivisionCode, setSubdivisionCode] = useState<string>(ALL_VALUE);
  const [status, setStatus] = useState<InternalTransferReportStatusFilter>("COMPLETED");
  const [searchQuery, setSearchQuery] = useState<string>("");

  const [rows, setRows] = useState<InternalTransferReportRow[]>([]);
  const [loading, setLoading] = useState<boolean>(true);
  const [exportingExcel, setExportingExcel] = useState<boolean>(false);
  const [hasLoaded, setHasLoaded] = useState<boolean>(false);
  const [refreshTick, setRefreshTick] = useState<number>(0);

  useEffect(() => {
    getPayrollSubdivisions()
      .then((res) => setSubdivisions(res?.data || []))
      .catch(() => {});
  }, []);

  const divisions = useMemo(
    () =>
      Array.from(
        new Map(
          subdivisions
            .filter((s) => s.division)
            .map((s) => [
              s.divisionId,
              { id: s.divisionId, companyName: s.division!.companyName },
            ]),
        ).values(),
      ),
    [subdivisions],
  );

  const filteredSubdivisions = useMemo(
    () =>
      divisionId !== ALL_VALUE
        ? subdivisions.filter((s) => s.divisionId === divisionId)
        : subdivisions,
    [divisionId, subdivisions],
  );

  useEffect(() => {
    let active = true;
    previewInternalTransfersReport({
      month,
      year,
      divisionId,
      subdivisionCode,
      status,
    })
      .then((res) => {
        if (!active) return;
        setRows(res?.data ?? []);
        setHasLoaded(true);
      })
      .catch((err: unknown) => {
        if (!active) return;
        toast.error(getErrorMessage(err, "Failed to load internal transfers report"));
      })
      .finally(() => {
        if (active) setLoading(false);
      });

    return () => {
      active = false;
    };
  }, [month, year, divisionId, subdivisionCode, status, refreshTick]);

  const loadReport = useCallback(() => {
    setLoading(true);
    setRefreshTick((t) => t + 1);
  }, []);

  const handleMonthChange = (v: string) => {
    setLoading(true);
    setMonth(Number(v) || 1);
  };

  const handleYearChange = (v: string) => {
    setLoading(true);
    setYear(Number(v) || CURRENT_YEAR);
  };

  const handleDivisionChange = (nextDivisionId: string) => {
    setLoading(true);
    setDivisionId(nextDivisionId || ALL_VALUE);
    setSubdivisionCode(ALL_VALUE);
  };

  const handleSubdivisionChange = (v: string) => {
    setLoading(true);
    setSubdivisionCode(v || ALL_VALUE);
  };

  const handleStatusChange = (v: string) => {
    setLoading(true);
    setStatus((v as InternalTransferReportStatusFilter) || "COMPLETED");
  };

  const filteredRows = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    if (!q) return rows;
    return rows.filter((row) =>
      TABLE_COLUMNS.some((col) => String(row[col.key] ?? "").toLowerCase().includes(q)),
    );
  }, [rows, searchQuery]);

  const interCount = useMemo(
    () => filteredRows.filter((r) => r.transferType === "Inter-Division").length,
    [filteredRows],
  );
  const intraCount = useMemo(
    () => filteredRows.filter((r) => r.transferType === "Intra-Division").length,
    [filteredRows],
  );

  const reportPeriodLabel = `${MONTHS[month - 1]} ${year}`;
  const fileSuffix = `${year}_${String(month).padStart(2, "0")}_${
    subdivisionCode !== ALL_VALUE ? subdivisionCode : "All"
  }`;

  const handleExportExcel = async () => {
    setExportingExcel(true);
    try {
      const blob = await exportInternalTransfersReport({
        month,
        year,
        divisionId,
        subdivisionCode,
        status,
      });
      downloadBlob(blob, `Internal_Transfers_${fileSuffix}.xlsx`);
    } catch (err: unknown) {
      toast.error(getErrorMessage(err, "Failed to export Excel report"));
    } finally {
      setExportingExcel(false);
    }
  };

  const handleExportPdf = async () => {
    if (filteredRows.length === 0) {
      toast.error("No rows to export");
      return;
    }
    const { default: jsPDF } = await import("jspdf");
    const { default: autoTable } = await import("jspdf-autotable");

    const doc = new jsPDF({ orientation: "landscape", format: "a3" });
    doc.setFontSize(13);
    doc.text(`Monthly Internal Transfers Report — ${reportPeriodLabel}`, 14, 15);
    doc.setFontSize(9);
    doc.setTextColor(100);
    doc.text(
      `Total Transfers: ${filteredRows.length} (Inter-Division: ${interCount}, Intra-Division: ${intraCount})`,
      14,
      21,
    );

    autoTable(doc, {
      head: [
        GROUP_HEADERS.map((g) => ({
          content: g.label,
          colSpan: g.colSpan,
          styles: { halign: "center" as const },
        })),
        TABLE_COLUMNS.map((c) => c.label),
      ],
      body: filteredRows.map((row) => TABLE_COLUMNS.map((col) => formatCellValue(row, col))),
      startY: 26,
      styles: { fontSize: 7, cellPadding: 2 },
      headStyles: { fillColor: [30, 41, 59], textColor: 255, fontSize: 7 },
    });

    doc.save(`Internal_Transfers_${fileSuffix}.pdf`);
  };

  return (
    <div className="min-h-screen bg-gradient-to-b from-slate-50 to-white p-6 space-y-6">
      <div className="flex flex-wrap items-start justify-between gap-4">
        <div>
          <div className="flex items-center gap-2.5">
            <div className="p-2 rounded-lg bg-blue-50 text-blue-700 border border-blue-100">
              <ArrowLeftRight className="h-5 w-5" />
            </div>
            <div>
              <h1 className="text-2xl font-bold text-slate-800">
                Monthly Internal Transfers Report
              </h1>
              <p className="text-sm text-slate-500 mt-0.5">
                Download monthly employee internal transfer details across divisions and subdivisions
              </p>
            </div>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <Button
            variant="outline"
            size="sm"
            onClick={handleExportExcel}
            disabled={exportingExcel || loading || rows.length === 0}
            className="border-emerald-300 text-emerald-700 hover:bg-emerald-50"
          >
            {exportingExcel ? (
              <Loader2 className="h-4 w-4 mr-2 animate-spin" />
            ) : (
              <FileSpreadsheet className="h-4 w-4 mr-2" />
            )}
            Download Excel
          </Button>
          <Button
            variant="outline"
            size="sm"
            onClick={handleExportPdf}
            disabled={loading || filteredRows.length === 0}
            className="border-slate-300 text-slate-700 hover:bg-slate-50"
          >
            <FileText className="h-4 w-4 mr-2" />
            Download PDF
          </Button>
        </div>
      </div>

      {/* Filters Card */}
      <div className="bg-white rounded-xl border border-slate-200 shadow-sm p-4">
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-6 gap-4 items-end">
          <div>
            <label className="text-xs font-semibold uppercase tracking-wide text-slate-600 mb-1 block">
              Month
            </label>
            <SearchableSelect
              options={MONTHS.map((label, idx) => ({
                value: String(idx + 1),
                label,
              }))}
              value={String(month)}
              onValueChange={handleMonthChange}
              placeholder="Select month"
            />
          </div>

          <div>
            <label className="text-xs font-semibold uppercase tracking-wide text-slate-600 mb-1 block">
              Year
            </label>
            <SearchableSelect
              options={YEARS.map((y) => ({ value: String(y), label: String(y) }))}
              value={String(year)}
              onValueChange={handleYearChange}
              placeholder="Select year"
            />
          </div>

          <div>
            <label className="text-xs font-semibold uppercase tracking-wide text-slate-600 mb-1 block">
              Division
            </label>
            <SearchableSelect
              options={[
                { value: ALL_VALUE, label: "All Divisions" },
                ...divisions.map((d) => ({ value: d.id, label: d.companyName })),
              ]}
              value={divisionId}
              onValueChange={handleDivisionChange}
              placeholder="All Divisions"
            />
          </div>

          <div>
            <label className="text-xs font-semibold uppercase tracking-wide text-slate-600 mb-1 block">
              Subdivision
            </label>
            <SearchableSelect
              options={[
                { value: ALL_VALUE, label: "All Subdivisions" },
                ...filteredSubdivisions.map((s) => ({
                  value: s.lobCode,
                  label: `${s.lobName} (${s.lobCode})`,
                })),
              ]}
              value={subdivisionCode}
              onValueChange={handleSubdivisionChange}
              placeholder="All Subdivisions"
            />
          </div>

          <div>
            <label className="text-xs font-semibold uppercase tracking-wide text-slate-600 mb-1 block">
              Transfer Status
            </label>
            <SearchableSelect
              options={STATUS_OPTIONS}
              value={status}
              onValueChange={handleStatusChange}
              placeholder="Completed Transfers"
            />
          </div>

          <Button
            onClick={loadReport}
            disabled={loading}
            className="bg-blue-600 text-white hover:bg-blue-700 w-full"
          >
            {loading ? (
              <Loader2 className="h-4 w-4 mr-2 animate-spin" />
            ) : (
              <Eye className="h-4 w-4 mr-2" />
            )}
            View Report
          </Button>
        </div>
      </div>

      {/* Results Card */}
      <div className="bg-white rounded-xl border border-slate-200 shadow-sm overflow-hidden">
        <div className="p-4 border-b border-slate-200 flex flex-wrap items-center justify-between gap-3">
          <div className="flex flex-wrap items-center gap-3">
            <h2 className="text-base font-semibold text-slate-800">
              {reportPeriodLabel} — {filteredRows.length} Transfer(s)
            </h2>
            <span className="inline-flex items-center px-2.5 py-0.5 rounded-full text-xs font-medium bg-indigo-50 text-indigo-700 border border-indigo-200">
              Inter-Division: {interCount}
            </span>
            <span className="inline-flex items-center px-2.5 py-0.5 rounded-full text-xs font-medium bg-teal-50 text-teal-700 border border-teal-200">
              Intra-Division: {intraCount}
            </span>
          </div>

          <div className="relative w-full sm:w-72">
            <Search className="h-4 w-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
            <Input
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder="Search employee, division, reason..."
              className="pl-9 h-9 text-sm"
            />
          </div>
        </div>

        {loading ? (
          <div className="flex items-center justify-center py-16 text-slate-500 text-sm">
            <Loader2 className="h-5 w-5 mr-2 animate-spin text-blue-600" />
            Loading internal transfers for {reportPeriodLabel}...
          </div>
        ) : hasLoaded && filteredRows.length === 0 ? (
          <div className="py-16 text-center text-slate-500 text-sm">
            No internal transfer records found for {reportPeriodLabel}.
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full border-collapse text-xs">
              <thead>
                <tr>
                  {GROUP_HEADERS.map((grp) => (
                    <th
                      key={grp.group}
                      colSpan={grp.colSpan}
                      className={`px-3 py-2 text-center font-semibold border border-slate-300 whitespace-nowrap ${grp.headerClass}`}
                    >
                      {grp.label}
                    </th>
                  ))}
                </tr>
                <tr>
                  {TABLE_COLUMNS.map((col) => (
                    <th
                      key={col.key}
                      className={`px-3 py-2 text-left font-semibold border border-slate-300 whitespace-nowrap ${GROUP_SUBHEADER_CLASS[col.group]}`}
                    >
                      {col.label}
                    </th>
                  ))}
                </tr>
              </thead>
              <tbody>
                {filteredRows.map((row, idx) => (
                  <tr
                    key={`${row.source}-${row.id}-${idx}`}
                    className={idx % 2 === 0 ? "bg-white hover:bg-slate-50" : "bg-slate-50/50 hover:bg-slate-100/60"}
                  >
                    {TABLE_COLUMNS.map((col) => {
                      const displayVal = formatCellValue(row, col);

                      if (col.key === "transferType" && displayVal !== "—") {
                        const isInter = displayVal === "Inter-Division";
                        return (
                          <td
                            key={col.key}
                            className="px-3 py-2 border border-slate-200 whitespace-nowrap"
                          >
                            <span
                              className={`inline-flex items-center px-2 py-0.5 rounded-full text-[11px] font-medium ${
                                isInter
                                  ? "bg-indigo-50 text-indigo-700 border border-indigo-200"
                                  : "bg-teal-50 text-teal-700 border border-teal-200"
                              }`}
                            >
                              {displayVal}
                            </span>
                          </td>
                        );
                      }

                      if (col.key === "employeeNo") {
                        return (
                          <td
                            key={col.key}
                            className="px-3 py-2 border border-slate-200 whitespace-nowrap font-medium text-slate-900"
                          >
                            {displayVal}
                          </td>
                        );
                      }

                      return (
                        <td
                          key={col.key}
                          className={`px-3 py-2 border border-slate-200 text-slate-700 ${
                            col.key === "reason" ? "min-w-[200px] max-w-[320px]" : "whitespace-nowrap"
                          }`}
                        >
                          {displayVal}
                        </td>
                      );
                    })}
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>
    </div>
  );
}
