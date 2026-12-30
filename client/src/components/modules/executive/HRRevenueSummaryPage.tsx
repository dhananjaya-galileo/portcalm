"use client";

import React, { useEffect, useState } from "react";
import { toast } from "react-hot-toast";
import { BarChart3, Play, Download, Send, CheckCircle, XCircle, Clock, ChevronDown, ChevronUp, History, Eye, FileText, Hourglass } from "lucide-react";
import {
  getHRRevenueReport,
  submitHRRevenueForApproval,
  getHRRevenueBillingReport,
  getVisaRevenueReport,
  submitVisaRevenueForApproval,
  getVisaRevenueBillingReport,
  type HRRevenueReport,
  type HRRevenueBillingReport,
} from "@/api/executives";
import {
  listBillingReports,
  getApprovalFlow,
  getBillingReportApprovals,
  getPendingApprovalBillingReports,
  type BillingApprovalFlowStep,
  type BillingReport,
  type BillingApprovalRecord,
} from "@/api/super-admin";
import {
  exportHRRevenueExcelStyled,
  exportHRRevenuePDF,
  FINANCE_ACCEPTED_HEADING,
  HANDED_OVER_LABEL,
  REVENUE_REPORT_TITLES,
  VISA_REVENUE_COLUMN_GROUPS,
  VISA_REVENUE_SUB_HEADERS,
  visaRevenueFigures,
  type RevenueReportType,
} from "./hrRevenueExport";
import { approverDesignation, approvalStepHeading, pendingStepDescription } from "@/utils/billingApprover";
import { fetchAuthMe } from "@/api/auth";
import { Role } from "@/constants/roles";
import BillingApprovalSection from "@/components/modules/billing/BillingApprovalSection";
import { fixedBillingWindowLabel, formatDateShort } from "@/utils/date-format";

function dash(n: number) {
  return n === 0 ? "-" : n;
}

function formatSalary(n: number) {
  return n === 0 ? "-" : n.toLocaleString("en-US", { minimumFractionDigits: 2, maximumFractionDigits: 2 });
}

const REVENUE_REPORT_CONFIG = {
  HR: {
    category: "HR_REVENUE",
    fetchReport: getHRRevenueReport,
    submit: submitHRRevenueForApproval,
    fetchStatus: getHRRevenueBillingReport,
  },
  VISA: {
    category: "VISA_REVENUE",
    fetchReport: getVisaRevenueReport,
    submit: submitVisaRevenueForApproval,
    fetchStatus: getVisaRevenueBillingReport,
  },
} as const;

function formatDate(iso: string) {
  return new Date(iso).toLocaleDateString("en-GB", {
    day: "2-digit", month: "short", year: "numeric",
  });
}

function formatDateTime(iso: string) {
  return new Date(iso).toLocaleDateString("en-GB", {
    day: "2-digit", month: "short", year: "numeric",
    hour: "2-digit", minute: "2-digit",
  });
}

const STATUS_STYLES: Record<string, string> = {
  DRAFT:       "bg-gray-100 text-gray-600",
  SUBMITTED:   "bg-blue-50 text-blue-700",
  IN_PROGRESS: "bg-indigo-50 text-indigo-700",
  APPROVED:    "bg-green-50 text-green-700",
  REJECTED:    "bg-red-50 text-red-700",
};

const STATUS_LABELS: Record<string, string> = {
  DRAFT:       "Draft",
  SUBMITTED:   "Submitted",
  IN_PROGRESS: "In Progress",
  APPROVED:    "Approved",
  REJECTED:    "Rejected",
};

function StatusBadge({ status }: { status: string }) {
  return (
    <span className={`inline-block px-2 py-0.5 rounded-full text-xs font-semibold ${STATUS_STYLES[status] ?? "bg-gray-100 text-gray-500"}`}>
      {STATUS_LABELS[status] ?? status}
    </span>
  );
}

// ─── Report Table ─────────────────────────────────────────────────────────────

const HEAD_CELL = "px-3 py-3 border border-[#2d4e7a] font-semibold align-middle";
const SUB_HEAD_CELL = "px-3 py-1.5 border border-[#3a5f8a] font-medium text-[11px]";
const BODY_CELL = "px-3 py-2.5 border border-gray-200 text-center text-gray-700";
const TOTAL_CELL = "px-3 py-3 border border-gray-200 text-center";

function RevenueReportTable({ report, type }: { report: HRRevenueReport; type: RevenueReportType }) {
  const isVisa = type === "VISA";
  const figures = (r: HRRevenueReport["totals"]) =>
    isVisa
      ? visaRevenueFigures(r.visa).map(dash)
      : [formatSalary(r.salaries), ...[r.onboarding.local, r.onboarding.expat, r.hrm.local, r.hrm.expat].map(dash)];
  const columnCount = 4 + figures(report.totals).length;

  return (
    <>
      <div className="bg-[#1e3a5f] text-white text-center py-3 px-6">
        <p className="font-bold text-sm tracking-widest uppercase">{REVENUE_REPORT_TITLES[type]}</p>
      </div>
      <div className="overflow-x-auto">
        <table className="w-full text-xs border-collapse">
          <thead>
            <tr className="bg-[#1e3a5f] text-white text-center">
              <th rowSpan={2} className={`${HEAD_CELL} text-left whitespace-nowrap`}>
                Product Code<br /><span className="font-normal opacity-75">(Client Code)</span>
              </th>
              <th rowSpan={2} className={`${HEAD_CELL} text-left whitespace-nowrap`}>
                LOB Code<br /><span className="font-normal opacity-75">(Sub Division)</span>
              </th>
              <th rowSpan={2} className={`${HEAD_CELL} text-left`}>Client Name</th>
              <th rowSpan={2} className={`${HEAD_CELL} text-left`}>Sub Division Name</th>
              {isVisa ? (
                VISA_REVENUE_COLUMN_GROUPS.map((g) =>
                  g.columns.length > 1 ? (
                    <th key={g.label} colSpan={g.columns.length} className="px-3 py-2 border border-[#2d4e7a] font-semibold">
                      {g.label}
                    </th>
                  ) : (
                    <th key={g.label} rowSpan={2} className={HEAD_CELL}>{g.label}</th>
                  ),
                )
              ) : (
                <>
                  <th rowSpan={2} className={`${HEAD_CELL} whitespace-nowrap`}>
                    Salaries<br /><span className="font-normal opacity-75">(Value $)</span>
                  </th>
                  <th colSpan={2} className="px-3 py-2 border border-[#2d4e7a] font-semibold">Onboarding (Headcount)</th>
                  <th colSpan={2} className="px-3 py-2 border border-[#2d4e7a] font-semibold">HRM (Headcount)</th>
                </>
              )}
            </tr>
            <tr className="bg-[#2d4e7a] text-white text-center">
              {(isVisa ? VISA_REVENUE_SUB_HEADERS : ["Local", "Expat", "Local", "Expat"]).map((label, i) => (
                <th key={i} className={SUB_HEAD_CELL}>{label}</th>
              ))}
            </tr>
          </thead>
          <tbody>
            {report.rows.length === 0 ? (
              <tr>
                <td colSpan={columnCount} className="px-6 py-10 text-center text-gray-400 border border-gray-200">
                  No data for this billing month.
                </td>
              </tr>
            ) : (
              report.rows.map((row, idx) => (
                <tr key={idx} className={`border-b border-gray-100 hover:bg-blue-50 transition-colors ${idx % 2 === 0 ? "bg-[#f5f7fa]" : "bg-white"}`}>
                  <td className="px-3 py-2.5 border border-gray-200 font-mono text-gray-800 font-semibold">{row.divisionCode}</td>
                  <td className="px-3 py-2.5 border border-gray-200 font-mono text-gray-600">{row.subdivisionCode}</td>
                  <td className="px-3 py-2.5 border border-gray-200 text-gray-800 font-medium">{row.clientName}</td>
                  <td className="px-3 py-2.5 border border-gray-200 text-gray-600">{row.subdivisionName}</td>
                  {figures(row).map((value, i) => (
                    <td key={i} className={BODY_CELL}>{value}</td>
                  ))}
                </tr>
              ))
            )}
          </tbody>
          <tfoot>
            <tr className="bg-[#e8edf5] font-bold text-[#1e3a5f] border-t-2 border-[#1e3a5f]">
              <td colSpan={4} className="px-3 py-3 border border-gray-200 text-sm text-right pr-4">Total</td>
              {figures(report.totals).map((value, i) => (
                <td key={i} className={TOTAL_CELL}>{value}</td>
              ))}
            </tr>
          </tfoot>
        </table>
      </div>
    </>
  );
}

// ─── Approval History Row ─────────────────────────────────────────────────────

// One approval flow request per report type, shared by every row in the list
const approvalFlowRequests = new Map<string, Promise<BillingApprovalFlowStep[]>>();
function loadApprovalFlow(category: "HR_REVENUE" | "VISA_REVENUE") {
  let request = approvalFlowRequests.get(category);
  if (!request) {
    request = getApprovalFlow(category).catch((err) => {
      approvalFlowRequests.delete(category);
      throw err;
    });
    approvalFlowRequests.set(category, request);
  }
  return request;
}

function ApprovalHistoryRow({
  report,
  type,
  showReportName = false,
}: {
  report: BillingReport;
  type: RevenueReportType;
  showReportName?: boolean;
}) {
  const [expanded, setExpanded] = useState(false);
  const [subTab, setSubTab] = useState<"approval" | "report">("approval");
  const [approvals, setApprovals] = useState<BillingApprovalRecord[] | null>(null);
  const [loadingApprovals, setLoadingApprovals] = useState(false);
  const [reportData, setReportData] = useState<HRRevenueReport | null>(null);
  const [reportLoading, setReportLoading] = useState(false);

  // The step and roles a report still in the approval chain is waiting on
  const isPending = report.status === "SUBMITTED" || report.status === "IN_PROGRESS";
  const [flowSteps, setFlowSteps] = useState<BillingApprovalFlowStep[]>([]);
  useEffect(() => {
    if (!isPending) return;
    loadApprovalFlow(REVENUE_REPORT_CONFIG[type].category).then(setFlowSteps).catch(() => {});
  }, [isPending, type]);
  const pendingAt = isPending ? pendingStepDescription(report, flowSteps) : null;

  const toggle = async () => {
    if (!expanded && approvals === null) {
      setLoadingApprovals(true);
      try {
        const res = await getBillingReportApprovals(report.id);
        setApprovals(res.approvals);
      } catch {
        setApprovals([]);
      } finally {
        setLoadingApprovals(false);
      }
    }
    setExpanded((v) => !v);
  };

  const handleSubTab = async (key: "approval" | "report") => {
    setSubTab(key);
    if (key === "report") {
      const needsReport = !reportData;
      const needsApprovals = approvals === null;
      if (!needsReport && !needsApprovals) return;
      setReportLoading(true);
      try {
        const [data, approvalRes] = await Promise.all([
          needsReport ? REVENUE_REPORT_CONFIG[type].fetchReport({ billingPeriodId: report.billingPeriodId }) : Promise.resolve(reportData!),
          needsApprovals ? getBillingReportApprovals(report.id) : Promise.resolve({ approvals }),
        ]);
        if (needsReport) setReportData(data);
        if (needsApprovals) setApprovals(approvalRes.approvals);
      } catch {
        toast.error("Failed to load report");
      } finally {
        setReportLoading(false);
      }
    }
  };

  return (
    <div className="border border-gray-200 rounded-xl overflow-hidden">
      {/* Row header */}
      <button
        onClick={toggle}
        className="w-full flex items-center justify-between px-5 py-4 bg-white hover:bg-gray-50 transition-colors text-left"
      >
        <div className="flex items-center gap-4 flex-1 min-w-0">
          <div>
            <p className="text-sm font-semibold text-gray-800">
              {report.billingPeriod?.billingMonth ?? "—"}
            </p>
            <p className="text-xs text-gray-400 mt-0.5">
              {report.billingPeriod?.startDate ? formatDateShort(report.billingPeriod.startDate) : "—"}
              {" → "}
              {report.billingPeriod?.endDate ? formatDateShort(report.billingPeriod.endDate) : "—"}
            </p>
          </div>
          {showReportName && (
            <span className="inline-block px-2 py-0.5 rounded-full text-xs font-semibold bg-gray-100 text-gray-700">
              {REVENUE_REPORT_TITLES[type].replace(" Report", "")}
            </span>
          )}
          <StatusBadge status={report.status} />
          {pendingAt && (
            <span className="text-xs text-indigo-700 truncate">Waiting on {pendingAt}</span>
          )}
          {report.submittedAt && (
            <span className="text-xs text-gray-400 hidden sm:block">
              Submitted {formatDate(report.submittedAt)}
            </span>
          )}
        </div>
        {expanded
          ? <ChevronUp size={16} className="text-gray-400 shrink-0" />
          : <ChevronDown size={16} className="text-gray-400 shrink-0" />}
      </button>

      {/* Expanded content */}
      {expanded && (
        <div className="border-t border-gray-100 bg-gray-50">
          {/* Sub-tabs */}
          <div className="flex border-b border-gray-200 px-5 pt-3">
            {([
              { key: "approval" as const, label: "Approval Chain", icon: CheckCircle },
              { key: "report" as const, label: "Report", icon: FileText },
            ]).map(({ key, label, icon: Icon }) => (
              <button
                key={key}
                onClick={() => handleSubTab(key)}
                className={`flex items-center gap-1.5 px-4 py-2 text-xs font-medium border-b-2 transition-colors -mb-px ${
                  subTab === key
                    ? "border-blue-600 text-blue-700"
                    : "border-transparent text-gray-500 hover:text-gray-700"
                }`}
              >
                <Icon size={13} />
                {label}
              </button>
            ))}
          </div>

          {/* Approval Chain sub-tab */}
          {subTab === "approval" && (
            <div className="px-5 py-4">
              {loadingApprovals ? (
                <p className="text-xs text-gray-400 text-center py-2">Loading approvals…</p>
              ) : !approvals || approvals.length === 0 ? (
                <p className="text-xs text-gray-400 text-center py-2">No approval actions yet.</p>
              ) : (
                <div className="space-y-3">
                  {approvals.map((a) => (
                    <div
                      key={a.id}
                      className={`rounded-xl border p-4 ${
                        a.action === "APPROVED"
                          ? "border-green-100 bg-green-50"
                          : "border-red-100 bg-red-50"
                      }`}
                    >
                      <div className="flex items-start justify-between gap-4">
                        <div className="flex-1">
                          <div className="flex items-center gap-2 mb-1">
                            {a.action === "APPROVED"
                              ? <CheckCircle size={14} className="text-green-600 shrink-0" />
                              : <XCircle size={14} className="text-red-600 shrink-0" />}
                            <span className={`text-xs font-bold uppercase tracking-wide ${
                              a.action === "APPROVED" ? "text-green-700" : "text-red-700"
                            }`}>{a.action}</span>
                            <span className="text-xs text-gray-400">· {approvalStepHeading(a.stepLabel, a.approverRole, { onBehalf: true })}</span>
                          </div>
                          <p className="text-sm font-semibold text-gray-800">{a.approverName ?? "Unknown"}</p>
                          <p className="text-xs text-gray-500">{approverDesignation(a.approverRole) ?? "—"}</p>
                          {a.notes && (
                            <p className="text-xs text-gray-500 mt-1 italic">"{a.notes}"</p>
                          )}
                          <p className="text-xs text-gray-400 mt-1">{formatDateTime(a.approvedAt)}</p>
                        </div>

                        {a.signatureData && (
                          <div className="border border-gray-200 rounded-lg bg-white p-2 shrink-0" style={{ width: 100 }}>
                            <p className="text-[10px] text-gray-400 mb-1 text-center uppercase tracking-wide">Signature</p>
                            <img
                              src={a.signatureData}
                              alt="Signature"
                              className="w-full object-contain"
                              style={{ maxHeight: 40 }}
                            />
                          </div>
                        )}
                      </div>
                    </div>
                  ))}
                </div>
              )}

              {/* Final status summary */}
              {report.status === "APPROVED" && (
                <div className="mt-3 flex items-center gap-2 bg-green-50 border border-green-200 rounded-lg py-2 px-3">
                  <CheckCircle size={14} className="text-green-600" />
                  <span className="text-xs font-semibold text-green-700">Fully Approved</span>
                </div>
              )}
              {report.status === "REJECTED" && (
                <div className="mt-3 bg-red-50 border border-red-200 rounded-lg py-2 px-3">
                  <div className="flex items-center gap-2">
                    <XCircle size={14} className="text-red-600" />
                    <span className="text-xs font-semibold text-red-700">Rejected</span>
                  </div>
                  {(report as any).rejectionReason && (
                    <p className="text-xs text-red-500 mt-1 ml-5">{(report as any).rejectionReason}</p>
                  )}
                </div>
              )}
              {(report.status === "SUBMITTED" || report.status === "IN_PROGRESS") && (
                <div className="mt-3 flex items-center gap-2 bg-blue-50 border border-blue-100 rounded-lg py-2 px-3">
                  <Clock size={14} className="text-blue-600" />
                  <span className="text-xs font-semibold text-blue-700">
                    {pendingAt ? `Pending approval at ${pendingAt}` : "Pending approval"}
                  </span>
                </div>
              )}
            </div>
          )}

          {/* Report sub-tab */}
          {subTab === "report" && (
            <div className="px-5 py-4">
              {reportLoading ? (
                <div className="py-8 text-center text-sm text-gray-400">Loading report…</div>
              ) : !reportData ? (
                <div className="py-8 text-center text-sm text-gray-400">No report data available.</div>
              ) : (
                <div className="space-y-3">
                  <div className="flex items-center gap-2">
                    <button
                      onClick={() => exportHRRevenueExcelStyled(reportData, approvals ?? [], type)}
                      className="inline-flex items-center gap-1.5 px-4 py-2 rounded-lg bg-emerald-600 text-white hover:bg-emerald-700 text-sm font-semibold transition-colors shadow-sm"
                    >
                      <Download size={14} /> Export Excel
                    </button>
                    <button
                      onClick={() => exportHRRevenuePDF(reportData, approvals ?? [], type)}
                      className="inline-flex items-center gap-1.5 px-4 py-2 rounded-lg bg-rose-600 text-white hover:bg-rose-700 text-sm font-semibold transition-colors shadow-sm"
                    >
                      <Download size={14} /> Export PDF
                    </button>
                  </div>
                  <div className="border border-gray-200 rounded-xl bg-white shadow-sm overflow-hidden">
                  <div className="px-6 pt-5 pb-4 border-b border-gray-100 flex items-start justify-between gap-6">
                    <div className="space-y-1 text-xs">
                      {[
                        ["Report run date",    reportData.reportMeta.runDate],
                        ["Report run at time", reportData.reportMeta.runTime],
                        ["Report period",      reportData.reportMeta.reportPeriod],
                      ].map(([label, val]) => (
                        <div key={label} className="flex items-baseline gap-2">
                          <span className="font-semibold text-gray-700 w-36 shrink-0">{label}</span>
                          <span className="text-gray-400">:</span>
                          <span className="text-gray-800">{val}</span>
                        </div>
                      ))}
                    </div>
                    <div className="text-xs text-gray-500 text-right">
                      <p className="text-[11px] font-medium text-gray-400 uppercase tracking-wide">Month of Report Generation</p>
                      <p className="font-bold text-gray-800 mt-0.5">{reportData.reportMeta.reportPeriod}</p>
                    </div>
                  </div>


                  <RevenueReportTable report={reportData} type={type} />
                </div>
                </div>
              )}
            </div>
          )}
        </div>
      )}
    </div>
  );
}

// ─── Main Page ────────────────────────────────────────────────────────────────

type Tab = "generate" | "pending" | "inProgress" | "approved" | "history";

// Roles that get the In Progress and Approved tabs, which list both revenue reports
const STATUS_TAB_ROLES: string[] = [
  Role.SUPER_ADMIN,
  Role.SENIOR_MANAGER_HR,
  Role.HR_MANAGER,
  Role.GM,
  Role.GENERAL_HR_MANAGER,
  Role.VISA_TEAM_HEAD,
  Role.HRBP_HEAD,
  Role.PAYROLL_HEAD,
  Role.FINANCE_HEAD,
  Role.HR_DATA_ANALYST,
  Role.CLIENT_SERVICE_HEAD,
  Role.ONBOARDING_HEAD,
];
const STATUS_TABS: Tab[] = ["inProgress", "approved"];
const BOTH_REPORTS_CATEGORIES = `${REVENUE_REPORT_CONFIG.HR.category},${REVENUE_REPORT_CONFIG.VISA.category}`;
const BOTH_REPORTS_NAME = "HR Revenue and Visa Revenue";

// Tabs that show the report list; statuses narrows it, and omitting them shows every report
const REPORT_LIST_VIEWS: Partial<Record<Tab, {
  statuses?: BillingReport["status"][];
  description: (reportName: string) => string;
  empty: (reportName: string) => string;
}>> = {
  inProgress: {
    statuses: ["SUBMITTED", "IN_PROGRESS"],
    description: (name) => `${name} reports currently moving through the approval chain.`,
    empty: (name) => `No ${name} reports are in progress.`,
  },
  approved: {
    statuses: ["APPROVED"],
    description: (name) => `${name} reports that have been fully approved.`,
    empty: (name) => `No ${name} reports have been approved yet.`,
  },
  history: {
    description: (name) => `All ${name} reports and their approval chains.`,
    empty: (name) => `No ${name} reports found.`,
  },
};

const STATUS_STYLES_PENDING: Record<string, string> = {
  SUBMITTED: "bg-blue-50 text-blue-700",
  IN_PROGRESS: "bg-indigo-50 text-indigo-700",
  APPROVED: "bg-green-50 text-green-700",
  REJECTED: "bg-red-50 text-red-700",
  DRAFT: "bg-gray-100 text-gray-600",
};

export default function HRRevenueSummaryPage({
  availableTabs,
  reportType = "HR",
  title,
}: {
  availableTabs?: Tab[];
  reportType?: RevenueReportType;
  // Replaces the report's own title, for pages that only list both revenue reports
  title?: string;
}) {
  const config = REVENUE_REPORT_CONFIG[reportType];
  const reportTitle = REVENUE_REPORT_TITLES[reportType];
  const reportName = reportTitle.replace(" Report", "");
  const tabs = availableTabs ?? (["generate", "pending", "history"] as Tab[]);
  const [activeTab, setActiveTab] = useState<Tab>(tabs[0]);
  const reportListView = REPORT_LIST_VIEWS[activeTab];
  const showsReportList = !!reportListView;
  // Generate tab state
  const [month, setMonth] = useState("");
  const [generatedMonth, setGeneratedMonth] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);
  const [report, setReport] = useState<HRRevenueReport | null>(null);
  const [approvalReport, setApprovalReport] = useState<HRRevenueBillingReport | null>(null);
  const [generateApprovals, setGenerateApprovals] = useState<BillingApprovalRecord[] | null>(null);
  const [submitting, setSubmitting] = useState(false);

  // Pending approvals tab state
  const [pendingReports, setPendingReports] = useState<BillingReport[]>([]);
  const [pendingLoading, setPendingLoading] = useState(false);
  const [pendingLoaded, setPendingLoaded] = useState(false);
  const [reviewingReportId, setReviewingReportId] = useState<string | null>(null);
  const [reviewSubTab, setReviewSubTab] = useState<"report" | "approval">("approval");
  const [reviewReportData, setReviewReportData] = useState<HRRevenueReport | null>(null);
  const [reviewReportLoading, setReviewReportLoading] = useState(false);

  // Report list state, shared by the In Progress, Approved and History tabs
  const [historyReports, setHistoryReports] = useState<BillingReport[]>([]);
  const [historyLoading, setHistoryLoading] = useState(false);
  const [historyLoaded, setHistoryLoaded] = useState(false);
  const isStatusTab = STATUS_TABS.includes(activeTab);
  const listedReports = historyReports.filter((r) =>
    isStatusTab ? reportListView?.statuses?.includes(r.status) : r.billingCategory === config.category
  );
  const listedReportName = isStatusTab ? BOTH_REPORTS_NAME : reportName;

  // Shared
  const [currentUser, setCurrentUser] = useState<{
    id: string; role: string; name?: string; email?: string;
  } | null>(null);

  // HR Revenue belongs to the role selected on the flow's first step; other roles can only view it
  const [hrOwnerStep, setHrOwnerStep] = useState<BillingApprovalFlowStep | null>(null);
  const hasGenerateTab = tabs.includes("generate");
  useEffect(() => {
    if (reportType !== "HR" || !hasGenerateTab) return;
    getApprovalFlow("HR_REVENUE")
      .then((steps) => setHrOwnerStep(steps.find((s) => s.isActive) ?? null))
      .catch(() => {});
  }, [reportType, hasGenerateTab]);

  const isOtherRolesReport =
    !!hrOwnerStep &&
    !!currentUser &&
    currentUser.role !== "SUPER_ADMIN" &&
    !hrOwnerStep.allowedRoles.includes(currentUser.role);
  const canViewStatusTabs = !!currentUser && STATUS_TAB_ROLES.includes(currentUser.role);
  const visibleTabs = [
    ...(isOtherRolesReport ? tabs.filter((t) => t !== "generate") : tabs),
    ...(canViewStatusTabs ? STATUS_TABS : []),
  ];

  useEffect(() => {
    if (isOtherRolesReport) setActiveTab((tab) => (tab === "generate" ? "pending" : tab));
  }, [isOtherRolesReport]);

  // On mount: load current user
  useEffect(() => {
    fetchAuthMe().then((authRes) => {
      const u = (authRes as any)?.data ?? (authRes as any)?.user ?? authRes;
      if (u?.id) setCurrentUser({ id: u.id, role: u.role, name: u.name, email: u.email });
    }).catch(() => {});
  }, []);

  // On mount: load the most recent approval state, which only the Generate tab shows
  useEffect(() => {
    if (!hasGenerateTab) return;
    config.fetchStatus().then(async (existingRecord) => {
      if (existingRecord) {
        setApprovalReport(existingRecord);
        try {
          const reportData = await config.fetchReport({ billingPeriodId: existingRecord.billingPeriodId });
          setReport(reportData);
        } catch { /* best-effort */ }
      }
    }).catch(() => {});
  }, [config, hasGenerateTab]);

  // Load this report's pending approvals when switching to that tab
  useEffect(() => {
    if (activeTab !== "pending" || pendingLoaded) return;
    setPendingLoading(true);
    getPendingApprovalBillingReports()
      .then((data) => {
        setPendingReports(data.filter((r) => r.billingCategory === config.category));
        setPendingLoaded(true);
      })
      .catch(() => toast.error("Failed to load pending approvals"))
      .finally(() => setPendingLoading(false));
  }, [activeTab, pendingLoaded, config]);

  // Load the report list when switching to a tab that shows it. Waits for the user,
  // whose role decides whether the list covers both revenue reports.
  const userLoaded = !!currentUser;
  useEffect(() => {
    if (!showsReportList || historyLoaded || !userLoaded) return;
    setHistoryLoading(true);
    const billingCategory = canViewStatusTabs ? BOTH_REPORTS_CATEGORIES : config.category;
    listBillingReports({ billingCategory, limit: 100 })
      .then((res) => {
        setHistoryReports(res.data);
        setHistoryLoaded(true);
      })
      .catch(() => toast.error("Failed to load reports"))
      .finally(() => setHistoryLoading(false));
  }, [showsReportList, historyLoaded, userLoaded, canViewStatusTabs, config]);

  const handleGenerate = async () => {
    if (!month) {
      toast.error("Please select a billing month and year");
      return;
    }

    setLoading(true);
    setGeneratedMonth(null);
    setReport(null);
    setApprovalReport(null);
    setGenerateApprovals(null);

    try {
      const [reportData, existingApproval] = await Promise.all([
        config.fetchReport({ billingMonth: month }),
        config.fetchStatus({ billingMonth: month }),
      ]);
      setReport(reportData);
      setApprovalReport(existingApproval);
      setGeneratedMonth(month);
      if (reportData.rows.length === 0) toast.error("No generated reports found for this month");
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Failed to generate report");
    } finally {
      setLoading(false);
    }
  };

  const handleSubmitForApproval = async () => {
    if (!generatedMonth) return;
    setSubmitting(true);
    try {
      const record = await config.submit(generatedMonth);
      setApprovalReport(record);
      setHistoryLoaded(false); // force history to reload next time
      toast.success("Report submitted for approval");
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Failed to submit for approval");
    } finally {
      setSubmitting(false);
    }
  };

  // Merged so the submitter fields, which approval responses don't carry, are kept
  const handleApprovalStatusChange = (updated: BillingReport) => {
    setApprovalReport((prev) => ({ ...prev, ...updated }) as unknown as HRRevenueBillingReport);
    setHistoryLoaded(false);
  };

  // The submitter once the report is submitted; until then whoever is generating it
  const preparedByName = approvalReport?.submittedByName ?? currentUser?.name;
  const preparedByRole = approvalReport?.submittedByRole ?? currentUser?.role;

  return (
    <div className="max-w-7xl mx-auto px-4 py-8 space-y-6">
      {/* Page header */}
      <div>
        <h1 className="text-2xl font-bold text-gray-900 flex items-center gap-2">
          <BarChart3 size={22} className="text-blue-600" />
          {title ?? reportTitle}
        </h1>
        <p className="text-sm text-gray-500 mt-1">
          {title
            ? `Track ${BOTH_REPORTS_NAME} reports through approval.`
            : `Generate, submit, and track approvals for the ${reportName} report.`}
        </p>
      </div>

      {isOtherRolesReport && (
        <div className="rounded-lg border border-amber-200 bg-amber-50 px-4 py-3 text-sm text-amber-800">
          {reportTitle} is assigned to {hrOwnerStep?.label}.
        </div>
      )}

      {/* Tabs */}
      <div className="flex border-b border-gray-200">
        {([
          { key: "generate", label: "Generate Report", icon: Play },
          { key: "pending",  label: "Pending Approvals", icon: Clock },
          { key: "inProgress", label: "In Progress", icon: Hourglass },
          { key: "approved", label: "Approved", icon: CheckCircle },
          { key: "history",  label: "Approval History", icon: History },
        ] as { key: Tab; label: string; icon: React.ElementType }[]).filter(({ key }) => visibleTabs.includes(key)).map(({ key, label, icon: Icon }) => (
          <button
            key={key}
            onClick={() => setActiveTab(key)}
            className={`flex items-center gap-2 px-5 py-3 text-sm font-medium border-b-2 transition-colors -mb-px ${
              activeTab === key
                ? "border-blue-600 text-blue-600"
                : "border-transparent text-gray-500 hover:text-gray-700"
            }`}
          >
            <Icon size={15} />
            {label}
            {key === "pending" && pendingLoaded && pendingReports.length > 0 && (
              <span className="text-[11px] font-semibold px-1.5 py-0.5 rounded-full bg-indigo-100 text-indigo-700">
                {pendingReports.length}
              </span>
            )}
          </button>
        ))}
      </div>

      {/* ── Generate Report tab ── */}
      {activeTab === "generate" && (
        <div className="space-y-6">
          {/* Billing month */}
          <div className="bg-white rounded-xl border border-gray-200 shadow-sm p-6">
            <label htmlFor="revenue-report-month" className="block text-sm font-medium text-gray-700 mb-1">
              Billing Month &amp; Year
            </label>
            <input
              id="revenue-report-month"
              type="month"
              value={month}
              onChange={(e) => setMonth(e.target.value)}
              className="w-full sm:w-64 border border-gray-300 rounded-lg px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-blue-500"
            />
            {month && (
              <p className="text-xs text-gray-500 mt-2">
                {reportType === "VISA"
                  ? <>LEP and RVP: {fixedBillingWindowLabel(month)}</>
                  : <>ONB: {fixedBillingWindowLabel(month)} &nbsp;·&nbsp; HRM: each sub-division&apos;s payroll cycle for this month</>}
              </p>
            )}
            <div className="mt-4 flex justify-end">
              <button
                onClick={handleGenerate}
                disabled={loading}
                className="inline-flex items-center gap-2 px-5 py-2.5 bg-blue-600 text-white text-sm font-medium rounded-lg hover:bg-blue-700 disabled:opacity-50 transition-colors"
              >
                <Play size={14} className={loading ? "animate-pulse" : ""} />
                {loading ? "Generating..." : "Generate Report"}
              </button>
            </div>
          </div>

          {/* Report */}
          {report && (
            <div className="space-y-3">
              {/* Action buttons */}
              <div className="flex items-center justify-between gap-2 flex-wrap">
                <div className="flex items-center gap-2">
                  <button
                    onClick={async () => {
                      let approvals = generateApprovals;
                      if (!approvals && approvalReport?.id) {
                        try {
                          const res = await getBillingReportApprovals(approvalReport.id);
                          setGenerateApprovals(res.approvals);
                          approvals = res.approvals;
                        } catch { /* export without approvals */ }
                      }
                      exportHRRevenueExcelStyled(report!, approvals ?? [], reportType);
                    }}
                    className="inline-flex items-center gap-1.5 px-4 py-2 rounded-lg bg-emerald-600 text-white hover:bg-emerald-700 text-sm font-semibold transition-colors shadow-sm"
                  >
                    <Download size={14} /> Export Excel
                  </button>
                  <button
                    onClick={async () => {
                      let approvals = generateApprovals;
                      if (!approvals && approvalReport?.id) {
                        try {
                          const res = await getBillingReportApprovals(approvalReport.id);
                          setGenerateApprovals(res.approvals);
                          approvals = res.approvals;
                        } catch { /* export without approvals */ }
                      }
                      exportHRRevenuePDF(report!, approvals ?? [], reportType);
                    }}
                    className="inline-flex items-center gap-1.5 px-4 py-2 rounded-lg bg-rose-600 text-white hover:bg-rose-700 text-sm font-semibold transition-colors shadow-sm"
                  >
                    <Download size={14} /> Export PDF
                  </button>
                </div>

                {!approvalReport && generatedMonth && report.rows.length > 0 && (
                  <button
                    onClick={handleSubmitForApproval}
                    disabled={submitting}
                    className="inline-flex items-center gap-1.5 px-4 py-2 rounded-lg bg-blue-600 text-white hover:bg-blue-700 text-sm font-semibold transition-colors shadow-sm disabled:opacity-50"
                  >
                    <Send size={14} />
                    {submitting ? "Submitting..." : "Submit for Approval"}
                  </button>
                )}
              </div>

              {/* Invoice-style report card */}
              <div className="border border-gray-200 rounded-xl bg-white shadow-sm overflow-hidden">
                <div className="px-6 pt-5 pb-4 border-b border-gray-100 flex items-start justify-between gap-6">
                  <div className="space-y-1 text-xs">
                    {[
                      ["Report run date",    report.reportMeta.runDate],
                      ["Report run at time", report.reportMeta.runTime],
                      ["Report period",      report.reportMeta.reportPeriod],
                    ].map(([label, val]) => (
                      <div key={label} className="flex items-baseline gap-2">
                        <span className="font-semibold text-gray-700 w-36 shrink-0">{label}</span>
                        <span className="text-gray-400">:</span>
                        <span className="text-gray-800">{val}</span>
                      </div>
                    ))}
                  </div>
                  <div className="text-xs text-gray-500 text-right">
                    <p className="text-[11px] font-medium text-gray-400 uppercase tracking-wide">Month of Report Generation</p>
                    <p className="font-bold text-gray-800 mt-0.5">{report.reportMeta.reportPeriod}</p>
                  </div>
                </div>


                <RevenueReportTable report={report} type={reportType} />

                {/* Signature block */}
                <div className="px-6 py-5 border-t border-gray-100 bg-gray-50 text-xs text-gray-600">
                  <div className="space-y-1.5">
                    <p className="font-bold text-gray-800 text-[11px] uppercase tracking-wide">
                      Prepared by ({reportType === "VISA" ? "Visa" : "Salaries / HRM / Onboarding"})
                    </p>
                    <p>Designation : <span className="italic">{approverDesignation(preparedByRole) ?? "—"}</span></p>
                    <p>Name : <span className="font-medium text-gray-800">{preparedByName ?? "—"}</span></p>
                    <p className="pt-3 border-t border-gray-200 text-gray-400">Signature : …..................................</p>
                  </div>
                  <p className="mt-5 font-bold text-gray-800 text-[11px] uppercase tracking-wide">
                    {HANDED_OVER_LABEL} <span className="font-normal text-gray-400 normal-case tracking-normal">…..................................</span>
                  </p>
                  <div className="mt-5 space-y-1.5">
                    <p className="font-bold text-gray-800 text-[11px] uppercase tracking-wide">{FINANCE_ACCEPTED_HEADING}</p>
                    <p>Name : <span className="text-gray-400">…..................................</span></p>
                    <p className="pt-3 border-t border-gray-200 text-gray-400">Signature : …..................................</p>
                  </div>
                </div>
              </div>

              {/* Live approval section for this period's report */}
              {approvalReport && (
                <BillingApprovalSection
                  report={approvalReport as unknown as BillingReport}
                  currentUser={currentUser}
                  onStatusChange={handleApprovalStatusChange}
                />
              )}
            </div>
          )}

          {/* If no report was generated yet but an approval record exists (page reload) */}
          {!report && approvalReport && (
            <BillingApprovalSection
              report={approvalReport as unknown as BillingReport}
              currentUser={currentUser}
              onStatusChange={handleApprovalStatusChange}
            />
          )}
        </div>
      )}

      {/* ── Pending Approvals tab ── */}
      {activeTab === "pending" && (
        <div className="space-y-4">
          <div className="flex items-center justify-between">
            <p className="text-sm text-gray-500">{reportName} reports pending your approval.</p>
            <button
              onClick={() => setPendingLoaded(false)}
              className="text-xs text-blue-600 hover:underline"
            >
              Refresh
            </button>
          </div>

          {pendingLoading ? (
            <div className="bg-white rounded-xl shadow p-8 text-center text-gray-500">Loading...</div>
          ) : pendingReports.length === 0 ? (
            <div className="bg-white rounded-xl shadow p-12 text-center">
              <div className="flex flex-col items-center gap-3">
                <div className="w-12 h-12 rounded-full bg-gray-100 flex items-center justify-center">
                  <Clock size={22} className="text-gray-400" />
                </div>
                <p className="text-gray-600 font-medium">No pending approvals</p>
                <p className="text-sm text-gray-400">No {reportName} reports are awaiting your approval right now.</p>
              </div>
            </div>
          ) : (
            <div className="bg-white rounded-xl shadow overflow-hidden">
              <table className="w-full text-sm">
                <thead>
                  <tr className="border-b border-gray-200 bg-gray-50 text-left text-xs font-semibold text-gray-500 uppercase tracking-wide">
                    <th className="px-6 py-3">Billing Period</th>
                    <th className="px-6 py-3 text-center">Employees</th>
                    <th className="px-6 py-3 text-center">Status</th>
                    <th className="px-6 py-3 text-right">Actions</th>
                  </tr>
                </thead>
                <tbody>
                  {pendingReports.map((pr) => {
                    const isExpanded = reviewingReportId === pr.id;
                    return (
                      <React.Fragment key={pr.id}>
                        <tr className={`border-t border-gray-100 transition-colors ${isExpanded ? "bg-blue-50" : "hover:bg-gray-50"}`}>
                          <td className="px-6 py-4">
                            <div className="flex items-center gap-2">
                              <FileText size={15} className="text-blue-500 flex-shrink-0" />
                              <div>
                                <p className="font-medium text-gray-900">{pr.billingPeriod?.billingMonth ?? "—"}</p>
                                <p className="text-xs text-gray-400">
                                  {pr.billingPeriod?.startDate ? formatDateShort(pr.billingPeriod.startDate) : "—"}
                                  {" – "}
                                  {pr.billingPeriod?.endDate ? formatDateShort(pr.billingPeriod.endDate) : "—"}
                                </p>
                              </div>
                            </div>
                          </td>
                          <td className="px-6 py-4 text-center text-gray-600">{pr.employeeCount}</td>
                          <td className="px-6 py-4 text-center">
                            <span className={`inline-block px-2 py-0.5 rounded-full text-xs font-semibold ${STATUS_STYLES_PENDING[pr.status] ?? "bg-gray-100 text-gray-500"}`}>
                              {pr.status.replace("_", " ")}
                            </span>
                          </td>
                          <td className="px-6 py-4 text-right">
                            <button
                              onClick={() => {
                                if (isExpanded) {
                                  setReviewingReportId(null);
                                  setReviewReportData(null);
                                  setReviewSubTab("approval");
                                } else {
                                  setReviewingReportId(pr.id);
                                  setReviewReportData(null);
                                  setReviewSubTab("approval");
                                }
                              }}
                              className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-medium transition-colors ${
                                isExpanded
                                  ? "bg-blue-100 text-blue-700 hover:bg-blue-200"
                                  : "bg-gray-100 text-gray-600 hover:bg-gray-200"
                              }`}
                            >
                              {isExpanded ? <ChevronUp size={13} /> : <Eye size={13} />}
                              {isExpanded ? "Close" : "Review"}
                            </button>
                          </td>
                        </tr>
                        {isExpanded && (
                          <tr>
                            <td colSpan={4} className="px-0 pb-6 bg-blue-50 border-t border-blue-100">
                              {/* Sub-tabs */}
                              <div className="flex border-b border-blue-200 px-6 pt-3">
                                {([
                                  { key: "approval" as const, label: "Approval Flow", icon: CheckCircle },
                                  { key: "report" as const, label: "Report", icon: FileText },
                                ]).map(({ key, label, icon: Icon }) => (
                                  <button
                                    key={key}
                                    onClick={async () => {
                                      setReviewSubTab(key);
                                      if (key === "report" && !reviewReportData) {
                                        setReviewReportLoading(true);
                                        try {
                                          const data = await config.fetchReport({ billingPeriodId: pr.billingPeriodId });
                                          setReviewReportData(data);
                                        } catch {
                                          toast.error("Failed to load report");
                                        } finally {
                                          setReviewReportLoading(false);
                                        }
                                      }
                                    }}
                                    className={`flex items-center gap-1.5 px-4 py-2 text-xs font-medium border-b-2 transition-colors -mb-px ${
                                      reviewSubTab === key
                                        ? "border-blue-600 text-blue-700"
                                        : "border-transparent text-gray-500 hover:text-gray-700"
                                    }`}
                                  >
                                    <Icon size={13} />
                                    {label}
                                  </button>
                                ))}
                              </div>

                              <div className="px-6 pt-4">
                                {reviewSubTab === "approval" && (
                                  <BillingApprovalSection
                                    report={pr}
                                    currentUser={currentUser}
                                    onStatusChange={(updated) => {
                                      setPendingReports((prev) =>
                                        prev.map((r) => (r.id === updated.id ? { ...r, ...updated } : r))
                                      );
                                      setHistoryLoaded(false);
                                    }}
                                  />
                                )}

                                {reviewSubTab === "report" && (
                                  reviewReportLoading ? (
                                    <div className="py-8 text-center text-sm text-gray-400">Loading report…</div>
                                  ) : !reviewReportData ? (
                                    <div className="py-8 text-center text-sm text-gray-400">No report data available.</div>
                                  ) : (
                                    <div className="border border-gray-200 rounded-xl bg-white shadow-sm overflow-hidden">
                                      <div className="px-6 pt-5 pb-4 border-b border-gray-100 flex items-start justify-between gap-6">
                                        <div className="space-y-1 text-xs">
                                          {[
                                            ["Report run date",    reviewReportData.reportMeta.runDate],
                                            ["Report run at time", reviewReportData.reportMeta.runTime],
                                            ["Report period",      reviewReportData.reportMeta.reportPeriod],
                                          ].map(([label, val]) => (
                                            <div key={label} className="flex items-baseline gap-2">
                                              <span className="font-semibold text-gray-700 w-36 shrink-0">{label}</span>
                                              <span className="text-gray-400">:</span>
                                              <span className="text-gray-800">{val}</span>
                                            </div>
                                          ))}
                                        </div>
                                        <div className="text-xs text-gray-500 text-right">
                                          <p className="text-[11px] font-medium text-gray-400 uppercase tracking-wide">Month of Report Generation</p>
                                          <p className="font-bold text-gray-800 mt-0.5">{reviewReportData.reportMeta.reportPeriod}</p>
                                        </div>
                                      </div>


                                      <RevenueReportTable report={reviewReportData} type={reportType} />
                                    </div>
                                  )
                                )}
                              </div>
                            </td>
                          </tr>
                        )}
                      </React.Fragment>
                    );
                  })}
                </tbody>
              </table>
            </div>
          )}
        </div>
      )}

      {/* ── In Progress, Approved and Approval History tabs ── */}
      {reportListView && (
        <div key={activeTab} className="space-y-4">
          <div className="flex items-center justify-between">
            <p className="text-sm text-gray-500">
              {reportListView.description(listedReportName)}
            </p>
            <button
              onClick={() => { setHistoryLoaded(false); }}
              className="text-xs text-blue-600 hover:underline"
            >
              Refresh
            </button>
          </div>

          {historyLoading ? (
            <div className="flex items-center justify-center py-16 text-gray-400 text-sm">
              Loading reports…
            </div>
          ) : listedReports.length === 0 ? (
            <div className="flex items-center justify-center py-16 text-gray-400 text-sm">
              {reportListView.empty(listedReportName)}
            </div>
          ) : (
            <div className="space-y-3">
              {listedReports.map((r) => (
                <ApprovalHistoryRow
                  key={r.id}
                  report={r}
                  type={r.billingCategory === REVENUE_REPORT_CONFIG.VISA.category ? "VISA" : "HR"}
                  showReportName={isStatusTab}
                />
              ))}
            </div>
          )}
        </div>
      )}
    </div>
  );
}
