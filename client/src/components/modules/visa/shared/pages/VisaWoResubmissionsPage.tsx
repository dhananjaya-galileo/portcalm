"use client";

import React, { useCallback, useEffect, useState } from "react";
import { CheckCircle2, Clock, Loader2, RefreshCw, Search, User, X, XCircle } from "lucide-react";
import { toast } from "sonner";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";
import PaginationComponent from "@/components/modules/division-head/ui/PaginationComponent";
import { getPcecApprovals, reviewWorkOrderResubmission, type PcecApprovalRecord } from "@/api/division-er";
import { WoResubmissionTab } from "../ui/WoResubmissionTab";

type WoTab = "PENDING" | "APPROVED" | "REJECTED" | "RESUBMISSION";

export default function VisaWoResubmissionsPage({
  readOnly = false,
}: {
  readOnly?: boolean;
}) {
  const [activeTab, setActiveTab] = useState<WoTab>("RESUBMISSION");
  const [records, setRecords] = useState<PcecApprovalRecord[]>([]);
  const [loading, setLoading] = useState(false);
  const [search, setSearch] = useState("");
  const [page, setPage] = useState(1);
  const [limit, setLimit] = useState(10);
  const [total, setTotal] = useState(0);
  const [counts, setCounts] = useState({ PENDING: 0, APPROVED: 0, REJECTED: 0 });

  const refreshCounts = useCallback(async () => {
    try {
      const [p, a, r] = await Promise.all([
        getPcecApprovals("PENDING", 1, 1),
        getPcecApprovals("APPROVED", 1, 1),
        getPcecApprovals("REJECTED", 1, 1),
      ]);
      setCounts({
        PENDING: p.total ?? 0,
        APPROVED: a.total ?? 0,
        REJECTED: r.total ?? 0,
      });
    } catch {
      // ignore cosmetic count errors
    }
  }, []);

  const fetchRecords = useCallback(
    async (tab: "PENDING" | "APPROVED" | "REJECTED", p: number, l: number, q: string) => {
      setLoading(true);
      try {
        const res = await getPcecApprovals(tab, p, l, q || undefined);
        setRecords(res.data ?? []);
        setTotal(res.total ?? 0);
      } catch {
        toast.error("Failed to load Work Order records");
      } finally {
        setLoading(false);
      }
    },
    [],
  );

  useEffect(() => {
    refreshCounts();
  }, [refreshCounts]);

  useEffect(() => {
    if (activeTab !== "RESUBMISSION") {
      fetchRecords(activeTab, page, limit, search);
    }
  }, [activeTab, page, limit, search, fetchRecords]);

  const totalPages = Math.max(1, Math.ceil(total / limit));

  return (
    <div className="p-6 space-y-5">
      <div className="rounded-xl border border-gray-200 bg-white shadow-sm overflow-hidden">
        <div className="flex items-center justify-between px-6 py-4 border-b border-gray-100 bg-indigo-50/40">
          <div>
            <h1 className="text-xl font-semibold text-gray-900">
              Work Order &amp; Resubmissions
            </h1>
            <p className="text-sm text-gray-500 mt-0.5">
              {readOnly
                ? "View Work Order confirmation statuses and resubmission progress."
                : "View Work Order statuses and approve or reject resubmission requests."}
            </p>
          </div>
          <Button
            variant="outline"
            size="sm"
            onClick={() => {
              refreshCounts();
              if (activeTab !== "RESUBMISSION") fetchRecords(activeTab, page, limit, search);
            }}
            className="gap-1.5 bg-white"
          >
            <RefreshCw className="w-4 h-4" />
            Refresh
          </Button>
        </div>

        <div className="px-6 pt-3 border-b border-gray-200 bg-white flex flex-wrap gap-1">
          {(
            [
              { label: "Pending WO", value: "PENDING" as const, count: counts.PENDING },
              { label: "Approved WO", value: "APPROVED" as const, count: counts.APPROVED },
              { label: "Cancelled WO", value: "REJECTED" as const, count: counts.REJECTED },
            ] as const
          ).map((tab) => (
            <button
              key={tab.value}
              onClick={() => {
                setActiveTab(tab.value);
                setPage(1);
              }}
              className={`flex items-center gap-2 px-4 py-2.5 text-sm font-medium border-b-2 transition-colors ${
                activeTab === tab.value
                  ? "border-indigo-600 text-indigo-600"
                  : "border-transparent text-gray-500 hover:text-gray-700"
              }`}
            >
              {tab.label}
              <span className="text-xs px-1.5 py-0.5 rounded-full bg-gray-100 text-gray-600 font-semibold">
                {tab.count}
              </span>
            </button>
          ))}

          <button
            onClick={() => setActiveTab("RESUBMISSION")}
            className={`flex items-center gap-2 px-4 py-2.5 text-sm font-medium border-b-2 transition-colors ${
              activeTab === "RESUBMISSION"
                ? "border-indigo-600 text-indigo-600"
                : "border-transparent text-gray-500 hover:text-gray-700"
            }`}
          >
            <RefreshCw className="w-3.5 h-3.5" />
            Resubmission Approvals
          </button>
        </div>

        <div className="p-6">
          {activeTab === "RESUBMISSION" ? (
            <WoResubmissionTab
              role={readOnly ? "VISA_TEAM" : "VISA_TEAM_HEAD"}
              onCompleted={refreshCounts}
              hideRefresh
            />
          ) : (
        <div className="space-y-4">
          <div className="relative max-w-sm">
            <Search className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-gray-400" />
            <Input
              placeholder="Search candidate, passport, division..."
              value={search}
              onChange={(e) => {
                setSearch(e.target.value);
                setPage(1);
              }}
              className="pl-9 bg-white"
            />
            {search && (
              <button
                onClick={() => setSearch("")}
                className="absolute right-3 top-1/2 -translate-y-1/2 text-gray-400 hover:text-gray-600"
              >
                <X className="w-4 h-4" />
              </button>
            )}
          </div>

          <div className="rounded-xl border border-gray-200 bg-white overflow-hidden">
            <Table>
              <TableHeader>
                <TableRow className="bg-slate-50/70">
                  <TableHead>Candidate</TableHead>
                  <TableHead>Passport</TableHead>
                  <TableHead>Division / LOB</TableHead>
                  <TableHead>Nationality</TableHead>
                  {activeTab === "APPROVED" && <TableHead>Reviewed At</TableHead>}
                  {activeTab === "REJECTED" && <TableHead>Notes</TableHead>}
                  <TableHead>Status</TableHead>
                  {!readOnly && (activeTab === "PENDING" || activeTab === "REJECTED") && (
                    <TableHead className="text-right">Action</TableHead>
                  )}
                </TableRow>
              </TableHeader>
              <TableBody>
                {loading ? (
                  <TableRow>
                    <TableCell colSpan={6} className="text-center py-8 text-gray-500">
                      <Loader2 className="h-5 w-5 animate-spin inline mr-2" />
                      Loading...
                    </TableCell>
                  </TableRow>
                ) : records.length === 0 ? (
                  <TableRow>
                    <TableCell colSpan={6} className="text-center py-8 text-gray-500">
                      No records found.
                    </TableCell>
                  </TableRow>
                ) : (
                  records.map((rec) => {
                    const c = rec.candidate;
                    const selfVi = c.visaImmigration.find(
                      (v) =>
                        v.relationWithCandidate === "SELF" ||
                        v.relationWithCandidate === null,
                    );
                    const resub = c.workOrderResubmissions?.[0];
                    const resubStatus = resub?.status;
                    const canVisaHeadApproveStage1 =
                      !readOnly &&
                      resub?.id &&
                      resubStatus === "PENDING_VISA_HEAD" &&
                      (activeTab === "REJECTED" || (activeTab === "PENDING" && rec.isHold));

                    return (
                      <TableRow key={rec.id}>
                        <TableCell>
                          <div className="flex items-center gap-2">
                            <div className="w-7 h-7 rounded-full bg-amber-100 flex items-center justify-center shrink-0">
                              <User className="w-3.5 h-3.5 text-amber-600" />
                            </div>
                            <div>
                              <div className="font-medium text-gray-900 text-sm">
                                {c.fullName}
                              </div>
                              <div className="text-xs text-gray-400">
                                {c.employeeId ?? c.employeeNo ?? "—"}
                              </div>
                            </div>
                          </div>
                        </TableCell>
                        <TableCell className="text-sm text-gray-700">
                          {selfVi?.passportNumber ?? "—"}
                        </TableCell>
                        <TableCell className="text-sm text-gray-700">
                          {rec.divisionCode}
                          {rec.subdivisionCode ? ` / ${rec.subdivisionCode}` : ""}
                        </TableCell>
                        <TableCell className="text-sm text-gray-700">
                          {selfVi?.passportNationality ?? "—"}
                        </TableCell>
                        {activeTab === "APPROVED" && (
                          <TableCell className="text-sm text-gray-600">
                            {rec.reviewedAt
                              ? new Date(rec.reviewedAt).toLocaleDateString()
                              : "—"}
                          </TableCell>
                        )}
                        {activeTab === "REJECTED" && (
                          <TableCell className="text-sm text-gray-600 max-w-[180px] truncate">
                            {rec.notes ?? "—"}
                          </TableCell>
                        )}
                        <TableCell>
                          <div className="flex flex-col gap-1 items-start">
                            {activeTab === "PENDING" && (
                              <Badge className="bg-amber-50 text-amber-700 border-amber-200 gap-1">
                                <Clock className="w-3 h-3" />
                                {rec.isHold ? "On Hold" : "Pending"}
                              </Badge>
                            )}
                            {activeTab === "APPROVED" && (
                              <Badge className="bg-emerald-50 text-emerald-700 border-emerald-200 gap-1">
                                <CheckCircle2 className="w-3 h-3" />
                                Approved
                              </Badge>
                            )}
                            {activeTab === "REJECTED" && (
                              <Badge className="bg-red-50 text-red-700 border-red-200 gap-1">
                                <XCircle className="w-3 h-3" />
                                Canceled
                              </Badge>
                            )}
                            {resubStatus && (
                              <Badge variant="outline" className="text-[11px]">
                                {resubStatus === "PENDING_DIV_HEAD"
                                  ? "Approval Pending Div Head"
                                  : resubStatus === "PENDING_VISA_HEAD"
                                    ? "Approval Pending Visa Head"
                                    : resubStatus}
                              </Badge>
                            )}
                          </div>
                        </TableCell>
                        {!readOnly && (activeTab === "PENDING" || activeTab === "REJECTED") && (
                          <TableCell className="text-right">
                            {canVisaHeadApproveStage1 ? (
                              <div className="flex items-center justify-end gap-1.5">
                                <Button
                                  size="sm"
                                  onClick={async () => {
                                    try {
                                      await reviewWorkOrderResubmission(resub!.id, "APPROVE");
                                      toast.success("Approved — moved to Resubmission tab");
                                      fetchRecords(activeTab, page, limit, search);
                                      refreshCounts();
                                    } catch (err) {
                                      toast.error(err instanceof Error ? err.message : "Failed to approve");
                                    }
                                  }}
                                  className="bg-emerald-600 hover:bg-emerald-700 text-white h-7 text-xs gap-1"
                                >
                                  <CheckCircle2 className="w-3.5 h-3.5" />
                                  Approve
                                </Button>
                                <Button
                                  size="sm"
                                  variant="outline"
                                  onClick={async () => {
                                    try {
                                      await reviewWorkOrderResubmission(resub!.id, "REJECT");
                                      toast.success("Rejected");
                                      fetchRecords(activeTab, page, limit, search);
                                      refreshCounts();
                                    } catch (err) {
                                      toast.error(err instanceof Error ? err.message : "Failed to reject");
                                    }
                                  }}
                                  className="text-red-600 border-red-200 hover:bg-red-50 h-7 text-xs gap-1"
                                >
                                  <XCircle className="w-3.5 h-3.5" />
                                  Reject
                                </Button>
                              </div>
                            ) : (
                              <span className="text-xs text-gray-400">—</span>
                            )}
                          </TableCell>
                        )}
                      </TableRow>
                    );
                  })
                )}
              </TableBody>
            </Table>
            {!loading && total > 0 && (
              <div className="border-t border-gray-100">
                <PaginationComponent
                  currentPage={page}
                  totalPages={totalPages}
                  itemsPerPage={limit}
                  totalItems={total}
                  onPageChange={setPage}
                  onItemsPerPageChange={(l) => {
                    setLimit(l);
                    setPage(1);
                  }}
                />
              </div>
            )}
          </div>
        </div>
      )}
        </div>
      </div>
    </div>
  );
}

