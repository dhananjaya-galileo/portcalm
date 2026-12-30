"use client";

import { useEffect, useState, useMemo, useRef } from "react";
import { Card } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Badge } from "@/components/ui/badge";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import {
  Dialog,
  DialogContent,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Loader2, FileText, Search, Eye, CheckCircle2, ThumbsUp, AlertTriangle, Upload, RefreshCw, XCircle } from "lucide-react";
import toast from "react-hot-toast";
import { getAllApproverRoleRequests, approveOfficialLetter, rejectOfficialLetterAtApproval } from "@/api/executives/officialLetter";
import { RejectReasonDialog } from "@/components/modules/shared/RejectReasonDialog";
import { OfficialLetterRequest } from "@/api/employee/officialLetter";
import { listUserDocuments, uploadUserSign, updateUserDocument, getUserDocumentViewUrl } from "@/api/user-documents";
import { viewFileByKey } from "@/utils/view-file";

export default function ExecutiveOfficialLettersPage() {
  const [allRequests, setAllRequests] = useState<OfficialLetterRequest[]>([]);
  const [loading, setLoading] = useState(true);
  const [processing, setProcessing] = useState<string | null>(null);
  const [viewingId, setViewingId] = useState<string | null>(null);
  const [searchTerm, setSearchTerm] = useState("");
  const [confirmId, setConfirmId] = useState<string | null>(null);
  const [rejectId, setRejectId] = useState<string | null>(null);
  const [rejecting, setRejecting] = useState(false);
  const [signatureUrl, setSignatureUrl] = useState<string | null>(null);
  const [signatureLoading, setSignatureLoading] = useState(false);
  const [signDocumentId, setSignDocumentId] = useState<string | null>(null);
  const [uploadingSign, setUploadingSign] = useState(false);
  const signInputRef = useRef<HTMLInputElement>(null);

  const load = async () => {
    try {
      setLoading(true);
      const res = await getAllApproverRoleRequests();
      if (res?.success) setAllRequests(res.data);
    } catch {
      toast.error("Failed to load official letters");
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    load();
  }, []);

  useEffect(() => {
    if (!confirmId) {
      setSignatureUrl(null);
      setSignDocumentId(null);
      return;
    }
    setSignatureLoading(true);
    listUserDocuments()
      .then(async (res: any) => {
        const docs: any[] = Array.isArray(res?.data) ? res.data : Array.isArray(res) ? res : [];
        const sign = docs.find((d: any) => d.fileKey?.includes("sign") || d.fileUrl);
        setSignDocumentId(sign?.id ?? null);
        const urlFromList = sign?.fileUrl ?? sign?.signedUrl ?? sign?.url;
        if (urlFromList) {
          setSignatureUrl(urlFromList);
        } else if (sign?.id) {
          try {
            const url = await getUserDocumentViewUrl(sign.id);
            setSignatureUrl(url);
          } catch {
            setSignatureUrl(null);
          }
        } else {
          setSignatureUrl(null);
        }
      })
      .catch(() => { setSignatureUrl(null); setSignDocumentId(null); })
      .finally(() => setSignatureLoading(false));
  }, [confirmId]);

  const handleSignUpload = async (file: File) => {
    setUploadingSign(true);
    try {
      let res: any;
      if (signDocumentId) {
        res = await updateUserDocument(signDocumentId, file);
      } else {
        res = await uploadUserSign(file);
      }
      const doc = res?.data ?? res;
      setSignatureUrl(doc?.fileUrl ?? URL.createObjectURL(file));
      setSignDocumentId(doc?.id ?? signDocumentId);
      toast.success("Signature uploaded");
    } catch (e: any) {
      toast.error(e?.message || "Failed to upload signature");
    } finally {
      setUploadingSign(false);
    }
  };

  const filtered = useMemo(() => {
    const term = searchTerm.toLowerCase();
    return allRequests.filter(
      (r) =>
        !term ||
        (r as any).employee?.fullName?.toLowerCase().includes(term) ||
        (r as any).employee?.employeeId?.toLowerCase().includes(term) ||
        r.letterType?.name?.toLowerCase().includes(term),
    );
  }, [allRequests, searchTerm]);

  const pending = filtered.filter((r) => r.status === "PENDING_APPROVAL");
  const approved = filtered.filter((r) => r.status === "COMPLETED" && r.approvedBy);

  const handleApprove = async () => {
    if (!confirmId) return;
    setProcessing(confirmId);
    try {
      const res = await approveOfficialLetter(confirmId);
      if (res?.success) {
        toast.success("Letter approved and sent to employee");
        setConfirmId(null);
        await load();
      } else {
        toast.error((res as any)?.message || "Failed to approve");
      }
    } catch {
      toast.error("An error occurred");
    } finally {
      setProcessing(null);
    }
  };

  const handleReject = async (reason: string) => {
    if (!rejectId) return;
    setRejecting(true);
    try {
      const res = await rejectOfficialLetterAtApproval(rejectId, reason);
      if (res?.success) {
        toast.success("Letter rejected and the initiator has been notified");
        setRejectId(null);
        await load();
      } else {
        toast.error((res as any)?.message || "Failed to reject");
      }
    } catch (e: any) {
      toast.error(e?.message || "An error occurred");
    } finally {
      setRejecting(false);
    }
  };

  const handleView = async (r: OfficialLetterRequest) => {
    if (!r.fileKey) return;
    setViewingId(r.id);
    try {
      await viewFileByKey(r.fileKey);
    } catch {
      toast.error("Failed to view document");
    } finally {
      setViewingId(null);
    }
  };

  if (loading) {
    return (
      <div className="flex items-center justify-center min-h-[400px]">
        <Loader2 className="h-8 w-8 animate-spin text-slate-400" />
      </div>
    );
  }

  const LetterTable = ({ data, showApprove }: { data: OfficialLetterRequest[]; showApprove: boolean }) => (
    <Table>
      <TableHeader className="bg-slate-50/50">
        <TableRow className="border-b border-slate-100/50">
          <TableHead className="font-bold text-slate-500 uppercase text-[10px] tracking-widest py-4">Employee</TableHead>
          <TableHead className="font-bold text-slate-500 uppercase text-[10px] tracking-widest py-4">Letter Type</TableHead>
          <TableHead className="font-bold text-slate-500 uppercase text-[10px] tracking-widest py-4">Requested</TableHead>
          <TableHead className="font-bold text-slate-500 uppercase text-[10px] tracking-widest py-4">Pending At</TableHead>
          <TableHead className="font-bold text-slate-500 uppercase text-[10px] tracking-widest py-4 text-center">Status</TableHead>
          <TableHead className="text-right font-bold text-slate-500 uppercase text-[10px] tracking-widest py-4 px-6">Actions</TableHead>
        </TableRow>
      </TableHeader>
      <TableBody>
        {data.length === 0 ? (
          <TableRow>
            <TableCell colSpan={6} className="h-60 text-center">
              <div className="flex flex-col items-center justify-center text-slate-300">
                <CheckCircle2 className="h-12 w-12 mb-3 opacity-20" />
                <p className="text-sm font-medium">No letters found.</p>
              </div>
            </TableCell>
          </TableRow>
        ) : (
          data.map((r) => (
            <TableRow key={r.id} className="hover:bg-slate-50/30 transition-colors group">
              <TableCell>
                <div className="flex items-center gap-3 py-1">
                  <div className="h-9 w-9 rounded-full bg-indigo-50 flex items-center justify-center text-indigo-600 font-bold shrink-0 border border-indigo-100">
                    {(r as any).employee?.fullName?.charAt(0)}
                  </div>
                  <div className="flex flex-col">
                    <span className="text-sm text-slate-900 font-bold truncate max-w-[180px]">
                      {(r as any).employee?.fullName}
                    </span>
                    <span className="text-[10px] font-medium text-slate-400 uppercase tracking-tight">
                      {(r as any).employee?.employeeNo ?? (r as any).employee?.employeeId}
                    </span>
                  </div>
                </div>
              </TableCell>
              <TableCell className="text-sm text-slate-700 font-semibold">{r.letterType?.name}</TableCell>
              <TableCell className="text-sm text-slate-500">
                {new Date(r.createdAt).toLocaleDateString(undefined, { dateStyle: "medium" })}
              </TableCell>
              <TableCell className="text-sm text-slate-500">
                {formatApproverRole(r.letterType?.approverRole)}
              </TableCell>
              <TableCell className="text-center">
                <Badge
                  variant="outline"
                  className={`text-[10px] font-bold uppercase tracking-tighter px-3 py-1 rounded-full border-0 ${
                    r.status === "COMPLETED"
                      ? "bg-emerald-50 text-emerald-700"
                      : "bg-amber-50 text-amber-700"
                  }`}
                >
                  {r.status === "COMPLETED" ? "Approved" : "Pending Approval"}
                </Badge>
              </TableCell>
              <TableCell className="text-right px-6">
                <div className="flex justify-end gap-2">
                  {r.fileKey && (
                    <Button
                      variant="outline"
                      size="sm"
                      className="h-9 px-4 gap-2 text-indigo-600 border-indigo-100 bg-indigo-50/30 font-bold text-xs rounded-xl hover:bg-indigo-100/50"
                      onClick={() => handleView(r)}
                      disabled={viewingId === r.id}
                    >
                      {viewingId === r.id ? (
                        <Loader2 className="h-4 w-4 animate-spin" />
                      ) : (
                        <Eye className="h-4 w-4" />
                      )}
                      View
                    </Button>
                  )}
                  {showApprove && (
                    <Button
                      variant="outline"
                      size="sm"
                      className="h-9 px-4 gap-2 text-rose-600 border-rose-100 bg-rose-50/30 font-bold text-xs rounded-xl hover:bg-rose-100/50"
                      onClick={() => setRejectId(r.id)}
                    >
                      <XCircle className="h-4 w-4" />
                      Reject
                    </Button>
                  )}
                  {showApprove && (
                    <Button
                      size="sm"
                      className="h-9 px-4 gap-2 bg-indigo-600 hover:bg-indigo-700 font-bold text-xs rounded-xl shadow-lg shadow-indigo-100"
                      onClick={() => setConfirmId(r.id)}
                    >
                      <ThumbsUp className="h-4 w-4" />
                      Approve
                    </Button>
                  )}
                </div>
              </TableCell>
            </TableRow>
          ))
        )}
      </TableBody>
    </Table>
  );

  const selectedRequest = allRequests.find((r) => r.id === confirmId);

  const formatApproverRole = (role?: string | null) => {
    if (!role) return "";
    return role
      .split("_")
      .map((w) => w.charAt(0) + w.slice(1).toLowerCase())
      .join(" ");
  };

  return (
    <div className="p-4 md:p-6 max-w-7xl mx-auto space-y-6">
      <div className="mb-6 flex flex-col md:flex-row md:items-end md:justify-between gap-4">
        <div>
          <h1 className="text-3xl font-bold text-gray-900">Official Letters</h1>
          <p className="text-gray-600 mt-2 text-sm">
            Review and approve official letters generated by HR Ops.
          </p>
        </div>
        <div className="relative w-full md:w-[320px] group">
          <Search className="absolute left-4 top-1/2 -translate-y-1/2 h-4 w-4 text-slate-300 group-focus-within:text-indigo-500 transition-colors" />
          <Input
            placeholder="Search by employee, letter type..."
            className="pl-11 pr-4 h-11 text-xs border-slate-200 bg-white rounded-2xl focus-visible:ring-offset-0 focus-visible:ring-2 focus-visible:ring-indigo-500/20 shadow-sm font-medium"
            value={searchTerm}
            onChange={(e) => setSearchTerm(e.target.value)}
          />
        </div>
      </div>

      <Card className="border-0 shadow-2xl shadow-slate-200/50 rounded-3xl overflow-hidden bg-white">
        <Tabs defaultValue="pending" className="w-full">
          <div className="px-6 py-4 bg-white border-b border-slate-100/50">
            <div className="flex bg-slate-100/50 p-1 rounded-2xl border border-slate-200/50 w-fit">
              <TabsList className="bg-transparent h-auto p-0 gap-1 flex">
                <TabsTrigger
                  value="pending"
                  className="px-6 py-2 rounded-xl data-[state=active]:bg-white data-[state=active]:text-indigo-600 border border-transparent data-[state=active]:border-slate-200/60 text-[10px] font-black uppercase tracking-widest transition-all duration-300 h-10"
                >
                  <div className="flex items-center gap-2">
                    <span>Pending Approval</span>
                    {pending.length > 0 && (
                      <span className="flex items-center justify-center min-w-5 h-5 px-1.5 rounded-lg bg-indigo-50 text-indigo-600 text-[9px] font-black">
                        {pending.length}
                      </span>
                    )}
                  </div>
                </TabsTrigger>
                <TabsTrigger
                  value="approved"
                  className="px-6 py-2 rounded-xl data-[state=active]:bg-white data-[state=active]:text-emerald-600 border border-transparent data-[state=active]:border-slate-200/60 text-[10px] font-black uppercase tracking-widest transition-all duration-300 h-10"
                >
                  <div className="flex items-center gap-2">
                    <span>Approved</span>
                    {approved.length > 0 && (
                      <span className="flex items-center justify-center min-w-5 h-5 px-1.5 rounded-lg bg-emerald-50 text-emerald-600 text-[9px] font-black">
                        {approved.length}
                      </span>
                    )}
                  </div>
                </TabsTrigger>
              </TabsList>
            </div>
          </div>

          <TabsContent value="pending" className="m-0 outline-none">
            <LetterTable data={pending} showApprove />
          </TabsContent>
          <TabsContent value="approved" className="m-0 outline-none">
            <LetterTable data={approved} showApprove={false} />
          </TabsContent>
        </Tabs>
      </Card>

      <RejectReasonDialog
        open={!!rejectId}
        onOpenChange={(open) => { if (!open) setRejectId(null); }}
        submitting={rejecting}
        title="Reject Letter"
        subjectLabel={`${allRequests.find((r) => r.id === rejectId)?.letterType?.name ?? "Letter"} for ${(allRequests.find((r) => r.id === rejectId) as any)?.employee?.fullName ?? "the employee"}. The request is closed and the person who raised it sees your reason.`}
        onSubmit={handleReject}
      />

      <Dialog open={!!confirmId} onOpenChange={(open) => { if (!open) setConfirmId(null); }}>
        <DialogContent className="max-w-md bg-white rounded-3xl shadow-2xl border-0 p-0 overflow-hidden">
          <div className="p-6 space-y-5">
            <DialogHeader>
              <DialogTitle className="flex items-center gap-2 text-xl font-bold text-gray-900">
                <FileText className="h-6 w-6 text-indigo-600" />
                Approve Letter
              </DialogTitle>
            </DialogHeader>
            <p className="text-sm text-gray-600 leading-relaxed">
              You are approving the{" "}
              <strong>{selectedRequest?.letterType?.name}</strong> for{" "}
              <strong>{(selectedRequest as any)?.employee?.fullName}</strong>. Your signature will be
              embedded into the document before the employee is notified.
            </p>

            {/* Signature section */}
            <div className="rounded-2xl border border-slate-100 bg-slate-50/60 p-4 space-y-3">
              <div className="flex items-center justify-between">
                <p className="text-[11px] font-bold uppercase tracking-widest text-slate-400">Your Signature</p>
                {!signatureLoading && (
                  <button
                    type="button"
                    onClick={() => signInputRef.current?.click()}
                    disabled={uploadingSign}
                    className="flex items-center gap-1.5 text-[11px] font-bold text-indigo-600 hover:text-indigo-800 disabled:opacity-50 transition-colors"
                  >
                    {uploadingSign ? (
                      <Loader2 className="h-3 w-3 animate-spin" />
                    ) : signatureUrl ? (
                      <RefreshCw className="h-3 w-3" />
                    ) : (
                      <Upload className="h-3 w-3" />
                    )}
                    {signatureUrl ? "Replace" : "Upload"}
                  </button>
                )}
              </div>

              <input
                ref={signInputRef}
                type="file"
                accept="image/png,image/jpeg,image/jpg"
                className="hidden"
                onChange={(e) => {
                  const file = e.target.files?.[0];
                  if (file) handleSignUpload(file);
                  e.target.value = "";
                }}
              />

              {signatureLoading || uploadingSign ? (
                <div className="flex items-center justify-center h-16">
                  <Loader2 className="h-5 w-5 animate-spin text-slate-300" />
                </div>
              ) : signatureUrl ? (
                <img
                  src={signatureUrl}
                  alt="Your signature"
                  className="h-16 object-contain"
                />
              ) : (
                <div className="space-y-3">
                  <div className="flex items-center gap-2 text-amber-600 text-xs font-semibold">
                    <AlertTriangle className="h-4 w-4 shrink-0" />
                    No signature found. Upload your signature to proceed.
                  </div>
                  <button
                    type="button"
                    onClick={() => signInputRef.current?.click()}
                    className="w-full border-2 border-dashed border-indigo-200 rounded-xl py-4 text-xs font-bold text-indigo-500 hover:border-indigo-400 hover:bg-indigo-50/40 transition-colors flex items-center justify-center gap-2"
                  >
                    <Upload className="h-4 w-4" />
                    Click to upload signature (PNG / JPG)
                  </button>
                </div>
              )}
            </div>

            <DialogFooter className="gap-3 pt-4 border-t border-slate-50 flex flex-col sm:flex-row">
              <Button
                variant="ghost"
                onClick={() => setConfirmId(null)}
                className="flex-1 rounded-2xl h-12 font-bold text-slate-500"
              >
                Cancel
              </Button>
              <Button
                onClick={handleApprove}
                disabled={processing === confirmId || signatureLoading || !signatureUrl}
                className="flex-1 rounded-2xl h-12 bg-indigo-600 hover:bg-indigo-700 text-white font-bold gap-2 shadow-lg shadow-indigo-100 disabled:opacity-50"
              >
                {processing === confirmId ? (
                  <Loader2 className="h-4 w-4 animate-spin" />
                ) : (
                  <ThumbsUp className="h-4 w-4" />
                )}
                Confirm Approval
              </Button>
            </DialogFooter>
          </div>
        </DialogContent>
      </Dialog>
    </div>
  );
}
