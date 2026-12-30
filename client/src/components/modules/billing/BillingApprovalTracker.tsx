"use client";

import { Fragment, useEffect, useState } from "react";
import { ChevronDown, ChevronLeft, ChevronRight } from "lucide-react";
import {
  getBillingApprovalTracker,
  type BillingSignOffState,
  type BillingTrackerCategory,
  type BillingTrackerDivision,
  type BillingTrackerResult,
  type BillingTrackerStatus,
  type BillingTrackerSubdivision,
} from "@/api/super-admin";
import { approverDesignation } from "@/utils/billingApprover";
import { formatDateShort } from "@/utils/date-format";

const PAGE_SIZE = 10;
const EMPTY_RESULT: BillingTrackerResult = {
  data: [],
  divisionCodes: [],
  pagination: { page: 1, limit: PAGE_SIZE, total: 0, totalPages: 0 },
};

// Each report type has one final sign-off: General Manager – HR for ONB/HRM, GM for LEP/RVP.
const GM_HR_CATEGORIES: BillingTrackerCategory[] = ["ONB", "HRM"];
const OPS_CATEGORIES: BillingTrackerCategory[] = ["LEP", "RVP"];
const ALL_CATEGORIES: BillingTrackerCategory[] = [...OPS_CATEGORIES, ...GM_HR_CATEGORIES];

const STATE_STYLES: Record<BillingSignOffState, { icon: string; className: string; label: string }> = {
  SIGNED_OFF: { icon: "✓", className: "bg-green-100 text-green-800", label: "Signed off" },
  PENDING: { icon: "○", className: "bg-amber-100 text-amber-800", label: "Pending" },
  REJECTED: { icon: "✕", className: "bg-red-100 text-red-800", label: "Rejected" },
  NOT_APPLICABLE: { icon: "–", className: "bg-gray-100 text-gray-500", label: "Not applicable" },
};

const STATUS_STYLES: Record<BillingTrackerStatus, { label: string; className: string }> = {
  SUBMITTED: { label: "Submitted", className: "bg-blue-50 text-blue-700" },
  IN_PROGRESS: { label: "In Progress", className: "bg-amber-100 text-amber-800" },
  APPROVED: { label: "Approved", className: "bg-green-100 text-green-800" },
  REJECTED: { label: "Rejected", className: "bg-red-100 text-red-800" },
};

const SELECT_CLASS = "w-full h-[38px] rounded-lg border border-gray-300 bg-white px-2 text-sm text-gray-800";

function Pill({ className, children }: { className: string; children: React.ReactNode }) {
  return <span className={`inline-block whitespace-nowrap px-2 py-0.5 rounded-full text-xs font-semibold ${className}`}>{children}</span>;
}

function StatusPill({ status }: { status: BillingTrackerStatus | null }) {
  if (!status) return <Pill className="bg-gray-100 text-gray-500">–</Pill>;
  return <Pill className={STATUS_STYLES[status].className}>{STATUS_STYLES[status].label}</Pill>;
}

function SignOffChip({ category, state, title }: { category: string; state: BillingSignOffState; title: string }) {
  const style = STATE_STYLES[state];
  return (
    <span title={title} className={`inline-block whitespace-nowrap px-1.5 py-0.5 rounded text-xs font-semibold ${style.className}`}>
      {category} {style.icon}
    </span>
  );
}

type SubdivisionSignOff = BillingTrackerSubdivision["signOffs"][BillingTrackerCategory];

function actedBy(signOff: NonNullable<SubdivisionSignOff>) {
  const approver = [signOff.approverName, approverDesignation(signOff.approverRole)].filter(Boolean).join(" – ");
  const date = signOff.approvedAt ? ` on ${formatDateShort(signOff.approvedAt)}` : "";
  return `${approver ? ` by ${approver}` : ""}${date}`;
}

function subdivisionChipTitle(category: string, signOff: SubdivisionSignOff) {
  if (!signOff) return `${category}: ${STATE_STYLES.NOT_APPLICABLE.label}`;
  if (signOff.state === "SIGNED_OFF") return `${category}: signed off${actedBy(signOff)}`;
  if (signOff.state === "REJECTED") return `${category}: rejected${actedBy(signOff)}`;
  return `${category}: ${STATE_STYLES[signOff.state].label}`;
}

// The approver is only named when a single sub-division sits behind the chip; otherwise the expanded rows name each one.
function divisionChipTitle(division: BillingTrackerDivision, category: BillingTrackerCategory) {
  const { state, signedCount, rejectedCount, totalCount } = division.signOffs[category];
  if (totalCount === 1) {
    const only = division.subdivisions.find((s) => s.signOffs[category]);
    return subdivisionChipTitle(category, only?.signOffs[category]);
  }
  if (rejectedCount > 0) return `${category}: ${rejectedCount} of ${totalCount} sub-divisions rejected`;
  if (totalCount > 1) return `${category}: ${signedCount} of ${totalCount} sub-divisions signed off`;
  return `${category}: ${STATE_STYLES[state].label}`;
}

export default function BillingApprovalTracker({ billingMonth }: { billingMonth: string }) {
  const [result, setResult] = useState<BillingTrackerResult>(EMPTY_RESULT);
  const [loadedKey, setLoadedKey] = useState<string | null>(null);
  const [error, setError] = useState("");

  const [category, setCategory] = useState<"" | BillingTrackerCategory>("");
  const [divisionCode, setDivisionCode] = useState("");
  const [signOffState, setSignOffState] = useState<"" | Exclude<BillingSignOffState, "NOT_APPLICABLE">>("");
  const [finalStatus, setFinalStatus] = useState<"" | BillingTrackerDivision["finalStatus"]>("");
  const [page, setPage] = useState(1);
  const [expanded, setExpanded] = useState<Set<string>>(new Set());

  const requestKey = [billingMonth, page, category, divisionCode, signOffState, finalStatus].join(":");
  const loading = loadedKey !== requestKey;

  useEffect(() => {
    let stale = false;
    getBillingApprovalTracker({
      billingMonth,
      page,
      limit: PAGE_SIZE,
      billingCategory: category || undefined,
      divisionCode: divisionCode || undefined,
      signOffState: signOffState || undefined,
      finalStatus: finalStatus || undefined,
    })
      .then((data) => {
        if (stale) return;
        setResult(data);
        setError("");
        setLoadedKey(requestKey);
      })
      .catch((err) => {
        if (stale) return;
        setResult((prev) => ({ ...EMPTY_RESULT, divisionCodes: prev.divisionCodes }));
        setError(err instanceof Error ? err.message : "Failed to load approval tracker");
        setLoadedKey(requestKey);
      });
    return () => {
      stale = true;
    };
  }, [billingMonth, page, category, divisionCode, signOffState, finalStatus, requestKey]);

  const applyFilter = <T,>(setFilter: (value: T) => void, value: T) => {
    setFilter(value);
    setPage(1);
  };

  const visibleCategories = (categories: BillingTrackerCategory[]) => (category ? categories.filter((c) => c === category) : categories);

  const { data: pageRows, divisionCodes, pagination } = result;

  const resetFilters = () => {
    setCategory("");
    setDivisionCode("");
    setSignOffState("");
    setFinalStatus("");
    setPage(1);
  };

  const toggleExpanded = (code: string) =>
    setExpanded((prev) => {
      const next = new Set(prev);
      if (!next.delete(code)) next.add(code);
      return next;
    });

  return (
    <>
      <div className="grid grid-cols-2 md:grid-cols-5 gap-3 items-end mb-3">
        <div>
          <label htmlFor="tracker-type" className="block text-xs font-medium text-gray-600 mb-1">Report type</label>
          <select id="tracker-type" className={SELECT_CLASS} value={category} onChange={(e) => applyFilter(setCategory, e.target.value as typeof category)}>
            <option value="">All types</option>
            {ALL_CATEGORIES.map((c) => <option key={c} value={c}>{c}</option>)}
          </select>
        </div>
        <div>
          <label htmlFor="tracker-division" className="block text-xs font-medium text-gray-600 mb-1">Division</label>
          <select id="tracker-division" className={SELECT_CLASS} value={divisionCode} onChange={(e) => applyFilter(setDivisionCode, e.target.value)}>
            <option value="">All divisions</option>
            {divisionCodes.map((code) => <option key={code} value={code}>{code}</option>)}
          </select>
        </div>
        <div>
          <label htmlFor="tracker-sign-off" className="block text-xs font-medium text-gray-600 mb-1">Sign-off status</label>
          <select id="tracker-sign-off" className={SELECT_CLASS} value={signOffState} onChange={(e) => applyFilter(setSignOffState, e.target.value as typeof signOffState)}>
            <option value="">Any</option>
            <option value="SIGNED_OFF">Signed off</option>
            <option value="PENDING">Pending</option>
            <option value="REJECTED">Rejected</option>
          </select>
        </div>
        <div>
          <label htmlFor="tracker-final" className="block text-xs font-medium text-gray-600 mb-1">Final status</label>
          <select id="tracker-final" className={SELECT_CLASS} value={finalStatus} onChange={(e) => applyFilter(setFinalStatus, e.target.value as typeof finalStatus)}>
            <option value="">Any</option>
            <option value="APPROVED">Approved</option>
            <option value="NOT_APPROVED">Not approved</option>
          </select>
        </div>
        <button onClick={resetFilters} className="h-[38px] rounded-lg border border-gray-300 text-sm font-medium text-gray-700 hover:bg-gray-50">
          Reset
        </button>
      </div>

      <p className="text-xs text-gray-500 mb-3">
        Report types: LEP, RVP, ONB, HRM &nbsp; ✓ Signed off &nbsp; ○ Pending &nbsp; ✕ Rejected &nbsp; – Not applicable
      </p>

      <div className={`overflow-x-auto transition-opacity ${loading ? "opacity-60" : ""}`} aria-busy={loading}>
        <table className="w-full text-sm">
          <thead>
            <tr className="text-left text-xs font-semibold text-gray-400 uppercase tracking-wide border-b border-gray-100">
              <th className="pb-2 pr-3">Division</th>
              <th className="pb-2 pr-3">Report Generated</th>
              <th className="pb-2 pr-3">Status</th>
              <th className="pb-2 pr-3">GM – HR Sign-off</th>
              <th className="pb-2 pr-3">Ops Sign-off</th>
              <th className="pb-2">Final Status</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-gray-50">
            {pageRows.length === 0 && (
              <tr>
                <td colSpan={6} className={`py-10 text-center ${error && !loading ? "text-red-600" : "text-gray-400"}`}>
                  {loading ? "Loading approval tracker..." : error || "No divisions match these filters."}
                </td>
              </tr>
            )}
            {pageRows.map((row) => {
              const isExpandable = row.subdivisions.length > 0;
              const isExpanded = isExpandable && expanded.has(row.divisionCode);
              return (
                <Fragment key={row.divisionCode}>
                  <tr>
                    <td className="py-3 pr-3 font-semibold text-gray-800" title={row.companyName ?? undefined}>
                      {isExpandable ? (
                        <button
                          onClick={() => toggleExpanded(row.divisionCode)}
                          aria-expanded={isExpanded}
                          aria-label={`${isExpanded ? "Hide" : "Show"} sub-divisions of ${row.divisionCode}`}
                          className="inline-flex items-center gap-1 hover:text-blue-700"
                        >
                          <ChevronDown size={14} className={`transition-transform ${isExpanded ? "" : "-rotate-90"}`} />
                          {row.divisionCode}
                        </button>
                      ) : (
                        row.divisionCode
                      )}
                    </td>
                    <td className="py-3 pr-3">
                      {row.reportGenerated
                        ? <Pill className="bg-green-100 text-green-800">Generated</Pill>
                        : <Pill className="bg-red-100 text-red-800">Not generated</Pill>}
                    </td>
                    <td className="py-3 pr-3"><StatusPill status={row.status} /></td>
                    {[GM_HR_CATEGORIES, OPS_CATEGORIES].map((categories) => (
                      <td key={categories[0]} className="py-3 pr-3">
                        <div className="flex flex-wrap gap-1">
                          {visibleCategories(categories).map((c) => (
                            <SignOffChip key={c} category={c} state={row.signOffs[c].state} title={divisionChipTitle(row, c)} />
                          ))}
                        </div>
                      </td>
                    ))}
                    <td className="py-3">
                      {row.finalStatus === "APPROVED"
                        ? <Pill className="bg-green-100 text-green-800">Approved</Pill>
                        : <Pill className="bg-red-100 text-red-800">Not approved</Pill>}
                    </td>
                  </tr>
                  {isExpanded && row.subdivisions.map((sub) => (
                    <tr key={sub.subdivisionCode} className="bg-gray-50">
                      <td className="py-2 pr-3 pl-5 text-xs text-gray-600">
                        Sub-division {sub.subdivisionCode || "—"}
                        {sub.subdivisionName && <span className="block text-gray-500">{sub.subdivisionName}</span>}
                        {ALL_CATEGORIES.map((c) => {
                          const signOff = sub.signOffs[c];
                          if (signOff?.state !== "REJECTED") return null;
                          return (
                            <p key={c} className="mt-1 text-red-700 break-words">
                              <span className="font-semibold">{c} rejected</span>{actedBy(signOff)}
                              {signOff.rejectionReason && <span className="block text-red-600">Reason: {signOff.rejectionReason}</span>}
                            </p>
                          );
                        })}
                      </td>
                      <td className="py-2 pr-3">
                        {sub.reportGenerated
                          ? <Pill className="bg-green-100 text-green-800">Generated</Pill>
                          : <Pill className="bg-red-100 text-red-800">Not generated</Pill>}
                      </td>
                      <td className="py-2 pr-3"><StatusPill status={sub.status} /></td>
                      {[GM_HR_CATEGORIES, OPS_CATEGORIES].map((categories) => (
                        <td key={categories[0]} className="py-2 pr-3">
                          <div className="flex flex-wrap gap-1">
                            {visibleCategories(categories).map((c) => (
                              <SignOffChip
                                key={c}
                                category={c}
                                state={sub.signOffs[c]?.state ?? "NOT_APPLICABLE"}
                                title={subdivisionChipTitle(c, sub.signOffs[c])}
                              />
                            ))}
                          </div>
                        </td>
                      ))}
                      <td />
                    </tr>
                  ))}
                </Fragment>
              );
            })}
          </tbody>
        </table>
      </div>

      <div className="mt-4 pt-4 border-t border-gray-100 flex items-center justify-between text-sm text-gray-600">
        <span>
          {pagination.total === 0
            ? "Showing 0 divisions"
            : `Showing ${(pagination.page - 1) * pagination.limit + 1}–${Math.min(pagination.page * pagination.limit, pagination.total)} of ${pagination.total} divisions`}
        </span>
        {pagination.totalPages > 1 && (
          <div className="flex items-center gap-1">
            <button
              onClick={() => setPage(pagination.page - 1)}
              disabled={loading || pagination.page === 1}
              aria-label="Previous page"
              className="p-1.5 rounded-lg hover:bg-gray-100 disabled:opacity-40 disabled:cursor-not-allowed"
            >
              <ChevronLeft size={16} />
            </button>
            <span className="px-2">Page {pagination.page} of {pagination.totalPages}</span>
            <button
              onClick={() => setPage(pagination.page + 1)}
              disabled={loading || pagination.page === pagination.totalPages}
              aria-label="Next page"
              className="p-1.5 rounded-lg hover:bg-gray-100 disabled:opacity-40 disabled:cursor-not-allowed"
            >
              <ChevronRight size={16} />
            </button>
          </div>
        )}
      </div>
    </>
  );
}
