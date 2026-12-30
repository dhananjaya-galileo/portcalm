"use client";

import { useEffect, useState, useCallback } from "react";
import { Card, CardContent, CardHeader } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { Input } from "@/components/ui/input";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
  DialogFooter,
  DialogDescription,
} from "@/components/ui/dialog";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import {
  Loader2,
  Upload,
  FileText,
  Search,
  Filter,
  CheckCircle2,
  X,
  RefreshCw,
  Users,
  MoreVertical,
  Trash2,
  ArrowRightLeft,
  AlertTriangle,
  Clock,
} from "lucide-react";
import { Avatar, AvatarFallback } from "@/components/ui/avatar";
import toast from "react-hot-toast";
import {
  getDieBatchCandidates,
  generateInvitationLetter,
  removeDieBatchEntry,
  moveDieBatchEntry,
  getOpenDieBatches,
} from "@/api/visa-head";
import { reviewPcecResubmissionVisaHead } from "@/api/division-er";
import PaginationComponent from "../ui/PaginationComponent";
import { LePaymentUploadDialog } from "@/components/modules/visa/visa-team/LePaymentUploadDialog";
import { LeCoverLetterUploadDialog } from "@/components/modules/visa/visa-team/LeCoverLetterUploadDialog";

const PAGE_SIZE_OPTIONS = [5, 10, 15, 25];
const DEFAULT_PAGE_SIZE = 10;

interface VisaImmigration {
  id: string;
  candidateId: string;
  relationWithCandidate: string;
  passportNumber: string;
  passportFullName: string;
  passportNationality: string;
  passportPlaceIssued: string;
  passportDateIssued: string | null;
  passportDateExpiry: string | null;
  isLeVisaIssued?: boolean;
  hasLeConfirmationLetter?: boolean;
  hasLePaymentSlip?: boolean;
  hasLeCoverLetter?: boolean;
  hasPcecCoverLetter?: boolean;
}

interface DieCandidate {
  id?: string;
  dieRequestCandidateId: string;
  fullName?: string | null;
  employeeId?: string | null;
  nicOrPassport?: string | null;
  nationality?: string | null;
  email?: string | null;
  designation?: { title?: string } | null;
  entryType?: string | null;
  isLeVisaIssued?: boolean;
  hasLeConfirmationLetter?: boolean;
  hasLePaymentSlip?: boolean;
  hasLeCoverLetter?: boolean;
  pcecApprovalStatus?: "APPROVED" | "REJECTED" | "PENDING" | string | null;
  pcecApprovalHeldAt?: string | null;
  pcecApprovalNotes?: string | null;
  isPcecApproved?: boolean;
  isPcecHold?: boolean;
  isPcecRejected?: boolean;
  pcecResubmissionStatus?: string | null;
  pcecResubmissionReason?: string | null;
  visaImmigration?: VisaImmigration[] | null;
  onboardingFormStatus?: string | null;
  [key: string]: unknown;
}

const onboardingStatusStyles: Record<string, string> = {
  APPROVED: "bg-emerald-50 text-emerald-700 border-emerald-200",
  CANCELLED: "bg-rose-50 text-rose-700 border-rose-200",
  REJECTED: "bg-red-50 text-red-700 border-red-200",
  IN_PROGRESS: "bg-blue-50 text-blue-700 border-blue-200",
  PENDING: "bg-amber-50 text-amber-700 border-amber-200",
};

const getInitials = (name: string) =>
  name
    .split(" ")
    .filter(Boolean)
    .slice(0, 2)
    .map((n) => n[0].toUpperCase())
    .join("");

interface Props {
  batchId: string;
  readOnly?: boolean;
  refreshKey?: number;
  batchType?: string | null;
  onEntryChanged?: () => void;
}

export default function DieCandidateBatchPage({ batchId, readOnly = false, refreshKey, batchType, onEntryChanged }: Props) {
  const [candidates, setCandidates] = useState<DieCandidate[]>([]);
  const [totalCount, setTotalCount] = useState(0);
  const [fetchedBatchType, setFetchedBatchType] = useState<string | null>(null);
  const [loading, setLoading] = useState(true);
  const [page, setPage] = useState(1);
  const [limit, setLimit] = useState(DEFAULT_PAGE_SIZE);
  const [generatingLeId, setGeneratingLeId] = useState<string | null>(null);
  const [leUploadCandidate, setLeUploadCandidate] = useState<{ id: string; name?: string } | null>(null);
  const [leUploadDependant, setLeUploadDependant] = useState<{ candidateId: string; visaImmigrationId: string; name?: string } | null>(null);
  const [leCoverLetterCandidate, setLeCoverLetterCandidate] = useState<{ id: string; name?: string } | null>(null);
  const [leCoverLetterDependant, setLeCoverLetterDependant] = useState<{ candidateId: string; visaImmigrationId: string; name?: string } | null>(null);
  const [search, setSearch] = useState("");
  // search is sent to the server (whole batch), so it is debounced
  const [debouncedSearch, setDebouncedSearch] = useState("");
  const [availableNationalities, setAvailableNationalities] = useState<string[]>([]);
  const [nationalityFilter, setNationalityFilter] = useState("all");

  // Removal & Move state
  const [removeTarget, setRemoveTarget] = useState<DieCandidate | null>(null);
  const [removeReason, setRemoveReason] = useState("");
  const [removing, setRemoving] = useState(false);

  const [moveTarget, setMoveTarget] = useState<DieCandidate | null>(null);
  const [openBatches, setOpenBatches] = useState<Array<{ id: string; pcecRefNo: string; batchType: string }>>([]);
  const [batchSearch, setBatchSearch] = useState("");
  const [targetBatchId, setTargetBatchId] = useState("");
  const [moveReason, setMoveReason] = useState("");
  const [moveConflict, setMoveConflict] = useState(false);
  const [keepCoverLetter, setKeepCoverLetter] = useState<"SOURCE" | "TARGET">("SOURCE");
  const [moving, setMoving] = useState(false);
  const [loadingBatches, setLoadingBatches] = useState(false);

  // Visa Team Head resubmission review state
  const [visaReviewTarget, setVisaReviewTarget] = useState<DieCandidate | null>(null);
  const [visaReviewAction, setVisaReviewAction] = useState<"APPROVE" | "REJECT">("APPROVE");
  const [visaReviewNotes, setVisaReviewNotes] = useState("");
  const [submittingVisaReview, setSubmittingVisaReview] = useState(false);

  const handleConfirmVisaReview = async () => {
    if (!visaReviewTarget) return;
    const cId = (visaReviewTarget.id ?? visaReviewTarget.dieRequestCandidateId) as string;
    if (!cId) return;
    setSubmittingVisaReview(true);
    try {
      await reviewPcecResubmissionVisaHead(
        cId,
        visaReviewAction,
        visaReviewNotes || undefined,
      );
      toast.success(
        visaReviewAction === "APPROVE"
          ? "Resubmission approved. Application is now reopened for Division ER."
          : "Resubmission rejected.",
      );
      setVisaReviewTarget(null);
      fetchCandidates();
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Failed to review resubmission");
    } finally {
      setSubmittingVisaReview(false);
    }
  };

  const resolvedBatchType = batchType ?? fetchedBatchType ?? "CANDIDATE";
  const isCandidateBatch = (resolvedBatchType ?? "").toUpperCase() === "CANDIDATE";
  // The last column has a fixed width so the "Generate Invitation Letter" button cannot run into
  // the Onboarding Status column (equal-width columns were too narrow for it).
  const batchGridCols = isCandidateBatch
    ? "grid-cols-[minmax(0,1.6fr)_minmax(0,1.4fr)_minmax(0,1fr)_minmax(0,1fr)_minmax(0,1.2fr)_minmax(0,1fr)_14rem]"
    : "grid-cols-[minmax(0,1.6fr)_minmax(0,1.4fr)_minmax(0,1fr)_minmax(0,1fr)_minmax(0,1.2fr)_14rem]";

  const handleOpenRemove = (item: DieCandidate) => {
    setRemoveTarget(item);
    setRemoveReason("");
  };

  const handleRemoveConfirm = async () => {
    if (!removeTarget) return;
    const cId = removeTarget.id ?? removeTarget.dieRequestCandidateId;
    if (!removeReason.trim()) {
      toast.error("Please enter a reason for removal");
      return;
    }
    setRemoving(true);
    try {
      const res = await removeDieBatchEntry(batchId, {
        candidateId: cId,
        reason: removeReason.trim(),
      });
      if (res?.success) {
        toast.success("Entry removed from batch and cover letter detached");
        setRemoveTarget(null);
        setRemoveReason("");
        fetchCandidates();
        onEntryChanged?.();
      } else {
        toast.error(res?.message || "Failed to remove entry");
      }
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Failed to remove entry");
    } finally {
      setRemoving(false);
    }
  };

  const handleOpenMove = async (item: DieCandidate) => {
    setMoveTarget(item);
    setTargetBatchId("");
    setBatchSearch("");
    setMoveReason("");
    setMoveConflict(false);
    setKeepCoverLetter("SOURCE");
    setLoadingBatches(true);
    try {
      const res = await getOpenDieBatches(resolvedBatchType);
      if (res?.success && Array.isArray(res?.data)) {
        setOpenBatches(res.data.filter((b) => b.id !== batchId));
      } else {
        setOpenBatches([]);
      }
    } catch {
      setOpenBatches([]);
      toast.error("Failed to load open batches");
    } finally {
      setLoadingBatches(false);
    }
  };

  const handleMoveConfirm = async () => {
    if (!moveTarget || !targetBatchId) {
      toast.error("Please select a target batch");
      return;
    }
    const cId = moveTarget.id ?? moveTarget.dieRequestCandidateId;
    const isWoApproved = moveTarget.isPcecApproved || moveTarget.pcecApprovalStatus === "APPROVED";
    if (isWoApproved && !moveReason.trim()) {
      toast.error("Reason is mandatory for moving an approved Work Order entry");
      return;
    }
    setMoving(true);
    try {
      const res = await moveDieBatchEntry(batchId, {
        targetBatchId,
        candidateId: cId,
        keepCoverLetter: moveConflict ? keepCoverLetter : undefined,
        reason: moveReason.trim() || undefined,
      });

      if (res?.conflict) {
        setMoveConflict(true);
        toast("Target batch has a different PCEC document. Please choose which one to keep.");
        setMoving(false);
        return;
      }

      if (res?.success) {
        toast.success("Entry successfully moved to target batch");
        setMoveTarget(null);
        setTargetBatchId("");
        setMoveReason("");
        setMoveConflict(false);
        fetchCandidates();
        onEntryChanged?.();
      } else {
        toast.error(res?.message || "Failed to move entry");
      }
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Failed to move entry");
    } finally {
      setMoving(false);
    }
  };

  const fetchCandidates = useCallback(async () => {
    setLoading(true);
    try {
      const res = await getDieBatchCandidates(batchId, page, limit, {
        search: debouncedSearch,
        nationality: nationalityFilter,
      });
      const raw =
        res && typeof res === "object" && "data" in res
          ? (res as { data?: { candidates?: DieCandidate[]; totalCount?: number; batchType?: string; nationalities?: string[] } }).data
          : null;
      setCandidates(Array.isArray(raw?.candidates) ? raw!.candidates! : []);
      setTotalCount(raw?.totalCount ?? 0);
      if (Array.isArray(raw?.nationalities)) setAvailableNationalities(raw!.nationalities!);
      if (raw?.batchType) setFetchedBatchType(raw.batchType);
    } catch {
      setCandidates([]);
      setTotalCount(0);
      toast.error("Failed to load batch candidates");
    } finally {
      setLoading(false);
    }
  }, [batchId, page, limit, refreshKey, debouncedSearch, nationalityFilter]);

  useEffect(() => { fetchCandidates(); }, [fetchCandidates]);
  useEffect(() => {
    const t = setTimeout(() => setDebouncedSearch(search), 300);
    return () => clearTimeout(t);
  }, [search]);
  useEffect(() => { setPage(1); }, [debouncedSearch, nationalityFilter]);

  // Search and nationality are applied by the server over the whole batch.
  const filteredCandidates = candidates;

  const totalPages = Math.max(1, Math.ceil(totalCount / limit));
  const activeFiltersCount = (search ? 1 : 0) + (nationalityFilter !== "all" ? 1 : 0);

  const clearFilters = () => {
    setSearch("");
    setDebouncedSearch("");
    setNationalityFilter("all");
    setPage(1);
  };

  const handleGenerateLeConfirmation = async (candidateId: string) => {
    setGeneratingLeId(candidateId);
    try {
      const res = await generateInvitationLetter(candidateId);
      if (res?.success !== false) {
        toast.success("Invitation letter generated");
        fetchCandidates();
      } else {
        toast.error(res?.message || "Failed to generate LE confirmation letter");
      }
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Failed to generate LE confirmation letter");
    } finally {
      setGeneratingLeId(null);
    }
  };

  const renderWoStatus = (item: DieCandidate) => {
    const resubStatus = item.pcecResubmissionStatus;
    if (resubStatus === "PENDING_VISA_HEAD") {
      return (
        <Badge className="bg-purple-50 text-purple-700 border-purple-200 gap-1 font-medium text-xs">
          <Clock className="h-3 w-3 text-purple-600" />Resubmission Pending Visa Head
        </Badge>
      );
    }
    if (resubStatus === "PENDING_DIV_HEAD") {
      return (
        <Badge className="bg-amber-50 text-amber-700 border-amber-200 gap-1 font-medium text-xs">
          <Clock className="h-3 w-3 text-amber-600" />Resubmission Pending Div Head
        </Badge>
      );
    }
    if (resubStatus === "REOPENED") {
      return (
        <Badge className="bg-blue-50 text-blue-700 border-blue-200 gap-1 font-medium text-xs">
          <RefreshCw className="h-3 w-3 text-blue-600" />Reopened for Resubmission
        </Badge>
      );
    }
    if (resubStatus === "PENDING_FINAL_DIV_HEAD") {
      return (
        <Badge className="bg-indigo-50 text-indigo-700 border-indigo-200 gap-1 font-medium text-xs">
          <Clock className="h-3 w-3 text-indigo-600" />Pending Final Div Head
        </Badge>
      );
    }

    if (item.isPcecApproved || item.pcecApprovalStatus === "APPROVED") {
      return (
        <Badge className="bg-emerald-50 text-emerald-700 border-emerald-200 gap-1 font-medium text-xs">
          <CheckCircle2 className="h-3 w-3 text-emerald-600" />Approved
        </Badge>
      );
    }
    if (item.isPcecHold || item.pcecApprovalHeldAt) {
      return (
        <Badge className="bg-amber-50 text-amber-700 border-amber-200 gap-1 font-medium text-xs">
          <Clock className="h-3 w-3 text-amber-600" />On Hold / Resubmission Pending
        </Badge>
      );
    }
    if (item.isPcecRejected || item.pcecApprovalStatus === "REJECTED") {
      return (
        <Badge className="bg-red-50 text-red-700 border-red-200 gap-1 font-medium text-xs">
          <X className="h-3 w-3 text-red-600" />Rejected
        </Badge>
      );
    }
    return (
      <Badge variant="outline" className="bg-slate-50 text-slate-600 border-slate-200 gap-1 font-medium text-xs">
        <Clock className="h-3 w-3 text-slate-400" />Pending
      </Badge>
    );
  };

  const renderStatus = (item: DieCandidate) => {
    if (item.hasLePaymentSlip) {
      return (
        <Badge className="bg-emerald-500/15 text-emerald-700 border-emerald-200">
          <CheckCircle2 className="h-3.5 w-3.5 mr-1" />Payment Done
        </Badge>
      );
    }
    if (item.hasLeConfirmationLetter && !item.hasLePaymentSlip) {
      return (
        <Badge className="bg-amber-500/15 text-amber-700 border-amber-200">
          <FileText className="h-3.5 w-3.5 mr-1" />Pending Payment
        </Badge>
      );
    }
    if (item.hasLeCoverLetter && !item.hasLeConfirmationLetter) {
      return (
        <Badge variant="outline" className="text-slate-600 border-slate-300">
          Confirmation Pending
        </Badge>
      );
    }
    return (
      <Badge variant="outline" className="text-blue-600 border-blue-300 bg-blue-50">
        LE Cover Letter Pending
      </Badge>
    );
  };

  const renderAction = (item: DieCandidate) => {
    const cId = item.id ?? item.dieRequestCandidateId ?? "";
    const isGenerating = generatingLeId === cId;

    let mainButton: React.ReactNode = null;

    const isWoHeldOrRejected =
      !!item.isPcecHold ||
      !!item.pcecApprovalHeldAt ||
      !!item.isPcecRejected ||
      item.pcecApprovalStatus === "REJECTED";

    if (readOnly) {
      if (item.hasLePaymentSlip) {
        mainButton = <Badge variant="outline" className="bg-emerald-50 text-emerald-700 border-emerald-200">Payment Done</Badge>;
      } else if (item.hasLeConfirmationLetter && !item.hasLePaymentSlip) {
        mainButton = <Badge variant="outline" className="bg-amber-50 text-amber-700 border-amber-200">Pending Payment</Badge>;
      }
    } else if (isWoHeldOrRejected || item.hasLePaymentSlip) {
      mainButton = null;
    } else if (item.hasLeConfirmationLetter && !item.hasLePaymentSlip) {
      mainButton = (
        <Button
          size="sm"
          onClick={(e) => { e.stopPropagation(); setLeUploadCandidate({ id: cId, name: item.fullName ?? undefined }); }}
          className="gap-1.5 h-8 px-3 cursor-pointer text-amber-700 border-amber-200 bg-amber-50 hover:bg-amber-100 text-xs"
        >
          <Upload className="h-3.5 w-3.5" />LE Payment
        </Button>
      );
    } else if (item.hasLeCoverLetter && !item.hasLeConfirmationLetter) {
      const allDependantsHaveCoverLetter = (item.visaImmigration ?? []).every((dep) => dep.hasLeCoverLetter);
      mainButton = (
        <Button
          size="sm"
          onClick={(e) => { e.stopPropagation(); handleGenerateLeConfirmation(cId); }}
          disabled={isGenerating || !allDependantsHaveCoverLetter}
          title={!allDependantsHaveCoverLetter ? "All dependants must have their LE cover letter uploaded first" : undefined}
          className="gap-1.5 h-8 px-3 bg-indigo-600 hover:bg-indigo-700 text-white text-xs disabled:opacity-50 disabled:cursor-not-allowed"
        >
          {isGenerating ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <FileText className="h-3.5 w-3.5" />}
          Generate Invitation Letter
        </Button>
      );
    } else {
      mainButton = (
        <Button
          size="sm"
          onClick={(e) => { e.stopPropagation(); setLeCoverLetterCandidate({ id: cId, name: item.fullName ?? undefined }); }}
          className="gap-1.5 h-8 px-3 cursor-pointer text-blue-700 border-blue-200 bg-blue-50 hover:bg-blue-100 text-xs"
        >
          <Upload className="h-3.5 w-3.5" />Upload LE Cover Letter
        </Button>
      );
    }

    return (
      <div className="flex items-center gap-1.5 justify-start">
        {mainButton}
        <DropdownMenu>
          <DropdownMenuTrigger asChild>
            <Button variant="ghost" size="sm" className="h-8 w-8 p-0 text-slate-500 hover:text-slate-700">
              <MoreVertical className="h-4 w-4" />
            </Button>
          </DropdownMenuTrigger>
          <DropdownMenuContent align="end" className="w-48">
            <DropdownMenuItem
              onClick={(e) => {
                e.stopPropagation();
                handleOpenMove(item);
              }}
              className="gap-2 cursor-pointer"
            >
              <ArrowRightLeft className="h-4 w-4 text-blue-600" />
              <span>Move to Batch</span>
            </DropdownMenuItem>
            <DropdownMenuItem
              onClick={(e) => {
                e.stopPropagation();
                handleOpenRemove(item);
              }}
              className="gap-2 cursor-pointer text-red-600 focus:text-red-700 focus:bg-red-50"
            >
              <Trash2 className="h-4 w-4 text-red-600" />
              <span>Remove from Batch</span>
            </DropdownMenuItem>

            {item.pcecResubmissionStatus === "PENDING_VISA_HEAD" && (
              <>
                <DropdownMenuItem
                  onClick={(e) => {
                    e.stopPropagation();
                    setVisaReviewTarget(item);
                    setVisaReviewAction("APPROVE");
                    setVisaReviewNotes("");
                  }}
                  className="gap-2 cursor-pointer text-emerald-600 focus:text-emerald-700"
                >
                  <CheckCircle2 className="h-4 w-4 text-emerald-600" />
                  <span>Approve Resubmission</span>
                </DropdownMenuItem>
                <DropdownMenuItem
                  onClick={(e) => {
                    e.stopPropagation();
                    setVisaReviewTarget(item);
                    setVisaReviewAction("REJECT");
                    setVisaReviewNotes("");
                  }}
                  className="gap-2 cursor-pointer text-red-600 focus:text-red-700"
                >
                  <X className="h-4 w-4 text-red-600" />
                  <span>Reject Resubmission</span>
                </DropdownMenuItem>
              </>
            )}
          </DropdownMenuContent>
        </DropdownMenu>
      </div>
    );
  };

  return (
    <div className="space-y-6 bg-white">
      <Card className="border border-slate-200 shadow-sm rounded-xl overflow-hidden">
        <CardHeader className="border-b border-slate-100 bg-gradient-to-r from-indigo-50/80 to-slate-50/80 px-6 py-5">
          <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
            <div>
              <h2 className="text-lg font-semibold text-gray-900">Batch Candidates</h2>
              <p className="text-sm text-gray-500 mt-0.5">
                Generate LE confirmation letters and upload payment slips for candidates in this DIE batch.
              </p>
            </div>
            <Button variant="outline" size="sm" onClick={fetchCandidates} disabled={loading} className="gap-2 shrink-0">
              <RefreshCw className={`h-4 w-4 ${loading ? "animate-spin" : ""}`} />Refresh
            </Button>
          </div>
          <div className="mt-4 flex flex-wrap items-center gap-3">
            <div className="relative">
              <Search className="absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
              <Input
                placeholder="Search by name, email, employee ID..."
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                className="h-9 w-64 pl-9 border-slate-200"
              />
            </div>
            <Select value={nationalityFilter} onValueChange={setNationalityFilter}>
              <SelectTrigger className="h-9 w-40 border-slate-200">
                <Filter className="h-3.5 w-3.5 text-slate-500 mr-1.5" />
                <SelectValue placeholder="Nationality" />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="all">All nationalities</SelectItem>
                {availableNationalities.map((n) => (
                  <SelectItem key={n} value={n}>{n}</SelectItem>
                ))}
              </SelectContent>
            </Select>
            {activeFiltersCount > 0 && (
              <Button variant="ghost" size="sm" onClick={clearFilters} className="h-9 text-slate-600">
                <X className="h-4 w-4 mr-1" />Clear filters ({activeFiltersCount})
              </Button>
            )}
          </div>
        </CardHeader>
        <CardContent className="p-0">
          {loading ? (
            <div className="p-12 flex items-center justify-center">
              <Loader2 className="h-10 w-10 animate-spin text-indigo-500" />
            </div>
          ) : (
            <>
              {filteredCandidates.length === 0 ? (
                <div className="p-12 flex flex-col items-center justify-center text-center">
                  <Users className="h-12 w-12 text-slate-300 mb-3" />
                  <p className="text-sm text-gray-600">{activeFiltersCount > 0 ? "No candidates match your search." : "No candidates in this batch."}</p>
                </div>
              ) : (
                <div className="overflow-x-auto">
                  <div className="min-w-[68rem]">
                  <div className={`grid ${batchGridCols} gap-4 px-4 py-3 border-b border-gray-200 text-sm font-medium text-gray-700 bg-slate-50/80`}>
                    <div>Candidate</div>
                    <div>Designation</div>
                    <div>Nationality</div>
                    <div>WO Status</div>
                    <div>Process Status</div>
                    {isCandidateBatch && <div>Onboarding Status</div>}
                    <div className="text-left">Actions</div>
                  </div>
                  {filteredCandidates.map((item, i) => {
                    const deps = item.visaImmigration ?? [];
                    return (
                      <div key={item.dieRequestCandidateId} className={`border-b border-slate-100 last:border-0 ${i % 2 === 1 ? "bg-gray-50" : ""}`}>
                        <div className={`grid ${batchGridCols} gap-4 px-4 py-4 items-center`}>
                          <div className="flex items-center gap-3 min-w-0">
                            <Avatar className="h-10 w-10 border border-blue-100 shrink-0">
                              <AvatarFallback className="bg-blue-50 text-blue-600 font-medium">
                                {getInitials(item.fullName ?? "")}
                              </AvatarFallback>
                            </Avatar>
                            <div className="min-w-0">
                              <div className="font-medium text-gray-900 text-sm break-words">{item.fullName ?? "—"}</div>
                              <div className="text-xs text-gray-500 flex items-center gap-1.5 mt-0.5 min-w-0">
                                <FileText className="h-3 w-3 shrink-0" />
                                <span className="truncate" title={item.employeeId || item.nicOrPassport || "N/A"}>
                                  {item.employeeId || item.nicOrPassport || "N/A"}
                                </span>
                              </div>
                            </div>
                          </div>
                          <div className="text-sm text-gray-700 min-w-0 break-words">{item.designation?.title || "—"}</div>
                          <div className="text-sm text-gray-600 min-w-0 break-words">{item.nationality ?? "—"}</div>
                          <div className="min-w-0">{renderWoStatus(item)}</div>
                          <div className="min-w-0">{renderStatus(item)}</div>
                          {isCandidateBatch && (
                            <div className="min-w-0">
                              {(() => {
                                const status = item.onboardingFormStatus;
                                if (!status) return <span className="text-sm text-gray-400">—</span>;
                                return (
                                  <Badge
                                    variant="outline"
                                    className={`text-xs font-medium capitalize ${
                                      onboardingStatusStyles[status] || "bg-gray-50 text-gray-700 border-gray-200"
                                    }`}
                                  >
                                    {status.toLowerCase().replace(/_/g, " ")}
                                  </Badge>
                                );
                              })()}
                            </div>
                          )}
                          <div className="flex justify-start">{renderAction(item)}</div>
                        </div>
                        {deps.map((dep) => (
                          <div key={dep.id} className={`grid ${batchGridCols} gap-4 px-4 py-3 items-center border-t border-dashed border-slate-200 bg-slate-50/70 pl-16`}>
                            <div className="flex items-center gap-3">
                              <Avatar className="h-8 w-8 border border-slate-200 shrink-0">
                                <AvatarFallback className="bg-slate-100 text-slate-500 text-xs font-medium">
                                  {getInitials(dep.passportFullName ?? "")}
                                </AvatarFallback>
                              </Avatar>
                              <div>
                                <div className="font-medium text-gray-800 text-sm">{dep.passportFullName || "—"}</div>
                                <div className="text-xs text-gray-500 flex items-center gap-1.5 mt-0.5">
                                  <FileText className="h-3 w-3" />{dep.passportNumber || "N/A"}
                                </div>
                              </div>
                            </div>
                            <div className="text-sm text-gray-600 capitalize">{dep.relationWithCandidate.toLowerCase()}</div>
                            <div className="text-sm text-gray-600">{dep.passportNationality || "—"}</div>
                            <div>{renderWoStatus(item)}</div>
                            <div>
                              {dep.hasLePaymentSlip ? (
                                <Badge className="bg-emerald-500/15 text-emerald-700 border-emerald-200">
                                  <CheckCircle2 className="h-3.5 w-3.5 mr-1" />Payment Done
                                </Badge>
                              ) : dep.hasLeConfirmationLetter ? (
                                <Badge className="bg-amber-500/15 text-amber-700 border-amber-200">
                                  <FileText className="h-3.5 w-3.5 mr-1" />Pending Payment
                                </Badge>
                              ) : dep.hasLeCoverLetter ? (
                                <Badge variant="outline" className="text-slate-600 border-slate-300">Confirmation Pending</Badge>
                              ) : (
                                <Badge variant="outline" className="text-blue-600 border-blue-300 bg-blue-50">LE Cover Letter Pending</Badge>
                              )}
                            </div>
                            {isCandidateBatch && (
                              <div>
                                <span className="text-sm text-gray-400">—</span>
                              </div>
                            )}
                            <div>
                              {!readOnly && !dep.hasLePaymentSlip && dep.hasLeConfirmationLetter && (
                                <Button
                                  size="sm"
                                  onClick={(e) => { e.stopPropagation(); setLeUploadDependant({ candidateId: dep.candidateId, visaImmigrationId: dep.id, name: dep.passportFullName ?? undefined }); }}
                                  className="gap-1.5 h-8 px-3 cursor-pointer text-amber-700 border-amber-200 bg-amber-50 hover:bg-amber-100 text-xs"
                                >
                                  <Upload className="h-3.5 w-3.5" />LE Payment
                                </Button>
                              )}
                              {!readOnly && !dep.hasLeCoverLetter && (
                                <Button
                                  size="sm"
                                  onClick={(e) => { e.stopPropagation(); setLeCoverLetterDependant({ candidateId: dep.candidateId, visaImmigrationId: dep.id, name: dep.passportFullName ?? undefined }); }}
                                  className="gap-1.5 h-8 px-3 cursor-pointer text-blue-700 border-blue-200 bg-blue-50 hover:bg-blue-100 text-xs"
                                >
                                  <Upload className="h-3.5 w-3.5" />Upload LE Cover Letter
                                </Button>
                              )}
                            </div>
                          </div>
                        ))}
                      </div>
                    );
                  })}
                  </div>
                </div>
              )}
              {totalCount > 0 && (
                <PaginationComponent
                  currentPage={page}
                  totalPages={totalPages}
                  itemsPerPage={limit}
                  totalItems={totalCount}
                  onPageChange={setPage}
                  onItemsPerPageChange={(v) => { setLimit(v); setPage(1); }}
                  itemsPerPageOptions={PAGE_SIZE_OPTIONS}
                  showItemsPerPage
                  showInfo
                />
              )}
            </>
          )}
        </CardContent>
      </Card>

      <LeCoverLetterUploadDialog
        open={!!leCoverLetterCandidate}
        onOpenChange={(open) => !open && setLeCoverLetterCandidate(null)}
        candidateId={leCoverLetterCandidate?.id ?? ""}
        candidateName={leCoverLetterCandidate?.name}
        onSuccess={fetchCandidates}
      />
      <LeCoverLetterUploadDialog
        open={!!leCoverLetterDependant}
        onOpenChange={(open) => !open && setLeCoverLetterDependant(null)}
        candidateId={leCoverLetterDependant?.candidateId ?? ""}
        visaImmigrationId={leCoverLetterDependant?.visaImmigrationId}
        candidateName={leCoverLetterDependant?.name}
        onSuccess={fetchCandidates}
      />
      <LePaymentUploadDialog
        open={!!leUploadCandidate}
        onOpenChange={(open) => !open && setLeUploadCandidate(null)}
        candidateId={leUploadCandidate?.id ?? ""}
        candidateName={leUploadCandidate?.name}
        onSuccess={fetchCandidates}
      />
      <LePaymentUploadDialog
        open={!!leUploadDependant}
        onOpenChange={(open) => !open && setLeUploadDependant(null)}
        candidateId={leUploadDependant?.candidateId ?? ""}
        visaImmigrationId={leUploadDependant?.visaImmigrationId}
        candidateName={leUploadDependant?.name}
        onSuccess={fetchCandidates}
      />

      {/* Remove from DIE Batch Dialog */}
      <Dialog open={!!removeTarget} onOpenChange={(open) => !open && setRemoveTarget(null)}>
        <DialogContent className="sm:max-w-md">
          <DialogHeader>
            <DialogTitle className="flex items-center gap-2 text-red-600">
              <Trash2 className="h-5 w-5" />
              Remove Entry from DIE Batch
            </DialogTitle>
            <DialogDescription>
              Are you sure you want to remove <strong>{removeTarget?.fullName}</strong> from this DIE batch?
            </DialogDescription>
          </DialogHeader>

          {(removeTarget?.isPcecApproved || removeTarget?.pcecApprovalStatus === "APPROVED") && (
            <div className="p-3 bg-amber-50 border border-amber-200 rounded-lg flex items-start gap-2.5 text-xs text-amber-800">
              <AlertTriangle className="h-4 w-4 text-amber-600 shrink-0 mt-0.5" />
              <div>
                <strong>Notice:</strong> This Work Order has already been approved by Division. Removing this entry will detach the PCEC cover letter, reset their status to &ldquo;Pending PCEC&rdquo;, and notify the Division ER. A removal reason is mandatory.
              </div>
            </div>
          )}

          <div className="space-y-2 py-2">
            <Label htmlFor="remove-reason" className="text-sm font-medium">
              Reason for Removal <span className="text-red-500">*</span>
            </Label>
            <Textarea
              id="remove-reason"
              placeholder="Explain why this entry was removed or selected by mistake..."
              value={removeReason}
              onChange={(e) => setRemoveReason(e.target.value)}
              rows={3}
              className="resize-none text-sm"
            />
          </div>

          <DialogFooter className="gap-2">
            <Button variant="outline" onClick={() => setRemoveTarget(null)} disabled={removing}>
              Cancel
            </Button>
            <Button
              onClick={handleRemoveConfirm}
              disabled={removing}
              className="bg-red-600 hover:bg-red-700 text-white"
            >
              {removing ? <Loader2 className="h-4 w-4 animate-spin mr-1.5" /> : null}
              Confirm Removal
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      {/* Move to another DIE Batch Dialog */}
      <Dialog open={!!moveTarget} onOpenChange={(open) => !open && setMoveTarget(null)}>
        <DialogContent className="sm:max-w-md">
          <DialogHeader>
            <DialogTitle className="flex items-center gap-2 text-indigo-600">
              <ArrowRightLeft className="h-5 w-5" />
              Move Entry to Another Batch
            </DialogTitle>
            <DialogDescription>
              Move <strong>{moveTarget?.fullName}</strong> to an open DIE batch.
            </DialogDescription>
          </DialogHeader>

          <div className="space-y-4 py-2">
            <div className="space-y-1.5">
              <Label className="text-sm font-medium">Select Target Batch</Label>
              {loadingBatches ? (
                <div className="flex items-center gap-2 text-xs text-slate-500">
                  <Loader2 className="h-3.5 w-3.5 animate-spin" /> Loading batches...
                </div>
              ) : openBatches.length === 0 ? (
                <p className="text-xs text-amber-600">No other open DIE batches found.</p>
              ) : (
                <div className="space-y-2">
                  <div className="relative">
                    <Search className="absolute left-2.5 top-1/2 -translate-y-1/2 h-3.5 w-3.5 text-slate-400" />
                    <Input
                      placeholder="Search open batches by PCEC Ref No..."
                      value={batchSearch}
                      onChange={(e) => setBatchSearch(e.target.value)}
                      className="pl-8 h-8 text-xs"
                    />
                  </div>
                  <div className="max-h-48 overflow-y-auto rounded-md border border-slate-200 divide-y divide-slate-100">
                    {(() => {
                      const q = batchSearch.toLowerCase().trim();
                      const filtered = q
                        ? openBatches.filter((b) =>
                            (b.pcecRefNo || b.id).toLowerCase().includes(q),
                          )
                        : openBatches;
                      if (filtered.length === 0) {
                        return (
                          <p className="py-4 text-center text-xs text-slate-400">
                            No matching open batches
                          </p>
                        );
                      }
                      return filtered.map((b) => {
                        const selected = b.id === targetBatchId;
                        return (
                          <button
                            key={b.id}
                            type="button"
                            onClick={() => setTargetBatchId(b.id)}
                            className={`w-full flex items-center justify-between px-3 py-2 text-left text-xs transition-colors ${
                              selected
                                ? "bg-indigo-50 text-indigo-700 font-medium"
                                : "hover:bg-slate-50 text-slate-700"
                            }`}
                          >
                            <span>
                              {b.pcecRefNo || b.id.slice(0, 8)}{" "}
                              <span className="text-slate-400">({b.batchType})</span>
                            </span>
                            {selected && <CheckCircle2 className="h-3.5 w-3.5 text-indigo-600 shrink-0" />}
                          </button>
                        );
                      });
                    })()}
                  </div>
                </div>
              )}
            </div>

            {moveConflict && (
              <div className="p-3 bg-amber-50 border border-amber-200 rounded-lg space-y-2 text-xs text-amber-900">
                <div className="flex items-start gap-2">
                  <AlertTriangle className="h-4 w-4 text-amber-600 shrink-0 mt-0.5" />
                  <span>The target batch has a different PCEC cover letter document. Which document would you like to keep?</span>
                </div>
                <div className="space-y-1.5 pl-6">
                  <label className="flex items-center gap-2 cursor-pointer font-medium">
                    <input
                      type="radio"
                      name="keepCoverLetter"
                      value="SOURCE"
                      checked={keepCoverLetter === "SOURCE"}
                      onChange={() => setKeepCoverLetter("SOURCE")}
                    />
                    Keep Current Document
                  </label>
                  <label className="flex items-center gap-2 cursor-pointer font-medium">
                    <input
                      type="radio"
                      name="keepCoverLetter"
                      value="TARGET"
                      checked={keepCoverLetter === "TARGET"}
                      onChange={() => setKeepCoverLetter("TARGET")}
                    />
                    Use Target Batch&apos;s Document
                  </label>
                </div>
              </div>
            )}

            {(moveTarget?.isPcecApproved || moveTarget?.pcecApprovalStatus === "APPROVED") && (
              <div className="space-y-2">
                <Label htmlFor="move-reason" className="text-sm font-medium">
                  Reason for Move <span className="text-red-500">*</span>
                </Label>
                <Textarea
                  id="move-reason"
                  placeholder="Explain why this approved Work Order entry is being moved..."
                  value={moveReason}
                  onChange={(e) => setMoveReason(e.target.value)}
                  rows={2}
                  className="resize-none text-sm"
                />
              </div>
            )}
          </div>

          <DialogFooter className="gap-2">
            <Button variant="outline" onClick={() => setMoveTarget(null)} disabled={moving}>
              Cancel
            </Button>
            <Button
              onClick={handleMoveConfirm}
              disabled={moving || !targetBatchId}
              className="bg-indigo-600 hover:bg-indigo-700 text-white"
            >
              {moving ? <Loader2 className="h-4 w-4 animate-spin mr-1.5" /> : null}
              Confirm Move
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      {/* Visa Team Head Resubmission Review Dialog */}
      <Dialog
        open={!!visaReviewTarget}
        onOpenChange={(open) => {
          if (!open && !submittingVisaReview) setVisaReviewTarget(null);
        }}
      >
        <DialogContent className="max-w-md">
          <DialogHeader>
            <DialogTitle
              className={`flex items-center gap-2 ${
                visaReviewAction === "APPROVE" ? "text-emerald-600" : "text-red-600"
              }`}
            >
              {visaReviewAction === "APPROVE" ? (
                <CheckCircle2 className="w-5 h-5" />
              ) : (
                <X className="w-5 h-5" />
              )}
              {visaReviewAction === "APPROVE"
                ? "Approve Resubmission & Reopen Application"
                : "Reject Resubmission"}
            </DialogTitle>
          </DialogHeader>

          <div className="py-2 space-y-3">
            <p className="text-sm text-gray-700">
              Candidate: <span className="font-semibold">{visaReviewTarget?.fullName}</span>
            </p>
            {visaReviewTarget?.pcecResubmissionReason && (
              <div className="p-3 bg-gray-50 border rounded-lg text-xs space-y-1">
                <p className="font-medium text-gray-500">Resubmission Reason from Division ER:</p>
                <p className="text-gray-800">{String(visaReviewTarget.pcecResubmissionReason)}</p>
              </div>
            )}
            <p className="text-xs text-gray-500">
              {visaReviewAction === "APPROVE"
                ? "Approving this will reopen the application, allowing the Division ER to update information and resubmit for Division Head approval."
                : "Rejecting this will mark the resubmission as rejected."}
            </p>
            <div className="space-y-1">
              <label className="text-xs font-medium text-gray-700">Review Notes (optional)</label>
              <Textarea
                placeholder="Add review notes..."
                value={visaReviewNotes}
                onChange={(e) => setVisaReviewNotes(e.target.value)}
                rows={3}
                className="resize-none"
              />
            </div>
          </div>

          <DialogFooter className="gap-2">
            <Button
              variant="outline"
              onClick={() => setVisaReviewTarget(null)}
              disabled={submittingVisaReview}
            >
              Cancel
            </Button>
            <Button
              onClick={handleConfirmVisaReview}
              disabled={submittingVisaReview}
              className={
                visaReviewAction === "APPROVE"
                  ? "bg-emerald-600 hover:bg-emerald-700 text-white gap-1.5"
                  : "bg-red-600 hover:bg-red-700 text-white gap-1.5"
              }
            >
              {submittingVisaReview ? (
                <Loader2 className="w-4 h-4 animate-spin" />
              ) : visaReviewAction === "APPROVE" ? (
                <CheckCircle2 className="w-4 h-4" />
              ) : (
                <X className="w-4 h-4" />
              )}
              Confirm {visaReviewAction === "APPROVE" ? "Approval" : "Rejection"}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  );
}
