"use client";

import { useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import {
  FileText,
  Loader2,
  CheckCircle2,
  ClipboardList,
  User,
  ExternalLink,
  Plus,
  Search,
  Eye,
  Download,
  XCircle,
} from "lucide-react";
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
  DialogDescription,
  DialogFooter,
} from "@/components/ui/dialog";
import toast from "react-hot-toast";
import {
  getAllOfficialLetterRequests,
  raiseRequestForEmployee,
  getActiveLetterTypesForDivisionHead,
} from "@/api/division-head/officialLetter";
import { LetterCancelApprovals } from "@/components/modules/division-head/LetterCancelApprovals";
import { CancelLetterButton, CancellationPendingBadge, CancelledInfo } from "@/components/modules/shared/OfficialLetterCancel";
import { OfficialLetterRequest, OfficialLetterStatus, OfficialLetterType } from "@/api/employee/officialLetter";
import { getEmployeeMasterDataList } from "@/api/employee";

const BASE_URL = process.env.NEXT_PUBLIC_API_URL;

async function fetchFileBlob(endpoint: string): Promise<Blob> {
  const response = await fetch(`${BASE_URL}${endpoint}`, {
    method: "GET",
    credentials: "include",
  });
  if (!response.ok) throw new Error(`Failed to fetch file: ${response.statusText}`);
  return response.blob();
}

function StatusBadge({ status }: { status: OfficialLetterStatus }) {
  if (status === "COMPLETED") {
    return (
      <span className="inline-flex items-center gap-1 rounded-full bg-emerald-50 px-2.5 py-0.5 text-xs font-medium text-emerald-700">
        <CheckCircle2 className="h-3 w-3" />
        Completed
      </span>
    );
  }
  if (status === "CANCELLED") {
    return (
      <span className="inline-flex items-center gap-1 rounded-full bg-slate-100 px-2.5 py-0.5 text-xs font-medium text-slate-600">
        <XCircle className="h-3 w-3" />
        Cancelled
      </span>
    );
  }
  if (status === "REJECTED") {
    return (
      <span className="inline-flex items-center gap-1 rounded-full bg-rose-50 px-2.5 py-0.5 text-xs font-medium text-rose-700">
        <XCircle className="h-3 w-3" />
        Rejected
      </span>
    );
  }
  return (
    <span className="inline-flex items-center gap-1 rounded-full bg-blue-50 px-2.5 py-0.5 text-xs font-medium text-blue-700">
      <ClipboardList className="h-3 w-3" />
      Awaiting HR Ops
    </span>
  );
}

export default function DivisionHeadOfficialLettersPage() {
  const router = useRouter();
  const [requests, setRequests] = useState<OfficialLetterRequest[]>([]);
  const [loading, setLoading] = useState(true);
  const [downloadingId, setDownloadingId] = useState<string | null>(null);
  const [viewingId, setViewingId] = useState<string | null>(null);

  // Raise for employee
  const [raiseOpen, setRaiseOpen] = useState(false);
  const [letterTypes, setLetterTypes] = useState<OfficialLetterType[]>([]);
  const [employeeSearch, setEmployeeSearch] = useState("");
  const [employeeResults, setEmployeeResults] = useState<any[]>([]);
  const [selectedEmployee, setSelectedEmployee] = useState<any | null>(null);
  const [selectedLetterTypeId, setSelectedLetterTypeId] = useState("");
  const [raiseReason, setRaiseReason] = useState("");
  const [raising, setRaising] = useState(false);
  const [searching, setSearching] = useState(false);

  const handleView = async (req: OfficialLetterRequest) => {
    if (!req.fileKey) return;
    setViewingId(req.id);
    try {
      const blob = await fetchFileBlob(`/file/view?key=${encodeURIComponent(req.fileKey)}`);
      const url = URL.createObjectURL(blob);
      window.open(url, "_blank");
      setTimeout(() => URL.revokeObjectURL(url), 10000);
    } catch {
      toast.error("Failed to view letter");
    } finally {
      setViewingId(null);
    }
  };

  const handleDownload = async (req: OfficialLetterRequest) => {
    if (!req.fileKey) return;
    setDownloadingId(req.id);
    try {
      const blob = await fetchFileBlob(`/file/download?key=${encodeURIComponent(req.fileKey)}`);
      const url = URL.createObjectURL(blob);
      const a = document.createElement("a");
      a.href = url;
      let downloadName = req.fileName || "official-letter";
      if (blob.type === "application/pdf" && downloadName.toLowerCase().endsWith(".docx")) {
        downloadName = downloadName.slice(0, -5) + ".pdf";
      }
      a.download = downloadName;
      document.body.appendChild(a);
      a.click();
      document.body.removeChild(a);
      setTimeout(() => URL.revokeObjectURL(url), 10000);
      toast.success("Download started");
    } catch {
      toast.error("Failed to download letter");
    } finally {
      setDownloadingId(null);
    }
  };

  const loadRequests = () => {
    setLoading(true);
    getAllOfficialLetterRequests()
      .then((res) => setRequests(res.data ?? []))
      .catch(() => toast.error("Failed to load requests"))
      .finally(() => setLoading(false));
  };

  useEffect(() => {
    loadRequests();
    getActiveLetterTypesForDivisionHead()
      .then((res) => setLetterTypes(res.data ?? []))
      .catch(() => {});
  }, []);

  useEffect(() => {
    if (!employeeSearch.trim()) {
      setEmployeeResults([]);
      return;
    }
    const timeout = setTimeout(async () => {
      setSearching(true);
      try {
        const res = await getEmployeeMasterDataList({ search: employeeSearch });
        setEmployeeResults((res as any).data?.employees?.slice(0, 8) ?? []);
      } catch {
        setEmployeeResults([]);
      } finally {
        setSearching(false);
      }
    }, 350);
    return () => clearTimeout(timeout);
  }, [employeeSearch]);

  const handleRaiseForEmployee = async () => {
    if (!selectedEmployee || !selectedLetterTypeId) return;
    setRaising(true);
    try {
      await raiseRequestForEmployee({
        employeeId: selectedEmployee.id,
        letterTypeId: selectedLetterTypeId,
        reason: raiseReason || undefined,
      });
      toast.success(`Request raised for ${selectedEmployee.fullName} — HR Ops notified`);
      setRaiseOpen(false);
      setSelectedEmployee(null);
      setEmployeeSearch("");
      setSelectedLetterTypeId("");
      setRaiseReason("");
      loadRequests();
    } catch (error) {
      toast.error((error as Error).message || "Failed to raise request");
    } finally {
      setRaising(false);
    }
  };

  return (
    <div className="max-w-4xl space-y-6">
      <div className="flex items-start justify-between gap-4 flex-wrap">
        <div>
          <h1 className="text-2xl font-bold text-slate-900">Official Letter Requests</h1>
          <p className="text-sm text-slate-500 mt-1">
            View all letter requests from your division. HR Ops generates the letters directly.
          </p>
        </div>
        <button
          onClick={() => setRaiseOpen(true)}
          className="flex items-center gap-2 px-4 py-2 bg-gray-900 text-white rounded-lg hover:bg-gray-800 text-sm font-medium"
        >
          <Plus className="h-4 w-4" />
          Raise Request for Employee
        </button>
      </div>

      {/* Raise for Employee Dialog */}
      <Dialog open={raiseOpen} onOpenChange={setRaiseOpen}>
        <DialogContent className="max-w-md">
          <DialogHeader>
            <DialogTitle>Raise Letter Request for Employee</DialogTitle>
            <DialogDescription>
              Search for an employee, select the letter type, and submit the request on their behalf.
            </DialogDescription>
          </DialogHeader>
          <div className="space-y-4 py-2">
            <div className="space-y-1.5">
              <label className="text-sm font-medium text-slate-700">Employee</label>
              {selectedEmployee ? (
                <div className="flex items-center justify-between rounded-md border border-slate-200 bg-slate-50 px-3 py-2">
                  <div>
                    <p className="text-sm font-medium text-slate-900">{selectedEmployee.fullName}</p>
                    <p className="text-xs text-slate-500">{selectedEmployee.employeeNo ?? selectedEmployee.employeeId}</p>
                  </div>
                  <button
                    onClick={() => { setSelectedEmployee(null); setEmployeeSearch(""); }}
                    className="text-xs text-slate-400 hover:text-slate-700"
                  >
                    Change
                  </button>
                </div>
              ) : (
                <div className="relative">
                  <Search className="absolute left-2.5 top-2.5 h-4 w-4 text-slate-400" />
                  <input
                    type="text"
                    value={employeeSearch}
                    onChange={(e) => setEmployeeSearch(e.target.value)}
                    placeholder="Search by name or employee number…"
                    className="w-full rounded-md border border-slate-200 bg-white pl-8 pr-3 py-2 text-sm text-slate-900 placeholder:text-slate-400 focus:outline-none focus:ring-2 focus:ring-slate-400"
                  />
                  {(searching || employeeResults.length > 0) && (
                    <div className="absolute z-10 mt-1 w-full rounded-md border border-slate-200 bg-white shadow-lg max-h-48 overflow-y-auto">
                      {searching ? (
                        <div className="flex items-center gap-2 px-3 py-2 text-sm text-slate-500">
                          <Loader2 className="h-3 w-3 animate-spin" /> Searching…
                        </div>
                      ) : employeeResults.length === 0 ? (
                        <p className="px-3 py-2 text-sm text-slate-400">No employees found</p>
                      ) : (
                        employeeResults.map((emp: any) => (
                          <button
                            key={emp.id}
                            onClick={() => { setSelectedEmployee(emp); setEmployeeSearch(""); setEmployeeResults([]); }}
                            className="w-full text-left px-3 py-2 hover:bg-slate-50 border-b border-slate-100 last:border-0"
                          >
                            <p className="text-sm font-medium text-slate-900">{emp.fullName}</p>
                            <p className="text-xs text-slate-500">{emp.employeeNo ?? emp.employeeId}</p>
                          </button>
                        ))
                      )}
                    </div>
                  )}
                </div>
              )}
            </div>
            <div className="space-y-1.5">
              <label className="text-sm font-medium text-slate-700">Letter Type</label>
              <select
                value={selectedLetterTypeId}
                onChange={(e) => setSelectedLetterTypeId(e.target.value)}
                className="w-full rounded-md border border-slate-200 bg-white px-3 py-2 text-sm text-slate-900 focus:outline-none focus:ring-2 focus:ring-slate-400"
              >
                <option value="">Select letter type…</option>
                {letterTypes.map((t) => (
                  <option key={t.id} value={t.id}>{t.name}</option>
                ))}
              </select>
            </div>
            <div className="space-y-1.5">
              <label className="text-sm font-medium text-slate-700">Reason (optional)</label>
              <textarea
                value={raiseReason}
                onChange={(e) => setRaiseReason(e.target.value)}
                rows={2}
                placeholder="Add context or purpose…"
                className="w-full rounded-md border border-slate-200 bg-white px-3 py-2 text-sm text-slate-900 placeholder:text-slate-400 focus:outline-none focus:ring-2 focus:ring-slate-400 resize-none"
              />
            </div>
          </div>
          <DialogFooter>
            <button
              onClick={() => setRaiseOpen(false)}
              className="px-4 py-2 rounded-lg border border-slate-200 text-sm font-medium text-slate-700 hover:bg-slate-50"
            >
              Cancel
            </button>
            <button
              onClick={handleRaiseForEmployee}
              disabled={!selectedEmployee || !selectedLetterTypeId || raising}
              className="flex items-center gap-2 px-4 py-2 bg-gray-900 text-white rounded-lg hover:bg-gray-800 text-sm font-medium disabled:opacity-50 disabled:cursor-not-allowed"
            >
              {raising ? <Loader2 className="h-4 w-4 animate-spin" /> : <Plus className="h-4 w-4" />}
              {raising ? "Raising…" : "Raise Request"}
            </button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      <LetterCancelApprovals onChanged={loadRequests} />

      {/* All Requests */}
      <Card>
        <CardHeader>
          <CardTitle className="flex items-center gap-2">
            <FileText className="h-5 w-5" />
            All Requests
            {requests.length > 0 && (
              <span className="ml-auto text-sm font-normal text-slate-500">
                {requests.length} request{requests.length !== 1 ? "s" : ""}
              </span>
            )}
          </CardTitle>
        </CardHeader>
        <CardContent>
          {loading ? (
            <div className="flex items-center gap-2 py-10">
              <Loader2 className="h-4 w-4 animate-spin text-slate-500" />
              <span className="text-sm text-slate-500">Loading requests…</span>
            </div>
          ) : requests.length === 0 ? (
            <div className="py-10 text-center">
              <FileText className="h-10 w-10 text-slate-300 mx-auto mb-2" />
              <p className="text-sm text-slate-500">No requests found.</p>
            </div>
          ) : (
            <div className="space-y-4">
              {requests.map((req) => (
                <div
                  key={req.id}
                  className="rounded-lg border border-slate-200 bg-white p-4"
                >
                  <div className="flex items-start gap-4 flex-wrap">
                    <div className="min-w-0 flex-1">
                      <div className="flex items-center gap-2 flex-wrap">
                        <p className="font-medium text-slate-900">{req.letterType.name}</p>
                        <StatusBadge status={req.status} />
                        <CancellationPendingBadge req={req} />
                        {req.initiatedByRole && (
                          <span className="inline-flex items-center rounded-full bg-slate-100 px-2 py-0.5 text-xs text-slate-600">
                            Raised by {req.initiatedByRole.replace(/_/g, " ")}
                          </span>
                        )}
                      </div>
                      <div className="flex items-center gap-1 mt-1 text-sm text-slate-500">
                        <User className="h-3.5 w-3.5" />
                        <span>{(req as any).employee?.fullName ?? "—"}</span>
                        {(req as any).employee?.employeeNo && (
                          <span className="text-slate-400">· {(req as any).employee.employeeNo}</span>
                        )}
                        <Button
                          variant="ghost"
                          size="sm"
                          className="h-6 px-2 text-xs text-blue-600 hover:text-blue-700 hover:bg-blue-50"
                          onClick={() => router.push(`/division-head/employees/${req.employeeId}`)}
                        >
                          <ExternalLink className="h-3 w-3 mr-1" />
                          View Profile
                        </Button>
                      </div>
                      {req.reason && (
                        <p className="text-sm text-slate-500 mt-1 italic">{req.reason}</p>
                      )}
                      <div className="flex flex-wrap gap-x-4 mt-1">
                        <p className="text-xs text-slate-400">
                          Requested {new Date(req.createdAt).toLocaleDateString(undefined, { dateStyle: "medium" })} · {new Date(req.createdAt).toLocaleTimeString(undefined, { hour: "2-digit", minute: "2-digit" })}
                        </p>
<CancelledInfo req={req} />
                        {req.status === "REJECTED" && (
                          <p className="text-xs text-rose-600">
                            Rejected{req.rejectedAt ? ` ${new Date(req.rejectedAt).toLocaleDateString(undefined, { dateStyle: "medium" })}` : ""}
                            {req.rejectedByRole ? ` by ${req.rejectedByRole.replace(/_/g, " ")}` : ""}
                            {req.rejectionReason ? `: ${req.rejectionReason}` : ""}
                          </p>
                        )}
                        {req.status === "COMPLETED" && req.uploadedAt && (
                          <p className="text-xs text-emerald-600">
                            Letter generated {new Date(req.uploadedAt).toLocaleDateString(undefined, { dateStyle: "medium" })} · {new Date(req.uploadedAt).toLocaleTimeString(undefined, { hour: "2-digit", minute: "2-digit" })}
                            {(req as any).isAcknowledged ? " · Acknowledged" : ""}
                          </p>
                        )}
                      </div>
                      <div className="mt-3">
                        <CancelLetterButton req={req} onDone={loadRequests} isDivisionHead />
                      </div>
                      {req.status === "COMPLETED" && req.fileKey && (
                        <div className="flex items-center gap-2 mt-3 flex-wrap">
                          <Button variant="outline" size="sm" onClick={() => handleView(req)} disabled={viewingId === req.id}>
                            {viewingId === req.id ? (
                              <Loader2 className="h-4 w-4 mr-1 animate-spin" />
                            ) : (
                              <Eye className="h-4 w-4 mr-1" />
                            )}
                            View
                          </Button>
                          <Button
                            size="sm"
                            onClick={() => handleDownload(req)}
                            disabled={downloadingId === req.id}
                            className="bg-blue-600 hover:bg-blue-700 text-white"
                          >
                            {downloadingId === req.id ? (
                              <Loader2 className="h-4 w-4 mr-1 animate-spin" />
                            ) : (
                              <Download className="h-4 w-4 mr-1" />
                            )}
                            Download
                          </Button>
                        </div>
                      )}
                    </div>
                  </div>
                </div>
              ))}
            </div>
          )}
        </CardContent>
      </Card>
    </div>
  );
}
