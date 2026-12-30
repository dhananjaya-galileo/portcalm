"use client";

import React, { useState, useMemo } from "react";
// import { extractLobNumber } from "@/utils/lob-code";
import {
  Users,
  MapPin,
  Clock,
  CheckCircle,
  XCircle,
  ChevronDown,
  ChevronUp,
  Briefcase,
  Hash,
  Building,
  Target,
} from "lucide-react";
import { SubDivision } from "@/types/division-data";
import { formatSubdivisionLocations } from "@/utils/subdivision-location";

interface SubDivisionsTabProps {
  subDivisions: SubDivision[];
}

const PAGE_SIZE_OPTIONS = [5, 10, 20];
const DEFAULT_PAGE_SIZE = 10;

function formatShiftTime(shiftTime: string | string[] | undefined): string {
  if (!shiftTime) return "—";
  if (Array.isArray(shiftTime))
    return shiftTime.length ? shiftTime.join(", ") : "—";
  return shiftTime;
}

const renderUser = (user: unknown): string => {
  if (!user) return "—";
  if (typeof user === "string") return user;
  if (typeof user === "object" && user !== null && "name" in user)
    return (
      (user as { name?: string }).name ??
      (user as { email?: string }).email ??
      "—"
    );
  return "—";
};

export default function SubDivisionsTab({
  subDivisions,
}: SubDivisionsTabProps) {
  const [pageSize, setPageSize] = useState(DEFAULT_PAGE_SIZE);
  const [currentPage, setCurrentPage] = useState(1);
  const [expandedId, setExpandedId] = useState<string | null>(null);

  const total = subDivisions.length;
  const totalPages = Math.max(1, Math.ceil(total / pageSize));
  const start = (currentPage - 1) * pageSize;
  const paginated = useMemo(
    () => subDivisions.slice(start, start + pageSize),
    [subDivisions, start, pageSize]
  );

  const formatDate = (dateString: string) =>
    new Date(dateString).toLocaleDateString("en-US", {
      year: "numeric",
      month: "short",
      day: "numeric",
    });

  if (subDivisions.length === 0) {
    return (
      <div className="text-center py-12">
        <Briefcase className="h-14 w-14 text-gray-300 mx-auto mb-4" />
        <h3 className="text-lg font-medium text-gray-900 mb-2">
          No Sub-divisions Found
        </h3>
        <p className="text-gray-500 max-w-md mx-auto">
          This division does not contain any lines of business. Sub-divisions
          can be added to organize specific business units.
        </p>
      </div>
    );
  }

  return (
    <div className="space-y-4">
      {/* Header + summary */}
      <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between border-b border-gray-200 pb-4">
        <div>
          <h2 className="text-lg font-semibold text-gray-900">
            Lines of Business
          </h2>
          <p className="text-sm text-gray-600 mt-0.5">
            {total} business unit{total !== 1 ? "s" : ""} ·{" "}
            {subDivisions.filter((sd) => sd.isActive).length} active
          </p>
        </div>
        <div className="flex items-center gap-3">
          <label className="text-sm text-gray-600">Rows per page</label>
          <select
            value={pageSize}
            onChange={(e) => {
              setPageSize(Number(e.target.value));
              setCurrentPage(1);
            }}
            className="rounded-lg border border-gray-300 bg-white px-3 py-1.5 text-sm text-gray-700 focus:ring-2 focus:ring-blue-500 focus:border-blue-500"
          >
            {PAGE_SIZE_OPTIONS.map((n) => (
              <option key={n} value={n}>
                {n}
              </option>
            ))}
          </select>
        </div>
      </div>

      {/* Scrollable table container - prevents layout break with many rows */}
      <div className="border border-gray-200 rounded-lg overflow-hidden">
        <div className="overflow-x-auto overflow-y-auto max-h-[min(70vh,600px)]">
          <table className="w-full text-sm">
            <thead className="sticky top-0 z-10 bg-gray-50 border-b border-gray-200">
              <tr>
                <th className="px-4 py-3 text-left font-semibold text-gray-700 uppercase tracking-wider w-10" />
                <th className="px-4 py-3 text-left font-semibold text-gray-700 uppercase tracking-wider">
                  LOB / Code
                </th>
                <th className="px-4 py-3 text-left font-semibold text-gray-700 uppercase tracking-wider">
                  Location
                </th>
                <th className="px-4 py-3 text-left font-semibold text-gray-700 uppercase tracking-wider">
                  Shift
                </th>
                <th className="px-4 py-3 text-left font-semibold text-gray-700 uppercase tracking-wider">
                  Status
                </th>
                <th className="px-4 py-3 text-left font-semibold text-gray-700 uppercase tracking-wider">
                  HR Assignments
                </th>
              </tr>
            </thead>
            <tbody className="divide-y divide-gray-100 bg-white">
              {paginated.map((subDiv) => {
                const isExpanded = expandedId === subDiv.id;
                const shiftDisplay = formatShiftTime(
                  (subDiv as SubDivision & { shiftTime?: string | string[] })
                    .shiftTime
                );
                return (
                  <React.Fragment key={subDiv.id}>
                    <tr
                      className="hover:bg-gray-50 transition-colors"
                      onClick={() =>
                        setExpandedId(isExpanded ? null : subDiv.id)
                      }
                    >
                      <td className="px-4 py-2.5 text-gray-400">
                        {isExpanded ? (
                          <ChevronUp className="h-4 w-4" />
                        ) : (
                          <ChevronDown className="h-4 w-4" />
                        )}
                      </td>
                      <td className="px-4 py-2.5">
                        <div className="flex items-center gap-2">
                          <div className="h-8 w-8 rounded-lg bg-gray-100 flex items-center justify-center flex-shrink-0">
                            <Target className="h-4 w-4 text-gray-600" />
                          </div>
                          <div>
                            <div className="font-medium text-gray-900">
                              {subDiv.lobName}
                            </div>
                            <div className="flex items-center gap-1.5 text-gray-500 font-mono text-xs">
                              <Hash className="h-3 w-3" />
                              {subDiv.lobCode}
                            </div>
                          </div>
                        </div>
                      </td>
                      <td className="px-4 py-2.5 text-gray-700">
                        <span className="flex items-center gap-1.5">
                          <MapPin className="h-3.5 w-3.5 text-gray-400 shrink-0" />
                          {formatSubdivisionLocations(subDiv.location)}
                        </span>
                      </td>
                      <td className="px-4 py-2.5 text-gray-700">
                        <span className="flex items-center gap-1.5">
                          <Clock className="h-3.5 w-3.5 text-gray-400 shrink-0" />
                          {shiftDisplay}
                        </span>
                      </td>
                      <td className="px-4 py-2.5">
                        <span
                          className={`inline-flex items-center gap-1 px-2 py-0.5 rounded text-xs font-medium ${
                            subDiv.isActive
                              ? "bg-green-50 text-green-700 border border-green-200"
                              : "bg-gray-50 text-gray-600 border border-gray-200"
                          }`}
                        >
                          {subDiv.isActive ? (
                            <CheckCircle className="h-3 w-3" />
                          ) : (
                            <XCircle className="h-3 w-3" />
                          )}
                          {subDiv.isActive ? "Active" : "Inactive"}
                        </span>
                      </td>
                      <td className="px-4 py-2.5">
                        <div className="flex flex-wrap gap-x-2 gap-y-0.5 text-xs text-gray-600 max-w-[280px]">
                          <span title="HRBP">{renderUser(subDiv.hrbp)}</span>
                          <span className="text-gray-300">·</span>
                          <span title="HRBP Head">
                            {renderUser(subDiv.hrbpHead)}
                          </span>
                          <span className="text-gray-300">·</span>
                          <span title="Div Head">
                            {renderUser(subDiv.divisionHead)}
                          </span>
                          <span className="text-gray-300">·</span>
                          <span title="Div ER">
                            {renderUser(subDiv.divisionEr)}
                          </span>
                        </div>
                      </td>
                    </tr>
                    {isExpanded && (
                      <tr className="bg-gray-50/80">
                        <td colSpan={6} className="px-4 py-4">
                          <ExpandedRow
                            subDiv={subDiv}
                            formatDate={formatDate}
                          />
                        </td>
                      </tr>
                    )}
                  </React.Fragment>
                );
              })}
            </tbody>
          </table>
        </div>

        {/* Pagination */}
        {totalPages > 1 && (
          <div className="border-t border-gray-200 bg-gray-50 px-4 py-3 flex flex-wrap items-center justify-between gap-2">
            <span className="text-sm text-gray-600">
              Showing {start + 1}–{Math.min(start + pageSize, total)} of {total}
            </span>
            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={() => setCurrentPage((p) => Math.max(1, p - 1))}
                disabled={currentPage === 1}
                className="px-3 py-1.5 rounded-lg border border-gray-300 bg-white text-sm font-medium text-gray-700 hover:bg-gray-50 disabled:opacity-50 disabled:cursor-not-allowed"
              >
                Previous
              </button>
              <span className="text-sm text-gray-600 px-2">
                Page {currentPage} of {totalPages}
              </span>
              <button
                type="button"
                onClick={() =>
                  setCurrentPage((p) => Math.min(totalPages, p + 1))
                }
                disabled={currentPage === totalPages}
                className="px-3 py-1.5 rounded-lg border border-gray-300 bg-white text-sm font-medium text-gray-700 hover:bg-gray-50 disabled:opacity-50 disabled:cursor-not-allowed"
              >
                Next
              </button>
            </div>
          </div>
        )}
      </div>
    </div>
  );
}

function ExpandedRow({
  subDiv,
  formatDate,
}: {
  subDiv: SubDivision;
  formatDate: (s: string) => string;
}) {
  return (
    <div className="grid grid-cols-1 md:grid-cols-2 gap-6 text-sm">
      <div>
        <div className="flex items-center gap-2 mb-3">
          <Building className="h-4 w-4 text-gray-500" />
          <span className="font-medium text-gray-700">Details</span>
        </div>
        <div className="space-y-2 text-gray-600">
          <div>
            Division ID:{" "}
            <span className="font-mono text-gray-800">
              {subDiv.divisionId.substring(0, 8)}…
            </span>
          </div>
          <div>Created: {formatDate(subDiv.createdAt)}</div>
          <div>Updated: {formatDate(subDiv.updatedAt)}</div>
        </div>
      </div>
      <div>
        <div className="flex items-center gap-2 mb-3">
          <Users className="h-4 w-4 text-gray-500" />
          <span className="font-medium text-gray-700">HR Assignments</span>
        </div>
        <div className="space-y-2">
          <HRRow label="HRBP" value={renderUser(subDiv.hrbp)} />
          <HRRow label="HRBP Head" value={renderUser(subDiv.hrbpHead)} />
          <HRRow
            label="Division Head"
            value={renderUser(subDiv.divisionHead)}
          />
          <HRRow label="Division ER" value={renderUser(subDiv.divisionEr)} />
        </div>
      </div>
    </div>
  );
}

function HRRow({ label, value }: { label: string; value: string }) {
  return (
    <div className="flex items-center justify-between py-1.5 px-3 rounded-lg bg-white border border-gray-100">
      <span className="text-gray-500">{label}</span>
      <span className="font-medium text-gray-900 truncate max-w-[180px]">
        {value}
      </span>
    </div>
  );
}
