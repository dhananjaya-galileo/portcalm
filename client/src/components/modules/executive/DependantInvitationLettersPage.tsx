"use client";

import { useEffect, useState, useCallback, useRef } from "react";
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
  Loader2,
  ThumbsUp,
  Upload,
  FileUp,
  X,
  Search,
  CheckCircle2,
  Clock,
  RefreshCw,
  ExternalLink,
  FileCheck,
  FileSignature,
  User,
} from "lucide-react";
import toast from "react-hot-toast";
import ReusableTable from "@/components/modules/visa/shared/ui/ReusableTable";
import PaginationComponent from "@/components/modules/visa/shared/ui/PaginationComponent";
import {
  getDependantsWithPendingInviteLetter,
  getDependantsWithApprovedInviteLetter,
  approveDependantInvitationLettersInBatches,
  viewDocumentByKey,
} from "@/api/executives";
import {
  listUserDocuments,
  getUserDocumentViewUrl,
  type UserDocument,
} from "@/api/user-documents";

interface DependantInviteLetterItem {
  id: string;
  passportFullName: string;
  passportNumber: string;
  relationWithCandidate: string | null;
  employee: {
    id: string;
    employeeId: string | null;
    fullName: string;
  };
  documents?: Array<{
    id: string;
    documentType: string;
    fileName: string;
    fileKey?: string;
    isApproved: boolean;
  }>;
}

const PAGE_SIZE_OPTIONS = [5, 10, 15, 25, 50];
const DEFAULT_PAGE_SIZE = 10;

export default function DependantInvitationLettersPage() {
  const [activeTab, setActiveTab] = useState<"pending" | "approved">("pending");

  const [pendingItems, setPendingItems] = useState<DependantInviteLetterItem[]>([]);
  const [pendingTotalCount, setPendingTotalCount] = useState(0);
  const [pendingStatsCount, setPendingStatsCount] = useState<number | null>(null);
  const [pendingPage, setPendingPage] = useState(1);
  const [pendingLimit, setPendingLimit] = useState(DEFAULT_PAGE_SIZE);
  const [pendingSearch, setPendingSearch] = useState("");
  const [pendingLoading, setPendingLoading] = useState(true);
  const [selectedIds, setSelectedIds] = useState<Set<string>>(new Set());

  const [approvedItems, setApprovedItems] = useState<DependantInviteLetterItem[]>([]);
  const [approvedTotalCount, setApprovedTotalCount] = useState(0);
  const [approvedStatsCount, setApprovedStatsCount] = useState<number | null>(null);
  const [approvedPage, setApprovedPage] = useState(1);
  const [approvedLimit, setApprovedLimit] = useState(DEFAULT_PAGE_SIZE);
  const [approvedSearch, setApprovedSearch] = useState("");
  const [approvedLoading, setApprovedLoading] = useState(false);
  const [docViewLoading, setDocViewLoading] = useState<Record<string, boolean>>({});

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
      const res = await getDependantsWithPendingInviteLetter({
        page: pendingPage,
        limit: pendingLimit,
        search: pendingSearch.trim() || undefined,
      });
      const items = Array.isArray(res?.items) ? (res.items as DependantInviteLetterItem[]) : [];
      setPendingItems(items);
      setPendingTotalCount(res?.totalCount ?? 0);
      if (!pendingSearch.trim()) setPendingStatsCount(res?.totalCount ?? 0);
    } catch (err) {
      console.error("Failed to fetch pending dependants:", err);
      toast.error("Failed to load dependants with pending invitation letters");
      setPendingItems([]);
      setPendingTotalCount(0);
    } finally {
      setPendingLoading(false);
    }
  }, [pendingPage, pendingLimit, pendingSearch]);

  const fetchApproved = useCallback(async () => {
    setApprovedLoading(true);
    try {
      const res = await getDependantsWithApprovedInviteLetter({
        page: approvedPage,
        limit: approvedLimit,
        search: approvedSearch.trim() || undefined,
      });
      const items = Array.isArray(res?.items) ? (res.items as DependantInviteLetterItem[]) : [];
      setApprovedItems(items);
      setApprovedTotalCount(res?.totalCount ?? 0);
      if (!approvedSearch.trim()) setApprovedStatsCount(res?.totalCount ?? 0);
    } catch (err) {
      console.error("Failed to fetch approved dependants:", err);
      toast.error("Failed to load approved dependant invitation letters");
      setApprovedItems([]);
      setApprovedTotalCount(0);
    } finally {
      setApprovedLoading(false);
    }
  }, [approvedPage, approvedLimit, approvedSearch]);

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
          getDependantsWithPendingInviteLetter({ page: 1, limit: 1 }),
          getDependantsWithApprovedInviteLetter({ page: 1, limit: 1 }),
        ]);
        setPendingStatsCount(pendingRes?.totalCount ?? 0);
        setApprovedStatsCount(approvedRes?.totalCount ?? 0);
      } catch {
        /* ignore */
      }
    };
    loadCounts();
  }, []);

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
    setSelectedIds((prev) => {
      const next = new Set(prev);
      idsOnPage.forEach((id) => (allSelected ? next.delete(id) : next.add(id)));
      return next;
    });
  };

  const openApproveModal = () => {
    if (selectedIds.size === 0) {
      toast.error("Please select at least one dependant");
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
      toast.error("Please select at least one dependant");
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
      const { processed, error } = await approveDependantInvitationLettersInBatches(
        Array.from(selectedIds),
        signatureFile ?? undefined,
        (done, total) => setApproveProgress({ processed: done, total }),
      );
      if (processed === 0) {
        toast.error(error || "Approval failed");
        return;
      }
      if (error) {
        // A later batch failed after earlier ones went through — those are already approved.
        toast.error(`${processed} approved, then stopped: ${error}`);
      } else {
        toast.success("Dependant invitation letters approved successfully");
      }
      closeApproveModal();
      setSelectedIds(new Set());
      setApprovedStatsCount((prev) => (prev ?? 0) + processed);
      setPendingStatsCount((prev) => Math.max(0, (prev ?? 0) - processed));
      await fetchPending();
      setActiveTab("approved");
      fetchApproved();
    } catch (err) {
      toast.error(
        err instanceof Error ? err.message : "Failed to approve invitation letters",
      );
    } finally {
      setApproveLoading(false);
      setApproveProgress(null);
    }
  };

  const pendingColumns = [
    {
      key: "select",
      header: "Select",
      width: "70px",
      align: "center" as const,
      render: (item: DependantInviteLetterItem) => (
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
      key: "dependant",
      header: "Dependant",
      render: (item: DependantInviteLetterItem) => (
        <div className="flex items-center gap-3">
          <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg bg-amber-500/10">
            <User className="h-4 w-4 text-amber-600" />
          </div>
          <div>
            <p className="font-medium text-slate-900">{item.passportFullName}</p>
            <p className="text-xs text-slate-500 font-mono">{item.passportNumber}</p>
          </div>
        </div>
      ),
    },
    {
      key: "relation",
      header: "Relation",
      render: (item: DependantInviteLetterItem) => (
        <span className="text-sm text-slate-600 capitalize">
          {item.relationWithCandidate?.toLowerCase() ?? "—"}
        </span>
      ),
    },
    {
      key: "employee",
      header: "Employee",
      render: (item: DependantInviteLetterItem) => (
        <div className="flex flex-col">
          <span className="text-sm text-slate-800">{item.employee?.fullName ?? "—"}</span>
          {item.employee?.employeeId && (
            <span className="text-xs text-slate-500">{item.employee.employeeId}</span>
          )}
        </div>
      ),
    },
    {
      key: "action",
      header: "Letter",
      render: (item: DependantInviteLetterItem) => {
        const doc = item.documents?.[0];
        const loading = doc?.fileKey ? !!docViewLoading[doc.fileKey] : false;
        return (
          <Button
            size="sm"
            variant="outline"
            onClick={(e) => {
              e.stopPropagation();
              if (doc?.fileKey) handleViewByKey(doc.fileKey);
            }}
            disabled={loading || !doc?.fileKey}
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
      key: "dependant",
      header: "Dependant",
      render: (item: DependantInviteLetterItem) => (
        <div className="flex items-center gap-3">
          <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg bg-emerald-500/10">
            <CheckCircle2 className="h-4 w-4 text-emerald-600" />
          </div>
          <div>
            <p className="font-medium text-slate-900">{item.passportFullName}</p>
            <p className="text-xs text-slate-500 font-mono">{item.passportNumber}</p>
          </div>
        </div>
      ),
    },
    {
      key: "relation",
      header: "Relation",
      render: (item: DependantInviteLetterItem) => (
        <span className="text-sm text-slate-600 capitalize">
          {item.relationWithCandidate?.toLowerCase() ?? "—"}
        </span>
      ),
    },
    {
      key: "employee",
      header: "Employee",
      render: (item: DependantInviteLetterItem) => (
        <div className="flex flex-col">
          <span className="text-sm text-slate-800">{item.employee?.fullName ?? "—"}</span>
          {item.employee?.employeeId && (
            <span className="text-xs text-slate-500">{item.employee.employeeId}</span>
          )}
        </div>
      ),
    },
    {
      key: "action",
      header: "Letter",
      render: (item: DependantInviteLetterItem) => {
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

  const pendingTotalPages = Math.max(1, Math.ceil(pendingTotalCount / pendingLimit));
  const approvedTotalPages = Math.max(1, Math.ceil(approvedTotalCount / approvedLimit));

  const SearchBar = ({
    search,
    onSearchChange,
    onSearchPageReset,
  }: {
    search: string;
    onSearchChange: (v: string) => void;
    onSearchPageReset: () => void;
  }) => (
    <div className="relative">
      <Search className="absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
      <Input
        placeholder="Search dependant, passport, employee..."
        value={search}
        onChange={(e) => {
          onSearchChange(e.target.value);
          onSearchPageReset();
        }}
        className="h-9 w-72 pl-9 rounded-lg border-slate-200"
      />
    </div>
  );

  return (
    <div className="space-y-6 p-1">
      <div>
        <h1 className="text-2xl font-bold tracking-tight text-slate-900">
          Dependant Invitation Letters
        </h1>
        <p className="mt-1 text-sm text-slate-500">
          Review and approve invitation letters for employees&apos; dependants.
        </p>
      </div>

      <Tabs value={activeTab} onValueChange={(v) => setActiveTab(v as "pending" | "approved")}>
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
                    <h2 className="text-base font-semibold text-slate-900">Pending Approval</h2>
                    <p className="text-sm text-slate-500">
                      Select dependants and upload your signature to approve.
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
                      <RefreshCw className={`h-4 w-4 ${pendingLoading ? "animate-spin" : ""}`} />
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
                          <span className="text-white">Approve ({selectedIds.size})</span>
                        </Button>
                      </>
                    )}
                  </div>
                </div>
                <SearchBar
                  search={pendingSearch}
                  onSearchChange={setPendingSearch}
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
                      emptyMessage="No pending dependant invitation letters."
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
                    <h2 className="text-base font-semibold text-slate-900">Approved Letters</h2>
                    <p className="text-sm text-slate-500">
                      View and download approved dependant invitation letter PDFs.
                    </p>
                  </div>
                  <Button
                    variant="outline"
                    size="sm"
                    onClick={fetchApproved}
                    disabled={approvedLoading}
                    className="gap-2 rounded-lg"
                  >
                    <RefreshCw className={`h-4 w-4 ${approvedLoading ? "animate-spin" : ""}`} />
                    Refresh
                  </Button>
                </div>
                <SearchBar
                  search={approvedSearch}
                  onSearchChange={setApprovedSearch}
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
                      emptyMessage="No approved dependant invitation letters yet."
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

      <Dialog open={approveModalOpen} onOpenChange={(open) => !open && closeApproveModal()}>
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
                Approve Dependant Invitation Letters
              </DialogTitle>
              <DialogDescription className="text-center text-gray-600">
                Signature from Profile is used automatically for {selectedIds.size} dependant
                {selectedIds.size > 1 ? "s" : ""}. It will be applied to each letter.
              </DialogDescription>
            </DialogHeader>

            <div className="space-y-6 py-4 px-6 overflow-y-auto flex-1 min-h-0">
              <div className="space-y-3">
                <Label htmlFor="dep-sig" className="text-gray-700 flex items-center gap-2">
                  <FileSignature className="h-4 w-4" />
                  Your Signature
                  {!profileSignUrl && !fileName ? <span className="text-red-500">*</span> : null}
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
                    Upload your signature in the Profile section first. It will be used
                    automatically for approvals.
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
                      id="dep-sig"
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
                          <p className="text-sm font-medium text-green-800">{fileName}</p>
                          <p className="text-xs text-green-600">
                            {signatureFile && `${(signatureFile.size / 1024).toFixed(1)} KB`}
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
                    Approve {selectedIds.size} letter{selectedIds.size > 1 ? "s" : ""}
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
