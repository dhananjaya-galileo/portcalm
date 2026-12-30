"use client";

import React, { useState, useEffect, useCallback } from "react";
import {
  CheckCircle2,
  ChevronDown,
  ChevronRight,
  Download,
  Eye,
  Loader2,
  RefreshCw,
  Search,
  Stamp,
  User,
  Users,
  X,
  XCircle,
} from "lucide-react";
import toast from "react-hot-toast";

import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { Input } from "@/components/ui/input";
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
  getCandidatesWithEntryVisaEmbassyStamp,
  approveEntryVisaEmbassyStamp,
  rejectEntryVisaEmbassyStamp,
} from "@/api/division-er";
import { viewCandidateFile, downloadCandidateFile } from "@/api/candidates";

type Doc = {
  id: string;
  documentType: string;
  fileName: string;
  fileKey: string;
  isApproved: boolean;
  isRejected: boolean;
  visaImmigrationId: string | null;
  uploadedAt: string;
};

type DependentDoc = Doc & {
  dependent: {
    id: string;
    relationWithCandidate: string | null;
    passportFullName: string | null;
  } | null;
};

type Candidate = {
  id: string;
  employeeId: string | null;
  employeeNo: string | null;
  fullName: string;
  email: string;
  positionAppliedFor: string | null;
  designation: { id: string; title: string } | null;
  divisionCode: string | null;
  subdivisionCode: string | null;
  isExpat: boolean;
  ownDoc: Doc | null;
  dependentDocs: DependentDoc[];
};

const RELATION_LABEL: Record<string, string> = {
  SPOUSE: "Spouse",
  CHILD: "Child",
  DEPENDENT: "Dependent",
};

/** Inline View + Download icon buttons used for both candidate and dependent rows. */
function DocButtons({
  doc,
  onView,
  onDownload,
  viewLoading,
}: {
  doc: Doc;
  onView: (d: Doc) => void;
  onDownload: (d: Doc) => void;
  viewLoading: boolean;
}) {
  return (
    <div className="flex items-center gap-1.5">
      <button
        onClick={() => onView(doc)}
        disabled={viewLoading}
        title="View document"
        className="flex items-center gap-1 px-2 py-1 text-xs rounded border border-blue-200 text-blue-600 hover:bg-blue-50 transition disabled:opacity-50"
      >
        <Eye className="w-3.5 h-3.5" />
        View
      </button>
      <button
        onClick={() => onDownload(doc)}
        title="Download document"
        className="flex items-center gap-1 px-2 py-1 text-xs rounded border border-emerald-200 text-emerald-600 hover:bg-emerald-50 transition"
      >
        <Download className="w-3.5 h-3.5" />
        Download
      </button>
    </div>
  );
}

export default function EntryVisaStampPage() {
  const [candidates, setCandidates] = useState<Candidate[]>([]);
  const [loading, setLoading] = useState(true);
  const [search, setSearch] = useState("");
  const [approvingId, setApprovingId] = useState<string | null>(null);
  const [rejectingId, setRejectingId] = useState<string | null>(null);
  const [expanded, setExpanded] = useState<Set<string>>(new Set());
  const [viewingDoc, setViewingDoc] = useState<{ url: string; fileName: string } | null>(null);
  const [viewLoading, setViewLoading] = useState(false);

  const fetchCandidates = useCallback(async () => {
    setLoading(true);
    try {
      const res = await getCandidatesWithEntryVisaEmbassyStamp();
      setCandidates((res.candidates ?? []) as Candidate[]);
    } catch {
      toast.error("Failed to load candidates");
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    fetchCandidates();
  }, [fetchCandidates]);

  const getLatestUploadDate = (c: Candidate): number => {
    const dates = [
      c.ownDoc?.uploadedAt,
      ...c.dependentDocs.map((d) => d.uploadedAt),
    ]
      .filter(Boolean)
      .map((d) => new Date(d!).getTime());
    return dates.length ? Math.max(...dates) : 0;
  };

  const filtered = candidates
    .filter((c) => {
      const q = search.toLowerCase().trim();
      if (!q) return true;
      return (
        c.fullName.toLowerCase().includes(q) ||
        c.email.toLowerCase().includes(q) ||
        (c.employeeId ?? "").toLowerCase().includes(q) ||
        (c.positionAppliedFor ?? "").toLowerCase().includes(q)
      );
    })
    .sort((a, b) => getLatestUploadDate(b) - getLatestUploadDate(a));

  const toggleExpand = (id: string) =>
    setExpanded((prev) => {
      const next = new Set(prev);
      next.has(id) ? next.delete(id) : next.add(id);
      return next;
    });

  const handleView = async (doc: Doc) => {
    setViewLoading(true);
    try {
      const blob = await viewCandidateFile(doc.fileKey);
      const url = URL.createObjectURL(blob);
      window.open(url, "_blank");
    } catch {
      toast.error("Failed to load document");
    } finally {
      setViewLoading(false);
    }
  };

  const handleDownload = async (doc: Doc) => {
    try {
      const blob = await downloadCandidateFile(doc.fileKey);
      const url = URL.createObjectURL(blob);
      const a = document.createElement("a");
      a.href = url;
      a.download = doc.fileName;
      a.click();
      URL.revokeObjectURL(url);
    } catch {
      toast.error("Failed to download document");
    }
  };

  const handleApprove = async (candidateId: string) => {
    setApprovingId(candidateId);
    try {
      await approveEntryVisaEmbassyStamp(candidateId);
      toast.success("Entry Visa Embassy Stamp approved");
      await fetchCandidates();
    } catch (err: unknown) {
      toast.error(err instanceof Error ? err.message : "Failed to approve document");
    } finally {
      setApprovingId(null);
    }
  };

  const handleReject = async (candidateId: string) => {
    setRejectingId(candidateId);
    try {
      await rejectEntryVisaEmbassyStamp(candidateId);
      toast.success("Entry Visa Embassy Stamp rejected");
      await fetchCandidates();
    } catch (err: unknown) {
      toast.error(err instanceof Error ? err.message : "Failed to reject document");
    } finally {
      setRejectingId(null);
    }
  };

  const allApproved = (c: Candidate) =>
    c.ownDoc?.isApproved === true && c.dependentDocs.every((d) => d.isApproved);

  const allRejected = (c: Candidate) =>
    c.ownDoc?.isRejected === true && c.dependentDocs.every((d) => d.isRejected);

  const formatDate = (d: string) =>
    new Date(d).toLocaleDateString(undefined, { day: "numeric", month: "short", year: "numeric" });

  return (
    <div className="min-h-screen bg-gradient-to-b from-gray-50 to-white px-7 py-6">
      {/* Header */}
      <div className="flex items-center justify-between mb-6">
        <div className="flex items-center gap-3">
          <div className="p-2 bg-blue-100 rounded-xl">
            <Stamp className="w-6 h-6 text-blue-600" />
          </div>
          <div>
            <h1 className="text-2xl font-bold text-gray-900">Entry Visa Embassy Stamp Review</h1>
            <p className="text-sm text-gray-500 mt-0.5">
              View and approve entry visa embassy stamp documents for candidates and their dependents
            </p>
          </div>
        </div>
        <Button variant="outline" size="sm" onClick={fetchCandidates} disabled={loading} className="gap-2">
          <RefreshCw className={`w-4 h-4 ${loading ? "animate-spin" : ""}`} />
          Refresh
        </Button>
      </div>

      {/* Search */}
      <div className="relative mb-5 max-w-sm">
        <Search className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-gray-400" />
        <Input
          placeholder="Search by name, email, ID..."
          value={search}
          onChange={(e) => setSearch(e.target.value)}
          className="pl-9"
        />
        {search && (
          <button
            onClick={() => setSearch("")}
            className="absolute right-3 top-1/2 -translate-y-1/2 text-gray-400 hover:text-gray-600"
          >
            <X className="w-4 h-4" />
          </button>
        )}
      </div>

      {/* Table */}
      <div className="bg-white rounded-2xl border border-gray-200 shadow-sm overflow-hidden">
        {loading ? (
          <div className="flex items-center justify-center py-20 gap-2 text-gray-500">
            <Loader2 className="w-5 h-5 animate-spin" />
            <span>Loading...</span>
          </div>
        ) : filtered.length === 0 ? (
          <div className="flex flex-col items-center justify-center py-20 gap-3 text-gray-400">
            <Users className="w-10 h-10" />
            <p className="text-sm">No candidates found with entry visa stamp uploads.</p>
          </div>
        ) : (
          <Table>
            <TableHeader>
              <TableRow className="bg-gray-50">
                {/* expand chevron column */}
                <TableHead className="w-10" />
                <TableHead>Name</TableHead>
                <TableHead>Designation</TableHead>
                <TableHead>Division / LOB</TableHead>
                <TableHead>Document Status</TableHead>
                <TableHead>Actions</TableHead>
                <TableHead className="text-right">Actions</TableHead>
              </TableRow>
            </TableHeader>

            <TableBody>
              {filtered.map((c) => {
                const isOpen = expanded.has(c.id);
                const hasDependents = c.dependentDocs.length > 0;

                return (
                  <React.Fragment key={c.id}>
                    {/* ─── Candidate row ─── */}
                    <TableRow className="hover:bg-gray-50 border-b">
                      {/* expand toggle */}
                      <TableCell className="pr-0 pl-3">
                        {hasDependents ? (
                          <button
                            onClick={() => toggleExpand(c.id)}
                            className="p-1 rounded hover:bg-gray-200 text-gray-500 transition"
                            title={isOpen ? "Collapse dependents" : "Show dependents"}
                          >
                            {isOpen
                              ? <ChevronDown className="w-4 h-4" />
                              : <ChevronRight className="w-4 h-4" />}
                          </button>
                        ) : null}
                      </TableCell>

                      {/* candidate name + email */}
                      <TableCell>
                        <div className="flex items-center gap-2">
                          <div className="w-8 h-8 rounded-full bg-blue-100 flex items-center justify-center shrink-0">
                            <User className="w-4 h-4 text-blue-600" />
                          </div>
                          <div>
                            <p className="font-semibold text-gray-900 text-sm leading-tight">
                              {c.fullName}
                            </p>
                            <p className="text-xs text-gray-500">{c.email}</p>
                            {hasDependents && (
                              <button
                                onClick={() => toggleExpand(c.id)}
                                className="text-xs text-blue-500 hover:underline"
                              >
                                {c.dependentDocs.length} dependent{c.dependentDocs.length > 1 ? "s" : ""}
                              </button>
                            )}
                          </div>
                        </div>
                      </TableCell>

                      {/* designation */}
                      <TableCell className="text-sm text-gray-700">
                        {c.designation?.title ?? c.positionAppliedFor ?? "—"}
                      </TableCell>

                      {/* division / lob */}
                      <TableCell className="text-sm text-gray-700">
                        <p>{c.divisionCode ?? "—"}</p>
                        {c.subdivisionCode && (
                          <p className="text-xs text-gray-400">{c.subdivisionCode}</p>
                        )}
                      </TableCell>

                      {/* own document status */}
                      <TableCell>
                        {c.ownDoc ? (
                          <div className="flex flex-col gap-1">
                            <Badge
                              className={`text-xs w-fit ${
                                c.ownDoc.isApproved
                                  ? "bg-emerald-100 text-emerald-700 border-emerald-200"
                                  : c.ownDoc.isRejected
                                  ? "bg-red-100 text-red-700 border-red-200"
                                  : "bg-amber-100 text-amber-700 border-amber-200"
                              }`}
                            >
                              {c.ownDoc.isApproved ? "Approved" : c.ownDoc.isRejected ? "Rejected" : "Pending"}
                            </Badge>
                            <span className="text-xs text-gray-400">{formatDate(c.ownDoc.uploadedAt)}</span>
                          </div>
                        ) : (
                          <span className="text-xs text-gray-400">—</span>
                        )}
                      </TableCell>

                      {/* view + download */}
                      <TableCell>
                        {c.ownDoc && (
                          <DocButtons
                            doc={c.ownDoc}
                            onView={handleView}
                            onDownload={handleDownload}
                            viewLoading={viewLoading}
                          />
                        )}
                      </TableCell>

                      {/* approve / reject buttons */}
                      <TableCell className="text-right">
                        {allApproved(c) ? (
                          <Badge className="bg-emerald-100 text-emerald-700 border-emerald-200 gap-1">
                            <CheckCircle2 className="w-3 h-3" /> All Approved
                          </Badge>
                        ) : allRejected(c) ? (
                          <Badge className="bg-red-100 text-red-700 border-red-200 gap-1">
                            <XCircle className="w-3 h-3" /> All Rejected
                          </Badge>
                        ) : (
                          <div className="flex items-center justify-end gap-2">
                            <Button
                              size="sm"
                              onClick={() => handleApprove(c.id)}
                              disabled={approvingId === c.id || rejectingId === c.id}
                              className="gap-1.5 bg-emerald-600 hover:bg-emerald-700 text-white"
                            >
                              {approvingId === c.id
                                ? <Loader2 className="w-3.5 h-3.5 animate-spin" />
                                : <CheckCircle2 className="w-3.5 h-3.5" />}
                              Approve All
                            </Button>
                            <Button
                              size="sm"
                              onClick={() => handleReject(c.id)}
                              disabled={rejectingId === c.id || approvingId === c.id}
                              className="gap-1.5 bg-red-600 hover:bg-red-700 text-white"
                            >
                              {rejectingId === c.id
                                ? <Loader2 className="w-3.5 h-3.5 animate-spin" />
                                : <XCircle className="w-3.5 h-3.5" />}
                              Reject All
                            </Button>
                          </div>
                        )}
                      </TableCell>
                    </TableRow>

                    {/* ─── Dependent sub-rows (shown when expanded) ─── */}
                    {isOpen &&
                      c.dependentDocs.map((dep, idx) => {
                        const relation = dep.dependent?.relationWithCandidate ?? "DEPENDENT";
                        const label = RELATION_LABEL[relation] ?? relation;
                        const name = dep.dependent?.passportFullName ?? label;
                        const isLast = idx === c.dependentDocs.length - 1;

                        return (
                          <TableRow
                            key={dep.id}
                            className={`bg-slate-50 ${isLast ? "border-b-2 border-b-gray-200" : ""}`}
                          >
                            {/* left blue accent bar */}
                            <TableCell className="p-0">
                              <div className="h-full w-1 bg-blue-400 ml-3 rounded-full" />
                            </TableCell>

                            {/* dependent name + relation badge */}
                            <TableCell>
                              <div className="flex items-center gap-2 pl-8">
                                <div className="w-7 h-7 rounded-full bg-violet-100 flex items-center justify-center shrink-0">
                                  <User className="w-3.5 h-3.5 text-violet-600" />
                                </div>
                                <div>
                                  <p className="text-sm font-medium text-gray-800 leading-tight">
                                    {name}
                                  </p>
                                  <Badge
                                    variant="outline"
                                    className="text-xs mt-0.5 text-violet-600 border-violet-300"
                                  >
                                    {label}
                                  </Badge>
                                </div>
                              </div>
                            </TableCell>

                            {/* designation – empty for dependent */}
                            <TableCell />

                            {/* division – empty for dependent */}
                            <TableCell />

                            {/* dependent document status */}
                            <TableCell>
                              <div className="flex flex-col gap-1">
                                <Badge
                                  className={`text-xs w-fit ${
                                    dep.isApproved
                                      ? "bg-emerald-100 text-emerald-700 border-emerald-200"
                                      : dep.isRejected
                                      ? "bg-red-100 text-red-700 border-red-200"
                                      : "bg-amber-100 text-amber-700 border-amber-200"
                                  }`}
                                >
                                  {dep.isApproved ? "Approved" : dep.isRejected ? "Rejected" : "Pending"}
                                </Badge>
                                <span className="text-xs text-gray-400">{formatDate(dep.uploadedAt)}</span>
                              </div>
                            </TableCell>

                            {/* dependent view + download */}
                            <TableCell>
                              <DocButtons
                                doc={dep}
                                onView={handleView}
                                onDownload={handleDownload}
                                viewLoading={viewLoading}
                              />
                            </TableCell>

                            {/* approve column – empty (parent Approve All handles it) */}
                            <TableCell />
                          </TableRow>
                        );
                      })}
                  </React.Fragment>
                );
              })}
            </TableBody>
          </Table>
        )}
      </div>

      {/* Document viewer dialog */}
      <Dialog open={!!viewingDoc} onOpenChange={() => setViewingDoc(null)}>
        <DialogContent className="max-w-4xl h-[85vh] flex flex-col p-0 gap-0">
          <DialogHeader className="px-5 pt-5 pb-3 border-b">
            <DialogTitle className="text-base truncate">
              {viewingDoc?.fileName ?? "Document"}
            </DialogTitle>
          </DialogHeader>
          <div className="flex-1 overflow-hidden">
            {viewingDoc && (
              <iframe
                src={viewingDoc.url}
                className="w-full h-full border-0"
                title={viewingDoc.fileName}
              />
            )}
          </div>
        </DialogContent>
      </Dialog>
    </div>
  );
}
