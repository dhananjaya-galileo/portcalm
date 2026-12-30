"use client";

import React, { useCallback, useEffect, useState } from "react";
import { toast } from "sonner";
import {
  Calendar,
  CheckCircle2,
  Clock,
  Info,
  Loader2,
  PackagePlus,
  RefreshCw,
  ShieldAlert,
  XCircle,
} from "lucide-react";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import {
  Dialog,
  DialogContent,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";
import {
  generateWoResubmissionOver60Letter,
  getMatchingOpenDieBatchesForResubmission,
  getWorkOrderResubmissions,
  initiateStage2WoResubmission,
  MatchingOpenDieBatch,
  proceedWoResubmissionOver60ToLe,
  reviewWorkOrderResubmission,
  submitWoResubmissionOver60,
  submitWoResubmissionUnder60,
  WorkOrderResubmissionRecord,
  WoResubmissionStatus,
} from "@/api/division-er";

interface WoResubmissionTabProps {
  role: "DIVISION_ER" | "DIVISION_HEAD" | "VISA_TEAM_HEAD" | "VISA_TEAM";
  onCompleted?: () => void;
  hideRefresh?: boolean;
}

const STATUS_BADGE: Record<WoResubmissionStatus, { label: string; className: string }> = {
  PENDING_DIV_HEAD: {
    label: "Pending Div Head",
    className: "bg-amber-50 text-amber-700 border-amber-200",
  },
  PENDING_VISA_HEAD: {
    label: "Pending Visa Head",
    className: "bg-purple-50 text-purple-700 border-purple-200",
  },
  READY_FOR_RESUBMISSION: {
    label: "Ready for Resubmission",
    className: "bg-blue-50 text-blue-700 border-blue-200",
  },
  RESUBMISSION_PENDING_DIV_HEAD: {
    label: "Resubmission Pending Div Head",
    className: "bg-amber-50 text-amber-700 border-amber-200",
  },
  RESUBMISSION_PENDING_VISA_HEAD: {
    label: "Resubmission Pending Visa Head",
    className: "bg-purple-50 text-purple-700 border-purple-200",
  },
  RESUBMISSION_APPROVED: {
    label: "Resubmission Approved",
    className: "bg-cyan-50 text-cyan-700 border-cyan-200",
  },
  PENDING_VISA_HEAD_OVER_60: {
    label: "Pending Visa Head (>60d)",
    className: "bg-indigo-50 text-indigo-700 border-indigo-200",
  },
  COMPLETED: {
    label: "Completed",
    className: "bg-emerald-50 text-emerald-700 border-emerald-200",
  },
  REJECTED: {
    label: "Rejected",
    className: "bg-red-50 text-red-700 border-red-200",
  },
};

export const WoResubmissionTab: React.FC<WoResubmissionTabProps> = ({
  role,
  onCompleted,
  hideRefresh = false,
}) => {
  const [rows, setRows] = useState<WorkOrderResubmissionRecord[]>([]);
  const [loading, setLoading] = useState(true);
  const [search, setSearch] = useState("");

  // Review dialog (Div Head / Visa Head)
  const [reviewTarget, setReviewTarget] = useState<{
    record: WorkOrderResubmissionRecord;
    action: "APPROVE" | "REJECT";
  } | null>(null);
  const [reviewNotes, setReviewNotes] = useState("");
  const [submittingReview, setSubmittingReview] = useState(false);

  // Under 60d -> Add to DIE Batch dialog
  const [dieTarget, setDieTarget] = useState<WorkOrderResubmissionRecord | null>(null);
  const [openBatches, setOpenBatches] = useState<MatchingOpenDieBatch[]>([]);
  const [loadingBatches, setLoadingBatches] = useState(false);
  const [selectedBatchId, setSelectedBatchId] = useState("");
  const [submittingUnder60, setSubmittingUnder60] = useState(false);

  // Over 60d -> New Commencement Date dialog
  const [over60Target, setOver60Target] = useState<WorkOrderResubmissionRecord | null>(null);
  const [newCommencementDate, setNewCommencementDate] = useState("");
  const [over60Notes, setOver60Notes] = useState("");
  const [submittingOver60, setSubmittingOver60] = useState(false);

  // Stage 2 -> Initiate Resubmission dialog
  const [initiateTarget, setInitiateTarget] = useState<WorkOrderResubmissionRecord | null>(null);
  const [initiateReason, setInitiateReason] = useState("");
  const [submittingInitiate, setSubmittingInitiate] = useState(false);

  // Visa Head >60d -> Generate Contract & Recommendation Letter + Proceed to LE modal
  const [over60GenTarget, setOver60GenTarget] = useState<{
    record: WorkOrderResubmissionRecord;
    updatedCommencementDate?: string | null;
    updatedContractEndDate?: string | null;
  } | null>(null);
  const [contractGenerated, setContractGenerated] = useState(false);
  const [recommendationGenerated, setRecommendationGenerated] = useState(false);
  const [generatingType, setGeneratingType] = useState<"CONTRACT" | "RECOMMENDATION" | null>(null);
  const [proceedingToLe, setProceedingToLe] = useState(false);

  const loadRows = useCallback(async () => {
    setLoading(true);
    try {
      const res = await getWorkOrderResubmissions();
      setRows(Array.isArray(res?.data) ? res.data : []);
    } catch {
      toast.error("Failed to load WO resubmissions");
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    loadRows();
  }, [loadRows]);

  const handleConfirmReview = async () => {
    if (!reviewTarget) return;
    setSubmittingReview(true);
    try {
      const res = await reviewWorkOrderResubmission(
        reviewTarget.record.id,
        reviewTarget.action,
        reviewNotes.trim() || undefined,
      );
      const isOver60Approve =
        reviewTarget.record.status === "PENDING_VISA_HEAD_OVER_60" &&
        reviewTarget.action === "APPROVE";
      toast.success(
        reviewTarget.action === "APPROVE"
          ? isOver60Approve
            ? "Dates updated — generate the 2 letters and proceed to LE"
            : "Resubmission approved"
          : "Resubmission rejected",
      );
      if (isOver60Approve) {
        const d = res?.data as WorkOrderResubmissionRecord & {
          updatedCommencementDate?: string;
          updatedContractEndDate?: string;
        };
        setOver60GenTarget({
          record: reviewTarget.record,
          updatedCommencementDate:
            d?.updatedCommencementDate ?? reviewTarget.record.newCommencementDate,
          updatedContractEndDate:
            d?.updatedContractEndDate ?? reviewTarget.record.candidate.contractEndDate,
        });
        setContractGenerated(false);
        setRecommendationGenerated(false);
      }
      setReviewTarget(null);
      setReviewNotes("");
      await loadRows();
      onCompleted?.();
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Failed to review");
    } finally {
      setSubmittingReview(false);
    }
  };

  const handleGenerateOver60Letter = async (type: "CONTRACT" | "RECOMMENDATION") => {
    if (!over60GenTarget) return;
    setGeneratingType(type);
    try {
      await generateWoResubmissionOver60Letter(over60GenTarget.record.id, type);
      if (type === "CONTRACT") {
        setContractGenerated(true);
        toast.success("Visa Process Contract generated");
      } else {
        setRecommendationGenerated(true);
        toast.success("Recommendation Letter generated");
      }
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Failed to generate letter");
    } finally {
      setGeneratingType(null);
    }
  };

  const handleProceedOver60ToLe = async () => {
    if (!over60GenTarget) return;
    setProceedingToLe(true);
    try {
      const res = await proceedWoResubmissionOver60ToLe(over60GenTarget.record.id);
      toast.success(
        res?.data?.leBatchNo
          ? `Added to new LE batch ${res.data.leBatchNo}`
          : "Added to new LE batch",
      );
      setOver60GenTarget(null);
      await loadRows();
      onCompleted?.();
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Failed to proceed to LE");
    } finally {
      setProceedingToLe(false);
    }
  };

  const handleOpenAddToDie = async (record: WorkOrderResubmissionRecord) => {
    setDieTarget(record);
    setSelectedBatchId("");
    setLoadingBatches(true);
    try {
      const res = await getMatchingOpenDieBatchesForResubmission(record.id);
      setOpenBatches(Array.isArray(res?.data) ? res.data : []);
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Failed to load open DIE batches");
    } finally {
      setLoadingBatches(false);
    }
  };

  const handleSubmitUnder60 = async () => {
    if (!dieTarget || !selectedBatchId) return;
    setSubmittingUnder60(true);
    try {
      await submitWoResubmissionUnder60(dieTarget.id, selectedBatchId);
      toast.success("Candidate added to DIE batch with old cover letter");
      setDieTarget(null);
      await loadRows();
      onCompleted?.();
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Failed to submit");
    } finally {
      setSubmittingUnder60(false);
    }
  };

  const handleSubmitOver60 = async () => {
    if (!over60Target || !newCommencementDate) {
      toast.error("Please enter a new commencement date");
      return;
    }
    setSubmittingOver60(true);
    try {
      await submitWoResubmissionOver60(over60Target.id, {
        newCommencementDate,
        notes: over60Notes.trim() || undefined,
      });
      toast.success("New commencement date submitted for approval");
      setOver60Target(null);
      setNewCommencementDate("");
      setOver60Notes("");
      await loadRows();
      onCompleted?.();
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Failed to submit");
    } finally {
      setSubmittingOver60(false);
    }
  };

  const handleConfirmInitiate = async () => {
    if (!initiateTarget || !initiateReason.trim()) {
      toast.error("Reason is mandatory");
      return;
    }
    setSubmittingInitiate(true);
    try {
      await initiateStage2WoResubmission(initiateTarget.id, initiateReason.trim());
      toast.success("Resubmission submitted for approval");
      setInitiateTarget(null);
      setInitiateReason("");
      await loadRows();
      onCompleted?.();
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Failed to submit resubmission");
    } finally {
      setSubmittingInitiate(false);
    }
  };

  const filtered = rows.filter((r) => {
    if (r.status === "PENDING_DIV_HEAD" || r.status === "PENDING_VISA_HEAD") {
      return false;
    }
    if (!search.trim()) return true;
    const q = search.toLowerCase();
    return (
      r.candidate.fullName.toLowerCase().includes(q) ||
      r.candidate.nicOrPassport.toLowerCase().includes(q) ||
      r.candidate.divisionCode.toLowerCase().includes(q)
    );
  });

  const formatDate = (d?: string | null) =>
    d ? new Date(d).toLocaleDateString() : "—";

  return (
    <div className="space-y-4">
      <div className="flex items-center justify-between gap-3">
        <Input
          placeholder="Search candidate, passport, division..."
          value={search}
          onChange={(e) => setSearch(e.target.value)}
          className="max-w-xs bg-white"
        />
        {!hideRefresh && (
          <Button variant="outline" size="sm" onClick={loadRows} className="gap-1.5">
            <RefreshCw className="h-3.5 w-3.5" />
            Refresh
          </Button>
        )}
      </div>

      <div className="rounded-xl border border-gray-200 bg-white overflow-x-auto">
        <Table>
          <TableHeader>
            <TableRow className="bg-slate-50/70">
              <TableHead className="min-w-[160px]">Candidate</TableHead>
              <TableHead className="min-w-[150px]">Trigger</TableHead>
              <TableHead className="min-w-[120px]">60-Day Window</TableHead>
              <TableHead className="min-w-[180px]">Approvals</TableHead>
              <TableHead className="min-w-[140px]">Status</TableHead>
              <TableHead className="text-right min-w-[150px]">Action</TableHead>
            </TableRow>
          </TableHeader>
          <TableBody>
            {loading ? (
              <TableRow>
                <TableCell colSpan={6} className="text-center py-8 text-gray-500">
                  <Loader2 className="h-5 w-5 animate-spin inline mr-2" />
                  Loading resubmissions...
                </TableCell>
              </TableRow>
            ) : filtered.length === 0 ? (
              <TableRow>
                <TableCell colSpan={6} className="text-center py-8 text-gray-500">
                  No Work Order resubmission records found.
                </TableCell>
              </TableRow>
            ) : (
              filtered.map((row) => {
                const badge = STATUS_BADGE[row.status];
                const canDivHeadReview =
                  role === "DIVISION_HEAD" &&
                  (row.status === "PENDING_DIV_HEAD" ||
                    row.status === "RESUBMISSION_PENDING_DIV_HEAD");
                const canVisaHeadReview =
                  role === "VISA_TEAM_HEAD" &&
                  (row.status === "PENDING_VISA_HEAD" ||
                    row.status === "RESUBMISSION_PENDING_VISA_HEAD" ||
                    (row.status === "PENDING_VISA_HEAD_OVER_60" && !row.visaHeadApprovedAt));
                const canVisaHeadGenerateOver60 =
                  role === "VISA_TEAM_HEAD" &&
                  row.status === "PENDING_VISA_HEAD_OVER_60" &&
                  !!row.visaHeadApprovedAt;
                const canInitiateResubmission =
                  (role === "DIVISION_ER" || role === "DIVISION_HEAD") &&
                  row.status === "READY_FOR_RESUBMISSION";
                const canVisaHeadAddToDie =
                  role === "VISA_TEAM_HEAD" &&
                  row.status === "RESUBMISSION_APPROVED" &&
                  !row.isOver60Days;
                const canDivisionAct =
                  (role === "DIVISION_ER" || role === "DIVISION_HEAD") &&
                  row.status === "RESUBMISSION_APPROVED" &&
                  row.isOver60Days;

                return (
                  <TableRow key={row.id}>
                    <TableCell>
                      <div className="font-medium text-gray-900">
                        {row.candidate.fullName}
                      </div>
                      <div className="text-xs text-gray-500">
                        {row.candidate.nicOrPassport} · {row.candidate.divisionCode}
                        {row.candidate.subdivisionCode
                          ? `/${row.candidate.subdivisionCode}`
                          : ""}
                      </div>
                    </TableCell>
                    <TableCell>
                      <Badge
                        variant="outline"
                        className={
                          row.triggerAction === "REJECT"
                            ? "bg-red-50 text-red-700 border-red-200"
                            : "bg-blue-50 text-blue-700 border-blue-200"
                        }
                      >
                        {row.triggerAction}
                      </Badge>
                      <div className="text-xs text-gray-500 mt-1 max-w-[190px] truncate" title={row.initiatedByName || row.initiatedRole}>
                        {(row.initiatedByName || row.initiatedRole).replace(/^(DIVISION ER|DIVISION HEAD)\s*-\s*/i, "")} ·{" "}
                        {formatDate(row.initiatedAt)}
                      </div>
                    </TableCell>
                    <TableCell>
                      {row.status === "READY_FOR_RESUBMISSION" ||
                      row.status === "RESUBMISSION_APPROVED" ||
                      row.status === "PENDING_VISA_HEAD_OVER_60" ||
                      row.status === "COMPLETED" ? (
                        row.isOver60Days ? (
                          <Badge
                            variant="outline"
                            className="bg-red-50 text-red-700 border-red-200"
                          >
                            &gt; 60 Days ({row.daysElapsed}d)
                          </Badge>
                        ) : (
                          <Badge
                            variant="outline"
                            className="bg-emerald-50 text-emerald-700 border-emerald-200"
                          >
                            Within 60 Days ({row.daysElapsed}d)
                          </Badge>
                        )
                      ) : (
                        <span className="text-xs text-gray-400">
                          Checked after approval
                        </span>
                      )}
                      {row.newCommencementDate && (
                        <div className="text-xs text-indigo-700 mt-1">
                          New DOC: {formatDate(row.newCommencementDate)}
                        </div>
                      )}
                    </TableCell>
                    <TableCell className="text-xs text-gray-600 space-y-0.5 max-w-[210px]">
                      <div className="truncate" title={row.divHeadApprovedName ?? undefined}>
                        <span className="font-medium text-gray-700">Div Head:</span>{" "}
                        {row.divHeadApprovedName
                          ? `${row.divHeadApprovedName.replace(/^DIVISION HEAD\s*-\s*/i, "")} (${formatDate(row.divHeadApprovedAt)})`
                          : "Pending"}
                      </div>
                      <div className="truncate" title={row.visaHeadApprovedName ?? undefined}>
                        <span className="font-medium text-gray-700">Visa Head:</span>{" "}
                        {row.visaHeadApprovedName
                          ? `${row.visaHeadApprovedName.replace(/^VISA TEAM HEAD\s*-\s*/i, "")} (${formatDate(row.visaHeadApprovedAt)})`
                          : "Pending"}
                      </div>
                    </TableCell>
                    <TableCell>
                      <Badge variant="outline" className={badge.className}>
                        {badge.label}
                      </Badge>
                    </TableCell>
                    <TableCell className="text-right">
                      <div className="flex items-center justify-end gap-2">
                        {(canDivHeadReview || canVisaHeadReview) && (
                          <>
                            <Button
                              size="sm"
                              onClick={() =>
                                setReviewTarget({ record: row, action: "APPROVE" })
                              }
                              className="bg-emerald-600 hover:bg-emerald-700 text-white h-8 text-xs gap-1"
                            >
                              <CheckCircle2 className="h-3.5 w-3.5" />
                              Approve
                            </Button>
                            <Button
                              size="sm"
                              variant="outline"
                              onClick={() =>
                                setReviewTarget({ record: row, action: "REJECT" })
                              }
                              className="text-red-600 border-red-200 hover:bg-red-50 h-8 text-xs gap-1"
                            >
                              <XCircle className="h-3.5 w-3.5" />
                              Reject
                            </Button>
                          </>
                        )}
                        {canVisaHeadGenerateOver60 && (
                          <Button
                            size="sm"
                            onClick={() => {
                              setOver60GenTarget({
                                record: row,
                                updatedCommencementDate: row.newCommencementDate,
                                updatedContractEndDate: row.candidate.contractEndDate,
                              });
                              setContractGenerated(false);
                              setRecommendationGenerated(false);
                            }}
                            className="bg-indigo-600 hover:bg-indigo-700 text-white h-8 text-xs gap-1.5"
                          >
                            Generate Letters &amp; Proceed to LE
                          </Button>
                        )}
                        {canInitiateResubmission && (
                          <Button
                            size="sm"
                            onClick={() => {
                              if (!row.isOver60Days) {
                                setInitiateTarget(row);
                                setInitiateReason("");
                              } else {
                                setOver60Target(row);
                                setNewCommencementDate("");
                                setOver60Notes("");
                              }
                            }}
                            className="bg-amber-600 hover:bg-amber-700 text-white h-8 text-xs gap-1.5"
                          >
                            <RefreshCw className="h-3.5 w-3.5" />
                            Resubmission
                          </Button>
                        )}
                        {canVisaHeadAddToDie && (
                          <Button
                            size="sm"
                            onClick={() => handleOpenAddToDie(row)}
                            className="bg-indigo-600 hover:bg-indigo-700 text-white h-8 text-xs gap-1.5"
                          >
                            <PackagePlus className="h-3.5 w-3.5" />
                            Add to DIE Batch
                          </Button>
                        )}
                        {canDivisionAct && row.isOver60Days && (
                          <Button
                            size="sm"
                            onClick={() => {
                              setOver60Target(row);
                              setNewCommencementDate("");
                              setOver60Notes("");
                            }}
                            className="bg-amber-600 hover:bg-amber-700 text-white h-8 text-xs gap-1.5"
                          >
                            <Calendar className="h-3.5 w-3.5" />
                            Enter New Commencement Date
                          </Button>
                        )}
                        {!canDivHeadReview &&
                          !canVisaHeadReview &&
                          !canVisaHeadGenerateOver60 &&
                          !canVisaHeadAddToDie &&
                          !canInitiateResubmission &&
                          !canDivisionAct && (
                          <span className="text-xs text-gray-400">
                            {row.status === "COMPLETED" ? "Done" : "Awaiting next step"}
                          </span>
                        )}
                      </div>
                    </TableCell>
                  </TableRow>
                );
              })
            )}
          </TableBody>
        </Table>
      </div>

      {/* Review Dialog */}
      <Dialog
        open={!!reviewTarget}
        onOpenChange={(open) => !open && !submittingReview && setReviewTarget(null)}
      >
        <DialogContent className="max-w-md">
          <DialogHeader>
            <DialogTitle>
              {reviewTarget?.action === "APPROVE"
                ? "Approve Work Order Resubmission"
                : "Reject Work Order Resubmission"}
            </DialogTitle>
          </DialogHeader>
          <div className="space-y-3 py-2">
            <p className="text-sm text-gray-700">
              Candidate:{" "}
              <span className="font-semibold">
                {reviewTarget?.record.candidate.fullName}
              </span>
            </p>
            {reviewTarget?.record.status === "PENDING_VISA_HEAD_OVER_60" &&
              reviewTarget.action === "APPROVE" && (
                <div className="p-3 bg-amber-50 border border-amber-200 rounded-lg text-xs text-amber-900">
                  Approving this &gt;60 days resubmission will update the candidate&apos;s
                  commencement date ({formatDate(reviewTarget.record.newCommencementDate)})
                  and contract end date, regenerate the Recommendation Letter &amp; Visa
                  Process Contract, and create a new LE batch.
                </div>
              )}
            <div className="space-y-1">
              <Label className="text-xs">Notes (Optional)</Label>
              <Textarea
                value={reviewNotes}
                onChange={(e) => setReviewNotes(e.target.value)}
                placeholder="Add review notes..."
                rows={3}
              />
            </div>
          </div>
          <DialogFooter>
            <Button
              variant="outline"
              onClick={() => setReviewTarget(null)}
              disabled={submittingReview}
            >
              Cancel
            </Button>
            <Button
              onClick={handleConfirmReview}
              disabled={submittingReview}
              className={
                reviewTarget?.action === "APPROVE"
                  ? "bg-emerald-600 hover:bg-emerald-700 text-white"
                  : "bg-red-600 hover:bg-red-700 text-white"
              }
            >
              {submittingReview && <Loader2 className="h-4 w-4 animate-spin mr-1.5" />}
              Confirm {reviewTarget?.action === "APPROVE" ? "Approval" : "Rejection"}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      {/* Under 60 Days: Add to DIE Batch Dialog */}
      <Dialog
        open={!!dieTarget}
        onOpenChange={(open) => !open && !submittingUnder60 && setDieTarget(null)}
      >
        <DialogContent className="max-w-lg">
          <DialogHeader>
            <DialogTitle className="flex items-center gap-2 text-indigo-700">
              <PackagePlus className="h-5 w-5" />
              Add to DIE Batch (With Old Cover Letter)
            </DialogTitle>
          </DialogHeader>
          <div className="space-y-3 py-2">
            <div className="p-3 bg-amber-50 border border-amber-200 rounded-lg text-xs text-amber-800 flex gap-2">
              <Info className="h-4 w-4 shrink-0 mt-0.5 text-amber-600" />
              <span>
                &quot;The visa duration will be granted based on the contract duration. This
                requirement needs to be verified against the agreement between the Division
                and Port City BPO.&quot;
              </span>
            </div>
            <p className="text-sm text-gray-700">
              Select an open <strong>CANDIDATE</strong> DIE batch whose cover letter matches{" "}
              <span className="font-semibold">{dieTarget?.candidate.fullName}</span>&apos;s
              old PCEC cover letter. Mismatched batches are blocked.
            </p>

            {loadingBatches ? (
              <div className="py-6 text-center text-sm text-gray-500">
                <Loader2 className="h-4 w-4 animate-spin inline mr-2" />
                Loading open DIE batches...
              </div>
            ) : openBatches.length === 0 ? (
              <div className="py-6 text-center text-sm text-gray-500">
                No open CANDIDATE DIE batches available.
              </div>
            ) : (
              <div className="max-h-56 overflow-y-auto border rounded-lg divide-y">
                {openBatches.map((b) => {
                  const isFull = b.entryCount >= b.maxBatchSize;
                  const blocked = !b.coverLetterMatches || isFull;
                  const isSelected = selectedBatchId === b.id;
                  return (
                    <button
                      key={b.id}
                      type="button"
                      disabled={blocked}
                      onClick={() => setSelectedBatchId(b.id)}
                      className={`w-full text-left px-3 py-2.5 text-xs flex items-center justify-between transition ${
                        blocked
                          ? "bg-gray-50 text-gray-400 cursor-not-allowed"
                          : isSelected
                            ? "bg-indigo-50 text-indigo-900 font-medium"
                            : "hover:bg-slate-50"
                      }`}
                    >
                      <div>
                        <div className="font-medium text-sm">{b.pcecRefNo}</div>
                        <div className="text-gray-500">
                          {b.entryCount}/{b.maxBatchSize} entries · {b.batchType}
                        </div>
                      </div>
                      <div>
                        {!b.coverLetterMatches ? (
                          <Badge
                            variant="outline"
                            className="bg-red-50 text-red-700 border-red-200 gap-1"
                          >
                            <ShieldAlert className="h-3 w-3" />
                            Cover Letter Mismatch (Blocked)
                          </Badge>
                        ) : isFull ? (
                          <Badge variant="outline">Batch Full</Badge>
                        ) : (
                          <Badge
                            variant="outline"
                            className="bg-emerald-50 text-emerald-700 border-emerald-200"
                          >
                            Match
                          </Badge>
                        )}
                      </div>
                    </button>
                  );
                })}
              </div>
            )}
          </div>
          <DialogFooter>
            <Button
              variant="outline"
              onClick={() => setDieTarget(null)}
              disabled={submittingUnder60}
            >
              Cancel
            </Button>
            <Button
              onClick={handleSubmitUnder60}
              disabled={!selectedBatchId || submittingUnder60}
              className="bg-indigo-600 hover:bg-indigo-700 text-white"
            >
              {submittingUnder60 && <Loader2 className="h-4 w-4 animate-spin mr-1.5" />}
              Submit with Old Cover Letter
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      {/* Over 60 Days: New Commencement Date Dialog */}
      <Dialog
        open={!!over60Target}
        onOpenChange={(open) => !open && !submittingOver60 && setOver60Target(null)}
      >
        <DialogContent className="max-w-md">
          <DialogHeader>
            <DialogTitle className="flex items-center gap-2 text-amber-700">
              <Clock className="h-5 w-5" />
              Resubmission (&gt; 60 Days) — New Commencement Date
            </DialogTitle>
          </DialogHeader>
          <div className="space-y-3 py-2">
            <div className="p-3 bg-amber-50 border border-amber-200 rounded-lg text-xs text-amber-800 flex gap-2">
              <Info className="h-4 w-4 shrink-0 mt-0.5 text-amber-600" />
              <span>
                &quot;The visa duration will be granted based on the contract duration. This
                requirement needs to be verified against the agreement between the Division
                and Port City BPO.&quot;
              </span>
            </div>
            <p className="text-sm text-gray-700">
              Candidate:{" "}
              <span className="font-semibold">{over60Target?.candidate.fullName}</span>
            </p>
            <div className="space-y-1">
              <Label className="text-xs">
                New Commencement Date <span className="text-red-500">*</span>
              </Label>
              <Input
                type="date"
                value={newCommencementDate}
                onChange={(e) => setNewCommencementDate(e.target.value)}
              />
            </div>
            <div className="space-y-1">
              <Label className="text-xs">Notes (Optional)</Label>
              <Textarea
                value={over60Notes}
                onChange={(e) => setOver60Notes(e.target.value)}
                placeholder="Reason / remarks..."
                rows={2}
              />
            </div>
          </div>
          <DialogFooter>
            <Button
              variant="outline"
              onClick={() => setOver60Target(null)}
              disabled={submittingOver60}
            >
              Cancel
            </Button>
            <Button
              onClick={handleSubmitOver60}
              disabled={!newCommencementDate || submittingOver60}
              className="bg-amber-600 hover:bg-amber-700 text-white"
            >
              {submittingOver60 && <Loader2 className="h-4 w-4 animate-spin mr-1.5" />}
              Submit for Approval
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      {/* Stage 2: Initiate Resubmission Dialog */}
      <Dialog
        open={!!initiateTarget}
        onOpenChange={(open) => !open && !submittingInitiate && setInitiateTarget(null)}
      >
        <DialogContent className="max-w-md">
          <DialogHeader>
            <DialogTitle className="flex items-center gap-2 text-amber-700">
              <RefreshCw className="h-5 w-5" />
              Initiate Work Order Resubmission
            </DialogTitle>
          </DialogHeader>
          <div className="space-y-3 py-2">
            <div className="p-3 bg-amber-50 border border-amber-200 rounded-lg text-xs text-amber-800 flex gap-2">
              <Info className="h-4 w-4 shrink-0 mt-0.5 text-amber-600" />
              <span>
                &quot;The visa duration will be granted based on the contract duration. This
                requirement needs to be verified against the agreement between the Division
                and Port City BPO.&quot;
              </span>
            </div>
            <p className="text-sm text-gray-700">
              Candidate:{" "}
              <span className="font-semibold">{initiateTarget?.candidate.fullName}</span>
            </p>
            <div className="space-y-1">
              <Label className="text-xs">
                Reason for Resubmission <span className="text-red-500">*</span>
              </Label>
              <Textarea
                value={initiateReason}
                onChange={(e) => setInitiateReason(e.target.value)}
                placeholder="Enter reason for requesting resubmission..."
                rows={3}
              />
            </div>
          </div>
          <DialogFooter>
            <Button
              variant="outline"
              onClick={() => setInitiateTarget(null)}
              disabled={submittingInitiate}
            >
              Cancel
            </Button>
            <Button
              onClick={handleConfirmInitiate}
              disabled={!initiateReason.trim() || submittingInitiate}
              className="bg-amber-600 hover:bg-amber-700 text-white"
            >
              {submittingInitiate && <Loader2 className="h-4 w-4 animate-spin mr-1.5" />}
              Submit Resubmission
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      {/* Visa Team Head >60d: Generate Contract & Recommendation Letter + Proceed to LE Modal */}
      <Dialog
        open={!!over60GenTarget}
        onOpenChange={(open) =>
          !open && !generatingType && !proceedingToLe && setOver60GenTarget(null)
        }
      >
        <DialogContent className="max-w-md">
          <DialogHeader>
            <DialogTitle className="flex items-center gap-2 text-indigo-700">
              <CheckCircle2 className="h-5 w-5" />
              Generate Letters &amp; Proceed to LE
            </DialogTitle>
          </DialogHeader>
          <div className="space-y-4 py-2">
            <div className="p-3 rounded-lg bg-slate-50 border border-gray-200 text-xs space-y-1">
              <div>
                <span className="font-medium text-gray-700">Candidate:</span>{" "}
                {over60GenTarget?.record.candidate.fullName}
              </div>
              <div>
                <span className="font-medium text-gray-700">New Commencement Date:</span>{" "}
                {formatDate(over60GenTarget?.updatedCommencementDate)}
              </div>
              <div>
                <span className="font-medium text-gray-700">Updated Contract End Date:</span>{" "}
                {formatDate(over60GenTarget?.updatedContractEndDate)}
              </div>
            </div>

            <div className="space-y-2">
              <Button
                type="button"
                variant={contractGenerated ? "outline" : "default"}
                disabled={!!generatingType || proceedingToLe}
                onClick={() => handleGenerateOver60Letter("CONTRACT")}
                className={
                  contractGenerated
                    ? "w-full justify-between border-emerald-200 bg-emerald-50 text-emerald-700 hover:bg-emerald-100"
                    : "w-full justify-between bg-indigo-600 hover:bg-indigo-700 text-white"
                }
              >
                <span>1. Generate Visa Process Contract</span>
                {generatingType === "CONTRACT" ? (
                  <Loader2 className="h-4 w-4 animate-spin" />
                ) : contractGenerated ? (
                  <CheckCircle2 className="h-4 w-4 text-emerald-600" />
                ) : null}
              </Button>

              <Button
                type="button"
                variant={recommendationGenerated ? "outline" : "default"}
                disabled={!!generatingType || proceedingToLe}
                onClick={() => handleGenerateOver60Letter("RECOMMENDATION")}
                className={
                  recommendationGenerated
                    ? "w-full justify-between border-emerald-200 bg-emerald-50 text-emerald-700 hover:bg-emerald-100"
                    : "w-full justify-between bg-indigo-600 hover:bg-indigo-700 text-white"
                }
              >
                <span>2. Generate Recommendation Letter</span>
                {generatingType === "RECOMMENDATION" ? (
                  <Loader2 className="h-4 w-4 animate-spin" />
                ) : recommendationGenerated ? (
                  <CheckCircle2 className="h-4 w-4 text-emerald-600" />
                ) : null}
              </Button>
            </div>
          </div>
          <DialogFooter>
            <Button
              variant="outline"
              onClick={() => setOver60GenTarget(null)}
              disabled={!!generatingType || proceedingToLe}
            >
              Close
            </Button>
            {contractGenerated && recommendationGenerated && (
              <Button
                onClick={handleProceedOver60ToLe}
                disabled={proceedingToLe}
                className="bg-emerald-600 hover:bg-emerald-700 text-white gap-1.5"
              >
                {proceedingToLe && <Loader2 className="h-4 w-4 animate-spin" />}
                Proceed to LE
              </Button>
            )}
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  );
};

