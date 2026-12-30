"use client";

import React, { useState, useEffect, useMemo, useRef, useCallback } from "react";
import { useRouter } from "next/navigation";
import { getAllCandidateByExecutive, bulkApproveCandidates, bulkGmApproveCandidates, bulkApproveCandidatesInBatches, bulkRequestCorrection, getExecutiveDivisions, getExecutiveSubdivisions, type ExecutiveDivision, type ExecutiveSubdivision } from "@/api/executives";
import { listUserDocuments, getUserDocumentViewUrl, type UserDocument } from "@/api/user-documents";
import { Card, CardContent } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import {
  Mail,
  Building,
  Calendar,
  Eye,
  FileSignature,
  Upload,
  FileUp,
  X,
  CheckCircle2,
  RotateCcw,
  ShieldAlert,
  Clock,
  Loader2,
  Search,
} from "lucide-react";
import ReusableTable from "@/components/modules/executive/ui/data-table";
import PaginationComponent from "@/components/modules/division-head/ui/PaginationComponent";
import { CandidateOnboardingStatus } from "@/types/candidate-onboarding-status";
import { slugify } from "@/utils/slug-id";
import {
  getCandidateWorkflowGroup,
  getMixedWorkflowWarning,
  CORRECTION_TARGET_ROLES_BY_GROUP,
} from "@/utils/candidate-workflow-group";
import toast from "react-hot-toast";
import { showBulkApprovalSummary } from "@/utils/bulk-approval-summary";
import { Avatar, AvatarFallback } from "@/components/ui/avatar";

interface Candidate {
  id: string;
  employeeId: string;
  employeeNo: string | null;
  fullName: string;
  email: string;
  designation: string;
  divisionCode: string;
  employmentType: string;
  isExpat: boolean;
  /** Expat sub-type: distinguishes which visa workflow the candidate is on ("LE"/"ENTRY_VISA" share one workflow, "POEA" uses another). Absent for local candidates. */
  entryType?: "LE" | "ENTRY_VISA" | "POEA" | null;
  commencementDate: string;
  updatedAt: string;
  status: string;
  profilePhotoUrl?: string | null;
  pendingAtRole?: string;
}

interface GeneralHRApprovalListPageProps {
  /** Which step to show: "SENIOR_MANAGER_HR" for SM_HR approvals, "GM" for GM approvals */
  pendingAtRole: "SENIOR_MANAGER_HR" | "GM";
}

function toDisplayText(value: unknown): string {
  if (value == null) return "";
  if (typeof value === "string") return value;
  if (typeof value === "number") return String(value);
  if (typeof value === "object" && "title" in (value as Record<string, unknown>))
    return String((value as { title: unknown }).title ?? "");
  if (typeof value === "object" && "name" in (value as Record<string, unknown>))
    return String((value as { name: unknown }).name ?? "");
  return String(value);
}

function getDivisionDisplayName(code: string): string {
  const map: Record<string, string> = {
    ADMIN: "Administration",
    HR: "Human Resources",
    FIN: "Finance",
    OPS: "Operations",
    IT: "Information Technology",
    VISA: "Visa Operations",
  };
  return map[code] ?? code;
}

function getStartDate(item: Candidate): string {
  if (!item.commencementDate) return "—";
  return new Date(item.commencementDate).toLocaleDateString("en-US", {
    month: "short",
    day: "numeric",
    year: "numeric",
  });
}

const StatusBadge = ({ status }: { status: string }) => {
  const config: Record<string, { bg: string; text: string; border: string; label: string }> = {
    IN_PROGRESS: { bg: "bg-blue-50", text: "text-blue-700", border: "border-blue-200", label: "In Progress" },
    PENDING: { bg: "bg-amber-50", text: "text-amber-700", border: "border-amber-200", label: "Pending" },
  };
  const { bg, text, border, label } = config[status] ?? {
    bg: "bg-gray-50", text: "text-gray-700", border: "border-gray-200",
    label: status.replace(/_/g, " "),
  };
  return (
    <Badge variant="outline" className={`${bg} ${text} ${border} font-normal px-3 py-1`}>
      {label}
    </Badge>
  );
};

const AvatarWithPhoto = ({ name, profilePhotoUrl }: { name: string; profilePhotoUrl?: string | null }) => (
  <Avatar className="h-8 w-8">
    {profilePhotoUrl ? (
      <img src={profilePhotoUrl} alt={name} className="h-8 w-8 rounded-full object-cover" referrerPolicy="no-referrer" />
    ) : (
      <AvatarFallback className="bg-gradient-to-br from-blue-100 to-indigo-100 text-blue-700 text-xs font-semibold">
        {name?.split(" ").map((n) => n[0]).join("").toUpperCase().slice(0, 2)}
      </AvatarFallback>
    )}
  </Avatar>
);

export default function GeneralHRApprovalListPage({ pendingAtRole }: GeneralHRApprovalListPageProps) {
  const router = useRouter();
  const isSMHR = pendingAtRole === "SENIOR_MANAGER_HR";

  const [candidates, setCandidates] = useState<Candidate[]>([]);
  const [isLoading, setIsLoading] = useState(true);
  const [fetchError, setFetchError] = useState<string | null>(null);
  const [search, setSearch] = useState("");
  const [debouncedSearch, setDebouncedSearch] = useState("");
  const [currentPage, setCurrentPage] = useState(1);
  const [itemsPerPage, setItemsPerPage] = useState(10);
  const [totalItems, setTotalItems] = useState(0);
  const [expatFilter, setExpatFilter] = useState("all");
  const [divisionFilter, setDivisionFilter] = useState("all");
  const [filterOptions, setFilterOptions] = useState<{ divisions: string[]; employmentTypes: string[] }>({ divisions: [], employmentTypes: [] });
  const [allDivisions, setAllDivisions] = useState<ExecutiveDivision[]>([]);
  const [subdivisionFilter, setSubdivisionFilter] = useState("all");
  const [allSubdivisions, setAllSubdivisions] = useState<ExecutiveSubdivision[]>([]);
  const [subdivisionsLoading, setSubdivisionsLoading] = useState(false);

  // Bulk approval state (SM_HR only)
  const [selectedIds, setSelectedIds] = useState<Set<string>>(new Set());
  const [bulkModalOpen, setBulkModalOpen] = useState(false);
  const [bulkComment, setBulkComment] = useState("");
  const [bulkSignatureFile, setBulkSignatureFile] = useState<File | null>(null);
  const [bulkFileName, setBulkFileName] = useState("");
  const [bulkLoading, setBulkLoading] = useState(false);
  const [bulkProgress, setBulkProgress] = useState<{ processed: number; total: number } | null>(null);
  const [profileSignUrl, setProfileSignUrl] = useState<string | null>(null);
  const [profileSignLoading, setProfileSignLoading] = useState(false);
  const bulkFileInputRef = useRef<HTMLInputElement>(null);

  // Bulk request correction state (SM_HR only)
  const [correctionModalOpen, setCorrectionModalOpen] = useState(false);
  const [correctionTargetRole, setCorrectionTargetRole] = useState("");
  const [correctionComment, setCorrectionComment] = useState("");
  const [correctionLoading, setCorrectionLoading] = useState(false);
  const [correctionRoleOptions, setCorrectionRoleOptions] = useState<
    { value: string; label: string }[]
  >([]);

  useEffect(() => {
    const t = setTimeout(() => setDebouncedSearch(search), 350);
    return () => clearTimeout(t);
  }, [search]);

  useEffect(() => { setCurrentPage(1); }, [debouncedSearch, expatFilter, divisionFilter, subdivisionFilter]);

  useEffect(() => {
    getExecutiveDivisions().then(setAllDivisions);
  }, []);

  useEffect(() => {
    setSubdivisionFilter("all");
    setAllSubdivisions([]);
    if (divisionFilter === "all") return;
    setSubdivisionsLoading(true);
    getExecutiveSubdivisions(divisionFilter)
      .then(setAllSubdivisions)
      .finally(() => setSubdivisionsLoading(false));
  }, [divisionFilter]);

  useEffect(() => {
    if (!bulkModalOpen) return;
    setProfileSignLoading(true);
    setProfileSignUrl(null);
    listUserDocuments()
      .then(async (res: { success?: boolean; data?: UserDocument[]; documents?: UserDocument[] }) => {
        const list = Array.isArray(res?.data) ? res.data : Array.isArray(res?.documents) ? res.documents : [];
        const first = list[0];
        const urlFromList = first?.fileUrl ?? (first as { signedUrl?: string })?.signedUrl;
        if (urlFromList) { setProfileSignUrl(urlFromList); return; }
        if (first?.id) {
          try { setProfileSignUrl(await getUserDocumentViewUrl(first.id)); } catch { setProfileSignUrl(null); }
        } else { setProfileSignUrl(null); }
      })
      .catch(() => setProfileSignUrl(null))
      .finally(() => setProfileSignLoading(false));
  }, [bulkModalOpen]);

  const fetchCandidates = useCallback(async () => {
    setIsLoading(true);
    setFetchError(null);
    try {
      const response = await getAllCandidateByExecutive({
        status: CandidateOnboardingStatus.PENDING,
        pendingAtRole,
        page: currentPage,
        limit: itemsPerPage,
        search: debouncedSearch.trim() || undefined,
        isExpat: expatFilter !== "all" ? (expatFilter === "expat" ? "EXPAT" : "LOCAL") : undefined,
        divisionCode: divisionFilter !== "all" ? divisionFilter : undefined,
        subdivisionCode: subdivisionFilter !== "all" ? subdivisionFilter : undefined,
      });
      const raw = (response as { data?: unknown }).data;
      const list = Array.isArray(raw) ? raw : [];
      const pagination = (response as { pagination?: { total?: number } }).pagination;
      const options = (response as { filterOptions?: { divisions: string[]; employmentTypes: string[] } }).filterOptions;
      setCandidates(list.map((c) => {
        const v = c as Record<string, unknown>;
        return {
          ...v,
          designation: toDisplayText(v.designation),
          divisionCode: toDisplayText(v.divisionCode),
          employmentType: toDisplayText(v.employmentType),
          status: v.status ? toDisplayText(v.status) : (v.status as string),
        } as Candidate;
      }));
      setTotalItems(pagination?.total ?? list.length);
      if (options) setFilterOptions(options);
    } catch {
      setFetchError("Failed to load candidates");
    } finally {
      setIsLoading(false);
    }
  }, [currentPage, itemsPerPage, debouncedSearch, pendingAtRole, expatFilter, divisionFilter, subdivisionFilter]);

  useEffect(() => { fetchCandidates(); }, [fetchCandidates]);

  // Selection is scoped to the currently-loaded page, same as `allPageSelected` below —
  // clear it whenever the page or filters change so stale ids never linger.
  useEffect(() => {
    setSelectedIds(new Set());
  }, [currentPage, debouncedSearch, expatFilter, divisionFilter, subdivisionFilter]);

  const detailsHref = (item: Candidate) =>
    `/executive/pending/${item.id}?name=${encodeURIComponent(slugify(item.fullName || ""))}`;

  // Bulk select helpers
  const allPageSelected = candidates.length > 0 && candidates.every((c) => selectedIds.has(c.id));
  const somePageSelected = candidates.some((c) => selectedIds.has(c.id)) && !allPageSelected;

  const selectedCandidates = useMemo(
    () => candidates.filter((c) => selectedIds.has(c.id)),
    [candidates, selectedIds],
  );
  const selectedWorkflowGroups = useMemo(
    () => new Set(selectedCandidates.map(getCandidateWorkflowGroup)),
    [selectedCandidates],
  );
  const hasMixedWorkflowSelection = selectedWorkflowGroups.size > 1;

  // Warn as soon as the selection spans incompatible workflows (Local vs Expat,
  // or POEA vs LE/Entry Visa within Expat) — the "Request Correction" button is
  // hidden in this state since there's no single valid "send to" role list.
  useEffect(() => {
    if (!hasMixedWorkflowSelection) return;
    toast(getMixedWorkflowWarning(selectedWorkflowGroups), { icon: "⚠️" });
    // Only re-fire when the mixed/non-mixed state itself flips, not on every re-render.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [hasMixedWorkflowSelection]);

  const handleSelectAll = (e: React.ChangeEvent<HTMLInputElement>) => {
    setSelectedIds(e.target.checked ? new Set(candidates.map((c) => c.id)) : new Set());
  };
  const handleToggleSelect = (id: string, e: React.MouseEvent) => {
    e.stopPropagation();
    setSelectedIds((prev) => { const next = new Set(prev); next.has(id) ? next.delete(id) : next.add(id); return next; });
  };

  const closeBulkModal = () => {
    setBulkModalOpen(false);
    setBulkComment("");
    setBulkSignatureFile(null);
    setBulkFileName("");
    if (bulkFileInputRef.current) bulkFileInputRef.current.value = "";
  };

  const handleBulkFileChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    if (file.type !== "image/png") { toast.error("Signature must be a PNG image"); e.target.value = ""; return; }
    if (file.size > 300 * 1024) { toast.error("Signature image must be less than 300KB"); e.target.value = ""; return; }
    setBulkSignatureFile(file);
    setBulkFileName(file.name);
  };

  const handleBulkApprove = async () => {
    if (bulkLoading) return;
    const ids = Array.from(selectedIds);
    const nameById = new Map(candidates.map((c) => [c.id, c.fullName]));
    setBulkLoading(true);
    try {
      const result = await bulkApproveCandidatesInBatches(
        ids,
        bulkComment,
        bulkSignatureFile ?? undefined,
        (processed, total) => setBulkProgress({ processed, total }),
        undefined,
        isSMHR ? bulkApproveCandidates : bulkGmApproveCandidates,
      );
      showBulkApprovalSummary(result, nameById);
    } finally {
      // Whatever happened, the list on screen is now stale — reset and reload it.
      setBulkLoading(false);
      setBulkProgress(null);
      setSelectedIds(new Set());
      closeBulkModal();
      fetchCandidates();
    }
  };

  const closeCorrectionModal = () => {
    setCorrectionModalOpen(false);
    setCorrectionTargetRole("");
    setCorrectionComment("");
    setCorrectionRoleOptions([]);
  };

  /**
   * Bulk correction targets must all belong to the same onboarding workflow
   * (Local / POEA / LE-Entry Visa run through different workflow steps), so
   * this blocks a mixed selection before the modal opens and, for a valid
   * selection, narrows the "Send to" options to that workflow's earlier roles.
   */
  const openCorrectionModal = () => {
    if (hasMixedWorkflowSelection) return;
    const [group] = selectedWorkflowGroups;
    setCorrectionRoleOptions(CORRECTION_TARGET_ROLES_BY_GROUP[group ?? "LOCAL"]);
    setCorrectionModalOpen(true);
  };

  const handleBulkRequestCorrection = async () => {
    if (!correctionTargetRole || !correctionComment.trim()) return;
    setCorrectionLoading(true);
    try {
      const res = await bulkRequestCorrection(
        Array.from(selectedIds),
        correctionTargetRole,
        correctionComment,
      );
      const typed = res as { success?: boolean; message?: string; data?: { success?: boolean; message?: string } };
      if (typed?.data?.success === true || typed?.success === true) {
        toast.success(`Correction requested for ${selectedIds.size} candidate(s)`);
        closeCorrectionModal();
        setSelectedIds(new Set());
        fetchCandidates();
      } else {
        toast.error(typed?.data?.message ?? typed?.message ?? "Request failed");
      }
    } catch (err: unknown) {
      const msg = (err as { response?: { data?: { message?: string } }; message?: string })?.response?.data?.message ?? (err as { message?: string })?.message ?? "Something went wrong";
      toast.error(msg);
    } finally {
      setCorrectionLoading(false);
    }
  };

  const totalPages = Math.max(1, Math.ceil(totalItems / itemsPerPage));

  const checkboxColumn = {
    key: "__select__",
    header: (
      <input
        type="checkbox"
        checked={allPageSelected}
        ref={(el: HTMLInputElement | null) => { if (el) el.indeterminate = somePageSelected; }}
        onChange={handleSelectAll}
        className="h-4 w-4 rounded border-gray-300 accent-green-600 cursor-pointer"
      />
    ),
    headerClassName: "w-10 px-4",
    className: "w-10 px-4",
    render: (item: Candidate) => (
      <input
        type="checkbox"
        checked={selectedIds.has(item.id)}
        onClick={(e) => handleToggleSelect(item.id, e)}
        onChange={() => {}}
        className="h-4 w-4 rounded border-gray-300 text-green-600 cursor-pointer accent-green-600"
      />
    ),
  };

  const columns = [
    checkboxColumn,
    {
      key: "candidate",
      header: "Candidate",
      sortable: false,
      render: (item: Candidate) => (
        <div className="flex items-center space-x-3">
          <AvatarWithPhoto name={item.fullName} profilePhotoUrl={item.profilePhotoUrl} />
          <div className="space-y-1">
            <div className="font-medium text-gray-900">{item.fullName}</div>
            <div className="flex items-center text-sm text-gray-500">
              <Mail className="h-3 w-3 mr-1" />
              <span className="truncate">{item.email}</span>
            </div>
          </div>
        </div>
      ),
    },
    {
      key: "position",
      header: "Position",
      sortable: false,
      render: (item: Candidate) => (
        <div className="space-y-1">
          <div className="font-medium text-gray-900">{toDisplayText(item.designation)}</div>
          <span className="text-xs text-gray-500">{toDisplayText(item.employmentType)}</span>
        </div>
      ),
    },
    {
      key: "division",
      header: "Division",
      sortable: false,
      render: (item: Candidate) => (
        <div className="flex items-center text-sm text-gray-700">
          <Building className="h-3 w-3 mr-1" />
          <span>{getDivisionDisplayName(toDisplayText(item.divisionCode))}</span>
        </div>
      ),
    },
    {
      key: "type",
      header: "Type",
      sortable: false,
      render: (item: Candidate) => (
        <Badge variant={item.isExpat ? "default" : "secondary"} className="text-xs">
          {item.isExpat ? "Expat" : "Local"}
        </Badge>
      ),
    },
    {
      key: "updated",
      header: "Updated",
      sortable: false,
      render: (item: Candidate) => (
        <div className="text-sm text-gray-600">
          {item.updatedAt ? new Date(item.updatedAt).toLocaleDateString("en-US", { month: "short", day: "numeric", year: "numeric" }) : "—"}
        </div>
      ),
    },
    {
      key: "status",
      header: "Status",
      sortable: false,
      render: (item: Candidate) => <StatusBadge status={toDisplayText(item.status)} />,
    },
    {
      key: "actions",
      header: "Actions",
      render: (item: Candidate) => (
        <div className="flex items-center gap-2">
          <Button variant="outline" size="sm" onClick={() => router.push(detailsHref(item))} className="gap-2 cursor-pointer">
            <Eye className="h-4 w-4" />
            View
          </Button>
          {!isSMHR && (
            <Button
              size="sm"
              onClick={() => router.push(detailsHref(item))}
              className="gap-2 cursor-pointer bg-gradient-to-r from-purple-600 to-violet-600 hover:from-purple-700 hover:to-violet-700 text-white"
            >
              <FileSignature className="h-4 w-4" />
              Contract
            </Button>
          )}
        </div>
      ),
    },
  ];

  return (
    <>
      {/* Bulk Approval Modal (SM_HR and GM) */}
      <Dialog open={bulkModalOpen} onOpenChange={(open) => { if (!open && !bulkLoading) closeBulkModal(); }}>
        <DialogContent className="sm:max-w-lg max-h-[90vh] flex flex-col bg-white p-0">
          <div className="relative flex flex-col flex-1 min-h-0 overflow-hidden">
            <div className="absolute -top-4 left-1/2 -translate-x-1/2 z-10">
              <div className="w-12 h-12 rounded-full bg-gradient-to-br from-green-100 to-emerald-100 flex items-center justify-center">
                <CheckCircle2 className="h-6 w-6 text-green-600" />
              </div>
            </div>
            <DialogHeader className="pt-8 px-6 pb-2 shrink-0">
              <DialogTitle className="text-center text-2xl font-bold text-gray-900">OK to Proceed</DialogTitle>
              <DialogDescription className="text-center text-gray-600">
                Confirm approval for {selectedIds.size} selected candidate{selectedIds.size !== 1 ? "s" : ""}
              </DialogDescription>
            </DialogHeader>
            <div className="space-y-5 py-4 px-6 overflow-y-auto flex-1 min-h-0">
              <div className="space-y-3">
                <Label className="text-gray-700 flex items-center gap-2">
                  <FileSignature className="h-4 w-4" />
                  Upload Signature
                </Label>
                {profileSignLoading ? (
                  <div className="flex items-center gap-3 py-4 rounded-lg bg-gray-50 border border-gray-200">
                    <Loader2 className="h-5 w-5 animate-spin text-gray-500" />
                    <span className="text-sm text-gray-600">Fetching signature from profile…</span>
                  </div>
                ) : profileSignUrl ? (
                  <div className="flex items-center gap-4 p-4 rounded-lg bg-green-50 border border-green-200">
                    <img src={profileSignUrl} alt="Your signature" className="h-16 w-auto max-w-[160px] object-contain bg-white rounded border border-green-200" referrerPolicy="no-referrer" />
                    <div>
                      <p className="text-sm font-medium text-green-800">Signature from Profile</p>
                      <p className="text-xs text-green-600">{isSMHR ? "Will be used on offer letters" : "Same as approving a single contract"}</p>
                    </div>
                  </div>
                ) : null}
                {!bulkFileName ? (
                  <div className="border-2 border-dashed border-gray-300 rounded-lg p-5 text-center hover:border-green-500 transition-colors">
                    <input type="file" ref={bulkFileInputRef} onChange={handleBulkFileChange} accept="image/png" className="hidden" />
                    <Button type="button" variant="outline" onClick={() => bulkFileInputRef.current?.click()} className="gap-2 border-green-200 text-green-700 hover:bg-green-50">
                      <Upload className="h-4 w-4" />
                      {profileSignUrl ? "Override with different signature (optional)" : "Choose Signature File"}
                    </Button>
                    <p className="text-xs text-gray-500 mt-2">PNG only, max 300 KB</p>
                  </div>
                ) : (
                  <div className="border border-green-200 bg-green-50 rounded-lg p-4 flex items-center justify-between">
                    <div className="flex items-center gap-3">
                      <FileUp className="h-5 w-5 text-green-600" />
                      <div>
                        <p className="text-sm font-medium text-green-800">{bulkFileName}</p>
                        <p className="text-xs text-green-600">{bulkSignatureFile && `${(bulkSignatureFile.size / 1024).toFixed(1)} KB`}</p>
                      </div>
                    </div>
                    <Button type="button" variant="ghost" size="sm" onClick={() => { setBulkSignatureFile(null); setBulkFileName(""); if (bulkFileInputRef.current) bulkFileInputRef.current.value = ""; }} className="h-8 w-8 p-0 text-red-600 hover:text-red-700 hover:bg-red-50">
                      <X className="h-4 w-4" />
                    </Button>
                  </div>
                )}
              </div>
              <div className="space-y-2">
                <Label className="text-gray-700">Remark <span className="text-gray-400">(Optional)</span></Label>
                <Textarea placeholder="Add comments…" value={bulkComment} onChange={(e) => setBulkComment(e.target.value)} className="min-h-[100px] resize-none bg-white border-gray-300" />
              </div>
            </div>
            {bulkLoading && bulkProgress && (
              <div className="px-6 pb-3 shrink-0 space-y-2">
                <div className="h-2 w-full rounded-full bg-gray-200 overflow-hidden">
                  <div
                    className="h-full bg-green-600 transition-all"
                    style={{ width: `${bulkProgress.total ? (bulkProgress.processed / bulkProgress.total) * 100 : 0}%` }}
                  />
                </div>
                <p className="text-xs text-amber-700">
                  Approval in progress — please don&apos;t close or refresh this page until it finishes.
                </p>
              </div>
            )}
            <DialogFooter className="gap-3 shrink-0 px-6 py-4 border-t border-gray-200 bg-gray-50/50">
              <Button variant="outline" onClick={closeBulkModal} disabled={bulkLoading} className="flex-1 bg-white">
                <X className="h-4 w-4 mr-2" />Cancel
              </Button>
              <Button
                onClick={handleBulkApprove}
                disabled={bulkLoading || (!profileSignLoading && !profileSignUrl && !bulkSignatureFile)}
                className="flex-1 bg-gradient-to-r from-green-600 to-emerald-600 hover:from-green-700 hover:to-emerald-700 text-white"
              >
                {bulkLoading ? (
                  <><Clock className="h-4 w-4 mr-2 animate-spin" />Approving {bulkProgress?.processed ?? 0} / {bulkProgress?.total ?? selectedIds.size}…</>
                ) : (
                  <><CheckCircle2 className="h-4 w-4 mr-2" />Confirm Approval</>
                )}
              </Button>
            </DialogFooter>
          </div>
        </DialogContent>
      </Dialog>

      {/* Bulk Request Correction Modal (SM_HR only) */}
      {isSMHR && (
        <Dialog open={correctionModalOpen} onOpenChange={(open) => { if (!open) closeCorrectionModal(); }}>
          <DialogContent className="sm:max-w-lg max-h-[90vh] flex flex-col bg-white p-0">
            <div className="relative flex flex-col flex-1 min-h-0 overflow-hidden">
              <div className="absolute -top-4 left-1/2 -translate-x-1/2 z-10">
                <div className="w-12 h-12 rounded-full bg-gradient-to-br from-amber-100 to-orange-100 flex items-center justify-center">
                  <RotateCcw className="h-6 w-6 text-amber-600" />
                </div>
              </div>
              <DialogHeader className="pt-8 px-6 pb-2 shrink-0">
                <DialogTitle className="text-center text-2xl font-bold text-gray-900">Request Correction</DialogTitle>
                <DialogDescription className="text-center text-gray-600">
                  Send {selectedIds.size} selected candidate{selectedIds.size !== 1 ? "s" : ""} back for correction
                </DialogDescription>
              </DialogHeader>
              <div className="space-y-5 py-4 px-6 overflow-y-auto flex-1 min-h-0">
                <div className="space-y-3">
                  <Label className="text-gray-700">Send to</Label>
                  <Select value={correctionTargetRole} onValueChange={setCorrectionTargetRole}>
                    <SelectTrigger className="w-full bg-white">
                      <SelectValue placeholder="Select who should review this correction" />
                    </SelectTrigger>
                    <SelectContent>
                      {correctionRoleOptions.map((role) => (
                        <SelectItem key={role.value} value={role.value}>
                          {role.label}
                        </SelectItem>
                      ))}
                    </SelectContent>
                  </Select>
                </div>
                <div className="space-y-2">
                  <Label className="text-gray-700">Correction details <span className="text-red-500">*</span></Label>
                  <Textarea
                    placeholder="Describe what needs to be corrected…"
                    value={correctionComment}
                    onChange={(e) => setCorrectionComment(e.target.value)}
                    className="min-h-[100px] resize-none bg-white border-gray-300"
                  />
                  <p className="text-xs text-gray-500">This will be visible in each candidate&apos;s approval timeline.</p>
                </div>
                <div className="bg-amber-50 border border-amber-100 rounded-lg p-4">
                  <div className="flex items-start gap-3">
                    <ShieldAlert className="h-5 w-5 text-amber-600 mt-0.5 shrink-0" />
                    <div>
                      <p className="text-sm font-medium text-amber-800">Correction Request</p>
                      <p className="text-xs text-amber-700 mt-1">
                        All {selectedIds.size} selected candidate(s) will be sent back to the chosen role for review and correction.
                      </p>
                    </div>
                  </div>
                </div>
              </div>
              <DialogFooter className="gap-3 shrink-0 px-6 py-4 border-t border-gray-200 bg-gray-50/50">
                <Button variant="outline" onClick={closeCorrectionModal} disabled={correctionLoading} className="flex-1 bg-white">
                  <X className="h-4 w-4 mr-2" />Cancel
                </Button>
                <Button
                  onClick={handleBulkRequestCorrection}
                  disabled={correctionLoading || !correctionTargetRole || !correctionComment.trim()}
                  className="flex-1 bg-gradient-to-r from-amber-600 to-orange-600 hover:from-amber-700 hover:to-orange-700 text-white"
                >
                  {correctionLoading ? <><Clock className="h-4 w-4 mr-2 animate-spin" />Processing…</> : <><RotateCcw className="h-4 w-4 mr-2" />Confirm Request</>}
                </Button>
              </DialogFooter>
            </div>
          </DialogContent>
        </Dialog>
      )}

      <Card className="bg-white border border-gray-200 shadow-sm rounded-2xl">
        <CardContent className="p-0">
          {/* Header */}
          <div className="flex flex-col sm:flex-row items-start sm:items-center justify-between gap-4 p-6 border-b border-gray-100">
            <div>
              <h2 className="text-lg font-bold text-gray-900">
                {isSMHR ? "Senior Manager HR Approvals" : "General Manager Approvals"}
              </h2>
              <p className="text-sm text-gray-500 mt-0.5">
                {isSMHR
                  ? "Candidates pending Senior Manager HR sign-off — approve on behalf of SM HR"
                  : "Candidates pending GM contract approval — select several to approve them together, or open one to review its contract"}
              </p>
            </div>
            {selectedIds.size > 0 && (
              <div className="flex items-center gap-2 shrink-0">
                {isSMHR && !hasMixedWorkflowSelection && (
                  <Button
                    variant="outline"
                    onClick={openCorrectionModal}
                    className="gap-2 border-amber-300 text-amber-700 hover:bg-amber-50 bg-white"
                  >
                    <RotateCcw className="h-4 w-4" />
                    Request Correction ({selectedIds.size})
                  </Button>
                )}
                <Button
                  onClick={() => setBulkModalOpen(true)}
                  className="gap-2 bg-gradient-to-r from-green-600 to-emerald-600 hover:from-green-700 hover:to-emerald-700 text-white shadow-md"
                >
                  <CheckCircle2 className="h-4 w-4" />
                  OK to Proceed ({selectedIds.size})
                </Button>
              </div>
            )}
          </div>

          {/* Filters */}
          <div className="px-6 py-4 border-b border-gray-100 space-y-3">
            <div className="relative">
              <Search className="absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-gray-400" />
              <input
                type="text"
                placeholder="Search by name, email, or position…"
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                className="w-full pl-10 pr-4 py-2.5 border border-gray-300 rounded-lg text-sm focus:outline-none focus:ring-2 focus:ring-blue-500"
              />
            </div>
            <div className="flex flex-wrap items-center gap-3">
              <select
                value={expatFilter}
                onChange={(e) => { setExpatFilter(e.target.value); }}
                className="px-3 py-2 border border-gray-300 rounded-lg text-sm focus:ring-2 focus:ring-blue-500 focus:border-blue-500"
              >
                <option value="all">All (Local &amp; Expat)</option>
                <option value="expat">Expat</option>
                <option value="local">Local</option>
              </select>
              <select
                value={divisionFilter}
                onChange={(e) => { setDivisionFilter(e.target.value); }}
                className="px-3 py-2 border border-gray-300 rounded-lg text-sm focus:ring-2 focus:ring-blue-500 focus:border-blue-500"
              >
                <option value="all">All Divisions</option>
                {allDivisions.map((div) => (
                  <option key={div.productCode} value={div.productCode}>{div.companyName}</option>
                ))}
              </select>
              <select
                value={subdivisionFilter}
                onChange={(e) => setSubdivisionFilter(e.target.value)}
                disabled={divisionFilter === "all" || subdivisionsLoading}
                className="px-3 py-2 border border-gray-300 rounded-lg text-sm focus:ring-2 focus:ring-blue-500 focus:border-blue-500 disabled:opacity-50 disabled:cursor-not-allowed"
              >
                <option value="all">
                  {subdivisionsLoading ? "Loading…" : "All Subdivisions"}
                </option>
                {allSubdivisions.map((sub) => (
                  <option key={sub.lobCode} value={sub.lobCode}>{sub.lobName}</option>
                ))}
              </select>
              {(expatFilter !== "all" || divisionFilter !== "all" || subdivisionFilter !== "all" || search) && (
                <button
                  type="button"
                  onClick={() => { setSearch(""); setExpatFilter("all"); setDivisionFilter("all"); setSubdivisionFilter("all"); }}
                  className="text-sm text-gray-500 hover:text-gray-800 underline"
                >
                  Clear filters
                </button>
              )}
            </div>
          </div>

          {fetchError && (
            <div className="mx-6 mt-4 rounded-lg border border-amber-200 bg-amber-50 px-4 py-3 text-sm text-amber-800">{fetchError}</div>
          )}

          <ReusableTable
            columns={columns}
            data={candidates}
            loading={isLoading}
            emptyMessage={`No candidates pending ${isSMHR ? "Senior Manager HR" : "General Manager"} approval`}
            onRowClick={(item) => router.push(detailsHref(item))}
          />

          {totalPages > 1 && (
            <div className="p-4 border-t border-gray-100">
              <PaginationComponent
                currentPage={currentPage}
                totalPages={totalPages}
                itemsPerPage={itemsPerPage}
                totalItems={totalItems}
                onPageChange={setCurrentPage}
                onItemsPerPageChange={(value) => {
                  setItemsPerPage(value);
                  setCurrentPage(1);
                }}
              />
            </div>
          )}
        </CardContent>
      </Card>
    </>
  );
}
