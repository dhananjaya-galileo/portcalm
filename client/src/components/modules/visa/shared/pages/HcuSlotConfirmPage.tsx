"use client";

import React, { useState, useEffect, useCallback, useMemo, useRef } from "react";
import {
  CalendarCheck2,
  Clock,
  Eye,
  FileUp,
  Loader2,
  RefreshCw,
  Search,
  Upload,
  User,
  X,
  XCircle,
  AlertTriangle,
  Calendar as CalendarIcon,
} from "lucide-react";
import toast from "react-hot-toast";

import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { RadioGroup, RadioGroupItem } from "@/components/ui/radio-group";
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
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import PaginationComponent from "@/components/modules/division-head/ui/PaginationComponent";
import {
  getCandidatesForHcuSlotConfirm,
  getEmployeesForHcuSlotConfirm,
  getDependantsForHcuSlotConfirm,
  openHcuBookingDocument,
  type HcuSlotConfirmCandidate,
  type HcuSlotConfirmEmployee,
  type HcuSlotConfirmDependant,
} from "@/api/division-er";
import {
  uploadHcuBookingDetails,
  markHcuSlotNotAvailable,
} from "@/api/visa-team";
import {
  formatHealthCheckAppointmentTimesDisplay,
  getProposedHealthCheckTimeSlots,
} from "@/lib/healthCheckAppointmentTime";

/* -------------------------------------------------------------------------- */
/*  Constants                                                                  */
/* -------------------------------------------------------------------------- */

const ITEMS_PER_PAGE_OPTIONS = [10, 25, 50];
const DEFAULT_ITEMS_PER_PAGE = 25;
const BOOKING_UPLOAD_MAX_SIZE_BYTES = 5 * 1024 * 1024;
const ACCEPTED_BOOKING_MIME = /application\/pdf|image\/jpeg|image\/jpg|image\/png/i;

function validateBookingFile(file: File): string | null {
  const extOk = /\.(pdf|jpe?g|png)$/i.test(file.name);
  if (!ACCEPTED_BOOKING_MIME.test(file.type) && !extOk) {
    return "Please choose a PDF, JPG, or PNG file.";
  }
  if (file.size > BOOKING_UPLOAD_MAX_SIZE_BYTES) {
    return "Booking document must be 5 MB or less.";
  }
  return null;
}

/* -------------------------------------------------------------------------- */
/*  Helpers                                                                    */
/* -------------------------------------------------------------------------- */

function formatDate(val: string | null | undefined) {
  if (!val) return "—";
  try {
    return new Date(val).toLocaleDateString("en-US", {
      month: "short",
      day: "numeric",
      year: "numeric",
    });
  } catch {
    return "—";
  }
}

function formatDateTime(val: string | null | undefined) {
  if (!val) return "—";
  try {
    return new Date(val).toLocaleString("en-US", {
      month: "short",
      day: "numeric",
      year: "numeric",
      hour: "2-digit",
      minute: "2-digit",
    });
  } catch {
    return "—";
  }
}

/* -------------------------------------------------------------------------- */
/*  Local types                                                               */
/* -------------------------------------------------------------------------- */

type HcuRow = {
  id: string;
  fullName?: string | null;
  idLabel?: string | null;
  employeeLabel?: string | null;
  divisionCode?: string | null;
  subdivisionCode?: string | null;
  entryType?: string | null;
  arrivalDateTime?: string | null;
  hcuAppointmentConfirm?: boolean | null;
  visaImmigration?: Array<{
    id?: string;
    healthCheckAppointment?: string | null;
    healthCheckAppointmentTime?: string | null;
    hcuBookedAppointmentTime?: string | null;
    hcuAppointmentConfirm?: boolean | null;
  }>;
  documents?: Array<{ fileKey: string }>;
};

type DependantGroup = {
  employeeId: string;
  employee: HcuSlotConfirmDependant["employee"];
  items: HcuSlotConfirmDependant[];
};

/* -------------------------------------------------------------------------- */
/*  Page Component                                                             */
/* -------------------------------------------------------------------------- */

export default function HcuSlotConfirmPage() {
  /* ---- scope ---- */
  const [scope, setScope] = useState<"candidates" | "employees" | "dependants">("candidates");

  /* ---- data ---- */
  const [candidates, setCandidates] = useState<HcuSlotConfirmCandidate[]>([]);
  const [employees, setEmployees] = useState<HcuSlotConfirmEmployee[]>([]);
  const [dependants, setDependants] = useState<HcuSlotConfirmDependant[]>([]);
  const [loading, setLoading] = useState(true);
  const [statusCounts, setStatusCounts] = useState<{ pending: number; confirmed: number }>({
    pending: 0,
    confirmed: 0,
  });

  /* ---- pagination & filters ---- */
  const [activeTab, setActiveTab] = useState<"pending" | "confirmed">("pending");
  const [search, setSearch] = useState("");
  const [currentPage, setCurrentPage] = useState(1);
  const [itemsPerPage, setItemsPerPage] = useState(DEFAULT_ITEMS_PER_PAGE);
  const [totalCount, setTotalCount] = useState(0);
  const [totalPages, setTotalPages] = useState(1);

  /* ---- misc ---- */
  const [uploadingId, setUploadingId] = useState<string | null>(null);
  const [markingId, setMarkingId] = useState<string | null>(null);

  /* ---- booking upload modal ---- */
  const [bookingUploadModal, setBookingUploadModal] = useState<{
    open: boolean;
    candidate: HcuRow | null;
    selectedSlot: string;
    file: File | null;
  }>({ open: false, candidate: null, selectedSlot: "", file: null });

  const hcuBookingFileInputRef = useRef<HTMLInputElement>(null);
  const bookingFileDragDepthRef = useRef(0);
  const [bookingFileDragOver, setBookingFileDragOver] = useState(false);

  /* ---- slot not available modal ---- */
  const [slotNotAvailableModal, setSlotNotAvailableModal] = useState<{
    open: boolean;
    candidate: { id: string; fullName: string } | null;
  }>({ open: false, candidate: null });

  /* ---- dependant group form (all of an employee's dependants confirmed together) ---- */
  const [depFormState, setDepFormState] = useState<
    Record<string, { selectedSlot: string; file: File | null }>
  >({});
  const [groupSubmittingId, setGroupSubmittingId] = useState<string | null>(null);
  const [groupNotAvailableModal, setGroupNotAvailableModal] = useState<{
    open: boolean;
    group: DependantGroup | null;
  }>({ open: false, group: null });

  /* ------------------------------------------------------------------------ */
  /*  Fetch candidates                                                         */
  /* ------------------------------------------------------------------------ */

  const fetchCandidates = useCallback(async () => {
    setLoading(true);
    try {
      if (scope === "employees") {
        const res = await getEmployeesForHcuSlotConfirm({
          page: currentPage,
          limit: itemsPerPage,
          search: search.trim() || undefined,
          statusFilter: activeTab,
        });
        setEmployees(res.employees);
        setCandidates([]);
        setDependants([]);
        setStatusCounts(res.statusCounts);
        setTotalCount(res.pagination.totalCount);
        setTotalPages(res.pagination.totalPages);
      } else if (scope === "dependants") {
        const res = await getDependantsForHcuSlotConfirm({
          page: currentPage,
          limit: itemsPerPage,
          search: search.trim() || undefined,
          statusFilter: activeTab,
        });
        setDependants(res.dependants);
        setCandidates([]);
        setEmployees([]);
        setStatusCounts(res.statusCounts);
        setTotalCount(res.pagination.totalCount);
        setTotalPages(res.pagination.totalPages);
      } else {
        const res = await getCandidatesForHcuSlotConfirm({
          page: currentPage,
          limit: itemsPerPage,
          search: search.trim() || undefined,
          statusFilter: activeTab,
        });
        setCandidates(res.candidates);
        setEmployees([]);
        setDependants([]);
        setStatusCounts(res.statusCounts);
        setTotalCount(res.pagination.totalCount);
        setTotalPages(res.pagination.totalPages);
      }
    } catch {
      toast.error(`Failed to load ${scope}`);
      setCandidates([]);
      setEmployees([]);
      setDependants([]);
    } finally {
      setLoading(false);
    }
  }, [currentPage, itemsPerPage, search, activeTab, scope]);

  useEffect(() => {
    fetchCandidates();
  }, [fetchCandidates]);

  /* Reset to page 1 when filters change */
  useEffect(() => {
    setCurrentPage(1);
  }, [search, activeTab, itemsPerPage, scope]);

  /* ------------------------------------------------------------------------ */
  /*  Modal handlers                                                           */
  /* ------------------------------------------------------------------------ */

  const selfVi = (r: HcuRow) => r.visaImmigration?.[0];

  const openBookingUploadModal = (r: HcuRow) => {
    const vi = selfVi(r);
    const slots = getProposedHealthCheckTimeSlots(vi?.healthCheckAppointmentTime);
    bookingFileDragDepthRef.current = 0;
    setBookingFileDragOver(false);
    if (hcuBookingFileInputRef.current) hcuBookingFileInputRef.current.value = "";
    setBookingUploadModal({ open: true, candidate: r, selectedSlot: slots[0] ?? "", file: null });
  };

  const closeBookingUploadModal = () => {
    if (uploadingId) return;
    bookingFileDragDepthRef.current = 0;
    setBookingFileDragOver(false);
    if (hcuBookingFileInputRef.current) hcuBookingFileInputRef.current.value = "";
    setBookingUploadModal({ open: false, candidate: null, selectedSlot: "", file: null });
  };

  const setBookingFile = (file: File | null) => {
    if (!file) { setBookingUploadModal((p) => ({ ...p, file: null })); return; }
    const err = validateBookingFile(file);
    if (err) {
      toast.error(err); return;
    }
    setBookingUploadModal((p) => ({ ...p, file }));
  };

  const handleConfirmBookingUpload = async () => {
    const { candidate, selectedSlot, file } = bookingUploadModal;
    if (!candidate) return;
    if (!selectedSlot) { toast.error("Select the confirmed time slot"); return; }
    if (!file) { toast.error("Upload the booking confirmation document"); return; }
    setUploadingId(candidate.id);
    try {
      const res = await uploadHcuBookingDetails(candidate.id, file, scope === "employees" ? "EMPLOYEE" : scope === "dependants" ? "DEPENDANT" : "CANDIDATE", selectedSlot);
      if (res.success) {
        toast.success("HCU booking confirmed successfully");
        closeBookingUploadModal();
        fetchCandidates();
      } else {
        toast.error(res.message || "Upload failed");
      }
    } catch {
      toast.error("Upload failed");
    } finally {
      setUploadingId(null);
    }
  };

  const openSlotNotAvailableModal = (r: HcuRow) => {
    setSlotNotAvailableModal({ open: true, candidate: { id: r.id, fullName: r.fullName ?? "—" } });
  };

  const handleMarkSlotNotAvailable = async () => {
    if (!slotNotAvailableModal.candidate) return;
    const { id } = slotNotAvailableModal.candidate;
    setMarkingId(id);
    try {
      const res = await markHcuSlotNotAvailable(id, scope === "employees" ? "EMPLOYEE" : scope === "dependants" ? "DEPENDANT" : "CANDIDATE");
      if (res.success) {
        toast.success("Slot marked as not available — Division ER notified");
        setSlotNotAvailableModal({ open: false, candidate: null });
        fetchCandidates();
      } else {
        toast.error("Failed to mark slot as not available");
      }
    } catch (err) {
      toast.error(err instanceof Error && err.message ? err.message : "Failed to mark slot as not available");
    } finally {
      setMarkingId(null);
    }
  };

  /* ------------------------------------------------------------------------ */
  /*  Dependant groups — Visa Team must confirm all of an employee's          */
  /*  dependants together, not one at a time.                                 */
  /* ------------------------------------------------------------------------ */

  const dependantGroups: DependantGroup[] = useMemo(() => {
    if (scope !== "dependants") return [];
    const map = new Map<string, DependantGroup>();
    for (const d of dependants) {
      const key = d.employee?.id ?? d.id;
      if (!map.has(key)) map.set(key, { employeeId: key, employee: d.employee ?? null, items: [] });
      map.get(key)!.items.push(d);
    }
    return Array.from(map.values());
  }, [dependants, scope]);

  // Seed / carry over each dependant's slot + file selection as the list refreshes.
  useEffect(() => {
    if (scope !== "dependants") return;
    setDepFormState((prev) => {
      const next: typeof prev = {};
      for (const d of dependants) {
        const slots = getProposedHealthCheckTimeSlots(d.healthCheckAppointmentTime);
        next[d.id] = prev[d.id] ?? { selectedSlot: slots[0] ?? "", file: null };
      }
      return next;
    });
  }, [dependants, scope]);

  const setDepSlot = (dependantId: string, slot: string) => {
    setDepFormState((prev) => ({ ...prev, [dependantId]: { ...prev[dependantId], selectedSlot: slot } }));
  };

  const setDepFile = (dependantId: string, file: File | null) => {
    if (file) {
      const err = validateBookingFile(file);
      if (err) { toast.error(err); return; }
    }
    setDepFormState((prev) => ({ ...prev, [dependantId]: { ...prev[dependantId], file } }));
  };

  const handleConfirmGroupAll = async (group: DependantGroup) => {
    const pendingItems = group.items.filter((d) => !d.hcuAppointmentConfirm);
    if (pendingItems.length === 0) return;

    for (const d of pendingItems) {
      const state = depFormState[d.id];
      if (!state?.selectedSlot) {
        toast.error(`Select a confirmed slot for ${d.passportFullName ?? "each dependant"}`);
        return;
      }
      if (!state?.file) {
        toast.error(`Upload the booking document for ${d.passportFullName ?? "each dependant"}`);
        return;
      }
    }

    setGroupSubmittingId(group.employeeId);
    try {
      const results = await Promise.all(
        pendingItems.map((d) => {
          const state = depFormState[d.id]!;
          return uploadHcuBookingDetails(d.id, state.file!, "DEPENDANT", state.selectedSlot).catch(
            () => ({ success: false, message: "Upload failed" }) as { success: boolean; message?: string },
          );
        }),
      );
      const failedCount = results.filter((r) => !r.success).length;
      if (failedCount > 0) {
        toast.error(`${failedCount} of ${pendingItems.length} dependant(s) failed to confirm`);
      } else {
        toast.success("All dependant HCU slots confirmed");
      }
      fetchCandidates();
    } finally {
      setGroupSubmittingId(null);
    }
  };

  const handleMarkGroupNotAvailable = async () => {
    const group = groupNotAvailableModal.group;
    if (!group) return;
    const pendingItems = group.items.filter((d) => !d.hcuAppointmentConfirm);
    if (pendingItems.length === 0) {
      setGroupNotAvailableModal({ open: false, group: null });
      return;
    }
    setGroupSubmittingId(group.employeeId);
    try {
      await Promise.all(pendingItems.map((d) => markHcuSlotNotAvailable(d.id, "DEPENDANT")));
      toast.success("Marked as not available — Division ER notified");
      setGroupNotAvailableModal({ open: false, group: null });
      fetchCandidates();
    } catch {
      toast.error("Failed to mark slots as not available");
    } finally {
      setGroupSubmittingId(null);
    }
  };

  /* ------------------------------------------------------------------------ */
  /*  Unified rows                                                            */
  /* ------------------------------------------------------------------------ */

  const rows: HcuRow[] = scope === "employees"
    ? employees.map((e) => ({
        id: e.id,
        fullName: e.fullName,
        idLabel: e.employeeNo,
        employeeLabel: null,
        divisionCode: e.divisionCode,
        subdivisionCode: e.subdivisionCode,
        entryType: undefined,
        arrivalDateTime: e.arrivalDateTime,
        hcuAppointmentConfirm: e.hcuAppointmentConfirm,
        visaImmigration: e.visaImmigration,
        documents: e.documents,
      }))
    : scope === "dependants"
    ? dependants.map((d) => ({
        id: d.id,
        fullName: d.passportFullName,
        idLabel: d.passportNumber,
        employeeLabel: `${d.employee?.fullName ?? "—"}${d.employee?.employeeNo ? ` (${d.employee.employeeNo})` : ""}`,
        divisionCode: d.employee?.divisionCode,
        subdivisionCode: d.employee?.subdivisionCode,
        entryType: undefined,
        arrivalDateTime: d.arrivalDateTime,
        hcuAppointmentConfirm: d.hcuAppointmentConfirm,
        visaImmigration: [
          {
            id: d.id,
            healthCheckAppointment: d.healthCheckAppointment,
            healthCheckAppointmentTime: d.healthCheckAppointmentTime,
            hcuBookedAppointmentTime: d.hcuBookedAppointmentTime,
            hcuAppointmentConfirm: d.hcuAppointmentConfirm,
          },
        ],
        documents: d.documents,
      }))
    : candidates.map((c) => ({
        id: c.id,
        fullName: c.fullName,
        idLabel: c.employeeId ?? c.email,
        employeeLabel: null,
        divisionCode: c.divisionCode,
        subdivisionCode: c.subdivisionCode,
        entryType: c.entryType,
        arrivalDateTime: c.arrivalDateTime,
        hcuAppointmentConfirm: c.hcuAppointmentConfirm,
        visaImmigration: c.visaImmigration,
        documents: c.documents,
      }));

  /* ------------------------------------------------------------------------ */
  /*  Render: table                                                            */
  /* ------------------------------------------------------------------------ */

  const isConfirmedTab = activeTab === "confirmed";
  const scopeDisplayLabel = scope === "employees" ? "Employees" : scope === "dependants" ? "Dependants" : "Candidates";
  const scopeLabel = scopeDisplayLabel.toLowerCase();

  const renderCandidateTable = () => {
    if (loading) {
      return (
        <div className="flex flex-col items-center justify-center py-24">
          <Loader2 className="h-12 w-12 animate-spin text-blue-500 mb-4" />
          <p className="text-sm text-gray-500">Loading {scopeLabel}...</p>
        </div>
      );
    }

    if (rows.length === 0) {
      return (
        <div className="flex flex-col items-center justify-center py-20 text-center">
          <CalendarIcon className="h-16 w-16 text-gray-200 mb-4" />
          <h3 className="text-lg font-semibold text-gray-900">
            {isConfirmedTab ? `No confirmed ${scopeLabel}` : `No pending ${scopeLabel}`}
          </h3>
          <p className="text-sm text-gray-500 mt-2 max-w-sm">
            {isConfirmedTab
              ? `${scopeDisplayLabel} with confirmed HCU booking slots will appear here.`
              : `${scopeDisplayLabel} awaiting slot confirmation from Visa Team will appear here.`}
          </p>
        </div>
      );
    }

    return (
      <>
        <Table>
          <TableHeader>
            <TableRow className="bg-slate-50/80 hover:bg-slate-50/80">
              <TableHead className="font-semibold text-slate-700">SL No</TableHead>
              <TableHead className="font-semibold text-slate-700">{scopeDisplayLabel === "Employees" ? "Employee" : scopeDisplayLabel === "Dependants" ? "Dependant" : "Candidate"}</TableHead>
              <TableHead className="font-semibold text-slate-700">Division</TableHead>
              {scope === "candidates" && <TableHead className="font-semibold text-slate-700">Entry Type</TableHead>}
              <TableHead className="font-semibold text-slate-700">Arrival Date</TableHead>
              <TableHead className="font-semibold text-slate-700">Health Check</TableHead>
              <TableHead className="font-semibold text-slate-700">Status</TableHead>
              <TableHead className="text-right font-semibold text-slate-700">Action</TableHead>
            </TableRow>
          </TableHeader>
          <TableBody>
            {rows.map((c, index) => {
              const vi = selfVi(c);
              const slots = getProposedHealthCheckTimeSlots(vi?.healthCheckAppointmentTime);
              const fileKey = c.documents?.[0]?.fileKey;
              const arrival = c.arrivalDateTime;

              return (
                <TableRow
                  key={c.id}
                  className="border-b border-slate-100/80 hover:bg-slate-50/50 transition-colors"
                >
                  <TableCell className="text-sm text-gray-600">
                    {(currentPage - 1) * itemsPerPage + index + 1}
                  </TableCell>
                  <TableCell>
                    <div className="flex items-center gap-3">
                      <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-linear-to-br from-blue-500/10 to-indigo-500/10">
                        <User className="h-5 w-5 text-blue-600" />
                      </div>
                      <div>
                        <p className="font-medium text-gray-900">{c.fullName ?? "—"}</p>
                        <p className="text-xs text-gray-500">{c.idLabel ?? "—"}</p>
                        {c.employeeLabel && (
                          <p className="text-xs text-indigo-500">Employee: {c.employeeLabel}</p>
                        )}
                      </div>
                    </div>
                  </TableCell>
                  <TableCell className="text-sm text-gray-600">
                    {c.divisionCode ?? "—"}
                    {c.subdivisionCode && (
                      <span className="block text-xs text-gray-400">{c.subdivisionCode}</span>
                    )}
                  </TableCell>
                  {scope === "candidates" && (
                    <TableCell>
                      <Badge variant="outline" className="text-xs font-medium">
                        {c.entryType ?? "—"}
                      </Badge>
                    </TableCell>
                  )}
                  <TableCell className="text-sm font-medium">
                    {formatDateTime(arrival)}
                  </TableCell>
                  <TableCell className="text-sm">
                    <div className="flex flex-col gap-1">
                      <div>
                        <span className="font-medium">{formatDate(vi?.healthCheckAppointment)}</span>
                        {slots.length > 0 && (
                          <span className="text-gray-500 ml-1.5 text-xs">
                            ({formatHealthCheckAppointmentTimesDisplay(vi?.healthCheckAppointmentTime)})
                          </span>
                        )}
                      </div>
                      {c.hcuAppointmentConfirm && vi?.hcuBookedAppointmentTime && (
                        <span className="text-xs font-semibold text-emerald-700">
                          Confirmed slot: {vi.hcuBookedAppointmentTime}
                        </span>
                      )}
                    </div>
                  </TableCell>
                  <TableCell>
                    {c.hcuAppointmentConfirm ? (
                      <Badge className="bg-emerald-500/15 text-emerald-700 border-emerald-200">
                        Confirmed
                      </Badge>
                    ) : (
                      <Badge className="bg-amber-500/15 text-amber-700 border-amber-200">
                        Pending
                      </Badge>
                    )}
                  </TableCell>
                  <TableCell className="text-right">
                    <div className="flex items-center gap-2 justify-end flex-wrap">
                      {fileKey && (
                        <Button
                          size="sm"
                          variant="outline"
                          className="gap-2 border-slate-300 text-slate-700 hover:bg-slate-50"
                          onClick={() =>
                            openHcuBookingDocument(fileKey).catch(() =>
                              toast.error("Failed to open document"),
                            )
                          }
                        >
                          <Eye className="h-4 w-4" />
                          View Doc
                        </Button>
                      )}
                      {!c.hcuAppointmentConfirm && slots.length > 0 && (
                        <>
                          <Button
                            size="sm"
                            disabled={!!uploadingId}
                            onClick={() => openBookingUploadModal(c)}
                            className="gap-2 bg-emerald-600 hover:bg-emerald-700 text-white shadow-sm border-0 rounded-lg px-4 py-2 h-9 font-medium transition-all hover:shadow-md"
                          >
                            {uploadingId === c.id ? (
                              <Loader2 className="h-4 w-4 animate-spin" />
                            ) : (
                              <>
                                <FileUp className="h-4 w-4" />
                                <span>Confirm Slot</span>
                              </>
                            )}
                          </Button>
                          <Button
                            size="sm"
                            variant="outline"
                            disabled={!!markingId}
                            onClick={() => openSlotNotAvailableModal(c)}
                            className="gap-2 border-rose-300 text-rose-600 hover:bg-rose-50 rounded-lg px-4 py-2 h-9 font-medium"
                          >
                            {markingId === c.id ? (
                              <Loader2 className="h-4 w-4 animate-spin" />
                            ) : (
                              <>
                                <XCircle className="h-4 w-4" />
                                <span>Not Available</span>
                              </>
                            )}
                          </Button>
                        </>
                      )}
                      {!c.hcuAppointmentConfirm && slots.length === 0 && (
                        <span className="text-xs text-slate-400 italic">No slots proposed yet</span>
                      )}
                    </div>
                  </TableCell>
                </TableRow>
              );
            })}
          </TableBody>
        </Table>

        {totalCount > 0 && (
          <PaginationComponent
            currentPage={currentPage}
            totalPages={totalPages}
            itemsPerPage={itemsPerPage}
            totalItems={totalCount}
            onPageChange={setCurrentPage}
            onItemsPerPageChange={(v) => {
              setItemsPerPage(v);
              setCurrentPage(1);
            }}
            itemsPerPageOptions={ITEMS_PER_PAGE_OPTIONS}
            showItemsPerPage={true}
            showInfo={true}
          />
        )}
      </>
    );
  };

  const renderDependantGroups = () => {
    if (loading) {
      return (
        <div className="flex flex-col items-center justify-center py-24">
          <Loader2 className="h-12 w-12 animate-spin text-blue-500 mb-4" />
          <p className="text-sm text-gray-500">Loading dependants...</p>
        </div>
      );
    }

    if (dependantGroups.length === 0) {
      return (
        <div className="flex flex-col items-center justify-center py-20 text-center">
          <CalendarIcon className="h-16 w-16 text-gray-200 mb-4" />
          <h3 className="text-lg font-semibold text-gray-900">No pending dependants</h3>
          <p className="text-sm text-gray-500 mt-2 max-w-sm">
            Employees whose dependants are awaiting HCU slot confirmation will appear here, grouped
            by employee.
          </p>
        </div>
      );
    }

    return (
      <>
        <div className="divide-y divide-slate-100">
          {dependantGroups.map((group) => {
            const pendingItems = group.items.filter((d) => !d.hcuAppointmentConfirm);
            const confirmedCount = group.items.length - pendingItems.length;
            const isSubmitting = groupSubmittingId === group.employeeId;
            const allHaveSlots = pendingItems.every(
              (d) => getProposedHealthCheckTimeSlots(d.healthCheckAppointmentTime).length > 0,
            );

            return (
              <div key={group.employeeId} className="p-6">
                <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between mb-4">
                  <div className="flex items-center gap-3">
                    <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-linear-to-br from-indigo-500/10 to-blue-500/10">
                      <User className="h-5 w-5 text-indigo-600" />
                    </div>
                    <div>
                      <p className="font-medium text-gray-900">{group.employee?.fullName ?? "—"}</p>
                      <p className="text-xs text-gray-500">
                        {group.employee?.employeeNo ?? "—"}
                        {group.employee?.divisionCode ? ` · ${group.employee.divisionCode}` : ""}
                      </p>
                    </div>
                  </div>
                  <div className="flex items-center gap-2">
                    <Badge variant="outline" className="text-xs font-medium">
                      {group.items.length} dependant{group.items.length !== 1 ? "s" : ""}
                    </Badge>
                    <Badge className="bg-emerald-500/15 text-emerald-700 border-emerald-200 text-xs">
                      {confirmedCount}/{group.items.length} confirmed
                    </Badge>
                  </div>
                </div>

                <div className="overflow-x-auto rounded-xl border border-slate-200">
                  <Table>
                    <TableHeader>
                      <TableRow className="bg-slate-50/80 hover:bg-slate-50/80">
                        <TableHead className="font-semibold text-slate-700">Dependant</TableHead>
                        <TableHead className="font-semibold text-slate-700">Health Check</TableHead>
                        <TableHead className="font-semibold text-slate-700">Confirmed Slot</TableHead>
                        <TableHead className="font-semibold text-slate-700">Booking Document</TableHead>
                        <TableHead className="font-semibold text-slate-700">Status</TableHead>
                      </TableRow>
                    </TableHeader>
                    <TableBody>
                      {group.items.map((d) => {
                        const slots = getProposedHealthCheckTimeSlots(d.healthCheckAppointmentTime);
                        const fileKey = d.documents?.[0]?.fileKey;
                        const state = depFormState[d.id];
                        return (
                          <TableRow key={d.id} className="border-b border-slate-100/80 last:border-0">
                            <TableCell>
                              <p className="font-medium text-gray-900">{d.passportFullName ?? "—"}</p>
                              <p className="text-xs text-gray-500">{d.passportNumber ?? "—"}</p>
                            </TableCell>
                            <TableCell className="text-sm">
                              <span className="font-medium">{formatDate(d.healthCheckAppointment)}</span>
                              {slots.length === 0 && (
                                <p className="text-xs text-slate-400 italic mt-0.5">No slots proposed yet</p>
                              )}
                            </TableCell>
                            {d.hcuAppointmentConfirm ? (
                              <TableCell colSpan={2} className="text-sm">
                                <span className="text-xs font-semibold text-emerald-700">
                                  Confirmed slot: {d.hcuBookedAppointmentTime ?? "—"}
                                </span>
                              </TableCell>
                            ) : (
                              <>
                                <TableCell>
                                  {slots.length > 0 && (
                                    <RadioGroup
                                      value={state?.selectedSlot ?? ""}
                                      onValueChange={(v) => setDepSlot(d.id, v)}
                                      className="space-y-1.5"
                                    >
                                      {slots.map((slot) => (
                                        <label
                                          key={slot}
                                          htmlFor={`dep-${d.id}-slot-${slot}`}
                                          className="flex items-center gap-1.5 cursor-pointer text-xs"
                                        >
                                          <RadioGroupItem value={slot} id={`dep-${d.id}-slot-${slot}`} />
                                          <span className="font-medium text-slate-700">{slot}</span>
                                        </label>
                                      ))}
                                    </RadioGroup>
                                  )}
                                </TableCell>
                                <TableCell>
                                  {state?.file ? (
                                    <div className="flex items-center gap-1.5 text-xs">
                                      <span className="truncate max-w-[140px] text-slate-700">
                                        {state.file.name}
                                      </span>
                                      <Button
                                        type="button"
                                        variant="ghost"
                                        size="sm"
                                        className="h-6 w-6 p-0 text-slate-500 hover:text-slate-800"
                                        onClick={() => setDepFile(d.id, null)}
                                      >
                                        <X className="h-3.5 w-3.5" />
                                      </Button>
                                    </div>
                                  ) : (
                                    <label className="inline-flex items-center gap-1.5 text-xs text-emerald-700 cursor-pointer hover:underline">
                                      <Upload className="h-3.5 w-3.5" />
                                      Upload
                                      <input
                                        type="file"
                                        accept=".pdf,.jpg,.jpeg,.png,application/pdf,image/jpeg,image/png"
                                        className="hidden"
                                        onChange={(e) => setDepFile(d.id, e.target.files?.[0] ?? null)}
                                      />
                                    </label>
                                  )}
                                </TableCell>
                              </>
                            )}
                            <TableCell>
                              {d.hcuAppointmentConfirm ? (
                                <div className="flex items-center gap-2">
                                  <Badge className="bg-emerald-500/15 text-emerald-700 border-emerald-200">
                                    Confirmed
                                  </Badge>
                                  {fileKey && (
                                    <Button
                                      size="sm"
                                      variant="outline"
                                      className="h-7 px-2 text-xs gap-1 border-slate-300 text-slate-700 hover:bg-slate-50"
                                      onClick={() =>
                                        openHcuBookingDocument(fileKey).catch(() =>
                                          toast.error("Failed to open document"),
                                        )
                                      }
                                    >
                                      <Eye className="h-3.5 w-3.5" />
                                      View
                                    </Button>
                                  )}
                                </div>
                              ) : (
                                <Badge className="bg-amber-500/15 text-amber-700 border-amber-200">
                                  Pending
                                </Badge>
                              )}
                            </TableCell>
                          </TableRow>
                        );
                      })}
                    </TableBody>
                  </Table>
                </div>

                <div className="mt-4 flex items-center justify-end gap-2">
                  {pendingItems.length > 0 && !allHaveSlots && (
                    <span className="text-xs text-slate-400 italic mr-auto">
                      Waiting on Division ER to propose slots for all dependants
                    </span>
                  )}
                  {pendingItems.length > 0 && (
                    <>
                      <Button
                        size="sm"
                        variant="outline"
                        disabled={isSubmitting}
                        onClick={() => setGroupNotAvailableModal({ open: true, group })}
                        className="gap-2 border-rose-300 text-rose-600 hover:bg-rose-50 rounded-lg px-4 py-2 h-9 font-medium"
                      >
                        <XCircle className="h-4 w-4" />
                        <span>Mark All Not Available</span>
                      </Button>
                      <Button
                        size="sm"
                        disabled={isSubmitting || !allHaveSlots}
                        onClick={() => handleConfirmGroupAll(group)}
                        className="gap-2 bg-emerald-600 hover:bg-emerald-700 text-white shadow-sm border-0 rounded-lg px-4 py-2 h-9 font-medium transition-all hover:shadow-md"
                      >
                        {isSubmitting ? (
                          <Loader2 className="h-4 w-4 animate-spin" />
                        ) : (
                          <>
                            <FileUp className="h-4 w-4" />
                            <span>Confirm All ({pendingItems.length})</span>
                          </>
                        )}
                      </Button>
                    </>
                  )}
                </div>
              </div>
            );
          })}
        </div>

        {totalCount > 0 && (
          <PaginationComponent
            currentPage={currentPage}
            totalPages={totalPages}
            itemsPerPage={itemsPerPage}
            totalItems={totalCount}
            onPageChange={setCurrentPage}
            onItemsPerPageChange={(v) => {
              setItemsPerPage(v);
              setCurrentPage(1);
            }}
            itemsPerPageOptions={ITEMS_PER_PAGE_OPTIONS}
            showItemsPerPage={true}
            showInfo={true}
          />
        )}
      </>
    );
  };

  /* ------------------------------------------------------------------------ */
  /*  Root render                                                              */
  /* ------------------------------------------------------------------------ */

  return (
    <div className="min-h-screen bg-linear-to-b from-slate-50 to-white">
      <div className="mx-auto max-w-7xl px-4 py-8 sm:px-6 lg:px-8">
        {/* Header */}
        <div className="mb-8">
          <div className="flex flex-col gap-6 sm:flex-row sm:items-start sm:justify-between">
            <div className="flex items-center gap-4">
              <div className="flex h-12 w-12 shrink-0 items-center justify-center rounded-xl bg-linear-to-br from-emerald-500 to-teal-600 shadow-lg shadow-emerald-500/25">
                <CalendarCheck2 className="h-6 w-6 text-white" />
              </div>
              <div>
                <h1 className="text-2xl font-bold tracking-tight text-gray-900">
                  HCU Booking Confirmation
                </h1>
                <p className="text-sm text-gray-500 mt-0.5">
                  Confirm HCU slots or mark as unavailable for candidates proposed by Division ER.
                </p>
              </div>
            </div>
            <Button
              variant="outline"
              size="sm"
              onClick={fetchCandidates}
              disabled={loading}
              className="gap-2 border-slate-300 hover:bg-slate-50 shrink-0"
            >
              <RefreshCw className={`h-4 w-4 ${loading ? "animate-spin" : ""}`} />
              Refresh
            </Button>
          </div>
        </div>

        <div className="rounded-2xl border border-slate-200/80 bg-white shadow-sm shadow-slate-200/50 overflow-hidden">
          {/* Scope switcher */}
          <div className="border-b border-slate-200 bg-slate-50/30 px-6 pt-4 pb-3 flex gap-2">
            {(["candidates", "employees", "dependants"] as const).map((s) => (
              <button
                key={s}
                onClick={() => { setScope(s); setActiveTab("pending"); }}
                className={`px-5 py-2 rounded-lg text-sm font-medium transition-colors ${
                  scope === s
                    ? "bg-blue-600 text-white shadow-sm"
                    : "bg-slate-200/60 text-slate-600 hover:bg-slate-200"
                }`}
              >
                {s === "candidates" ? "Candidates" : s === "employees" ? "Employees" : "Dependants"}
              </button>
            ))}
          </div>

          <Tabs
            value={activeTab}
            onValueChange={(v) => setActiveTab(v as "pending" | "confirmed")}
            className="w-full"
          >
            <div className="border-b border-slate-200 bg-slate-50/50 px-6 pt-4 pb-3">
              <TabsList className="grid w-full max-w-md grid-cols-2 h-12 bg-slate-200/60 p-1 rounded-xl">
                <TabsTrigger
                  value="pending"
                  className="gap-2 data-[state=active]:bg-white data-[state=active]:shadow-md data-[state=active]:rounded-lg font-medium"
                >
                  <Clock className="h-4 w-4" />
                  Pending ({statusCounts.pending})
                </TabsTrigger>
                <TabsTrigger
                  value="confirmed"
                  className="gap-2 data-[state=active]:bg-white data-[state=active]:shadow-md data-[state=active]:rounded-lg font-medium"
                >
                  <CalendarCheck2 className="h-4 w-4" />
                  Confirmed ({statusCounts.confirmed})
                </TabsTrigger>
              </TabsList>

              <div className="mt-4 flex flex-wrap items-center gap-3">
                <div className="relative">
                  <Search className="absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
                  <Input
                    placeholder="Search by name, email, employee ID..."
                    value={search}
                    onChange={(e) => setSearch(e.target.value)}
                    className="h-9 w-64 pl-9 border-slate-200 bg-white text-sm"
                  />
                </div>
                {search && (
                  <Button
                    variant="ghost"
                    size="sm"
                    onClick={() => setSearch("")}
                    className="h-9 text-slate-600 hover:text-slate-900"
                  >
                    <X className="h-4 w-4 mr-1" />
                    Clear
                  </Button>
                )}
              </div>
            </div>

            <TabsContent value="pending" className="mt-0 p-0">
              {scope === "dependants" ? renderDependantGroups() : renderCandidateTable()}
            </TabsContent>
            <TabsContent value="confirmed" className="mt-0 p-0">
              {renderCandidateTable()}
            </TabsContent>
          </Tabs>
        </div>

        {/* ── Confirm Slot (Upload) Modal ── */}
        <Dialog
          open={bookingUploadModal.open}
          onOpenChange={(open) => { if (!open) closeBookingUploadModal(); }}
        >
          <DialogContent className="w-[calc(100vw-1.5rem)] max-w-lg bg-white rounded-2xl shadow-xl border border-slate-200 max-h-[90vh] overflow-y-auto p-0">
            <DialogHeader className="pb-4 border-b border-slate-100 bg-linear-to-br from-emerald-50 to-white p-4 sm:p-6">
              <DialogTitle className="text-xl font-semibold text-slate-800 flex items-center gap-2">
                <CalendarCheck2 className="h-5 w-5 text-emerald-600" />
                Confirm HCU Booking Slot
              </DialogTitle>
              <DialogDescription className="text-slate-600 mt-1">
                Select the confirmed time slot and upload the booking document for{" "}
                <span className="font-medium text-slate-800">
                  {bookingUploadModal.candidate?.fullName ?? "candidate"}
                </span>
              </DialogDescription>
            </DialogHeader>

            {bookingUploadModal.candidate && (() => {
              const vi = selfVi(bookingUploadModal.candidate);
              const slots = getProposedHealthCheckTimeSlots(vi?.healthCheckAppointmentTime);
              return (
                <div className="space-y-5 px-4 sm:px-6 sm:py-6">
                  {/* HC date summary */}
                  {vi?.healthCheckAppointment && (
                    <div className="flex items-center gap-2 rounded-lg border border-slate-100 bg-slate-50 px-3 py-2.5 text-sm text-slate-700">
                      <CalendarIcon className="h-4 w-4 text-slate-400 shrink-0" />
                      Health Check Date:{" "}
                      <span className="font-medium">{formatDate(vi.healthCheckAppointment)}</span>
                    </div>
                  )}

                  {/* Slot selection */}
                  <div className="space-y-2">
                    <Label className="text-sm font-medium text-slate-700">
                      Select Confirmed Slot <span className="text-red-500">*</span>
                    </Label>
                    {slots.length === 0 ? (
                      <p className="text-sm text-rose-600">
                        No slots have been proposed by Division ER yet.
                      </p>
                    ) : (
                      <RadioGroup
                        value={bookingUploadModal.selectedSlot}
                        onValueChange={(v) =>
                          setBookingUploadModal((p) => ({ ...p, selectedSlot: v }))
                        }
                        className="space-y-2"
                      >
                        {slots.map((slot) => (
                          <label
                            key={slot}
                            htmlFor={`slot-${slot}`}
                            className="flex items-center gap-2 rounded-lg border border-slate-200 bg-slate-50 px-3 py-2.5 cursor-pointer hover:bg-slate-100 transition-colors"
                          >
                            <RadioGroupItem value={slot} id={`slot-${slot}`} />
                            <span className="text-sm font-medium text-slate-700">{slot}</span>
                          </label>
                        ))}
                      </RadioGroup>
                    )}
                  </div>

                  {/* File upload */}
                  <div className="space-y-2">
                    <Label className="text-sm font-medium text-slate-700">
                      Booking Confirmation Document <span className="text-red-500">*</span>
                    </Label>
                    {bookingUploadModal.file ? (
                      <div className="flex items-center justify-between rounded-lg border border-slate-200 bg-slate-50 px-3 py-2">
                        <p className="text-xs text-slate-600 truncate pr-3">
                          {bookingUploadModal.file.name}
                        </p>
                        <Button
                          type="button"
                          variant="ghost"
                          size="sm"
                          onClick={() => {
                            setBookingUploadModal((p) => ({ ...p, file: null }));
                            if (hcuBookingFileInputRef.current) hcuBookingFileInputRef.current.value = "";
                          }}
                          className="h-7 px-2 text-slate-600 hover:text-slate-900"
                        >
                          Remove
                        </Button>
                      </div>
                    ) : (
                      <div
                        className={`flex cursor-pointer flex-col items-center justify-center gap-2 rounded-lg border-2 border-dashed p-6 text-center transition-colors ${
                          bookingFileDragOver
                            ? "border-emerald-400 bg-emerald-50"
                            : "border-slate-200 hover:border-slate-300"
                        }`}
                        onClick={() => hcuBookingFileInputRef.current?.click()}
                        onDragEnter={(e) => {
                          e.preventDefault();
                          bookingFileDragDepthRef.current++;
                          setBookingFileDragOver(true);
                        }}
                        onDragLeave={(e) => {
                          e.preventDefault();
                          bookingFileDragDepthRef.current--;
                          if (bookingFileDragDepthRef.current === 0) setBookingFileDragOver(false);
                        }}
                        onDragOver={(e) => e.preventDefault()}
                        onDrop={(e) => {
                          e.preventDefault();
                          bookingFileDragDepthRef.current = 0;
                          setBookingFileDragOver(false);
                          setBookingFile(e.dataTransfer.files[0] ?? null);
                        }}
                      >
                        <Upload className="h-8 w-8 text-slate-300" />
                        <p className="text-sm text-slate-500">
                          Drag & drop or{" "}
                          <span className="text-emerald-600 underline">browse</span>
                        </p>
                        <p className="text-xs text-slate-400">PDF, JPG, PNG — max 5 MB</p>
                      </div>
                    )}
                    <input
                      ref={hcuBookingFileInputRef}
                      type="file"
                      accept=".pdf,.jpg,.jpeg,.png,application/pdf,image/jpeg,image/png"
                      className="hidden"
                      onChange={(e) => setBookingFile(e.target.files?.[0] ?? null)}
                    />
                  </div>
                </div>
              );
            })()}

            <DialogFooter className="gap-2 border-t border-slate-100 px-4 py-4 sm:px-6 sm:flex-row flex-col-reverse">
              <Button
                variant="outline"
                onClick={closeBookingUploadModal}
                disabled={!!uploadingId}
                className="border-slate-300 rounded-lg w-full sm:w-auto"
              >
                Cancel
              </Button>
              <Button
                onClick={handleConfirmBookingUpload}
                disabled={
                  !!uploadingId ||
                  !bookingUploadModal.file ||
                  !bookingUploadModal.selectedSlot
                }
                className="bg-emerald-600 hover:bg-emerald-700 text-white rounded-lg px-5 shadow-sm w-full sm:w-auto"
              >
                {uploadingId ? (
                  <Loader2 className="h-4 w-4 animate-spin" />
                ) : (
                  <span>Confirm Booking</span>
                )}
              </Button>
            </DialogFooter>
          </DialogContent>
        </Dialog>

        {/* ── Slot Not Available Modal ── */}
        <Dialog
          open={slotNotAvailableModal.open}
          onOpenChange={(open) => {
            if (!open && !markingId) setSlotNotAvailableModal({ open: false, candidate: null });
          }}
        >
          <DialogContent className="sm:max-w-md bg-white rounded-2xl shadow-xl border border-slate-200">
            <DialogHeader className="pb-4 border-b border-slate-100 bg-linear-to-br from-rose-50 to-white">
              <DialogTitle className="text-xl font-semibold text-slate-800 flex items-center gap-2">
                <AlertTriangle className="h-5 w-5 text-rose-600" />
                Slot Not Available
              </DialogTitle>
              <DialogDescription className="text-slate-600 mt-1">
                This will notify Division ER that the proposed slots are not available for{" "}
                <span className="font-medium text-slate-800">
                  {slotNotAvailableModal.candidate?.fullName ?? "this candidate"}
                </span>
                . Division ER will need to propose new slots.
              </DialogDescription>
            </DialogHeader>
            <DialogFooter className="gap-2 pt-4 border-t border-slate-100">
              <Button
                variant="outline"
                onClick={() => setSlotNotAvailableModal({ open: false, candidate: null })}
                disabled={!!markingId}
                className="border-slate-300 rounded-lg"
              >
                Cancel
              </Button>
              <Button
                onClick={handleMarkSlotNotAvailable}
                disabled={!!markingId}
                className="bg-rose-600 hover:bg-rose-700 text-white rounded-lg px-5 shadow-sm"
              >
                {markingId ? (
                  <Loader2 className="h-4 w-4 animate-spin" />
                ) : (
                  <span>Mark as Not Available</span>
                )}
              </Button>
            </DialogFooter>
          </DialogContent>
        </Dialog>

        {/* ── Group Slot Not Available Modal (all pending dependants of an employee) ── */}
        <Dialog
          open={groupNotAvailableModal.open}
          onOpenChange={(open) => {
            if (!open && !groupSubmittingId) setGroupNotAvailableModal({ open: false, group: null });
          }}
        >
          <DialogContent className="sm:max-w-md bg-white rounded-2xl shadow-xl border border-slate-200">
            <DialogHeader className="pb-4 border-b border-slate-100 bg-linear-to-br from-rose-50 to-white">
              <DialogTitle className="text-xl font-semibold text-slate-800 flex items-center gap-2">
                <AlertTriangle className="h-5 w-5 text-rose-600" />
                Slot Not Available
              </DialogTitle>
              <DialogDescription className="text-slate-600 mt-1">
                This will notify Division ER that the proposed slots are not available for all{" "}
                {groupNotAvailableModal.group?.items.filter((d) => !d.hcuAppointmentConfirm).length}{" "}
                pending dependant(s) of{" "}
                <span className="font-medium text-slate-800">
                  {groupNotAvailableModal.group?.employee?.fullName ?? "this employee"}
                </span>
                . Division ER will need to propose new slots.
              </DialogDescription>
            </DialogHeader>
            <DialogFooter className="gap-2 pt-4 border-t border-slate-100">
              <Button
                variant="outline"
                onClick={() => setGroupNotAvailableModal({ open: false, group: null })}
                disabled={!!groupSubmittingId}
                className="border-slate-300 rounded-lg"
              >
                Cancel
              </Button>
              <Button
                onClick={handleMarkGroupNotAvailable}
                disabled={!!groupSubmittingId}
                className="bg-rose-600 hover:bg-rose-700 text-white rounded-lg px-5 shadow-sm"
              >
                {groupSubmittingId ? (
                  <Loader2 className="h-4 w-4 animate-spin" />
                ) : (
                  <span>Mark All as Not Available</span>
                )}
              </Button>
            </DialogFooter>
          </DialogContent>
        </Dialog>
      </div>
    </div>
  );
}
