"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import toast from "react-hot-toast";
import {
  getPendingSignatoryDocuments,
  getApprovedSignatoryDocuments,
  bulkSignAndApproveSignatoryDocumentsInBatches,
  bulkRequestCorrection,
  viewDocumentByKey,
  type PendingSignatoryDocument,
  type SignatoryDocumentPagination,
} from "@/api/executives";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import {
  listUserDocuments,
  getUserDocumentViewUrl,
  type UserDocument,
} from "@/api/user-documents";
import { Card, CardContent } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Label } from "@/components/ui/label";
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
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import {
  Pagination,
  PaginationContent,
  PaginationItem,
  PaginationLink,
  PaginationNext,
  PaginationPrevious,
} from "@/components/ui/pagination";
import {
  Eye,
  FileSignature,
  FileText,
  FileUp,
  Loader2,
  Mail,
  Building,
  CheckCircle2,
  Clock,
  Search,
  Undo2,
  Upload,
  X,
} from "lucide-react";
import { RejectReasonDialog } from "@/components/modules/shared/RejectReasonDialog";
import { useAuthStore } from "@/store/auth/auth.store";
import { Role } from "@/constants/roles";
import ReusableTable from "@/components/modules/executive/ui/data-table";
import { Avatar, AvatarFallback } from "@/components/ui/avatar";
import { slugify } from "@/utils/slug-id";

const MAX_BULK_SIGNATORY_DOCUMENTS = 50;

const DOCUMENT_TYPE_LABELS: Record<string, string> = {
  "OFFER-LOCAL": "Offer Letter (Local)",
  "CONTRACT-GEN": "General Employment Contract",
  "ALLOW-CONF-HS": "Allowance Entitlement Letter",
  "TERM": "Termination Letter",
  "TERM-DET": "Termination Letter (Detailed)",
};

const SIGNABLE_DOCUMENT_TYPES = new Set([
  "OFFER-LOCAL",
  "CONTRACT-GEN",
  "ALLOW-CONF-HS",
  "TERM",
  "TERM-DET",
]);

// Offer Letter (Local) can be returned (existing "request correction") by these roles,
// to any earlier step of the local onboarding workflow.
const OFFER_LOCAL_RETURN_ROLES: string[] = [Role.SENIOR_MANAGER_HR, Role.GENERAL_HR_MANAGER];
const OFFER_LOCAL_RETURN_TARGETS = [
  { value: "ONBOARDING_APPROVER", label: "Onboarding Approver" },
  { value: "ONBOARDING_REVIEWER", label: "Onboarding Reviewer" },
  { value: "DIVISION_ER", label: "Division ER" },
  { value: "DIVISION_HEAD", label: "Division Head" },
];

function documentTypeLabel(code: string): string {
  return DOCUMENT_TYPE_LABELS[code] ?? code;
}

const AvatarFallbackIcon = ({ name }: { name: string }) => (
  <Avatar className="h-8 w-8">
    <AvatarFallback className="bg-gradient-to-br from-blue-100 to-indigo-100 text-blue-700 text-xs font-semibold">
      {name
        ?.split(" ")
        .map((n) => n[0])
        .join("")
        .toUpperCase()
        .slice(0, 2)}
    </AvatarFallback>
  </Avatar>
);

type PendingSignatoryDocumentsPageProps = {
  // The "View" (candidate details) action links into /executive/[filter]/[id],
  // which only executive roles can reach — hide it for roles like HR_MANAGER
  // that use this page from outside the executive module.
  showDetailsLink?: boolean;
};

export default function PendingSignatoryDocumentsPage({
  showDetailsLink = true,
}: PendingSignatoryDocumentsPageProps) {
  const router = useRouter();
  const role = useAuthStore((s) => s.auth?.user?.role);
  const canReturnOfferLetter = !!role && OFFER_LOCAL_RETURN_ROLES.includes(role);
  const [returnItem, setReturnItem] = useState<PendingSignatoryDocument | null>(null);
  const [returnTarget, setReturnTarget] = useState("ONBOARDING_APPROVER");
  const [returning, setReturning] = useState(false);
  const [activeTab, setActiveTab] = useState<"pending" | "approved">("pending");
  const [documents, setDocuments] = useState<PendingSignatoryDocument[]>([]);
  const [approvedDocuments, setApprovedDocuments] = useState<PendingSignatoryDocument[]>([]);
  const [isLoading, setIsLoading] = useState(true);
  const [isApprovedLoading, setIsApprovedLoading] = useState(true);
  const [fetchError, setFetchError] = useState<string | null>(null);
  const [approvedFetchError, setApprovedFetchError] = useState<string | null>(null);
  const [viewingDocId, setViewingDocId] = useState<string | null>(null);

  const PAGE_SIZE = 10;
  const DEFAULT_PAGINATION: SignatoryDocumentPagination = {
    page: 1,
    limit: PAGE_SIZE,
    total: 0,
    totalPages: 1,
  };

  const [searchInput, setSearchInput] = useState("");
  const [debouncedSearch, setDebouncedSearch] = useState("");
  const [documentTypeFilter, setDocumentTypeFilter] = useState("all");
  const [documentTypeOptions, setDocumentTypeOptions] = useState<string[]>([]);
  const [pendingPage, setPendingPage] = useState(1);
  const [approvedPage, setApprovedPage] = useState(1);
  const [pendingPagination, setPendingPagination] =
    useState<SignatoryDocumentPagination>(DEFAULT_PAGINATION);
  const [approvedPagination, setApprovedPagination] =
    useState<SignatoryDocumentPagination>(DEFAULT_PAGINATION);

  const [itemsToSign, setItemsToSign] = useState<PendingSignatoryDocument[]>([]);
  const [selectedItems, setSelectedItems] = useState<Map<string, PendingSignatoryDocument>>(
    new Map(),
  );
  const [signatureFile, setSignatureFile] = useState<File | null>(null);
  const [fileName, setFileName] = useState("");
  const [signLoading, setSignLoading] = useState(false);
  const [signProgress, setSignProgress] = useState<{ processed: number; total: number } | null>(
    null,
  );
  const [profileSignUrl, setProfileSignUrl] = useState<string | null>(null);
  const [profileSignLoading, setProfileSignLoading] = useState(false);
  const fileInputRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    if (itemsToSign.length === 0) return;
    setProfileSignLoading(true);
    setProfileSignUrl(null);
    listUserDocuments()
      .then(
        async (res: { success?: boolean; data?: UserDocument[]; documents?: UserDocument[] }) => {
          const list = Array.isArray(res?.data)
            ? res.data
            : Array.isArray(res?.documents)
              ? res.documents
              : [];
          const first = list[0];
          const urlFromList =
            first?.fileUrl ?? (first as { signedUrl?: string })?.signedUrl;
          if (urlFromList) {
            setProfileSignUrl(urlFromList);
            return;
          }
          if (first?.id) {
            try {
              setProfileSignUrl(await getUserDocumentViewUrl(first.id));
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
  }, [itemsToSign.length]);

  // Debounce the raw search input so we don't fire a request on every keystroke.
  useEffect(() => {
    const timer = setTimeout(() => setDebouncedSearch(searchInput.trim()), 400);
    return () => clearTimeout(timer);
  }, [searchInput]);

  // Search/filter changes invalidate the current page for both tabs.
  useEffect(() => {
    setPendingPage(1);
    setApprovedPage(1);
    setSelectedItems(new Map());
  }, [debouncedSearch, documentTypeFilter]);

  const fetchDocuments = useCallback(async () => {
    setIsLoading(true);
    setFetchError(null);
    try {
      const result = await getPendingSignatoryDocuments({
        search: debouncedSearch || undefined,
        documentType: documentTypeFilter,
        page: pendingPage,
        limit: PAGE_SIZE,
      });
      setDocuments(result.data);
      setPendingPagination(result.pagination);
      setDocumentTypeOptions((prev) =>
        Array.from(new Set([...prev, ...result.documentTypes])),
      );
    } catch {
      setFetchError("Failed to load pending signatory documents");
    } finally {
      setIsLoading(false);
    }
  }, [debouncedSearch, documentTypeFilter, pendingPage]);

  const fetchApprovedDocuments = useCallback(async () => {
    setIsApprovedLoading(true);
    setApprovedFetchError(null);
    try {
      const result = await getApprovedSignatoryDocuments({
        search: debouncedSearch || undefined,
        documentType: documentTypeFilter,
        page: approvedPage,
        limit: PAGE_SIZE,
      });
      setApprovedDocuments(result.data);
      setApprovedPagination(result.pagination);
      setDocumentTypeOptions((prev) =>
        Array.from(new Set([...prev, ...result.documentTypes])),
      );
    } catch {
      setApprovedFetchError("Failed to load approved signatory documents");
    } finally {
      setIsApprovedLoading(false);
    }
  }, [debouncedSearch, documentTypeFilter, approvedPage]);

  useEffect(() => {
    fetchDocuments();
  }, [fetchDocuments]);

  useEffect(() => {
    fetchApprovedDocuments();
  }, [fetchApprovedDocuments]);

  const detailsHref = (item: PendingSignatoryDocument) =>
    `/executive/pending/${item.id}?name=${encodeURIComponent(slugify(item.fullName || ""))}`;

  const handleViewDocument = async (item: PendingSignatoryDocument) => {
    const fileKey = item.fileKey;
    if (!fileKey) {
      toast.error("No document file available");
      return;
    }
    setViewingDocId(`${item.id}-${item.documentType}`);
    try {
      const url = await viewDocumentByKey(fileKey);
      window.open(url, "_blank");
    } catch {
      toast.error("Failed to open document");
    } finally {
      setViewingDocId(null);
    }
  };

  // Return the local offer letter to an earlier step (existing request-correction flow:
  // history, notification and candidate timeline are handled by the backend).
  const handleReturnOfferLetter = async (reason: string) => {
    if (!returnItem) return;
    setReturning(true);
    try {
      const res = (await bulkRequestCorrection([returnItem.id], returnTarget, reason)) as {
        success?: boolean;
        message?: string;
        data?: { success?: boolean; message?: string };
      };
      if (res?.data?.success === true || res?.success === true) {
        toast.success("Offer letter returned. The selected role has been notified.");
        setReturnItem(null);
        await fetchDocuments();
      } else {
        toast.error(res?.data?.message ?? res?.message ?? "Failed to return the offer letter");
      }
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Failed to return the offer letter");
    } finally {
      setReturning(false);
    }
  };

  const openSignModal = (items: PendingSignatoryDocument[]) => {
    setItemsToSign(items);
    setSignatureFile(null);
    setFileName("");
  };

  const closeSignModal = () => {
    if (signLoading) return;
    setItemsToSign([]);
    setSignatureFile(null);
    setFileName("");
    if (fileInputRef.current) fileInputRef.current.value = "";
  };

  const handleFileChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;

    if (file.type !== "image/png") {
      toast.error("Signature must be a PNG image");
      e.target.value = "";
      return;
    }

    if (file.size > 300 * 1024) {
      toast.error("Signature image must be less than 300KB");
      e.target.value = "";
      return;
    }

    setSignatureFile(file);
    setFileName(file.name);
  };

  const handleRemoveFile = () => {
    setSignatureFile(null);
    setFileName("");
    if (fileInputRef.current) fileInputRef.current.value = "";
  };

  const allCurrentPageSelected =
    documents.length > 0 &&
    documents.every((d) => selectedItems.has(`${d.id}::${d.documentType}`));

  const handleToggleSelectAll = () => {
    if (allCurrentPageSelected) {
      const next = new Map(selectedItems);
      documents.forEach((d) => next.delete(`${d.id}::${d.documentType}`));
      setSelectedItems(next);
    } else {
      const next = new Map(selectedItems);
      const unselectedOnPage = documents.filter(
        (d) => !next.has(`${d.id}::${d.documentType}`),
      );
      const remainingSlots = Math.max(
        0,
        MAX_BULK_SIGNATORY_DOCUMENTS - next.size,
      );
      unselectedOnPage.slice(0, remainingSlots).forEach((d) =>
        next.set(`${d.id}::${d.documentType}`, d),
      );
      if (unselectedOnPage.length > remainingSlots) {
        toast.error(
          `You can select up to ${MAX_BULK_SIGNATORY_DOCUMENTS} documents at a time`,
        );
      }
      setSelectedItems(next);
    }
  };

  const handleToggleItem = (item: PendingSignatoryDocument, e: React.MouseEvent) => {
    e.stopPropagation();
    const key = `${item.id}::${item.documentType}`;
    const next = new Map(selectedItems);
    if (next.has(key)) {
      next.delete(key);
    } else {
      if (next.size >= MAX_BULK_SIGNATORY_DOCUMENTS) {
        toast.error(
          `You can select up to ${MAX_BULK_SIGNATORY_DOCUMENTS} documents at a time`,
        );
        return;
      }
      next.set(key, item);
    }
    setSelectedItems(next);
  };

  const handleSignAndApprove = async () => {
    if (itemsToSign.length === 0) return;
    if (itemsToSign.length > MAX_BULK_SIGNATORY_DOCUMENTS) {
      toast.error(
        `You can sign and approve up to ${MAX_BULK_SIGNATORY_DOCUMENTS} documents at a time`,
      );
      return;
    }
    setSignLoading(true);
    try {
      const payload = itemsToSign.map((item) => ({
        id: item.id,
        documentType: item.documentType,
      }));
      const {
        succeeded: succeededCount,
        skipped: skippedCount,
        failed: failedCount,
        error,
      } = await bulkSignAndApproveSignatoryDocumentsInBatches(
        payload,
        signatureFile ?? undefined,
        (processed, total) => setSignProgress({ processed, total }),
      );

      if (succeededCount === 0 && skippedCount === 0 && (error || failedCount > 0)) {
        toast.error(
          error ?? `${succeededCount} succeeded, ${failedCount} failed`,
        );
        return;
      }

      if (error) {
        // A later batch failed after earlier ones went through — those are already signed.
        toast.error(`${succeededCount} succeeded, then stopped: ${error}`);
      } else if (failedCount > 0) {
        toast.error(
          `${failedCount} document(s) failed to sign, ${succeededCount} succeeded`,
        );
      } else if (skippedCount === 0) {
        toast.success(
          itemsToSign.length === 1
            ? `${documentTypeLabel(itemsToSign[0].documentType)} signed and approved successfully!`
            : `${itemsToSign.length} document(s) signed and approved successfully!`,
        );
      } else if (succeededCount > 0) {
        toast.success(`${succeededCount} document(s) signed and approved successfully!`);
      }
      if (skippedCount > 0) {
        toast(`${skippedCount} document(s) were already signed and were skipped`, {
          icon: "⏭️",
        });
      }
      closeSignModal();
      setSelectedItems(new Map());
      fetchDocuments();
      fetchApprovedDocuments();
    } catch (err) {
      toast.error(
        err instanceof Error ? err.message : "Failed to sign and approve documents",
      );
    } finally {
      setSignLoading(false);
      setSignProgress(null);
    }
  };

  const buildColumns = (isApprovedTab: boolean) => [
    ...(!isApprovedTab
      ? [
          {
            key: "__select__",
            header: (
              <input
                type="checkbox"
                checked={allCurrentPageSelected}
                onChange={handleToggleSelectAll}
                disabled={
                  selectedItems.size >= MAX_BULK_SIGNATORY_DOCUMENTS &&
                  !allCurrentPageSelected
                }
                className="h-4 w-4 rounded border-gray-300 text-green-600 cursor-pointer accent-green-600"
                title={`Select all on this page (maximum ${MAX_BULK_SIGNATORY_DOCUMENTS} selected)`}
              />
            ),
            headerClassName: "w-10 px-4",
            className: "w-10 px-4",
            sortable: false,
            render: (item: PendingSignatoryDocument) => {
              const key = `${item.id}::${item.documentType}`;
              return (
                <input
                  type="checkbox"
                  checked={selectedItems.has(key)}
                  onClick={(e) => handleToggleItem(item, e)}
                  onChange={() => {}}
                  disabled={
                    !selectedItems.has(key) &&
                    selectedItems.size >= MAX_BULK_SIGNATORY_DOCUMENTS
                  }
                  className="h-4 w-4 rounded border-gray-300 text-green-600 cursor-pointer accent-green-600"
                />
              );
            },
          },
        ]
      : []),
    {
      key: "candidate",
      header: "Candidate",
      sortable: false,
      render: (item: PendingSignatoryDocument) => (
        <div className="flex items-center space-x-3">
          <AvatarFallbackIcon name={item.fullName} />
          <div className="space-y-1">
            <div className="font-medium text-gray-900">{item.fullName}</div>
            {item.employeeId && (
              <div className="flex items-center text-sm text-gray-500">
                <Mail className="h-3 w-3 mr-1" />
                <span className="truncate">{item.employeeId}</span>
              </div>
            )}
          </div>
        </div>
      ),
    },
    {
      key: "email",
      header: "Email",
      sortable: false,
      render: (item: PendingSignatoryDocument) => (
        <div className="flex items-center text-sm text-gray-700">
          <Mail className="h-3 w-3 mr-1 shrink-0" />
          <span className="truncate">{item.email ?? "—"}</span>
        </div>
      ),
    },
    {
      key: "position",
      header: "Position",
      sortable: false,
      render: (item: PendingSignatoryDocument) => (
        <div className="text-sm text-gray-700">{item.positionAppliedFor ?? "—"}</div>
      ),
    },
    {
      key: "division",
      header: "Division",
      sortable: false,
      render: (item: PendingSignatoryDocument) => (
        <div className="flex items-center text-sm text-gray-700">
          <Building className="h-3 w-3 mr-1" />
          <span>{item.divisionCode ?? "—"}</span>
        </div>
      ),
    },
    {
      key: "type",
      header: "Type",
      sortable: false,
      render: (item: PendingSignatoryDocument) => (
        <Badge variant={item.isExpat ? "default" : "secondary"} className="text-xs">
          {item.isExpat ? "Expat" : "Local"}
        </Badge>
      ),
    },
    {
      key: "document",
      header: "Document",
      sortable: false,
      render: (item: PendingSignatoryDocument) => (
        <div className="text-sm text-gray-700">{documentTypeLabel(item.documentType)}</div>
      ),
    },
    {
      key: "salary",
      header: "Basic Salary",
      sortable: false,
      render: (item: PendingSignatoryDocument) => (
        <div className="text-sm text-gray-700">
          {item.currencyType ?? "USD"} {item.basicSalary ?? "—"}
        </div>
      ),
    },
    {
      key: "signatory",
      header: "Signatory",
      sortable: false,
      render: (item: PendingSignatoryDocument) => (
        <Badge variant="outline" className="bg-blue-50 text-blue-700 border-blue-200 font-normal">
          {item.resolvedSignatory ?? "—"}
        </Badge>
      ),
    },
    ...(isApprovedTab
      ? [
          {
            key: "approvedAt",
            header: "Approved At",
            sortable: false,
            render: (item: PendingSignatoryDocument) => (
              <div className="text-sm text-gray-700">
                {item.approvedAt ? new Date(item.approvedAt).toLocaleString() : "—"}
              </div>
            ),
          },
        ]
      : []),
    {
      key: "actions",
      header: "Actions",
      render: (item: PendingSignatoryDocument) => {
        const isViewingDoc = viewingDocId === `${item.id}-${item.documentType}`;
        return (
          <div className="flex items-center gap-2">
            {showDetailsLink && (
              <Button
                variant="outline"
                size="sm"
                onClick={(e) => {
                  e.stopPropagation();
                  router.push(detailsHref(item));
                }}
                className="gap-2 cursor-pointer"
              >
                <Eye className="h-4 w-4" />
                View
              </Button>
            )}
            <Button
              variant="outline"
              size="sm"
              onClick={(e) => {
                e.stopPropagation();
                handleViewDocument(item);
              }}
              disabled={!item.fileKey || isViewingDoc}
              className="gap-2 cursor-pointer"
            >
              {isViewingDoc ? (
                <Loader2 className="h-4 w-4 animate-spin" />
              ) : (
                <FileText className="h-4 w-4" />
              )}
              View Document
            </Button>
            {!isApprovedTab && canReturnOfferLetter && item.documentType === "OFFER-LOCAL" && (
              <Button
                variant="outline"
                size="sm"
                onClick={(e) => {
                  e.stopPropagation();
                  setReturnTarget("ONBOARDING_APPROVER");
                  setReturnItem(item);
                }}
                className="gap-2 cursor-pointer text-rose-600 border-rose-200 hover:bg-rose-50"
              >
                <Undo2 className="h-4 w-4" />
                Return
              </Button>
            )}
            {!isApprovedTab && SIGNABLE_DOCUMENT_TYPES.has(item.documentType) && (
              <Button
                size="sm"
                onClick={(e) => {
                  e.stopPropagation();
                  openSignModal([item]);
                }}
                className="gap-2 cursor-pointer"
              >
                <FileSignature className="h-4 w-4" />
                Sign &amp; Approve
              </Button>
            )}
          </div>
        );
      },
    },
  ];

  const pendingColumns = buildColumns(false);
  const approvedColumns = buildColumns(true);

  const renderPaginationFooter = (
    pagination: SignatoryDocumentPagination,
    onPageChange: (page: number) => void,
  ) => {
    const { page: currentPage, total, totalPages, limit } = pagination;
    if (total === 0) return null;
    return (
      <div className="px-6 py-4 border-t border-gray-100 bg-white flex flex-col sm:flex-row items-center justify-between gap-4">
        <div className="text-sm text-gray-500">
          Showing{" "}
          <span className="font-medium text-gray-900">
            {(currentPage - 1) * limit + 1}
          </span>{" "}
          to{" "}
          <span className="font-medium text-gray-900">
            {Math.min(currentPage * limit, total)}
          </span>{" "}
          of <span className="font-medium text-gray-900">{total}</span> entries
        </div>
        <Pagination className="w-auto m-0 justify-end">
          <PaginationContent>
            <PaginationItem>
              <PaginationPrevious
                href="#"
                onClick={(e) => {
                  e.preventDefault();
                  if (currentPage > 1) onPageChange(currentPage - 1);
                }}
                className={
                  currentPage <= 1 ? "pointer-events-none opacity-40" : "cursor-pointer"
                }
              />
            </PaginationItem>
            {Array.from({ length: totalPages }, (_, i) => i + 1)
              .filter(
                (p) => p === 1 || p === totalPages || Math.abs(p - currentPage) <= 1,
              )
              .map((p, index, arr) => (
                <span key={p} className="flex items-center">
                  {index > 0 && arr[index - 1] !== p - 1 && (
                    <span className="px-2 text-gray-400">…</span>
                  )}
                  <PaginationItem>
                    <PaginationLink
                      href="#"
                      isActive={currentPage === p}
                      onClick={(e) => {
                        e.preventDefault();
                        onPageChange(p);
                      }}
                      className="cursor-pointer"
                    >
                      {p}
                    </PaginationLink>
                  </PaginationItem>
                </span>
              ))}
            <PaginationItem>
              <PaginationNext
                href="#"
                onClick={(e) => {
                  e.preventDefault();
                  if (currentPage < totalPages) onPageChange(currentPage + 1);
                }}
                className={
                  currentPage >= totalPages
                    ? "pointer-events-none opacity-40"
                    : "cursor-pointer"
                }
              />
            </PaginationItem>
          </PaginationContent>
        </Pagination>
      </div>
    );
  };

  return (
    <Card className="bg-white border border-gray-200 shadow-sm rounded-2xl">
      <CardContent className="p-0">
        <div className="flex flex-col sm:flex-row items-start sm:items-center justify-between gap-4 p-6 border-b border-gray-100">
          <div>
            <h2 className="text-lg font-bold text-gray-900">Signatory Documents</h2>
            <p className="text-sm text-gray-500 mt-0.5">
              Documents resolved live from the Document Signatory Rules based on each
              candidate&apos;s basic salary.
            </p>
          </div>
        </div>

        <div className="flex flex-col sm:flex-row gap-3 px-6 pt-4">
          <div className="relative flex-1 max-w-sm">
            <Search className="absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-gray-400" />
            <Input
              placeholder="Search by name, email, or NIC/passport…"
              value={searchInput}
              onChange={(e) => setSearchInput(e.target.value)}
              className="pl-9"
            />
          </div>
          <Select value={documentTypeFilter} onValueChange={setDocumentTypeFilter}>
            <SelectTrigger className="w-full sm:w-56">
              <SelectValue placeholder="Filter by document type" />
            </SelectTrigger>
            <SelectContent>
              <SelectItem value="all">All Document Types</SelectItem>
              {documentTypeOptions.map((type) => (
                <SelectItem key={type} value={type}>
                  {documentTypeLabel(type)}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
        </div>

        <Tabs
          value={activeTab}
          onValueChange={(v) => setActiveTab(v as "pending" | "approved")}
        >
          <div className="px-6 pt-4">
            <TabsList className="grid h-11 w-full max-w-sm grid-cols-2 rounded-xl bg-gray-100 p-1">
              <TabsTrigger
                value="pending"
                className="gap-2 rounded-lg data-[state=active]:bg-white data-[state=active]:shadow-sm"
              >
                <Clock className="h-4 w-4" />
                Pending
                <span className="rounded-full bg-amber-100 px-2 py-0.5 text-xs font-medium text-amber-800">
                  {pendingPagination.total}
                </span>
              </TabsTrigger>
              <TabsTrigger
                value="approved"
                className="gap-2 rounded-lg data-[state=active]:bg-white data-[state=active]:shadow-sm"
              >
                <CheckCircle2 className="h-4 w-4" />
                Approved
                <span className="rounded-full bg-emerald-100 px-2 py-0.5 text-xs font-medium text-emerald-800">
                  {approvedPagination.total}
                </span>
              </TabsTrigger>
            </TabsList>
          </div>

          <TabsContent value="pending" className="mt-0">
            {fetchError && (
              <div className="mx-6 mt-4 rounded-lg border border-amber-200 bg-amber-50 px-4 py-3 text-sm text-amber-800">
                {fetchError}
              </div>
            )}

            {/* Bulk Selection Bar*/}
            <div
              className={`mx-6 my-3 flex items-center justify-between px-4 py-2.5 rounded-xl border transition-colors ${
                selectedItems.size > 0
                  ? "bg-green-50/80 border-green-200"
                  : "bg-gray-50/70 border-gray-200"
              }`}
            >
              <div className="flex items-center gap-3">
                <span
                  className={`text-sm font-medium ${
                    selectedItems.size > 0 ? "text-green-800" : "text-gray-500"
                  }`}
                >
                  {selectedItems.size > 0 ? (
                    <>
                      <span className="font-semibold text-green-700">
                        {selectedItems.size}/{MAX_BULK_SIGNATORY_DOCUMENTS}
                      </span>{" "}
                      documents selected
                    </>
                  ) : (
                    `0/${MAX_BULK_SIGNATORY_DOCUMENTS} documents selected`
                  )}
                </span>
                {selectedItems.size > 0 && (
                  <button
                    type="button"
                    onClick={() => setSelectedItems(new Map())}
                    className="text-xs text-green-600 hover:text-green-800 underline cursor-pointer"
                  >
                    Clear selection
                  </button>
                )}
              </div>
              <Button
                onClick={() => openSignModal(Array.from(selectedItems.values()))}
                disabled={selectedItems.size === 0}
                className="gap-2 bg-gradient-to-r from-green-600 to-emerald-600 hover:from-green-700 hover:to-emerald-700 text-white shadow-sm disabled:opacity-50 disabled:cursor-not-allowed cursor-pointer"
                size="sm"
              >
                <FileSignature className="h-4 w-4" />
                Sign &amp; Approve Selected
                {selectedItems.size > 0 ? ` (${selectedItems.size})` : ""}
              </Button>
            </div>

            <ReusableTable
              columns={pendingColumns}
              data={documents}
              loading={isLoading}
              emptyMessage="No documents pending your signature right now"
              onRowClick={
                showDetailsLink
                  ? (item: PendingSignatoryDocument) => router.push(detailsHref(item))
                  : undefined
              }
            />
            {!isLoading && renderPaginationFooter(pendingPagination, setPendingPage)}
          </TabsContent>

          <TabsContent value="approved" className="mt-0">
            {approvedFetchError && (
              <div className="mx-6 mt-4 rounded-lg border border-amber-200 bg-amber-50 px-4 py-3 text-sm text-amber-800">
                {approvedFetchError}
              </div>
            )}
            <ReusableTable
              columns={approvedColumns}
              data={approvedDocuments}
              loading={isApprovedLoading}
              emptyMessage="No documents approved by you yet"
              onRowClick={
                showDetailsLink
                  ? (item: PendingSignatoryDocument) => router.push(detailsHref(item))
                  : undefined
              }
            />
            {!isApprovedLoading && renderPaginationFooter(approvedPagination, setApprovedPage)}
          </TabsContent>
        </Tabs>
      </CardContent>

      <Dialog open={itemsToSign.length > 0} onOpenChange={(open) => !open && closeSignModal()}>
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
                {itemsToSign.length === 1
                  ? `Sign & approve the ${documentTypeLabel(itemsToSign[0].documentType)} for ${itemsToSign[0].fullName}`
                  : `Sign & approve ${itemsToSign.length} selected documents`}
              </DialogDescription>
            </DialogHeader>

            <div className="space-y-5 py-4 px-6 overflow-y-auto flex-1 min-h-0">
              {itemsToSign.length > 1 && (
                <div className="rounded-lg border border-gray-200 bg-gray-50/70 p-3 max-h-36 overflow-y-auto space-y-1.5 text-xs text-gray-700">
                  <p className="font-semibold text-gray-800 uppercase tracking-wide text-[10px]">
                    Documents in this batch ({itemsToSign.length})
                  </p>
                  {itemsToSign.map((item) => (
                    <div
                      key={`${item.id}-${item.documentType}`}
                      className="flex items-center justify-between py-1 border-b border-gray-100 last:border-0"
                    >
                      <span className="font-medium text-gray-900 truncate max-w-[200px]">
                        {item.fullName}
                      </span>
                      <span className="text-gray-500 shrink-0">
                        {documentTypeLabel(item.documentType)}
                      </span>
                    </div>
                  ))}
                </div>
              )}
              <div className="space-y-3">
                <Label className="text-gray-700 flex items-center gap-2">
                  <FileSignature className="h-4 w-4" />
                  Upload Signature
                </Label>
                {profileSignLoading ? (
                  <div className="flex items-center gap-3 py-4 rounded-lg bg-gray-50 border border-gray-200">
                    <Loader2 className="h-5 w-5 animate-spin text-gray-500" />
                    <span className="text-sm text-gray-600">
                      Fetching signature from profile…
                    </span>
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
                      <p className="text-sm font-medium text-green-800">
                        Signature from Profile
                      </p>
                      <p className="text-xs text-green-600">Will be used on this document</p>
                    </div>
                  </div>
                ) : null}
                {!fileName ? (
                  <div className="border-2 border-dashed border-gray-300 rounded-lg p-5 text-center hover:border-green-500 transition-colors">
                    <input
                      type="file"
                      ref={fileInputRef}
                      onChange={handleFileChange}
                      accept="image/png"
                      className="hidden"
                    />
                    <Button
                      type="button"
                      variant="outline"
                      onClick={() => fileInputRef.current?.click()}
                      className="gap-2 border-green-200 text-green-700 hover:bg-green-50"
                    >
                      <Upload className="h-4 w-4" />
                      {profileSignUrl
                        ? "Override with different signature (optional)"
                        : "Choose Signature File"}
                    </Button>
                    <p className="text-xs text-gray-500 mt-2">PNG only, max 300 KB</p>
                  </div>
                ) : (
                  <div className="border border-green-200 bg-green-50 rounded-lg p-4 flex items-center justify-between">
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
                )}
              </div>
            </div>

            {signLoading && signProgress && (
              <div className="px-6 pb-3 shrink-0 space-y-2">
                <div className="h-2 w-full rounded-full bg-gray-200 overflow-hidden">
                  <div
                    className="h-full bg-green-600 transition-all"
                    style={{
                      width: `${signProgress.total ? (signProgress.processed / signProgress.total) * 100 : 0}%`,
                    }}
                  />
                </div>
                <p className="text-xs text-amber-700">
                  Signing in progress — please don&apos;t close or refresh this page until it
                  finishes.
                </p>
              </div>
            )}

            <DialogFooter className="gap-3 shrink-0 px-6 py-4 border-t border-gray-200 bg-gray-50/50">
              <Button
                variant="outline"
                onClick={closeSignModal}
                disabled={signLoading}
                className="flex-1 bg-white"
              >
                <X className="h-4 w-4 mr-2" />
                Cancel
              </Button>
              <Button
                onClick={handleSignAndApprove}
                disabled={signLoading || (!profileSignLoading && !profileSignUrl && !signatureFile)}
                className="flex-1 bg-gradient-to-r from-green-600 to-emerald-600 hover:from-green-700 hover:to-emerald-700 text-white"
              >
                {signLoading ? (
                  <>
                    <Clock className="h-4 w-4 mr-2 animate-spin" />
                    Signing {signProgress?.processed ?? 0} / {signProgress?.total ?? itemsToSign.length}…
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

      <RejectReasonDialog
        open={!!returnItem}
        onOpenChange={(open) => { if (!open) setReturnItem(null); }}
        submitting={returning}
        title="Return Offer Letter"
        subjectLabel={`Send the offer letter for ${returnItem?.fullName ?? "the candidate"} back for correction. It returns to you for signature once it is corrected.`}
        reasonLabel="Remark"
        submitLabel="Return"
        onSubmit={handleReturnOfferLetter}
      >
        <div className="space-y-1.5">
          <Label>
            Send to <span className="text-red-500">*</span>
          </Label>
          <Select value={returnTarget} onValueChange={setReturnTarget}>
            <SelectTrigger>
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              {OFFER_LOCAL_RETURN_TARGETS.map((t) => (
                <SelectItem key={t.value} value={t.value}>
                  {t.label}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
        </div>
      </RejectReasonDialog>
    </Card>
  );
}
