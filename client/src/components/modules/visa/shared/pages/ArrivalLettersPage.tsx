"use client";

import React, { useState, useEffect, useCallback, useMemo } from "react";
import Link from "next/link";
import { useAuthStore } from "@/store/auth/auth.store";
import {
  getArrivalLetters,
  getArrivalLetterById,
  approveArrivalLetter,
  sendArrivalLetterToDie,
  getArrivalLetterSettings,
  updateArrivalLetterSettings,
  ArrivalLetterItem,
  ArrivalLetterSettings,
} from "@/api/arrival-letter";
import { toast } from "react-hot-toast";
import {
  FileText,
  Send,
  CheckCircle,
  Clock,
  RefreshCw,
  Download,
  Settings,
  AlertTriangle,
  Search,
  Eye,
  Calendar,
  User,
  Plane,
  Plus,
  X,
  PenTool,
  ExternalLink,
} from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Badge } from "@/components/ui/badge";
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
  DialogDescription,
  DialogFooter,
} from "@/components/ui/dialog";
import { Label } from "@/components/ui/label";

export default function ArrivalLettersPage({
  canApprove = true,
  canManageSettings = false,
}: {
  canApprove?: boolean;
  canManageSettings?: boolean;
}) {
  const [letters, setLetters] = useState<ArrivalLetterItem[]>([]);
  const [loading, setLoading] = useState(false);
  const [page, setPage] = useState(1);
  const [totalPages, setTotalPages] = useState(1);
  const [totalCount, setTotalCount] = useState(0);

  // Filters
  const [statusFilter, setStatusFilter] = useState("ALL");
  const [search, setSearch] = useState("");
  const [startDate, setStartDate] = useState("");
  const [endDate, setEndDate] = useState("");

  // Modals
  const [selectedLetter, setSelectedLetter] = useState<ArrivalLetterItem | null>(null);
  const [detailModalOpen, setDetailModalOpen] = useState(false);
  const [settingsModalOpen, setSettingsModalOpen] = useState(false);
  const [sendModalOpen, setSendModalOpen] = useState(false);
  const [signatureAlertOpen, setSignatureAlertOpen] = useState(false);

  // Settings form
  const [settings, setSettings] = useState<ArrivalLetterSettings | null>(null);
  const [savingSettings, setSavingSettings] = useState(false);
  const [newDieEmail, setNewDieEmail] = useState("");

  // Send form
  const [sendingLetter, setSendingLetter] = useState(false);

  const fetchLetters = useCallback(async () => {
    setLoading(true);
    try {
      const res = await getArrivalLetters({
        page,
        limit: 10,
        status: statusFilter,
        search,
        startDate: startDate || undefined,
        endDate: endDate || undefined,
      });
      if (res?.success) {
        setLetters(res.data.items);
        setTotalPages(res.data.totalPages);
        setTotalCount(res.data.total);
      }
    } catch {
      toast.error("Failed to load arrival letters");
    } finally {
      setLoading(false);
    }
  }, [page, statusFilter, search, startDate, endDate]);

  const currentUser = useAuthStore((s) => s.auth?.user);

  const isAssignedApprover = useMemo(() => {
    if (!canApprove) return false;
    const assigned = settings?.approverRoleId || "GM";
    if (assigned === "ALL") return true;
    const userRole = currentUser?.role;
    if (!userRole) return false;
    return userRole === assigned || userRole === "SUPER_ADMIN";
  }, [canApprove, settings?.approverRoleId, currentUser?.role]);

  useEffect(() => {
    fetchLetters();
    loadSettings();
  }, [fetchLetters]);

  const loadSettings = async () => {
    try {
      const res = await getArrivalLetterSettings();
      if (res?.success) {
        setSettings(res.data);
      }
    } catch {
      toast.error("Failed to load settings");
    }
  };

  const handleOpenSettings = async () => {
    setNewDieEmail("");
    await loadSettings();
    setSettingsModalOpen(true);
  };

  const handleAddDieEmail = () => {
    if (!settings) return;
    const trimmed = newDieEmail.trim();
    if (!trimmed) return;

    const emailsToAdd = trimmed
      .split(/[,\s]+/)
      .map((e) => e.trim().toLowerCase())
      .filter((e) => e.length > 0);

    const validEmails: string[] = [];
    for (const email of emailsToAdd) {
      if (!email.includes("@") || !email.includes(".")) {
        toast.error(`Invalid email format: ${email}`);
        return;
      }
      if ((settings.dieRecipientEmails || []).includes(email) || validEmails.includes(email)) {
        toast.error(`Email ${email} is already in the recipient list`);
        return;
      }
      validEmails.push(email);
    }

    setSettings({
      ...settings,
      dieRecipientEmails: [...(settings.dieRecipientEmails || []), ...validEmails],
    });
    setNewDieEmail("");
  };

  const handleRemoveDieEmail = (index: number) => {
    if (!settings) return;
    const updated = (settings.dieRecipientEmails || []).filter((_, i) => i !== index);
    setSettings({ ...settings, dieRecipientEmails: updated });
  };

  const handleSaveSettings = async () => {
    if (!settings) return;
    setSavingSettings(true);
    try {
      let emailsToSave = [...(settings.dieRecipientEmails || [])];
      if (newDieEmail.trim()) {
        const email = newDieEmail.trim().toLowerCase();
        if (email.includes("@") && email.includes(".") && !emailsToSave.includes(email)) {
          emailsToSave.push(email);
        }
      }

      const res = await updateArrivalLetterSettings({
        ...settings,
        dieRecipientEmails: emailsToSave,
      });
      if (res?.success) {
        toast.success("Arrival letter settings updated");
        if (res.data) setSettings(res.data);
        setSettingsModalOpen(false);
        setNewDieEmail("");
        await loadSettings();
      }
    } catch {
      toast.error("Failed to update settings");
    } finally {
      setSavingSettings(false);
    }
  };

  const handleApprove = async (id: string) => {
    try {
      const res = (await approveArrivalLetter(id)) as any;
      if (res?.success) {
        toast.success("Arrival letter approved");
        fetchLetters();
        if (selectedLetter?.id === id) {
          const updated = await getArrivalLetterById(id);
          setSelectedLetter(updated.data);
        }
      }
    } catch (err: any) {
      const errMsg = err?.response?.data?.message || err?.message || "Approval failed";
      if (
        errMsg.toLowerCase().includes("signature") ||
        errMsg.toLowerCase().includes("profile")
      ) {
        setSignatureAlertOpen(true);
      } else {
        toast.error(errMsg);
      }
    }
  };

  const openSendModal = (letter: ArrivalLetterItem) => {
    setSelectedLetter(letter);
    setSendModalOpen(true);
  };

  const handleSendToDie = async () => {
    if (!selectedLetter) return;
    setSendingLetter(true);
    try {
      const res = (await sendArrivalLetterToDie(selectedLetter.id)) as any;

      if (res?.success) {
        toast.success("Arrival letter successfully emailed to DIE");
        setSendModalOpen(false);
        fetchLetters();
      }
    } catch (err: any) {
      toast.error(err?.response?.data?.message || "Failed to dispatch email");
    } finally {
      setSendingLetter(false);
    }
  };

  const viewDetails = async (id: string) => {
    try {
      const res = await getArrivalLetterById(id);
      if (res?.success) {
        setSelectedLetter(res.data);
        setDetailModalOpen(true);
      }
    } catch {
      toast.error("Failed to load letter details");
    }
  };

  const getStatusBadge = (status: string, isUrgent: boolean) => {
    switch (status) {
      case "SENT":
        return <Badge className="bg-emerald-600 text-white">Sent to DIE</Badge>;
      case "APPROVED":
        return <Badge className="bg-blue-600 text-white">Approved</Badge>;
      case "PENDING_APPROVAL":
        return <Badge className="bg-amber-500 text-white">Pending Approval</Badge>;
      case "SUPERSEDED":
        return <Badge className="bg-slate-400 text-white">Superseded</Badge>;
      case "CANCELLED":
        return <Badge className="bg-rose-500 text-white">Cancelled</Badge>;
      default:
        return <Badge variant="outline">{status}</Badge>;
    }
  };

  return (
    <div className="p-6 max-w-7xl mx-auto space-y-6">
      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 border-b border-slate-200 pb-5">
        <div>
          <h1 className="text-2xl font-bold text-slate-800 flex items-center gap-2">
            <Plane className="h-6 w-6 text-blue-600" />
            Daily Arrival Letters to DIE
          </h1>
          <p className="text-sm text-slate-500 mt-1">
            Automated and consolidated arrival letters for foreign employees arriving in Sri Lanka.
          </p>
        </div>
        <div className="flex items-center gap-2">
          {canManageSettings && (
            <Button
              variant="outline"
              onClick={handleOpenSettings}
              className="gap-2 border-slate-200 text-slate-700 hover:bg-slate-50"
            >
              <Settings className="h-4 w-4" />
              Settings
            </Button>
          )}
        </div>
      </div>

      {/* Filters */}
      <div className="bg-white p-4 rounded-xl border border-slate-200 shadow-xs flex flex-wrap items-center justify-between gap-4">
        <div className="flex items-center gap-2 flex-wrap">
          <div className="flex items-center bg-slate-100 rounded-lg p-1 text-sm">
            {["ALL", "PENDING_APPROVAL", "APPROVED", "SENT", "SUPERSEDED"].map((st) => (
              <button
                key={st}
                onClick={() => {
                  setStatusFilter(st);
                  setPage(1);
                }}
                className={`px-3 py-1.5 rounded-md font-medium text-xs transition-all ${
                  statusFilter === st
                    ? "bg-white text-blue-700 shadow-xs"
                    : "text-slate-600 hover:text-slate-900"
                }`}
              >
                {st.replace("_", " ")}
              </button>
            ))}
          </div>

          <div className="flex items-center gap-2">
            <Input
              type="date"
              placeholder="From Date"
              value={startDate}
              onChange={(e) => {
                setStartDate(e.target.value);
                setPage(1);
              }}
              className="h-9 w-36 text-xs border-slate-200"
            />
            <span className="text-slate-400 text-xs">to</span>
            <Input
              type="date"
              placeholder="To Date"
              value={endDate}
              onChange={(e) => {
                setEndDate(e.target.value);
                setPage(1);
              }}
              className="h-9 w-36 text-xs border-slate-200"
            />
          </div>
        </div>

        <div className="relative w-full sm:w-64">
          <Search className="absolute left-3 top-2.5 h-4 w-4 text-slate-400" />
          <Input
            placeholder="Search candidate / flight..."
            value={search}
            onChange={(e) => {
              setSearch(e.target.value);
              setPage(1);
            }}
            className="pl-9 h-9 text-xs border-slate-200"
          />
        </div>
      </div>

      {/* Table */}
      <div className="bg-white rounded-xl border border-slate-200 shadow-xs overflow-hidden">
        <div className="overflow-x-auto">
          <table className="w-full text-left border-collapse text-sm">
            <thead>
              <tr className="bg-slate-50 border-b border-slate-200 text-xs font-semibold text-slate-600 uppercase tracking-wider">
                <th className="p-4">Arrival Date</th>
                <th className="p-4">Letter Reference</th>
                <th className="p-4">Version</th>
                <th className="p-4">Arriving Count</th>
                <th className="p-4">Status</th>
                <th className="p-4">Mail / Sent Time</th>
                <th className="p-4 text-right">Actions</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {loading ? (
                <tr>
                  <td colSpan={7} className="p-8 text-center text-slate-500">
                    <RefreshCw className="h-5 w-5 animate-spin inline mr-2 text-blue-600" />
                    Loading arrival letters...
                  </td>
                </tr>
              ) : letters.length === 0 ? (
                <tr>
                  <td colSpan={7} className="p-8 text-center text-slate-500">
                    No arrival letters found.
                  </td>
                </tr>
              ) : (
                letters.map((l) => (
                  <tr key={l.id} className="hover:bg-slate-50/70 transition-colors">
                    <td className="p-4 font-medium text-slate-900">
                      {new Date(l.arrivalDate).toLocaleDateString("en-GB", {
                        day: "numeric",
                        month: "short",
                        year: "numeric",
                      })}
                    </td>
                    <td className="p-4 text-slate-700 font-mono text-xs">
                      {l.letterNo || "—"}
                    </td>
                    <td className="p-4">
                      <span className="font-semibold text-xs px-2 py-0.5 rounded-full bg-slate-100 text-slate-700">
                        v{l.version}
                      </span>
                    </td>
                    <td className="p-4">
                      <span className="font-medium text-slate-800">
                        {l.entries?.length || 0} person(s)
                      </span>
                    </td>
                    <td className="p-4">
                      <div className="flex items-center gap-1.5">
                        {getStatusBadge(l.status, l.isUrgent)}
                        {l.isUrgent && (
                          <Badge className="bg-red-500 text-white text-[10px]">Urgent</Badge>
                        )}
                      </div>
                    </td>
                    <td className="p-4 text-xs">
                      {l.sentAt ? (
                        <div className="space-y-0.5">
                          <span className="font-semibold text-emerald-700 bg-emerald-50 border border-emerald-200 px-2 py-0.5 rounded text-[11px] inline-flex items-center gap-1">
                            <Send className="h-3 w-3 text-emerald-600" />
                            Sent: {new Date(l.sentAt).toLocaleTimeString("en-GB", {
                              hour: "2-digit",
                              minute: "2-digit",
                            })}
                          </span>
                          <span className="block text-[10px] text-slate-500">
                            {new Date(l.sentAt).toLocaleDateString("en-GB")}
                          </span>
                        </div>
                      ) : (
                        <div className="text-slate-500">
                          <span className="text-[10px] uppercase font-semibold text-slate-400 block">Gen</span>
                          {new Date(l.generatedDate).toLocaleDateString("en-GB")}
                        </div>
                      )}
                    </td>
                    <td className="p-4 text-right">
                      <div className="flex items-center justify-end gap-2">
                        <Button
                          size="sm"
                          variant="outline"
                          onClick={() => viewDetails(l.id)}
                          className="h-8 gap-1 border-slate-200 text-slate-700 hover:bg-slate-100"
                        >
                          <Eye className="h-3.5 w-3.5" />
                          View
                        </Button>

                        {isAssignedApprover && l.status === "PENDING_APPROVAL" && (
                          <Button
                            size="sm"
                            onClick={() => handleApprove(l.id)}
                            className="h-8 gap-1 bg-emerald-600 hover:bg-emerald-700 text-white"
                          >
                            <CheckCircle className="h-3.5 w-3.5" />
                            Approve
                          </Button>
                        )}

                        {!isAssignedApprover && l.status === "PENDING_APPROVAL" && (
                          <span className="text-xs text-amber-700 bg-amber-50 border border-amber-200 px-2.5 py-1 rounded-md font-medium whitespace-nowrap">
                            Awaiting {settings?.approverRoleId === "VISA_TEAM_HEAD" ? "Visa Head" : settings?.approverRoleId === "SUPER_ADMIN" ? "Super Admin" : "GM"} Approval
                          </span>
                        )}

                        {isAssignedApprover && l.status === "APPROVED" && (
                          <Button
                            size="sm"
                            onClick={() => openSendModal(l)}
                            className="h-8 gap-1 bg-blue-600 hover:bg-blue-700 text-white"
                          >
                            <Send className="h-3.5 w-3.5" />
                            Send to DIE
                          </Button>
                        )}

                        {!isAssignedApprover && l.status === "APPROVED" && (
                          <span className="text-xs text-blue-700 bg-blue-50 border border-blue-200 px-2.5 py-1 rounded-md font-medium whitespace-nowrap">
                            Awaiting {settings?.approverRoleId === "VISA_TEAM_HEAD" ? "Visa Head" : settings?.approverRoleId === "SUPER_ADMIN" ? "Super Admin" : "GM"} Send
                          </span>
                        )}

                        {isAssignedApprover && l.status === "SENT" && (
                          <Button
                            size="sm"
                            variant="outline"
                            onClick={() => openSendModal(l)}
                            className="h-8 gap-1 border-blue-200 text-blue-700 hover:bg-blue-50"
                          >
                            <RefreshCw className="h-3.5 w-3.5" />
                            Resend
                          </Button>
                        )}
                      </div>
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>

        {/* Pagination */}
        {totalPages > 1 && (
          <div className="p-4 border-t border-slate-200 flex items-center justify-between text-xs text-slate-600">
            <div>
              Showing page {page} of {totalPages} ({totalCount} letters)
            </div>
            <div className="flex items-center gap-2">
              <Button
                size="sm"
                variant="outline"
                disabled={page <= 1}
                onClick={() => setPage((p) => p - 1)}
                className="h-8"
              >
                Previous
              </Button>
              <Button
                size="sm"
                variant="outline"
                disabled={page >= totalPages}
                onClick={() => setPage((p) => p + 1)}
                className="h-8"
              >
                Next
              </Button>
            </div>
          </div>
        )}
      </div>

      {/* DETAIL MODAL */}
      <Dialog open={detailModalOpen} onOpenChange={setDetailModalOpen}>
        <DialogContent className="w-[95vw] sm:max-w-4xl md:max-w-5xl lg:max-w-6xl max-h-[92vh] overflow-y-auto p-6">
          <DialogHeader>
            <DialogTitle className="flex items-center justify-between">
              <span>Arrival Letter Details ({selectedLetter?.letterNo})</span>
              {selectedLetter && getStatusBadge(selectedLetter.status, selectedLetter.isUrgent)}
            </DialogTitle>
            <DialogDescription>
              Arrival Date:{" "}
              {selectedLetter?.arrivalDate
                ? new Date(selectedLetter.arrivalDate).toLocaleDateString("en-GB", {
                    day: "numeric",
                    month: "long",
                    year: "numeric",
                  })
                : "—"}
            </DialogDescription>
          </DialogHeader>

          {selectedLetter && (
            <div className="space-y-6">
              {/* Arriving Staff Table */}
              <div>
                <h4 className="font-semibold text-sm text-slate-800 mb-2">
                  Arriving Personnel ({selectedLetter.entries?.length || 0})
                </h4>
                <div className="border border-slate-200 rounded-lg overflow-x-auto">
                  <table className="w-full text-left text-xs">
                    <thead>
                      <tr className="bg-slate-50 border-b border-slate-200 font-semibold text-slate-600">
                        <th className="p-2.5">No</th>
                        <th className="p-2.5">Full Name</th>
                        <th className="p-2.5">Passport</th>
                        <th className="p-2.5">Nationality</th>
                        <th className="p-2.5">Designation</th>
                        <th className="p-2.5">Flight</th>
                        <th className="p-2.5">Arrival Time</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-100">
                      {selectedLetter.entries?.map((e, idx) => (
                        <tr key={e.id}>
                          <td className="p-2.5 font-medium">{idx + 1}</td>
                          <td className="p-2.5 font-semibold text-slate-900">{e.fullName}</td>
                          <td className="p-2.5">{e.passportNumber}</td>
                          <td className="p-2.5">{e.nationality}</td>
                          <td className="p-2.5">{e.designation}</td>
                          <td className="p-2.5 font-mono">{e.flightNumber || "—"}</td>
                          <td className="p-2.5">{e.arrivalTime || "—"}</td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              </div>

              {/* Sent to DIE Information Banner */}
              {selectedLetter.sentAt && (
                <div className="bg-emerald-50/80 border border-emerald-200 rounded-lg p-3.5 flex items-start justify-between">
                  <div className="space-y-1">
                    <div className="flex items-center gap-1.5 text-emerald-800 font-semibold text-xs">
                      <Send className="h-3.5 w-3.5 text-emerald-600" />
                      Dispatched to DIE Official Email
                    </div>
                    <p className="text-xs text-slate-700">
                      Dispatched on:{" "}
                      <span className="font-semibold text-slate-900">
                        {new Date(selectedLetter.sentAt).toLocaleString("en-GB", {
                          day: "numeric",
                          month: "short",
                          year: "numeric",
                          hour: "2-digit",
                          minute: "2-digit",
                        })}
                      </span>{" "}
                      by {selectedLetter.sentBy || "System"}
                    </p>
                    {selectedLetter.sentTo && selectedLetter.sentTo.length > 0 && (
                      <p className="text-[11px] text-slate-500 font-mono">
                        Recipients: {selectedLetter.sentTo.join(", ")}
                      </p>
                    )}
                  </div>
                  <Badge className="bg-emerald-600 text-white text-[10px]">Emailed to DIE</Badge>
                </div>
              )}

              {/* PDF Preview / Download */}
              <div className="bg-slate-50 p-4 rounded-lg flex items-center justify-between">
                <div>
                  <p className="font-medium text-sm text-slate-800">Letter PDF Document</p>
                  <p className="text-xs text-slate-500">
                    Official letterhead formatted for Controller General, DIE.
                  </p>
                </div>
                {selectedLetter.downloadUrl ? (
                  <a
                    href={selectedLetter.downloadUrl}
                    target="_blank"
                    rel="noreferrer"
                    className="inline-flex items-center gap-2 bg-slate-900 hover:bg-slate-800 text-white text-xs font-semibold px-4 py-2 rounded-lg"
                  >
                    <Download className="h-4 w-4" />
                    Download PDF
                  </a>
                ) : (
                  <span className="text-xs text-slate-400">PDF not uploaded to S3</span>
                )}
              </div>

              {/* Audit Trail */}
              {selectedLetter.auditLogs && selectedLetter.auditLogs.length > 0 && (
                <div>
                  <h4 className="font-semibold text-sm text-slate-800 mb-2">History & Audit Trail</h4>
                  <div className="space-y-2 border border-slate-200 rounded-lg p-3">
                    {selectedLetter.auditLogs.map((log) => (
                      <div
                        key={log.id}
                        className="flex items-center justify-between text-xs py-1 border-b border-slate-100 last:border-0"
                      >
                        <div className="flex items-center gap-2">
                          <span className="font-semibold text-blue-700 bg-blue-50 px-2 py-0.5 rounded">
                            {log.action}
                          </span>
                          <span className="text-slate-600">
                            by {log.actorName || "System"} ({log.actorRole || "SYSTEM"})
                          </span>
                        </div>
                        <span className="text-slate-400">
                          {new Date(log.createdAt).toLocaleString()}
                        </span>
                      </div>
                    ))}
                  </div>
                </div>
              )}
            </div>
          )}
        </DialogContent>
      </Dialog>

      {/* SEND TO DIE CONFIRMATION MODAL */}
      <Dialog open={sendModalOpen} onOpenChange={setSendModalOpen}>
        <DialogContent className="max-w-md">
          <DialogHeader>
            <DialogTitle className="flex items-center gap-2 text-slate-900">
              <Send className="h-5 w-5 text-blue-600" />
              Dispatch Letter to DIE
            </DialogTitle>
            <DialogDescription>
              Are you sure you want to dispatch this approved arrival letter to the Department of
              Immigration & Emigration (DIE)?
            </DialogDescription>
          </DialogHeader>

          {selectedLetter && (
            <div className="bg-slate-50 border border-slate-200 rounded-lg p-3 space-y-2 text-xs">
              <div className="flex justify-between">
                <span className="text-slate-500 font-medium">Letter Reference:</span>
                <span className="font-semibold text-slate-800">{selectedLetter.letterNo}</span>
              </div>
              <div className="flex justify-between">
                <span className="text-slate-500 font-medium">Arrival Date:</span>
                <span className="font-semibold text-slate-800">
                  {new Date(selectedLetter.arrivalDate).toLocaleDateString("en-GB", {
                    day: "numeric",
                    month: "short",
                    year: "numeric",
                  })}
                </span>
              </div>
              <div className="flex justify-between">
                <span className="text-slate-500 font-medium">Passengers ({selectedLetter.entries?.length || 0}):</span>
                <span className="text-slate-800 truncate max-w-[200px]">
                  {selectedLetter.entries?.map((e) => e.fullName).join(", ")}
                </span>
              </div>
              <div className="pt-2 border-t border-slate-200">
                <span className="text-slate-500 font-medium block mb-1">Configured DIE Recipients:</span>
                <div className="text-slate-700 font-mono text-[11px] bg-white border border-slate-200 rounded px-2 py-1">
                  {settings?.dieRecipientEmails && settings.dieRecipientEmails.length > 0
                    ? settings.dieRecipientEmails.join(", ")
                    : "Default DIE Official Emails"}
                </div>
              </div>
              <p className="text-[11px] text-slate-400">
                Internal copies will automatically be CC&apos;d to Visa Head, GM – Operations, Manager – HR, and Binaya.
              </p>
            </div>
          )}

          <DialogFooter className="gap-2 sm:gap-0">
            <Button variant="outline" onClick={() => setSendModalOpen(false)} disabled={sendingLetter}>
              Cancel
            </Button>
            <Button
              onClick={handleSendToDie}
              disabled={sendingLetter}
              className="bg-blue-600 hover:bg-blue-700 text-white gap-1.5"
            >
              <Send className="h-4 w-4" />
              {sendingLetter ? "Dispatching..." : "Confirm & Send to DIE"}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      {/* SETTINGS MODAL */}
      <Dialog open={settingsModalOpen} onOpenChange={setSettingsModalOpen}>
        <DialogContent className="w-[95vw] sm:max-w-2xl md:max-w-3xl max-h-[88vh] overflow-y-auto p-6">
          <DialogHeader>
            <DialogTitle>Arrival Letter Settings</DialogTitle>
            <DialogDescription>
              Configure DIE recipients, cut-off time, generation lead time, and signatory details.
            </DialogDescription>
          </DialogHeader>

          {settings && (
            <div className="space-y-4 py-3 text-xs">
              <div className="grid grid-cols-2 gap-4">
                <div className="space-y-1.5">
                  <Label>Daily Cut-off Time (HH:mm)</Label>
                  <Input
                    value={settings.dailyCutoffTime}
                    onChange={(e) =>
                      setSettings({ ...settings, dailyCutoffTime: e.target.value })
                    }
                  />
                </div>
                <div className="space-y-1.5">
                  <Label>Lead Days for Advance Generation</Label>
                  <Input
                    type="number"
                    value={settings.leadDaysForGeneration}
                    onChange={(e) =>
                      setSettings({
                        ...settings,
                        leadDaysForGeneration: Number(e.target.value),
                      })
                    }
                  />
                </div>
              </div>

              <div className="space-y-2">
                <Label>DIE Recipient Emails</Label>
                <div className="flex gap-2">
                  <Input
                    type="email"
                    placeholder="Enter email address (e.g. controller@immigration.gov.lk)"
                    value={newDieEmail}
                    onChange={(e) => setNewDieEmail(e.target.value)}
                    onKeyDown={(e) => {
                      if (e.key === "Enter") {
                        e.preventDefault();
                        handleAddDieEmail();
                      }
                    }}
                  />
                  <Button
                    type="button"
                    onClick={handleAddDieEmail}
                    className="bg-blue-600 hover:bg-blue-700 text-white shrink-0 px-3.5"
                  >
                    <Plus className="h-4 w-4 mr-1" /> Add
                  </Button>
                </div>

                {settings.dieRecipientEmails && settings.dieRecipientEmails.length > 0 ? (
                  <div className="flex flex-wrap gap-1.5 p-2.5 bg-gray-50 border border-gray-200 rounded-lg max-h-36 overflow-y-auto">
                    {settings.dieRecipientEmails.map((email, idx) => (
                      <span
                        key={idx}
                        className="inline-flex items-center gap-1.5 px-2.5 py-1 bg-white border border-gray-300 rounded-md text-xs font-medium text-gray-800 shadow-sm"
                      >
                        <span>{email}</span>
                        <button
                          type="button"
                          onClick={() => handleRemoveDieEmail(idx)}
                          className="text-gray-400 hover:text-red-600 hover:bg-gray-100 rounded-full p-0.5 transition-colors"
                          title="Remove email"
                        >
                          <X className="h-3 w-3" />
                        </button>
                      </span>
                    ))}
                  </div>
                ) : (
                  <p className="text-xs text-amber-600 italic">No recipient emails added. Enter an email above and click &quot;+ Add&quot;.</p>
                )}
              </div>

              <div className="space-y-1.5">
                <Label>Assigned Approver Role</Label>
                <select
                  value={settings.approverRoleId || "GM"}
                  onChange={(e) =>
                    setSettings({ ...settings, approverRoleId: e.target.value })
                  }
                  className="w-full h-10 px-3 py-2 text-sm bg-white border border-gray-300 rounded-md focus:outline-none focus:ring-2 focus:ring-blue-500"
                >
                  <option value="GM">General Manager - Operations (GM)</option>
                  <option value="VISA_TEAM_HEAD">Visa Team Head</option>
                  <option value="SUPER_ADMIN">Super Admin Only</option>
                  <option value="ALL">Any Authorized Approver (GM, Visa Head, Super Admin)</option>
                </select>
                <p className="text-xs text-gray-500">
                  Select which role is assigned to review and approve daily arrival letters.
                </p>
              </div>

              <div className="space-y-1.5">
                <Label>Signatory Name</Label>
                <Input
                  value={settings.signatoryName}
                  onChange={(e) =>
                    setSettings({ ...settings, signatoryName: e.target.value })
                  }
                />
              </div>

              <div className="space-y-1.5">
                <Label>Signatory Title</Label>
                <Input
                  value={settings.signatoryTitle}
                  onChange={(e) =>
                    setSettings({ ...settings, signatoryTitle: e.target.value })
                  }
                />
              </div>

              <div className="grid grid-cols-2 gap-4">
                <div className="space-y-1.5">
                  <Label>Signatory Contact Phone</Label>
                  <Input
                    value={settings.signatoryPhone}
                    onChange={(e) =>
                      setSettings({ ...settings, signatoryPhone: e.target.value })
                    }
                  />
                </div>
                <div className="space-y-1.5">
                  <Label>HR Hotline</Label>
                  <Input
                    value={settings.hrHotline}
                    onChange={(e) =>
                      setSettings({ ...settings, hrHotline: e.target.value })
                    }
                  />
                </div>
              </div>
            </div>
          )}

          <DialogFooter>
            <Button variant="outline" onClick={() => setSettingsModalOpen(false)}>
              Cancel
            </Button>
            <Button
              onClick={handleSaveSettings}
              disabled={savingSettings}
              className="bg-blue-600 text-white"
            >
              {savingSettings ? "Saving..." : "Save Settings"}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      {/* SIGNATURE REQUIRED ALERT MODAL */}
      <Dialog open={signatureAlertOpen} onOpenChange={setSignatureAlertOpen}>
        <DialogContent className="max-w-md">
          <DialogHeader>
            <div className="flex items-center gap-3">
              <div className="p-2.5 rounded-full bg-amber-100 text-amber-600 shrink-0">
                <PenTool className="h-5 w-5" />
              </div>
              <div>
                <DialogTitle className="text-base text-slate-900">
                  Signature Required to Approve
                </DialogTitle>
                <DialogDescription className="text-xs text-slate-500 mt-0.5">
                  Your profile signature is required to sign official arrival letters.
                </DialogDescription>
              </div>
            </div>
          </DialogHeader>

          <div className="bg-amber-50 border border-amber-200 rounded-lg p-3 text-xs text-amber-900 space-y-1.5 my-1">
            <p className="font-semibold">No signature found in your profile</p>
            <p className="text-amber-800 leading-relaxed text-[11px]">
              Letters submitted to the Department of Immigration and Emigration (DIE) require your authenticated legal signature. Please upload your signature image in your profile first, then return here to approve.
            </p>
          </div>

          <DialogFooter className="gap-2 sm:gap-0 mt-3">
            <Button variant="outline" onClick={() => setSignatureAlertOpen(false)}>
              Cancel
            </Button>
            <Link href="/profile" target="_blank" onClick={() => setSignatureAlertOpen(false)}>
              <Button className="bg-blue-600 hover:bg-blue-700 text-white gap-1.5">
                <PenTool className="h-4 w-4" />
                Go to Profile to Upload Signature
                <ExternalLink className="h-3.5 w-3.5 ml-0.5" />
              </Button>
            </Link>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  );
}

