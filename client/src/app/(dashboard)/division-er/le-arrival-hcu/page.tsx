"use client";

import React, { useState, useEffect, useCallback, useMemo } from "react";
import {
  AlertTriangle,
  CalendarCheck2,
  CheckCircle2,
  Clock,
  Eye,
  Loader2,
  Plane,
  RefreshCw,
  Search,
  User,
  X,
} from "lucide-react";
import toast from "react-hot-toast";

import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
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
import { Calendar as CalendarIcon } from "lucide-react";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import PaginationComponent from "@/components/modules/division-head/ui/PaginationComponent";
import { useRouter, usePathname } from "next/navigation";
import { useAuthStore } from "@/store/auth/auth.store";
import { Textarea } from "@/components/ui/textarea";
import {
  getLeVisaIssuedCandidates,
  getLeVisaIssuedEmployees,
  getLeVisaIssuedDependants,
  openHcuBookingDocument,
  updateFlightAndHealthCheck,
  markPersonArrived,
  markPersonNotArrived,
  approveArrivalDetails,
  rejectArrivalDetails,
  type LeVisaIssuedCandidate,
  type LeVisaIssuedEmployee,
  type LeVisaIssuedDependant,
} from "@/api/division-er";
import { uploadHcuBookingDetails } from "@/api/visa-team";
import {
  formatHealthCheckAppointmentTimesDisplay,
  getAvailableHealthCheckTimeSlots,
  healthCheckTimeSlotsMeetBuffer,
  joinHealthCheckTimeSlots,
  parseHealthCheckTimeSlots,
  pruneInvalidDownstreamHealthCheckSlots,
} from "@/lib/healthCheckAppointmentTime";

/* -------------------------------------------------------------------------- */
/*  Constants                                                                  */
/* -------------------------------------------------------------------------- */

const ITEMS_PER_PAGE_OPTIONS = [10, 25, 50];
const DEFAULT_ITEMS_PER_PAGE = 25;

const BOOKING_UPLOAD_ACCEPTED_TYPES = ["application/pdf", "image/jpeg"];
const BOOKING_UPLOAD_MAX_SIZE_BYTES = 5 * 1024 * 1024;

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

function dateToLocalYMD(date: Date): string {
  const y = date.getFullYear();
  const m = String(date.getMonth() + 1).padStart(2, "0");
  const d = String(date.getDate()).padStart(2, "0");
  return `${y}-${m}-${d}`;
}

function toYMD(d: string | null | undefined): string {
  if (!d) return "";
  try {
    return dateToLocalYMD(new Date(d));
  } catch {
    return "";
  }
}

function getHealthCheckBufferedDate(arrival: string | null | undefined): string {
  const arrivalYmd = toYMD(arrival);
  if (!arrivalYmd) return "";
  try {
    const date = new Date(`${arrivalYmd}T00:00:00`);
    if (Number.isNaN(date.getTime())) return "";
    date.setDate(date.getDate() + 7);
    return dateToLocalYMD(date);
  } catch {
    return "";
  }
}

function getWorkingDaysBetween(startDate: Date, endDate: Date): number {
  let count = 0;
  const cur = new Date(startDate);
  cur.setHours(0, 0, 0, 0);
  const end = new Date(endDate);
  end.setHours(0, 0, 0, 0);
  if (cur >= end) return 0;
  while (cur < end) {
    cur.setDate(cur.getDate() + 1);
    const day = cur.getDay();
    if (day !== 0 && day !== 6) count++;
  }
  return count;
}

/* -------------------------------------------------------------------------- */
/*  Unified row shape (candidates / employees / dependants)                   */
/* -------------------------------------------------------------------------- */

type HcuRow = {
  id: string;
  fullName: string;
  email: string | null;
  idLabel: string | null;
  employeeId: string | null;
  employeeLabel: string | null;
  divisionCode: string | null;
  subdivisionCode: string | null;
  hcuAppointmentConfirm: boolean | null;
  hcuSlotNotAvailable: boolean | null;
  arrivalDateTime?: string | null;
  arrivalDateToSriLanka?: string | null;
  arrivalTime?: string | null;
  arrivalStatus?: string | null;
  flightApprovalStatus?: string | null;
  flightRejectionReason?: string | null;
  hrbpConfirmed?: boolean | null;
  hrbpRejectionReason?: string | null;
  commencementDate?: string | null;
  landingEndorsementIssuedDate?: string | null;
  landingEndorsementReissuedDate?: string | null;
  flightNumber: string | null;
  healthCheckAppointment: string | null;
  healthCheckAppointmentTime: string | null;
  hcuBookedAppointmentTime: string | null;
  hcuBookingFileKey: string | null;
};

type DependantGroup = {
  employeeId: string;
  employeeLabel: string;
  divisionCode: string | null;
  subdivisionCode: string | null;
  items: HcuRow[];
};

/* -------------------------------------------------------------------------- */
/*  Page Component                                                             */
/* -------------------------------------------------------------------------- */

export default function LeArrivalHcuPage() {
  /* ---- scope (candidates vs employees vs dependants) ---- */
  const [scope, setScope] = useState<"candidates" | "employees" | "dependants">("candidates");

  /* ---- data ---- */
  const [candidates, setCandidates] = useState<LeVisaIssuedCandidate[]>([]);
  const [employees, setEmployees] = useState<LeVisaIssuedEmployee[]>([]);
  const [dependants, setDependants] = useState<LeVisaIssuedDependant[]>([]);
  const [scopeAssigned, setScopeAssigned] = useState(true);
  const [loading, setLoading] = useState(true);
  const [statusCounts, setStatusCounts] = useState<{ pending: number; booked: number; slotNotAvailable: number }>({
    pending: 0,
    booked: 0,
    slotNotAvailable: 0,
  });

  /* ---- pagination & filters ---- */
  const [activeTab, setActiveTab] = useState<"pending" | "booked" | "slot-not-available">("pending");
  const [search, setSearch] = useState("");
  const [currentPage, setCurrentPage] = useState(1);
  const [itemsPerPage, setItemsPerPage] = useState(DEFAULT_ITEMS_PER_PAGE);
  const [totalCount, setTotalCount] = useState(0);
  const [totalPages, setTotalPages] = useState(1);

  const router = useRouter();
  const pathname = usePathname();
  const auth = useAuthStore((s) => s.auth);
  const isDivisionHead =
    auth?.user?.role === "DIVISION_HEAD" || pathname?.includes("/division-head");

  /* ---- misc ---- */
  const [updatingId, setUpdatingId] = useState<string | null>(null);

  /* ---- PP-1006 modals ---- */
  const [markArrivedModal, setMarkArrivedModal] = useState<{
    open: boolean;
    row: HcuRow | null;
    actualDate: string;
    actualTime: string;
  }>({
    open: false,
    row: null,
    actualDate: "",
    actualTime: "",
  });

  const [notArrivedModal, setNotArrivedModal] = useState<{
    open: boolean;
    row: HcuRow | null;
    revisedArrivalDate: string;
    revisedArrivalTime: string;
    flightNumber: string;
    revisedHealthCheckDate: string;
    slot1: string;
    slot2: string;
    slot3: string;
  }>({
    open: false,
    row: null,
    revisedArrivalDate: "",
    revisedArrivalTime: "",
    flightNumber: "",
    revisedHealthCheckDate: "",
    slot1: "none",
    slot2: "none",
    slot3: "none",
  });

  const [rejectDetailsModal, setRejectDetailsModal] = useState<{
    open: boolean;
    row: HcuRow | null;
    reason: string;
  }>({
    open: false,
    row: null,
    reason: "",
  });

  const [advisoryModal, setAdvisoryModal] = useState<{
    open: boolean;
    workingDays: number;
    leExpiryDate: string;
    onProceed: () => void;
  }>({
    open: false,
    workingDays: 0,
    leExpiryDate: "",
    onProceed: () => { },
  });

  /* ---- booking modal ---- */
  const [bookingModal, setBookingModal] = useState<{
    open: boolean;
    candidate: HcuRow | null;
    arrivalDateTime: string;
    arrivalTime: string;
    flightNumber: string;
    departureDateTime: string;
    departureLocation: string;
    arrivalLocation: string;
  }>({
    open: false,
    candidate: null,
    arrivalDateTime: "",
    arrivalTime: "",
    flightNumber: "",
    departureDateTime: "",
    departureLocation: "",
    arrivalLocation: "Colombo",
  });
  const [bookingTicketFile, setBookingTicketFile] = useState<File | null>(null);

  /* ---- health check modal ---- */
  const [healthCheckModal, setHealthCheckModal] = useState<{
    open: boolean;
    candidate: HcuRow | null;
    healthCheckAppointment: string;
    healthCheckTimeSlot1: string;
    healthCheckTimeSlot2: string;
    healthCheckTimeSlot3: string;
  }>({
    open: false,
    candidate: null,
    healthCheckAppointment: "",
    healthCheckTimeSlot1: "",
    healthCheckTimeSlot2: "",
    healthCheckTimeSlot3: "",
  });

  const healthCheckBufferedDate = useMemo(() => {
    const arrival =
      healthCheckModal.candidate?.arrivalDateTime ??
      healthCheckModal.candidate?.arrivalDateToSriLanka;
    return getHealthCheckBufferedDate(arrival);
  }, [
    healthCheckModal.candidate?.arrivalDateTime,
    healthCheckModal.candidate?.arrivalDateToSriLanka,
  ]);

  /* ------------------------------------------------------------------------ */
  /*  Fetch candidates                                                         */
  /* ------------------------------------------------------------------------ */

  const fetchCandidates = useCallback(async () => {
    setLoading(true);
    try {
      if (scope === "employees") {
        const res = await getLeVisaIssuedEmployees({
          page: currentPage,
          limit: itemsPerPage,
          search: search.trim() || undefined,
          statusFilter: activeTab,
        });
        setEmployees(Array.isArray(res?.employees) ? res.employees : []);
        setCandidates([]);
        setDependants([]);
        setScopeAssigned(res?.scopeAssigned !== false);
        setTotalCount(res?.pagination?.totalCount ?? 0);
        setTotalPages(res?.pagination?.totalPages ?? 1);
        setStatusCounts(res?.statusCounts ?? { pending: 0, booked: 0, slotNotAvailable: 0 });
      } else if (scope === "dependants") {
        const res = await getLeVisaIssuedDependants({
          page: currentPage,
          limit: itemsPerPage,
          search: search.trim() || undefined,
          statusFilter: activeTab,
        });
        setDependants(Array.isArray(res?.dependants) ? res.dependants : []);
        setCandidates([]);
        setEmployees([]);
        setScopeAssigned(res?.scopeAssigned !== false);
        setTotalCount(res?.pagination?.totalCount ?? 0);
        setTotalPages(res?.pagination?.totalPages ?? 1);
        setStatusCounts(res?.statusCounts ?? { pending: 0, booked: 0, slotNotAvailable: 0 });
      } else {
        const res = await getLeVisaIssuedCandidates({
          page: currentPage,
          limit: itemsPerPage,
          search: search.trim() || undefined,
          statusFilter: activeTab,
        });
        setCandidates(Array.isArray(res?.candidates) ? res.candidates : []);
        setEmployees([]);
        setDependants([]);
        setScopeAssigned(res?.scopeAssigned !== false);
        setTotalCount(res?.pagination?.totalCount ?? 0);
        setTotalPages(res?.pagination?.totalPages ?? 1);
        setStatusCounts(res?.statusCounts ?? { pending: 0, booked: 0, slotNotAvailable: 0 });
      }
    } catch {
      toast.error("Failed to load data");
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

  const openBookingModal = (c: HcuRow) => {
    const arrival = c.arrivalDateTime ?? c.arrivalDateToSriLanka;
    setBookingModal({
      open: true,
      candidate: c,
      arrivalDateTime: toYMD(arrival),
      arrivalTime: c.arrivalTime ?? "",
      flightNumber: c.flightNumber ?? "",
      departureDateTime: "",
      departureLocation: "",
      arrivalLocation: "Colombo",
    });
    setBookingTicketFile(null);
  };

  const openHealthCheckModal = (c: HcuRow) => {
    const [s1, s2, s3] = parseHealthCheckTimeSlots(c.healthCheckAppointmentTime);
    const arrival = c.arrivalDateTime ?? c.arrivalDateToSriLanka;
    const bufferedDate = getHealthCheckBufferedDate(arrival);
    setHealthCheckModal({
      open: true,
      candidate: c,
      healthCheckAppointment: toYMD(c.healthCheckAppointment) || bufferedDate,
      healthCheckTimeSlot1: s1,
      healthCheckTimeSlot2: s2,
      healthCheckTimeSlot3: s3,
    });
  };

  const handleSaveBooking = async (skipAdvisory = false) => {
    const {
      candidate,
      arrivalDateTime,
      arrivalTime,
      flightNumber,
      departureDateTime,
      departureLocation,
      arrivalLocation,
    } = bookingModal;
    if (!candidate) return;
    if (!arrivalDateTime) {
      toast.error("Please enter arrival date");
      return;
    }

    if (candidate.commencementDate) {
      const commDate = new Date(candidate.commencementDate).toISOString().split("T")[0];
      if (arrivalDateTime < commDate) {
        toast.error(`Arrival date must be on or after Commencement Date (${commDate})`);
        return;
      }
    }

    const leIssued =
      candidate.landingEndorsementReissuedDate || candidate.landingEndorsementIssuedDate;
    if (leIssued) {
      const leExpiry = new Date(new Date(leIssued).getTime() + 30 * 24 * 60 * 60 * 1000);
      const leExpiryStr = leExpiry.toISOString().split("T")[0];
      if (arrivalDateTime > leExpiryStr) {
        toast.error(
          `Arrival date cannot be after the Landing Endorsement expiry date (${leExpiryStr}). Please start LE Reapply.`,
        );
        return;
      }
      const workingDays = getWorkingDaysBetween(new Date(arrivalDateTime), leExpiry);
      if (workingDays <= 3 && !skipAdvisory) {
        setAdvisoryModal({
          open: true,
          workingDays,
          leExpiryDate: leExpiryStr,
          onProceed: () => handleSaveBooking(true),
        });
        return;
      }
    }

    if (!bookingTicketFile && !candidate.hcuBookingFileKey) {
      toast.error("Please upload air/booking ticket (image or PDF)");
      return;
    }
    setUpdatingId(candidate.id);
    try {
      const res = (await updateFlightAndHealthCheck(candidate.id, {
        arrivalDateTime: arrivalDateTime || null,
        arrivalTime: arrivalTime || null,
        flightNumber: flightNumber || null,
        departureDateTime: departureDateTime || null,
        departureLocation: departureLocation || null,
        arrivalLocation: arrivalLocation || null,
        scope:
          scope === "employees"
            ? "EMPLOYEE"
            : scope === "dependants"
              ? "DEPENDANT"
              : "CANDIDATE",
      })) as { success?: boolean; message?: string };
      if (res?.success === false) {
        toast.error(res?.message || "Update failed");
        return;
      }
      if (bookingTicketFile) {
        const uploadRes = await uploadHcuBookingDetails(
          candidate.id,
          bookingTicketFile,
          scope === "employees" ? "EMPLOYEE" : scope === "dependants" ? "DEPENDANT" : "CANDIDATE",
        );
        if (!uploadRes.success) {
          toast.error(uploadRes.message || "Booking details saved, but ticket upload failed");
          return;
        }
        toast.success("Booking details and ticket uploaded");
      } else {
        toast.success("Booking details updated");
      }
      setBookingTicketFile(null);
      setBookingModal((p) => ({ ...p, open: false, candidate: null }));
      fetchCandidates();
    } catch (error) {
      toast.error((error as Error)?.message || "Failed to update");
    } finally {
      setUpdatingId(null);
    }
  };

  const handleOpenMarkArrived = (row: HcuRow) => {
    const today = new Date();
    const todayStr = dateToLocalYMD(today);
    const timeStr = `${String(today.getHours()).padStart(2, "0")}:${String(today.getMinutes()).padStart(2, "0")}`;
    setMarkArrivedModal({
      open: true,
      row,
      actualDate: todayStr,
      actualTime: timeStr,
    });
  };

  const handleMarkArrivedSubmit = async () => {
    if (!markArrivedModal.row) return;
    const { row, actualDate, actualTime } = markArrivedModal;
    setUpdatingId(row.id);
    try {
      const scopeType =
        scope === "employees" ? "EMPLOYEE" : scope === "dependants" ? "DEPENDANT" : "CANDIDATE";
      const actualDateTimeStr = actualTime ? `${actualDate}T${actualTime}:00` : actualDate;
      const res = (await markPersonArrived(row.id, scopeType, actualDateTimeStr)) as any;
      if (res?.success) {
        toast.success(`${row.fullName} marked as Arrived. Routed to HRBP for confirmation.`);
        setMarkArrivedModal({ open: false, row: null, actualDate: "", actualTime: "" });
        fetchCandidates();
      } else {
        toast.error(res?.message || "Failed to mark as arrived");
      }
    } catch {
      toast.error("Failed to mark as arrived");
    } finally {
      setUpdatingId(null);
    }
  };

  const handleOpenNotArrived = (row: HcuRow) => {
    const [s1, s2, s3] = parseHealthCheckTimeSlots(row.healthCheckAppointmentTime);
    setNotArrivedModal({
      open: true,
      row,
      revisedArrivalDate: toYMD(row.arrivalDateTime),
      revisedArrivalTime: row.arrivalTime || "",
      flightNumber: row.flightNumber || "",
      revisedHealthCheckDate: toYMD(row.healthCheckAppointment),
      slot1: s1 || "none",
      slot2: s2 || "none",
      slot3: s3 || "none",
    });
  };

  const handleMarkNotArrivedSubmit = async () => {
    if (!notArrivedModal.row) return;
    const { row, revisedArrivalDate, revisedArrivalTime, flightNumber, revisedHealthCheckDate, slot1, slot2, slot3 } = notArrivedModal;
    if (!revisedArrivalDate) {
      toast.error("Please enter revised arrival date");
      return;
    }
    if (row.commencementDate) {
      const commDate = new Date(row.commencementDate).toISOString().split("T")[0];
      if (revisedArrivalDate < commDate) {
        toast.error(`Arrival date must be on or after Commencement Date (${commDate})`);
        return;
      }
      if (revisedHealthCheckDate && revisedHealthCheckDate < commDate) {
        toast.error(`Health check date must be on or after Commencement Date (${commDate})`);
        return;
      }
    }
    const hcSlots = slot1 !== "none" && slot2 !== "none" && slot3 !== "none" ? joinHealthCheckTimeSlots(slot1, slot2, slot3) : undefined;
    setUpdatingId(row.id);
    try {
      const scopeType =
        scope === "employees" ? "EMPLOYEE" : scope === "dependants" ? "DEPENDANT" : "CANDIDATE";
      const res = (await markPersonNotArrived(row.id, {
        revisedArrivalDateTime: revisedArrivalDate,
        arrivalTime: revisedArrivalTime || undefined,
        flightNumber: flightNumber || undefined,
        revisedHealthCheckAppointment: revisedHealthCheckDate || undefined,
        revisedHealthCheckAppointmentTime: hcSlots,
        scope: scopeType,
      })) as any;
      if (res?.leReapplyTriggered) {
        toast.error(res?.message || "Revised date exceeds LE validity. Automatic LE Reapplication initiated.", { duration: 6000 });
        setNotArrivedModal({ open: false, row: null, revisedArrivalDate: "", revisedArrivalTime: "", flightNumber: "", revisedHealthCheckDate: "", slot1: "none", slot2: "none", slot3: "none" });
        fetchCandidates();
      } else if (res?.success) {
        toast.success(res?.message || "Revised details saved and routed to Division Head for approval.");
        setNotArrivedModal({ open: false, row: null, revisedArrivalDate: "", revisedArrivalTime: "", flightNumber: "", revisedHealthCheckDate: "", slot1: "none", slot2: "none", slot3: "none" });
        fetchCandidates();
      } else {
        toast.error(res?.message || "Failed to update arrival status");
      }
    } catch {
      toast.error("Failed to update arrival status");
    } finally {
      setUpdatingId(null);
    }
  };

  const handleApproveDetails = async (row: HcuRow) => {
    setUpdatingId(row.id);
    try {
      const scopeType =
        scope === "employees" ? "EMPLOYEE" : scope === "dependants" ? "DEPENDANT" : "CANDIDATE";
      const res = (await approveArrivalDetails(row.id, scopeType)) as any;
      if (res?.success) {
        toast.success(`Arrival details approved for ${row.fullName}`);
        fetchCandidates();
      } else {
        toast.error(res?.message || "Failed to approve arrival details");
      }
    } catch {
      toast.error("Failed to approve arrival details");
    } finally {
      setUpdatingId(null);
    }
  };

  const handleRejectDetailsSubmit = async () => {
    if (!rejectDetailsModal.row) return;
    if (!rejectDetailsModal.reason.trim()) {
      toast.error("Rejection reason is mandatory");
      return;
    }
    setUpdatingId(rejectDetailsModal.row.id);
    try {
      const scopeType =
        scope === "employees" ? "EMPLOYEE" : scope === "dependants" ? "DEPENDANT" : "CANDIDATE";
      const res = (await rejectArrivalDetails(rejectDetailsModal.row.id, rejectDetailsModal.reason.trim(), scopeType)) as any;
      if (res?.success) {
        toast.success(`Arrival details rejected for ${rejectDetailsModal.row.fullName}`);
        setRejectDetailsModal({ open: false, row: null, reason: "" });
        fetchCandidates();
      } else {
        toast.error(res?.message || "Failed to reject arrival details");
      }
    } catch {
      toast.error("Failed to reject arrival details");
    } finally {
      setUpdatingId(null);
    }
  };

  const handleMarkArrived = async (row: HcuRow) => {
    handleOpenMarkArrived(row);
  };

  const handleBookingFileChange = (event: React.ChangeEvent<HTMLInputElement>) => {
    const file = event.target.files?.[0] ?? null;
    if (!file) {
      setBookingTicketFile(null);
      return;
    }
    if (!BOOKING_UPLOAD_ACCEPTED_TYPES.includes(file.type)) {
      toast.error("Please upload only PDF, JPG, or JPEG files");
      event.target.value = "";
      return;
    }
    if (file.size > BOOKING_UPLOAD_MAX_SIZE_BYTES) {
      toast.error("File size must be 5MB or less");
      event.target.value = "";
      return;
    }
    setBookingTicketFile(file);
  };

  const closeBookingModal = () => {
    setBookingModal((p) => ({ ...p, open: false }));
    setBookingTicketFile(null);
  };

  const handleSaveHealthCheck = async () => {
    const {
      candidate,
      healthCheckAppointment,
      healthCheckTimeSlot1,
      healthCheckTimeSlot2,
      healthCheckTimeSlot3,
    } = healthCheckModal;
    if (!candidate) return;
    if (!healthCheckAppointment) {
      toast.error("Please enter health check appointment date");
      return;
    }
    if (candidate.commencementDate) {
      const commDate = new Date(candidate.commencementDate).toISOString().split("T")[0];
      if (healthCheckAppointment < commDate) {
        toast.error(`Health check date must be on or after Commencement Date (${commDate})`);
        return;
      }
    }
    const arrival = candidate.arrivalDateTime ?? candidate.arrivalDateToSriLanka;
    const bufferedDate = getHealthCheckBufferedDate(arrival);
    if (bufferedDate && healthCheckAppointment < bufferedDate) {
      toast.error(`Health check date must be on or after ${bufferedDate}`);
      return;
    }
    if (
      !healthCheckTimeSlot1 ||
      !healthCheckTimeSlot2 ||
      !healthCheckTimeSlot3 ||
      healthCheckTimeSlot1 === "none" ||
      healthCheckTimeSlot2 === "none" ||
      healthCheckTimeSlot3 === "none"
    ) {
      toast.error("Please select all three health check time slots");
      return;
    }
    if (
      !healthCheckTimeSlotsMeetBuffer([
        healthCheckTimeSlot1,
        healthCheckTimeSlot2,
        healthCheckTimeSlot3,
      ])
    ) {
      toast.error("Each health check time slot must be at least 2 hours apart from the others");
      return;
    }
    const healthCheckAppointmentTime = joinHealthCheckTimeSlots(
      healthCheckTimeSlot1,
      healthCheckTimeSlot2,
      healthCheckTimeSlot3,
    );
    setUpdatingId(candidate.id);
    try {
      const res = (await updateFlightAndHealthCheck(candidate.id, {
        healthCheckAppointment: healthCheckAppointment || null,
        healthCheckAppointmentTime,
        scope: scope === "employees" ? "EMPLOYEE" : scope === "dependants" ? "DEPENDANT" : "CANDIDATE",
      })) as { success?: boolean; message?: string };
      if (res?.success !== false) {
        toast.success("Health check schedule updated");
        setHealthCheckModal((p) => ({ ...p, open: false, candidate: null }));
        fetchCandidates();
      } else {
        toast.error(res?.message || "Update failed");
      }
    } catch (error) {
      toast.error((error as Error)?.message || "Failed to update");
    } finally {
      setUpdatingId(null);
    }
  };

  /* ------------------------------------------------------------------------ */
  /*  Dependant groups — Division ER fills in booking / health check details  */
  /*  for all of an employee's dependants together, not one at a time.        */
  /* ------------------------------------------------------------------------ */

  type GroupBookingForm = {
    arrivalDateTime: string;
    flightNumber: string;
    departureDateTime: string;
    departureLocation: string;
    arrivalLocation: string;
    file: File | null;
  };
  type GroupHealthCheckForm = {
    healthCheckAppointment: string;
    healthCheckTimeSlot1: string;
    healthCheckTimeSlot2: string;
    healthCheckTimeSlot3: string;
  };

  const [groupBookingModal, setGroupBookingModal] = useState<{ open: boolean; group: DependantGroup | null }>({
    open: false,
    group: null,
  });
  const [groupBookingForm, setGroupBookingForm] = useState<Record<string, GroupBookingForm>>({});
  const [groupHealthCheckModal, setGroupHealthCheckModal] = useState<{ open: boolean; group: DependantGroup | null }>({
    open: false,
    group: null,
  });
  const [groupHealthCheckForm, setGroupHealthCheckForm] = useState<Record<string, GroupHealthCheckForm>>({});
  const [groupSubmitting, setGroupSubmitting] = useState(false);

  const openGroupBookingModal = (group: DependantGroup) => {
    const pending = group.items.filter((d) => !d.hcuAppointmentConfirm && !d.arrivalDateTime);
    const seed: Record<string, GroupBookingForm> = {};
    for (const d of pending) {
      seed[d.id] = {
        arrivalDateTime: toYMD(d.arrivalDateTime),
        flightNumber: d.flightNumber ?? "",
        departureDateTime: "",
        departureLocation: "",
        arrivalLocation: "Colombo",
        file: null,
      };
    }
    setGroupBookingForm(seed);
    setGroupBookingModal({ open: true, group });
  };

  const closeGroupBookingModal = () => {
    if (groupSubmitting) return;
    setGroupBookingModal({ open: false, group: null });
    setGroupBookingForm({});
  };

  const handleSaveGroupBooking = async () => {
    const group = groupBookingModal.group;
    if (!group) return;
    const entries = Object.entries(groupBookingForm);
    for (const [, form] of entries) {
      if (!form.arrivalDateTime) {
        toast.error("Please enter an arrival date for every dependant");
        return;
      }
      if (!form.file) {
        toast.error("Please upload an air/booking ticket for every dependant");
        return;
      }
    }
    setGroupSubmitting(true);
    try {
      const results = await Promise.all(
        entries.map(async ([dependantId, form]) => {
          try {
            const res = (await updateFlightAndHealthCheck(dependantId, {
              arrivalDateTime: form.arrivalDateTime || null,
              flightNumber: form.flightNumber || null,
              departureDateTime: form.departureDateTime || null,
              departureLocation: form.departureLocation || null,
              arrivalLocation: form.arrivalLocation || null,
              scope: "DEPENDANT",
            })) as { success?: boolean };
            if (res?.success === false) return false;
            const uploadRes = await uploadHcuBookingDetails(dependantId, form.file!, "DEPENDANT");
            return uploadRes.success;
          } catch {
            return false;
          }
        }),
      );
      const failedCount = results.filter((r) => !r).length;
      if (failedCount > 0) {
        toast.error(`${failedCount} of ${entries.length} dependant(s) failed to save`);
      } else {
        toast.success("Booking details saved for all dependants");
        closeGroupBookingModal();
      }
      fetchCandidates();
    } finally {
      setGroupSubmitting(false);
    }
  };

  const openGroupHealthCheckModal = (group: DependantGroup) => {
    const pending = group.items.filter(
      (d) => !d.hcuAppointmentConfirm && (d.hcuSlotNotAvailable || !d.healthCheckAppointment || !d.healthCheckAppointmentTime),
    );
    const seed: Record<string, GroupHealthCheckForm> = {};
    for (const d of pending) {
      const arrival = d.arrivalDateTime ?? d.arrivalDateToSriLanka;
      const bufferedDate = getHealthCheckBufferedDate(arrival);
      const [s1, s2, s3] = parseHealthCheckTimeSlots(d.healthCheckAppointmentTime);
      seed[d.id] = {
        healthCheckAppointment: bufferedDate || toYMD(d.healthCheckAppointment),
        healthCheckTimeSlot1: s1,
        healthCheckTimeSlot2: s2,
        healthCheckTimeSlot3: s3,
      };
    }
    setGroupHealthCheckForm(seed);
    setGroupHealthCheckModal({ open: true, group });
  };

  const closeGroupHealthCheckModal = () => {
    if (groupSubmitting) return;
    setGroupHealthCheckModal({ open: false, group: null });
    setGroupHealthCheckForm({});
  };

  const handleSaveGroupHealthCheck = async () => {
    const group = groupHealthCheckModal.group;
    if (!group) return;
    const entries = Object.entries(groupHealthCheckForm);
    const itemById = new Map(group.items.map((d) => [d.id, d]));

    for (const [dependantId, form] of entries) {
      const d = itemById.get(dependantId);
      if (!form.healthCheckAppointment) {
        toast.error("Please enter a health check appointment date for every dependant");
        return;
      }
      const arrival = d?.arrivalDateTime ?? d?.arrivalDateToSriLanka;
      const bufferedDate = getHealthCheckBufferedDate(arrival);
      if (bufferedDate && form.healthCheckAppointment < bufferedDate) {
        toast.error(`Health check date must be on or after ${bufferedDate} for ${d?.fullName ?? "a dependant"}`);
        return;
      }
      if (
        !form.healthCheckTimeSlot1 ||
        !form.healthCheckTimeSlot2 ||
        !form.healthCheckTimeSlot3 ||
        form.healthCheckTimeSlot1 === "none" ||
        form.healthCheckTimeSlot2 === "none" ||
        form.healthCheckTimeSlot3 === "none"
      ) {
        toast.error("Please select all three health check time slots for every dependant");
        return;
      }
      if (
        !healthCheckTimeSlotsMeetBuffer([
          form.healthCheckTimeSlot1,
          form.healthCheckTimeSlot2,
          form.healthCheckTimeSlot3,
        ])
      ) {
        toast.error(`Health check time slots must be at least 2 hours apart for ${d?.fullName ?? "a dependant"}`);
        return;
      }
    }

    setGroupSubmitting(true);
    try {
      const results = await Promise.all(
        entries.map(async ([dependantId, form]) => {
          try {
            const healthCheckAppointmentTime = joinHealthCheckTimeSlots(
              form.healthCheckTimeSlot1,
              form.healthCheckTimeSlot2,
              form.healthCheckTimeSlot3,
            );
            const res = (await updateFlightAndHealthCheck(dependantId, {
              healthCheckAppointment: form.healthCheckAppointment || null,
              healthCheckAppointmentTime,
              scope: "DEPENDANT",
            })) as { success?: boolean };
            return res?.success !== false;
          } catch {
            return false;
          }
        }),
      );
      const failedCount = results.filter((r) => !r).length;
      if (failedCount > 0) {
        toast.error(`${failedCount} of ${entries.length} dependant(s) failed to save`);
      } else {
        toast.success("Health check schedule saved for all dependants");
        closeGroupHealthCheckModal();
      }
      fetchCandidates();
    } finally {
      setGroupSubmitting(false);
    }
  };

  /* ------------------------------------------------------------------------ */
  /*  Render: candidate table                                                  */
  /* ------------------------------------------------------------------------ */

  const isBookedTab = activeTab === "booked";
  const isSlotNotAvailableTab = activeTab === "slot-not-available";
  const isEmployeeScope = scope === "employees";
  const isDependantScope = scope === "dependants";

  // Unified row data regardless of scope
  const rows: HcuRow[] = isEmployeeScope
    ? employees.map((e) => ({
      id: e.id,
      fullName: e.fullName,
      email: e.email,
      idLabel: e.employeeNo,
      employeeId: null,
      employeeLabel: null,
      divisionCode: e.divisionCode,
      subdivisionCode: e.subdivisionCode,
      hcuAppointmentConfirm: e.hcuAppointmentConfirm,
      hcuSlotNotAvailable: e.hcuSlotNotAvailable,
      arrivalDateTime: e.arrivalDateTime,
      arrivalDateToSriLanka: null,
      flightNumber: e.flightNumber,
      flightApprovalStatus: e.flightApprovalStatus,
      flightRejectionReason: e.flightRejectionReason,
      arrivalStatus: e.arrivalStatus,
      hrbpConfirmed: e.hrbpConfirmed,
      hrbpRejectionReason: e.hrbpRejectionReason ?? null,
      commencementDate: e.commencementDate,
      landingEndorsementIssuedDate: e.landingEndorsementIssuedDate,
      landingEndorsementReissuedDate: e.landingEndorsementReissuedDate,
      healthCheckAppointment: e.healthCheckAppointment,
      healthCheckAppointmentTime: e.healthCheckAppointmentTime,
      hcuBookedAppointmentTime: e.hcuBookedAppointmentTime,
      hcuBookingFileKey: null,
    }))
    : isDependantScope
      ? dependants.map((d) => ({
        id: d.id,
        fullName: d.passportFullName,
        email: null,
        idLabel: d.passportNumber,
        employeeId: d.employee?.id ?? null,
        employeeLabel: `${d.employee?.fullName ?? "—"}${d.employee?.employeeNo ? ` (${d.employee.employeeNo})` : ""}`,
        divisionCode: d.employee?.divisionCode ?? null,
        subdivisionCode: d.employee?.subdivisionCode ?? null,
        hcuAppointmentConfirm: d.hcuAppointmentConfirm,
        hcuSlotNotAvailable: d.hcuSlotNotAvailable,
        arrivalDateTime: d.arrivalDateTime,
        arrivalDateToSriLanka: null,
        flightNumber: d.flightNumber,
        flightApprovalStatus: (d as any).flightApprovalStatus ?? null,
        flightRejectionReason: (d as any).flightRejectionReason ?? null,
        arrivalStatus: (d as any).arrivalStatus ?? null,
        hrbpConfirmed: (d as any).hrbpConfirmed ?? null,
        hrbpRejectionReason: (d as any).hrbpRejectionReason ?? null,
        commencementDate: null,
        landingEndorsementIssuedDate: (d as any).landingEndorsementIssuedDate ?? null,
        landingEndorsementReissuedDate: (d as any).landingEndorsementReissuedDate ?? null,
        healthCheckAppointment: d.healthCheckAppointment,
        healthCheckAppointmentTime: d.healthCheckAppointmentTime,
        hcuBookedAppointmentTime: d.hcuBookedAppointmentTime,
        hcuBookingFileKey: null,
      }))
      : candidates.map((c) => ({
        id: c.id,
        fullName: c.fullName,
        email: c.email,
        idLabel: c.employeeId,
        employeeId: null,
        employeeLabel: null,
        divisionCode: c.divisionCode,
        subdivisionCode: c.subdivisionCode,
        hcuAppointmentConfirm: c.hcuAppointmentConfirm,
        hcuSlotNotAvailable: c.hcuSlotNotAvailable,
        arrivalDateTime: c.arrivalDateTime,
        arrivalDateToSriLanka: c.arrivalDateToSriLanka,
        flightNumber: c.flightNumber,
        flightApprovalStatus: c.flightApprovalStatus,
        flightRejectionReason: c.flightRejectionReason,
        arrivalStatus: c.arrivalStatus,
        hrbpConfirmed: c.hrbpConfirmed,
        hrbpRejectionReason: c.hrbpRejectionReason ?? null,
        commencementDate: c.commencementDate,
        landingEndorsementIssuedDate: c.landingEndorsementIssuedDate,
        landingEndorsementReissuedDate: c.landingEndorsementReissuedDate,
        healthCheckAppointment: c.healthCheckAppointment,
        healthCheckAppointmentTime: c.healthCheckAppointmentTime,
        hcuBookedAppointmentTime: c.hcuBookedAppointmentTime,
        hcuBookingFileKey: c.hcuBookingFileKey,
      }));

  const dependantGroups: DependantGroup[] = useMemo(() => {
    if (!isDependantScope) return [];
    const map = new Map<string, DependantGroup>();
    for (const r of rows) {
      const key = r.employeeId ?? r.id;
      if (!map.has(key)) {
        map.set(key, {
          employeeId: key,
          employeeLabel: r.employeeLabel ?? "—",
          divisionCode: r.divisionCode,
          subdivisionCode: r.subdivisionCode,
          items: [],
        });
      }
      map.get(key)!.items.push(r);
    }
    return Array.from(map.values());
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [dependants, isDependantScope]);

  const renderCandidateTable = () => {
    if (loading) {
      return (
        <div className="flex flex-col items-center justify-center py-24">
          <Loader2 className="h-12 w-12 animate-spin text-blue-500 mb-4" />
          <p className="text-sm text-gray-500">Loading candidates...</p>
        </div>
      );
    }

    const scopeLabel = isEmployeeScope ? "Employees" : isDependantScope ? "Dependants" : "Candidates";
    const label = scopeLabel.toLowerCase();

    if (rows.length === 0) {
      return (
        <div className="flex flex-col items-center justify-center py-20 text-center">
          <CalendarIcon className="h-16 w-16 text-gray-200 mb-4" />
          <h3 className="text-lg font-semibold text-gray-900">
            {!scopeAssigned
              ? "No division assigned"
              : isBookedTab
                ? `No booked ${label}`
                : isSlotNotAvailableTab
                  ? `No slot-not-available ${label}`
                  : `No pending ${label}`}
          </h3>
          <p className="text-sm text-gray-500 mt-2 max-w-sm">
            {!scopeAssigned
              ? "You are not assigned to any division. Contact your admin."
              : isBookedTab
                ? `${scopeLabel} with HCU booking confirmed will appear here.`
                : isSlotNotAvailableTab
                  ? `${scopeLabel} whose proposed slots were rejected by Visa Team will appear here.`
                  : `${scopeLabel} pending booking or health check schedule will appear here.`}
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
              <TableHead className="font-semibold text-slate-700">Candidate</TableHead>
              <TableHead className="font-semibold text-slate-700">Division</TableHead>
              <TableHead className="font-semibold text-slate-700">Arrival Date</TableHead>
              <TableHead className="font-semibold text-slate-700">Health Check</TableHead>
              <TableHead className="font-semibold text-slate-700">Status</TableHead>
              <TableHead className="text-right font-semibold text-slate-700">Action</TableHead>
            </TableRow>
          </TableHeader>
          <TableBody>
            {rows.map((c, index) => {
              const arrival = c.arrivalDateTime ?? c.arrivalDateToSriLanka;
              const health = c.healthCheckAppointment;
              const hasData = arrival || health;
              const slotNotAvailable = !!c.hcuSlotNotAvailable;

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
                        <p className="text-xs text-gray-500">{c.idLabel ?? c.email ?? "—"}</p>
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
                  <TableCell className="text-sm font-medium">
                    {formatDate(arrival as string)}
                  </TableCell>
                  <TableCell className="text-sm">
                    <div className="flex flex-col gap-1">
                      <div>
                        <span className="font-medium">{formatDate(health)}</span>
                        {c.healthCheckAppointmentTime && (
                          <span className="text-gray-500 ml-1.5 text-xs">
                            ({formatHealthCheckAppointmentTimesDisplay(c.healthCheckAppointmentTime)})
                          </span>
                        )}
                      </div>
                      {c.hcuAppointmentConfirm && c.hcuBookedAppointmentTime && (
                        <span className="text-xs font-semibold text-emerald-700">
                          Confirmed slot: {c.hcuBookedAppointmentTime}
                        </span>
                      )}
                    </div>
                  </TableCell>
                  <TableCell>
                    <div className="flex flex-col gap-1.5 items-start">
                      {c.arrivalStatus === "ARRIVED" ? (
                        <>
                          <Badge className="bg-emerald-500/15 text-emerald-700 border-emerald-200">
                            Arrived
                          </Badge>
                          {c.hrbpConfirmed ? (
                            <Badge className="bg-blue-500/15 text-blue-700 border-blue-200">
                              HRBP Confirmed
                            </Badge>
                          ) : (
                            <Badge className="bg-amber-500/15 text-amber-700 border-amber-200">
                              Pending HRBP
                            </Badge>
                          )}
                        </>
                      ) : c.arrivalStatus === "ARRIVAL_NOT_CONFIRMED" ? (
                        <div className="space-y-1">
                          <Badge className="bg-rose-500/15 text-rose-700 border-rose-200">
                            {c.hrbpRejectionReason ? "HRBP Rejected Arrival" : "Arrival Not Confirmed"}
                          </Badge>
                          {c.hrbpRejectionReason && (
                            <p className="text-xs text-rose-600 max-w-[180px] truncate" title={c.hrbpRejectionReason}>
                              Reason: {c.hrbpRejectionReason}
                            </p>
                          )}
                        </div>
                      ) : null}

                      {c.flightApprovalStatus === "PENDING_APPROVAL" ? (
                        <Badge className="bg-amber-500/15 text-amber-700 border-amber-200">
                          Pending Div Head Approval
                        </Badge>
                      ) : c.flightApprovalStatus === "REJECTED" ? (
                        <Badge className="bg-rose-500/15 text-rose-700 border-rose-200" title={c.flightRejectionReason || undefined}>
                          Flight Rejected
                        </Badge>
                      ) : c.flightApprovalStatus === "APPROVED" && c.arrivalDateTime ? (
                        <Badge className="bg-emerald-500/15 text-emerald-700 border-emerald-200">
                          Flight Approved
                        </Badge>
                      ) : null}

                      {c.hcuAppointmentConfirm ? (
                        <Badge className="bg-emerald-500/15 text-emerald-700 border-emerald-200">
                          Booked
                        </Badge>
                      ) : slotNotAvailable ? (
                        <Badge className="bg-rose-500/15 text-rose-700 border-rose-200">
                          Slot Not Available
                        </Badge>
                      ) : hasData ? (
                        <Badge className="bg-amber-500/15 text-amber-700 border-amber-200">
                          Pending Visa Team Confirmation
                        </Badge>
                      ) : (
                        <Badge variant="outline" className="text-slate-600 border-slate-300">
                          Assign required
                        </Badge>
                      )}
                    </div>
                  </TableCell>
                  <TableCell className="text-right">
                    <div className="flex items-center gap-2 justify-end flex-wrap">
                      {/* Division Head Approval Controls */}
                      {isDivisionHead && c.flightApprovalStatus === "PENDING_APPROVAL" && (
                        <>
                          <Button
                            size="sm"
                            disabled={updatingId === c.id}
                            onClick={() => handleApproveDetails(c)}
                            className="gap-1.5 bg-emerald-600 hover:bg-emerald-700 text-white rounded-lg px-2.5 py-1.5 h-8 text-xs font-medium shadow-xs"
                          >
                            {updatingId === c.id ? (
                              <Loader2 className="h-3.5 w-3.5 animate-spin" />
                            ) : (
                              <>
                                <CheckCircle2 className="h-3.5 w-3.5" />
                                <span>Approve Flight</span>
                              </>
                            )}
                          </Button>
                          <Button
                            size="sm"
                            variant="outline"
                            disabled={updatingId === c.id}
                            onClick={() => setRejectDetailsModal({ open: true, row: c, reason: "" })}
                            className="gap-1.5 border-rose-200 text-rose-700 hover:bg-rose-50 rounded-lg px-2.5 py-1.5 h-8 text-xs font-medium"
                          >
                            <X className="h-3.5 w-3.5" />
                            <span>Reject</span>
                          </Button>
                        </>
                      )}

                      {/* Mark Arrived / Not Arrived (Only for Division ER, and only after flight details are approved) */}
                      {!isDivisionHead && c.flightApprovalStatus === "APPROVED" && c.arrivalDateTime && c.arrivalStatus !== "ARRIVED" && (
                        <>
                          <Button
                            size="sm"
                            disabled={updatingId === c.id}
                            onClick={() => handleOpenMarkArrived(c)}
                            className="gap-1.5 bg-emerald-600 hover:bg-emerald-700 text-white rounded-lg px-3 py-1.5 h-9 font-medium shadow-xs"
                          >
                            {updatingId === c.id ? (
                              <Loader2 className="h-4 w-4 animate-spin" />
                            ) : (
                              <>
                                <CheckCircle2 className="h-4 w-4" />
                                <span>Mark Arrived</span>
                              </>
                            )}
                          </Button>
                          <Button
                            size="sm"
                            variant="outline"
                            disabled={updatingId === c.id}
                            onClick={() => handleOpenNotArrived(c)}
                            className="gap-1.5 border-rose-300 text-rose-700 hover:bg-rose-50 rounded-lg px-3 py-1.5 h-9 font-medium"
                          >
                            <AlertTriangle className="h-4 w-4 text-rose-500" />
                            <span>Mark Not Arrived</span>
                          </Button>
                        </>
                      )}

                      {/* Parallel Induction Booking when Arrived (Division ER only) */}
                      {!isDivisionHead && c.arrivalStatus === "ARRIVED" && (
                        <Button
                          size="sm"
                          onClick={() => router.push(`/division-er/induction?candidateId=${c.id}&fullName=${encodeURIComponent(c.fullName)}`)}
                          className="gap-1.5 bg-indigo-600 hover:bg-indigo-700 text-white rounded-lg px-3 py-1.5 h-9 font-medium shadow-xs"
                        >
                          <CalendarIcon className="h-4 w-4" />
                          <span>Book Induction</span>
                        </Button>
                      )}

                      {/* Booking Details: Only shown for Division ER before booking or when rejected */}
                      {!isDivisionHead && !c.hcuAppointmentConfirm && (!c.arrivalDateTime || c.arrivalStatus === "ARRIVAL_NOT_CONFIRMED" || c.flightApprovalStatus === "REJECTED") && (
                        <Button
                          size="sm"
                          disabled={updatingId === c.id}
                          onClick={() => openBookingModal(c)}
                          className="gap-2 bg-blue-600 hover:bg-blue-700 text-white shadow-sm border-0 rounded-lg px-4 py-2 h-9 font-medium transition-all hover:shadow-md"
                        >
                          {updatingId === c.id ? (
                            <Loader2 className="h-4 w-4 animate-spin" />
                          ) : (
                            <>
                              <Plane className="h-4 w-4" />
                              <span>Booking Details</span>
                            </>
                          )}
                        </Button>
                      )}

                      {/* Health Check Schedule / Edit (Division ER only) */}
                      {!isDivisionHead && !c.hcuAppointmentConfirm && (
                        <Button
                          size="sm"
                          disabled={updatingId === c.id}
                          onClick={() => openHealthCheckModal(c)}
                          className={`gap-2 text-white shadow-sm border-0 rounded-lg px-3 py-1.5 h-9 font-medium transition-all hover:shadow-md ${slotNotAvailable
                              ? "bg-rose-600 hover:bg-rose-700"
                              : "bg-emerald-600 hover:bg-emerald-700"
                            }`}
                        >
                          {updatingId === c.id ? (
                            <Loader2 className="h-4 w-4 animate-spin" />
                          ) : (
                            <>
                              <CalendarCheck2 className="h-4 w-4" />
                              <span>
                                {slotNotAvailable
                                  ? "Propose New Slots"
                                  : c.healthCheckAppointment
                                    ? "Edit Health Check"
                                    : "Health Check Schedule"}
                              </span>
                            </>
                          )}
                        </Button>
                      )}
                      {(isBookedTab || (isDivisionHead && c.flightApprovalStatus === "PENDING_APPROVAL")) && c.hcuBookingFileKey && (
                        <Button
                          size="sm"
                          variant="outline"
                          className="gap-2 border-slate-300 text-slate-700 hover:bg-slate-50"
                          onClick={() => {
                            openHcuBookingDocument(c.hcuBookingFileKey!).catch(() =>
                              toast.error("Failed to open document"),
                            );
                          }}
                        >
                          <Eye className="h-4 w-4" />
                          View ticket
                        </Button>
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

    if (!scopeAssigned) {
      return (
        <div className="flex flex-col items-center justify-center py-20 text-center">
          <CalendarIcon className="h-16 w-16 text-gray-200 mb-4" />
          <h3 className="text-lg font-semibold text-gray-900">No division assigned</h3>
          <p className="text-sm text-gray-500 mt-2 max-w-sm">
            You are not assigned to any division. Contact your admin.
          </p>
        </div>
      );
    }

    if (dependantGroups.length === 0) {
      const label =
        isBookedTab ? "No booked dependants" : isSlotNotAvailableTab ? "No slot-not-available dependants" : "No pending dependants";
      return (
        <div className="flex flex-col items-center justify-center py-20 text-center">
          <CalendarIcon className="h-16 w-16 text-gray-200 mb-4" />
          <h3 className="text-lg font-semibold text-gray-900">{label}</h3>
          <p className="text-sm text-gray-500 mt-2 max-w-sm">
            Employees whose dependants need arrival/health check details will appear here, grouped
            by employee.
          </p>
        </div>
      );
    }

    return (
      <>
        <div className="divide-y divide-slate-100">
          {dependantGroups.map((group) => {
            const bookingPending = group.items.filter((d) => !d.hcuAppointmentConfirm && !d.arrivalDateTime);
            const healthCheckPending = group.items.filter(
              (d) => !d.hcuAppointmentConfirm,
            );

            return (
              <div key={group.employeeId} className="p-6">
                <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between mb-4">
                  <div className="flex items-center gap-3">
                    <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-linear-to-br from-indigo-500/10 to-blue-500/10">
                      <User className="h-5 w-5 text-indigo-600" />
                    </div>
                    <div>
                      <p className="font-medium text-gray-900">{group.employeeLabel}</p>
                      <p className="text-xs text-gray-500">
                        {group.divisionCode ?? "—"}
                        {group.subdivisionCode ? ` · ${group.subdivisionCode}` : ""}
                      </p>
                    </div>
                  </div>
                  <Badge variant="outline" className="text-xs font-medium">
                    {group.items.length} dependant{group.items.length !== 1 ? "s" : ""}
                  </Badge>
                </div>

                <div className="overflow-x-auto rounded-xl border border-slate-200">
                  <Table>
                    <TableHeader>
                      <TableRow className="bg-slate-50/80 hover:bg-slate-50/80">
                        <TableHead className="font-semibold text-slate-700">Dependant</TableHead>
                        <TableHead className="font-semibold text-slate-700">Arrival Date</TableHead>
                        <TableHead className="font-semibold text-slate-700">Health Check</TableHead>
                        <TableHead className="font-semibold text-slate-700">Status</TableHead>
                      </TableRow>
                    </TableHeader>
                    <TableBody>
                      {group.items.map((d) => {
                        const arrival = d.arrivalDateTime ?? d.arrivalDateToSriLanka;
                        const health = d.healthCheckAppointment;
                        const hasData = arrival || health;
                        const slotNotAvailable = !!d.hcuSlotNotAvailable;
                        return (
                          <TableRow key={d.id} className="border-b border-slate-100/80 last:border-0">
                            <TableCell>
                              <p className="font-medium text-gray-900">{d.fullName ?? "—"}</p>
                              <p className="text-xs text-gray-500">{d.idLabel ?? "—"}</p>
                            </TableCell>
                            <TableCell className="text-sm font-medium">{formatDate(arrival)}</TableCell>
                            <TableCell className="text-sm">
                              <span className="font-medium">{formatDate(health)}</span>
                              {d.healthCheckAppointmentTime && (
                                <span className="text-gray-500 ml-1.5 text-xs">
                                  ({formatHealthCheckAppointmentTimesDisplay(d.healthCheckAppointmentTime)})
                                </span>
                              )}
                              {d.hcuAppointmentConfirm && d.hcuBookedAppointmentTime && (
                                <p className="text-xs font-semibold text-emerald-700 mt-0.5">
                                  Confirmed slot: {d.hcuBookedAppointmentTime}
                                </p>
                              )}
                            </TableCell>
                            <TableCell>
                              {d.hcuAppointmentConfirm ? (
                                <Badge className="bg-emerald-500/15 text-emerald-700 border-emerald-200">Booked</Badge>
                              ) : slotNotAvailable ? (
                                <Badge className="bg-rose-500/15 text-rose-700 border-rose-200">Slot Not Available</Badge>
                              ) : hasData ? (
                                <Badge className="bg-amber-500/15 text-amber-700 border-amber-200">Pending Visa Team Confirmation</Badge>
                              ) : (
                                <Badge variant="outline" className="text-slate-600 border-slate-300">
                                  Assign required
                                </Badge>
                              )}
                            </TableCell>
                          </TableRow>
                        );
                      })}
                    </TableBody>
                  </Table>
                </div>

                <div className="mt-4 flex items-center justify-end gap-2 flex-wrap">
                  {bookingPending.length > 0 && (
                    <Button
                      size="sm"
                      onClick={() => openGroupBookingModal(group)}
                      className="gap-2 bg-blue-600 hover:bg-blue-700 text-white shadow-sm border-0 rounded-lg px-4 py-2 h-9 font-medium transition-all hover:shadow-md"
                    >
                      <Plane className="h-4 w-4" />
                      <span>Booking Details ({bookingPending.length})</span>
                    </Button>
                  )}
                  {healthCheckPending.length > 0 && (
                    <Button
                      size="sm"
                      onClick={() => openGroupHealthCheckModal(group)}
                      className="gap-2 bg-emerald-600 hover:bg-emerald-700 text-white shadow-sm border-0 rounded-lg px-4 py-2 h-9 font-medium transition-all hover:shadow-md"
                    >
                      <CalendarCheck2 className="h-4 w-4" />
                      <span>Health Check Schedule ({healthCheckPending.length})</span>
                    </Button>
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
              <div className="flex h-12 w-12 shrink-0 items-center justify-center rounded-xl bg-linear-to-br from-blue-500 to-indigo-600 shadow-lg shadow-blue-500/25">
                <CalendarIcon className="h-6 w-6 text-white" />
              </div>
              <div>
                <h1 className="text-2xl font-bold tracking-tight text-gray-900">
                  LE Arrival & HCU
                </h1>
                <p className="text-sm text-gray-500 mt-0.5">
                  Manage arrival and health check details for LE visa issued candidates.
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
          {/* Candidates / Employees / Dependants scope switcher */}
          <div className="border-b border-slate-200 bg-slate-50/30 px-6 pt-4 pb-3 flex gap-2">
            {(["candidates", "employees", "dependants"] as const).map((s) => (
              <button
                key={s}
                onClick={() => { setScope(s); setActiveTab("pending"); }}
                className={`px-5 py-2 rounded-lg text-sm font-medium transition-colors ${scope === s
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
            onValueChange={(v) => setActiveTab(v as "pending" | "booked" | "slot-not-available")}
            className="w-full"
          >
            <div className="border-b border-slate-200 bg-slate-50/50 px-6 pt-4 pb-3">
              <TabsList className="grid w-full max-w-2xl grid-cols-3 h-12 bg-slate-200/60 p-1 rounded-xl">
                <TabsTrigger
                  value="pending"
                  className="gap-2 data-[state=active]:bg-white data-[state=active]:shadow-md data-[state=active]:rounded-lg font-medium"
                >
                  <Clock className="h-4 w-4" />
                  Pending ({statusCounts.pending})
                </TabsTrigger>
                <TabsTrigger
                  value="booked"
                  className="gap-2 data-[state=active]:bg-white data-[state=active]:shadow-md data-[state=active]:rounded-lg font-medium"
                >
                  <CalendarCheck2 className="h-4 w-4" />
                  Booked ({statusCounts.booked})
                </TabsTrigger>
                <TabsTrigger
                  value="slot-not-available"
                  className="gap-2 data-[state=active]:bg-white data-[state=active]:shadow-md data-[state=active]:rounded-lg font-medium"
                >
                  <AlertTriangle className="h-4 w-4 text-rose-500" />
                  Not Available ({statusCounts.slotNotAvailable})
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
              {isDependantScope ? renderDependantGroups() : renderCandidateTable()}
            </TabsContent>
            <TabsContent value="booked" className="mt-0 p-0">
              {isDependantScope ? renderDependantGroups() : renderCandidateTable()}
            </TabsContent>
            <TabsContent value="slot-not-available" className="mt-0 p-0">
              {isDependantScope ? renderDependantGroups() : renderCandidateTable()}
            </TabsContent>
          </Tabs>
        </div>

        {/* Booking Details modal */}
        <Dialog
          open={bookingModal.open}
          onOpenChange={(open) => !updatingId && setBookingModal((p) => ({ ...p, open }))}
        >
          <DialogContent className="w-[calc(100vw-1.5rem)] max-w-lg bg-white rounded-2xl shadow-xl border border-slate-200 max-h-[90vh] overflow-y-auto p-0">
            <DialogHeader className="pb-4 border-b border-slate-100 bg-linear-to-br from-blue-50 to-white p-4 sm:p-6">
              <DialogTitle className="text-xl font-semibold text-slate-800 flex items-center gap-2">
                <Plane className="h-5 w-5 text-blue-600" />
                Booking Details
              </DialogTitle>
              <DialogDescription className="text-slate-600 mt-1">
                Enter arrival and flight details for{" "}
                <span className="font-medium text-slate-800">
                  {bookingModal.candidate?.fullName ?? "candidate"}
                </span>
              </DialogDescription>
            </DialogHeader>
            <div className="space-y-5 px-4 sm:px-6 sm:py-6">
              {bookingModal.candidate?.commencementDate && (
                <div className="bg-blue-50 text-blue-800 text-xs p-2.5 rounded-lg border border-blue-200">
                  Commencement Date:{" "}
                  <strong>{toYMD(bookingModal.candidate.commencementDate)}</strong>.
                  Arrival and health check dates must be on or after this date.
                </div>
              )}
              <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                <div className="space-y-2">
                  <Label className="text-sm font-medium text-slate-700">
                    Arrival Date <span className="text-red-500">*</span>
                  </Label>
                  <Input
                    type="date"
                    disabled={isDivisionHead}
                    value={bookingModal.arrivalDateTime}
                    min={bookingModal.candidate?.commencementDate ? toYMD(bookingModal.candidate.commencementDate) : undefined}
                    onChange={(e) =>
                      setBookingModal((p) => ({ ...p, arrivalDateTime: e.target.value || "" }))
                    }
                    className="w-full h-11 rounded-lg border border-slate-200 bg-slate-50 text-sm focus:border-blue-500 focus:ring-2 focus:ring-blue-500/20 focus:outline-none"
                  />
                </div>
                <div className="space-y-2">
                  <Label className="text-sm font-medium text-slate-700">
                    Arrival Time (Sri Lanka)
                  </Label>
                  <Input
                    type="time"
                    disabled={isDivisionHead}
                    value={bookingModal.arrivalTime}
                    onChange={(e) =>
                      setBookingModal((p) => ({ ...p, arrivalTime: e.target.value || "" }))
                    }
                    className="w-full h-11 rounded-lg border border-slate-200 bg-slate-50 text-sm focus:border-blue-500 focus:ring-2 focus:ring-blue-500/20 focus:outline-none"
                  />
                </div>
              </div>

              <div className="space-y-2">
                <Label className="text-sm font-medium text-slate-700">
                  Flight Number (optional)
                </Label>
                <Input
                  type="text"
                  disabled={isDivisionHead}
                  placeholder="e.g. UL 123"
                  value={bookingModal.flightNumber}
                  onChange={(e) =>
                    setBookingModal((p) => ({ ...p, flightNumber: e.target.value }))
                  }
                  className="border-slate-200 h-11 rounded-lg"
                />
              </div>
              <div className="space-y-2">
                <Label className="text-sm font-medium text-slate-700">
                  Departure Date & Time (optional)
                </Label>
                <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                  <Input
                    type="date"
                    disabled={isDivisionHead}
                    value={
                      bookingModal.departureDateTime
                        ? bookingModal.departureDateTime.split("T")[0]
                        : ""
                    }
                    onChange={(e) =>
                      setBookingModal((p) => {
                        const datePart = e.target.value;
                        const timePart = p.departureDateTime
                          ? p.departureDateTime.split("T")[1]?.slice(0, 5) || "00:00"
                          : "00:00";
                        return {
                          ...p,
                          departureDateTime: datePart ? `${datePart}T${timePart}:00` : "",
                        };
                      })
                    }
                    className="h-11 rounded-lg border border-slate-200 bg-slate-50 text-sm"
                  />
                  <Input
                    type="time"
                    disabled={isDivisionHead}
                    value={
                      bookingModal.departureDateTime
                        ? bookingModal.departureDateTime.split("T")[1]?.slice(0, 5) || ""
                        : ""
                    }
                    onChange={(e) =>
                      setBookingModal((p) => {
                        const timePart = e.target.value || "00:00";
                        const datePart = p.departureDateTime
                          ? p.departureDateTime.split("T")[0]
                          : "";
                        return {
                          ...p,
                          departureDateTime: datePart ? `${datePart}T${timePart}:00` : "",
                        };
                      })
                    }
                    className="h-11 rounded-lg border border-slate-200 bg-slate-50 text-sm"
                  />
                </div>
              </div>
              <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                <div className="space-y-2">
                  <Label>Departure Location</Label>
                  <Input
                    type="text"
                    disabled={isDivisionHead}
                    placeholder="e.g. Dubai"
                    value={bookingModal.departureLocation}
                    onChange={(e) =>
                      setBookingModal((p) => ({ ...p, departureLocation: e.target.value }))
                    }
                    className="border-slate-200"
                  />
                </div>
                <div className="space-y-2">
                  <Label>Arrival Location</Label>
                  <Input
                    type="text"
                    disabled={isDivisionHead}
                    placeholder="e.g. Colombo"
                    value={bookingModal.arrivalLocation}
                    onChange={(e) =>
                      setBookingModal((p) => ({ ...p, arrivalLocation: e.target.value }))
                    }
                    className="border-slate-200"
                  />
                </div>
              </div>
              <div className="space-y-2">
                <Label className="text-sm font-medium text-slate-700">
                  Air / Booking Ticket (PDF, JPG, JPEG){" "}
                  {!isDivisionHead && !bookingModal.candidate?.hcuBookingFileKey && (
                    <span className="text-red-500">*</span>
                  )}
                </Label>
                {!isDivisionHead && (
                  <Input
                    type="file"
                    accept=".pdf,.jpg,.jpeg,application/pdf,image/jpeg"
                    onChange={handleBookingFileChange}
                    className="border-slate-200 h-11 rounded-lg"
                  />
                )}
                {bookingTicketFile ? (
                  <div className="flex items-center justify-between rounded-lg border border-slate-200 bg-slate-50 px-3 py-2">
                    <p className="text-xs text-slate-600 truncate pr-3">{bookingTicketFile.name}</p>
                    <Button
                      type="button"
                      variant="ghost"
                      size="sm"
                      onClick={() => setBookingTicketFile(null)}
                      className="h-7 px-2 text-slate-600 hover:text-slate-900"
                    >
                      Remove
                    </Button>
                  </div>
                ) : bookingModal.candidate?.hcuBookingFileKey ? (
                  <div className="flex items-center justify-between gap-2 p-2.5 bg-slate-50 rounded-lg border border-slate-200">
                    <p className="text-xs text-emerald-700 font-medium">
                      A ticket is on file.
                    </p>
                    <Button
                      type="button"
                      variant="outline"
                      size="sm"
                      onClick={() => {
                        openHcuBookingDocument(bookingModal.candidate!.hcuBookingFileKey!).catch(() =>
                          toast.error("Failed to open document"),
                        );
                      }}
                      className="h-8 gap-1.5 text-xs text-blue-600 border-blue-200 hover:bg-blue-50"
                    >
                      <Eye className="h-3.5 w-3.5" />
                      <span>View Ticket</span>
                    </Button>
                  </div>
                ) : (
                  <p className="text-xs text-slate-500">
                    Accepted formats: PDF, JPG, JPEG. Max size: 5MB.
                  </p>
                )}
              </div>
            </div>
            <DialogFooter className="gap-2 border-t border-slate-100 px-4 py-4 sm:px-6 sm:flex-row flex-col-reverse">
              <Button
                variant="outline"
                onClick={closeBookingModal}
                disabled={!!updatingId}
                className="border-slate-300 rounded-lg w-full sm:w-auto"
              >
                {isDivisionHead ? "Close" : "Cancel"}
              </Button>
              {!isDivisionHead && (
                <Button
                  onClick={() => handleSaveBooking(false)}
                  disabled={
                    !!updatingId ||
                    !bookingModal.arrivalDateTime ||
                    (!bookingTicketFile && !bookingModal.candidate?.hcuBookingFileKey)
                  }
                  className="bg-blue-600 hover:bg-blue-700 text-white rounded-lg px-5 shadow-sm w-full sm:w-auto"
                >
                  {updatingId ? <Loader2 className="h-4 w-4 animate-spin" /> : <span>Save</span>}
                </Button>
              )}
            </DialogFooter>
          </DialogContent>
        </Dialog>

        {/* Health Check Schedule modal */}
        <Dialog
          open={healthCheckModal.open}
          onOpenChange={(open) => !updatingId && setHealthCheckModal((p) => ({ ...p, open }))}
        >
          <DialogContent className="sm:max-w-md bg-white rounded-2xl shadow-xl border border-slate-200 overflow-visible">
            <DialogHeader className="pb-4 border-b border-slate-100 bg-linear-to-br from-emerald-50 to-white">
              <DialogTitle className="text-xl font-semibold text-slate-800 flex items-center gap-2">
                <CalendarCheck2 className="h-5 w-5 text-emerald-600" />
                Health Check Schedule
              </DialogTitle>
              <DialogDescription className="text-slate-600 mt-1">
                Enter health check appointment for{" "}
                <span className="font-medium text-slate-800">
                  {healthCheckModal.candidate?.fullName ?? "candidate"}
                </span>
              </DialogDescription>
            </DialogHeader>
            <div className="space-y-5 py-6">
              <div className="space-y-2">
                <Label className="text-sm font-medium text-slate-700">
                  Health Check Appointment Date <span className="text-red-500">*</span>
                </Label>
                <Input
                  type="date"
                  value={healthCheckModal.healthCheckAppointment}
                  min={healthCheckBufferedDate || undefined}
                  onChange={(e) =>
                    setHealthCheckModal((p) => ({
                      ...p,
                      healthCheckAppointment: e.target.value || "",
                    }))
                  }
                  className="w-full h-11 rounded-lg border border-slate-200 bg-slate-50 text-sm focus:border-emerald-500 focus:ring-2 focus:ring-emerald-500/20 focus:outline-none"
                />
                {healthCheckBufferedDate && (
                  <p className="text-xs text-slate-500">
                    Allowed dates start 7 days after arrival: {healthCheckBufferedDate}.
                  </p>
                )}
              </div>
              <div className="space-y-3">
                <p className="text-xs text-slate-500">
                  Choose three proposed HCU times (primary and two alternatives). All three are
                  required. Each slot must be at least 2 hours after any other selected slot (e.g.
                  08:00 → next from 10:00).
                </p>
                {(
                  [
                    ["healthCheckTimeSlot1", "Time slot 1 (primary)"] as const,
                    ["healthCheckTimeSlot2", "Time slot 2 (alternative)"] as const,
                    ["healthCheckTimeSlot3", "Time slot 3 (alternative)"] as const,
                  ] as const
                ).map(([key, label], index) => {
                  const allSlotKeys = [
                    "healthCheckTimeSlot1",
                    "healthCheckTimeSlot2",
                    "healthCheckTimeSlot3",
                  ] as const;
                  const priorSelections = allSlotKeys
                    .slice(0, index)
                    .map((k) => healthCheckModal[k])
                    .filter(Boolean);
                  const otherSelections = allSlotKeys
                    .slice(index + 1)
                    .map((k) => healthCheckModal[k])
                    .filter(Boolean);
                  const availableSlots = getAvailableHealthCheckTimeSlots(
                    priorSelections,
                    otherSelections,
                  );
                  return (
                    <div key={key} className="space-y-2">
                      <Label className="text-sm font-medium text-slate-700">
                        {label} <span className="text-red-500">*</span>
                      </Label>
                      <Select
                        value={healthCheckModal[key] || "none"}
                        onValueChange={(value) =>
                          setHealthCheckModal((p) =>
                            pruneInvalidDownstreamHealthCheckSlots({
                              ...p,
                              [key]: value === "none" ? "" : value,
                            }),
                          )
                        }
                      >
                        <SelectTrigger className="w-full border-slate-200 h-11 rounded-lg bg-slate-50">
                          <SelectValue placeholder="Select time" />
                        </SelectTrigger>
                        <SelectContent className="rounded-xl">
                          <SelectItem value="none">Select time</SelectItem>
                          {availableSlots.map((slot) => (
                            <SelectItem key={`${key}-${slot}`} value={slot}>
                              {slot}
                            </SelectItem>
                          ))}
                        </SelectContent>
                      </Select>
                    </div>
                  );
                })}
              </div>
            </div>
            <DialogFooter className="gap-2 pt-4 border-t border-slate-100">
              <Button
                variant="outline"
                onClick={() => setHealthCheckModal((p) => ({ ...p, open: false }))}
                disabled={!!updatingId}
                className="border-slate-300 rounded-lg"
              >
                Cancel
              </Button>
              <Button
                onClick={handleSaveHealthCheck}
                disabled={
                  !!updatingId ||
                  !healthCheckModal.healthCheckAppointment ||
                  !healthCheckModal.healthCheckTimeSlot1 ||
                  !healthCheckModal.healthCheckTimeSlot2 ||
                  !healthCheckModal.healthCheckTimeSlot3 ||
                  healthCheckModal.healthCheckTimeSlot1 === "none" ||
                  healthCheckModal.healthCheckTimeSlot2 === "none" ||
                  healthCheckModal.healthCheckTimeSlot3 === "none"
                }
                className="bg-emerald-600 hover:bg-emerald-700 text-white rounded-lg px-5 shadow-sm"
              >
                {updatingId ? (
                  <Loader2 className="h-4 w-4 animate-spin" />
                ) : (
                  <span>Save</span>
                )}
              </Button>
            </DialogFooter>
          </DialogContent>
        </Dialog>

        {/* Group Booking Details modal — all pending dependants of an employee at once */}
        <Dialog
          open={groupBookingModal.open}
          onOpenChange={(open) => !open && closeGroupBookingModal()}
        >
          <DialogContent className="w-[calc(100vw-1.5rem)] max-w-2xl bg-white rounded-2xl shadow-xl border border-slate-200 max-h-[90vh] overflow-y-auto p-0">
            <DialogHeader className="pb-4 border-b border-slate-100 bg-linear-to-br from-blue-50 to-white p-4 sm:p-6">
              <DialogTitle className="text-xl font-semibold text-slate-800 flex items-center gap-2">
                <Plane className="h-5 w-5 text-blue-600" />
                Booking Details — All Dependants
              </DialogTitle>
              <DialogDescription className="text-slate-600 mt-1">
                Enter arrival and flight details for every pending dependant of{" "}
                <span className="font-medium text-slate-800">
                  {groupBookingModal.group?.employeeLabel ?? "this employee"}
                </span>
                . All must be filled before saving.
              </DialogDescription>
            </DialogHeader>
            <div className="space-y-4 px-4 sm:px-6 sm:py-6">
              {Object.entries(groupBookingForm).map(([dependantId, form]) => {
                const dependant = groupBookingModal.group?.items.find((i) => i.id === dependantId);
                return (
                  <div key={dependantId} className="rounded-xl border border-slate-200 p-4 space-y-4">
                    <p className="text-sm font-semibold text-slate-800">{dependant?.fullName ?? "Dependant"}</p>
                    <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                      <div className="space-y-1.5">
                        <Label className="text-sm font-medium text-slate-700">
                          Arrival Date <span className="text-red-500">*</span>
                        </Label>
                        <Input
                          type="date"
                          value={form.arrivalDateTime}
                          onChange={(e) =>
                            setGroupBookingForm((p) => ({
                              ...p,
                              [dependantId]: { ...p[dependantId], arrivalDateTime: e.target.value || "" },
                            }))
                          }
                          className="h-10 rounded-lg border border-slate-200 bg-slate-50 text-sm"
                        />
                      </div>
                      <div className="space-y-1.5">
                        <Label className="text-sm font-medium text-slate-700">Flight Number (optional)</Label>
                        <Input
                          type="text"
                          placeholder="e.g. UL 123"
                          value={form.flightNumber}
                          onChange={(e) =>
                            setGroupBookingForm((p) => ({
                              ...p,
                              [dependantId]: { ...p[dependantId], flightNumber: e.target.value },
                            }))
                          }
                          className="h-10 rounded-lg border-slate-200"
                        />
                      </div>
                      <div className="space-y-1.5">
                        <Label className="text-sm font-medium text-slate-700">Departure Location</Label>
                        <Input
                          type="text"
                          placeholder="e.g. Dubai"
                          value={form.departureLocation}
                          onChange={(e) =>
                            setGroupBookingForm((p) => ({
                              ...p,
                              [dependantId]: { ...p[dependantId], departureLocation: e.target.value },
                            }))
                          }
                          className="h-10 rounded-lg border-slate-200"
                        />
                      </div>
                      <div className="space-y-1.5">
                        <Label className="text-sm font-medium text-slate-700">Arrival Location</Label>
                        <Input
                          type="text"
                          placeholder="e.g. Colombo"
                          value={form.arrivalLocation}
                          onChange={(e) =>
                            setGroupBookingForm((p) => ({
                              ...p,
                              [dependantId]: { ...p[dependantId], arrivalLocation: e.target.value },
                            }))
                          }
                          className="h-10 rounded-lg border-slate-200"
                        />
                      </div>
                    </div>
                    <div className="space-y-1.5">
                      <Label className="text-sm font-medium text-slate-700">
                        Air / Booking Ticket (PDF, JPG, JPEG) <span className="text-red-500">*</span>
                      </Label>
                      <Input
                        type="file"
                        accept=".pdf,.jpg,.jpeg,application/pdf,image/jpeg"
                        onChange={(e) => {
                          const file = e.target.files?.[0] ?? null;
                          if (file) {
                            if (!BOOKING_UPLOAD_ACCEPTED_TYPES.includes(file.type)) {
                              toast.error("Please upload only PDF, JPG, or JPEG files");
                              e.target.value = "";
                              return;
                            }
                            if (file.size > BOOKING_UPLOAD_MAX_SIZE_BYTES) {
                              toast.error("File size must be 5MB or less");
                              e.target.value = "";
                              return;
                            }
                          }
                          setGroupBookingForm((p) => ({ ...p, [dependantId]: { ...p[dependantId], file } }));
                        }}
                        className="h-10 rounded-lg border-slate-200"
                      />
                      {form.file && (
                        <p className="text-xs text-slate-600 truncate">{form.file.name}</p>
                      )}
                    </div>
                  </div>
                );
              })}
            </div>
            <DialogFooter className="gap-2 border-t border-slate-100 px-4 py-4 sm:px-6 sm:flex-row flex-col-reverse">
              <Button
                variant="outline"
                onClick={closeGroupBookingModal}
                disabled={groupSubmitting}
                className="border-slate-300 rounded-lg w-full sm:w-auto"
              >
                Cancel
              </Button>
              <Button
                onClick={handleSaveGroupBooking}
                disabled={groupSubmitting}
                className="bg-blue-600 hover:bg-blue-700 text-white rounded-lg px-5 shadow-sm w-full sm:w-auto"
              >
                {groupSubmitting ? <Loader2 className="h-4 w-4 animate-spin" /> : <span>Save All</span>}
              </Button>
            </DialogFooter>
          </DialogContent>
        </Dialog>

        {/* Group Health Check Schedule modal — all pending dependants of an employee at once */}
        <Dialog
          open={groupHealthCheckModal.open}
          onOpenChange={(open) => !open && closeGroupHealthCheckModal()}
        >
          <DialogContent className="w-[calc(100vw-1.5rem)] max-w-2xl bg-white rounded-2xl shadow-xl border border-slate-200 max-h-[90vh] overflow-y-auto p-0">
            <DialogHeader className="pb-4 border-b border-slate-100 bg-linear-to-br from-emerald-50 to-white p-4 sm:p-6">
              <DialogTitle className="text-xl font-semibold text-slate-800 flex items-center gap-2">
                <CalendarCheck2 className="h-5 w-5 text-emerald-600" />
                Health Check Schedule — All Dependants
              </DialogTitle>
              <DialogDescription className="text-slate-600 mt-1">
                Enter the health check appointment for every pending dependant of{" "}
                <span className="font-medium text-slate-800">
                  {groupHealthCheckModal.group?.employeeLabel ?? "this employee"}
                </span>
                . All must be filled before saving.
              </DialogDescription>
            </DialogHeader>
            <div className="space-y-4 px-4 sm:px-6 sm:py-6">
              {Object.entries(groupHealthCheckForm).map(([dependantId, form]) => {
                const dependant = groupHealthCheckModal.group?.items.find((i) => i.id === dependantId);
                const arrival = dependant?.arrivalDateTime ?? dependant?.arrivalDateToSriLanka;
                const bufferedDate = getHealthCheckBufferedDate(arrival);
                const allSlotKeys = [
                  "healthCheckTimeSlot1",
                  "healthCheckTimeSlot2",
                  "healthCheckTimeSlot3",
                ] as const;
                return (
                  <div key={dependantId} className="rounded-xl border border-slate-200 p-4 space-y-4">
                    <p className="text-sm font-semibold text-slate-800">{dependant?.fullName ?? "Dependant"}</p>
                    <div className="space-y-1.5">
                      <Label className="text-sm font-medium text-slate-700">
                        Health Check Appointment Date <span className="text-red-500">*</span>
                      </Label>
                      <Input
                        type="date"
                        value={form.healthCheckAppointment}
                        min={bufferedDate || undefined}
                        onChange={(e) =>
                          setGroupHealthCheckForm((p) => ({
                            ...p,
                            [dependantId]: { ...p[dependantId], healthCheckAppointment: e.target.value || "" },
                          }))
                        }
                        className="h-10 rounded-lg border border-slate-200 bg-slate-50 text-sm"
                      />
                      {bufferedDate && (
                        <p className="text-xs text-slate-500">
                          Allowed dates start 7 days after arrival: {bufferedDate}.
                        </p>
                      )}
                    </div>
                    <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
                      {(
                        [
                          ["healthCheckTimeSlot1", "Slot 1"] as const,
                          ["healthCheckTimeSlot2", "Slot 2"] as const,
                          ["healthCheckTimeSlot3", "Slot 3"] as const,
                        ] as const
                      ).map(([key, label], index) => {
                        const priorSelections = allSlotKeys
                          .slice(0, index)
                          .map((k) => form[k])
                          .filter(Boolean);
                        const otherSelections = allSlotKeys
                          .slice(index + 1)
                          .map((k) => form[k])
                          .filter(Boolean);
                        const availableSlots = getAvailableHealthCheckTimeSlots(priorSelections, otherSelections);
                        return (
                          <div key={key} className="space-y-1.5">
                            <Label className="text-sm font-medium text-slate-700">
                              {label} <span className="text-red-500">*</span>
                            </Label>
                            <Select
                              value={form[key] || "none"}
                              onValueChange={(value) =>
                                setGroupHealthCheckForm((p) => ({
                                  ...p,
                                  [dependantId]: pruneInvalidDownstreamHealthCheckSlots({
                                    ...p[dependantId],
                                    [key]: value === "none" ? "" : value,
                                  }),
                                }))
                              }
                            >
                              <SelectTrigger className="w-full border-slate-200 h-10 rounded-lg bg-slate-50">
                                <SelectValue placeholder="Select time" />
                              </SelectTrigger>
                              <SelectContent className="rounded-xl">
                                <SelectItem value="none">Select time</SelectItem>
                                {availableSlots.map((slot) => (
                                  <SelectItem key={`${dependantId}-${key}-${slot}`} value={slot}>
                                    {slot}
                                  </SelectItem>
                                ))}
                              </SelectContent>
                            </Select>
                          </div>
                        );
                      })}
                    </div>
                  </div>
                );
              })}
            </div>
            <DialogFooter className="gap-2 border-t border-slate-100 px-4 py-4 sm:px-6 sm:flex-row flex-col-reverse">
              <Button
                variant="outline"
                onClick={closeGroupHealthCheckModal}
                disabled={groupSubmitting}
                className="border-slate-300 rounded-lg w-full sm:w-auto"
              >
                Cancel
              </Button>
              <Button
                onClick={handleSaveGroupHealthCheck}
                disabled={groupSubmitting}
                className="bg-emerald-600 hover:bg-emerald-700 text-white rounded-lg px-5 shadow-sm w-full sm:w-auto"
              >
                {groupSubmitting ? <Loader2 className="h-4 w-4 animate-spin" /> : <span>Save All</span>}
              </Button>
            </DialogFooter>
          </DialogContent>
        </Dialog>

        {/* Advisory Warning Modal (3 Working Days) */}
        <Dialog
          open={advisoryModal.open}
          onOpenChange={(open) => setAdvisoryModal((p) => ({ ...p, open }))}
        >
          <DialogContent className="max-w-md bg-white rounded-2xl shadow-xl border border-slate-200 p-6">
            <DialogHeader>
              <DialogTitle className="text-amber-800 flex items-center gap-2">
                <AlertTriangle className="h-5 w-5 text-amber-600" />
                Flight Arrival Advisory Notice
              </DialogTitle>
              <DialogDescription className="text-slate-600 mt-2 text-sm">
                The selected flight arrives only{" "}
                <strong className="text-amber-800">{advisoryModal.workingDays} working day(s)</strong> before the Entry Permit (LE) expiry date (
                <strong className="text-slate-800">{advisoryModal.leExpiryDate}</strong>).
                <br />
                <br />
                Flights should ideally be booked to arrive at least <strong>three (3) working days</strong> before the Entry Permit expiry to ensure smooth immigration clearance and processing by the Department of Immigration & Emigration.
              </DialogDescription>
            </DialogHeader>
            <DialogFooter className="mt-4 gap-2">
              <Button
                variant="outline"
                onClick={() => setAdvisoryModal((p) => ({ ...p, open: false }))}
              >
                Change Date
              </Button>
              <Button
                className="bg-amber-600 hover:bg-amber-700 text-white"
                onClick={() => {
                  setAdvisoryModal((p) => ({ ...p, open: false }));
                  advisoryModal.onProceed();
                }}
              >
                Proceed Anyway
              </Button>
            </DialogFooter>
          </DialogContent>
        </Dialog>

        {/* Mark Arrived Modal */}
        <Dialog
          open={markArrivedModal.open}
          onOpenChange={(open) =>
            !updatingId && setMarkArrivedModal((p) => ({ ...p, open }))
          }
        >
          <DialogContent className="max-w-md bg-white rounded-2xl shadow-xl border border-slate-200 p-6">
            <DialogHeader>
              <DialogTitle className="text-emerald-800 flex items-center gap-2">
                <CheckCircle2 className="h-5 w-5 text-emerald-600" />
                Record Employee Arrival
              </DialogTitle>
              <DialogDescription className="text-slate-600 mt-1 text-sm">
                Confirm physical arrival for{" "}
                <strong className="text-slate-800">{markArrivedModal.row?.fullName}</strong>.
                This records the actual arrival date and routes the application to the HRBP for confirmation.
              </DialogDescription>
            </DialogHeader>
            <div className="space-y-4 py-3">
              <div className="grid grid-cols-2 gap-3">
                <div className="space-y-1.5">
                  <Label className="text-sm font-medium text-slate-700">
                    Actual Arrival Date <span className="text-red-500">*</span>
                  </Label>
                  <Input
                    type="date"
                    value={markArrivedModal.actualDate}
                    onChange={(e) =>
                      setMarkArrivedModal((p) => ({ ...p, actualDate: e.target.value }))
                    }
                  />
                </div>
                <div className="space-y-1.5">
                  <Label className="text-sm font-medium text-slate-700">Arrival Time</Label>
                  <Input
                    type="time"
                    value={markArrivedModal.actualTime}
                    onChange={(e) =>
                      setMarkArrivedModal((p) => ({ ...p, actualTime: e.target.value }))
                    }
                  />
                </div>
              </div>
              <div className="bg-blue-50 border border-blue-200 rounded-lg p-3 text-xs text-blue-800 space-y-1">
                <div>
                  <strong>Note:</strong> For expatriate employees, the Health Check date (
                  {formatDate(markArrivedModal.row?.healthCheckAppointment)}) is automatically captured as the Onboarding Date & official Date of Joining (DOJ).
                </div>
                <div>In parallel, you can initiate induction booking from the quick action button.</div>
              </div>
            </div>
            <DialogFooter className="mt-2 gap-2">
              <Button
                variant="outline"
                onClick={() =>
                  setMarkArrivedModal({ open: false, row: null, actualDate: "", actualTime: "" })
                }
              >
                Cancel
              </Button>
              <Button
                disabled={updatingId === markArrivedModal.row?.id || !markArrivedModal.actualDate}
                onClick={handleMarkArrivedSubmit}
                className="bg-emerald-600 hover:bg-emerald-700 text-white gap-2"
              >
                {updatingId === markArrivedModal.row?.id ? (
                  <Loader2 className="h-4 w-4 animate-spin" />
                ) : (
                  <CheckCircle2 className="h-4 w-4" />
                )}
                Confirm Arrived
              </Button>
            </DialogFooter>
          </DialogContent>
        </Dialog>

        {/* Mark Not Arrived & Reschedule Modal */}
        <Dialog
          open={notArrivedModal.open}
          onOpenChange={(open) =>
            !updatingId && setNotArrivedModal((p) => ({ ...p, open }))
          }
        >
          <DialogContent className="max-w-lg bg-white rounded-2xl shadow-xl border border-slate-200 p-6 max-h-[90vh] overflow-y-auto">
            <DialogHeader>
              <DialogTitle className="text-rose-800 flex items-center gap-2">
                <Plane className="h-5 w-5 text-rose-600" />
                Mark as Not Arrived & Reschedule
              </DialogTitle>
              <DialogDescription className="text-slate-600 mt-1 text-sm">
                Update revised arrival date and health check booking for{" "}
                <strong className="text-slate-800">{notArrivedModal.row?.fullName}</strong>.
              </DialogDescription>
            </DialogHeader>
            <div className="space-y-4 py-3">
              {(() => {
                const leIssued =
                  notArrivedModal.row?.landingEndorsementReissuedDate ||
                  notArrivedModal.row?.landingEndorsementIssuedDate;
                if (!leIssued) return null;
                const leExpiry = new Date(new Date(leIssued).getTime() + 30 * 24 * 60 * 60 * 1000);
                const leExpiryStr = leExpiry.toISOString().split("T")[0];
                const isExceeded =
                  notArrivedModal.revisedArrivalDate &&
                  notArrivedModal.revisedArrivalDate > leExpiryStr;
                const wd = notArrivedModal.revisedArrivalDate
                  ? getWorkingDaysBetween(new Date(notArrivedModal.revisedArrivalDate), leExpiry)
                  : 0;

                if (isExceeded) {
                  return (
                    <div className="bg-rose-50 border border-rose-300 rounded-lg p-3 text-xs text-rose-800 space-y-1">
                      <div className="font-semibold flex items-center gap-1.5 text-rose-900">
                        <AlertTriangle className="h-4 w-4 text-rose-600" />
                        Revised Date Exceeds Entry Permit (LE) Validity ({leExpiryStr})
                      </div>
                      <div>
                        Submitting this revised arrival date will automatically initiate the{" "}
                        <strong>LE Reapplication workflow</strong> (Scenario 03) and notify the Visa Team and Division ER.
                      </div>
                    </div>
                  );
                }
                if (notArrivedModal.revisedArrivalDate && wd <= 3) {
                  return (
                    <div className="bg-amber-50 border border-amber-200 rounded-lg p-2.5 text-xs text-amber-800 flex items-start gap-2">
                      <AlertTriangle className="h-4 w-4 text-amber-600 shrink-0 mt-0.5" />
                      <div>
                        <strong>Advisory:</strong> Flight should ideally arrive at least 3 working days before LE expiry ({leExpiryStr}). Currently {wd} working day(s) remaining.
                      </div>
                    </div>
                  );
                }
                return (
                  <div className="bg-slate-50 border border-slate-200 rounded-lg p-2.5 text-xs text-slate-700">
                    Entry Permit (LE) Expiry Date: <strong>{leExpiryStr}</strong>.
                  </div>
                );
              })()}

              {notArrivedModal.row?.commencementDate && (
                <div className="bg-blue-50 text-blue-800 text-xs p-2.5 rounded-lg border border-blue-200">
                  Commencement Date: <strong>{toYMD(notArrivedModal.row.commencementDate)}</strong>. Both arrival and health check dates must be on or after this date.
                </div>
              )}

              <div className="grid grid-cols-2 gap-3">
                <div className="space-y-1.5">
                  <Label className="text-sm font-medium text-slate-700">
                    New Arrival Date <span className="text-red-500">*</span>
                  </Label>
                  <Input
                    type="date"
                    value={notArrivedModal.revisedArrivalDate}
                    min={notArrivedModal.row?.commencementDate ? toYMD(notArrivedModal.row.commencementDate) : undefined}
                    onChange={(e) =>
                      setNotArrivedModal((p) => ({ ...p, revisedArrivalDate: e.target.value }))
                    }
                  />
                </div>
                <div className="space-y-1.5">
                  <Label className="text-sm font-medium text-slate-700">New Arrival Time</Label>
                  <Input
                    type="time"
                    value={notArrivedModal.revisedArrivalTime}
                    onChange={(e) =>
                      setNotArrivedModal((p) => ({ ...p, revisedArrivalTime: e.target.value }))
                    }
                  />
                </div>
              </div>

              <div className="space-y-1.5">
                <Label className="text-sm font-medium text-slate-700">Flight Number (optional)</Label>
                <Input
                  placeholder="e.g. UL 102"
                  value={notArrivedModal.flightNumber}
                  onChange={(e) =>
                    setNotArrivedModal((p) => ({ ...p, flightNumber: e.target.value }))
                  }
                />
              </div>

              <div className="space-y-1.5 pt-2 border-t border-slate-100">
                <Label className="text-sm font-medium text-slate-700">Revised Health Check Date</Label>
                <Input
                  type="date"
                  value={notArrivedModal.revisedHealthCheckDate}
                  min={notArrivedModal.row?.commencementDate ? toYMD(notArrivedModal.row.commencementDate) : undefined}
                  onChange={(e) =>
                    setNotArrivedModal((p) => ({ ...p, revisedHealthCheckDate: e.target.value }))
                  }
                />
              </div>

              <div className="space-y-1.5">
                <Label className="text-sm font-medium text-slate-700">HCU Time Slots (1, 2, 3)</Label>
                <div className="grid grid-cols-3 gap-2">
                  {(["slot1", "slot2", "slot3"] as const).map((slotKey, idx) => (
                    <Select
                      key={slotKey}
                      value={notArrivedModal[slotKey]}
                      onValueChange={(val) =>
                        setNotArrivedModal((p) => ({ ...p, [slotKey]: val }))
                      }
                    >
                      <SelectTrigger className="h-9 text-xs">
                        <SelectValue placeholder={`Slot ${idx + 1}`} />
                      </SelectTrigger>
                      <SelectContent>
                        <SelectItem value="none">Select</SelectItem>
                        <SelectItem value="08:30 AM">08:30 AM</SelectItem>
                        <SelectItem value="10:30 AM">10:30 AM</SelectItem>
                        <SelectItem value="01:30 PM">01:30 PM</SelectItem>
                        <SelectItem value="03:30 PM">03:30 PM</SelectItem>
                      </SelectContent>
                    </Select>
                  ))}
                </div>
              </div>
            </div>
            <DialogFooter className="mt-2 gap-2">
              <Button
                variant="outline"
                onClick={() =>
                  setNotArrivedModal({
                    open: false,
                    row: null,
                    revisedArrivalDate: "",
                    revisedArrivalTime: "",
                    flightNumber: "",
                    revisedHealthCheckDate: "",
                    slot1: "none",
                    slot2: "none",
                    slot3: "none",
                  })
                }
              >
                Cancel
              </Button>
              <Button
                disabled={updatingId === notArrivedModal.row?.id || !notArrivedModal.revisedArrivalDate}
                onClick={handleMarkNotArrivedSubmit}
                className="bg-rose-600 hover:bg-rose-700 text-white gap-2"
              >
                {updatingId === notArrivedModal.row?.id ? (
                  <Loader2 className="h-4 w-4 animate-spin" />
                ) : (
                  <RefreshCw className="h-4 w-4" />
                )}
                Submit Revised Details
              </Button>
            </DialogFooter>
          </DialogContent>
        </Dialog>

        {/* Reject Details Dialog */}
        <Dialog
          open={rejectDetailsModal.open}
          onOpenChange={(open) =>
            !updatingId && setRejectDetailsModal((p) => ({ ...p, open }))
          }
        >
          <DialogContent className="max-w-md bg-white rounded-2xl shadow-xl border border-slate-200 p-6">
            <DialogHeader>
              <DialogTitle className="text-rose-800 flex items-center gap-2">
                <AlertTriangle className="h-5 w-5 text-rose-600" />
                Reject Arrival Details
              </DialogTitle>
              <DialogDescription className="text-slate-600 mt-1 text-sm">
                Please provide a mandatory reason for rejecting the arrival details for{" "}
                <strong className="text-slate-800">{rejectDetailsModal.row?.fullName}</strong>.
                This will notify the Division ER to amend the details.
              </DialogDescription>
            </DialogHeader>
            <div className="py-3 space-y-2">
              <Label className="text-sm font-medium text-slate-700">
                Rejection Reason <span className="text-rose-500">*</span>
              </Label>
              <Textarea
                placeholder="Reason for rejecting flight or arrival details..."
                value={rejectDetailsModal.reason}
                onChange={(e) =>
                  setRejectDetailsModal((p) => ({ ...p, reason: e.target.value }))
                }
                className="min-h-[90px] text-sm"
              />
            </div>
            <DialogFooter className="mt-2 gap-2">
              <Button
                variant="outline"
                onClick={() =>
                  setRejectDetailsModal({ open: false, row: null, reason: "" })
                }
              >
                Cancel
              </Button>
              <Button
                disabled={
                  updatingId === rejectDetailsModal.row?.id ||
                  !rejectDetailsModal.reason.trim()
                }
                onClick={handleRejectDetailsSubmit}
                className="bg-rose-600 hover:bg-rose-700 text-white"
              >
                Confirm Rejection
              </Button>
            </DialogFooter>
          </DialogContent>
        </Dialog>
      </div>
    </div>
  );
}
