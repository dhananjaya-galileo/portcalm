"use client";

import React, { useState, useEffect, useMemo, useRef, Suspense } from "react";
import { useRouter } from "next/navigation";
import { useUrlFilters } from "@/hooks/useUrlFilters";
import {
  STATS_CARD_URL_PARAMS,
  StatsCardBanner,
  useStatsCardFilter,
} from "@/components/common/useStatsCardFilter";
import ReusableTable from "@/components/modules/executive/ui/data-table";
import { getAllCandidateByExecutive, bulkApproveCandidatesInBatches, bulkRequestCorrection, type ExecutiveCandidatesParams } from "@/api/executives";
import { listUserDocuments, getUserDocumentViewUrl, type UserDocument } from "@/api/user-documents";
import {
  getDivisionSubdivisionFilterOptions,
  DivisionFilterOption,
  SubdivisionFilterOption,
} from "@/api/onboarding-team";
import { Card, CardContent } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Avatar, AvatarFallback, AvatarImage } from "@/components/ui/avatar";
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
  Users,
  Calendar,
  Building,
  Mail,
  Search,
  Eye,
  RefreshCw,
  Download,
  ThumbsUp,
  CheckCircle2,
  ShieldAlert,
  Clock,
  Upload,
  FileUp,
  FileSignature,
  Loader2,
  RotateCcw,
  X,
} from "lucide-react";
import PaginationComponent from "@/components/modules/division-head/ui/PaginationComponent";
import { CandidateOnboardingStatus } from "@/types/candidate-onboarding-status";
import { slugify } from "@/utils/slug-id";
import { useAuthStore } from "@/store/auth/auth.store";
import { Role } from "@/constants/roles";
import {
  getCandidateWorkflowGroup,
  getMixedWorkflowWarning,
  CORRECTION_TARGET_ROLES_BY_GROUP,
} from "@/utils/candidate-workflow-group";
import toast from "react-hot-toast";
import { exportExecutiveCandidatesToExcel } from "@/utils/executiveCandidateExport";
import { showBulkApprovalSummary } from "@/utils/bulk-approval-summary";

export type ExecutiveFilter = "total" | "pending" | "approved" | "reverted";

interface Candidate {
  id: string;
  employeeId: string;
  employeeNo: string | null;
  fullName: string;
  nameWithInitials: string;
  email: string;
  contactNumber: string;
  positionAppliedFor: string;
  designation: string;
  divisionCode: string;
  subdivisionCode: string;
  employmentType: string;
  nationality: string;
  isExpat: boolean;
  /** Expat sub-type: distinguishes which visa workflow the candidate is on ("LE"/"ENTRY_VISA" share one workflow, "POEA" uses another). Absent for local candidates. */
  entryType?: "LE" | "ENTRY_VISA" | "POEA" | null;
  commencementDate: string;
  createdAt: string;
  updatedAt: string;
  status: string;
  profilePhotoUrl?: string | null;
  /** Role of the workflow step where this candidate is currently pending (returned from backend for PENDING filter). */
  pendingAtRole?: string;
  divisionName?: string;
  subDivisionName?: string;
}

const StatusBadge = ({ status }: { status: string }) => {
  const config: Record<
    string,
    { bg: string; text: string; border: string; label: string }
  > = {
    IN_PROGRESS: {
      bg: "bg-blue-50",
      text: "text-blue-700",
      border: "border-blue-200",
      label: "In Progress",
    },
    PENDING: {
      bg: "bg-amber-50",
      text: "text-amber-700",
      border: "border-amber-200",
      label: "Pending",
    },
    APPROVED: {
      bg: "bg-emerald-50",
      text: "text-emerald-700",
      border: "border-emerald-200",
      label: "Approved",
    },
    REVERTED: {
      bg: "bg-rose-50",
      text: "text-rose-700",
      border: "border-rose-200",
      label: "Reverted",
    },
    IN_REVIEW: {
      bg: "bg-purple-50",
      text: "text-purple-700",
      border: "border-purple-200",
      label: "In Review",
    },
  };

  const { bg, text, border, label } = config[status] || {
    bg: "bg-gray-50",
    text: "text-gray-700",
    border: "border-gray-200",
    label: status.replace("_", " "),
  };

  return (
    <Badge
      variant="outline"
      className={`${bg} ${text} ${border} font-normal px-3 py-1`}
    >
      {label}
    </Badge>
  );
};

const EmploymentTypeBadge = ({ type }: { type: string }) => {
  const config: Record<string, { bg: string; text: string }> = {
    PERMANENT: { bg: "bg-green-50", text: "text-green-700" },
    CONTRACT: { bg: "bg-blue-50", text: "text-blue-700" },
    TEMPORARY: { bg: "bg-amber-50", text: "text-amber-700" },
    INTERN: { bg: "bg-purple-50", text: "text-purple-700" },
  };

  const { bg, text } = config[type] || {
    bg: "bg-gray-50",
    text: "text-gray-700",
  };

  return (
    <Badge variant="outline" className={`${bg} ${text} text-xs font-normal`}>
      {type.charAt(0) + type.slice(1).toLowerCase()}
    </Badge>
  );
};

const AvatarWithPhoto = ({
  name,
  profilePhotoUrl,
}: {
  name: string;
  profilePhotoUrl?: string | null;
}) => {
  const initials = name
    .split(" ")
    .map((word) => word[0])
    .join("")
    .toUpperCase()
    .slice(0, 2);

  return (
    <Avatar className="h-9 w-9 border border-gray-200">
      {profilePhotoUrl ? (
        <AvatarImage
          src={profilePhotoUrl}
          alt={name}
          className="object-cover"
        />
      ) : null}
      <AvatarFallback className="bg-blue-50 text-blue-600">
        {initials}
      </AvatarFallback>
    </Avatar>
  );
};

const getDivisionDisplayName = (code: string) => {
  const divisionMap: Record<string, string> = {
    PL001: "Planning Division",
    "768768687": "Development Division",
  };
  return divisionMap[code] || code;
};

/** Safely get a display string from a value that may be an object (e.g. API returns designation as { id, title, ... }). */
const toDisplayText = (value: unknown): string => {
  if (value == null) return "";
  if (typeof value === "string") return value;
  if (typeof value === "number") return String(value);
  if (
    typeof value === "object" &&
    "title" in (value as Record<string, unknown>)
  )
    return String((value as { title: unknown }).title ?? "");
  if (typeof value === "object" && "name" in (value as Record<string, unknown>))
    return String((value as { name: unknown }).name ?? "");
  return String(value);
};

type DateFilterMode = "all" | "day" | "month";

/** Converts a day ("YYYY-MM-DD") or month ("YYYY-MM") picker value into an
 * inclusive createdFrom/createdTo ISO range for the backend. */
function getCreatedDateRange(
  mode: DateFilterMode,
  value: string,
): { createdFrom?: string; createdTo?: string } {
  if (mode === "day" && value) {
    const start = new Date(`${value}T00:00:00`);
    const end = new Date(`${value}T23:59:59.999`);
    if (Number.isNaN(start.getTime())) return {};
    return { createdFrom: start.toISOString(), createdTo: end.toISOString() };
  }
  if (mode === "month" && value) {
    const [year, month] = value.split("-").map(Number);
    if (!year || !month) return {};
    const start = new Date(year, month - 1, 1, 0, 0, 0, 0);
    const end = new Date(year, month, 0, 23, 59, 59, 999);
    return { createdFrom: start.toISOString(), createdTo: end.toISOString() };
  }
  return {};
}

const SORT_FIELDS: Record<string, keyof Candidate> = {
  candidate: "fullName",
  position: "designation",
  division: "divisionCode",
  type: "employmentType",
  dates: "commencementDate",
  updated: "updatedAt",
  status: "status",
};

const FILTER_CONFIG: Record<
  ExecutiveFilter,
  {
    title: string;
    subtitle: string;
    emptyMessage: string;
    apiStatus?: CandidateOnboardingStatus;
  }
> = {
  total: {
    title: "Candidate Management",
    subtitle: "Review and manage all onboarding candidates",
    emptyMessage: "No candidates found matching your criteria",
  },
  pending: {
    title: "Pending Candidates",
    subtitle: "Review and take action on pending applications",
    emptyMessage: "No pending candidates found matching your criteria",
    apiStatus: CandidateOnboardingStatus.PENDING,
  },
  approved: {
    title: "Approved Candidates",
    subtitle: "Successfully approved applications",
    emptyMessage: "No approved candidates found",
    apiStatus: CandidateOnboardingStatus.APPROVED,
  },
  reverted: {
    title: "Reverted Candidates",
    subtitle: "Applications that have been reverted",
    emptyMessage: "No reverted candidates found",
    apiStatus: CandidateOnboardingStatus.REVERTED,
  },
};

interface ExecutiveCandidatesListPageProps {
  filter: ExecutiveFilter;
}

/** Dashboard stat cards that link to this list with their date. */
const STATS_CARD_LABELS: Record<string, string> = {
  received: "All Candidates",
  pending: "Pending Review",
  approved: "Approved",
  reverted: "Reverted",
};

function ExecutiveCandidatesListPageContent({
  filter,
}: ExecutiveCandidatesListPageProps) {
  const router = useRouter();
  const role = useAuthStore((s) => s.auth?.user?.role);
  const isSeniorManager = role === Role.SENIOR_MANAGER_HR || role === Role.GENERAL_HR_MANAGER;
  const isGeneralHRManager = role === Role.GENERAL_HR_MANAGER;

  const config = FILTER_CONFIG[filter];
  const [candidates, setCandidates] = useState<Candidate[]>([]);
  const [isLoading, setIsLoading] = useState(true);

  // Filters live in the URL query string (not component state) so they
  // survive navigating to a candidate's detail page and back.
  const { get, getNumber, setParams, clearParams } = useUrlFilters();
  const search = get("search", "");
  const employmentTypeFilter = get("employmentType");
  const expatFilter = get("expat");
  const divisionFilter = get("division");
  const subdivisionFilter = get("subdivision");
  const statusFilter = get("status");
  const { statsCardOn, statsCardParams, statsCardLabel, clearStatsCard } =
    useStatsCardFilter(STATS_CARD_LABELS);
  // Bulk actions are for candidates waiting now; from a stat card (which can
  // list candidates who have since moved on) only those still waiting can be
  // selected.
  const showCheckboxes = filter === "pending" && isSeniorManager;
  // The card already sets the date, so the list's own date filter is off (and
  // hidden) until the card is cleared.
  const dateFilterMode = (
    statsCardOn ? "all" : get("dateMode")
  ) as DateFilterMode;
  const dateFilterValue = get("dateValue", "");
  const sortKey = get("sortKey", "updated");
  const sortOrder = get("sortOrder", "desc") as "asc" | "desc";
  const currentPage = getNumber("page", 1);
  const itemsPerPage = getNumber("limit", 10);

  const [searchInput, setSearchInput] = useState(search);
  useEffect(() => {
    setSearchInput(search);
  }, [search]);

  const setExpatFilter = (v: string) => setParams({ expat: v });
  const setDivisionFilter = (v: string) =>
    setParams({ division: v, subdivision: "all" });
  const setSubdivisionFilter = (v: string) => setParams({ subdivision: v });
  const setStatusFilter = (v: string) => setParams({ status: v });
  const setDateFilterMode = (v: string) =>
    setParams({ dateMode: v, dateValue: "" });
  const setDateFilterValue = (v: string) => setParams({ dateValue: v });
  const setCurrentPage = (v: number) => setParams({ page: v }, { resetPage: false });
  const setItemsPerPage = (v: number) => setParams({ limit: v, page: 1 });

  const [fetchError, setFetchError] = useState<string | null>(null);
  const [totalItems, setTotalItems] = useState(0);
  const [filterOptions, setFilterOptions] = useState<{
    divisions: string[];
    employmentTypes: string[];
    statuses: string[];
  }>({ divisions: [], employmentTypes: [], statuses: [] });

  // Division/Subdivision filter options
  const [availableDivisions, setAvailableDivisions] = useState<
    DivisionFilterOption[]
  >([]);
  const [availableSubdivisions, setAvailableSubdivisions] = useState<
    SubdivisionFilterOption[]
  >([]);

  // ── Bulk selection state ──────────────────────────────────────────────
  const [selectedIds, setSelectedIds] = useState<Set<string>>(new Set());

  // ── Bulk approval modal state ─────────────────────────────────────────
  const [bulkModalOpen, setBulkModalOpen] = useState(false);
  const [bulkComment, setBulkComment] = useState("");
  const [bulkSignatureFile, setBulkSignatureFile] = useState<File | null>(null);
  const [bulkFileName, setBulkFileName] = useState("");
  const [bulkLoading, setBulkLoading] = useState(false);
  const [bulkProgress, setBulkProgress] = useState<{ processed: number; total: number } | null>(null);
  const [profileSignUrl, setProfileSignUrl] = useState<string | null>(null);
  const [profileSignLoading, setProfileSignLoading] = useState(false);
  const bulkFileInputRef = useRef<HTMLInputElement>(null);

  // ── Bulk request correction modal state ─────────────────────────────────
  const [correctionModalOpen, setCorrectionModalOpen] = useState(false);
  const [correctionTargetRole, setCorrectionTargetRole] = useState("");
  const [correctionComment, setCorrectionComment] = useState("");
  const [correctionLoading, setCorrectionLoading] = useState(false);
  const [correctionRoleOptions, setCorrectionRoleOptions] = useState<
    { value: string; label: string }[]
  >([]);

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

  const showStatusFilter = filter === "total";
  const useServerPagination = true;

  // Fetch division/subdivision options on mount
  useEffect(() => {
    getDivisionSubdivisionFilterOptions()
      .then((res) => {
        if (res.success) {
          setAvailableDivisions(res.data.divisions);
          setAvailableSubdivisions(res.data.subdivisions);
        }
      })
      .catch(console.error);
  }, []);

  // Get filtered subdivisions based on selected division
  const filteredSubdivisions = useMemo(() => {
    if (divisionFilter === "all") {
      return availableSubdivisions;
    }
    
    const selectedDivision = availableDivisions.find(
      (d) => d.code === divisionFilter
    );
    
    if (!selectedDivision) {
      return [];
    }
    
    return availableSubdivisions.filter(
      (sub) => sub.divisionId === selectedDivision.id
    );
  }, [divisionFilter, availableDivisions, availableSubdivisions]);

  const searchDebounceRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const handleSearchChange = (value: string) => {
    setSearchInput(value);
    if (searchDebounceRef.current) clearTimeout(searchDebounceRef.current);
    searchDebounceRef.current = setTimeout(() => {
      setParams({ search: value });
    }, 350);
  };

  const { createdFrom, createdTo } = getCreatedDateRange(dateFilterMode, dateFilterValue);

  useEffect(() => {
    fetchCandidates();
  }, [
    filter,
    currentPage,
    itemsPerPage,
    search,
    employmentTypeFilter,
    expatFilter,
    divisionFilter,
    subdivisionFilter,
    statusFilter,
    createdFrom,
    createdTo,
    statsCardParams,
  ]);

  const normalizeCandidate = (c: Record<string, unknown>): Candidate => {
    const flat = (v: unknown): string =>
      v == null
        ? ""
        : typeof v === "string"
          ? v
          : typeof v === "object" && v !== null && "title" in v
            ? String((v as { title: unknown }).title ?? "")
            : typeof v === "object" && v !== null && "name" in v
              ? String((v as { name: unknown }).name ?? "")
              : String(v);
    return {
      ...c,
      designation: flat(c.designation),
      divisionCode: flat(c.divisionCode),
      subdivisionCode: flat(c.subdivisionCode),
      employmentType: flat(c.employmentType),
      positionAppliedFor: flat(c.positionAppliedFor),
      status: c.status ? flat(c.status) : (c.status as string),
    } as Candidate;
  };

  const fetchCandidates = async () => {
    setIsLoading(true);
    setFetchError(null);
    try {
      const params: ExecutiveCandidatesParams = {
        // A card on a past date can include candidates who have since moved on.
        status: statsCardParams ? undefined : config.apiStatus,
        statsCard: statsCardParams?.statsCard,
        statsDate: statsCardParams?.statsDate,
        page: useServerPagination ? currentPage : undefined,
        limit: useServerPagination ? itemsPerPage : undefined,
        search: search.trim() || undefined,
        employmentType:
          employmentTypeFilter !== "all" ? employmentTypeFilter : undefined,
        divisionCode: divisionFilter !== "all" ? divisionFilter : undefined,
        subdivisionCode: subdivisionFilter !== "all" ? subdivisionFilter : undefined,
        isExpat:
          expatFilter !== "all"
            ? expatFilter === "expat"
              ? "EXPAT"
              : "LOCAL"
            : undefined,
        formStatus:
          showStatusFilter && statusFilter !== "all" ? statusFilter : undefined,
        createdFrom,
        createdTo,
      };
      const response = await getAllCandidateByExecutive(params);
      if (!response || typeof response !== "object") {
        setCandidates([]);
        setFetchError("Invalid response from server. Please try again.");
        return;
      }
      const ok = (response as { success?: boolean }).success;
      const raw = (response as { data?: unknown }).data;
      const list = Array.isArray(raw) ? raw : [];
      const pagination = (
        response as { pagination?: { total: number; totalPages: number } }
      ).pagination;
      const options = (
        response as {
          filterOptions?: {
            divisions: string[];
            employmentTypes: string[];
            statuses: string[];
          };
        }
      ).filterOptions;

      if (ok && list.length >= 0) {
        const rawList = list as Record<string, unknown>[];
        const data = rawList.map(normalizeCandidate);
        const withStatus =
          config.apiStatus &&
          data.map((c) => ({ ...c, status: config.apiStatus! }));
        // From a stat card each row keeps its own current status.
        setCandidates(
          config.apiStatus && !statsCardOn ? (withStatus as Candidate[]) : data,
        );
        setTotalItems(pagination?.total ?? list.length);
        if (options) setFilterOptions(options);
      } else if (!ok) {
        const msg =
          (response as { message?: string }).message ||
          "Failed to load candidates.";
        setFetchError(msg);
        setCandidates([]);
      } else {
        setCandidates([]);
      }
    } catch (error) {
      console.error("Error fetching candidates:", error);
      const message =
        error instanceof Error
          ? error.message
          : "Failed to load candidates. Please try again.";
      setFetchError(message);
      setCandidates([]);
    } finally {
      setIsLoading(false);
    }
  };

  const [isExporting, setIsExporting] = useState(false);

  const handleExportExcel = async () => {
    if (isExporting) return;
    try {
      setIsExporting(true);

      const params: ExecutiveCandidatesParams = {
        status: statsCardParams ? undefined : config.apiStatus,
        statsCard: statsCardParams?.statsCard,
        statsDate: statsCardParams?.statsDate,
        search: search.trim() || undefined,
        employmentType:
          employmentTypeFilter !== "all" ? employmentTypeFilter : undefined,
        divisionCode: divisionFilter !== "all" ? divisionFilter : undefined,
        subdivisionCode: subdivisionFilter !== "all" ? subdivisionFilter : undefined,
        isExpat:
          expatFilter !== "all"
            ? expatFilter === "expat"
              ? "EXPAT"
              : "LOCAL"
            : undefined,
        formStatus:
          showStatusFilter && statusFilter !== "all" ? statusFilter : undefined,
        createdFrom,
        createdTo,
      };

      const pageSize = 100;
      const totalToFetch = totalItems > 0 ? totalItems : 100;
      const pagesCount = Math.max(1, Math.ceil(totalToFetch / pageSize));

      let allCandidates: Candidate[] = [];
      if (pagesCount === 1) {
        const response = await getAllCandidateByExecutive({
          ...params,
          page: 1,
          limit: pageSize,
        });
        const raw = (response as { data?: unknown })?.data;
        const list = Array.isArray(raw) ? raw : [];
        allCandidates = list.map((c) =>
          normalizeCandidate(c as Record<string, unknown>),
        );
      } else {
        const pagePromises = [];
        for (let p = 1; p <= pagesCount; p++) {
          pagePromises.push(
            getAllCandidateByExecutive({
              ...params,
              page: p,
              limit: pageSize,
            }),
          );
        }
        const responses = await Promise.all(pagePromises);
        allCandidates = responses.flatMap((response) => {
          const raw = (response as { data?: unknown })?.data;
          const list = Array.isArray(raw) ? raw : [];
          return list.map((c) =>
            normalizeCandidate(c as Record<string, unknown>),
          );
        });
      }

      if (allCandidates.length === 0 && candidates.length > 0) {
        allCandidates = candidates;
      }

      const cleanTitle = (config.title || "Candidate Management")
        .replace(/[–—]/g, "-")
        .trim();
      const filenamePrefix = cleanTitle
        .replace(/[^a-zA-Z0-9_-]/g, "_")
        .replace(/_+/g, "_")
        .replace(/^_|_$/g, "");

      await exportExecutiveCandidatesToExcel(
        allCandidates,
        cleanTitle,
        filenamePrefix || "Executive_Candidates_Export",
      );
      toast.success(
        `Exported ${allCandidates.length} candidate records to Excel`,
      );
    } catch (err: unknown) {
      console.error("Export error:", err);
      const message =
        err instanceof Error ? err.message : "Failed to export candidates";
      toast.error(message);
    } finally {
      setIsExporting(false);
    }
  };

  const handleClearFilters = () => {
    setSearchInput("");
    // Preserve rows-per-page and sort across a clear; drop every other filter.
    clearParams(["limit", "sortKey", "sortOrder", ...STATS_CARD_URL_PARAMS]);
  };

  // Clear selection when page/filter changes
  useEffect(() => { setSelectedIds(new Set()); }, [currentPage, filter, statsCardParams]);

  // Fetch profile signature when bulk modal opens
  useEffect(() => {
    if (!bulkModalOpen) return;
    setProfileSignLoading(true);
    setProfileSignUrl(null);
    listUserDocuments()
      .then(async (res: { success?: boolean; data?: UserDocument[]; documents?: UserDocument[] }) => {
        const list = Array.isArray(res?.data) ? res.data : Array.isArray(res?.documents) ? res.documents : [];
        const first = list[0];
        const urlFromList = first?.fileUrl ?? (first as any)?.signedUrl ?? (first as any)?.url;
        if (urlFromList) { setProfileSignUrl(urlFromList); return; }
        if (first?.id) {
          try { setProfileSignUrl(await getUserDocumentViewUrl(first.id)); } catch { setProfileSignUrl(null); }
        } else { setProfileSignUrl(null); }
      })
      .catch(() => setProfileSignUrl(null))
      .finally(() => setProfileSignLoading(false));
  }, [bulkModalOpen]);

  const handleToggleSelect = (id: string, e: React.MouseEvent) => {
    e.stopPropagation();
    setSelectedIds((prev) => {
      const next = new Set(prev);
      next.has(id) ? next.delete(id) : next.add(id);
      return next;
    });
  };

  /** Rows that can be bulk-approved / sent back. */
  const canBulkSelect = (c: Candidate) =>
    // For GENERAL_HR_MANAGER, only SM_HR-step candidates
    (!isGeneralHRManager || c.pendingAtRole === "SENIOR_MANAGER_HR") &&
    // From a stat card, only candidates still waiting at this step
    (!statsCardOn || !!(c as { pendingAtYourStep?: boolean }).pendingAtYourStep);

  const handleSelectAll = (e: React.ChangeEvent<HTMLInputElement>) => {
    if (e.target.checked) {
      // For GENERAL_HR_MANAGER, only select SM_HR-step candidates (GM-step needs individual contract approval)
      const selectable = sortedAndPaginated.filter(canBulkSelect);
      setSelectedIds(new Set(selectable.map((c) => c.id)));
    } else {
      setSelectedIds(new Set());
    }
  };

  const handleBulkFileChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    if (file.type !== "image/png") { toast.error("Signature must be a PNG image"); e.target.value = ""; return; }
    if (file.size > 300 * 1024) { toast.error("Signature image must be less than 300KB"); e.target.value = ""; return; }
    setBulkSignatureFile(file);
    setBulkFileName(file.name);
  };

  const handleBulkRemoveFile = () => {
    setBulkSignatureFile(null);
    setBulkFileName("");
    if (bulkFileInputRef.current) bulkFileInputRef.current.value = "";
  };

  const closeBulkModal = () => {
    setBulkModalOpen(false);
    setBulkComment("");
    setBulkSignatureFile(null);
    setBulkFileName("");
    if (bulkFileInputRef.current) bulkFileInputRef.current.value = "";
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
    // The button that calls this is hidden while hasMixedWorkflowSelection is
    // true, but guard anyway in case this is ever reachable another way.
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
      if ((res as any)?.data?.success === true || (res as any)?.success === true) {
        toast.success(`Correction requested for ${selectedIds.size} candidate(s)`);
        closeCorrectionModal();
        setSelectedIds(new Set());
        fetchCandidates();
      } else {
        toast.error((res as any)?.data?.message ?? (res as any)?.message ?? "Request failed");
      }
    } catch (err: any) {
      toast.error(err?.response?.data?.message ?? err?.message ?? "Something went wrong");
    } finally {
      setCorrectionLoading(false);
    }
  };

  const getActiveFiltersCount = () => {
    let count = 0;
    if (search) count++;
    if (employmentTypeFilter !== "all") count++;
    if (expatFilter !== "all") count++;
    if (divisionFilter !== "all") count++;
    if (subdivisionFilter !== "all") count++;
    if (showStatusFilter && statusFilter !== "all") count++;
    if (dateFilterMode !== "all") count++;
    return count;
  };

  const getAvailableDivisions = () => {
    if (filterOptions.divisions?.length) return filterOptions.divisions;
    return Array.from(
      new Set(candidates.map((c) => c.divisionCode).filter(Boolean)),
    ).sort();
  };

  const getAvailableEmploymentTypes = () => {
    if (filterOptions.employmentTypes?.length)
      return filterOptions.employmentTypes;
    return Array.from(
      new Set(candidates.map((c) => c.employmentType).filter(Boolean)),
    ).sort();
  };

  const getAvailableStatuses = (): string[] => {
    if (filterOptions.statuses?.length) return filterOptions.statuses;
    return Array.from(
      new Set(
        candidates
          .map((c) => c.status)
          .filter((s): s is string => typeof s === "string" && s.length > 0),
      ),
    ).sort();
  };

  const getStartDate = (candidate: Candidate) => {
    return new Date(candidate.commencementDate).toLocaleDateString("en-US", {
      month: "short",
      day: "numeric",
      year: "numeric",
    });
  };

  const handleSort = (key: string) => {
    if (sortKey === key) {
      setParams({ sortOrder: sortOrder === "asc" ? "desc" : "asc" });
    } else {
      setParams({
        sortKey: key,
        sortOrder: key === "updated" || key === "dates" ? "desc" : "asc",
      });
    }
  };

  const sortedAndPaginated = useMemo(() => {
    const field = (SORT_FIELDS[sortKey] || sortKey) as keyof Candidate;
    const sorted = [...candidates].sort((a, b) => {
      const aVal = a[field];
      const bVal = b[field];
      const aStr =
        typeof aVal === "string" ? aVal.toLowerCase() : String(aVal ?? "");
      const bStr =
        typeof bVal === "string" ? bVal.toLowerCase() : String(bVal ?? "");
      if (aStr < bStr) return sortOrder === "asc" ? -1 : 1;
      if (aStr > bStr) return sortOrder === "asc" ? 1 : -1;
      return 0;
    });
    return sorted;
  }, [candidates, sortKey, sortOrder]);

  const totalPages = Math.max(1, Math.ceil(totalItems / itemsPerPage));

  const detailsHref = (item: Candidate) =>
    `/executive/${filter}/${item.id}?name=${encodeURIComponent(
      slugify(item.fullName || ""),
    )}`;

  // For GENERAL_HR_MANAGER, "select all" only targets SM_HR-step candidates
  const smhrPageCandidates = sortedAndPaginated.filter(canBulkSelect);
  const allPageSelected =
    smhrPageCandidates.length > 0 &&
    smhrPageCandidates.every((c) => selectedIds.has(c.id));
  const somePageSelected =
    smhrPageCandidates.some((c) => selectedIds.has(c.id)) && !allPageSelected;

  const checkboxColumn = {
    key: "__select__",
    header: (
      <input
        type="checkbox"
        checked={allPageSelected}
        ref={(el: HTMLInputElement | null) => { if (el) el.indeterminate = somePageSelected; }}
        onChange={handleSelectAll}
        className="h-4 w-4 rounded border-gray-300 accent-green-600 cursor-pointer"
        title="Select all on this page"
      />
    ),
    headerClassName: "w-10 px-4",
    className: "w-10 px-4",
    render: (item: Candidate) => {
      if (!canBulkSelect(item)) return <span className="w-4 h-4 inline-block" />;
      return (
        <input
          type="checkbox"
          checked={selectedIds.has(item.id)}
          onClick={(e) => handleToggleSelect(item.id, e)}
          onChange={() => {}}
          className="h-4 w-4 rounded border-gray-300 text-green-600 cursor-pointer accent-green-600"
        />
      );
    },
  };

  const serialColumn = {
    key: "__serial__",
    header: "#",
    headerClassName: "w-12 px-4 text-center",
    className: "w-12 px-4 text-center text-sm text-gray-500",
    render: (_item: Candidate, index: number) =>
      (currentPage - 1) * itemsPerPage + index + 1,
  };

  const columns = [
    ...(showCheckboxes ? [checkboxColumn] : []),
    ...(showCheckboxes ? [serialColumn] : []),
    {
      key: "candidate",
      header: "Candidate",
      sortable: true,
      render: (item: Candidate) => (
        <div className="flex items-center space-x-3">
          <AvatarWithPhoto
            name={item.fullName}
            profilePhotoUrl={item.profilePhotoUrl}
          />
          <div className="space-y-1">
            <div className="font-medium text-gray-900">{item.fullName}</div>
            <div className="flex items-center text-sm text-gray-500">
              <Mail className="h-3 w-3 mr-1" />
              <span className="truncate">{item.email}</span>
            </div>
            {(filter === "total" || filter === "approved") && (
              <div className="text-xs text-gray-400">ID: {item.employeeId}</div>
            )}
          </div>
        </div>
      ),
    },
    {
      key: "position",
      header: "Position",
      sortable: true,
      render: (item: Candidate) => (
        <div className="space-y-2">
          <div className="font-medium text-gray-900">
            {toDisplayText(item.designation)}
          </div>
          <EmploymentTypeBadge type={toDisplayText(item.employmentType)} />
        </div>
      ),
    },
    {
      key: "division",
      header: "Division",
      sortable: false,
      render: (item: Candidate) => {
        // const code = toDisplayText(item.divisionCode);
        return (
          <div className="space-y-2">
            <div className="flex items-center text-sm text-gray-700">
              {/* <Building className="h-3 w-3 mr-1" /> */}
              <span>{item.divisionName}</span>
            </div>
            
          </div>
        );
      },
    },

    {
      key: "subdivision",
      header: "Sub Division",
      sortable: false,
      render: (item: Candidate) => {
        // const code = toDisplayText(item.subdivisionCode);
        return (
          <div className="space-y-2">
            <div className="flex items-center text-sm text-gray-700">
              {/* <Building className="h-3 w-3 mr-1" /> */}
              <span>{item.subDivisionName}</span>
            </div>
            
          </div>
        );
      },
    },


    {
      key: "type",
      header: "Type",
      sortable: true,
      render: (item: Candidate) => (
        <div className="space-y-1">
          <Badge
            variant={item.isExpat ? "default" : "secondary"}
            className="text-xs"
          >
            {item.isExpat ? "Expat" : "Local"}
          </Badge>
        </div>
      ),
    },
    {
      key: "dates",
      header: "Dates",
      sortable: true,
      render: (item: Candidate) => (
        <div className="space-y-2">
          <div className="flex items-center text-sm text-gray-600">
            <Calendar className="h-3 w-3 mr-1" />
            <span>Start: {getStartDate(item)}</span>
          </div>
        </div>
      ),
    },
    {
      key: "updated",
      header: "Updated",
      sortable: true,
      render: (item: Candidate) => (
        <div className="text-sm text-gray-600">
          {item.updatedAt
            ? new Date(item.updatedAt).toLocaleDateString("en-US", {
                month: "short",
                day: "numeric",
                year: "numeric",
              })
            : "—"}
        </div>
      ),
    },
    {
      key: "status",
      header: "Status",
      sortable: true,
      render: (item: Candidate) => (
        <div className="space-y-1">
          <StatusBadge status={toDisplayText(item.status)} />
          {filter === "pending" && isGeneralHRManager && item.pendingAtRole && (
            <span className={`inline-flex items-center px-2 py-0.5 rounded text-xs font-medium ${
              item.pendingAtRole === "GM"
                ? "bg-purple-50 text-purple-700 border border-purple-200"
                : "bg-blue-50 text-blue-700 border border-blue-200"
            }`}>
              {item.pendingAtRole === "GM" ? "Awaiting GM" : "Awaiting SM HR"}
            </span>
          )}
        </div>
      ),
    },
    {
      key: "actions",
      header: "Actions",
      render: (item: Candidate) => (
        <div className="flex items-center gap-2">
          <Button
            variant="outline"
            size="sm"
            onClick={() => router.push(detailsHref(item))}
            className="gap-2 cursor-pointer"
          >
            <Eye className="h-4 w-4" />
            View
          </Button>
          {filter === "pending" && isGeneralHRManager && item.pendingAtRole === "GM" && (
            <Button
              size="sm"
              onClick={() => router.push(detailsHref(item))}
              className="gap-2 cursor-pointer bg-gradient-to-r from-purple-600 to-violet-600 hover:from-purple-700 hover:to-violet-700 text-white"
            >
              <CheckCircle2 className="h-4 w-4" />
              Contract
            </Button>
          )}
        </div>
      ),
    },
  ];

  return (
    <>
    {/* ── Bulk Approval Modal ─────────────────────────────────────────── */}
    <Dialog open={bulkModalOpen} onOpenChange={(open) => { if (!open && !bulkLoading) closeBulkModal(); }}>
      <DialogContent className="sm:max-w-lg max-h-[90vh] flex flex-col bg-white p-0">
        <div className="relative flex flex-col flex-1 min-h-0 overflow-hidden">
          <div className="absolute -top-4 left-1/2 -translate-x-1/2 z-10">
            <div className="w-12 h-12 rounded-full bg-gradient-to-br from-green-100 to-emerald-100 flex items-center justify-center">
              <CheckCircle2 className="h-6 w-6 text-green-600" />
            </div>
          </div>

          <DialogHeader className="pt-8 px-6 pb-2 shrink-0">
            <DialogTitle className="text-center text-2xl font-bold text-gray-900">
              OK to Proceed
            </DialogTitle>
            <DialogDescription className="text-center text-gray-600">
              Confirm approval for {selectedIds.size} selected candidate{selectedIds.size !== 1 ? "s" : ""}
            </DialogDescription>
          </DialogHeader>

          <div className="space-y-6 py-4 px-6 overflow-y-auto flex-1 min-h-0">
            {/* Signature Section */}
            <div className="space-y-3">
              <Label htmlFor="bulk-signature" className="text-gray-700 flex items-center gap-2">
                <FileSignature className="h-4 w-4" />
                Upload Signature
              </Label>

              {profileSignLoading ? (
                <div className="flex items-center gap-3 py-4 rounded-lg bg-gray-50 border border-gray-200">
                  <Loader2 className="h-5 w-5 animate-spin text-gray-500" />
                  <span className="text-sm text-gray-600">Fetching your signature from Profile…</span>
                </div>
              ) : profileSignUrl ? (
                <div className="flex items-center gap-4 p-4 rounded-lg bg-green-50 border border-green-200">
                  <img
                    src={profileSignUrl}
                    alt="Your signature"
                    className="h-16 w-auto max-w-[160px] object-contain bg-white rounded border border-green-200"
                    referrerPolicy="no-referrer"
                  />
                  <div>
                    <p className="text-sm font-medium text-green-800">Signature from Profile</p>
                    <p className="text-xs text-green-600">This will be used on the offer letters</p>
                  </div>
                </div>
              ) : (
                <p className="text-xs text-amber-600 bg-amber-50 border border-amber-200 rounded-lg px-3 py-2">
                  Upload your signature in the Profile section first. It will be used automatically for approvals.
                </p>
              )}

              {profileSignUrl && (
                <p className="text-xs text-gray-500">To use a different signature, upload below.</p>
              )}

              {!bulkFileName ? (
                <div className="border-2 border-dashed border-gray-300 rounded-lg p-6 text-center hover:border-green-500 transition-colors">
                  <input
                    type="file"
                    id="bulk-signature"
                    ref={bulkFileInputRef}
                    onChange={handleBulkFileChange}
                    accept="image/png"
                    className="hidden"
                  />
                  <Button
                    type="button"
                    variant="outline"
                    onClick={() => bulkFileInputRef.current?.click()}
                    className="gap-2 border-green-200 text-green-700 hover:bg-green-50 cursor-pointer"
                  >
                    <Upload className="h-4 w-4" />
                    Override with different signature (optional)
                  </Button>
                  <p className="text-xs text-gray-500 mt-3">Supported formats: PNG only (Max 300KB)</p>
                </div>
              ) : (
                <div className="border border-green-200 bg-green-50 rounded-lg p-4">
                  <div className="flex items-center justify-between">
                    <div className="flex items-center gap-3">
                      <FileUp className="h-5 w-5 text-green-600" />
                      <div>
                        <p className="text-sm font-medium text-green-800">{bulkFileName}</p>
                        <p className="text-xs text-green-600">
                          {bulkSignatureFile && `${(bulkSignatureFile.size / 1024).toFixed(1)} KB`}
                        </p>
                      </div>
                    </div>
                    <Button
                      type="button"
                      variant="ghost"
                      size="sm"
                      onClick={handleBulkRemoveFile}
                      className="h-8 w-8 p-0 text-red-600 hover:text-red-700 hover:bg-red-50 cursor-pointer"
                    >
                      <X className="h-4 w-4" />
                    </Button>
                  </div>
                </div>
              )}
            </div>

            {/* Comment */}
            <div className="space-y-3">
              <Label htmlFor="bulk-comment" className="text-gray-700">
                Add a remark <span className="text-gray-400">(Optional)</span>
              </Label>
              <Textarea
                id="bulk-comment"
                placeholder="Add your comments or notes about this approval..."
                value={bulkComment}
                onChange={(e) => setBulkComment(e.target.value)}
                className="min-h-[100px] resize-none bg-white border-gray-300"
              />
              <p className="text-xs text-gray-500">This remark will be visible in each candidate's approval timeline.</p>
            </div>

            {/* Info box */}
            <div className="bg-blue-50 border border-blue-100 rounded-lg p-4">
              <div className="flex items-start gap-3">
                <ShieldAlert className="h-5 w-5 text-blue-600 mt-0.5 shrink-0" />
                <div>
                  <p className="text-sm font-medium text-blue-800">Approval Confirmation</p>
                  <p className="text-xs text-blue-700 mt-1">
                    By approving, you confirm that all {selectedIds.size} candidate(s) information has been reviewed and meets requirements. Your signature will be attached to each approval document.
                  </p>
                </div>
              </div>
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
            <Button
              variant="outline"
              onClick={closeBulkModal}
              disabled={bulkLoading}
              className="flex-1 bg-white cursor-pointer disabled:cursor-not-allowed"
            >
              <X className="h-4 w-4 mr-2" />
              Cancel
            </Button>
            <Button
              onClick={handleBulkApprove}
              disabled={
                bulkLoading ||
                (!profileSignLoading && !profileSignUrl && !bulkSignatureFile)
              }
              className="flex-1 bg-gradient-to-r from-green-600 to-emerald-600 hover:from-green-700 hover:to-emerald-700 text-white shadow-md cursor-pointer disabled:cursor-not-allowed"
            >
              {bulkLoading ? (
                <>
                  <Clock className="h-4 w-4 mr-2 animate-spin" />
                  Approving {bulkProgress?.processed ?? 0} / {bulkProgress?.total ?? selectedIds.size}…
                </>
              ) : (
                <>
                  <CheckCircle2 className="h-4 w-4 mr-2" />
                  Confirm Approval
                </>
              )}
            </Button>
          </DialogFooter>
        </div>
      </DialogContent>
    </Dialog>

    {/* ── Bulk Request Correction Modal ───────────────────────────────── */}
    <Dialog open={correctionModalOpen} onOpenChange={(open) => { if (!open) closeCorrectionModal(); }}>
      <DialogContent className="sm:max-w-lg max-h-[90vh] flex flex-col bg-white p-0">
        <div className="relative flex flex-col flex-1 min-h-0 overflow-hidden">
          <div className="absolute -top-4 left-1/2 -translate-x-1/2 z-10">
            <div className="w-12 h-12 rounded-full bg-gradient-to-br from-amber-100 to-orange-100 flex items-center justify-center">
              <RotateCcw className="h-6 w-6 text-amber-600" />
            </div>
          </div>

          <DialogHeader className="pt-8 px-6 pb-2 shrink-0">
            <DialogTitle className="text-center text-2xl font-bold text-gray-900">
              Request Correction
            </DialogTitle>
            <DialogDescription className="text-center text-gray-600">
              Send {selectedIds.size} selected candidate{selectedIds.size !== 1 ? "s" : ""} back for correction
            </DialogDescription>
          </DialogHeader>

          <div className="space-y-6 py-4 px-6 overflow-y-auto flex-1 min-h-0">
            {/* Send to */}
            <div className="space-y-3">
              <Label htmlFor="correction-target-role" className="text-gray-700">
                Send to
              </Label>
              <Select value={correctionTargetRole} onValueChange={setCorrectionTargetRole}>
                <SelectTrigger id="correction-target-role" className="w-full bg-white">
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

            {/* Comment */}
            <div className="space-y-3">
              <Label htmlFor="correction-comment" className="text-gray-700">
                Correction details <span className="text-red-500">*</span>
              </Label>
              <Textarea
                id="correction-comment"
                placeholder="Describe what needs to be corrected..."
                value={correctionComment}
                onChange={(e) => setCorrectionComment(e.target.value)}
                className="min-h-[100px] resize-none bg-white border-gray-300"
              />
              <p className="text-xs text-gray-500">This will be visible in each candidate&apos;s approval timeline.</p>
            </div>

            {/* Info box */}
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
            <Button
              variant="outline"
              onClick={closeCorrectionModal}
              disabled={correctionLoading}
              className="flex-1 bg-white cursor-pointer disabled:cursor-not-allowed"
            >
              <X className="h-4 w-4 mr-2" />
              Cancel
            </Button>
            <Button
              onClick={handleBulkRequestCorrection}
              disabled={correctionLoading || !correctionTargetRole || !correctionComment.trim()}
              className="flex-1 bg-gradient-to-r from-amber-600 to-orange-600 hover:from-amber-700 hover:to-orange-700 text-white shadow-md cursor-pointer disabled:cursor-not-allowed"
            >
              {correctionLoading ? (
                <>
                  <Clock className="h-4 w-4 mr-2 animate-spin" />
                  Processing…
                </>
              ) : (
                <>
                  <RotateCcw className="h-4 w-4 mr-2" />
                  Confirm Request
                </>
              )}
            </Button>
          </DialogFooter>
        </div>
      </DialogContent>
    </Dialog>

    <div className="min-h-screen bg-gray-50 w-full min-w-0 max-w-full overflow-x-hidden">
      <div className="mx-auto max-w-7xl w-full min-w-0 p-4 md:p-6 space-y-6 overflow-x-hidden">
        {statsCardOn && (
          <StatsCardBanner label={statsCardLabel} onClear={clearStatsCard} />
        )}
        {fetchError && (
          <div className="rounded-lg border border-amber-200 bg-amber-50 px-4 py-3 text-sm text-amber-800 flex items-center justify-between gap-3">
            <span>{fetchError}</span>
            <Button
              variant="outline"
              size="sm"
              onClick={() => {
                setFetchError(null);
                fetchCandidates();
              }}
              className="shrink-0 cursor-pointer"
            >
              Try again
            </Button>
          </div>
        )}
        <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
          <div className="min-w-0">
            <h1 className="text-2xl md:text-3xl font-bold text-gray-900 truncate">
              {config.title}
            </h1>
            <p className="text-gray-600 mt-1">{config.subtitle}</p>
          </div>
          <div className="flex flex-wrap items-center gap-3 shrink-0">
            <div className="px-4 py-2 bg-white rounded-lg border border-gray-300">
              <div className="flex items-center gap-2">
                <Users className="h-4 w-4 text-gray-500" />
                <span className="text-sm font-medium text-gray-700">
                  {useServerPagination
                    ? `${candidates.length} of ${totalItems}`
                    : `${candidates.length}`}
                </span>
              </div>
            </div>
            <Button
              variant="outline"
              onClick={fetchCandidates}
              disabled={isLoading}
              className="gap-2 cursor-pointer disabled:cursor-not-allowed"
            >
              <RefreshCw
                className={`h-4 w-4 ${isLoading ? "animate-spin" : ""}`}
              />
              {isLoading ? "Refreshing..." : "Refresh"}
            </Button>
            <button
              type="button"
              onClick={handleExportExcel}
              disabled={isLoading || isExporting}
              className="inline-flex items-center justify-center gap-2 px-4 py-2 rounded-lg border border-green-300 bg-green-50 text-sm font-medium text-green-700 shadow-sm hover:bg-green-100 transition-colors duration-200 shrink-0 disabled:opacity-50 cursor-pointer"
            >
              <Download
                className={`h-4 w-4 ${isExporting ? "animate-spin" : ""}`}
              />
              {isExporting ? "Exporting..." : "Export Excel"}
            </button>
          </div>
        </div>

        <Card className="bg-white border border-gray-200">
          <CardContent className="p-6">
            <div className="space-y-4">
              <div className="relative">
                <Search className="absolute left-3 top-1/2 transform -translate-y-1/2 h-4 w-4 text-gray-400" />
                <input
                  value={searchInput}
                  onChange={(e) => handleSearchChange(e.target.value)}
                  placeholder={`Search by name, email, position, or employee ID...`}
                  className="w-full pl-10 pr-4 py-2.5 border border-gray-300 rounded-lg focus:ring-2 focus:ring-blue-500 focus:border-blue-500"
                />
              </div>
              <div className="flex flex-wrap items-center gap-3">
                <select
                  value={expatFilter}
                  onChange={(e) => setExpatFilter(e.target.value)}
                  className="px-3 py-2 border border-gray-300 rounded-lg focus:ring-2 focus:ring-blue-500 focus:border-blue-500"
                >
                  <option value="all">All</option>
                  <option value="expat">Expat</option>
                  <option value="local">Local</option>
                </select>

                <select
                  value={divisionFilter}
                  onChange={(e) => setDivisionFilter(e.target.value)}
                  className="px-3 py-2 border border-gray-300 rounded-lg focus:ring-2 focus:ring-blue-500 focus:border-blue-500 min-w-[160px]"
                >
                  <option value="all">All Divisions</option>
                  {availableDivisions.map((division) => (
                    <option key={division.code} value={division.code}>
                      {division.code} — {division.name}
                    </option>
                  ))}
                </select>

                <select
                  value={subdivisionFilter}
                  onChange={(e) => setSubdivisionFilter(e.target.value)}
                  disabled={divisionFilter === "all" && filteredSubdivisions.length === 0}
                  className="px-3 py-2 border border-gray-300 rounded-lg focus:ring-2 focus:ring-blue-500 focus:border-blue-500 min-w-[160px] disabled:opacity-50 disabled:cursor-not-allowed"
                >
                  <option value="all">
                    {divisionFilter === "all" ? "All Subdivisions" : "All Subdivisions"}
                  </option>
                  {filteredSubdivisions.map((subdivision) => (
                    <option key={subdivision.code} value={subdivision.code}>
                      {subdivision.code} — {subdivision.name}
                    </option>
                  ))}
                  {divisionFilter !== "all" && filteredSubdivisions.length === 0 && (
                    <option value="no-subdivisions" disabled>
                      No subdivisions available
                    </option>
                  )}
                </select>

                {showStatusFilter && (
                  <select
                    value={statusFilter}
                    onChange={(e) => setStatusFilter(e.target.value)}
                    className="px-3 py-2 border border-gray-300 rounded-lg focus:ring-2 focus:ring-blue-500 focus:border-blue-500"
                  >
                    <option value="all">All Statuses</option>
                    {getAvailableStatuses().map((status) => (
                      <option key={status} value={status}>
                        {String(status).replace(/_/g, " ")}
                      </option>
                    ))}
                  </select>
                )}

                {!statsCardOn && (
                  <select
                    value={dateFilterMode}
                    onChange={(e) =>
                      setDateFilterMode(e.target.value as DateFilterMode)
                    }
                    className="px-3 py-2 border border-gray-300 rounded-lg focus:ring-2 focus:ring-blue-500 focus:border-blue-500"
                  >
                    <option value="all">All Time</option>
                    <option value="day">Day</option>
                    <option value="month">Month</option>
                  </select>
                )}

                {dateFilterMode === "day" && (
                  <input
                    type="date"
                    value={dateFilterValue}
                    onChange={(e) => setDateFilterValue(e.target.value)}
                    className="px-3 py-2 border border-gray-300 rounded-lg focus:ring-2 focus:ring-blue-500 focus:border-blue-500"
                  />
                )}

                {dateFilterMode === "month" && (
                  <input
                    type="month"
                    value={dateFilterValue}
                    onChange={(e) => setDateFilterValue(e.target.value)}
                    className="px-3 py-2 border border-gray-300 rounded-lg focus:ring-2 focus:ring-blue-500 focus:border-blue-500"
                  />
                )}

                {getActiveFiltersCount() > 0 && (
                  <Button
                    variant="ghost"
                    onClick={handleClearFilters}
                    className="text-gray-600 hover:text-gray-900 cursor-pointer"
                  >
                    Clear filters
                  </Button>
                )}
              </div>
            </div>
          </CardContent>
        </Card>

        {/* Selection bar */}
        {showCheckboxes && selectedIds.size > 0 && (
          <div className="flex items-center justify-between px-4 py-3 bg-green-50 border border-green-200 rounded-xl">
            <div className="flex items-center gap-3">
              <span className="text-sm font-medium text-green-800">
                {selectedIds.size} candidate{selectedIds.size !== 1 ? "s" : ""} selected
              </span>
              <button
                type="button"
                onClick={() => setSelectedIds(new Set())}
                className="text-xs text-green-600 hover:text-green-800 underline cursor-pointer"
              >
                Clear
              </button>
            </div>
            <div className="flex items-center gap-2">
              {!hasMixedWorkflowSelection && (
                <Button
                  variant="outline"
                  onClick={openCorrectionModal}
                  className="gap-2 border-amber-300 text-amber-700 hover:bg-amber-50 bg-white cursor-pointer"
                >
                  <RotateCcw className="h-4 w-4" />
                  Request Correction ({selectedIds.size})
                </Button>
              )}
              <Button
                onClick={() => setBulkModalOpen(true)}
                className="gap-2 bg-gradient-to-r from-green-600 to-emerald-600 hover:from-green-700 hover:to-emerald-700 text-white shadow-sm cursor-pointer"
              >
                <ThumbsUp className="h-4 w-4" />
                OK to Proceed ({selectedIds.size})
              </Button>
            </div>
          </div>
        )}

        <Card className="bg-white border border-gray-200 w-full min-w-0 max-w-full overflow-hidden">
          <CardContent className="p-0 w-full min-w-0 max-w-full overflow-hidden">
            <ReusableTable
              data={sortedAndPaginated}
              columns={columns}
              loading={isLoading}
              emptyMessage={config.emptyMessage}
              hoverEffect
              striped
              onRowClick={(item) => router.push(detailsHref(item))}
              sortKey={sortKey}
              sortOrder={sortOrder}
              onSort={handleSort}
            />
            {!isLoading && candidates.length > 0 && (
              <PaginationComponent
                currentPage={currentPage}
                totalPages={totalPages}
                totalItems={totalItems}
                itemsPerPage={itemsPerPage}
                onPageChange={setCurrentPage}
                onItemsPerPageChange={(v) => setItemsPerPage(v)}
                itemsPerPageOptions={[5, 10, 20, 50]}
                showItemsPerPage
                showInfo
              />
            )}
          </CardContent>
        </Card>
      </div>
    </div>
    </>
  );
}

export default function ExecutiveCandidatesListPage(props: ExecutiveCandidatesListPageProps) {
  return (
    <Suspense fallback={<div className="p-6">Loading...</div>}>
      <ExecutiveCandidatesListPageContent {...props} />
    </Suspense>
  );
}