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
import { ExecutiveApprovalPageHeader } from "@/components/modules/executive/ExecutiveApprovalPageHeader";
import {
  Loader2,
  ThumbsUp,
  FileUp,
  FileText,
  Search,
  CheckCircle2,
  Clock,
  RefreshCw,
  ExternalLink,
  FileCheck,
  X,
  FileSignature,
  Upload,
} from "lucide-react";
import toast from "react-hot-toast";
import ReusableTable from "@/components/modules/visa/shared/ui/ReusableTable";
import PaginationComponent from "@/components/modules/visa/shared/ui/PaginationComponent";
import {
  getGeneralContractCandidates,
  approveGeneralContracts,
  viewDocumentByKey,
} from "@/api/executives";
import {
  listUserDocuments,
  getUserDocumentViewUrl,
  type UserDocument,
} from "@/api/user-documents";

export type GeneralContractCandidate = {
  id: string;
  fullName?: string;
  nameWithInitials?: string;
  email?: string;
  employeeId?: string;
  positionAppliedFor?: string;
  designation?: { id: string; title: string };
  documents?: Array<{
    id: string;
    fileName: string;
    fileKey?: string;
    isApproved: boolean;
    approvedAt?: string;
  }>;
  [key: string]: unknown;
};

function getDesignationTitle(c: GeneralContractCandidate): string {
  const d = c.designation;
  return (typeof d === "object" && d?.title) || "";
}

export default function GeneralContractPage() {
  const [activeTab, setActiveTab] = useState<"pending" | "approved">("pending");

  const [pendingItems, setPendingItems] = useState<GeneralContractCandidate[]>(
    [],
  );
  const [pendingSearch, setPendingSearch] = useState("");
  const [pendingLoading, setPendingLoading] = useState(true);
  const [selectedIds, setSelectedIds] = useState<Set<string>>(new Set());

  const [approvedItems, setApprovedItems] = useState<
    GeneralContractCandidate[]
  >([]);
  const [approvedSearch, setApprovedSearch] = useState("");
  const [approvedLoading, setApprovedLoading] = useState(false);
  const [viewPdfLoading, setViewPdfLoading] = useState<string | null>(null);

  const [pendingPage, setPendingPage] = useState(1);
  const [pendingLimit, setPendingLimit] = useState(10);
  const [pendingTotalCount, setPendingTotalCount] = useState(0);
  const [pendingTotalPages, setPendingTotalPages] = useState(1);

  const [approvedPage, setApprovedPage] = useState(1);
  const [approvedLimit, setApprovedLimit] = useState(10);
  const [approvedTotalCount, setApprovedTotalCount] = useState(0);
  const [approvedTotalPages, setApprovedTotalPages] = useState(1);

  const [approveModalOpen, setApproveModalOpen] = useState(false);
  const [signatureFile, setSignatureFile] = useState<File | null>(null);
  const [approveLoading, setApproveLoading] = useState(false);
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

  const handleSignatureFileChange = (
    e: React.ChangeEvent<HTMLInputElement>,
  ) => {
    const file = e.target.files?.[0];
    setSignatureFile(file ?? null);
  };

  const handleRemoveSignature = () => {
    setSignatureFile(null);
    fileInputRef.current && (fileInputRef.current.value = "");
  };

  const fetchPending = useCallback(async (page: number, search: string, limit: number) => {
    setPendingLoading(true);
    try {
      const data = await getGeneralContractCandidates("pending", { page, limit, search });
      setPendingItems((data.items ?? []) as GeneralContractCandidate[]);
      setPendingTotalCount(data.totalCount ?? 0);
      setPendingTotalPages(data.totalPages ?? 1);
    } catch {
      toast.error("Failed to load pending general contracts");
      setPendingItems([]);
    } finally {
      setPendingLoading(false);
    }
  }, []);

  const fetchApproved = useCallback(async (page: number, search: string, limit: number) => {
    setApprovedLoading(true);
    try {
      const data = await getGeneralContractCandidates("approved", { page, limit, search });
      setApprovedItems((data.items ?? []) as GeneralContractCandidate[]);
      setApprovedTotalCount(data.totalCount ?? 0);
      setApprovedTotalPages(data.totalPages ?? 1);
    } catch {
      toast.error("Failed to load approved general contracts");
      setApprovedItems([]);
    } finally {
      setApprovedLoading(false);
    }
  }, []);

  useEffect(() => {
    if (activeTab === "pending") fetchPending(pendingPage, pendingSearch, pendingLimit);
  }, [activeTab, pendingPage, pendingSearch, pendingLimit, fetchPending]);

  useEffect(() => {
    if (activeTab === "approved") fetchApproved(approvedPage, approvedSearch, approvedLimit);
  }, [activeTab, approvedPage, approvedSearch, approvedLimit, fetchApproved]);

  const handleViewPendingContract = async (
    candidateId: string,
    fileKey: string,
  ) => {
    setViewPdfLoading(candidateId);
    try {
      const url = await viewDocumentByKey(fileKey);
      if (url) window.open(url, "_blank");
      else toast.error("Could not load contract");
    } catch (err) {
      toast.error("Failed to open contract");
    } finally {
      setViewPdfLoading(null);
    }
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
    fileInputRef.current && (fileInputRef.current.value = "");
    setApproveModalOpen(true);
  };

  const closeApproveModal = () => {
    setApproveModalOpen(false);
    handleRemoveSignature();
    setProfileSignUrl(null);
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
      const res = await approveGeneralContracts(
        Array.from(selectedIds),
        signatureFile ?? undefined,
      );
      const responseData = (
        res as { data?: { success?: boolean; message?: string } }
      )?.data;
      if (responseData?.success) {
        toast.success("General contracts approved successfully");
        closeApproveModal();
        setSelectedIds(new Set());
        await fetchPending(pendingPage, pendingSearch, pendingLimit);
        setActiveTab("approved");
        fetchApproved(approvedPage, approvedSearch, approvedLimit);
      } else {
        toast.error(responseData?.message || "Approval failed");
      }
    } catch (err) {
      toast.error(
        err instanceof Error
          ? err.message
          : "Failed to approve general contracts",
      );
    } finally {
      setApproveLoading(false);
    }
  };


  const pendingColumns = [
    {
      key: "select",
      header: "Select",
      width: "70px",
      align: "center" as const,
      render: (item: GeneralContractCandidate) => (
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
      header: "Employee",
      render: (item: GeneralContractCandidate) => (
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
      render: (item: GeneralContractCandidate) => (
        <span className="text-sm text-slate-600">
          {getDesignationTitle(item) || item.positionAppliedFor || "—"}
        </span>
      ),
    },
    {
      key: "email",
      header: "Email",
      render: (item: GeneralContractCandidate) => (
        <span className="text-sm text-slate-600">{item.email ?? "—"}</span>
      ),
    },
    {
      key: "action",
      header: "Contract",
      render: (item: GeneralContractCandidate) => {
        const fileKey = item.documents?.[0]?.fileKey;
        const loading = viewPdfLoading === item.id;
        return (
          <Button
            size="sm"
            variant="outline"
            onClick={(e) => {
              e.stopPropagation();
              if (fileKey) handleViewPendingContract(item.id, fileKey);
              else toast.error("No contract file available");
            }}
            disabled={loading || !fileKey}
            className="gap-1.5 border-amber-200 text-amber-700 hover:bg-amber-50 hover:text-amber-800"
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
      header: "Employee",
      render: (item: GeneralContractCandidate) => (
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
      render: (item: GeneralContractCandidate) => (
        <span className="text-sm text-slate-600">
          {getDesignationTitle(item) || item.positionAppliedFor || "—"}
        </span>
      ),
    },
    {
      key: "email",
      header: "Email",
      render: (item: GeneralContractCandidate) => (
        <span className="text-sm text-slate-600">{item.email ?? "—"}</span>
      ),
    },
    {
      key: "action",
      header: "Contract",
      render: (item: GeneralContractCandidate) => {
        const fileKey = item.documents?.[0]?.fileKey;
        const loading = viewPdfLoading === item.id;
        return (
          <Button
            size="sm"
            variant="outline"
            onClick={(e) => {
              e.stopPropagation();
              if (fileKey) handleViewPendingContract(item.id, fileKey);
              else toast.error("No contract file available");
            }}
            disabled={loading || !fileKey}
            className="gap-1.5 border-emerald-200 text-emerald-700 hover:bg-emerald-50 hover:text-emerald-800"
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

  return (
    <div className="space-y-6 p-1">
      <ExecutiveApprovalPageHeader
        title="General Contracts"
        description="Review and approve general employment contracts for employees."
      />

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
            <span className="rounded-full bg-amber-100 px-2 py-0.5 text-xs font-medium text-amber-800">
              {pendingTotalCount}
            </span>
          </TabsTrigger>
          <TabsTrigger
            value="approved"
            className="gap-2 rounded-lg data-[state=active]:bg-white data-[state=active]:shadow-sm"
          >
            <FileCheck className="h-4 w-4" />
            Approved
            <span className="rounded-full bg-emerald-100 px-2 py-0.5 text-xs font-medium text-emerald-800">
              {approvedTotalCount}
            </span>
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
                      Select employees and approve. Signature from Profile is
                      used automatically.
                    </p>
                  </div>
                  <div className="flex items-center gap-3">
                    <Button
                      variant="outline"
                      size="sm"
                      onClick={() => fetchPending(pendingPage, pendingSearch, pendingLimit)}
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
                <div className="relative w-full sm:w-64">
                  <Search className="absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
                  <Input
                    placeholder="Search name, email, employee ID..."
                    value={pendingSearch}
                    onChange={(e) => { setPendingSearch(e.target.value); setPendingPage(1); }}
                    className="h-9 pl-9 rounded-lg border-slate-200"
                  />
                </div>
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
                      emptyMessage="No pending general contracts."
                      loading={false}
                      hoverEffect
                      striped={false}
                      rowClassName="border-b border-slate-100 last:border-0 bg-white hover:bg-slate-50/50"
                      headerClassName="bg-white border-b border-slate-200"
                    />
                  </div>
                  <div className="border-t border-slate-100 px-4 py-3">
                    <PaginationComponent
                      currentPage={pendingPage}
                      totalPages={pendingTotalPages}
                      itemsPerPage={pendingLimit}
                      totalItems={pendingTotalCount}
                      onPageChange={setPendingPage}
                      onItemsPerPageChange={(n) => { setPendingLimit(n); setPendingPage(1); }}
                      itemsPerPageOptions={[5, 10, 25, 50]}
                    />
                  </div>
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
                      Approved Contracts
                    </h2>
                    <p className="text-sm text-slate-500">
                      View approved general contract PDFs.
                    </p>
                  </div>
                  <div className="flex items-center gap-3">
                    <Button
                      variant="outline"
                      size="sm"
                      onClick={() => fetchApproved(approvedPage, approvedSearch, approvedLimit)}
                      disabled={approvedLoading}
                      className="gap-2 rounded-lg"
                    >
                      <RefreshCw
                        className={`h-4 w-4 ${approvedLoading ? "animate-spin" : ""}`}
                      />
                      Refresh
                    </Button>
                    <div className="relative w-full sm:w-64">
                      <Search className="absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
                      <Input
                        placeholder="Search name, email..."
                        value={approvedSearch}
                        onChange={(e) => { setApprovedSearch(e.target.value); setApprovedPage(1); }}
                        className="h-9 pl-9 rounded-lg border-slate-200"
                      />
                    </div>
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
                    <ReusableTable
                      data={approvedItems}
                      columns={approvedColumns}
                      emptyMessage="No approved general contracts yet."
                      loading={false}
                      hoverEffect
                      striped={false}
                      rowClassName="border-b border-slate-100 last:border-0 bg-white hover:bg-slate-50/50"
                      headerClassName="bg-white border-b border-slate-200"
                    />
                  </div>
                  <div className="border-t border-slate-100 px-4 py-3">
                    <PaginationComponent
                      currentPage={approvedPage}
                      totalPages={approvedTotalPages}
                      itemsPerPage={approvedLimit}
                      totalItems={approvedTotalCount}
                      onPageChange={setApprovedPage}
                      onItemsPerPageChange={(n) => { setApprovedLimit(n); setApprovedPage(1); }}
                      itemsPerPageOptions={[5, 10, 25, 50]}
                    />
                  </div>
                </>
              )}
            </CardContent>
          </Card>
        </TabsContent>
      </Tabs>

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
              {/* <div className="w-10 h-10 rounded-full bg-gradient-to-br from-amber-100 to-amber-200 flex items-center justify-center">
                <CheckCircle2 className="h-6 w-6 text-amber-600" />
              </div> */}
            </div>

            <DialogHeader className="pt-8 px-6 pb-2 shrink-0">
              <DialogTitle className="text-center text-2xl font-bold text-gray-900">
                Approve General Contracts
              </DialogTitle>
              <DialogDescription className="text-center text-gray-600">
                Signature from Profile is used automatically for{" "}
                {selectedIds.size} candidate{selectedIds.size > 1 ? "s" : ""}.
                It will be applied to each contract.
              </DialogDescription>
            </DialogHeader>

            <div className="space-y-6 py-4 px-6 overflow-y-auto flex-1 min-h-0">
              <div className="space-y-3">
                <Label
                  htmlFor="sig-gc"
                  className="text-gray-700 flex items-center gap-2"
                >
                  <FileSignature className="h-4 w-4" />
                  Your Signature
                  {!profileSignUrl && !signatureFile ? (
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
                  <div className="flex items-center gap-4 p-4 rounded-lg bg-amber-50 border border-amber-200">
                    <img
                      src={profileSignUrl}
                      alt="Your signature from Profile"
                      className="h-16 w-auto max-w-[160px] object-contain bg-white rounded border border-amber-200"
                      referrerPolicy="no-referrer"
                    />
                    <div>
                      <p className="text-sm font-medium text-amber-900">
                        Signature from Profile
                      </p>
                      <p className="text-xs text-amber-700">
                        This will be used on each contract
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

                {!signatureFile ? (
                  <div className="border-2 border-dashed border-gray-300 rounded-lg p-6 text-center hover:border-amber-500 transition-colors">
                    <input
                      type="file"
                      id="sig-gc"
                      ref={fileInputRef}
                      accept=".pdf,.jpg,.jpeg,.png,.webp,.svg"
                      onChange={handleSignatureFileChange}
                      className="hidden"
                    />
                    <Button
                      type="button"
                      variant="outline"
                      onClick={() => fileInputRef.current?.click()}
                      className="gap-2 border-amber-200 text-amber-700 hover:bg-amber-50"
                    >
                      <Upload className="h-4 w-4" />
                      Override with different signature (optional)
                    </Button>
                    <p className="text-xs text-gray-500 mt-3">
                      Supported formats: JPG or PDF (Max 5MB)
                    </p>
                  </div>
                ) : (
                  <div className="border border-amber-200 bg-amber-50 rounded-lg p-4">
                    <div className="flex items-center justify-between">
                      <div className="flex items-center gap-3">
                        <FileUp className="h-5 w-5 text-amber-600" />
                        <div>
                          <p className="text-sm font-medium text-amber-900">
                            {signatureFile.name}
                          </p>
                          <p className="text-xs text-amber-700">
                            {(signatureFile.size / 1024).toFixed(1)} KB
                          </p>
                        </div>
                      </div>
                      <Button
                        type="button"
                        variant="ghost"
                        size="sm"
                        onClick={handleRemoveSignature}
                        className="h-8 w-8 p-0 text-red-600 hover:text-red-700 hover:bg-red-50"
                      >
                        <X className="h-4 w-4" />
                      </Button>
                    </div>
                  </div>
                )}
              </div>
            </div>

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
                className="flex-1 bg-gradient-to-r from-amber-600 to-amber-700 hover:from-amber-700 hover:to-amber-800 text-white shadow-md"
              >
                {approveLoading ? (
                  <>
                    <Loader2 className="mr-2 h-4 w-4 animate-spin" />
                    Approving...
                  </>
                ) : (
                  <>
                    <ThumbsUp className="mr-2 h-4 w-4" />
                    Approve {selectedIds.size} contract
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
