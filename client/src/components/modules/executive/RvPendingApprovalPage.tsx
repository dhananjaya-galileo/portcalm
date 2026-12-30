
"use client";

import { useEffect, useState, useCallback, useRef } from "react";
import { Card, CardContent, CardHeader } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Label } from "@/components/ui/label";
import { Input } from "@/components/ui/input";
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
  RefreshCw,
  FileCheck,
  CheckCircle2,
  Clock,
  FileSignature,
  Eye,
} from "lucide-react";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import toast from "react-hot-toast";
import PaginationComponent from "@/components/modules/visa/shared/ui/PaginationComponent";
import {
  getRvVisaIssuedPendingApproval,
  getRvVisaIssuedApproved,
  approveRvRequestsInBatches,
  viewDocumentByKey,
} from "@/api/executives";
import {
  listUserDocuments,
  getUserDocumentViewUrl,
  type UserDocument,
} from "@/api/user-documents";

export interface RvPendingApprovalCandidate {
  id: string;
  fullName?: string;
  nameWithInitials?: string;
  email?: string;
  employeeId?: string;
  employeeNo?: string;
  positionAppliedFor?: string;
  designation?: { id: string; title: string } | string;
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

function getDesignationTitle(c: RvPendingApprovalCandidate): string {
  const d = c.designation;
  return (typeof d === "object" && d?.title) || (typeof d === "string" ? d : "") || "";
}

export default function RvPendingApprovalPage() {
  const [activeTab, setActiveTab] = useState<"pending" | "approved">("pending");

  const [items, setItems] = useState<RvPendingApprovalCandidate[]>([]);
  const [pendingTotalCount, setPendingTotalCount] = useState(0);
  const [loading, setLoading] = useState(true);
  const [search, setSearch] = useState("");
  const [page, setPage] = useState(1);
  const [limit, setLimit] = useState(DEFAULT_PAGE_SIZE);
  const [selectedIds, setSelectedIds] = useState<Set<string>>(new Set());
  const [pendingStatsCount, setPendingStatsCount] = useState<number | null>(null);

  const [approvedItems, setApprovedItems] = useState<RvPendingApprovalCandidate[]>([]);
  const [approvedTotalCount, setApprovedTotalCount] = useState(0);
  const [approvedStatsCount, setApprovedStatsCount] = useState<number | null>(null);
  const [approvedPage, setApprovedPage] = useState(1);
  const [approvedLimit, setApprovedLimit] = useState(DEFAULT_PAGE_SIZE);
  const [approvedSearch, setApprovedSearch] = useState("");
  const [approvedLoading, setApprovedLoading] = useState(false);

  const [viewingDocId, setViewingDocId] = useState<Set<string>>(new Set());

  const handleViewDoc = async (itemId: string, fileKey: string) => {
    setViewingDocId((prev) => new Set(prev).add(itemId));
    try {
      const url = await viewDocumentByKey(fileKey);
      window.open(url, "_blank", "noopener,noreferrer");
      setTimeout(() => URL.revokeObjectURL(url), 60_000);
    } catch {
      toast.error("Failed to open document");
    } finally {
      setViewingDocId((prev) => {
        const next = new Set(prev);
        next.delete(itemId);
        return next;
      });
    }
  };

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

  const fetchData = useCallback(async () => {
    setLoading(true);
    try {
      const res = await getRvVisaIssuedPendingApproval({
        page,
        limit,
        search: search.trim() || undefined,
      });
      setItems(res.items);
      setPendingTotalCount(res.totalCount);
      if (!search.trim()) setPendingStatsCount(res.totalCount);
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Failed to load RV pending approvals");
      setItems([]);
      setPendingTotalCount(0);
    } finally {
      setLoading(false);
    }
  }, [page, limit, search]);

  const fetchApproved = useCallback(async () => {
    setApprovedLoading(true);
    try {
      const res = await getRvVisaIssuedApproved({
        page: approvedPage,
        limit: approvedLimit,
        search: approvedSearch.trim() || undefined,
      });
      setApprovedItems(res.items as RvPendingApprovalCandidate[]);
      setApprovedTotalCount(res.totalCount);
      if (!approvedSearch.trim()) setApprovedStatsCount(res.totalCount);
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Failed to load approved RV requests");
      setApprovedItems([]);
      setApprovedTotalCount(0);
    } finally {
      setApprovedLoading(false);
    }
  }, [approvedPage, approvedLimit, approvedSearch]);

  useEffect(() => {
    if (activeTab === "pending") fetchData();
  }, [activeTab, fetchData]);

  useEffect(() => {
    if (activeTab === "approved") fetchApproved();
  }, [activeTab, fetchApproved]);

  const pendingTotalPages = Math.max(1, Math.ceil(pendingTotalCount / limit));
  const approvedTotalPages = Math.max(1, Math.ceil(approvedTotalCount / approvedLimit));

  const toggleSelect = (id: string) => {
    setSelectedIds((prev) => {
      const next = new Set(prev);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      return next;
    });
  };

  const toggleSelectAllOnPage = () => {
    const idsOnPage = items.map((c) => c.id);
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

  const handleFileChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (file) {
      const validTypes = ["image/jpeg", "image/jpg", "image/png", "image/svg+xml", "application/pdf"];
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
      const { processed, error } = await approveRvRequestsInBatches(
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
        toast.success("RV requests approved successfully");
      }
      closeApproveModal();
      setSelectedIds(new Set());
      await fetchData();
      setActiveTab("approved");
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Failed to approve RV requests");
    } finally {
      setApproveLoading(false);
      setApproveProgress(null);
    }
  };

  const renderPendingRows = () => {
    if (items.length === 0) {
      return (
        <div className="flex flex-col items-center justify-center py-12 text-center">
          <p className="text-sm text-gray-500">No RV requests pending approval.</p>
        </div>
      );
    }
    return (
      <div>
        <div
          className="grid gap-4 px-4 py-3 border-b border-slate-200 text-sm font-medium text-gray-700 bg-white"
          style={{ gridTemplateColumns: "70px 1fr 1fr 1fr 110px" }}
        >
          <div className="flex justify-center">Select</div>
          <div>Candidate</div>
          <div>Designation</div>
          <div>Email</div>
          <div>Document</div>
        </div>
        {items.map((item) => {
          const doc = item.documents?.[0];
          return (
          <div key={item.id} className="border-b border-slate-100 last:border-0">
            <div
              className="grid gap-4 px-4 py-3 bg-white hover:bg-slate-50/50 transition-colors"
              style={{ gridTemplateColumns: "70px 1fr 1fr 1fr 110px" }}
            >
              <div className="flex items-center justify-center">
                <input
                  type="checkbox"
                  checked={selectedIds.has(item.id)}
                  onChange={(e) => { e.stopPropagation(); toggleSelect(item.id); }}
                  onClick={(e) => e.stopPropagation()}
                  className="h-4 w-4 rounded border-slate-300 accent-amber-600 cursor-pointer"
                />
              </div>
              <div className="flex items-center gap-3">
                <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg bg-amber-500/10">
                  <FileCheck className="h-4 w-4 text-amber-600" />
                </div>
                <div>
                  <p className="font-medium text-slate-900">
                    {String(item.fullName ?? item.nameWithInitials ?? "—")}
                  </p>
                  {(item.employeeId || item.employeeNo) && (
                    <p className="text-xs text-slate-500">{item.employeeId ?? item.employeeNo}</p>
                  )}
                </div>
              </div>
              <div className="flex items-center">
                <span className="text-sm text-slate-600">
                  {getDesignationTitle(item) || String(item.positionAppliedFor ?? "") || "—"}
                </span>
              </div>
              <div className="flex items-center">
                <span className="text-sm text-slate-600">{item.email ?? "—"}</span>
              </div>
              <div className="flex items-center">
                {doc?.fileKey ? (
                  <Button
                    variant="outline"
                    size="sm"
                    disabled={viewingDocId.has(item.id)}
                    onClick={() => handleViewDoc(item.id, doc.fileKey!)}
                    className="h-8 gap-1.5 text-xs border-amber-200 text-amber-700 hover:bg-amber-50"
                  >
                    {viewingDocId.has(item.id) ? (
                      <Loader2 className="h-3.5 w-3.5 animate-spin" />
                    ) : (
                      <Eye className="h-3.5 w-3.5" />
                    )}
                    View
                  </Button>
                ) : (
                  <span className="text-xs text-slate-400">—</span>
                )}
              </div>
            </div>
          </div>
        );
        })}
      </div>
    );
  };

  const renderApprovedRows = () => {
    if (approvedItems.length === 0) {
      return (
        <div className="flex flex-col items-center justify-center py-12 text-center">
          <p className="text-sm text-gray-500">No approved RV requests yet.</p>
        </div>
      );
    }
    return (
      <div>
        <div
          className="grid gap-4 px-4 py-3 border-b border-slate-200 text-sm font-medium text-gray-700 bg-white"
          style={{ gridTemplateColumns: "1fr 1fr 1fr 110px" }}
        >
          <div>Candidate</div>
          <div>Designation</div>
          <div>Email</div>
          <div>Document</div>
        </div>
        {approvedItems.map((item) => {
          const doc = item.documents?.[0];
          return (
          <div key={item.id} className="border-b border-slate-100 last:border-0">
            <div
              className="grid gap-4 px-4 py-3 bg-white hover:bg-slate-50/50 transition-colors"
              style={{ gridTemplateColumns: "1fr 1fr 1fr 110px" }}
            >
              <div className="flex items-center gap-3">
                <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg bg-emerald-500/10">
                  <CheckCircle2 className="h-4 w-4 text-emerald-600" />
                </div>
                <div>
                  <p className="font-medium text-slate-900">
                    {String(item.fullName ?? item.nameWithInitials ?? "—")}
                  </p>
                  {(item.employeeId || item.employeeNo) && (
                    <p className="text-xs text-slate-500">{item.employeeId ?? item.employeeNo}</p>
                  )}
                </div>
              </div>
              <div className="flex items-center">
                <span className="text-sm text-slate-600">
                  {getDesignationTitle(item) || String(item.positionAppliedFor ?? "") || "—"}
                </span>
              </div>
              <div className="flex items-center">
                <span className="text-sm text-slate-600">{item.email ?? "—"}</span>
              </div>
              <div className="flex items-center">
                {doc?.fileKey ? (
                  <Button
                    variant="outline"
                    size="sm"
                    disabled={viewingDocId.has(item.id)}
                    onClick={() => handleViewDoc(item.id, doc.fileKey!)}
                    className="h-8 gap-1.5 text-xs border-emerald-200 text-emerald-700 hover:bg-emerald-50"
                  >
                    {viewingDocId.has(item.id) ? (
                      <Loader2 className="h-3.5 w-3.5 animate-spin" />
                    ) : (
                      <Eye className="h-3.5 w-3.5" />
                    )}
                    View
                  </Button>
                ) : (
                  <span className="text-xs text-slate-400">—</span>
                )}
              </div>
            </div>
          </div>
        );
        })}
      </div>
    );
  };

  return (
    <div className="space-y-6 p-1">
      <div>
        <h1 className="text-2xl font-bold tracking-tight text-slate-900">
          RV Pending Approval
        </h1>
        <p className="mt-1 text-sm text-slate-500">
          Select candidates and approve RV requests. Signature is fetched from
          your Profile automatically.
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
            <CheckCircle2 className="h-4 w-4" />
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
                      Single or multiple select, then approve. Signature from
                      Profile is used by default.
                    </p>
                  </div>
                  <div className="flex items-center gap-3">
                    <Button
                      variant="outline"
                      size="sm"
                      onClick={fetchData}
                      disabled={loading}
                      className="gap-2 rounded-lg"
                    >
                      <RefreshCw className={`h-4 w-4 ${loading ? "animate-spin" : ""}`} />
                      Refresh
                    </Button>
                    {items.length > 0 && (
                      <>
                        <label className="flex cursor-pointer items-center gap-2 text-sm text-slate-700">
                          <input
                            type="checkbox"
                            checked={
                              items.length > 0 &&
                              items.every((c) => selectedIds.has(c.id))
                            }
                            onChange={toggleSelectAllOnPage}
                            className="h-4 w-4 rounded border-slate-300 accent-amber-600"
                          />
                          Select page
                        </label>
                        <Button
                          onClick={openApproveModal}
                          disabled={selectedIds.size === 0}
                          className="gap-2 rounded-lg bg-amber-600 hover:bg-amber-700"
                        >
                          <ThumbsUp className="h-4 w-4" />
                          Approve ({selectedIds.size})
                        </Button>
                      </>
                    )}
                  </div>
                </div>
                <div className="flex flex-wrap items-center gap-3">
                  <div className="relative">
                    <Search className="absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
                    <Input
                      placeholder="Search name, email, employee ID..."
                      value={search}
                      onChange={(e) => {
                        setSearch(e.target.value);
                        setPage(1);
                      }}
                      className="h-9 w-64 pl-9 rounded-lg border-slate-200"
                    />
                  </div>
                </div>
              </div>
            </CardHeader>
            <CardContent className="p-0">
              {loading ? (
                <div className="flex items-center justify-center py-16">
                  <Loader2 className="h-10 w-10 animate-spin text-amber-500" />
                </div>
              ) : (
                <>
                  <div className="overflow-x-auto bg-white">
                    {renderPendingRows()}
                  </div>
                  {pendingTotalCount > 0 && (
                    <div className="border-t border-slate-100 px-4 py-3">
                      <PaginationComponent
                        currentPage={page}
                        totalPages={pendingTotalPages}
                        itemsPerPage={limit}
                        totalItems={pendingTotalCount}
                        onPageChange={setPage}
                        onItemsPerPageChange={(v) => {
                          setLimit(v);
                          setPage(1);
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
                      Approved RV Requests
                    </h2>
                    <p className="text-sm text-slate-500">
                      View candidates with approved RV requests.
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
                <div className="flex flex-wrap items-center gap-3">
                  <div className="relative">
                    <Search className="absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
                    <Input
                      placeholder="Search name, email, employee ID..."
                      value={approvedSearch}
                      onChange={(e) => {
                        setApprovedSearch(e.target.value);
                        setApprovedPage(1);
                      }}
                      className="h-9 w-64 pl-9 rounded-lg border-slate-200"
                    />
                  </div>
                </div>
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
                    {renderApprovedRows()}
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
                Approve RV Requests
              </DialogTitle>
              <DialogDescription className="text-center text-gray-600">
                Signature from Profile is used automatically for{" "}
                {selectedIds.size} candidate{selectedIds.size > 1 ? "s" : ""}.
                It will be applied to each request.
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
                        This will be used on each RV request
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
                    Approve {selectedIds.size} request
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