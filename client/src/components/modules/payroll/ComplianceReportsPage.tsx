"use client";

import { useEffect, useRef, useState } from "react";
import { FileBarChart, FileSpreadsheet, FileText } from "lucide-react";
import { Button } from "@/components/ui/button";
import { SearchableSelect } from "@/components/ui/searchable-select";
import { formatAddress } from "@/utils/address";
import {
  listPayrollCycles,
  getPayrollReport,
  getCompanyPayrollReport,
  getPayrollSubdivisions,
  SubdivisionOption,
  PayrollCycle,
  EpfReport,
  EtfReport,
  NoPayReport,
  SummaryReport,
  SummaryDivisionRow,
  HeadCountRow,
  BankFileRow,
  BankPaymentSummaryReport,
  VarFixedPayInputRow,
  ExpatLocalRow,
  NewRecruitmentRow,
  ResignationReportRow,
  IncrementReportRow,
} from "@/api/payroll";
import toast from "react-hot-toast";

const MONTHS = ["January","February","March","April","May","June","July","August","September","October","November","December"];

type ReportType = "EPF" | "ETF" | "NoPay" | "Summary" | "HeadCount" | "BankFile" | "BankPaymentSummary" | "VarFixedPayInputs" | "ExpatLocal" | "NewRecruitment" | "Resignation" | "IncrementReport";

const REPORT_TYPES: { value: ReportType; label: string }[] = [
  { value: "Summary", label: "Payroll Summary" },
  { value: "HeadCount", label: "Head Count Report" },
  { value: "BankFile", label: "Bank File Report" },
  { value: "BankPaymentSummary", label: "Bank Payment Summary" },
  { value: "VarFixedPayInputs", label: "Variable & Fixed Pay Inputs" },
  { value: "ExpatLocal", label: "Expat / Local Breakdown" },
  { value: "EPF", label: "EPF Report" },
  { value: "ETF", label: "ETF Report" },
  { value: "NoPay", label: "No Pay Report" },
  { value: "NewRecruitment", label: "New Recruitment Report" },
  { value: "Resignation", label: "Resignation Report" },
  { value: "IncrementReport", label: "Increment Report" },
];

const fmt = (v: string) =>
  parseFloat(v || "0").toLocaleString("en-US", { minimumFractionDigits: 2, maximumFractionDigits: 2 });

const fmtDate = (d: string | null) =>
  d ? new Date(d).toLocaleDateString("en-GB", { day: "2-digit", month: "short", year: "numeric" }) : "—";

const expatLabel = (isExpat: boolean) => (isExpat ? "Expat" : "Local");

const COMPANY_WIDE_VALUE = "__ALL__";
const CURRENT_YEAR = new Date().getFullYear();
const YEARS = [CURRENT_YEAR - 1, CURRENT_YEAR, CURRENT_YEAR + 1];

interface Props {
  lockedDivisionId?: string;
  lockedDivisionName?: string;
  lockedSubdivisionCode?: string;
  lockedSubdivisionName?: string;
}

export default function ComplianceReportsPage({
  lockedDivisionId,
  lockedDivisionName,
  lockedSubdivisionCode,
  lockedSubdivisionName,
}: Props = {}) {
  const [subdivisions, setSubdivisions] = useState<SubdivisionOption[]>([]);
  const [selectedDivisionId, setSelectedDivisionId] = useState("");
  const [selectedSubdivisionCode, setSelectedSubdivisionCode] = useState("");
  const [isCompanyWide, setIsCompanyWide] = useState(false);
  const [companyMonth, setCompanyMonth] = useState(new Date().getMonth() + 1);
  const [companyYear, setCompanyYear] = useState(CURRENT_YEAR);
  const [cycles, setCycles] = useState<PayrollCycle[]>([]);
  const [selectedCycleId, setSelectedCycleId] = useState("");
  const [reportType, setReportType] = useState<ReportType>("Summary");
  const [reportData, setReportData] = useState<any>(null);
  const [loading, setLoading] = useState(false);
  const [cyclesLoading, setCyclesLoading] = useState(false);

  useEffect(() => {
    getPayrollSubdivisions()
      .then((res) => setSubdivisions(res?.data || []))
      .catch(() => {});
  }, []);

  const lockedInitialized = useRef(false);
  useEffect(() => {
    if (!lockedDivisionId || !lockedSubdivisionCode || lockedInitialized.current) return;
    lockedInitialized.current = true;
    setSelectedDivisionId(lockedDivisionId);
    setSelectedSubdivisionCode(lockedSubdivisionCode);
    setIsCompanyWide(false);
    setCyclesLoading(true);
    listPayrollCycles({ limit: 100, subdivisionCode: lockedSubdivisionCode })
      .then((res) => setCycles(res?.data?.items || []))
      .catch(() => {})
      .finally(() => setCyclesLoading(false));
  }, [lockedDivisionId, lockedSubdivisionCode]);

  // Derive unique divisions from loaded subdivisions
  const divisions = Array.from(
    new Map(
      subdivisions
        .filter((s) => s.division)
        .map((s) => [s.divisionId, { id: s.divisionId, companyName: s.division!.companyName, productCode: s.division!.productCode }])
    ).values()
  );

  // Filter subdivisions for the selected division
  const filteredSubdivisions = selectedDivisionId
    ? subdivisions.filter((s) => s.divisionId === selectedDivisionId)
    : [];

  const handleDivisionChange = (divId: string) => {
    setSelectedDivisionId(divId);
    setSelectedSubdivisionCode("");
    setIsCompanyWide(false);
    setCycles([]);
    setSelectedCycleId("");
    setReportData(null);
  };

  const handleSubdivisionChange = (lobCode: string) => {
    setReportData(null);
    if (lobCode === COMPANY_WIDE_VALUE) {
      setSelectedSubdivisionCode(COMPANY_WIDE_VALUE);
      setIsCompanyWide(true);
      setCycles([]);
      setSelectedCycleId("");
      return;
    }
    setSelectedSubdivisionCode(lobCode);
    setIsCompanyWide(false);
    setSelectedCycleId("");
    setCyclesLoading(true);
    listPayrollCycles({ limit: 100, subdivisionCode: lobCode })
      .then((res) => setCycles(res?.data?.items || []))
      .catch(() => {})
      .finally(() => setCyclesLoading(false));
  };

  const selectedCycle = cycles.find((c) => c.id === selectedCycleId);
  const selectedDivision = divisions.find((d) => d.id === selectedDivisionId);
  const reportTitle = isCompanyWide
    ? `${REPORT_TYPES.find((r) => r.value === reportType)?.label} — ${selectedDivision?.companyName ?? "Company"} — ${MONTHS[companyMonth - 1]} ${companyYear}`
    : `${REPORT_TYPES.find((r) => r.value === reportType)?.label} — ${selectedCycle ? `${MONTHS[selectedCycle.month - 1]} ${selectedCycle.year}` : ""}`;

  const isCompanyUnsupported = isCompanyWide && reportType === "Resignation";
  const isCycleUnsupported = !isCompanyWide && reportType === "IncrementReport";

  const generateReport = async () => {
    if (isCompanyWide) {
      if (!selectedDivisionId) return toast.error("Select a division first");
      if (isCompanyUnsupported) return toast.error("Resignation Report is not available for company-wide view");
      setLoading(true);
      setReportData(null);
      try {
        const res = await getCompanyPayrollReport(selectedDivisionId, companyMonth, companyYear, reportType as any);
        setReportData((res as any)?.data);
      } catch (e: any) {
        toast.error(e?.message || "Failed to generate report");
      } finally {
        setLoading(false);
      }
      return;
    }
    if (isCycleUnsupported) return toast.error("Increment Report is only available in company-wide view. Please select a division without choosing a subdivision cycle.");
    if (!selectedCycleId) return toast.error("Select a payroll cycle first");
    setLoading(true);
    setReportData(null);
    try {
      const res = await getPayrollReport(selectedCycleId, reportType as any);
      setReportData(res?.data);
    } catch (e: any) {
      toast.error(e?.message || "Failed to generate report");
    } finally {
      setLoading(false);
    }
  };

  /* ------------------------------------------------------------------ */
  /*  Export helpers                                                       */
  /* ------------------------------------------------------------------ */

  const getExportRows = (): { headers: string[]; rows: (string | number)[][] } => {
    if (!reportData) return { headers: [], rows: [] };

    if (reportType === "Summary") {
      const s = reportData as SummaryReport;
      const headers = [
        "Division", "Head Count", "Basic Salary", "Conveyance Allowance", "Conv. Adj",
        "No Pay", "PH-OT", "Salary Adjustment", "Over Time", "EDP Incentive",
        "Additional Day Pay", "EPF 8%", "Stamp Duty", "Gross Salary",
        "Total Deduction", "Net Salary", "Total EPF", "EPF 12%", "ETF 3%",
      ];
      const toRow = (r: SummaryDivisionRow | (Omit<SummaryDivisionRow, "division"> & { division?: string }), label: string) => [
        label, r.headCount, parseFloat(r.basicSalary), parseFloat(r.conveyanceAllowance),
        parseFloat(r.conveyanceAdj), parseFloat(r.noPay), parseFloat(r.phOt),
        parseFloat(r.salaryAdjustment), parseFloat(r.overTime), parseFloat(r.edpIncentive),
        parseFloat(r.additionalDayPayment), parseFloat(r.epfEmployee), parseFloat(r.stampDuty),
        parseFloat(r.grossSalary), parseFloat(r.totalDeduction), parseFloat(r.netSalary),
        parseFloat(r.totalEpf), parseFloat(r.epfEmployer), parseFloat(r.etfEmployer),
      ];
      return {
        headers,
        rows: [
          ...s.divisions.map((d) => toRow(d, d.division)),
          toRow(s.totals, "TOTAL"),
        ],
      };
    }

    if (reportType === "EPF") {
      const rows = reportData as EpfReport[];
      return {
        headers: ["Emp No", "Name", "Type", "Basic Salary", "EPF Employee 8%", "EPF Employer 12%", "Total EPF", "Resignation Date"],
        rows: rows.map((r) => [
          r.employeeNo,
          r.fullName,
          expatLabel(r.isExpat),
          parseFloat(r.basicSalary),
          parseFloat(r.epfEmployee),
          parseFloat(r.epfEmployer),
          parseFloat(r.totalEpf),
          fmtDate(r.resignationDate),
        ]),
      };
    }

    if (reportType === "ETF") {
      const rows = reportData as EtfReport[];
      return {
        headers: ["Emp No", "Name", "Type", "Basic Salary", "ETF Employer 3%", "Resignation Date"],
        rows: rows.map((r) => [
          r.employeeNo,
          r.fullName,
          expatLabel(r.isExpat),
          parseFloat(r.basicSalary),
          parseFloat(r.etfEmployer),
          fmtDate(r.resignationDate),
        ]),
      };
    }

    if (reportType === "NoPay") {
      const rows = (reportData as NoPayReport[]).filter((r) => parseFloat(r.noPayAmount) > 0);
      return {
        headers: ["Emp No", "Name", "Type", "No Pay Deduction", "Resignation Date"],
        rows: rows.map((r) => [
          r.employeeNo,
          r.fullName,
          expatLabel(r.isExpat),
          parseFloat(r.noPayAmount),
          fmtDate(r.resignationDate),
        ]),
      };
    }

    if (reportType === "BankFile") {
      const rows = reportData as BankFileRow[];
      return {
        headers: ["Division", "EPF No", "Name", "NIC/Passport", "EMP Address", "Bank Name", "Bank Code", "Branch Name", "Branch Code", "Swift Code", "Account No"],
        rows: rows.map((r) => [
          r.division,
          r.employeeNo ?? "—",
          r.fullName,
          r.nicOrPassport,
          r.address,
          r.bankName ?? "—",
          r.bankCode ?? "—",
          r.branchName ?? "—",
          r.branchCode ?? "—",
          r.swiftCode ?? "—",
          r.accountNo ?? "—",
        ]),
      };
    }

    if (reportType === "HeadCount") {
      const rows = reportData as HeadCountRow[];
      return {
        headers: ["Division", "EPF No", "Name", "NIC/Passport", "Expat/Local", "Group Joining Date", "Resignation Date"],
        rows: rows.map((r) => [
          r.division,
          r.employeeNo ?? "—",
          r.fullName,
          r.nicOrPassport,
          expatLabel(r.isExpat),
          fmtDate(r.groupDateOfJoin),
          fmtDate(r.resignationDate),
        ]),
      };
    }

    if (reportType === "BankPaymentSummary") {
      const s = reportData as BankPaymentSummaryReport;
      return {
        headers: ["Category", "Amount", "No. of Employees"],
        rows: [
          ["Total Bank Transfer USD", s.usd.total, s.usd.count],
          ["Total Bank Transfer LKR", s.lkr.total, s.lkr.count],
          ["Total Bank Transfer USD (Sampath Bank)", s.usdSampath.total, s.usdSampath.count],
          ["Total Bank Transfer USD (Other Bank)", s.usdOther.total, s.usdOther.count],
          ["Total Pending Acc (Cash Mode)", s.cashMode.total, s.cashMode.count],
          ["Zero Salary Employees", "—", s.zeroSalaryCount],
          ["Total Bank Transfers", s.totalBankTransfers.total, s.totalBankTransfers.count],
        ],
      };
    }

    if (reportType === "VarFixedPayInputs") {
      const rows = reportData as VarFixedPayInputRow[];
      return {
        headers: ["Pay Item", "Fixed/Variable Type", "HC", "Input Amount"],
        rows: rows.map((r) => [r.payItem, r.kind, r.headCount, parseFloat(r.amount)]),
      };
    }

    if (reportType === "ExpatLocal") {
      const rows = reportData as ExpatLocalRow[];
      const totals = rows.reduce((acc, r) => ({
        expat: acc.expat + r.expatCount,
        local: acc.local + r.localCount,
        total: acc.total + r.totalCount,
      }), { expat: 0, local: 0, total: 0 });
      return {
        headers: ["Division", "Expat Head Count", "Local Head Count", "Total Head Count"],
        rows: [
          ...rows.map((r) => [r.division, r.expatCount, r.localCount, r.totalCount]),
          ["TOTAL", totals.expat, totals.local, totals.total],
        ],
      };
    }

    if (reportType === "Resignation") {
      const rows = reportData as ResignationReportRow[];
      return {
        headers: ["Division", "EMP No", "Full Name", "Designation", "Date of Resignation", "Inactivation Type", "Reason"],
        rows: rows.map((r) => [
          r.division,
          r.employeeNo ?? "—",
          r.fullName ?? "—",
          r.designation ?? "—",
          fmtDate(r.dateOfResignation),
          r.inactivationType,
          r.reason ?? "—",
        ]),
      };
    }

    if (reportType === "NewRecruitment") {
      const rows = reportData as NewRecruitmentRow[];
      return {
        headers: [
          "Division", "EPF No", "Name with Initials", "Full Name",
          "Permanent Address", "Resident Address", "Date of Birth (DD/MM/YYYY)",
          "NIC Number", "Passport Number", "Gender", "Civil Status",
          "Email Address", "Mobile Number", "Date of Join", "Probation End Date",
          "Designation", "Basic Salary (USD)", "Attendance Allowance (Per Day)",
          "Conveyance Allowance (USD) Fixed", "Other Allowances",
        ],
        rows: rows.map((r) => [
          r.division,
          r.employeeNo ?? "—",
          r.nameWithInitials ?? "—",
          r.fullName,
          formatAddress(r.permanentAddress) || "—",
          formatAddress(r.residentialAddress) || "—",
          fmtDate(r.dateOfBirth),
          r.nicNumber ?? "—",
          r.passportNumber ?? "—",
          r.gender ?? "—",
          r.civilStatus ?? "—",
          r.email ?? "—",
          r.mobileNumber ?? "—",
          fmtDate(r.dateOfJoin),
          fmtDate(r.probationEndDate),
          r.designation ?? "—",
          parseFloat(r.basicSalary),
          parseFloat(r.attendanceAllowancePerDay),
          parseFloat(r.conveyanceAllowanceFixed),
          r.otherAllowances ?? "—",
        ]),
      };
    }

    if (reportType === "IncrementReport") {
      const rows = reportData as IncrementReportRow[];
      return {
        headers: ["Division", "EPF No", "Last Name with Initial", "Group Join Date", "Previous Designation", "Revised Designation", "Previous Basic", "Increment Amount", "Revised Basic", "Effective Date"],
        rows: rows.map((r) => [
          r.division,
          r.epfNo ?? "—",
          r.nameWithInitials ?? "—",
          fmtDate(r.groupJoinDate),
          r.previousDesignation ?? "—",
          r.revisedDesignation ?? "—",
          parseFloat(r.previousBasic),
          parseFloat(r.incrementAmount),
          parseFloat(r.revisedBasic),
          fmtDate(r.effectiveDate),
        ]),
      };
    }

    return { headers: [], rows: [] };
  };

  const exportExcel = async () => {
    const XLSX = await import("xlsx");
    const { headers, rows } = getExportRows();
    const ws = XLSX.utils.aoa_to_sheet([headers, ...rows]);
    const wb = XLSX.utils.book_new();
    XLSX.utils.book_append_sheet(wb, ws, reportType);
    XLSX.writeFile(wb, `${reportTitle}.xlsx`);
  };

  const exportPdf = async () => {
    const { default: jsPDF } = await import("jspdf");
    const { default: autoTable } = await import("jspdf-autotable");
    const { headers, rows } = getExportRows();
    const doc = new jsPDF({ orientation: "landscape" });
    doc.setFontSize(13);
    doc.text(reportTitle, 14, 15);
    autoTable(doc, {
      head: [headers],
      body: rows.map((r) => r.map(String)),
      startY: 22,
      styles: { fontSize: 8 },
      headStyles: { fillColor: [30, 41, 59] },
    });
    doc.save(`${reportTitle}.pdf`);
  };

  /* ------------------------------------------------------------------ */
  /*  Table renderer                                                       */
  /* ------------------------------------------------------------------ */

  const renderTable = () => {
    if (!reportData) return null;

    if (reportType === "Summary") {
      const s = reportData as SummaryReport;
      const COLS: { key: keyof SummaryDivisionRow; label: string }[] = [
        { key: "division",            label: "Division"          },
        { key: "headCount",           label: "Head Count"        },
        { key: "basicSalary",         label: "Basic Salary"      },
        { key: "conveyanceAllowance", label: "Conv. Allowance"   },
        { key: "conveyanceAdj",       label: "Conv. Adj"         },
        { key: "noPay",               label: "No Pay"            },
        { key: "phOt",                label: "PH-OT"             },
        { key: "salaryAdjustment",    label: "Salary Adj"        },
        { key: "overTime",            label: "Over Time"         },
        { key: "edpIncentive",        label: "EDP Incentive"     },
        { key: "additionalDayPayment",label: "Add. Day Pay"      },
        { key: "epfEmployee",         label: "EPF 8%"            },
        { key: "stampDuty",           label: "Stamp Duty"        },
        { key: "grossSalary",         label: "Gross Salary"      },
        { key: "totalDeduction",      label: "Total Deduction"   },
        { key: "netSalary",           label: "Net Salary"        },
        { key: "totalEpf",            label: "Total EPF"         },
        { key: "epfEmployer",         label: "EPF 12%"           },
        { key: "etfEmployer",         label: "ETF 3%"            },
      ];

      const renderCell = (key: keyof SummaryDivisionRow, value: string | number) => {
        if (key === "division") return <span className="font-semibold text-slate-800">{value}</span>;
        if (key === "headCount") return <span className="text-center block">{value}</span>;
        return <span className="font-mono">{fmt(String(value))}</span>;
      };

      return (
        <div className="overflow-auto rounded-lg border border-slate-200">
          <table className="w-full text-sm min-w-max">
            <thead className="bg-slate-800 border-b border-slate-700">
              <tr>
                {COLS.map((c) => (
                  <th key={c.key} className="px-4 py-3 text-left text-xs font-semibold text-slate-200 uppercase whitespace-nowrap">
                    {c.label}
                  </th>
                ))}
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {s.divisions.map((row, i) => (
                <tr key={i} className="hover:bg-slate-50">
                  {COLS.map((c) => (
                    <td key={c.key} className="px-4 py-2 text-slate-700 whitespace-nowrap">
                      {renderCell(c.key, row[c.key])}
                    </td>
                  ))}
                </tr>
              ))}
              {s.divisions.length === 0 && (
                <tr><td colSpan={COLS.length} className="px-4 py-8 text-center text-slate-400">No payroll data for this cycle</td></tr>
              )}
            </tbody>
            <tfoot className="bg-slate-800 border-t-2 border-slate-600">
              <tr>
                {COLS.map((c) => (
                  <td key={c.key} className="px-4 py-3 whitespace-nowrap font-bold text-white">
                    {c.key === "division"
                      ? "TOTAL"
                      : c.key === "headCount"
                        ? s.totals.headCount
                        : <span className="font-mono">{fmt(String(s.totals[c.key]))}</span>}
                  </td>
                ))}
              </tr>
            </tfoot>
          </table>
        </div>
      );
    }

    if (reportType === "EPF") {
      const rows = reportData as EpfReport[];
      return (
        <div className="overflow-auto rounded-lg border border-slate-200">
          <table className="w-full text-sm">
            <thead className="bg-slate-50 border-b border-slate-200">
              <tr>
                {["Emp No", "Name", "Type", "Basic Salary", "EPF (Employee 8%)", "EPF (Employer 12%)", "Total EPF", "Resignation Date"].map((h) => (
                  <th key={h} className="px-4 py-3 text-left text-xs font-semibold text-slate-500 uppercase whitespace-nowrap">{h}</th>
                ))}
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {rows.map((r, i) => (
                <tr key={i} className="hover:bg-slate-50">
                  <td className="px-4 py-2 text-slate-500">{r.employeeNo}</td>
                  <td className="px-4 py-2 font-medium text-slate-800">{r.fullName}</td>
                  <td className="px-4 py-2">
                    <span className={`inline-flex items-center px-2 py-0.5 rounded text-xs font-medium ${r.isExpat ? "bg-purple-100 text-purple-700" : "bg-green-100 text-green-700"}`}>
                      {expatLabel(r.isExpat)}
                    </span>
                  </td>
                  <td className="px-4 py-2">{fmt(r.basicSalary)}</td>
                  <td className="px-4 py-2 text-blue-700">{fmt(r.epfEmployee)}</td>
                  <td className="px-4 py-2 text-blue-700">{fmt(r.epfEmployer)}</td>
                  <td className="px-4 py-2 font-semibold">{fmt(r.totalEpf)}</td>
                  <td className="px-4 py-2 text-slate-500">{fmtDate(r.resignationDate)}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      );
    }

    if (reportType === "ETF") {
      const rows = reportData as EtfReport[];
      return (
        <div className="overflow-auto rounded-lg border border-slate-200">
          <table className="w-full text-sm">
            <thead className="bg-slate-50 border-b border-slate-200">
              <tr>
                {["Emp No", "Name", "Type", "Basic Salary", "ETF (Employer 3%)", "Resignation Date"].map((h) => (
                  <th key={h} className="px-4 py-3 text-left text-xs font-semibold text-slate-500 uppercase whitespace-nowrap">{h}</th>
                ))}
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {rows.map((r, i) => (
                <tr key={i} className="hover:bg-slate-50">
                  <td className="px-4 py-2 text-slate-500">{r.employeeNo}</td>
                  <td className="px-4 py-2 font-medium text-slate-800">{r.fullName}</td>
                  <td className="px-4 py-2">
                    <span className={`inline-flex items-center px-2 py-0.5 rounded text-xs font-medium ${r.isExpat ? "bg-purple-100 text-purple-700" : "bg-green-100 text-green-700"}`}>
                      {expatLabel(r.isExpat)}
                    </span>
                  </td>
                  <td className="px-4 py-2">{fmt(r.basicSalary)}</td>
                  <td className="px-4 py-2 font-semibold text-blue-700">{fmt(r.etfEmployer)}</td>
                  <td className="px-4 py-2 text-slate-500">{fmtDate(r.resignationDate)}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      );
    }

    if (reportType === "NoPay") {
      const rows = (reportData as NoPayReport[]).filter((r) => parseFloat(r.noPayAmount) > 0);
      return (
        <div className="overflow-auto rounded-lg border border-slate-200">
          <table className="w-full text-sm">
            <thead className="bg-slate-50 border-b border-slate-200">
              <tr>
                {["Emp No", "Name", "Type", "No Pay Deduction", "Resignation Date"].map((h) => (
                  <th key={h} className="px-4 py-3 text-left text-xs font-semibold text-slate-500 uppercase whitespace-nowrap">{h}</th>
                ))}
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {rows.map((r, i) => (
                <tr key={i} className="hover:bg-slate-50">
                  <td className="px-4 py-2 text-slate-500">{r.employeeNo}</td>
                  <td className="px-4 py-2 font-medium text-slate-800">{r.fullName}</td>
                  <td className="px-4 py-2">
                    <span className={`inline-flex items-center px-2 py-0.5 rounded text-xs font-medium ${r.isExpat ? "bg-purple-100 text-purple-700" : "bg-green-100 text-green-700"}`}>
                      {expatLabel(r.isExpat)}
                    </span>
                  </td>
                  <td className="px-4 py-2 font-semibold text-red-600">{fmt(r.noPayAmount)}</td>
                  <td className="px-4 py-2 text-slate-500">{fmtDate(r.resignationDate)}</td>
                </tr>
              ))}
              {rows.length === 0 && (
                <tr><td colSpan={5} className="px-4 py-8 text-center text-slate-400">No no-pay deductions this cycle</td></tr>
              )}
            </tbody>
          </table>
        </div>
      );
    }

    if (reportType === "BankFile") {
      const rows = reportData as BankFileRow[];
      const divisions = Array.from(new Set(rows.map((r) => r.division)));
      return (
        <div className="space-y-2">
          <p className="text-xs text-slate-500 mb-3">
            {rows.length} employee{rows.length !== 1 ? "s" : ""} across {divisions.length} division{divisions.length !== 1 ? "s" : ""}
          </p>
          <div className="overflow-auto rounded-lg border border-slate-200">
            <table className="w-full text-sm">
              <thead className="bg-slate-800 border-b border-slate-700">
                <tr>
                  {["Division", "EPF No", "Name", "NIC / Passport", "EMP Address", "Bank Name", "Bank Code", "Branch Name", "Branch Code", "Swift Code", "Account No"].map((h) => (
                    <th key={h} className="px-4 py-3 text-left text-xs font-semibold text-slate-200 uppercase whitespace-nowrap">{h}</th>
                  ))}
                </tr>
              </thead>
              <tbody>
                {divisions.map((div) => {
                  const divRows = rows.filter((r) => r.division === div);
                  return divRows.map((r, i) => (
                    <tr key={`${div}-${i}`} className="border-b border-slate-100 hover:bg-slate-50">
                      {i === 0 ? (
                        <td rowSpan={divRows.length} className="px-4 py-2 align-top font-semibold text-slate-700 border-r border-slate-200 bg-slate-50 whitespace-nowrap">
                          {div}
                          <span className="ml-1.5 text-xs font-normal text-slate-400">({divRows.length})</span>
                        </td>
                      ) : null}
                      <td className="px-4 py-2 text-slate-500 whitespace-nowrap">{r.employeeNo ?? "—"}</td>
                      <td className="px-4 py-2 font-medium text-slate-800 whitespace-nowrap">{r.fullName}</td>
                      <td className="px-4 py-2 font-mono text-xs text-slate-600">{r.nicOrPassport}</td>
                      <td className="px-4 py-2 text-slate-600 max-w-[160px] truncate" title={r.address}>{r.address}</td>
                      <td className="px-4 py-2 text-slate-600 whitespace-nowrap">{r.bankName ?? "—"}</td>
                      <td className="px-4 py-2 text-slate-500 font-mono text-xs">{r.bankCode ?? "—"}</td>
                      <td className="px-4 py-2 text-slate-600 whitespace-nowrap">{r.branchName ?? "—"}</td>
                      <td className="px-4 py-2 text-slate-500 font-mono text-xs">{r.branchCode ?? "—"}</td>
                      <td className="px-4 py-2 text-slate-500 font-mono text-xs">{r.swiftCode ?? "—"}</td>
                      <td className="px-4 py-2 text-slate-600 font-mono text-xs">{r.accountNo ?? "—"}</td>
                    </tr>
                  ));
                })}
                {rows.length === 0 && (
                  <tr><td colSpan={11} className="px-4 py-8 text-center text-slate-400">No employees found for this cycle</td></tr>
                )}
              </tbody>
            </table>
          </div>
        </div>
      );
    }

    if (reportType === "BankPaymentSummary") {
      const s = reportData as BankPaymentSummaryReport;
      const sections: { label: string; amount: string | null; count: number; bold?: boolean }[] = [
        { label: "Total Bank Transfer USD", amount: s.usd.total, count: s.usd.count },
        { label: "Total Bank Transfer LKR", amount: s.lkr.total, count: s.lkr.count },
        { label: "Total Bank Transfer USD (Sampath Bank)", amount: s.usdSampath.total, count: s.usdSampath.count },
        { label: "Total Bank Transfer USD (Other Bank)", amount: s.usdOther.total, count: s.usdOther.count },
        { label: "Total Pending Acc (Cash Mode)", amount: s.cashMode.total, count: s.cashMode.count },
        { label: "Zero Salary Employees", amount: null, count: s.zeroSalaryCount },
        { label: "Total Bank Transfers", amount: s.totalBankTransfers.total, count: s.totalBankTransfers.count, bold: true },
      ];
      return (
        <div className="overflow-auto rounded-lg border border-slate-200">
          <table className="w-full text-sm">
            <thead className="bg-slate-800 border-b border-slate-700">
              <tr>
                <th className="px-5 py-3 text-left text-xs font-semibold text-slate-200 uppercase w-1/2">Category</th>
                <th className="px-5 py-3 text-right text-xs font-semibold text-slate-200 uppercase">Amount</th>
                <th className="px-5 py-3 text-right text-xs font-semibold text-slate-200 uppercase whitespace-nowrap">No. of Employees</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {sections.map((row, i) => (
                <tr key={i} className={`hover:bg-slate-50 ${row.bold ? "bg-slate-50 font-semibold" : ""}`}>
                  <td className={`px-5 py-3 ${row.bold ? "text-slate-800 font-bold" : "text-slate-700"}`}>{row.label}</td>
                  <td className="px-5 py-3 text-right font-mono text-slate-700">
                    {row.amount !== null ? fmt(row.amount) : "—"}
                  </td>
                  <td className="px-5 py-3 text-right text-slate-600">{row.count}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      );
    }

    if (reportType === "ExpatLocal") {
      const rows = reportData as ExpatLocalRow[];
      const totals = rows.reduce((acc, r) => ({
        expat: acc.expat + r.expatCount,
        local: acc.local + r.localCount,
        total: acc.total + r.totalCount,
      }), { expat: 0, local: 0, total: 0 });
      return (
        <div className="overflow-auto rounded-lg border border-slate-200">
          <table className="w-full text-sm">
            <thead className="bg-slate-800 border-b border-slate-700">
              <tr>
                {["Division", "Expat Head Count", "Local Head Count", "Total Head Count"].map((h) => (
                  <th key={h} className="px-6 py-3 text-left text-xs font-semibold text-slate-200 uppercase whitespace-nowrap">{h}</th>
                ))}
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {rows.map((r, i) => (
                <tr key={i} className="hover:bg-slate-50">
                  <td className="px-6 py-3 font-semibold text-slate-800">{r.division}</td>
                  <td className="px-6 py-3 text-center text-purple-700 font-medium">{r.expatCount}</td>
                  <td className="px-6 py-3 text-center text-green-700 font-medium">{r.localCount}</td>
                  <td className="px-6 py-3 text-center font-bold text-slate-800">{r.totalCount}</td>
                </tr>
              ))}
              {rows.length === 0 && (
                <tr><td colSpan={4} className="px-6 py-8 text-center text-slate-400">No payroll data for this cycle</td></tr>
              )}
            </tbody>
            <tfoot className="bg-slate-800 border-t-2 border-slate-600">
              <tr>
                <td className="px-6 py-3 font-bold text-white">TOTAL</td>
                <td className="px-6 py-3 text-center font-bold text-white">{totals.expat}</td>
                <td className="px-6 py-3 text-center font-bold text-white">{totals.local}</td>
                <td className="px-6 py-3 text-center font-bold text-white">{totals.total}</td>
              </tr>
            </tfoot>
          </table>
        </div>
      );
    }

    if (reportType === "VarFixedPayInputs") {
      const rows = reportData as VarFixedPayInputRow[];
      const fixedRows = rows.filter((r) => r.kind === "Fixed");
      const variableRows = rows.filter((r) => r.kind === "Variable");
      const totalFixed = fixedRows.reduce((s, r) => s + parseFloat(r.amount), 0);
      const totalVariable = variableRows.reduce((s, r) => s + parseFloat(r.amount), 0);

      const renderSection = (label: string, items: VarFixedPayInputRow[], total: number) => (
        <div className="overflow-auto rounded-lg border border-slate-200">
          <table className="w-full text-sm">
            <thead className="bg-slate-800 border-b border-slate-700">
              <tr>
                <th colSpan={4} className="px-5 py-2 text-left text-xs font-semibold text-slate-200 uppercase tracking-wide">
                  {label}
                </th>
              </tr>
              <tr className="border-t border-slate-700">
                {["Pay Item", "Fixed / Variable Type", "HC", "Input Amount"].map((h) => (
                  <th key={h} className="px-5 py-3 text-left text-xs font-semibold text-slate-300 uppercase whitespace-nowrap">{h}</th>
                ))}
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {items.map((r, i) => (
                <tr key={i} className="hover:bg-slate-50">
                  <td className="px-5 py-2 text-slate-700 font-medium">{r.payItem}</td>
                  <td className="px-5 py-2">
                    <span className={`inline-flex items-center px-2 py-0.5 rounded text-xs font-medium ${r.kind === "Fixed" ? "bg-blue-100 text-blue-700" : "bg-amber-100 text-amber-700"}`}>
                      {r.kind}
                    </span>
                  </td>
                  <td className="px-5 py-2 text-slate-600 text-center">{r.headCount}</td>
                  <td className="px-5 py-2 font-mono text-slate-700 text-right">{fmt(r.amount)}</td>
                </tr>
              ))}
              {items.length === 0 && (
                <tr><td colSpan={4} className="px-5 py-6 text-center text-slate-400">No {label.toLowerCase()} items this cycle</td></tr>
              )}
            </tbody>
            {items.length > 0 && (
              <tfoot className="bg-slate-50 border-t border-slate-200">
                <tr>
                  <td colSpan={3} className="px-5 py-2 text-sm font-bold text-slate-700">Total</td>
                  <td className="px-5 py-2 font-mono font-bold text-slate-800 text-right">{fmt(String(total))}</td>
                </tr>
              </tfoot>
            )}
          </table>
        </div>
      );

      return (
        <div className="space-y-6">
          {renderSection("Fixed Pay Items", fixedRows, totalFixed)}
          {renderSection("Variable Pay Items", variableRows, totalVariable)}
        </div>
      );
    }

    if (reportType === "HeadCount") {
      const rows = reportData as HeadCountRow[];
      const divisions = Array.from(new Set(rows.map((r) => r.division)));
      return (
        <div className="space-y-2">
          <p className="text-xs text-slate-500 mb-3">
            {rows.length} employee{rows.length !== 1 ? "s" : ""} across {divisions.length} division{divisions.length !== 1 ? "s" : ""}
          </p>
          <div className="overflow-auto rounded-lg border border-slate-200">
            <table className="w-full text-sm">
              <thead className="bg-slate-800 border-b border-slate-700">
                <tr>
                  {["Division", "EPF No", "Name", "NIC / Passport", "Expat / Local", "Group Joining Date", "Resignation Date"].map((h) => (
                    <th key={h} className="px-4 py-3 text-left text-xs font-semibold text-slate-200 uppercase whitespace-nowrap">{h}</th>
                  ))}
                </tr>
              </thead>
              <tbody>
                {divisions.map((div) => {
                  const divRows = rows.filter((r) => r.division === div);
                  return divRows.map((r, i) => (
                    <tr key={`${div}-${i}`} className="border-b border-slate-100 hover:bg-slate-50">
                      {i === 0 ? (
                        <td rowSpan={divRows.length} className="px-4 py-2 align-top font-semibold text-slate-700 border-r border-slate-200 bg-slate-50 whitespace-nowrap">
                          {div}
                          <span className="ml-1.5 text-xs font-normal text-slate-400">({divRows.length})</span>
                        </td>
                      ) : null}
                      <td className="px-4 py-2 text-slate-500">{r.employeeNo ?? "—"}</td>
                      <td className="px-4 py-2 font-medium text-slate-800">{r.fullName}</td>
                      <td className="px-4 py-2 text-slate-600 font-mono text-xs">{r.nicOrPassport}</td>
                      <td className="px-4 py-2">
                        <span className={`inline-flex items-center px-2 py-0.5 rounded text-xs font-medium ${r.isExpat ? "bg-purple-100 text-purple-700" : "bg-green-100 text-green-700"}`}>
                          {expatLabel(r.isExpat)}
                        </span>
                      </td>
                      <td className="px-4 py-2 text-slate-500 whitespace-nowrap">{fmtDate(r.groupDateOfJoin)}</td>
                      <td className="px-4 py-2 text-slate-500 whitespace-nowrap">{fmtDate(r.resignationDate)}</td>
                    </tr>
                  ));
                })}
                {rows.length === 0 && (
                  <tr><td colSpan={7} className="px-4 py-8 text-center text-slate-400">No employees found for this cycle</td></tr>
                )}
              </tbody>
            </table>
          </div>
        </div>
      );
    }

    if (reportType === "Resignation") {
      const rows = reportData as ResignationReportRow[];
      const divisions = Array.from(new Set(rows.map((r) => r.division)));
      const typeColors: Record<string, string> = {
        Resignation: "bg-amber-100 text-amber-700",
        Termination: "bg-red-100 text-red-700",
        VOP: "bg-blue-100 text-blue-700",
      };
      return (
        <div className="space-y-2">
          <p className="text-xs text-slate-500 mb-3">
            {rows.length} employee{rows.length !== 1 ? "s" : ""} across {divisions.length} division{divisions.length !== 1 ? "s" : ""}
          </p>
          <div className="overflow-auto rounded-lg border border-slate-200">
            <table className="w-full text-sm">
              <thead className="bg-slate-800 border-b border-slate-700">
                <tr>
                  {["Division", "EMP No", "Full Name", "Designation", "Date of Resignation", "Inactivation Type", "Reason"].map((h) => (
                    <th key={h} className="px-4 py-3 text-left text-xs font-semibold text-slate-200 uppercase whitespace-nowrap">{h}</th>
                  ))}
                </tr>
              </thead>
              <tbody>
                {divisions.map((div) => {
                  const divRows = rows.filter((r) => r.division === div);
                  return divRows.map((r, i) => (
                    <tr key={`${div}-${i}`} className="border-b border-slate-100 hover:bg-slate-50">
                      {i === 0 ? (
                        <td rowSpan={divRows.length} className="px-4 py-2 align-top font-semibold text-slate-700 border-r border-slate-200 bg-slate-50 whitespace-nowrap">
                          {div}
                          <span className="ml-1.5 text-xs font-normal text-slate-400">({divRows.length})</span>
                        </td>
                      ) : null}
                      <td className="px-4 py-2 text-slate-500 whitespace-nowrap">{r.employeeNo ?? "—"}</td>
                      <td className="px-4 py-2 font-medium text-slate-800 whitespace-nowrap">{r.fullName ?? "—"}</td>
                      <td className="px-4 py-2 text-slate-600 whitespace-nowrap">{r.designation ?? "—"}</td>
                      <td className="px-4 py-2 text-slate-500 whitespace-nowrap">{fmtDate(r.dateOfResignation)}</td>
                      <td className="px-4 py-2 whitespace-nowrap">
                        <span className={`inline-flex items-center px-2 py-0.5 rounded text-xs font-medium ${typeColors[r.inactivationType] ?? "bg-slate-100 text-slate-700"}`}>
                          {r.inactivationType}
                        </span>
                      </td>
                      <td className="px-4 py-2 text-slate-600 max-w-[220px] truncate" title={r.reason ?? ""}>{r.reason ?? "—"}</td>
                    </tr>
                  ));
                })}
                {rows.length === 0 && (
                  <tr><td colSpan={7} className="px-4 py-8 text-center text-slate-400">No exits found for this cycle period</td></tr>
                )}
              </tbody>
            </table>
          </div>
        </div>
      );
    }

    if (reportType === "NewRecruitment") {
      const rows = reportData as NewRecruitmentRow[];
      const divisions = Array.from(new Set(rows.map((r) => r.division)));
      const HEADERS = [
        "EPF No", "Name with Initials", "Full Name", "Permanent Address",
        "Resident Address", "DOB", "NIC", "Passport", "Gender", "Civil Status",
        "Email", "Mobile", "Date of Join", "Probation End", "Designation",
        "Basic Salary", "Attendance Allow.", "Conveyance Allow.", "Other Allowances",
      ];
      return (
        <div className="space-y-2">
          <p className="text-xs text-slate-500 mb-3">
            {rows.length} employee{rows.length !== 1 ? "s" : ""} across {divisions.length} division{divisions.length !== 1 ? "s" : ""}
          </p>
          <div className="overflow-auto rounded-lg border border-slate-200">
            <table className="w-full text-sm min-w-max">
              <thead className="bg-slate-800 border-b border-slate-700">
                <tr>
                  <th className="px-4 py-3 text-left text-xs font-semibold text-slate-200 uppercase whitespace-nowrap">Division</th>
                  {HEADERS.map((h) => (
                    <th key={h} className="px-4 py-3 text-left text-xs font-semibold text-slate-200 uppercase whitespace-nowrap">{h}</th>
                  ))}
                </tr>
              </thead>
              <tbody>
                {divisions.map((div) => {
                  const divRows = rows.filter((r) => r.division === div);
                  return divRows.map((r, i) => (
                    <tr key={`${div}-${i}`} className="border-b border-slate-100 hover:bg-slate-50">
                      {i === 0 ? (
                        <td rowSpan={divRows.length} className="px-4 py-2 align-top font-semibold text-slate-700 border-r border-slate-200 bg-slate-50 whitespace-nowrap">
                          {div}
                          <span className="ml-1.5 text-xs font-normal text-slate-400">({divRows.length})</span>
                        </td>
                      ) : null}
                      <td className="px-4 py-2 text-slate-500 whitespace-nowrap">{r.employeeNo ?? "—"}</td>
                      <td className="px-4 py-2 text-slate-700 whitespace-nowrap">{r.nameWithInitials ?? "—"}</td>
                      <td className="px-4 py-2 font-medium text-slate-800 whitespace-nowrap">{r.fullName}</td>
                      <td className="px-4 py-2 text-slate-600 max-w-[140px] truncate" title={formatAddress(r.permanentAddress)}>{formatAddress(r.permanentAddress) || "—"}</td>
                      <td className="px-4 py-2 text-slate-600 max-w-[140px] truncate" title={formatAddress(r.residentialAddress)}>{formatAddress(r.residentialAddress) || "—"}</td>
                      <td className="px-4 py-2 text-slate-500 whitespace-nowrap">{fmtDate(r.dateOfBirth)}</td>
                      <td className="px-4 py-2 font-mono text-xs text-slate-600 whitespace-nowrap">{r.nicNumber ?? "—"}</td>
                      <td className="px-4 py-2 font-mono text-xs text-slate-600 whitespace-nowrap">{r.passportNumber ?? "—"}</td>
                      <td className="px-4 py-2 text-slate-600 whitespace-nowrap">{r.gender ?? "—"}</td>
                      <td className="px-4 py-2 text-slate-600 whitespace-nowrap">{r.civilStatus ?? "—"}</td>
                      <td className="px-4 py-2 text-slate-600 whitespace-nowrap">{r.email ?? "—"}</td>
                      <td className="px-4 py-2 text-slate-600 whitespace-nowrap">{r.mobileNumber ?? "—"}</td>
                      <td className="px-4 py-2 text-slate-500 whitespace-nowrap">{fmtDate(r.dateOfJoin)}</td>
                      <td className="px-4 py-2 text-slate-500 whitespace-nowrap">{fmtDate(r.probationEndDate)}</td>
                      <td className="px-4 py-2 text-slate-700 whitespace-nowrap">{r.designation ?? "—"}</td>
                      <td className="px-4 py-2 font-mono text-slate-700 whitespace-nowrap">{fmt(r.basicSalary)}</td>
                      <td className="px-4 py-2 font-mono text-slate-600 whitespace-nowrap">{fmt(r.attendanceAllowancePerDay)}</td>
                      <td className="px-4 py-2 font-mono text-slate-600 whitespace-nowrap">{fmt(r.conveyanceAllowanceFixed)}</td>
                      <td className="px-4 py-2 text-slate-500 max-w-[160px] truncate" title={r.otherAllowances ?? ""}>{r.otherAllowances ?? "—"}</td>
                    </tr>
                  ));
                })}
                {rows.length === 0 && (
                  <tr><td colSpan={20} className="px-4 py-8 text-center text-slate-400">No employees found for this cycle</td></tr>
                )}
              </tbody>
            </table>
          </div>
        </div>
      );
    }

    if (reportType === "IncrementReport") {
      const rows = reportData as IncrementReportRow[];
      const divisions = Array.from(new Set(rows.map((r) => r.division)));
      const HEADERS = ["EPF No", "Last Name with Initial", "Group Join Date", "Previous Designation", "Revised Designation", "Previous Basic", "Increment Amount", "Revised Basic", "Effective Date"];
      return (
        <div className="space-y-2">
          <p className="text-xs text-slate-500 mb-3">
            {rows.length} increment{rows.length !== 1 ? "s" : ""} across {divisions.length} division{divisions.length !== 1 ? "s" : ""}
          </p>
          <div className="overflow-auto rounded-lg border border-slate-200">
            <table className="w-full text-sm min-w-max">
              <thead className="bg-slate-800 border-b border-slate-700">
                <tr>
                  <th className="px-4 py-3 text-left text-xs font-semibold text-slate-200 uppercase whitespace-nowrap">Division</th>
                  {HEADERS.map((h) => (
                    <th key={h} className="px-4 py-3 text-left text-xs font-semibold text-slate-200 uppercase whitespace-nowrap">{h}</th>
                  ))}
                </tr>
              </thead>
              <tbody>
                {divisions.map((div) => {
                  const divRows = rows.filter((r) => r.division === div);
                  return divRows.map((r, i) => (
                    <tr key={`${div}-${i}`} className="border-b border-slate-100 hover:bg-slate-50">
                      {i === 0 ? (
                        <td rowSpan={divRows.length} className="px-4 py-2 align-top font-semibold text-slate-700 border-r border-slate-200 bg-slate-50 whitespace-nowrap">
                          {div}
                          <span className="ml-1.5 text-xs font-normal text-slate-400">({divRows.length})</span>
                        </td>
                      ) : null}
                      <td className="px-4 py-2 text-slate-500 whitespace-nowrap">{r.epfNo ?? "—"}</td>
                      <td className="px-4 py-2 font-medium text-slate-800 whitespace-nowrap">{r.nameWithInitials ?? "—"}</td>
                      <td className="px-4 py-2 text-slate-500 whitespace-nowrap">{fmtDate(r.groupJoinDate)}</td>
                      <td className="px-4 py-2 text-slate-600 whitespace-nowrap">{r.previousDesignation ?? "—"}</td>
                      <td className="px-4 py-2 text-slate-600 whitespace-nowrap">{r.revisedDesignation ?? "—"}</td>
                      <td className="px-4 py-2 font-mono text-slate-700 whitespace-nowrap">{fmt(r.previousBasic)}</td>
                      <td className="px-4 py-2 font-mono font-semibold text-emerald-700 whitespace-nowrap">+{fmt(r.incrementAmount)}</td>
                      <td className="px-4 py-2 font-mono font-semibold text-slate-800 whitespace-nowrap">{fmt(r.revisedBasic)}</td>
                      <td className="px-4 py-2 text-slate-500 whitespace-nowrap">{fmtDate(r.effectiveDate)}</td>
                    </tr>
                  ));
                })}
                {rows.length === 0 && (
                  <tr><td colSpan={10} className="px-4 py-8 text-center text-slate-400">No salary increments found for this period</td></tr>
                )}
              </tbody>
            </table>
          </div>
        </div>
      );
    }
  };

  return (
    <div className="min-h-screen bg-gradient-to-b from-slate-50 to-white p-6">
      <div className="mb-6 flex items-center justify-between">
        <div>
          <h1 className="text-2xl font-bold text-slate-800">Compliance Reports</h1>
          <p className="text-sm text-slate-500 mt-1">Generate statutory and payroll reports</p>
        </div>
      </div>

      {/* Controls */}
      <div className="bg-white rounded-xl border border-slate-200 shadow-sm p-4 mb-6">
        <div className="flex flex-wrap gap-4 items-end">
          {/* Step 1: Division */}
          <div className="flex-1 min-w-[200px] max-w-xs">
            <label className="text-sm font-medium text-slate-700 mb-1 block">Division</label>
            {lockedDivisionId ? (
              <div className="px-3 py-2 rounded-md border border-slate-200 bg-slate-50 text-sm text-slate-700 font-medium h-10 flex items-center">
                {lockedDivisionName}
              </div>
            ) : (
              <SearchableSelect
                options={divisions.map((d) => ({ value: d.id, label: d.companyName }))}
                value={selectedDivisionId}
                onValueChange={handleDivisionChange}
                placeholder="Select division"
              />
            )}
          </div>

          {/* Step 2: Sub-Division */}
          <div className="flex-1 min-w-[200px] max-w-xs">
            <label className="text-sm font-medium text-slate-700 mb-1 block">Sub Division</label>
            {lockedSubdivisionCode ? (
              <div className="px-3 py-2 rounded-md border border-slate-200 bg-slate-50 text-sm text-slate-700 font-medium h-10 flex items-center">
                {lockedSubdivisionName}
              </div>
            ) : (
              <SearchableSelect
                options={[
                  { value: COMPANY_WIDE_VALUE, label: "All Subdivisions (Company-wide)" },
                  ...filteredSubdivisions.map((s) => ({ value: s.lobCode, label: s.lobName })),
                ]}
                value={selectedSubdivisionCode}
                onValueChange={handleSubdivisionChange}
                placeholder={selectedDivisionId ? "Select sub division" : "Select division first"}
                disabled={!selectedDivisionId}
              />
            )}
          </div>

          {/* Step 3: Payroll Cycle OR Month/Year for company-wide */}
          {isCompanyWide ? (
            <>
              <div className="flex-1 min-w-[140px] max-w-[160px]">
                <label className="text-sm font-medium text-slate-700 mb-1 block">Month</label>
                <SearchableSelect
                  options={MONTHS.map((m, i) => ({ value: String(i + 1), label: m }))}
                  value={String(companyMonth)}
                  onValueChange={(v) => { setCompanyMonth(Number(v)); setReportData(null); }}
                  placeholder="Select month"
                  width="160px"
                />
              </div>
              <div className="flex-1 min-w-[110px] max-w-[130px]">
                <label className="text-sm font-medium text-slate-700 mb-1 block">Year</label>
                <SearchableSelect
                  options={YEARS.map((y) => ({ value: String(y), label: String(y) }))}
                  value={String(companyYear)}
                  onValueChange={(v) => { setCompanyYear(Number(v)); setReportData(null); }}
                  placeholder="Select year"
                  width="130px"
                />
              </div>
            </>
          ) : (
            <div className="flex-1 min-w-[240px] max-w-sm">
              <label className="text-sm font-medium text-slate-700 mb-1 block">Payroll Cycle</label>
              <SearchableSelect
                options={cycles.map((c) => ({ value: c.id, label: `${MONTHS[c.month - 1]} ${c.year} (${c.status})` }))}
                value={selectedCycleId}
                onValueChange={setSelectedCycleId}
                placeholder={
                  !selectedSubdivisionCode ? "Select sub division first" :
                  cyclesLoading ? "Loading…" :
                  cycles.length === 0 ? "No cycles found" :
                  "Select cycle"
                }
                disabled={!selectedSubdivisionCode || cyclesLoading}
                width="280px"
              />
            </div>
          )}

          {/* Report Type */}
          <div className="flex-1 min-w-[200px] max-w-xs">
            <label className="text-sm font-medium text-slate-700 mb-1 block">Report Type</label>
            <SearchableSelect
              options={REPORT_TYPES.map((r) => ({ value: r.value, label: r.label }))}
              value={reportType}
              onValueChange={(v) => { setReportType(v as ReportType); setReportData(null); }}
              placeholder="Select report type"
            />
          </div>

          <Button onClick={generateReport} disabled={loading || (!isCompanyWide && !selectedCycleId) || (isCompanyWide && !selectedDivisionId)}>
            <FileBarChart className="h-4 w-4 mr-2" />
            {loading ? "Generating…" : "Generate Report"}
          </Button>
        </div>
      </div>

      {/* Report Output */}
      {reportData ? (
        <div className="bg-white rounded-xl border border-slate-200 shadow-sm p-5">
          <div className="flex items-center justify-between mb-4">
            <h2 className="text-base font-semibold text-slate-800">
              {REPORT_TYPES.find((r) => r.value === reportType)?.label}
            </h2>
            <div className="flex gap-2">
              <Button variant="outline" size="sm" onClick={exportExcel}>
                <FileSpreadsheet className="h-4 w-4 mr-1.5" />
                Export Excel
              </Button>
              <Button variant="outline" size="sm" onClick={exportPdf}>
                <FileText className="h-4 w-4 mr-1.5" />
                Export PDF
              </Button>
            </div>
          </div>
          {renderTable()}
        </div>
      ) : !loading ? (
        <div className="bg-white rounded-xl border border-slate-200 shadow-sm p-12 text-center text-slate-400">
          <FileBarChart className="h-10 w-10 mx-auto mb-3 opacity-30" />
          Select a cycle and report type, then click Generate Report
        </div>
      ) : (
        <div className="bg-white rounded-xl border border-slate-200 shadow-sm p-12 text-center text-slate-400">
          Generating report…
        </div>
      )}
    </div>
  );
}
