"use client";

import { useState, useEffect, useCallback, useRef } from "react";
import {
  CheckCircle2,
  Eye,
  Loader2,
  RefreshCw,
  Search,
  ShieldAlert,
  Upload,
  User,
  X,
  XCircle,
} from "lucide-react";
import toast from "react-hot-toast";

import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Badge } from "@/components/ui/badge";
import { Textarea } from "@/components/ui/textarea";
import { Tabs, TabsList, TabsTrigger } from "@/components/ui/tabs";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
} from "@/components/ui/alert-dialog";
import PaginationComponent from "@/components/modules/division-head/ui/PaginationComponent";
import {
  getPoliceClearanceCandidates,
  getPoliceClearanceDocs,
  uploadPoliceClearanceDoc,
  approvePoliceClearanceDoc,
  rejectPoliceClearanceDoc,
  openHcuBookingDocument,
  type PoliceClearanceCandidate,
  type PoliceClearanceDocuments,
  type PoliceClearanceDocInfo,
} from "@/api/division-er";

const PAGE_SIZE_OPTIONS = [10, 25, 50, 100];

/* ── Status badge for a single document ───────────────────────────── */
function DocStatusBadge({ doc }: { doc: PoliceClearanceDocInfo | null }) {
  if (!doc)
    return (
      <Badge className="bg-red-100 text-red-700 border-red-200 text-xs">
        Missing
      </Badge>
    );
  if (doc.isApproved)
    return (
      <Badge className="bg-emerald-100 text-emerald-700 border-emerald-200 text-xs gap-1">
        <CheckCircle2 className="w-3 h-3" /> Approved
      </Badge>
    );
  if (doc.isRejected)
    return (
      <Badge className="bg-red-100 text-red-700 border-red-200 text-xs gap-1">
        <XCircle className="w-3 h-3" /> Rejected
      </Badge>
    );
  return (
    <Badge className="bg-amber-100 text-amber-700 border-amber-200 text-xs">
      Pending Review
    </Badge>
  );
}

/* ── Single document row inside the manage modal ──────────────────── */
function DocRow({
  label,
  doc,
  onUpload,
  onApprove,
  onReject,
}: {
  label: string;
  doc: PoliceClearanceDocInfo | null;
  onUpload: (file: File) => Promise<void>;
  onApprove: () => Promise<void>;
  onReject: (notes: string) => Promise<void>;
}) {
  const [uploading, setUploading] = useState(false);
  const [approving, setApproving] = useState(false);
  const [showReject, setShowReject] = useState(false);
  const [rejectNotes, setRejectNotes] = useState("");
  const [rejecting, setRejecting] = useState(false);
  const [confirmReplace, setConfirmReplace] = useState(false);
  const fileRef = useRef<HTMLInputElement>(null);

  const handleFile = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    if (file.type !== "application/pdf") {
      toast.error("Only PDF files are allowed");
      if (fileRef.current) fileRef.current.value = "";
      return;
    }
    if (file.size > 5 * 1024 * 1024) {
      toast.error("File size must not exceed 5 MB");
      if (fileRef.current) fileRef.current.value = "";
      return;
    }
    setUploading(true);
    try {
      await onUpload(file);
    } finally {
      setUploading(false);
      if (fileRef.current) fileRef.current.value = "";
    }
  };

  const handleApprove = async () => {
    setApproving(true);
    try {
      await onApprove();
    } finally {
      setApproving(false);
    }
  };

  const handleRejectConfirm = async () => {
    setRejecting(true);
    try {
      await onReject(rejectNotes);
      setShowReject(false);
      setRejectNotes("");
    } finally {
      setRejecting(false);
    }
  };

  return (
    <div className="flex flex-col gap-2 py-3 border-b border-gray-100 last:border-0">
      <div className="flex items-center justify-between gap-3">
        <div className="flex items-center gap-2 min-w-0">
          <div className="w-7 h-7 rounded-full bg-gray-100 flex items-center justify-center shrink-0">
            <User className="w-3.5 h-3.5 text-gray-500" />
          </div>
          <div className="min-w-0">
            <p className="text-sm font-medium text-gray-900 truncate">{label}</p>
            {doc && (
              <p className="text-xs text-gray-400 truncate">{doc.fileName}</p>
            )}
          </div>
        </div>
        <DocStatusBadge doc={doc} />
      </div>

      {/* Actions */}
      <div className="flex flex-wrap items-center gap-2 pl-9">
        <input
          ref={fileRef}
          type="file"
          accept=".pdf"
          className="hidden"
          onChange={handleFile}
        />

        {/* View — only when a document exists */}
        {doc && (
          <Button
            size="sm"
            variant="outline"
            onClick={() => openHcuBookingDocument(doc.fileKey)}
            className="gap-1.5 text-xs h-7"
          >
            <Eye className="w-3 h-3" />
            View
          </Button>
        )}

        {/* Upload when missing, Replace when a document exists. Replacing an approved
            report asks for confirmation first because the approval is reset. */}
        <div className="flex flex-col gap-0.5">
          <Button
            size="sm"
            variant="outline"
            disabled={uploading || approving || rejecting}
            onClick={() => (doc?.isApproved ? setConfirmReplace(true) : fileRef.current?.click())}
            className="gap-1.5 text-xs h-7"
          >
            {uploading ? <Loader2 className="w-3 h-3 animate-spin" /> : <Upload className="w-3 h-3" />}
            {doc ? "Replace" : "Upload"}
          </Button>
          <p className="text-[10px] text-gray-400 leading-tight">PDF only · max 5 MB</p>
        </div>

        <AlertDialog open={confirmReplace} onOpenChange={setConfirmReplace}>
          <AlertDialogContent>
            <AlertDialogHeader>
              <AlertDialogTitle>Replace approved police clearance?</AlertDialogTitle>
              <AlertDialogDescription>
                The approval will be reset. The new report returns to Pending Review and must be
                approved again. The previous file is kept.
              </AlertDialogDescription>
            </AlertDialogHeader>
            <AlertDialogFooter>
              <AlertDialogCancel>Cancel</AlertDialogCancel>
              <AlertDialogAction
                onClick={() => {
                  setConfirmReplace(false);
                  fileRef.current?.click();
                }}
              >
                Choose new file
              </AlertDialogAction>
            </AlertDialogFooter>
          </AlertDialogContent>
        </AlertDialog>

        {/* Approve + Reject — only when pending review */}
        {doc && !doc.isApproved && !doc.isRejected && (
          <>
            <Button
              size="sm"
              disabled={uploading || approving || rejecting}
              onClick={handleApprove}
              className="gap-1.5 text-xs h-7 bg-emerald-600 hover:bg-emerald-700 text-white"
            >
              {approving ? <Loader2 className="w-3 h-3 animate-spin" /> : <CheckCircle2 className="w-3 h-3" />}
              Approve
            </Button>
            <Button
              size="sm"
              variant="outline"
              disabled={uploading || approving || rejecting}
              onClick={() => setShowReject(true)}
              className="gap-1.5 text-xs h-7 border-red-200 text-red-600 hover:bg-red-50"
            >
              <XCircle className="w-3 h-3" />
              Reject
            </Button>
          </>
        )}

      </div>

      {/* Rejection notes input */}
      {showReject && (
        <div className="pl-9 flex flex-col gap-2">
          <Textarea
            placeholder="Rejection reason (optional)"
            value={rejectNotes}
            onChange={(e) => setRejectNotes(e.target.value)}
            rows={2}
            className="resize-none text-sm"
          />
          <div className="flex gap-2">
            <Button
              size="sm"
              onClick={handleRejectConfirm}
              disabled={rejecting}
              className="gap-1.5 text-xs h-7 bg-red-600 hover:bg-red-700 text-white"
            >
              {rejecting ? <Loader2 className="w-3 h-3 animate-spin" /> : <XCircle className="w-3 h-3" />}
              Confirm Reject
            </Button>
            <Button
              size="sm"
              variant="outline"
              disabled={rejecting}
              onClick={() => { setShowReject(false); setRejectNotes(""); }}
              className="text-xs h-7"
            >
              Cancel
            </Button>
          </div>
        </div>
      )}

      {/* Show rejection notes */}
      {doc?.isRejected && doc.notes && (
        <p className="pl-9 text-xs text-red-500 italic">{doc.notes}</p>
      )}
    </div>
  );
}

/* ── Manage modal ─────────────────────────────────────────────────── */
function ManageModal({
  candidate,
  open,
  onClose,
  onRefreshList,
}: {
  candidate: PoliceClearanceCandidate | null;
  open: boolean;
  onClose: () => void;
  onRefreshList: () => void;
}) {
  const [docs, setDocs] = useState<PoliceClearanceDocuments | null>(null);
  const [loadingDocs, setLoadingDocs] = useState(false);

  const fetchDocs = useCallback(async () => {
    if (!candidate) return;
    setLoadingDocs(true);
    try {
      const res = await getPoliceClearanceDocs(candidate.id);
      setDocs(res?.data ?? null);
    } catch {
      toast.error("Failed to load documents");
    } finally {
      setLoadingDocs(false);
    }
  }, [candidate]);

  useEffect(() => {
    if (open && candidate) fetchDocs();
    else setDocs(null);
  }, [open, candidate, fetchDocs]);

  const refresh = () => {
    fetchDocs();
    onRefreshList();
  };

  if (!candidate) return null;

  return (
    <Dialog open={open} onOpenChange={(o) => !o && onClose()}>
      <DialogContent className="max-w-lg max-h-[85vh] overflow-y-auto">
        <DialogHeader>
          <DialogTitle className="flex items-center gap-2 text-gray-900">
            <ShieldAlert className="w-5 h-5 text-red-600" />
            Police Clearance — {candidate.fullName}
          </DialogTitle>
        </DialogHeader>

        {loadingDocs ? (
          <div className="flex items-center justify-center py-10 gap-2 text-gray-500">
            <Loader2 className="w-5 h-5 animate-spin" />
            <span className="text-sm">Loading documents…</span>
          </div>
        ) : !docs ? (
          <p className="text-sm text-gray-500 py-6 text-center">No data available.</p>
        ) : (
          <div className="space-y-4 pt-2">
            {/* Self */}
            <div>
              <p className="text-xs font-semibold text-gray-500 uppercase tracking-wide mb-1">
                Candidate
              </p>
              <DocRow
                label={docs.fullName}
                doc={docs.self.document}
                onUpload={async (file) => {
                  const res = await uploadPoliceClearanceDoc(candidate.id, file);
                  if (res.status >= 400) {
                    toast.error("Upload failed");
                  } else {
                    toast.success("Uploaded successfully");
                    refresh();
                  }
                }}
                onApprove={async () => {
                  if (!docs.self.document) return;
                  await approvePoliceClearanceDoc(docs.self.document.id);
                  toast.success("Approved");
                  refresh();
                }}
                onReject={async (notes) => {
                  if (!docs.self.document) return;
                  await rejectPoliceClearanceDoc(docs.self.document.id, notes || undefined);
                  toast.success("Rejected");
                  refresh();
                }}
              />
            </div>

            {/* Dependents */}
            {docs.dependents.length > 0 && (
              <div>
                <p className="text-xs font-semibold text-gray-500 uppercase tracking-wide mb-1">
                  Dependents
                </p>
                {docs.dependents.map((dep) => (
                  <DocRow
                    key={dep.visaImmigrationId}
                    label={`${dep.relation ?? "Dependent"}: ${dep.name}`}
                    doc={dep.document}
                    onUpload={async (file) => {
                      const res = await uploadPoliceClearanceDoc(candidate.id, file, dep.visaImmigrationId);
                      if (res.status >= 400) {
                        toast.error("Upload failed");
                      } else {
                        toast.success("Uploaded successfully");
                        refresh();
                      }
                    }}
                    onApprove={async () => {
                      if (!dep.document) return;
                      await approvePoliceClearanceDoc(dep.document.id);
                      toast.success("Approved");
                      refresh();
                    }}
                    onReject={async (notes) => {
                      if (!dep.document) return;
                      await rejectPoliceClearanceDoc(dep.document.id, notes || undefined);
                      toast.success("Rejected");
                      refresh();
                    }}
                  />
                ))}
              </div>
            )}
          </div>
        )}
      </DialogContent>
    </Dialog>
  );
}

/* ── Main page component ──────────────────────────────────────────── */
export default function PoliceClearancePage() {
  const [status, setStatus] = useState<"missing" | "approved">("missing");
  const [candidates, setCandidates] = useState<PoliceClearanceCandidate[]>([]);
  const [total, setTotal] = useState(0);
  const [loading, setLoading] = useState(true);
  const [search, setSearch] = useState("");
  const [page, setPage] = useState(1);
  const [limit, setLimit] = useState(10);
  const [selected, setSelected] = useState<PoliceClearanceCandidate | null>(null);
  const searchDebounceRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  const fetchCandidates = useCallback(
    async (
      currentPage: number,
      currentLimit: number,
      currentSearch: string,
      currentStatus: "missing" | "approved",
    ) => {
      setLoading(true);
      try {
        const res = await getPoliceClearanceCandidates(currentPage, currentLimit, currentSearch, currentStatus);
        setCandidates(res.data ?? []);
        setTotal(res.total ?? 0);
      } catch {
        toast.error("Failed to load candidates");
      } finally {
        setLoading(false);
      }
    },
    [],
  );

  useEffect(() => {
    fetchCandidates(page, limit, search, status);
  }, [page, limit, status, fetchCandidates]); // eslint-disable-line react-hooks/exhaustive-deps

  const handleSearchChange = (value: string) => {
    setSearch(value);
    if (searchDebounceRef.current) clearTimeout(searchDebounceRef.current);
    searchDebounceRef.current = setTimeout(() => {
      setPage(1);
      fetchCandidates(1, limit, value, status);
    }, 400);
  };

  const handleTabChange = (value: string) => {
    setStatus(value as "missing" | "approved");
    setPage(1);
  };

  const totalPages = Math.max(1, Math.ceil(total / limit));

  return (
    <div className="min-h-screen bg-gradient-to-b from-gray-50 to-white px-7 py-6">
      {/* Header */}
      <div className="flex items-center justify-between mb-6">
        <div className="flex items-center gap-3">
          <div className={`p-2 rounded-xl ${status === "approved" ? "bg-emerald-100" : "bg-red-100"}`}>
            {status === "approved" ? (
              <CheckCircle2 className="w-6 h-6 text-emerald-600" />
            ) : (
              <ShieldAlert className="w-6 h-6 text-red-600" />
            )}
          </div>
          <div>
            <h1 className="text-2xl font-bold text-gray-900">
              {status === "approved" ? "Approved Police Clearance" : "Missing Police Clearance"}
            </h1>
            <p className="text-sm text-gray-500 mt-0.5">
              {status === "approved"
                ? "Candidates with fully approved police clearance documents"
                : "Candidates missing their police clearance — upload or review submitted documents"}
            </p>
          </div>
        </div>
        <Button
          variant="outline"
          size="sm"
          onClick={() => fetchCandidates(page, limit, search, status)}
          disabled={loading}
          className="gap-2"
        >
          <RefreshCw className={`w-4 h-4 ${loading ? "animate-spin" : ""}`} />
          Refresh
        </Button>
      </div>

      {/* Tabs */}
      <Tabs value={status} onValueChange={handleTabChange} className="mb-5">
        <TabsList>
          <TabsTrigger value="missing" className="gap-1.5">
            <ShieldAlert className="w-4 h-4" />
            Missing
          </TabsTrigger>
          <TabsTrigger value="approved" className="gap-1.5">
            <CheckCircle2 className="w-4 h-4" />
            Approved
          </TabsTrigger>
        </TabsList>
      </Tabs>

      {/* Search */}
      <div className="relative mb-5 max-w-sm">
        <Search className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-gray-400" />
        <Input
          placeholder="Search by name, NIC, email..."
          value={search}
          onChange={(e) => handleSearchChange(e.target.value)}
          className="pl-9"
        />
        {search && (
          <button
            onClick={() => handleSearchChange("")}
            className="absolute right-3 top-1/2 -translate-y-1/2 text-gray-400 hover:text-gray-600"
          >
            <X className="w-4 h-4" />
          </button>
        )}
      </div>

      {/* Summary */}
      {!loading && (
        <div className="mb-4">
          {status === "approved" ? (
            <Badge className="bg-emerald-100 text-emerald-700 border-emerald-200 text-sm px-3 py-1">
              {total} candidate{total !== 1 ? "s" : ""} with approved police clearance
            </Badge>
          ) : (
            <Badge className="bg-red-100 text-red-700 border-red-200 text-sm px-3 py-1">
              {total} candidate{total !== 1 ? "s" : ""} missing police clearance
            </Badge>
          )}
        </div>
      )}

      {/* Table */}
      <div className="bg-white rounded-2xl border border-gray-200 shadow-sm overflow-hidden">
        {loading ? (
          <div className="flex items-center justify-center py-20 gap-2 text-gray-500">
            <Loader2 className="w-5 h-5 animate-spin" />
            <span>Loading...</span>
          </div>
        ) : candidates.length === 0 ? (
          <div className="flex flex-col items-center justify-center py-20 gap-3 text-gray-400">
            {status === "approved" ? (
              <CheckCircle2 className="w-10 h-10" />
            ) : (
              <ShieldAlert className="w-10 h-10" />
            )}
            <p className="text-sm font-medium">
              {search
                ? "No candidates found for your search."
                : status === "approved"
                  ? "No candidates have a fully approved police clearance yet."
                  : "All candidates in your division have submitted their police clearance."}
            </p>
          </div>
        ) : (
          <Table>
            <TableHeader>
              <TableRow className="bg-gray-50">
                <TableHead className="w-14">SL No</TableHead>
                <TableHead>Candidate</TableHead>
                <TableHead>Designation</TableHead>
                <TableHead>Division / LOB</TableHead>
                <TableHead>Type</TableHead>
                <TableHead>{status === "approved" ? "Clearance Status" : "Missing Clearance"}</TableHead>
                <TableHead>Joined Date</TableHead>
                <TableHead className="text-right">Action</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {candidates.map((c, index) => {
                const serialNo = (page - 1) * limit + index + 1;
                return (
                  <TableRow key={c.id} className="hover:bg-gray-50 border-b">
                    <TableCell className="text-sm text-gray-500">{serialNo}</TableCell>

                    <TableCell>
                      <div className="flex items-center gap-2">
                        <div className="w-8 h-8 rounded-full bg-red-100 flex items-center justify-center shrink-0">
                          <User className="w-4 h-4 text-red-600" />
                        </div>
                        <div>
                          <p className="font-semibold text-gray-900 text-sm leading-tight">{c.fullName}</p>
                          <p className="text-xs text-gray-400">{c.employeeId ?? c.employeeNo ?? c.hrNo ?? "—"}</p>
                          {c.email && <p className="text-xs text-gray-400">{c.email}</p>}
                        </div>
                      </div>
                    </TableCell>

                    <TableCell className="text-sm text-gray-700">
                      {c.designation?.title ?? c.positionAppliedFor ?? "—"}
                    </TableCell>

                    <TableCell className="text-sm text-gray-700">
                      <p>{c.divisionCode ?? "—"}</p>
                      {c.subdivisionCode && <p className="text-xs text-gray-400">{c.subdivisionCode}</p>}
                    </TableCell>

                    <TableCell>
                      <Badge className={c.isExpat
                        ? "bg-blue-100 text-blue-700 border-blue-200 text-xs"
                        : "bg-gray-100 text-gray-600 border-gray-200 text-xs"}>
                        {c.isExpat ? "Expat" : "Local"}
                      </Badge>
                    </TableCell>

                    <TableCell>
                      <div className="flex flex-col gap-1">
                        <div className="flex items-center gap-1 flex-wrap">
                          <Badge className="bg-gray-100 text-gray-700 border-gray-200 text-xs w-fit">
                            Candidate
                          </Badge>
                          {c.mainClearanceStatus === "MISSING" && (
                            <Badge className="bg-red-100 text-red-700 border-red-200 text-xs w-fit">
                              Missing
                            </Badge>
                          )}
                          {c.mainClearanceStatus === "REJECTED" && (
                            <Badge className="bg-red-100 text-red-700 border-red-200 text-xs w-fit gap-1">
                              <XCircle className="w-3 h-3" /> Rejected
                            </Badge>
                          )}
                          {c.mainClearanceStatus === "PENDING" && (
                            <Badge className="bg-amber-100 text-amber-700 border-amber-200 text-xs w-fit">
                              Pending Review
                            </Badge>
                          )}
                          {c.mainClearanceStatus === "APPROVED" && (
                            <Badge className="bg-emerald-100 text-emerald-700 border-emerald-200 text-xs w-fit gap-1">
                              <CheckCircle2 className="w-3 h-3" /> Approved
                            </Badge>
                          )}
                        </div>
                        {(status === "approved" ? c.dependentsClearance : c.dependentsMissingClearance).map((dep) => (
                          <div key={dep.id} className="flex items-center gap-1 flex-wrap">
                            <Badge
                              className="bg-orange-100 text-orange-700 border-orange-200 text-xs w-fit"
                              title={dep.name}
                            >
                              {dep.relation ?? "Dependent"}: {dep.name}
                            </Badge>
                            {dep.status === "MISSING" && (
                              <Badge className="bg-red-100 text-red-700 border-red-200 text-xs w-fit">
                                Missing
                              </Badge>
                            )}
                            {dep.status === "REJECTED" && (
                              <Badge className="bg-red-100 text-red-700 border-red-200 text-xs w-fit gap-1">
                                <XCircle className="w-3 h-3" /> Rejected
                              </Badge>
                            )}
                            {dep.status === "PENDING" && (
                              <Badge className="bg-amber-100 text-amber-700 border-amber-200 text-xs w-fit">
                                Pending Review
                              </Badge>
                            )}
                            {dep.status === "APPROVED" && (
                              <Badge className="bg-emerald-100 text-emerald-700 border-emerald-200 text-xs w-fit gap-1">
                                <CheckCircle2 className="w-3 h-3" /> Approved
                              </Badge>
                            )}
                          </div>
                        ))}
                      </div>
                    </TableCell>

                    <TableCell className="text-sm text-gray-600">
                      {c.commencementDate
                        ? new Date(c.commencementDate).toLocaleDateString(undefined, {
                          day: "numeric", month: "short", year: "numeric",
                        })
                        : "—"}
                    </TableCell>

                    <TableCell className="text-right">
                      <Button
                        size="sm"
                        variant="outline"
                        onClick={() => setSelected(c)}
                        className="gap-1.5 text-xs border-red-200 text-red-700 hover:bg-red-50"
                      >
                        <ShieldAlert className="w-3.5 h-3.5" />
                        Manage
                      </Button>
                    </TableCell>
                  </TableRow>
                );
              })}
            </TableBody>
          </Table>
        )}

        {!loading && total > 0 && (
          <div className="border-t border-gray-100">
            <PaginationComponent
              currentPage={page}
              totalPages={totalPages}
              itemsPerPage={limit}
              totalItems={total}
              onPageChange={(p) => setPage(p)}
              onItemsPerPageChange={(l) => { setLimit(l); setPage(1); }}
              itemsPerPageOptions={PAGE_SIZE_OPTIONS}
              showItemsPerPage
              showInfo
            />
          </div>
        )}
      </div>

      {/* Manage modal */}
      <ManageModal
        candidate={selected}
        open={!!selected}
        onClose={() => setSelected(null)}
        onRefreshList={() => fetchCandidates(page, limit, search, status)}
      />
    </div>
  );
}
