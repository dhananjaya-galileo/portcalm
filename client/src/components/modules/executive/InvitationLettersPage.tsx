"use client";

import { useEffect, useState, useCallback, useRef, useMemo } from "react";
import { Card, CardContent, CardHeader } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Label } from "@/components/ui/label";
import { Input } from "@/components/ui/input";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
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
  Loader2,
  ThumbsUp,
  Upload,
  FileUp,
  X,
  FileText,
  Search,
  Filter,
  CheckCircle2,
  Clock,
  RefreshCw,
  ExternalLink,
  FileCheck,
  PenLine,
  FileSignature,
} from "lucide-react";
import toast from "react-hot-toast";
import ReusableTable from "@/components/modules/visa/shared/ui/ReusableTable";
import PaginationComponent from "@/components/modules/visa/shared/ui/PaginationComponent";
import {
  getLeVisaIssuedPendingInviteLetter,
  getLeVisaIssuedApprovedInviteLetter,
  getInvitationLetterPdfUrl,
  approveInvitationLettersInBatches,
  viewDocumentByKey,
} from "@/api/executives";
import {
  listUserDocuments,
  getUserDocumentViewUrl,
  type UserDocument,
} from "@/api/user-documents";

export interface VisaImmigrantDocument {
  id: string;
  documentType: string;
  fileName: string;
  fileKey?: string;
  isApproved: boolean;
  uploadedAt?: string;
}

export interface PendingInviteLetterCandidate {
  id: string;
  fullName?: string;
  email?: string;
  employeeId?: string;
  positionAppliedFor?: string;
  designation?: { title?: string } | string;
  documents?: Array<{
    id: string;
    documentType: string;
    fileName: string;
    fileKey?: string;
    isApproved: boolean;
  }>;
  [key: string]: unknown;
}

const PAGE_SIZE_OPTIONS = [5, 10, 15, 25, 50];
const DEFAULT_PAGE_SIZE = 10;

function getDesignationTitle(c: PendingInviteLetterCandidate): string {
  const d = c.designation;
  return (
    (typeof d === "object" && d?.title) ||
    (typeof d === "string" ? d : "") ||
    ""
  );
}

export default function InvitationLettersPage() {
  const [activeTab, setActiveTab] = useState<"pending" | "approved">("pending");

  // Pending state
  const [pendingItems, setPendingItems] = useState<
    PendingInviteLetterCandidate[]
  >([]);
  const [pendingTotalCount, setPendingTotalCount] = useState(0);
  const [pendingStatsCount, setPendingStatsCount] = useState<number | null>(
    null,
  );
  const [pendingPage, setPendingPage] = useState(1);
  const [pendingLimit, setPendingLimit] = useState(DEFAULT_PAGE_SIZE);
  const [pendingSearch, setPendingSearch] = useState("");
  const [pendingDesignationFilter, setPendingDesignationFilter] =
    useState("all");
  const [pendingLoading, setPendingLoading] = useState(true);
  const [selectedIds, setSelectedIds] = useState<Set<string>>(new Set());

  // Approved state
  const [approvedItems, setApprovedItems] = useState<
    PendingInviteLetterCandidate[]
  >([]);
  const [approvedTotalCount, setApprovedTotalCount] = useState(0);
  const [approvedStatsCount, setApprovedStatsCount] = useState<number | null>(
    null,
  );
  const [approvedPage, setApprovedPage] = useState(1);
  const [approvedLimit, setApprovedLimit] = useState(DEFAULT_PAGE_SIZE);
  const [approvedSearch, setApprovedSearch] = useState("");
  const [approvedDesignationFilter, setApprovedDesignationFilter] =
    useState("all");
  const [approvedLoading, setApprovedLoading] = useState(false);
  const [viewPdfLoading, setViewPdfLoading] = useState<string | null>(null);
  const [docViewLoading, setDocViewLoading] = useState<Record<string, boolean>>(
    {},
  );

  // Approve modal
  const [approveModalOpen, setApproveModalOpen] = useState(false);
  const [signatureFile, setSignatureFile] = useState<File | null>(null);
  const [fileName, setFileName] = useState("");
  const [approveLoading, setApproveLoading] = useState(false);
  const [approveProgress, setApproveProgress] = useState<{
    processed: number;
    total: number;
  } | null>(null);
  const [profileSignUrl, setProfileSignUrl] = useState<string | null>(null);
  const [profileSignLoading, setProfileSignLoading] = useState(false);
  const fileInputRef = useRef<HTMLInputElement>(null);

  // Fetch profile signature when approve modal opens
  useEffect(() => {
    if (!approveModalOpen) return;
    setProfileSignLoading(true);
    setProfileSignUrl(null);
    listUserDocuments()
      .then(
        async (res: {
          success?: boolean;
          data?: UserDocument[];
          documents?: UserDocument[];
        }) => {
          const list = Array.isArray(res?.data)
            ? res.data
            : Array.isArray(res?.documents)
              ? res.documents
              : [];
          const first = list[0];
          const urlFromList =
            first?.fileUrl ??
            (first as { signedUrl?: string; url?: string })?.signedUrl ??
            (first as { signedUrl?: string; url?: string })?.url;
          if (urlFromList) {
            setProfileSignUrl(urlFromList);
            return;
          }
          if (first?.id) {
            try {
              const url = await getUserDocumentViewUrl(first.id);
              setProfileSignUrl(url);
            } catch {
              setProfileSignUrl(null);
            }
          } else {
            setProfileSignUrl(null);
          }
        },
      )
      .catch(() => setProfileSignUrl(null))
      .finally(() => setProfileSignLoading(false));
  }, [approveModalOpen]);

  const fetchPending = useCallback(async () => {
    setPendingLoading(true);
    try {
      const res = await getLeVisaIssuedPendingInviteLetter({
        page: pendingPage,
        limit: pendingLimit,
        search: pendingSearch.trim() || undefined,
        designation:
          pendingDesignationFilter === "all"
            ? undefined
            : pendingDesignationFilter,
      });
      const items = Array.isArray(res?.items) ? res.items : [];
      setPendingItems(items);
      setPendingTotalCount(res?.totalCount ?? 0);
      if (!pendingSearch.trim() && pendingDesignationFilter === "all") {
        setPendingStatsCount(res?.totalCount ?? 0);
      }
    } catch (err) {
      console.error("Failed to fetch pending:", err);
      toast.error("Failed to load candidates with pending invitation letters");
      setPendingItems([]);
      setPendingTotalCount(0);
    } finally {
      setPendingLoading(false);
    }
  }, [pendingPage, pendingLimit, pendingSearch, pendingDesignationFilter]);

  const fetchApproved = useCallback(async () => {
    setApprovedLoading(true);
    try {
      const res = await getLeVisaIssuedApprovedInviteLetter({
        page: approvedPage,
        limit: approvedLimit,
        search: approvedSearch.trim() || undefined,
        designation:
          approvedDesignationFilter === "all"
            ? undefined
            : approvedDesignationFilter,
      });
      const items = Array.isArray(res?.items) ? res.items : [];
      setApprovedItems(items);
      setApprovedTotalCount(res?.totalCount ?? 0);
      if (!approvedSearch.trim() && approvedDesignationFilter === "all") {
        setApprovedStatsCount(res?.totalCount ?? 0);
      }
    } catch (err) {
      console.error("Failed to fetch approved:", err);
      toast.error("Failed to load approved invitation letters");
      setApprovedItems([]);
      setApprovedTotalCount(0);
    } finally {
      setApprovedLoading(false);
    }
  }, [approvedPage, approvedLimit, approvedSearch, approvedDesignationFilter]);

  useEffect(() => {
    if (activeTab === "pending") fetchPending();
  }, [activeTab, fetchPending]);

  useEffect(() => {
    if (activeTab === "approved") fetchApproved();
  }, [activeTab, fetchApproved]);

  useEffect(() => {
    const loadCounts = async () => {
      try {
        const [pendingRes, approvedRes] = await Promise.all([
          getLeVisaIssuedPendingInviteLetter({ page: 1, limit: 1 }),
          getLeVisaIssuedApprovedInviteLetter({ page: 1, limit: 1 }),
        ]);
        setPendingStatsCount(pendingRes?.totalCount ?? 0);
        setApprovedStatsCount(approvedRes?.totalCount ?? 0);
      } catch {
        /* ignore */
      }
    };
    loadCounts();
  }, []);

  const handleViewPdf = async (candidateId: string) => {
    setViewPdfLoading(candidateId);
    try {
      const url = await getInvitationLetterPdfUrl(candidateId);
      if (url) {
        window.open(url, "_blank", "noopener,noreferrer");
      } else {
        toast.error("Could not load invitation letter");
      }
    } catch {
      toast.error("Failed to open invitation letter");
    } finally {
      setViewPdfLoading(null);
    }
  };

  const handleViewByKey = async (fileKey: string) => {
    setDocViewLoading((prev) => ({ ...prev, [fileKey]: true }));
    let objectUrl: string | null = null;
    try {
      objectUrl = await viewDocumentByKey(fileKey);
      window.open(objectUrl, "_blank", "noopener,noreferrer");
    } catch {
      toast.error("Failed to open document");
    } finally {
      setDocViewLoading((prev) => ({ ...prev, [fileKey]: false }));
      // Revoke after a short delay to ensure the new tab has loaded the blob
      if (objectUrl) setTimeout(() => URL.revokeObjectURL(objectUrl!), 60_000);
    }
  };

  const handleFileChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (file) {
      const validTypes = [
        "image/jpeg",
        "image/jpg",
        "image/png",
        "image/svg+xml",
        "application/pdf",
      ];
      if (!validTypes.includes(file.type)) {
        toast.error("Please upload a valid image or PDF (JPEG, PNG, SVG, PDF)");
        return;
      }
      if (file.size > 5 * 1024 * 1024) {
        toast.error("File size must be less than 5MB");
        return;
      }
      setSignatureFile(file);
      setFileName(file.name);
    }
  };

  const handleRemoveFile = () => {
    setSignatureFile(null);
    setFileName("");
    fileInputRef.current && (fileInputRef.current.value = "");
  };

  const toggleSelect = (id: string) => {
    setSelectedIds((prev) => {
      const next = new Set(prev);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      return next;
    });
  };

  const toggleSelectAllOnPage = () => {
    const idsOnPage = pendingItems.map((c) => c.id);
    const allSelected = idsOnPage.every((id) => selectedIds.has(id));
    if (allSelected) {
      setSelectedIds((prev) => {
        const next = new Set(prev);
        idsOnPage.forEach((id) => next.delete(id));
        return next;
      });
    } else {
      setSelectedIds((prev) => {
        const next = new Set(prev);
        idsOnPage.forEach((id) => next.add(id));
        return next;
      });
    }
  };

  const openApproveModal = () => {
    if (selectedIds.size === 0) {
      toast.error("Please select at least one candidate");
      return;
    }
    setSignatureFile(null);
    setFileName("");
    fileInputRef.current && (fileInputRef.current.value = "");
    setApproveModalOpen(true);
  };

  const closeApproveModal = () => {
    setApproveModalOpen(false);
    setSignatureFile(null);
    setFileName("");
    fileInputRef.current && (fileInputRef.current.value = "");
  };

  const handleApprove = async () => {
    if (selectedIds.size === 0) {
      toast.error("Please select at least one candidate");
      return;
    }
    if (!profileSignUrl && !signatureFile) {
      toast.error(
        "Please upload your signature in Profile first, or upload a signature file",
      );
      return;
    }
    setApproveLoading(true);
    try {
      const { processed, failed, skipped, error } = await approveInvitationLettersInBatches(
        Array.from(selectedIds),
        signatureFile ?? undefined,
        (done, total) => setApproveProgress({ processed: done, total }),
      );
      if (processed === 0) {
        toast.error(error || "Approval failed");
        return;
      }
      const approvedCount = processed - failed - skipped;
      if (error) {
        // A later batch failed after earlier ones went through — those are already approved.
        toast.error(`${approvedCount} approved, then stopped: ${error}`);
      } else if (approvedCount > 0) {
        toast.success(
          failed > 0 || skipped > 0
            ? `${approvedCount} invitation letter(s) approved successfully`
            : "Invitation letters approved successfully",
        );
      }
      if (skipped > 0) {
        toast(`${skipped} invitation letter(s) were already approved and were skipped`, {
          icon: "⏭️",
        });
      }
      if (failed > 0) {
        toast.error(
          `${failed} invitation letter(s) could not be approved and are still pending — please try again`,
          { duration: 8000 },
        );
      }
      closeApproveModal();
      setSelectedIds(new Set());
      setApprovedStatsCount((prev) => (prev ?? 0) + approvedCount);
      setPendingStatsCount((prev) => Math.max(0, (prev ?? 0) - approvedCount));
      await fetchPending();
      if (approvedCount > 0) setActiveTab("approved");
      fetchApproved();
    } catch (err) {
      toast.error(
        err instanceof Error
          ? err.message
          : "Failed to approve invitation letters",
      );
    } finally {
      setApproveLoading(false);
      setApproveProgress(null);
    }
  };

  const pendingDesignations = useMemo(
    () =>
      [
        ...new Set(pendingItems.map(getDesignationTitle).filter(Boolean)),
      ].sort(),
    [pendingItems],
  );
  const approvedDesignations = useMemo(
    () =>
      [
        ...new Set(approvedItems.map(getDesignationTitle).filter(Boolean)),
      ].sort(),
    [approvedItems],
  );


  const pendingColumns = [
    {
      key: "select",
      header: "Select",
      width: "70px",
      align: "center" as const,
      render: (item: PendingInviteLetterCandidate) => (
        <div className="flex justify-center">
          <input
            type="checkbox"
            checked={selectedIds.has(item.id)}
            onChange={(e) => {
              e.stopPropagation();
              toggleSelect(item.id);
            }}
            onClick={(e) => e.stopPropagation()}
            className="h-4 w-4 rounded border-slate-300 accent-amber-600 cursor-pointer"
          />
        </div>
      ),
    },
    {
      key: "fullName",
      header: "Candidate",
      render: (item: PendingInviteLetterCandidate) => (
        <div className="flex items-center gap-3">
          <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg bg-amber-500/10">
            <FileText className="h-4 w-4 text-amber-600" />
          </div>
          <div>
            <p className="font-medium text-slate-900">
              {String(item.fullName ?? item.nameWithInitials ?? "—")}
            </p>
            {item.employeeId && (
              <p className="text-xs text-slate-500">{item.employeeId}</p>
            )}
          </div>
        </div>
      ),
    },
    {
      key: "designation",
      header: "Designation",
      render: (item: PendingInviteLetterCandidate) => (
        <span className="text-sm text-slate-600">
          {getDesignationTitle(item) || item.positionAppliedFor || "—"}
        </span>
      ),
    },
    {
      key: "email",
      header: "Email",
      render: (item: PendingInviteLetterCandidate) => (
        <span className="text-sm text-slate-600">{item.email ?? "—"}</span>
      ),
    },
    {
      key: "action",
      header: "Letter",
      render: (item: PendingInviteLetterCandidate) => {
        const invitationDoc = item.documents?.find(
          (d) => d.documentType === "INVITE-LETTER" && d.fileKey,
        );
        const loading = invitationDoc?.fileKey
          ? !!docViewLoading[invitationDoc.fileKey]
          : false;
        return (
          <Button
            size="sm"
            variant="outline"
            onClick={(e) => {
              e.stopPropagation();
              if (invitationDoc?.fileKey)
                handleViewByKey(invitationDoc.fileKey);
            }}
            disabled={loading || !invitationDoc?.fileKey}
            className="gap-1.5 border-amber-200 text-amber-700 hover:bg-amber-50 hover:text-amber-800 disabled:opacity-40"
          >
            {loading ? (
              <Loader2 className="h-3.5 w-3.5 animate-spin" />
            ) : (
              <ExternalLink className="h-3.5 w-3.5" />
            )}
            View
          </Button>
        );
      },
    },
  ];


  const approvedColumns = [
    {
      key: "fullName",
      header: "Candidate",
      render: (item: PendingInviteLetterCandidate) => (
        <div className="flex items-center gap-3">
          <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg bg-emerald-500/10">
            <CheckCircle2 className="h-4 w-4 text-emerald-600" />
          </div>
          <div>
            <p className="font-medium text-slate-900">
              {String(item.fullName ?? item.nameWithInitials ?? "—")}
            </p>
            {item.employeeId && (
              <p className="text-xs text-slate-500">{item.employeeId}</p>
            )}
          </div>
        </div>
      ),
    },
    {
      key: "designation",
      header: "Designation",
      render: (item: PendingInviteLetterCandidate) => (
        <span className="text-sm text-slate-600">
          {getDesignationTitle(item) || item.positionAppliedFor || "—"}
        </span>
      ),
    },
    {
      key: "email",
      header: "Email",
      render: (item: PendingInviteLetterCandidate) => (
        <span className="text-sm text-slate-600">{item.email ?? "—"}</span>
      ),
    },
    {
      key: "action",
      header: "Letter",
      render: (item: PendingInviteLetterCandidate) => {
        const fileKey = item.documents?.[0]?.fileKey;
        const loading = fileKey ? !!docViewLoading[fileKey] : false;
        return (
          <Button
            size="sm"
            variant="outline"
            onClick={(e) => {
              e.stopPropagation();
              if (fileKey) handleViewByKey(fileKey);
            }}
            disabled={loading || !fileKey}
            className="gap-1.5 border-emerald-200 text-emerald-700 hover:bg-emerald-50 hover:text-emerald-800"
          >
            {loading ? (
              <Loader2 className="h-3.5 w-3.5 animate-spin" />
            ) : (
              <ExternalLink className="h-3.5 w-3.5" />
            )}
            View PDF
          </Button>
        );
      },
    },
  ];

  const pendingTotalPages = Math.max(
    1,
    Math.ceil(pendingTotalCount / pendingLimit),
  );
  const approvedTotalPages = Math.max(
    1,
    Math.ceil(approvedTotalCount / approvedLimit),
  );

  const FilterBar = ({
    search,
    onSearchChange,
    designationFilter,
    onDesignationChange,
    designations,
    onSearchPageReset,
  }: {
    search: string;
    onSearchChange: (v: string) => void;
    designationFilter: string;
    onDesignationChange: (v: string) => void;
    designations: string[];
    onSearchPageReset: () => void;
  }) => (
    <div className="flex flex-wrap items-center gap-3">
      <div className="relative">
        <Search className="absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
        <Input
          placeholder="Search name, email, employee ID..."
          value={search}
          onChange={(e) => {
            onSearchChange(e.target.value);
            onSearchPageReset();
          }}
          className="h-9 w-64 pl-9 rounded-lg border-slate-200"
        />
      </div>
      <Select
        value={designationFilter}
        onValueChange={(v) => {
          onDesignationChange(v);
          onSearchPageReset();
        }}
      >
        <SelectTrigger className="h-9 w-48 rounded-lg border-slate-200">
          <Filter className="mr-1.5 h-3.5 w-3.5 text-slate-500" />
          <SelectValue placeholder="Designation" />
        </SelectTrigger>
        <SelectContent>
          <SelectItem value="all">All designations</SelectItem>
          {designations.map((d) => (
            <SelectItem key={d} value={d}>
              {d}
            </SelectItem>
          ))}
        </SelectContent>
      </Select>
    </div>
  );

  return (
    <div className="space-y-6 p-1">
      {/* Page header */}
      <div>
        <h1 className="text-2xl font-bold tracking-tight text-slate-900">
          Invitation Letters
        </h1>
        <p className="mt-1 text-sm text-slate-500">
          Review and approve Invitation letters for candidates.
        </p>
      </div>

      {/* Tabs */}
      <Tabs
        value={activeTab}
        onValueChange={(v) => setActiveTab(v as "pending" | "approved")}
      >
        <TabsList className="grid h-12 w-full max-w-md grid-cols-2 rounded-xl bg-slate-100 p-1">
          <TabsTrigger
            value="pending"
            className="gap-2 rounded-lg data-[state=active]:bg-white data-[state=active]:shadow-sm"
          >
            <Clock className="h-4 w-4" />
            Pending
            {pendingStatsCount != null && (
              <span className="rounded-full bg-amber-100 px-2 py-0.5 text-xs font-medium text-amber-800">
                {pendingStatsCount}
              </span>
            )}
          </TabsTrigger>
          <TabsTrigger
            value="approved"
            className="gap-2 rounded-lg data-[state=active]:bg-white data-[state=active]:shadow-sm"
          >
            <FileCheck className="h-4 w-4" />
            Approved
            {approvedStatsCount != null && (
              <span className="rounded-full bg-emerald-100 px-2 py-0.5 text-xs font-medium text-emerald-800">
                {approvedStatsCount}
              </span>
            )}
          </TabsTrigger>
        </TabsList>

        <TabsContent value="pending" className="mt-6">
          <Card className="overflow-hidden border border-slate-200 shadow-sm">
            <CardHeader className="border-b border-slate-100 bg-amber-50/30 px-6 py-5">
              <div className="flex flex-col gap-4">
                <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
                  <div>
                    <h2 className="text-base font-semibold text-slate-900">
                      Pending Approval
                    </h2>
                    <p className="text-sm text-slate-500">
                      Select candidates and upload your signature to approve.
                    </p>
                  </div>
                  <div className="flex items-center gap-3">
                    <Button
                      variant="outline"
                      size="sm"
                      onClick={fetchPending}
                      disabled={pendingLoading}
                      className="gap-2 rounded-lg"
                    >
                      <RefreshCw
                        className={`h-4 w-4 ${pendingLoading ? "animate-spin" : ""}`}
                      />
                      Refresh
                    </Button>
                    {pendingItems.length > 0 && (
                      <>
                        <label className="flex cursor-pointer items-center gap-2 text-sm text-slate-700">
                          <input
                            type="checkbox"
                            checked={
                              pendingItems.length > 0 &&
                              pendingItems.every((c) => selectedIds.has(c.id))
                            }
                            onChange={toggleSelectAllOnPage}
                            className="h-4 w-4 rounded border-slate-300 accent-amber-600"
                          />
                          Select page
                        </label>
                        <Button
                          onClick={openApproveModal}
                          disabled={selectedIds.size === 0}
                          className="gap-2 rounded-lg bg-amber-600 hover:bg-amber-700 cursor-pointer"
                        >
                          <ThumbsUp className="h-4 w-4 text-white" />
                          <span className="text-white">
                            Approve ({selectedIds.size})
                          </span>
                        </Button>
                      </>
                    )}
                  </div>
                </div>
                <FilterBar
                  search={pendingSearch}
                  onSearchChange={setPendingSearch}
                  designationFilter={pendingDesignationFilter}
                  onDesignationChange={setPendingDesignationFilter}
                  designations={pendingDesignations}
                  onSearchPageReset={() => setPendingPage(1)}
                />
              </div>
            </CardHeader>
            <CardContent className="p-0">
              {pendingLoading ? (
                <div className="flex items-center justify-center py-16">
                  <Loader2 className="h-10 w-10 animate-spin text-amber-500" />
                </div>
              ) : (
                <>
                  <div className="overflow-x-auto bg-white">
                    <ReusableTable
                      data={pendingItems}
                      columns={pendingColumns}
                      emptyMessage="No pending invitation letters."
                      loading={false}
                      hoverEffect
                      striped={false}
                      rowClassName="border-b border-slate-100 bg-white hover:bg-slate-50/50"
                      headerClassName="bg-white border-b border-slate-200"
                    />
                  </div>
                  {pendingTotalCount > 0 && (
                    <div className="border-t border-slate-100 px-4 py-3">
                      <PaginationComponent
                        currentPage={pendingPage}
                        totalPages={pendingTotalPages}
                        itemsPerPage={pendingLimit}
                        totalItems={pendingTotalCount}
                        onPageChange={setPendingPage}
                        onItemsPerPageChange={(v) => {
                          setPendingLimit(v);
                          setPendingPage(1);
                        }}
                        itemsPerPageOptions={PAGE_SIZE_OPTIONS}
                        showItemsPerPage
                        showInfo
                      />
                    </div>
                  )}
                </>
              )}
            </CardContent>
          </Card>
        </TabsContent>

        <TabsContent value="approved" className="mt-6">
          <Card className="overflow-hidden border border-slate-200 shadow-sm">
            <CardHeader className="border-b border-slate-100 bg-emerald-50/30 px-6 py-5">
              <div className="flex flex-col gap-4">
                <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
                  <div>
                    <h2 className="text-base font-semibold text-slate-900">
                      Approved Letters
                    </h2>
                    <p className="text-sm text-slate-500">
                      View and download approved invitation letter PDFs.
                    </p>
                  </div>
                  <Button
                    variant="outline"
                    size="sm"
                    onClick={fetchApproved}
                    disabled={approvedLoading}
                    className="gap-2 rounded-lg"
                  >
                    <RefreshCw
                      className={`h-4 w-4 ${approvedLoading ? "animate-spin" : ""}`}
                    />
                    Refresh
                  </Button>
                </div>
                <FilterBar
                  search={approvedSearch}
                  onSearchChange={setApprovedSearch}
                  designationFilter={approvedDesignationFilter}
                  onDesignationChange={setApprovedDesignationFilter}
                  designations={approvedDesignations}
                  onSearchPageReset={() => setApprovedPage(1)}
                />
              </div>
            </CardHeader>
            <CardContent className="p-0">
              {approvedLoading ? (
                <div className="flex items-center justify-center py-16">
                  <Loader2 className="h-10 w-10 animate-spin text-emerald-500" />
                </div>
              ) : (
                <>
                  <div className="overflow-x-auto bg-white">
                    <ReusableTable
                      data={approvedItems}
                      columns={approvedColumns}
                      emptyMessage="No approved invitation letters yet."
                      loading={false}
                      hoverEffect
                      striped={false}
                      rowClassName="border-b border-slate-100 last:border-0 bg-white hover:bg-slate-50/50"
                      headerClassName="bg-white border-b border-slate-200"
                    />
                  </div>
                  {approvedTotalCount > 0 && (
                    <div className="border-t border-slate-100 px-4 py-3">
                      <PaginationComponent
                        currentPage={approvedPage}
                        totalPages={approvedTotalPages}
                        itemsPerPage={approvedLimit}
                        totalItems={approvedTotalCount}
                        onPageChange={setApprovedPage}
                        onItemsPerPageChange={(v) => {
                          setApprovedLimit(v);
                          setApprovedPage(1);
                        }}
                        itemsPerPageOptions={PAGE_SIZE_OPTIONS}
                        showItemsPerPage
                        showInfo
                      />
                    </div>
                  )}
                </>
              )}
            </CardContent>
          </Card>
        </TabsContent>
      </Tabs>

      {/* Approve Modal - same layout as offer letter approve modal */}
      <Dialog
        open={approveModalOpen}
        onOpenChange={(open) => !open && closeApproveModal()}
      >
        <DialogContent
          className="sm:max-w-lg max-h-[90vh] flex flex-col bg-white p-0"
          onPointerDownOutside={(e) => approveLoading && e.preventDefault()}
        >
          <div className="relative flex flex-col flex-1 min-h-0 overflow-hidden">
            <div className="absolute -top-4 left-1/2 transform -translate-x-1/2 z-10">
              <div className="w-12 h-12 rounded-full bg-gradient-to-br from-green-100 to-emerald-100 flex items-center justify-center">
                <CheckCircle2 className="h-6 w-6 text-green-600" />
              </div>
            </div>

            <DialogHeader className="pt-8 px-6 pb-2 shrink-0">
              <DialogTitle className="text-center text-2xl font-bold text-gray-900">
                Approve Invitation Letters
              </DialogTitle>
              <DialogDescription className="text-center text-gray-600">
                Signature from Profile is used automatically for{" "}
                {selectedIds.size} candidate{selectedIds.size > 1 ? "s" : ""}.
                It will be applied to each letter.
              </DialogDescription>
            </DialogHeader>

            <div className="space-y-6 py-4 px-6 overflow-y-auto flex-1 min-h-0">
              <div className="space-y-3">
                <Label
                  htmlFor="sig"
                  className="text-gray-700 flex items-center gap-2"
                >
                  <FileSignature className="h-4 w-4" />
                  Your Signature
                  {!profileSignUrl && !fileName ? (
                    <span className="text-red-500">*</span>
                  ) : null}
                </Label>

                {profileSignLoading ? (
                  <div className="flex items-center gap-3 py-4 rounded-lg bg-gray-50 border border-gray-200">
                    <Loader2 className="h-5 w-5 animate-spin text-gray-500" />
                    <span className="text-sm text-gray-600">
                      Fetching your signature from Profile…
                    </span>
                  </div>
                ) : profileSignUrl ? (
                  <div className="flex items-center gap-4 p-4 rounded-lg bg-green-50 border border-green-200">
                    <img
                      src={profileSignUrl}
                      alt="Your signature from Profile"
                      className="h-16 w-auto max-w-[160px] object-contain bg-white rounded border border-green-200"
                      referrerPolicy="no-referrer"
                    />
                    <div>
                      <p className="text-sm font-medium text-green-800">
                        Signature from Profile
                      </p>
                      <p className="text-xs text-green-600">
                        This will be used on each invitation letter
                      </p>
                    </div>
                  </div>
                ) : (
                  <p className="text-xs text-amber-600 bg-amber-50 border border-amber-200 rounded-lg px-3 py-2">
                    Upload your signature in the Profile section first. It will
                    be used automatically for approvals.
                  </p>
                )}
                {profileSignUrl && (
                  <p className="text-xs text-gray-500">
                    To use a different signature, upload below.
                  </p>
                )}

                {!fileName ? (
                  <div className="border-2 border-dashed border-gray-300 rounded-lg p-6 text-center hover:border-green-500 transition-colors">
                    <input
                      type="file"
                      id="sig"
                      ref={fileInputRef}
                      onChange={handleFileChange}
                      accept=".jpg,.jpeg,.png,.svg,.pdf"
                      className="hidden"
                    />
                    <Button
                      type="button"
                      variant="outline"
                      onClick={() => fileInputRef.current?.click()}
                      className="gap-2 border-green-200 text-green-700 hover:bg-green-50"
                    >
                      <Upload className="h-4 w-4" />
                      Override with different signature (optional)
                    </Button>
                    <p className="text-xs text-gray-500 mt-3">
                      Supported formats: PNG (Max 50KB)
                    </p>
                  </div>
                ) : (
                  <div className="border border-green-200 bg-green-50 rounded-lg p-4">
                    <div className="flex items-center justify-between">
                      <div className="flex items-center gap-3">
                        <FileUp className="h-5 w-5 text-green-600" />
                        <div>
                          <p className="text-sm font-medium text-green-800">
                            {fileName}
                          </p>
                          <p className="text-xs text-green-600">
                            {signatureFile &&
                              `${(signatureFile.size / 1024).toFixed(1)} KB`}
                          </p>
                        </div>
                      </div>
                      <Button
                        type="button"
                        variant="ghost"
                        size="sm"
                        onClick={handleRemoveFile}
                        className="h-8 w-8 p-0 text-red-600 hover:text-red-700 hover:bg-red-50"
                      >
                        <X className="h-4 w-4" />
                      </Button>
                    </div>
                  </div>
                )}
              </div>
            </div>

            {approveLoading && approveProgress && (
              <div className="px-6 pb-3 shrink-0 space-y-2">
                <div className="h-2 w-full rounded-full bg-gray-200 overflow-hidden">
                  <div
                    className="h-full bg-green-600 transition-all"
                    style={{
                      width: `${approveProgress.total ? (approveProgress.processed / approveProgress.total) * 100 : 0}%`,
                    }}
                  />
                </div>
                <p className="text-xs text-amber-700">
                  Approval in progress — please don&apos;t close or refresh this page until it
                  finishes.
                </p>
              </div>
            )}

            <DialogFooter className="gap-3 shrink-0 px-6 py-4 border-t border-gray-200 bg-gray-50/50">
              <Button
                variant="outline"
                onClick={closeApproveModal}
                disabled={approveLoading}
                className="flex-1 bg-white"
              >
                <X className="h-4 w-4 mr-2" />
                Cancel
              </Button>
              <Button
                onClick={handleApprove}
                disabled={
                  approveLoading ||
                  (profileSignLoading && !signatureFile) ||
                  (!profileSignLoading && !profileSignUrl && !signatureFile)
                }
                className="flex-1 bg-gradient-to-r from-green-600 to-emerald-600 hover:from-green-700 hover:to-emerald-700 text-white shadow-md"
              >
                {approveLoading ? (
                  <>
                    <Loader2 className="mr-2 h-4 w-4 animate-spin" />
                    Approving {approveProgress?.processed ?? 0} / {approveProgress?.total ?? selectedIds.size}…
                  </>
                ) : (
                  <>
                    <ThumbsUp className="mr-2 h-4 w-4" />
                    Approve {selectedIds.size} letter
                    {selectedIds.size > 1 ? "s" : ""}
                  </>
                )}
              </Button>
            </DialogFooter>
          </div>
        </DialogContent>
      </Dialog>
    </div>
  );
}
