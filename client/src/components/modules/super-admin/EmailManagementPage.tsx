"use client";

import React, { useState, useCallback, useRef, useEffect } from "react";
import {
  Search,
  X,
  Loader2,
  Mail,
  User,
  Briefcase,
  CheckCircle,
  RefreshCw,
  KeyRound,
  ChevronRight,
  AlertTriangle,
  History,
  ArrowRight,
  ChevronLeft,
} from "lucide-react";
import toast from "react-hot-toast";
import {
  searchEmailManagement,
  checkEmployeeExistsForCandidate,
  updateCandidateEmail,
  updateEmployeeEmail,
  resendOfferLetter,
  resendPasswordReset,
  getEmailUpdateHistory,
  type EmailManagementCandidateResult,
  type EmailManagementEmployeeResult,
  type EmailUpdateHistoryItem,
} from "@/api/super-admin";
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
} from "@/components/ui/alert-dialog";
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";

type SearchType = "candidate" | "employee";

interface SelectedRecord {
  type: SearchType;
  id: string;
  fullName: string;
  email: string;
  employeeNo: string | null;
  candidateId?: string | null; // for employee records
}

interface PostUpdateState {
  visible: boolean;
  newEmail: string;
  isCandidate: boolean;
  candidateId: string | null;
}

export default function EmailManagementPage() {
  const [searchType, setSearchType] = useState<SearchType>("candidate");
  const [searchInput, setSearchInput] = useState("");
  const [searching, setSearching] = useState(false);
  const [results, setResults] = useState<(EmailManagementCandidateResult | EmailManagementEmployeeResult)[]>([]);
  const [searched, setSearched] = useState(false);

  const [selected, setSelected] = useState<SelectedRecord | null>(null);
  const [newEmail, setNewEmail] = useState("");
  const [updating, setUpdating] = useState(false);

  // For candidate: check if employee also exists with same email
  const [employeeConflict, setEmployeeConflict] = useState<{
    exists: boolean;
    employee: { id: string; fullName: string; email: string; employeeNo: string | null } | null;
  } | null>(null);
  const [showEmployeeConfirm, setShowEmployeeConfirm] = useState(false);

  // Post-update: resend options
  const [postUpdate, setPostUpdate] = useState<PostUpdateState>({
    visible: false,
    newEmail: "",
    isCandidate: false,
    candidateId: null,
  });
  const [resendingOffer, setResendingOffer] = useState(false);
  const [resendingReset, setResendingReset] = useState(false);

  // History
  const [history, setHistory] = useState<EmailUpdateHistoryItem[]>([]);
  const [historyLoading, setHistoryLoading] = useState(false);
  const [historyPage, setHistoryPage] = useState(1);
  const [historyTotal, setHistoryTotal] = useState(0);
  const [historySearch, setHistorySearch] = useState("");
  const [historyType, setHistoryType] = useState("");
  const HISTORY_LIMIT = 10;
  const [selectedHistory, setSelectedHistory] = useState<EmailUpdateHistoryItem | null>(null);
  const [modalResendingOffer, setModalResendingOffer] = useState(false);
  const [modalResendingReset, setModalResendingReset] = useState(false);

  const debounceRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const historyDebounceRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  const fetchHistory = useCallback(async (page: number, search: string, entityType: string) => {
    setHistoryLoading(true);
    try {
      const res = await getEmailUpdateHistory({ page, limit: HISTORY_LIMIT, search, entityType: entityType || undefined });
      setHistory(res.data);
      setHistoryTotal(res.pagination.total);
    } catch {
      toast.error("Failed to load history");
    } finally {
      setHistoryLoading(false);
    }
  }, []);

  useEffect(() => {
    fetchHistory(historyPage, historySearch, historyType);
  }, [fetchHistory, historyPage, historyType]);

  const handleHistorySearchChange = (value: string) => {
    setHistorySearch(value);
    setHistoryPage(1);
    if (historyDebounceRef.current) clearTimeout(historyDebounceRef.current);
    historyDebounceRef.current = setTimeout(() => fetchHistory(1, value, historyType), 400);
  };

  const handleSearch = useCallback(async (value: string, type: SearchType) => {
    const trimmed = value.trim();
    if (!trimmed) {
      setResults([]);
      setSearched(false);
      return;
    }
    setSearching(true);
    try {
      const res = await searchEmailManagement(trimmed, type);
      setResults(res.results as any[]);
      setSearched(true);
    } catch {
      toast.error("Search failed");
    } finally {
      setSearching(false);
    }
  }, []);

  const handleSearchInputChange = (value: string) => {
    setSearchInput(value);
    setSelected(null);
    setEmployeeConflict(null);
    setPostUpdate({ visible: false, newEmail: "", isCandidate: false, candidateId: null });

    if (debounceRef.current) clearTimeout(debounceRef.current);
    debounceRef.current = setTimeout(() => handleSearch(value, searchType), 400);
  };

  const handleTypeChange = (type: SearchType) => {
    setSearchType(type);
    setResults([]);
    setSearched(false);
    setSelected(null);
    setSearchInput("");
    setEmployeeConflict(null);
    setPostUpdate({ visible: false, newEmail: "", isCandidate: false, candidateId: null });
  };

  const handleSelect = async (record: EmailManagementCandidateResult | EmailManagementEmployeeResult) => {
    const isCandidate = searchType === "candidate";
    setSelected({
      type: searchType,
      id: record.id,
      fullName: record.fullName,
      email: record.email,
      employeeNo: record.employeeNo,
      candidateId: isCandidate ? undefined : (record as EmailManagementEmployeeResult).candidateId,
    });
    setNewEmail("");
    setEmployeeConflict(null);
    setPostUpdate({ visible: false, newEmail: "", isCandidate: false, candidateId: null });
  };

  const handleUpdate = async (updateEmployee = false) => {
    if (!selected || !newEmail.trim()) return;

    // For candidate: check if employee with same email exists first
    if (selected.type === "candidate" && !employeeConflict) {
      setUpdating(true);
      try {
        const check = await checkEmployeeExistsForCandidate(selected.email);
        setEmployeeConflict(check);
        if (check.exists) {
          setShowEmployeeConfirm(true);
          setUpdating(false);
          return;
        }
      } catch {
        toast.error("Failed to check employee record");
        setUpdating(false);
        return;
      }
      // No employee exists — proceed directly
      await doUpdate(false);
      return;
    }

    await doUpdate(updateEmployee);
  };

  const doUpdate = async (updateEmployee: boolean) => {
    if (!selected) return;
    setUpdating(true);
    try {
      if (selected.type === "candidate") {
        await updateCandidateEmail(selected.id, newEmail.trim(), updateEmployee);
      } else {
        await updateEmployeeEmail(selected.id, newEmail.trim());
      }
      toast.success("Email updated successfully");
      void fetchHistory(1, historySearch, historyType);
      setHistoryPage(1);
      setPostUpdate({
        visible: true,
        newEmail: newEmail.trim(),
        isCandidate: selected.type === "candidate",
        candidateId: selected.type === "candidate" ? selected.id : null,
      });
      setResults([]);
      setSearched(false);
      setSearchInput("");
      setSelected(null);
      setEmployeeConflict(null);
    } catch (err: any) {
      toast.error(err?.message ?? "Failed to update email");
    } finally {
      setUpdating(false);
      setShowEmployeeConfirm(false);
    }
  };

  const handleResendOfferLetter = async () => {
    if (!postUpdate.candidateId) return;
    setResendingOffer(true);
    try {
      const res = await resendOfferLetter(postUpdate.candidateId);
      toast.success(res.message);
    } catch (err: any) {
      toast.error(err?.message ?? "Failed to resend offer letter");
    } finally {
      setResendingOffer(false);
    }
  };

  const handleResendPasswordReset = async () => {
    if (!postUpdate.newEmail) return;
    setResendingReset(true);
    try {
      const res = await resendPasswordReset(postUpdate.newEmail);
      toast.success(res.message);
    } catch (err: any) {
      toast.error(err?.message ?? "Failed to send password reset");
    } finally {
      setResendingReset(false);
    }
  };

  return (
    <div className="h-full flex flex-col p-6 gap-6">

      {/* ── Page header ── */}
      <div className="flex items-center justify-between">
        <div>
          <h1 className="text-xl font-semibold text-gray-900">Email Management</h1>
          <p className="text-sm text-gray-500 mt-0.5">
            Search a candidate or employee by email and update their address.
          </p>
        </div>
        <div className="flex items-center gap-1.5 px-3 py-1.5 bg-blue-50 border border-blue-100 rounded-lg text-xs text-blue-700 font-medium">
          <Mail size={13} />
          Email Editor
        </div>
      </div>

      {/* ── Two-column grid ── */}
      <div className="flex-1 grid grid-cols-1 xl:grid-cols-[380px_1fr] gap-6 min-h-0">

        {/* ── LEFT: search + update panel ── */}
        <div className="flex flex-col gap-4">

          {/* Search card */}
          <div className="bg-white border border-gray-200 rounded-xl shadow-sm p-5 space-y-4">
            <p className="text-xs font-semibold text-gray-500 uppercase tracking-wider">Search</p>

            {/* Type toggle */}
            <div className="flex gap-1.5 p-1 bg-gray-100 rounded-lg">
              {(["candidate", "employee"] as SearchType[]).map((t) => (
                <button
                  key={t}
                  onClick={() => handleTypeChange(t)}
                  className={`flex-1 py-1.5 text-xs font-semibold rounded-md transition-all ${
                    searchType === t
                      ? "bg-white text-blue-700 shadow-sm border border-gray-200"
                      : "text-gray-500 hover:text-gray-700"
                  }`}
                >
                  {t === "candidate" ? (
                    <span className="flex items-center justify-center gap-1.5"><User size={11} />Candidate</span>
                  ) : (
                    <span className="flex items-center justify-center gap-1.5"><Briefcase size={11} />Employee</span>
                  )}
                </button>
              ))}
            </div>

            {/* Search input */}
            <div className="relative">
              <Search size={14} className="absolute left-3 top-1/2 -translate-y-1/2 text-gray-400 pointer-events-none" />
              <input
                type="text"
                value={searchInput}
                onChange={(e) => handleSearchInputChange(e.target.value)}
                placeholder={`Search ${searchType} by email…`}
                className="w-full pl-9 pr-9 py-2.5 text-sm border border-gray-200 rounded-lg bg-gray-50 focus:bg-white focus:outline-none focus:ring-2 focus:ring-blue-500 transition-colors"
              />
              <span className="absolute right-3 top-1/2 -translate-y-1/2">
                {searching ? (
                  <Loader2 size={14} className="animate-spin text-gray-400" />
                ) : searchInput ? (
                  <button type="button" onClick={() => handleSearchInputChange("")} className="text-gray-400 hover:text-gray-600">
                    <X size={14} />
                  </button>
                ) : null}
              </span>
            </div>

            {/* Results */}
            {searched && !searching && (
              <div className="border border-gray-200 rounded-lg overflow-hidden">
                {results.length === 0 ? (
                  <div className="py-8 text-center text-sm text-gray-400">
                    No {searchType}s found matching that email.
                  </div>
                ) : (
                  <ul className="divide-y divide-gray-100 max-h-56 overflow-y-auto">
                    {results.map((record) => (
                      <li key={record.id}>
                        <button
                          onClick={() => handleSelect(record)}
                          className={`w-full flex items-center gap-3 px-3 py-2.5 text-left hover:bg-blue-50 transition-colors ${
                            selected?.id === record.id ? "bg-blue-50 border-l-2 border-blue-500" : ""
                          }`}
                        >
                          <div className="w-8 h-8 rounded-full bg-blue-100 flex items-center justify-center flex-shrink-0">
                            {searchType === "candidate" ? (
                              <User size={13} className="text-blue-600" />
                            ) : (
                              <Briefcase size={13} className="text-blue-600" />
                            )}
                          </div>
                          <div className="flex-1 min-w-0">
                            <div className="text-sm font-medium text-gray-900 truncate">{record.fullName}</div>
                            <div className="text-xs text-gray-400 truncate mt-0.5">{record.email}</div>
                          </div>
                          {selected?.id === record.id
                            ? <div className="w-1.5 h-1.5 rounded-full bg-blue-500 flex-shrink-0" />
                            : <ChevronRight size={13} className="text-gray-300 flex-shrink-0" />
                          }
                        </button>
                      </li>
                    ))}
                  </ul>
                )}
              </div>
            )}
          </div>

          {/* Update email card */}
          {selected && (
            <div className="bg-white border border-gray-200 rounded-xl shadow-sm p-5 space-y-4">
              <p className="text-xs font-semibold text-gray-500 uppercase tracking-wider">Update Email</p>

              {/* Selected person */}
              <div className="flex items-center gap-3 p-3 bg-gray-50 rounded-lg border border-gray-100">
                <div className="w-10 h-10 rounded-full bg-blue-100 flex items-center justify-center flex-shrink-0">
                  {selected.type === "candidate"
                    ? <User size={16} className="text-blue-600" />
                    : <Briefcase size={16} className="text-blue-600" />
                  }
                </div>
                <div className="min-w-0">
                  <div className="text-sm font-semibold text-gray-900 truncate">{selected.fullName}</div>
                  <div className="flex items-center gap-1.5 mt-0.5">
                    <span className={`inline-flex items-center gap-1 px-1.5 py-0.5 rounded text-[10px] font-medium ${
                      selected.type === "candidate" ? "bg-blue-50 text-blue-700" : "bg-purple-50 text-purple-700"
                    }`}>
                      {selected.type}
                    </span>
                    {selected.employeeNo && (
                      <span className="text-xs text-gray-400">#{selected.employeeNo}</span>
                    )}
                  </div>
                  <div className="flex items-center gap-1 mt-1 text-xs text-gray-500">
                    <Mail size={10} />
                    <span className="truncate">{selected.email}</span>
                  </div>
                </div>
              </div>

              <div className="space-y-1.5">
                <label className="text-xs font-medium text-gray-700">New Email Address</label>
                <input
                  type="email"
                  value={newEmail}
                  onChange={(e) => setNewEmail(e.target.value)}
                  placeholder="new@example.com"
                  className="w-full px-3 py-2.5 text-sm border border-gray-200 rounded-lg bg-gray-50 focus:bg-white focus:outline-none focus:ring-2 focus:ring-blue-500 transition-colors"
                />
              </div>

              {selected.type === "employee" && (
                <div className="flex items-start gap-2 text-xs text-amber-700 bg-amber-50 border border-amber-200 rounded-lg px-3 py-2.5">
                  <AlertTriangle size={12} className="flex-shrink-0 mt-0.5" />
                  <span>Updates employee, linked candidate, and user records.</span>
                </div>
              )}

              <button
                onClick={() => handleUpdate()}
                disabled={updating || !newEmail.trim() || newEmail.trim() === selected.email}
                className="w-full py-2.5 px-4 bg-blue-600 text-white text-sm font-semibold rounded-lg hover:bg-blue-700 active:bg-blue-800 disabled:opacity-40 disabled:cursor-not-allowed flex items-center justify-center gap-2 transition-colors shadow-sm"
              >
                {updating ? <Loader2 size={14} className="animate-spin" /> : <Mail size={14} />}
                Update Email
              </button>
            </div>
          )}

          {/* Post-update follow-up card */}
          {postUpdate.visible && (
            <div className="bg-white border border-green-200 rounded-xl shadow-sm p-5 space-y-4">
              <div className="flex items-center gap-2">
                <div className="w-8 h-8 rounded-full bg-green-100 flex items-center justify-center">
                  <CheckCircle size={16} className="text-green-600" />
                </div>
                <div>
                  <div className="text-sm font-semibold text-gray-900">Email Updated</div>
                  <div className="text-xs text-gray-500 truncate">{postUpdate.newEmail}</div>
                </div>
              </div>

              <div className="h-px bg-gray-100" />

              <div>
                <p className="text-xs text-gray-500 mb-3">Send follow-up emails to the new address:</p>
                <div className="flex flex-col gap-2">
                  {postUpdate.isCandidate && (
                    <button
                      onClick={handleResendOfferLetter}
                      disabled={resendingOffer}
                      className="w-full flex items-center gap-2.5 px-3 py-2.5 bg-gray-50 border border-gray-200 rounded-lg text-sm text-gray-700 hover:bg-gray-100 disabled:opacity-50 transition-colors"
                    >
                      {resendingOffer ? <Loader2 size={14} className="animate-spin text-gray-400" /> : <RefreshCw size={14} className="text-gray-400" />}
                      <span className="font-medium">Resend Offer Letter</span>
                    </button>
                  )}
                  <button
                    onClick={handleResendPasswordReset}
                    disabled={resendingReset}
                    className="w-full flex items-center gap-2.5 px-3 py-2.5 bg-gray-50 border border-gray-200 rounded-lg text-sm text-gray-700 hover:bg-gray-100 disabled:opacity-50 transition-colors"
                  >
                    {resendingReset ? <Loader2 size={14} className="animate-spin text-gray-400" /> : <KeyRound size={14} className="text-gray-400" />}
                    <span className="font-medium">Send Password Reset</span>
                  </button>
                </div>
              </div>
            </div>
          )}
        </div>

        {/* ── RIGHT: history panel ── */}
        <div className="bg-white border border-gray-200 rounded-xl shadow-sm flex flex-col min-h-0">

          {/* History header */}
          <div className="px-5 py-4 border-b border-gray-100 flex flex-col sm:flex-row sm:items-center gap-3">
            <div className="flex items-center gap-2 flex-1">
              <History size={15} className="text-gray-400" />
              <span className="text-sm font-semibold text-gray-700">Email Update History</span>
              {historyTotal > 0 && (
                <span className="ml-1 px-2 py-0.5 text-xs font-medium bg-gray-100 text-gray-500 rounded-full">{historyTotal}</span>
              )}
            </div>
            <div className="flex items-center gap-2">
              <select
                value={historyType}
                onChange={(e) => { setHistoryType(e.target.value); setHistoryPage(1); void fetchHistory(1, historySearch, e.target.value); }}
                className="text-xs border border-gray-200 rounded-lg px-2.5 py-1.5 bg-gray-50 focus:outline-none focus:ring-2 focus:ring-blue-500"
              >
                <option value="">All types</option>
                <option value="candidate">Candidate</option>
                <option value="employee">Employee</option>
              </select>
              <div className="relative">
                <Search size={12} className="absolute left-2.5 top-1/2 -translate-y-1/2 text-gray-400 pointer-events-none" />
                <input
                  type="text"
                  value={historySearch}
                  onChange={(e) => handleHistorySearchChange(e.target.value)}
                  placeholder="Search…"
                  className="pl-7 pr-7 py-1.5 text-xs border border-gray-200 rounded-lg bg-gray-50 w-40 focus:outline-none focus:ring-2 focus:ring-blue-500"
                />
                {historySearch && (
                  <button type="button" onClick={() => handleHistorySearchChange("")} className="absolute right-2 top-1/2 -translate-y-1/2 text-gray-400 hover:text-gray-600">
                    <X size={11} />
                  </button>
                )}
              </div>
            </div>
          </div>

          {/* History body */}
          <div className="flex-1 overflow-auto">
            {historyLoading ? (
              <div className="h-full flex items-center justify-center py-20">
                <Loader2 size={20} className="animate-spin text-gray-300" />
              </div>
            ) : history.length === 0 ? (
              <div className="h-full flex flex-col items-center justify-center py-20 gap-3">
                <div className="w-12 h-12 rounded-full bg-gray-100 flex items-center justify-center">
                  <History size={20} className="text-gray-300" />
                </div>
                <p className="text-sm text-gray-400">No email updates recorded yet.</p>
              </div>
            ) : (
              <table className="w-full text-sm">
                <thead className="sticky top-0 bg-white z-10">
                  <tr className="border-b border-gray-100">
                    <th className="px-5 py-3 text-left text-xs font-semibold text-gray-400 uppercase tracking-wider">Person</th>
                    <th className="px-5 py-3 text-left text-xs font-semibold text-gray-400 uppercase tracking-wider">Email Change</th>
                    <th className="px-5 py-3 text-left text-xs font-semibold text-gray-400 uppercase tracking-wider hidden lg:table-cell">Updated By</th>
                    <th className="px-5 py-3 text-left text-xs font-semibold text-gray-400 uppercase tracking-wider hidden md:table-cell">Date</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-gray-50">
                  {history.map((item) => (
                    <tr key={item.id} onClick={() => setSelectedHistory(item)} className="hover:bg-gray-50 transition-colors cursor-pointer">
                      <td className="px-5 py-3.5">
                        <div className="flex items-center gap-2.5">
                          <div className={`w-7 h-7 rounded-full flex items-center justify-center flex-shrink-0 ${
                            item.entityType === "candidate" ? "bg-blue-50" : "bg-purple-50"
                          }`}>
                            {item.entityType === "candidate"
                              ? <User size={12} className="text-blue-500" />
                              : <Briefcase size={12} className="text-purple-500" />
                            }
                          </div>
                          <div className="min-w-0">
                            <div className="text-sm font-medium text-gray-800 truncate">{item.entityName}</div>
                            <span className={`text-[10px] font-medium px-1.5 py-0.5 rounded ${
                              item.entityType === "candidate"
                                ? "bg-blue-50 text-blue-600"
                                : "bg-purple-50 text-purple-600"
                            }`}>
                              {item.entityType}
                            </span>
                          </div>
                        </div>
                      </td>
                      <td className="px-5 py-3.5">
                        <div className="space-y-0.5">
                          <div className="flex items-center gap-1.5 text-xs text-gray-400">
                            <span className="truncate max-w-[160px]">{item.oldEmail}</span>
                          </div>
                          <div className="flex items-center gap-1.5 text-xs">
                            <ArrowRight size={10} className="text-blue-400 flex-shrink-0" />
                            <span className="font-medium text-blue-700 truncate max-w-[160px]">{item.newEmail}</span>
                          </div>
                        </div>
                      </td>
                      <td className="px-5 py-3.5 hidden lg:table-cell">
                        <span className="text-xs text-gray-500">{item.updatedByEmail ?? "—"}</span>
                      </td>
                      <td className="px-5 py-3.5 hidden md:table-cell whitespace-nowrap">
                        <span className="text-xs text-gray-400">{new Date(item.createdAt).toLocaleString()}</span>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            )}
          </div>

          {/* History pagination */}
          {historyTotal > HISTORY_LIMIT && (
            <div className="px-5 py-3 border-t border-gray-100 flex items-center justify-between bg-gray-50 rounded-b-xl">
              <span className="text-xs text-gray-400">
                {(historyPage - 1) * HISTORY_LIMIT + 1}–{Math.min(historyPage * HISTORY_LIMIT, historyTotal)} of {historyTotal}
              </span>
              <div className="flex gap-1">
                <button
                  onClick={() => { const p = historyPage - 1; setHistoryPage(p); void fetchHistory(p, historySearch, historyType); }}
                  disabled={historyPage === 1}
                  className="px-2.5 py-1 rounded-md border border-gray-200 text-xs text-gray-500 hover:bg-white disabled:opacity-40 disabled:cursor-not-allowed transition-colors"
                >
                  <ChevronLeft size={13} />
                </button>
                <span className="px-3 py-1 text-xs text-gray-500 font-medium">
                  {historyPage} / {Math.ceil(historyTotal / HISTORY_LIMIT)}
                </span>
                <button
                  onClick={() => { const p = historyPage + 1; setHistoryPage(p); void fetchHistory(p, historySearch, historyType); }}
                  disabled={historyPage * HISTORY_LIMIT >= historyTotal}
                  className="px-2.5 py-1 rounded-md border border-gray-200 text-xs text-gray-500 hover:bg-white disabled:opacity-40 disabled:cursor-not-allowed transition-colors"
                >
                  <ChevronRight size={13} />
                </button>
              </div>
            </div>
          )}
        </div>
      </div>

      {/* History Detail Modal */}
      <Dialog open={!!selectedHistory} onOpenChange={(open) => { if (!open) { setSelectedHistory(null); setModalResendingOffer(false); setModalResendingReset(false); } }}>
        <DialogContent className="bg-white max-w-md">
          <DialogHeader>
            <DialogTitle className="text-gray-900 text-base">Email Update Details</DialogTitle>
          </DialogHeader>
          {selectedHistory && (
            <div className="space-y-4 mt-1">
              {/* Person */}
              <div className="flex items-center gap-3 p-3 bg-gray-50 rounded-lg border border-gray-100">
                <div className={`w-10 h-10 rounded-full flex items-center justify-center shrink-0 ${
                  selectedHistory.entityType === "candidate" ? "bg-blue-100" : "bg-purple-100"
                }`}>
                  {selectedHistory.entityType === "candidate"
                    ? <User size={16} className="text-blue-600" />
                    : <Briefcase size={16} className="text-purple-600" />
                  }
                </div>
                <div className="min-w-0">
                  <div className="text-sm font-semibold text-gray-900 truncate">{selectedHistory.entityName}</div>
                  <span className={`inline-block text-[10px] font-medium px-1.5 py-0.5 rounded mt-0.5 ${
                    selectedHistory.entityType === "candidate"
                      ? "bg-blue-50 text-blue-600"
                      : "bg-purple-50 text-purple-600"
                  }`}>
                    {selectedHistory.entityType}
                  </span>
                </div>
              </div>

              {/* Email change */}
              <div className="space-y-2">
                <p className="text-xs font-semibold text-gray-400 uppercase tracking-wider">Email Change</p>
                <div className="bg-gray-50 border border-gray-100 rounded-lg p-3 space-y-2">
                  <div>
                    <p className="text-[10px] text-gray-400 mb-0.5 uppercase font-medium">From</p>
                    <div className="flex items-center gap-2">
                      <Mail size={12} className="text-gray-400 shrink-0" />
                      <span className="text-sm text-gray-600 break-all">{selectedHistory.oldEmail}</span>
                    </div>
                  </div>
                  <div className="flex items-center gap-2 pl-4">
                    <ArrowRight size={12} className="text-blue-400" />
                  </div>
                  <div>
                    <p className="text-[10px] text-gray-400 mb-0.5 uppercase font-medium">To</p>
                    <div className="flex items-center gap-2">
                      <Mail size={12} className="text-blue-500 shrink-0" />
                      <span className="text-sm font-medium text-blue-700 break-all">{selectedHistory.newEmail}</span>
                    </div>
                  </div>
                </div>
              </div>

              {/* Meta */}
              <div className="grid grid-cols-2 gap-3">
                <div className="bg-gray-50 border border-gray-100 rounded-lg p-3">
                  <p className="text-[10px] text-gray-400 uppercase font-medium mb-1">Updated By</p>
                  <p className="text-xs text-gray-700 break-all">{selectedHistory.updatedByEmail ?? "—"}</p>
                </div>
                <div className="bg-gray-50 border border-gray-100 rounded-lg p-3">
                  <p className="text-[10px] text-gray-400 uppercase font-medium mb-1">Date &amp; Time</p>
                  <p className="text-xs text-gray-700">{new Date(selectedHistory.createdAt).toLocaleString()}</p>
                </div>
              </div>

              {/* Follow-up actions */}
              <div className="space-y-2 pt-1">
                <p className="text-xs font-semibold text-gray-400 uppercase tracking-wider">Send to new address</p>
                <div className="flex flex-col gap-2">
                  {selectedHistory.entityType === "candidate" && (
                    <button
                      onClick={async () => {
                        setModalResendingOffer(true);
                        try {
                          const res = await resendOfferLetter(selectedHistory.entityId);
                          toast.success(res.message);
                        } catch (err: any) {
                          toast.error(err?.message ?? "Failed to resend offer letter");
                        } finally {
                          setModalResendingOffer(false);
                        }
                      }}
                      disabled={modalResendingOffer}
                      className="w-full flex items-center gap-2.5 px-3 py-2.5 bg-gray-50 border border-gray-200 rounded-lg text-sm text-gray-700 hover:bg-gray-100 disabled:opacity-50 transition-colors"
                    >
                      {modalResendingOffer
                        ? <Loader2 size={14} className="animate-spin text-gray-400" />
                        : <RefreshCw size={14} className="text-gray-400" />}
                      <span className="font-medium">Resend Offer Letter</span>
                    </button>
                  )}
                  <button
                    onClick={async () => {
                      setModalResendingReset(true);
                      try {
                        const res = await resendPasswordReset(selectedHistory.newEmail);
                        toast.success(res.message);
                      } catch (err: any) {
                        toast.error(err?.message ?? "Failed to send password reset");
                      } finally {
                        setModalResendingReset(false);
                      }
                    }}
                    disabled={modalResendingReset}
                    className="w-full flex items-center gap-2.5 px-3 py-2.5 bg-gray-50 border border-gray-200 rounded-lg text-sm text-gray-700 hover:bg-gray-100 disabled:opacity-50 transition-colors"
                  >
                    {modalResendingReset
                      ? <Loader2 size={14} className="animate-spin text-gray-400" />
                      : <KeyRound size={14} className="text-gray-400" />}
                    <span className="font-medium">Send Password Reset</span>
                  </button>
                </div>
              </div>
            </div>
          )}
        </DialogContent>
      </Dialog>

      {/* Employee Sync Confirmation Dialog */}
      <AlertDialog open={showEmployeeConfirm} onOpenChange={setShowEmployeeConfirm}>
        <AlertDialogContent className="bg-white border border-gray-200 shadow-xl">
          <AlertDialogHeader>
            <AlertDialogTitle className="text-gray-900">Employee Record Found</AlertDialogTitle>
            <AlertDialogDescription asChild>
              <div className="text-sm text-gray-600 space-y-2">
                <p>
                  An employee record linked to email{" "}
                  <span className="font-semibold text-gray-800">{selected?.email}</span>
                  {employeeConflict?.employee?.fullName && (
                    <> for <span className="font-semibold text-gray-800">{employeeConflict.employee.fullName}</span></>
                  )}{" "}
                  was found.
                </p>
                <p>
                  The email will be updated to{" "}
                  <span className="font-semibold text-blue-700">{newEmail}</span>{" "}
                  in both the <strong>candidate</strong> and <strong>employee</strong> records to keep them in sync.
                </p>
              </div>
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogAction
              onClick={() => doUpdate(true)}
              className="bg-blue-600 hover:bg-blue-700 text-white"
            >
              Confirm &amp; Update Both
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </div>
  );
}
