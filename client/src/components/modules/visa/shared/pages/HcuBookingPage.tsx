"use client";

import React, {
  useState,
  useEffect,
  useCallback,
  useMemo,
  useRef,
} from "react";
import {
  ArrowLeft,
  Calendar,
  CheckCircle2,
  Clock,
  FileText,
  FileUp,
  LayoutGrid,
  LayoutList,
  Loader2,
  Plane,
  RefreshCw,
  Search,
  User,
  Upload,
  X,
  XCircle,
  AlertTriangle,
  Building2,
  Eye,
  Lock,
} from "lucide-react";
import toast from "react-hot-toast";

import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import {
  Tooltip,
  TooltipContent,
  TooltipProvider,
  TooltipTrigger,
} from "@/components/ui/tooltip";
import {
  Popover,
  PopoverContent,
  PopoverTrigger,
} from "@/components/ui/popover";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { RadioGroup, RadioGroupItem } from "@/components/ui/radio-group";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { Tabs, TabsList, TabsTrigger } from "@/components/ui/tabs";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";
import { Badge } from "@/components/ui/badge";
import PaginationComponent from "../ui/PaginationComponent";
import {
  getHcuBatches,
  getHcuBatchCandidates,
  getHcuBatchEmployees,
  closeHcuBatch,
  openHcuBookingDocument,
} from "@/api/visa-head";
import {
  uploadHcuBookingDetails,
  markHcuSlotNotAvailable,
} from "@/api/visa-team";
import { HcuStatusUpdateDialog } from "@/components/modules/visa/visa-team/HcuStatusUpdateDialog";
import {
  formatHealthCheckAppointmentTimesDisplay,
  getProposedHealthCheckTimeSlots,
} from "@/lib/healthCheckAppointmentTime";

const PAGE_SIZE_OPTIONS = [5, 10, 15, 25, 50];
const DEFAULT_PAGE_SIZE = 10;
const BATCH_PAGE_SIZE = 10;
const BOOKING_UPLOAD_MAX_SIZE_BYTES = 5 * 1024 * 1024;

type HcuBatch = {
  id: string;
  batchNo: string;
  status?: string;
  batchType?: "CANDIDATE" | "EMPLOYEE" | "DEPENDANT";
  purpose?: "ONBOARDING" | "RENEWAL";
  createdAt?: string | null;
  _count?: { items: number };
  division?: { id: string; companyName: string; productCode: string } | null;
  subDivision?: { id: string; lobName: string; lobCode: string } | null;
};

type HcuCandidate = {
  id: string;
  fullName?: string | null;
  email?: string | null;
  employeeId?: string | null;
  designation?: { title?: string } | null;
  divisionCode?: string | null;
  subdivisionCode?: string | null;
  arrivalDateTime?: string | null;
  arrivalDateToSriLanka?: string | null;
  healthCheckAppointment?: string | null;
  healthCheckAppointmentTime?: string | null;
  hcuBookedAppointmentTime?: string | null;
  healthCheckResultStatus?: string | null;
  hcuAppointmentConfirm?: boolean | null;
  isHcuCleared?: boolean | null;
  hcuBookingFileKey?: string | null;
  flightNumber?: string | null;
  departureDateTime?: string | null;
  departureLocation?: string | null;
  arrivalLocation?: string | null;
  onboardingFormStatus?: string | null;
  pettyCashRemarkType?: string | null;
  pettycashRemark?: string | null;
  /** Set only for a dependant row flattened out of a DEPENDANT batch's employee items. */
  dependantEmployeeLabel?: string | null;
  dependantEmployeeId?: string | null;
  [key: string]: unknown;
};

type HcuDependantGroup = {
  employeeId: string;
  employeeLabel: string;
  divisionCode: string | null;
  subdivisionCode: string | null;
  items: HcuCandidate[];
};

/** DEPENDANT batches store one item per employee; each item carries that employee's
 *  dependants (visaImmigration, relation != SELF). Flatten those into one row per
 *  dependant so the view mirrors the LE batch dependant list. */
function flattenEmployeesToDependantRows(employees: HcuCandidate[]): HcuCandidate[] {
  return employees.flatMap((emp) => {
    const viList = Array.isArray(emp.visaImmigration)
      ? (emp.visaImmigration as Array<Record<string, unknown>>)
      : [];
    const employeeLabel = `${emp.fullName ?? "—"}${emp.employeeId ? ` (${emp.employeeId})` : ""}`;
    return viList.map((vi) => {
      const docs = Array.isArray(vi.documents)
        ? (vi.documents as { documentType?: string; fileKey?: string | null }[])
        : [];
      const hcuBookingFileKey =
        docs.find((d) => d.documentType === "HC-BOOKING")?.fileKey ?? null;
      return {
        id: String(vi.id ?? ""),
        fullName: (vi.passportFullName as string | null) ?? null,
        email: null,
        employeeId: (vi.passportNumber as string | null) ?? null,
        divisionCode: emp.divisionCode ?? null,
        subdivisionCode: emp.subdivisionCode ?? null,
        arrivalDateTime: (vi.arrivalDateTime as string | null) ?? null,
        arrivalDateToSriLanka: null,
        healthCheckAppointment: (vi.healthCheckAppointment as string | null) ?? null,
        healthCheckAppointmentTime: (vi.healthCheckAppointmentTime as string | null) ?? null,
        hcuBookedAppointmentTime: (vi.hcuBookedAppointmentTime as string | null) ?? null,
        healthCheckResultStatus: (vi.healthCheckResultStatus as string | null) ?? null,
        hcuAppointmentConfirm: (vi.hcuAppointmentConfirm as boolean | null) ?? null,
        isHcuCleared: (vi.isHcuCleared as boolean | null) ?? null,
        hcuBookingFileKey,
        flightNumber: (vi.flightNumber as string | null) ?? null,
        departureDateTime: null,
        departureLocation: null,
        arrivalLocation: null,
        dependantEmployeeLabel: employeeLabel,
        dependantEmployeeId: emp.id,
      } as HcuCandidate;
    });
  });
}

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

function hasFlightDetails(c: HcuCandidate): boolean {
  return !!(
    c.flightNumber ||
    c.departureDateTime ||
    c.departureLocation ||
    c.arrivalLocation
  );
}

/** True when Division ER has updated arrival date, HCU date, and at least one proposed time slot */
function hasDivisionErUpdated(c: HcuCandidate): boolean {
  const hasArrival = !!(c.arrivalDateTime || c.arrivalDateToSriLanka);
  const hasHcuDate = !!c.healthCheckAppointment;
  const hasProposedSlots =
    getProposedHealthCheckTimeSlots(c.healthCheckAppointmentTime).length > 0;
  return hasArrival && hasHcuDate && hasProposedSlots;
}

/** True when upload/slot actions should be available:
 *  - Division ER has updated all required fields, OR
 *  - Employee/Dependant batch where health check details (arrival date + HCU date) are filled */
function canProceedWithBooking(c: HcuCandidate, batchType?: string | null): boolean {
  if (hasDivisionErUpdated(c)) return true;
  if (batchType === "EMPLOYEE" || batchType === "DEPENDANT") {
    return !!c.healthCheckAppointment;
  }
  return false;
}

/** DEPENDANT batches store items keyed by employeeId (same as EMPLOYEE), so they're fetched the same way. */
function isEmployeeLikeBatch(batchType?: string | null): boolean {
  return batchType === "EMPLOYEE" || batchType === "DEPENDANT";
}

function getBatchTypeLabel(batchType?: string | null): "Employee" | "Dependant" | "Candidate" {
  if (batchType === "EMPLOYEE") return "Employee";
  if (batchType === "DEPENDANT") return "Dependant";
  return "Candidate";
}

export default function HcuBookingPage({
  readOnly = false,
}: {
  readOnly?: boolean;
} = {}) {
  const [batches, setBatches] = useState<HcuBatch[]>([]);
  const [loading, setLoading] = useState(true);
  const [selectedBatchId, setSelectedBatchId] = useState<string | null>(null);
  const [selectedBatch, setSelectedBatch] = useState<HcuBatch | null>(null);
  const [candidates, setCandidates] = useState<HcuCandidate[]>([]);
  const [loadingCandidates, setLoadingCandidates] = useState(false);
  const [uploadingId, setUploadingId] = useState<string | null>(null);
  const [markingId, setMarkingId] = useState<string | null>(null);
  const [slotNotAvailableModalOpen, setSlotNotAvailableModalOpen] =
    useState(false);
  const [slotNotAvailableCandidate, setSlotNotAvailableCandidate] = useState<{
    id: string;
    fullName: string;
  } | null>(null);
  const [bookingUploadModal, setBookingUploadModal] = useState<{
    open: boolean;
    candidate: HcuCandidate | null;
    selectedSlot: string;
    file: File | null;
  }>({
    open: false,
    candidate: null,
    selectedSlot: "",
    file: null,
  });
  const hcuBookingFileInputRef = useRef<HTMLInputElement>(null);
  const bookingFileDragDepthRef = useRef(0);
  const [bookingFileDragOver, setBookingFileDragOver] = useState(false);
  const [reportUploadCandidate, setReportUploadCandidate] = useState<{
    id: string;
    name: string;
  } | null>(null);

  const [page, setPage] = useState(1);
  const [limit, setLimit] = useState(DEFAULT_PAGE_SIZE);
  const [totalCount, setTotalCount] = useState(0);
  const [totalPages, setTotalPages] = useState(1);
  const [statusCounts, setStatusCounts] = useState<{
    pending?: number;
    booked?: number;
    hcuCleared?: number;
  }>({});
  const [search, setSearch] = useState("");
  const [candidateSection, setCandidateSection] = useState<
    "booking" | "status"
  >("booking");
  const [statusFilter, setStatusFilter] = useState<
    "all" | "pending" | "booked" | "hcu-cleared"
  >("all");
  const [viewMode, setViewMode] = useState<"card" | "table">("table");
  const [batchPage, setBatchPage] = useState(1);
  const [batchLimit, setBatchLimit] = useState(BATCH_PAGE_SIZE);
  const [batchSearch, setBatchSearch] = useState("");
  const [batchStatusFilter, setBatchStatusFilter] = useState<
    "all" | "OPEN" | "CLOSED"
  >("all");
  const [batchTotalCount, setBatchTotalCount] = useState(0);
  const [batchTotalPages, setBatchTotalPages] = useState(1);
  const [closingBatchId, setClosingBatchId] = useState<string | null>(null);
  const [closeConfirmBatch, setCloseConfirmBatch] = useState<HcuBatch | null>(
    null,
  );

  const fetchBatches = useCallback(async () => {
    setLoading(true);
    try {
      const res = (await getHcuBatches({
        page: batchPage,
        limit: batchLimit,
        search: batchSearch.trim() || undefined,
        status: batchStatusFilter,
      })) as {
        success?: boolean;
        data?: HcuBatch[];
        pagination?: { totalCount: number; totalPages: number };
      };
      const list = res?.data ?? [];
      setBatches(Array.isArray(list) ? list : []);
      const pag = res?.pagination;
      if (pag) {
        setBatchTotalCount(pag.totalCount ?? 0);
        setBatchTotalPages(pag.totalPages ?? 1);
      } else {
        setBatchTotalCount(list.length);
        setBatchTotalPages(1);
      }
    } catch {
      toast.error("Failed to load batches");
      setBatches([]);
    } finally {
      setLoading(false);
    }
  }, [batchPage, batchLimit, batchSearch, batchStatusFilter]);

  const fetchBatchCandidates = useCallback(
    async (batchId: string) => {
      setLoadingCandidates(true);
      try {
        const isEmployee = isEmployeeLikeBatch(selectedBatch?.batchType);

        const res = isEmployee
          ? ((await getHcuBatchEmployees(batchId, page, limit, {
            search: search.trim() || undefined,
            statusFilter: statusFilter as
              | "all"
              | "pending"
              | "booked"
              | "hcu-cleared",
          })) as {
            success?: boolean;
            data?: {
              employees: HcuCandidate[];
              totalCount: number;
              totalPages?: number;
              statusCounts?: {
                pending?: number;
                booked?: number;
                hcuCleared?: number;
              };
            };
          })
          : ((await getHcuBatchCandidates(batchId, page, limit, {
            search: search.trim() || undefined,
            statusFilter,
            divisionErOnly: false,
          })) as {
            success?: boolean;
            data?: {
              candidates: HcuCandidate[];
              totalCount: number;
              totalPages?: number;
              statusCounts?: {
                pending?: number;
                booked?: number;
                hcuCleared?: number;
              };
            };
          });

        const data = res?.data as
          | {
            employees?: HcuCandidate[];
            candidates?: HcuCandidate[];
            totalCount: number;
            totalPages?: number;
            statusCounts?: {
              pending?: number;
              booked?: number;
              hcuCleared?: number;
            };
          }
          | undefined;

        if (data) {
          const items = data.employees ?? data.candidates ?? [];
          const isDependantBatch = selectedBatch?.batchType === "DEPENDANT";
          setCandidates(
            isDependantBatch ? flattenEmployeesToDependantRows(items) : items,
          );
          setTotalCount(data.totalCount ?? 0);
          setTotalPages(
            (data.totalPages ?? Math.ceil((data.totalCount ?? 0) / limit)) || 1,
          );
          setStatusCounts(data.statusCounts ?? {});
        } else {
          setCandidates([]);
          setTotalCount(0);
          setTotalPages(1);
          setStatusCounts({});
        }
      } catch {
        toast.error(
          isEmployeeLikeBatch(selectedBatch?.batchType)
            ? "Failed to load batch employees"
            : "Failed to load batch candidates",
        );
        setCandidates([]);
        setTotalCount(0);
        setTotalPages(1);
        setStatusCounts({});
      } finally {
        setLoadingCandidates(false);
      }
    },
    [page, limit, search, statusFilter, selectedBatch?.batchType],
  );

  useEffect(() => {
    fetchBatches();
  }, [fetchBatches]);

  useEffect(() => {
    if (selectedBatchId) {
      fetchBatchCandidates(selectedBatchId);
    } else {
      setCandidates([]);
      setTotalCount(0);
      setTotalPages(1);
      setStatusCounts({});
    }
  }, [selectedBatchId, fetchBatchCandidates]);

  useEffect(() => {
    if (page > totalPages && totalPages >= 1) {
      setPage(totalPages);
    }
  }, [page, totalPages]);

  useEffect(() => {
    if (batchPage > batchTotalPages && batchTotalPages >= 1) {
      setBatchPage(batchTotalPages);
    }
  }, [batchPage, batchTotalPages]);

  const getBookingStatus = (c: HcuCandidate) =>
    c.isHcuCleared
      ? "HCU Cleared"
      : c.hcuAppointmentConfirm
        ? "Booked"
        : "Pending";

  const isDependantBatchView = selectedBatch?.batchType === "DEPENDANT";

  const isCandidateOnboarding =
    (selectedBatch?.batchType ?? "").toUpperCase() === "CANDIDATE" &&
    (selectedBatch?.purpose ?? "").toUpperCase() === "ONBOARDING";

  const dependantGroups: HcuDependantGroup[] = useMemo(() => {
    if (!isDependantBatchView) return [];
    const map = new Map<string, HcuDependantGroup>();
    for (const c of candidates) {
      const key = (c.dependantEmployeeId as string | null) ?? "unknown";
      if (!map.has(key)) {
        map.set(key, {
          employeeId: key,
          employeeLabel: (c.dependantEmployeeLabel as string | null) ?? "—",
          divisionCode: (c.divisionCode as string | null) ?? null,
          subdivisionCode: (c.subdivisionCode as string | null) ?? null,
          items: [],
        });
      }
      map.get(key)!.items.push(c);
    }
    return Array.from(map.values());
  }, [candidates, isDependantBatchView]);

  const clearSearch = () => {
    setSearch("");
    setPage(1);
  };

  const handleSelectBatch = (batch: HcuBatch) => {
    setSelectedBatchId(batch.id);
    setSelectedBatch(batch);
    setSearch("");
    setPage(1);
    setCandidateSection("booking");
    setStatusFilter("all");
  };

  const handleBackToBatches = () => {
    setSelectedBatchId(null);
    setSelectedBatch(null);
    setCandidates([]);
    setStatusCounts({});
    setSearch("");
    setPage(1);
    setCandidateSection("booking");
    setStatusFilter("all");
  };

  const handleConfirmCloseBatch = async () => {
    if (!closeConfirmBatch) return;
    setClosingBatchId(closeConfirmBatch.id);
    try {
      const res = await closeHcuBatch(
        closeConfirmBatch.id,
        closeConfirmBatch.batchType ?? "CANDIDATE",
      );
      if (res.success) {
        toast.success(`Batch ${closeConfirmBatch.batchNo} closed successfully`);
        setCloseConfirmBatch(null);
        fetchBatches();
      } else {
        toast.error(res.message || "Failed to close batch");
      }
    } catch {
      toast.error("Failed to close batch");
    } finally {
      setClosingBatchId(null);
    }
  };

  const refreshCurrentView = useCallback(() => {
    if (selectedBatchId) {
      fetchBatchCandidates(selectedBatchId);
    } else {
      fetchBatches();
    }
  }, [selectedBatchId, fetchBatchCandidates, fetchBatches]);

  const openBookingUploadModal = (c: HcuCandidate) => {
    const slots = getProposedHealthCheckTimeSlots(c.healthCheckAppointmentTime);
    bookingFileDragDepthRef.current = 0;
    setBookingFileDragOver(false);
    if (hcuBookingFileInputRef.current)
      hcuBookingFileInputRef.current.value = "";
    setBookingUploadModal({
      open: true,
      candidate: c,
      selectedSlot: slots[0] ?? "",
      file: null,
    });
  };

  const closeBookingUploadModal = () => {
    if (uploadingId) return;
    bookingFileDragDepthRef.current = 0;
    setBookingFileDragOver(false);
    if (hcuBookingFileInputRef.current)
      hcuBookingFileInputRef.current.value = "";
    setBookingUploadModal({
      open: false,
      candidate: null,
      selectedSlot: "",
      file: null,
    });
  };

  const acceptedBookingMime =
    /application\/pdf|image\/jpeg|image\/jpg|image\/png/i;

  const setBookingFileFromInput = (file: File | null) => {
    if (!file) {
      setBookingUploadModal((p) => ({ ...p, file: null }));
      return;
    }
    const extOk = /\.(pdf|jpe?g|png)$/i.test(file.name);
    if (!acceptedBookingMime.test(file.type) && !extOk) {
      toast.error("Please choose a PDF, JPG, or PNG file.");
      return;
    }
    if (file.size > BOOKING_UPLOAD_MAX_SIZE_BYTES) {
      toast.error("Booking document must be 5MB or less.");
      return;
    }
    setBookingUploadModal((p) => ({ ...p, file }));
  };

  const clearHcuBookingFile = () => {
    setBookingUploadModal((p) => ({ ...p, file: null }));
    if (hcuBookingFileInputRef.current) {
      hcuBookingFileInputRef.current.value = "";
    }
  };

  const formatBookingFileSize = (bytes: number) => {
    if (bytes < 1024) return `${bytes} B`;
    if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
    return `${(bytes / (1024 * 1024)).toFixed(1)} MB`;
  };

  const handleConfirmBookingUpload = async () => {
    const { candidate, selectedSlot, file } = bookingUploadModal;
    if (!candidate) return;
    if (!selectedSlot) {
      toast.error("Select the booked time slot");
      return;
    }
    if (!file) {
      toast.error("Choose a booking document to upload");
      return;
    }
    setUploadingId(candidate.id);
    try {
      const res = await uploadHcuBookingDetails(
        candidate.id,
        file,
        selectedBatch?.batchType,
        selectedSlot,
      );
      if (res.success) {
        toast.success("Booking details uploaded");
        closeBookingUploadModal();
        refreshCurrentView();
      } else {
        toast.error(res.message || "Upload failed");
      }
    } catch {
      toast.error("Upload failed");
    } finally {
      setUploadingId(null);
    }
  };

  const openSlotNotAvailableModal = (c: HcuCandidate) => {
    setSlotNotAvailableCandidate({
      id: c.id,
      fullName: c.fullName ?? "—",
    });
    setSlotNotAvailableModalOpen(true);
  };

  const closeSlotNotAvailableModal = () => {
    if (!markingId) {
      setSlotNotAvailableModalOpen(false);
      setSlotNotAvailableCandidate(null);
    }
  };

  const handleMarkSlotNotAvailable = async () => {
    if (!slotNotAvailableCandidate) return;
    const candidateId = slotNotAvailableCandidate.id;
    setMarkingId(candidateId);
    try {
      const res = await markHcuSlotNotAvailable(
        candidateId,
        selectedBatch?.batchType,
      );
      if (res.success) {
        toast.success(
          "Marked as slot not available. Div ER will update new date.",
        );
        setSlotNotAvailableModalOpen(false);
        setSlotNotAvailableCandidate(null);
        refreshCurrentView();
      } else {
        toast.error("Failed to update");
      }
    } catch (err) {
      toast.error(err instanceof Error && err.message ? err.message : "Failed to update");
    } finally {
      setMarkingId(null);
    }
  };

  // Helper function to truncate batch number
  const truncateBatchNo = (batchNo: string, maxLength: number = 20) => {
    if (batchNo.length <= maxLength) return batchNo;
    return batchNo.substring(0, maxLength) + "...";
  };

  const renderDependantAction = (c: HcuCandidate) => {
    const isUploading = uploadingId === c.id;
    const isMarking = markingId === c.id;
    const canProceed = canProceedWithBooking(c, selectedBatch?.batchType);

    if (readOnly) {
      return (
        <Badge
          variant="secondary"
          className={
            c.hcuAppointmentConfirm
              ? c.isHcuCleared
                ? "bg-teal-100 text-teal-800"
                : "bg-amber-100 text-amber-800"
              : "bg-slate-100 text-slate-600"
          }
        >
          {c.hcuAppointmentConfirm
            ? c.isHcuCleared
              ? "HCU Cleared"
              : "Pending Report"
            : "Pending Booking"}
        </Badge>
      );
    }

    if (c.hcuAppointmentConfirm) {
      return c.isHcuCleared ? (
        <Badge variant="secondary" className="bg-teal-100 text-teal-800">
          HCU Cleared
        </Badge>
      ) : (
        <Button
          size="sm"
          variant="outline"
          className="gap-1.5 border-teal-300 text-teal-700 hover:bg-teal-50"
          onClick={() =>
            setReportUploadCandidate({ id: c.id, name: (c.fullName as string) ?? "Dependant" })
          }
        >
          <Upload className="h-3.5 w-3.5" />
          Upload HCU Report
        </Button>
      );
    }

    return (
      <TooltipProvider>
        <div className="flex gap-2">
          <Tooltip>
            <TooltipTrigger asChild>
              <span className="inline-flex">
                <Button
                  size="sm"
                  className={`gap-1.5 bg-emerald-600 hover:bg-emerald-700 cursor-pointer ${!canProceed ? "pointer-events-none opacity-60" : ""}`}
                  onClick={() => canProceed && openBookingUploadModal(c)}
                  disabled={!canProceed || isUploading || isMarking}
                >
                  {isUploading ? (
                    <Loader2 className="h-3.5 w-3.5 animate-spin" />
                  ) : (
                    <Upload className="h-3.5 w-3.5" />
                  )}
                  Upload Booking
                </Button>
              </span>
            </TooltipTrigger>
            {!canProceed && (
              <TooltipContent className="bg-slate-900 text-white">
                Division ER must set arrival date, HCU date, and proposed time slots first
              </TooltipContent>
            )}
          </Tooltip>
          <Tooltip>
            <TooltipTrigger asChild>
              <span className="inline-flex">
                <Button
                  size="sm"
                  variant="outline"
                  className={`gap-1.5 text-amber-700 border-amber-300 hover:bg-amber-50 ${!canProceed ? "pointer-events-none opacity-60" : ""}`}
                  onClick={() => canProceed && openSlotNotAvailableModal(c)}
                  disabled={!canProceed || isUploading || isMarking}
                >
                  {isMarking ? (
                    <Loader2 className="h-3.5 w-3.5 animate-spin" />
                  ) : (
                    <XCircle className="h-3.5 w-3.5" />
                  )}
                  Slot N/A
                </Button>
              </span>
            </TooltipTrigger>
            {!canProceed && (
              <TooltipContent className="bg-slate-900 text-white">
                Division ER must set arrival date, HCU date, and proposed time slots first
              </TooltipContent>
            )}
          </Tooltip>
        </div>
      </TooltipProvider>
    );
  };

  const renderDependantGroups = () => {
    if (dependantGroups.length === 0) {
      return (
        <div className="flex flex-col items-center justify-center py-20 text-center px-6">
          <AlertTriangle className="h-14 w-14 text-amber-500 mb-4" />
          <h3 className="text-lg font-semibold text-gray-900">
            {search ? "No matching dependants" : "No dependants in this batch"}
          </h3>
          <p className="text-sm text-gray-600 mt-2 max-w-md">
            {search ? "Try adjusting your search." : "This batch has no dependants yet."}
          </p>
          {search && (
            <Button variant="outline" size="sm" onClick={clearSearch} className="mt-4">
              Clear search
            </Button>
          )}
        </div>
      );
    }

    return (
      <div className="divide-y divide-slate-100">
        {dependantGroups.map((group) => (
          <div key={group.employeeId} className="p-6">
            <div className="flex items-center gap-3 mb-4">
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
              <Badge variant="outline" className="text-xs font-medium ml-auto">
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
                    <TableHead className="text-right font-semibold text-slate-700">Actions</TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {group.items.map((c) => {
                    const status = getBookingStatus(c);
                    return (
                      <TableRow key={c.id} className="border-b border-slate-100/80 last:border-0">
                        <TableCell>
                          <p className="font-medium text-gray-900">{c.fullName ?? "—"}</p>
                          <p className="text-xs text-gray-500">{c.employeeId ?? "—"}</p>
                        </TableCell>
                        <TableCell className="text-sm font-medium">
                          {formatDate((c.arrivalDateTime ?? c.arrivalDateToSriLanka) as string)}
                        </TableCell>
                        <TableCell className="text-sm">
                          <span className="font-medium">
                            {formatDate(c.healthCheckAppointment as string)}
                          </span>
                          {c.healthCheckAppointmentTime && (
                            <span className="text-gray-500 ml-1.5 text-xs">
                              ({formatHealthCheckAppointmentTimesDisplay(c.healthCheckAppointmentTime as string)})
                            </span>
                          )}
                          {c.hcuBookedAppointmentTime && (
                            <p className="text-xs font-semibold text-emerald-700">
                              Confirmed slot: {c.hcuBookedAppointmentTime as string}
                            </p>
                          )}
                        </TableCell>
                        <TableCell>
                          <Badge
                            variant="secondary"
                            className={
                              status === "HCU Cleared"
                                ? "bg-teal-100 text-teal-800 hover:bg-teal-100"
                                : status === "Booked"
                                  ? "bg-emerald-100 text-emerald-800 hover:bg-emerald-100"
                                  : "bg-amber-100 text-amber-800 hover:bg-amber-100"
                            }
                          >
                            {status}
                          </Badge>
                        </TableCell>
                        <TableCell className="text-right">
                          <div className="flex items-center justify-end gap-2">
                            {c.hcuBookingFileKey && (
                              <Button
                                size="sm"
                                variant="outline"
                                className="gap-1.5 border-slate-300 text-slate-700 hover:bg-slate-50"
                                onClick={() =>
                                  openHcuBookingDocument(c.hcuBookingFileKey as string).catch(() =>
                                    toast.error("Failed to open document"),
                                  )
                                }
                              >
                                <Eye className="h-3.5 w-3.5" />
                                View
                              </Button>
                            )}
                            {renderDependantAction(c)}
                          </div>
                        </TableCell>
                      </TableRow>
                    );
                  })}
                </TableBody>
              </Table>
            </div>
          </div>
        ))}
      </div>
    );
  };

  return (
    <div className="rounded-2xl border border-slate-200/80 bg-white shadow-sm overflow-hidden">
      <div className="border-b border-slate-200 bg-gradient-to-r from-emerald-50/80 to-slate-50/80 px-6 py-4">
        <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
          <div className="flex items-center gap-3">
            {selectedBatchId && (
              <Button
                variant="ghost"
                size="sm"
                onClick={handleBackToBatches}
                className="gap-1.5 -ml-2 shrink-0"
              >
                <ArrowLeft className="h-4 w-4" />
                Back to batches
              </Button>
            )}
            <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-emerald-500/20">
              <Calendar className="h-5 w-5 text-emerald-600" />
            </div>
            <div>
              <h2 className="text-lg font-semibold text-gray-900">
                {selectedBatchId
                  ? `HCU Booking – ${selectedBatch?.batchNo ?? "Batch"}`
                  : "HCU Booking"}
              </h2>
              <p className="text-sm text-gray-500 mt-0.5">
                {selectedBatchId
                  ? isEmployeeLikeBatch(selectedBatch?.batchType)
                    ? `${getBatchTypeLabel(selectedBatch?.batchType)}s appear here once their HCU appointment is scheduled.`
                    : "Candidates appear here once Division ER sets arrival date, HCU date, and proposed time slots. Then upload booking (pick the booked slot in the modal) or mark slot not available."
                  : "Select a batch to view and upload booking details or mark slot not available."}
              </p>
            </div>
          </div>
          <div className="flex items-center gap-2 shrink-0">
            <div className="flex items-center border rounded-lg border-slate-200 bg-white p-0.5">
              <button
                type="button"
                onClick={() => setViewMode("card")}
                className={`p-2 rounded-md transition-colors ${viewMode === "card"
                  ? "bg-emerald-100 text-emerald-700"
                  : "text-slate-500 hover:bg-slate-100"
                  }`}
                title="Card view"
              >
                <LayoutGrid className="h-4 w-4" />
              </button>
              <button
                type="button"
                onClick={() => setViewMode("table")}
                className={`p-2 rounded-md transition-colors ${viewMode === "table"
                  ? "bg-emerald-100 text-emerald-700"
                  : "text-slate-500 hover:bg-slate-100"
                  }`}
                title="Table view"
              >
                <LayoutList className="h-4 w-4" />
              </button>
            </div>
            <Button
              variant="outline"
              size="sm"
              onClick={refreshCurrentView}
              className="gap-2 border-slate-200 cursor-pointer"
            >
              <RefreshCw
                className={`h-4 w-4 ${loading || loadingCandidates ? "animate-spin" : ""
                  }`}
              />
              Refresh
            </Button>
          </div>
        </div>

        {selectedBatchId && (
          <div className="mt-3 flex flex-wrap items-center gap-2 sm:gap-3">
            <Tabs
              value={candidateSection}
              onValueChange={(v) =>
                setCandidateSection(v as "booking" | "status")
              }
              className="shrink-0"
            >
              <TabsList className="h-9 gap-0.5 bg-slate-100 p-0.5">
                <TabsTrigger
                  value="booking"
                  className="h-8 px-4 data-[state=active]:bg-white data-[state=active]:shadow-sm"
                >
                  Booking
                </TabsTrigger>
                <TabsTrigger
                  value="status"
                  className="h-8 px-4 data-[state=active]:bg-white data-[state=active]:shadow-sm"
                >
                  Status
                </TabsTrigger>
              </TabsList>
            </Tabs>
            <div className="relative flex-1 min-w-0 max-w-xs">
              <Search className="absolute left-2.5 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
              <Input
                placeholder="Search in batch..."
                value={search}
                onChange={(e) => {
                  setSearch(e.target.value);
                  setPage(1);
                }}
                className="h-9 pl-8 pr-3 border-slate-200"
              />
            </div>
            <Select
              value={statusFilter}
              onValueChange={(v) => {
                setStatusFilter(v as typeof statusFilter);
                setPage(1);
              }}
            >
              <SelectTrigger className="h-9 w-[140px] border-slate-200">
                <SelectValue placeholder="Status" />
              </SelectTrigger>
              <SelectContent align="end">
                <SelectItem value="all">All</SelectItem>
                <SelectItem value="pending">Pending</SelectItem>
                <SelectItem value="booked">Booked</SelectItem>
                <SelectItem value="hcu-cleared">HCU Cleared</SelectItem>
              </SelectContent>
            </Select>
            {(search || statusFilter !== "all") && (
              <Button
                variant="ghost"
                size="sm"
                onClick={() => {
                  clearSearch();
                  setStatusFilter("all");
                }}
                className="h-9 shrink-0 text-slate-600 px-2"
              >
                <X className="h-4 w-4 mr-1" />
                Clear
              </Button>
            )}
          </div>
        )}
      </div>

      <div className="overflow-x-auto">
        {!selectedBatchId && !loading && batches.length > 0 ? (
          <div className="p-5">
            <div className="flex flex-wrap items-center gap-3 mb-4">
              <div className="relative flex-1 min-w-0 max-w-xs">
                <Search className="absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
                <Input
                  placeholder="Search batches by batch no or status..."
                  value={batchSearch}
                  onChange={(e) => {
                    setBatchSearch(e.target.value);
                    setBatchPage(1);
                  }}
                  onKeyDown={(e) => e.key === "Enter" && setBatchPage(1)}
                  className="pl-9 border-slate-200"
                />
              </div>
              <Select
                value={batchStatusFilter}
                onValueChange={(v) => {
                  setBatchStatusFilter(v as "all" | "OPEN" | "CLOSED");
                  setBatchPage(1);
                }}
              >
                <SelectTrigger className="w-[140px] border-slate-200">
                  <SelectValue placeholder="Status" />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="all">All Status</SelectItem>
                  <SelectItem value="OPEN">Open</SelectItem>
                  <SelectItem value="CLOSED">Closed</SelectItem>
                </SelectContent>
              </Select>
              {(batchSearch || batchStatusFilter !== "all") && (
                <Button
                  variant="ghost"
                  size="sm"
                  onClick={() => {
                    setBatchSearch("");
                    setBatchStatusFilter("all");
                    setBatchPage(1);
                  }}
                  className="text-slate-600"
                >
                  <X className="h-4 w-4 mr-1" />
                  Clear
                </Button>
              )}
            </div>
          </div>
        ) : null}

        {/* Data area - loading only here */}
        {loading && !selectedBatchId ? (
          <div className="flex flex-col items-center justify-center py-20 min-h-[200px]">
            <Loader2 className="h-12 w-12 animate-spin text-emerald-500" />
            <p className="text-sm text-gray-500 mt-2">Loading batches...</p>
          </div>
        ) : loadingCandidates && selectedBatchId ? (
          <div className="flex flex-col items-center justify-center py-20 min-h-[200px]">
            <Loader2 className="h-12 w-12 animate-spin text-emerald-500" />
            <p className="text-sm text-gray-500 mt-2">Loading candidates...</p>
          </div>
        ) : !selectedBatchId && batches.length === 0 ? (
          <div className="flex flex-col items-center justify-center py-20 text-center">
            <Calendar className="h-16 w-16 text-gray-200 mb-4" />
            <h3 className="text-lg font-semibold text-gray-900">
              No batches found
            </h3>
            <p className="text-sm text-gray-500 mt-2 max-w-md">
              No HCU batches found. Batches are created automatically when
              candidates are added to the HCU process.
            </p>
          </div>
        ) : !selectedBatchId ? (
          <div className="p-5">
            {batches.length === 0 ? (
              <div className="flex flex-col items-center justify-center py-16 text-center">
                <Search className="h-12 w-12 text-gray-200 mb-3" />
                <p className="text-sm font-medium text-gray-700">
                  {batchSearch
                    ? "No batches match your search."
                    : "No batches found."}
                </p>
                {(batchSearch || batchStatusFilter !== "all") && (
                  <Button
                    variant="outline"
                    size="sm"
                    onClick={() => {
                      setBatchSearch("");
                      setBatchStatusFilter("all");
                      setBatchPage(1);
                    }}
                    className="mt-3"
                  >
                    Clear filters
                  </Button>
                )}
              </div>
            ) : viewMode === "card" ? (
              <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
                {batches.map((batch) => (
                  <TooltipProvider key={batch.id}>
                    <Tooltip>
                      <TooltipTrigger asChild>
                        <div className="flex items-start justify-between rounded-xl border border-slate-200 bg-white p-4 shadow-sm transition-colors hover:border-emerald-300 hover:bg-emerald-50/30 cursor-pointer">
                          <div className="flex items-start gap-3 flex-1 min-w-0">
                            <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-lg bg-emerald-500/10">
                              <Building2 className="h-5 w-5 text-emerald-600" />
                            </div>
                            <div className="flex-1 min-w-0">
                              <div className="flex flex-wrap items-center gap-2 mb-1">
                                <p className="font-medium text-gray-900 truncate">
                                  {truncateBatchNo(batch.batchNo, 25)}
                                </p>
                                <Badge
                                  variant="outline"
                                  className={`text-xs shrink-0 ${batch.batchType === "EMPLOYEE" || batch.batchType === "DEPENDANT" ? "border-teal-300 text-teal-700 bg-teal-50" : "border-blue-300 text-blue-700 bg-blue-50"}`}
                                >
                                  {getBatchTypeLabel(batch.batchType)}
                                </Badge>
                                <Badge
                                  variant="outline"
                                  className={`text-xs shrink-0 ${batch.purpose === "RENEWAL" ? "border-amber-300 text-amber-700 bg-amber-50" : "border-indigo-300 text-indigo-700 bg-indigo-50"}`}
                                >
                                  {batch.purpose === "RENEWAL" ? "Renewal" : "Onboarding"}
                                </Badge>
                              </div>
                              <p className="text-sm text-gray-500 truncate">
                                {batch.division?.companyName ?? "—"}
                                {batch.division?.productCode && (
                                  <span className="ml-1 text-xs text-gray-400">
                                    ({batch.division.productCode})
                                  </span>
                                )}
                              </p>
                              <p className="text-sm text-gray-500">
                                {batch._count?.items ?? 0}{" "}
                                {getBatchTypeLabel(batch.batchType).toLowerCase()}
                                {(batch._count?.items ?? 0) !== 1 ? "s" : ""}
                              </p>
                              <p className="text-xs text-gray-400 mt-0.5">
                                {formatDate(batch.createdAt as string)} •{" "}
                                {batch.status ?? "—"}
                              </p>
                            </div>
                          </div>
                          <div className="flex items-center gap-2 shrink-0 ml-3">
                            {batch.status === "OPEN" && (
                              <Button
                                size="sm"
                                variant="outline"
                                className="gap-1.5 border-red-200 text-red-600 hover:bg-red-50 hover:border-red-300 cursor-pointer"
                                onClick={(e) => {
                                  e.stopPropagation();
                                  setCloseConfirmBatch(batch);
                                }}
                              >
                                <Lock className="h-3.5 w-3.5" />
                                Close
                              </Button>
                            )}
                            <Button
                              size="sm"
                              className="gap-1.5 bg-emerald-600 hover:bg-emerald-700 cursor-pointer shrink-0"
                              onClick={(e) => {
                                e.stopPropagation();
                                handleSelectBatch(batch);
                              }}
                            >
                              <Eye className="h-3.5 w-3.5 text-white" />
                              <span className="text-white">View</span>
                            </Button>
                          </div>
                        </div>
                      </TooltipTrigger>
                      <TooltipContent side="top" className="bg-white text-black border border-slate-200 shadow-lg">
                        <p className="text-sm font-mono">{batch.batchNo}</p>
                      </TooltipContent>
                    </Tooltip>
                  </TooltipProvider>
                ))}
              </div>
            ) : (
              <div className="overflow-x-auto">
                <Table>
                  <TableHeader>
                    <TableRow className="bg-slate-50/80">
                      <TableHead className="font-semibold text-slate-700">
                        Batch
                      </TableHead>
                      <TableHead className="font-semibold text-slate-700">
                        Division
                      </TableHead>
                      <TableHead className="font-semibold text-slate-700">
                        Subdivision
                      </TableHead>
                      <TableHead className="font-semibold text-slate-700">
                        Type
                      </TableHead>
                      <TableHead className="font-semibold text-slate-700">
                        Purpose
                      </TableHead>
                      <TableHead className="font-semibold text-slate-700">
                        Count
                      </TableHead>
                      <TableHead className="font-semibold text-slate-700">
                        Created
                      </TableHead>
                      <TableHead className="font-semibold text-slate-700">
                        Status
                      </TableHead>
                      <TableHead className="text-right font-semibold text-slate-700">
                        Action
                      </TableHead>
                    </TableRow>
                  </TableHeader>
                  <TableBody>
                    {batches.map((batch: HcuBatch) => (
                      <TableRow
                        key={batch.id}
                        className="border-b border-slate-100 hover:bg-slate-50/50"
                      >
                        <TableCell>
                          <div className="flex items-center gap-3">
                            <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-lg bg-emerald-500/10">
                              <Building2 className="h-5 w-5 text-emerald-600" />
                            </div>
                            <TooltipProvider>
                              <Tooltip>
                                <TooltipTrigger asChild>
                                  <span className="font-medium text-gray-900 cursor-help">
                                    {truncateBatchNo(batch.batchNo, 30)}
                                  </span>
                                </TooltipTrigger>
                                <TooltipContent className="bg-slate-900 text-white">
                                  <p className="text-sm font-mono">{batch.batchNo}</p>
                                </TooltipContent>
                              </Tooltip>
                            </TooltipProvider>
                          </div>
                        </TableCell>
                        <TableCell>
                          <div className="flex flex-col">
                            <span className="text-sm font-medium text-gray-900">
                              {batch.division?.companyName ?? "—"}
                            </span>
                            {batch.division?.productCode && (
                              <span className="text-xs text-gray-500">
                                {batch.division.productCode}
                              </span>
                            )}
                          </div>
                        </TableCell>
                        <TableCell className="text-sm text-gray-600">
                          {batch.subDivision ? (
                            <div className="flex flex-col">
                              <span className="font-medium text-gray-900">{batch.subDivision.lobName}</span>
                              <span className="text-xs text-gray-500">{batch.subDivision.lobCode}</span>
                            </div>
                          ) : "—"}
                        </TableCell>
                        <TableCell>
                          <Badge
                            variant="outline"
                            className={`text-xs ${batch.batchType === "EMPLOYEE" || batch.batchType === "DEPENDANT" ? "border-teal-300 text-teal-700 bg-teal-50" : "border-blue-300 text-blue-700 bg-blue-50"}`}
                          >
                            {getBatchTypeLabel(batch.batchType)}
                          </Badge>
                        </TableCell>
                        <TableCell>
                          <Badge
                            variant="outline"
                            className={`text-xs ${batch.purpose === "RENEWAL" ? "border-amber-300 text-amber-700 bg-amber-50" : "border-indigo-300 text-indigo-700 bg-indigo-50"}`}
                          >
                            {batch.purpose === "RENEWAL" ? "Renewal" : "Onboarding"}
                          </Badge>
                        </TableCell>
                        <TableCell className="text-sm text-gray-600">
                          {batch._count?.items ?? 0}{" "}
                          {getBatchTypeLabel(batch.batchType).toLowerCase()}
                          {(batch._count?.items ?? 0) !== 1 ? "s" : ""}
                        </TableCell>
                        <TableCell className="text-sm text-gray-600">
                          {formatDate(batch.createdAt as string)}
                        </TableCell>
                        <TableCell>
                          <Badge variant="outline" className="text-xs">
                            {batch.status ?? "—"}
                          </Badge>
                        </TableCell>
                        <TableCell className="text-right">
                          <div className="flex items-center justify-end gap-2">
                            {batch.status === "OPEN" && (
                              <Button
                                size="sm"
                                variant="outline"
                                className="gap-1.5 border-red-200 text-red-600 hover:bg-red-50 hover:border-red-300 cursor-pointer"
                                onClick={() => setCloseConfirmBatch(batch)}
                              >
                                <Lock className="h-3.5 w-3.5" />
                                Close
                              </Button>
                            )}
                            <Button
                              size="sm"
                              className="gap-1.5 bg-emerald-600 hover:bg-emerald-700 cursor-pointer"
                              onClick={() => handleSelectBatch(batch)}
                            >
                              <Eye className="h-3.5 w-3.5 text-white" />
                              <span className="text-white">View</span>
                            </Button>
                          </div>
                        </TableCell>
                      </TableRow>
                    ))}
                  </TableBody>
                </Table>
              </div>
            )}
            {batchTotalPages > 0 && (
              <div className="px-6 py-4 border-t border-slate-200 mt-4">
                <PaginationComponent
                  currentPage={batchPage}
                  totalPages={batchTotalPages}
                  itemsPerPage={batchLimit}
                  totalItems={batchTotalCount}
                  onPageChange={setBatchPage}
                  onItemsPerPageChange={(l) => {
                    setBatchLimit(l);
                    setBatchPage(1);
                  }}
                  itemsPerPageOptions={PAGE_SIZE_OPTIONS}
                  showItemsPerPage
                  showInfo
                />
              </div>
            )}
          </div>
        ) : (
          <>
            {candidateSection === "status" && (
              <div className="border-b border-slate-200 bg-slate-50/50 px-6 py-4">
                <p className="text-sm font-medium text-slate-600 mb-3">
                  Status overview – click to filter
                </p>
                <div className="flex flex-wrap gap-2">
                  <button
                    type="button"
                    onClick={() => setStatusFilter("all")}
                    className={`flex items-center gap-3 rounded-lg border-2 px-4 py-3 text-left transition-all min-w-[120px] ${statusFilter === "all"
                      ? "border-emerald-400 bg-white shadow-md shadow-emerald-500/10 ring-2 ring-emerald-200/50"
                      : "border-slate-200 bg-white hover:border-slate-300 hover:shadow-sm"
                      }`}
                  >
                    <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-md bg-slate-100">
                      <LayoutGrid
                        className={`h-5 w-5 ${statusFilter === "all"
                          ? "text-emerald-600"
                          : "text-slate-500"
                          }`}
                      />
                    </div>
                    <div>
                      <p className="text-xs font-medium uppercase tracking-wide text-slate-500">
                        All
                      </p>
                      <p className="text-lg font-bold text-slate-900">
                        {statusCounts.pending != null &&
                          statusCounts.booked != null &&
                          statusCounts.hcuCleared != null
                          ? statusCounts.pending +
                          statusCounts.booked +
                          statusCounts.hcuCleared
                          : totalCount}
                      </p>
                    </div>
                  </button>
                  <button
                    type="button"
                    onClick={() => setStatusFilter("pending")}
                    className={`flex items-center gap-3 rounded-lg border-2 px-4 py-3 text-left transition-all min-w-[120px] ${statusFilter === "pending"
                      ? "border-amber-400 bg-white shadow-md shadow-amber-500/10 ring-2 ring-amber-200/50"
                      : "border-slate-200 bg-white hover:border-slate-300 hover:shadow-sm"
                      }`}
                  >
                    <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-md bg-amber-100">
                      <Clock className="h-5 w-5 text-amber-600" />
                    </div>
                    <div>
                      <p className="text-xs font-medium uppercase tracking-wide text-slate-500">
                        Pending
                      </p>
                      <p className="text-lg font-bold text-slate-900">
                        {statusCounts.pending != null
                          ? statusCounts.pending
                          : "—"}
                      </p>
                    </div>
                  </button>
                  <button
                    type="button"
                    onClick={() => setStatusFilter("booked")}
                    className={`flex items-center gap-3 rounded-lg border-2 px-4 py-3 text-left transition-all min-w-[120px] ${statusFilter === "booked"
                      ? "border-emerald-400 bg-white shadow-md shadow-emerald-500/10 ring-2 ring-emerald-200/50"
                      : "border-slate-200 bg-white hover:border-slate-300 hover:shadow-sm"
                      }`}
                  >
                    <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-md bg-emerald-100">
                      <CheckCircle2 className="h-5 w-5 text-emerald-600" />
                    </div>
                    <div>
                      <p className="text-xs font-medium uppercase tracking-wide text-slate-500">
                        Booked
                      </p>
                      <p className="text-lg font-bold text-slate-900">
                        {statusCounts.booked != null
                          ? statusCounts.booked
                          : "—"}
                      </p>
                    </div>
                  </button>
                  <button
                    type="button"
                    onClick={() => setStatusFilter("hcu-cleared")}
                    className={`flex items-center gap-3 rounded-lg border-2 px-4 py-3 text-left transition-all min-w-[120px] ${statusFilter === "hcu-cleared"
                      ? "border-teal-400 bg-white shadow-md shadow-teal-500/10 ring-2 ring-teal-200/50"
                      : "border-slate-200 bg-white hover:border-slate-300 hover:shadow-sm"
                      }`}
                  >
                    <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-md bg-teal-100">
                      <CheckCircle2 className="h-5 w-5 text-teal-600" />
                    </div>
                    <div>
                      <p className="text-xs font-medium uppercase tracking-wide text-slate-500">
                        HCU Cleared
                      </p>
                      <p className="text-lg font-bold text-slate-900">
                        {statusCounts.hcuCleared != null
                          ? statusCounts.hcuCleared
                          : "—"}
                      </p>
                    </div>
                  </button>
                </div>
              </div>
            )}
            {isDependantBatchView ? (
              renderDependantGroups()
            ) : candidates.length === 0 ? (
              <div className="flex flex-col items-center justify-center py-20 text-center px-6">
                <AlertTriangle className="h-14 w-14 text-amber-500 mb-4" />
                <h3 className="text-lg font-semibold text-gray-900">
                  {search
                    ? isEmployeeLikeBatch(selectedBatch?.batchType)
                      ? `No matching ${getBatchTypeLabel(selectedBatch?.batchType).toLowerCase()}s`
                      : "No matching candidates"
                    : isEmployeeLikeBatch(selectedBatch?.batchType)
                      ? `No ${getBatchTypeLabel(selectedBatch?.batchType).toLowerCase()}s in this batch`
                      : "No candidates in this batch"}
                </h3>
                <p className="text-sm text-gray-600 mt-2 max-w-md">
                  {search
                    ? "Try adjusting your search."
                    : isEmployeeLikeBatch(selectedBatch?.batchType)
                      ? `This batch has no ${getBatchTypeLabel(selectedBatch?.batchType).toLowerCase()}s yet.`
                      : "This batch has no candidates yet."}
                </p>
                {!isEmployeeLikeBatch(selectedBatch?.batchType) && (
                  <div className="mt-4 p-4 rounded-lg bg-amber-50 border border-amber-200 max-w-lg text-left">
                    <p className="text-sm font-medium text-amber-800 mb-1">
                      Next steps
                    </p>
                    <p className="text-xs text-amber-700">
                      Division ER should update the arrival date to Sri Lanka
                      and health check (HCU) appointment date. Once updated,
                      candidates will appear here and you can upload booking
                      details or mark slot not available.
                    </p>
                  </div>
                )}
                {search && (
                  <Button
                    variant="outline"
                    size="sm"
                    onClick={clearSearch}
                    className="mt-4"
                  >
                    Clear search
                  </Button>
                )}
              </div>
            ) : viewMode === "card" ? (
              <div className="p-6">
                <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
                  {candidates.map((c) => {
                    const arrival =
                      c.arrivalDateTime ?? c.arrivalDateToSriLanka;
                    const isUploading = uploadingId === c.id;
                    const isMarking = markingId === c.id;
                    const status = getBookingStatus(c);
                    return (
                      <div
                        key={c.id}
                        className="rounded-xl border border-slate-200 bg-white p-4 shadow-sm hover:border-emerald-200 transition-colors flex flex-col"
                      >
                        <div className="flex items-start justify-between gap-3 mb-3">
                          <div className="flex items-center gap-3 min-w-0 flex-1">
                            <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-gradient-to-br from-emerald-500/10 to-teal-500/10">
                              <User className="h-5 w-5 text-emerald-600" />
                            </div>
                            <div className="min-w-0 flex-1">
                              <p className="font-medium text-gray-900 truncate">
                                {c.fullName ?? "—"}
                              </p>
                              <p className="text-xs text-gray-500 truncate">
                                {c.employeeId ?? c.email ?? "—"}
                              </p>
                              {c.dependantEmployeeLabel && (
                                <p className="text-xs text-indigo-500 truncate">
                                  Employee: {c.dependantEmployeeLabel as string}
                                </p>
                              )}
                            </div>
                          </div>
                          <Badge
                            variant="secondary"
                            className={`shrink-0 ${status === "HCU Cleared"
                              ? "bg-teal-100 text-teal-800"
                              : status === "Booked"
                                ? "bg-emerald-100 text-emerald-800"
                                : "bg-amber-100 text-amber-800"
                              }`}
                          >
                            {status}
                          </Badge>
                        </div>
                        <div className="space-y-1.5 text-sm text-gray-600 mb-4 flex-1">
                          <p>
                            <span className="font-medium text-slate-500">
                              Division:
                            </span>{" "}
                            {c.divisionCode ?? "—"}
                          </p>
                          {isCandidateOnboarding && (
                            <>
                              <p className="flex items-center gap-1.5">
                                <span className="font-medium text-slate-500">
                                  Onboarding:
                                </span>{" "}
                                {c.onboardingFormStatus ? (
                                  <Badge
                                    variant="outline"
                                    className="text-xs font-medium capitalize"
                                  >
                                    {(c.onboardingFormStatus as string)
                                      .toLowerCase()
                                      .replace(/_/g, " ")}
                                  </Badge>
                                ) : (
                                  "—"
                                )}
                              </p>
                              {(c.pettyCashRemarkType || c.pettycashRemark) && (
                                <p className="flex items-center gap-1.5">
                                  <span className="font-medium text-slate-500">
                                    Petty Cash:
                                  </span>{" "}
                                  <Badge
                                    variant="outline"
                                    className="text-xs font-medium capitalize"
                                  >
                                    {String(
                                      c.pettyCashRemarkType ||
                                        c.pettycashRemark,
                                    )
                                      .toLowerCase()
                                      .replace(/_/g, " ")}
                                  </Badge>
                                </p>
                              )}
                            </>
                          )}
                          <p>
                            <span className="font-medium text-slate-500">
                              Arrival:
                            </span>{" "}
                            {formatDate(arrival as string)}
                          </p>
                          <p>
                            <span className="font-medium text-slate-500">
                              Health Check:
                            </span>{" "}
                            {formatDate(c.healthCheckAppointment as string)}
                            {c.healthCheckAppointmentTime &&
                              ` (${formatHealthCheckAppointmentTimesDisplay(c.healthCheckAppointmentTime)})`}
                          </p>
                          {c.hcuBookedAppointmentTime && (
                            <p className="text-xs font-semibold text-emerald-700">
                              Confirmed slot: {c.hcuBookedAppointmentTime}
                            </p>
                          )}
                        </div>
                        <div className="flex flex-wrap gap-2 mt-auto">
                          {!isEmployeeLikeBatch(selectedBatch?.batchType) && (
                            <Popover>
                              <PopoverTrigger asChild>
                                <Button
                                  size="sm"
                                  variant="outline"
                                  className="gap-1.5 border-sky-200 text-sky-700 hover:bg-sky-50"
                                >
                                  <Plane className="h-3.5 w-3.5" />
                                  Flight
                                </Button>
                              </PopoverTrigger>
                              <PopoverContent className="w-72" align="end">
                                <div className="space-y-2">
                                  <p className="text-sm font-semibold text-slate-800">
                                    Flight Details
                                  </p>
                                  {hasFlightDetails(c) ? (
                                    <div className="space-y-1.5 text-sm text-slate-600">
                                      <p>
                                        <span className="text-slate-400">
                                          Flight:
                                        </span>{" "}
                                        {c.flightNumber ?? "—"}
                                      </p>
                                      <p>
                                        <span className="text-slate-400">
                                          Departure:
                                        </span>{" "}
                                        {formatDateTime(c.departureDateTime)}{" "}
                                        {c.departureLocation &&
                                          `(${c.departureLocation})`}
                                      </p>
                                      <p>
                                        <span className="text-slate-400">
                                          Arrival:
                                        </span>{" "}
                                        {formatDateTime(
                                          c.arrivalDateTime ??
                                          c.arrivalDateToSriLanka,
                                        )}{" "}
                                        {c.arrivalLocation &&
                                          `(${c.arrivalLocation})`}
                                      </p>
                                    </div>
                                  ) : (
                                    <p className="text-sm text-slate-500 italic">
                                      Flight details not yet provided by
                                      Division ER
                                    </p>
                                  )}
                                  <div className="border-t border-slate-200 pt-2">
                                    <p className="text-xs text-slate-400 mb-1">
                                      Booking Ticket
                                    </p>
                                    {c.hcuBookingFileKey ? (
                                      <Button
                                        size="sm"
                                        variant="outline"
                                        className="h-8 w-full gap-1.5 border-slate-300 text-slate-700 hover:bg-slate-50"
                                        onClick={() =>
                                          openHcuBookingDocument(
                                            c.hcuBookingFileKey!,
                                          ).catch(() =>
                                            toast.error("Failed to open document"),
                                          )
                                        }
                                      >
                                        <Eye className="h-3.5 w-3.5" />
                                        View Ticket
                                      </Button>
                                    ) : (
                                      <p className="text-xs text-slate-500 italic">
                                        Ticket not uploaded yet
                                      </p>
                                    )}
                                  </div>
                                </div>
                              </PopoverContent>
                            </Popover>
                          )}
                          {c.hcuBookingFileKey && (
                            <Button
                              size="sm"
                              variant="outline"
                              className="gap-1.5 border-slate-300 text-slate-700 hover:bg-slate-50"
                              onClick={() =>
                                openHcuBookingDocument(
                                  c.hcuBookingFileKey!,
                                ).catch(() =>
                                  toast.error("Failed to open document"),
                                )
                              }
                            >
                              <Eye className="h-3.5 w-3.5" />
                              View Ticket
                            </Button>
                          )}
                          {readOnly ? (
                            <Badge
                              variant="secondary"
                              className={
                                c.hcuAppointmentConfirm
                                  ? c.isHcuCleared
                                    ? "bg-teal-100 text-teal-800"
                                    : "bg-amber-100 text-amber-800"
                                  : "bg-slate-100 text-slate-600"
                              }
                            >
                              {c.hcuAppointmentConfirm
                                ? c.isHcuCleared
                                  ? "HCU Cleared"
                                  : "Pending Report"
                                : "Pending Booking"}
                            </Badge>
                          ) : c.hcuAppointmentConfirm ? (
                            !c.isHcuCleared ? (
                              <Button
                                size="sm"
                                variant="outline"
                                className="gap-1.5 border-teal-300 text-teal-700 hover:bg-teal-50"
                                onClick={() =>
                                  setReportUploadCandidate({
                                    id: c.id,
                                    name: (c.fullName as string) ?? "Candidate",
                                  })
                                }
                              >
                                <Upload className="h-3.5 w-3.5" />
                                Upload HCU Report
                              </Button>
                            ) : (
                              <Badge
                                variant="secondary"
                                className="bg-teal-100 text-teal-800"
                              >
                                HCU Cleared
                              </Badge>
                            )
                          ) : (
                            <>
                              <TooltipProvider>
                                <Tooltip>
                                  <TooltipTrigger asChild>
                                    <span className="inline-flex">
                                      <Button
                                        size="sm"
                                        className={`gap-1.5 bg-emerald-600 hover:bg-emerald-700 cursor-pointer ${!canProceedWithBooking(c, selectedBatch?.batchType) ? "pointer-events-none" : ""}`}
                                        onClick={() =>
                                          canProceedWithBooking(c, selectedBatch?.batchType) &&
                                          openBookingUploadModal(c)
                                        }
                                        disabled={
                                          !canProceedWithBooking(c, selectedBatch?.batchType) ||
                                          isUploading ||
                                          isMarking
                                        }
                                      >
                                        {isUploading ? (
                                          <Loader2 className="h-3.5 w-3.5 animate-spin text-white" />
                                        ) : (
                                          <Upload className="h-3.5 w-3.5 text-white" />
                                        )}
                                        <span className="ml-1 text-white">
                                          Upload Booking
                                        </span>
                                      </Button>
                                    </span>
                                  </TooltipTrigger>
                                  {!canProceedWithBooking(c, selectedBatch?.batchType) && (
                                    <TooltipContent className="bg-slate-900 text-white">
                                      Division ER must set arrival date, HCU
                                      date, and proposed time slots first
                                    </TooltipContent>
                                  )}
                                </Tooltip>
                                <Tooltip>
                                  <TooltipTrigger asChild>
                                    <span className="inline-flex">
                                      <Button
                                        size="sm"
                                        variant="outline"
                                        className={`gap-1.5 text-amber-700 border-amber-300 hover:bg-amber-50 ${!canProceedWithBooking(c, selectedBatch?.batchType) ? "pointer-events-none" : ""}`}
                                        onClick={() =>
                                          canProceedWithBooking(c, selectedBatch?.batchType) &&
                                          openSlotNotAvailableModal(c)
                                        }
                                        disabled={
                                          !canProceedWithBooking(c, selectedBatch?.batchType) ||
                                          isUploading ||
                                          isMarking
                                        }
                                      >
                                        {isMarking ? (
                                          <Loader2 className="h-3.5 w-3.5 animate-spin" />
                                        ) : (
                                          <XCircle className="h-3.5 w-3.5" />
                                        )}
                                        Slot N/A
                                      </Button>
                                    </span>
                                  </TooltipTrigger>
                                  {!canProceedWithBooking(c, selectedBatch?.batchType) && (
                                    <TooltipContent className="bg-slate-900 text-white">
                                      Division ER must set arrival date, HCU
                                      date, and proposed time slots first
                                    </TooltipContent>
                                  )}
                                </Tooltip>
                              </TooltipProvider>
                            </>
                          )}
                        </div>
                      </div>
                    );
                  })}
                </div>
              </div>
            ) : (
              <>
                <div className="px-6">
                  <Table>
                    <TableHeader>
                      <TableRow className="bg-slate-50/80 hover:bg-slate-50/80">
                        <TableHead className="font-semibold text-slate-700">
                          {getBatchTypeLabel(selectedBatch?.batchType)}
                        </TableHead>
                        <TableHead className="font-semibold text-slate-700">
                          Division
                        </TableHead>
                        <TableHead className="font-semibold text-slate-700">
                          Subdivision
                        </TableHead>
                        <TableHead className="font-semibold text-slate-700">
                          Status
                        </TableHead>
                        {isCandidateOnboarding && (
                          <>
                            <TableHead className="font-semibold text-slate-700">
                              Onboarding Status
                            </TableHead>
                            <TableHead className="font-semibold text-slate-700">
                              Petty Cash Remark
                            </TableHead>
                          </>
                        )}
                        <TableHead className="font-semibold text-slate-700">
                          Arrival Date
                        </TableHead>
                        <TableHead className="font-semibold text-slate-700">
                          Health Check
                        </TableHead>
                        <TableHead className="text-right font-semibold text-slate-700">
                          Actions
                        </TableHead>
                      </TableRow>
                    </TableHeader>
                    <TableBody>
                      {candidates.map((c) => {
                        const arrival =
                          c.arrivalDateTime ?? c.arrivalDateToSriLanka;
                        const isUploading = uploadingId === c.id;
                        const isMarking = markingId === c.id;

                        return (
                          <React.Fragment key={c.id}>
                            <TableRow className="border-b border-slate-100/80 hover:bg-slate-50/50 transition-colors">
                              <TableCell>
                                <div className="flex items-center gap-3">
                                  <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-gradient-to-br from-emerald-500/10 to-teal-500/10">
                                    <User className="h-5 w-5 text-emerald-600" />
                                  </div>
                                  <div>
                                    <p className="font-medium text-gray-900">
                                      {c.fullName ?? "—"}
                                    </p>
                                    <p className="text-xs text-gray-500">
                                      {c.employeeId ?? c.email ?? "—"}
                                    </p>
                                    {c.dependantEmployeeLabel && (
                                      <p className="text-xs text-indigo-500">
                                        Employee: {c.dependantEmployeeLabel as string}
                                      </p>
                                    )}
                                  </div>
                                </div>
                              </TableCell>
                              <TableCell className="text-sm text-gray-600">
                                {c.divisionCode ?? "—"}
                              </TableCell>
                              <TableCell className="text-sm text-gray-600">
                                {c.subdivisionCode ?? "—"}
                              </TableCell>
                              <TableCell>
                                <Badge
                                  variant="secondary"
                                  className={
                                    getBookingStatus(c) === "HCU Cleared"
                                      ? "bg-teal-100 text-teal-800 hover:bg-teal-100"
                                      : getBookingStatus(c) === "Booked"
                                        ? "bg-emerald-100 text-emerald-800 hover:bg-emerald-100"
                                        : "bg-amber-100 text-amber-800 hover:bg-amber-100"
                                  }
                                >
                                  {getBookingStatus(c)}
                                </Badge>
                              </TableCell>
                              {isCandidateOnboarding && (
                                <>
                                  <TableCell>
                                    {(() => {
                                      const status = c.onboardingFormStatus;
                                      if (!status) {
                                        return (
                                          <span className="text-sm text-gray-400">
                                            —
                                          </span>
                                        );
                                      }

                                      const statusStyles: Record<string, string> = {
                                        APPROVED:
                                          "bg-emerald-50 text-emerald-700 border-emerald-200",
                                        CANCELLED:
                                          "bg-rose-50 text-rose-700 border-rose-200",
                                        REJECTED:
                                          "bg-red-50 text-red-700 border-red-200",
                                        IN_PROGRESS:
                                          "bg-blue-50 text-blue-700 border-blue-200",
                                        PENDING:
                                          "bg-amber-50 text-amber-700 border-amber-200",
                                      };

                                      const style =
                                        statusStyles[status] ||
                                        "bg-gray-50 text-gray-700 border-gray-200";
                                      const label = status.replace(/_/g, " ");

                                      return (
                                        <Badge
                                          variant="outline"
                                          className={`${style} text-xs font-medium capitalize`}
                                        >
                                          {label.toLowerCase()}
                                        </Badge>
                                      );
                                    })()}
                                  </TableCell>
                                  <TableCell>
                                    {(() => {
                                      const remark = (c.pettyCashRemarkType ??
                                        c.pettycashRemark) as string | null | undefined;
                                      if (!remark) {
                                        return (
                                          <span className="text-sm text-gray-400">
                                            —
                                          </span>
                                        );
                                      }

                                      const remarkStyles: Record<string, string> = {
                                        EXCLUDED_BEFORE_GENERATION:
                                          "bg-amber-50 text-amber-700 border-amber-200",
                                        EXCLUDED_BEFORE_ISSUANCE:
                                          "bg-orange-50 text-orange-700 border-orange-200",
                                        PENDING_SETTLEMENT_RETURN:
                                          "bg-purple-50 text-purple-700 border-purple-200",
                                      };

                                      const style =
                                        remarkStyles[remark] ||
                                        "bg-gray-50 text-gray-700 border-gray-200";
                                      const label = remark.replace(/_/g, " ");

                                      return (
                                        <Badge
                                          variant="outline"
                                          className={`${style} text-xs font-medium capitalize`}
                                        >
                                          {label.toLowerCase()}
                                        </Badge>
                                      );
                                    })()}
                                  </TableCell>
                                </>
                              )}
                              <TableCell className="text-sm font-medium">
                                {formatDate(arrival as string)}
                              </TableCell>
                              <TableCell className="text-sm align-top">
                                <div className="flex min-w-0 max-w-[14rem] flex-col gap-1 sm:max-w-[18rem]">
                                  <div>
                                    <span className="font-medium">
                                      {formatDate(
                                        c.healthCheckAppointment as string,
                                      )}
                                    </span>
                                    {c.healthCheckAppointmentTime && (
                                      <span className="text-gray-500 ml-1.5 text-xs">
                                        (
                                        {formatHealthCheckAppointmentTimesDisplay(
                                          c.healthCheckAppointmentTime,
                                        )}
                                        )
                                      </span>
                                    )}
                                  </div>
                                  {c.hcuBookedAppointmentTime && (
                                    <span className="text-xs font-semibold tabular-nums text-emerald-700">
                                      Confirmed slot:{" "}
                                      {c.hcuBookedAppointmentTime}
                                    </span>
                                  )}
                                </div>
                              </TableCell>
                              <TableCell className="text-right">
                                <div className="flex items-center justify-end gap-2">
                                  {!isEmployeeLikeBatch(selectedBatch?.batchType) && (
                                    <Popover>
                                      <PopoverTrigger asChild>
                                        <Button
                                          size="sm"
                                          variant="outline"
                                          className="gap-1.5 border-sky-200 text-sky-700 hover:bg-sky-50"
                                        >
                                          <Plane className="h-3.5 w-3.5" />
                                          Flight
                                        </Button>
                                      </PopoverTrigger>
                                      <PopoverContent
                                        className="w-72"
                                        align="end"
                                      >
                                        <div className="space-y-2">
                                          <p className="text-sm font-semibold text-slate-800">
                                            Flight Details
                                          </p>
                                          {hasFlightDetails(c) ? (
                                            <div className="space-y-1.5 text-sm text-slate-600">
                                              <p>
                                                <span className="text-slate-400">
                                                  Flight:
                                                </span>{" "}
                                                {c.flightNumber ?? "—"}
                                              </p>
                                              <p>
                                                <span className="text-slate-400">
                                                  Departure:
                                                </span>{" "}
                                                {formatDateTime(
                                                  c.departureDateTime,
                                                )}{" "}
                                                {c.departureLocation &&
                                                  `(${c.departureLocation})`}
                                              </p>
                                              <p>
                                                <span className="text-slate-400">
                                                  Arrival:
                                                </span>{" "}
                                                {formatDateTime(
                                                  c.arrivalDateTime ??
                                                  c.arrivalDateToSriLanka,
                                                )}{" "}
                                                {c.arrivalLocation &&
                                                  `(${c.arrivalLocation})`}
                                              </p>
                                            </div>
                                          ) : (
                                            <p className="text-sm text-slate-500 italic">
                                              Flight details not yet provided by
                                              Division ER
                                            </p>
                                          )}
                                          <div className="border-t border-slate-200 pt-2">
                                            <p className="text-xs text-slate-400 mb-1">
                                              Booking Ticket
                                            </p>
                                            {c.hcuBookingFileKey ? (
                                              <Button
                                                size="sm"
                                                variant="outline"
                                                className="h-8 w-full gap-1.5 border-slate-300 text-slate-700 hover:bg-slate-50"
                                                onClick={() =>
                                                  openHcuBookingDocument(
                                                    c.hcuBookingFileKey!,
                                                  ).catch(() =>
                                                    toast.error(
                                                      "Failed to open document",
                                                    ),
                                                  )
                                                }
                                              >
                                                <Eye className="h-3.5 w-3.5" />
                                                View Ticket
                                              </Button>
                                            ) : (
                                              <p className="text-xs text-slate-500 italic">
                                                Ticket not uploaded yet
                                              </p>
                                            )}
                                          </div>
                                        </div>
                                      </PopoverContent>
                                    </Popover>
                                  )}
                                  {c.hcuBookingFileKey && (
                                    <Button
                                      size="sm"
                                      variant="outline"
                                      className="gap-1.5 border-slate-300 text-slate-700 hover:bg-slate-50"
                                      onClick={() =>
                                        openHcuBookingDocument(
                                          c.hcuBookingFileKey!,
                                        ).catch(() =>
                                          toast.error(
                                            "Failed to open document",
                                          ),
                                        )
                                      }
                                    >
                                      <Eye className="h-3.5 w-3.5" />
                                      View Ticket
                                    </Button>
                                  )}
                                  {readOnly ? (
                                    <Badge
                                      variant="secondary"
                                      className={
                                        c.hcuAppointmentConfirm
                                          ? c.isHcuCleared
                                            ? "bg-teal-100 text-teal-800"
                                            : "bg-amber-100 text-amber-800"
                                          : "bg-slate-100 text-slate-600"
                                      }
                                    >
                                      {c.hcuAppointmentConfirm
                                        ? c.isHcuCleared
                                          ? "HCU Cleared"
                                          : "Pending Report"
                                        : "Pending Booking"}
                                    </Badge>
                                  ) : c.hcuAppointmentConfirm ? (
                                    !c.isHcuCleared ? (
                                      <Button
                                        size="sm"
                                        variant="outline"
                                        className="gap-1.5 border-teal-300 text-teal-700 hover:bg-teal-50"
                                        onClick={() =>
                                          setReportUploadCandidate({
                                            id: c.id,
                                            name:
                                              (c.fullName as string) ??
                                              "Candidate",
                                          })
                                        }
                                      >
                                        <Upload className="h-3.5 w-3.5" />
                                        Upload HCU Report
                                      </Button>
                                    ) : (
                                      <Badge
                                        variant="secondary"
                                        className="bg-teal-100 text-teal-800"
                                      >
                                        HCU Cleared
                                      </Badge>
                                    )
                                  ) : (
                                    <div className="flex justify-end gap-2">
                                      <TooltipProvider>
                                        <Tooltip>
                                          <TooltipTrigger asChild>
                                            <span className="inline-flex">
                                              <Button
                                                size="sm"
                                                className={`gap-1.5 bg-emerald-600 hover:bg-emerald-700 ${!canProceedWithBooking(c, selectedBatch?.batchType) ? "pointer-events-none opacity-60" : ""}`}
                                                onClick={() =>
                                                  canProceedWithBooking(c, selectedBatch?.batchType) &&
                                                  openBookingUploadModal(c)
                                                }
                                                disabled={
                                                  !canProceedWithBooking(c, selectedBatch?.batchType) ||
                                                  isUploading ||
                                                  isMarking
                                                }
                                              >
                                                {isUploading ? (
                                                  <Loader2 className="h-3.5 w-3.5 animate-spin" />
                                                ) : (
                                                  <Upload className="h-3.5 w-3.5 text-white" />
                                                )}
                                                <span className="ml-1 text-white">
                                                  Upload Booking
                                                </span>
                                              </Button>
                                            </span>
                                          </TooltipTrigger>
                                          {!canProceedWithBooking(c, selectedBatch?.batchType) && (
                                            <TooltipContent className="bg-slate-900 text-white">
                                              Division ER must set arrival date,
                                              HCU date, and proposed time slots
                                              first
                                            </TooltipContent>
                                          )}
                                        </Tooltip>
                                        <Tooltip>
                                          <TooltipTrigger asChild>
                                            <span className="inline-flex">
                                              <Button
                                                size="sm"
                                                variant="outline"
                                                className={`gap-1.5 text-amber-700 border-amber-300 hover:bg-amber-50 ${!canProceedWithBooking(c, selectedBatch?.batchType) ? "pointer-events-none opacity-60" : ""}`}
                                                onClick={() =>
                                                  canProceedWithBooking(c, selectedBatch?.batchType) &&
                                                  openSlotNotAvailableModal(c)
                                                }
                                                disabled={
                                                  !canProceedWithBooking(c, selectedBatch?.batchType) ||
                                                  isUploading ||
                                                  isMarking
                                                }
                                              >
                                                {isMarking ? (
                                                  <Loader2 className="h-3.5 w-3.5 animate-spin" />
                                                ) : (
                                                  <XCircle className="h-3.5 w-3.5" />
                                                )}
                                                Slot N/A
                                              </Button>
                                            </span>
                                          </TooltipTrigger>
                                          {!canProceedWithBooking(c, selectedBatch?.batchType) && (
                                            <TooltipContent className="bg-slate-900 text-white">
                                              Division ER must set arrival date,
                                              HCU date, and proposed time slots
                                              first
                                            </TooltipContent>
                                          )}
                                        </Tooltip>
                                      </TooltipProvider>
                                    </div>
                                  )}
                                </div>
                              </TableCell>
                            </TableRow>
                          </React.Fragment>
                        );
                      })}
                    </TableBody>
                  </Table>
                </div>
                {totalPages > 0 && (
                  <div className="px-6 py-4 border-t border-slate-200">
                    <PaginationComponent
                      currentPage={page}
                      totalPages={totalPages}
                      itemsPerPage={limit}
                      totalItems={totalCount}
                      onPageChange={setPage}
                      onItemsPerPageChange={(v) => {
                        setLimit(v);
                        setPage(1);
                      }}
                      itemsPerPageOptions={PAGE_SIZE_OPTIONS}
                      showItemsPerPage
                      showInfo
                    />
                  </div>
                )}
              </>
            )}
          </>
        )}
      </div>

      <Dialog
        open={bookingUploadModal.open}
        onOpenChange={(open) => {
          if (!open && !uploadingId) closeBookingUploadModal();
        }}
      >
        <DialogContent
          className="w-[calc(100vw-1.25rem)] max-w-xl sm:max-w-2xl rounded-2xl bg-white p-4 pt-5 sm:p-6 max-h-[min(90dvh,100vh-1rem)] overflow-y-auto overflow-x-hidden gap-4 sm:gap-5"
          onPointerDownOutside={(e) => uploadingId && e.preventDefault()}
        >
          <DialogHeader className="space-y-2 text-left sm:pr-8">
            <DialogTitle className="flex flex-wrap items-center gap-2 text-base sm:text-lg">
              <Upload className="h-5 w-5 shrink-0 text-emerald-600" />
              Upload HCU booking
            </DialogTitle>
            <DialogDescription className="text-pretty text-xs sm:text-sm leading-relaxed">
              Choose the time slot that was actually booked for{" "}
              <span className="font-medium text-slate-800">
                {bookingUploadModal.candidate?.fullName ?? "candidate"}
              </span>
              . It must be one of the times Division ER proposed, then attach
              the booking document.
            </DialogDescription>
          </DialogHeader>
          <div className="space-y-4 sm:space-y-5 py-0 sm:py-1">
            <div className="space-y-2 sm:space-y-3">
              <Label className="text-sm font-medium text-slate-800">
                Booked time slot
              </Label>
              {bookingUploadModal.candidate &&
                (() => {
                  const slots = getProposedHealthCheckTimeSlots(
                    bookingUploadModal.candidate.healthCheckAppointmentTime,
                  );
                  const colCount = Math.max(slots.length, 1);
                  return (
                    <RadioGroup
                      value={bookingUploadModal.selectedSlot}
                      onValueChange={(v) =>
                        setBookingUploadModal((p) => ({
                          ...p,
                          selectedSlot: v,
                        }))
                      }
                      className="grid w-full gap-2 sm:gap-3 max-sm:max-w-full"
                      style={{
                        gridTemplateColumns: `repeat(${colCount}, minmax(0, 1fr))`,
                      }}
                    >
                      {slots.map((slot, idx) => {
                        const selected =
                          bookingUploadModal.selectedSlot === slot;
                        return (
                          <div
                            key={`${slot}-${idx}`}
                            className={[
                              "flex min-h-[48px] min-w-0 items-center justify-center gap-2 rounded-xl border-2 px-1.5 py-2 transition-all sm:min-h-[52px] sm:gap-2.5 sm:px-3 sm:py-2.5",
                              selected
                                ? "border-emerald-500 bg-emerald-50/90 shadow-sm ring-2 ring-emerald-500/15"
                                : "border-slate-200 bg-white hover:border-slate-300 hover:bg-slate-50/80",
                            ].join(" ")}
                          >
                            <RadioGroupItem
                              value={slot}
                              id={`hcu-book-${idx}`}
                              className="shrink-0"
                            />
                            <Label
                              htmlFor={`hcu-book-${idx}`}
                              className="cursor-pointer text-center text-sm font-semibold tabular-nums text-slate-800 sm:text-base min-w-0 truncate"
                            >
                              {slot}
                            </Label>
                          </div>
                        );
                      })}
                    </RadioGroup>
                  );
                })()}
            </div>
            <div className="space-y-3">
              <div>
                <Label
                  htmlFor="hcu-booking-file-input"
                  className="text-sm font-medium text-slate-800"
                >
                  Booking document
                </Label>
                <p className="text-xs text-slate-500 mt-1 text-pretty">
                  PDF · drag and drop or browse
                </p>
              </div>

              <input
                ref={hcuBookingFileInputRef}
                id="hcu-booking-file-input"
                type="file"
                accept=".pdf,.jpg,.jpeg,.png,application/pdf,image/jpeg,image/png"
                className="sr-only"
                onChange={(e) => {
                  const f = e.target.files?.[0] ?? null;
                  setBookingFileFromInput(f);
                }}
              />

              {!bookingUploadModal.file ? (
                <button
                  type="button"
                  disabled={!!uploadingId}
                  onClick={() => hcuBookingFileInputRef.current?.click()}
                  onDragEnter={(e) => {
                    e.preventDefault();
                    e.stopPropagation();
                    bookingFileDragDepthRef.current += 1;
                    setBookingFileDragOver(true);
                  }}
                  onDragLeave={(e) => {
                    e.preventDefault();
                    e.stopPropagation();
                    bookingFileDragDepthRef.current -= 1;
                    if (bookingFileDragDepthRef.current <= 0) {
                      bookingFileDragDepthRef.current = 0;
                      setBookingFileDragOver(false);
                    }
                  }}
                  onDragOver={(e) => {
                    e.preventDefault();
                    e.stopPropagation();
                  }}
                  onDrop={(e) => {
                    e.preventDefault();
                    e.stopPropagation();
                    bookingFileDragDepthRef.current = 0;
                    setBookingFileDragOver(false);
                    const f = e.dataTransfer.files?.[0] ?? null;
                    setBookingFileFromInput(f);
                  }}
                  className={[
                    "group relative w-full rounded-2xl border-2 border-dashed px-4 py-7 text-center transition-all outline-none sm:px-5 sm:py-9",
                    "bg-gradient-to-b from-slate-50/90 to-white",
                    bookingFileDragOver
                      ? "border-emerald-400 bg-emerald-50/60 shadow-md shadow-emerald-500/10"
                      : "border-slate-200 hover:border-emerald-300 hover:bg-emerald-50/25 hover:shadow-sm",
                    uploadingId ? "opacity-60 pointer-events-none" : "",
                  ]
                    .filter(Boolean)
                    .join(" ")}
                >
                  <div className="mx-auto flex h-10 w-14 items-center justify-center rounded-2xl bg-emerald-500/10 text-emerald-600 ring-1 ring-emerald-500/15 transition-transform group-hover:scale-105 group-hover:bg-emerald-500/[0.14]">
                    <FileUp className="h-7 w-7" strokeWidth={1.75} />
                  </div>
                  <p className="mt-3 text-xs font-semibold text-slate-800 sm:mt-4 sm:text-sm">
                    {bookingFileDragOver
                      ? "Release to attach"
                      : "Drop file here or tap to browse"}
                  </p>
                  <p className="mt-1.5 text-[11px] text-slate-500 max-w-xs mx-auto leading-relaxed sm:text-xs">
                    Official HCU booking confirmation or receipt — keep file
                    clear and readable.
                  </p>
                  <span className="mt-4 inline-flex items-center rounded-full bg-white px-3 py-1.5 text-[11px] font-medium text-emerald-700 shadow-sm ring-1 ring-emerald-200/80 sm:mt-5 sm:px-4 sm:text-xs">
                    Choose file
                  </span>
                </button>
              ) : (
                <div className="flex flex-col gap-3 rounded-2xl border border-emerald-200/90 bg-gradient-to-br from-emerald-50/80 via-white to-white p-3 shadow-sm ring-1 ring-emerald-500/5 sm:flex-row sm:items-stretch sm:gap-3 sm:p-4">
                  <div className="flex flex-row items-center gap-3 min-w-0 sm:flex-1">
                    <div className="flex h-12 w-12 shrink-0 items-center justify-center rounded-xl bg-emerald-600 text-white shadow-md shadow-emerald-600/25 sm:h-14 sm:w-14">
                      <FileText
                        className="h-6 w-6 sm:h-7 sm:w-7"
                        strokeWidth={1.75}
                      />
                    </div>
                    <div className="min-w-0 flex-1 flex flex-col justify-center gap-0.5 py-0.5">
                      <p className="text-xs font-semibold text-slate-900 break-all line-clamp-2 sm:text-sm sm:truncate sm:line-clamp-none">
                        {bookingUploadModal.file.name}
                      </p>
                      <p className="text-[11px] text-slate-500 sm:text-xs">
                        {formatBookingFileSize(bookingUploadModal.file.size)} ·
                        ready to upload
                      </p>
                    </div>
                  </div>
                  <div className="flex shrink-0 flex-row gap-2 justify-stretch sm:flex-col sm:justify-center sm:gap-1.5">
                    <Button
                      type="button"
                      variant="outline"
                      size="sm"
                      className="h-9 flex-1 text-xs border-slate-200 sm:h-8 sm:flex-none"
                      disabled={!!uploadingId}
                      onClick={() => hcuBookingFileInputRef.current?.click()}
                    >
                      Replace
                    </Button>
                    <Button
                      type="button"
                      variant="ghost"
                      size="sm"
                      className="h-9 flex-1 text-xs text-slate-600 hover:text-red-600 hover:bg-red-50 sm:h-8 sm:flex-none"
                      disabled={!!uploadingId}
                      onClick={clearHcuBookingFile}
                    >
                      <X className="h-3.5 w-3.5 mr-1" />
                      Remove
                    </Button>
                  </div>
                </div>
              )}
            </div>
          </div>
          <DialogFooter className="mt-2 flex-col-reverse gap-2 border-t border-slate-100 pt-4 sm:mt-0 sm:flex-row sm:justify-end sm:border-0 sm:pt-0">
            <Button
              variant="outline"
              onClick={closeBookingUploadModal}
              disabled={!!uploadingId}
              className="w-full sm:w-auto"
            >
              Cancel
            </Button>
            <Button
              onClick={handleConfirmBookingUpload}
              disabled={
                !!uploadingId ||
                !bookingUploadModal.selectedSlot ||
                !bookingUploadModal.file
              }
              className="w-full bg-emerald-600 hover:bg-emerald-700 sm:w-auto"
            >
              {uploadingId === bookingUploadModal.candidate?.id ? (
                <>
                  <Loader2 className="mr-2 h-4 w-4 animate-spin text-white" />
                  <span className="text-white">Uploading…</span>
                </>
              ) : (
                <span className="text-white">Upload</span>
              )}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      <Dialog
        open={slotNotAvailableModalOpen}
        onOpenChange={(open) => !open && closeSlotNotAvailableModal()}
      >
        <DialogContent
          className="sm:max-w-md rounded-xl bg-white"
          onPointerDownOutside={(e) => markingId && e.preventDefault()}
        >
          <DialogHeader>
            <DialogTitle className="flex items-center gap-2">
              <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-lg bg-amber-100">
                <AlertTriangle className="h-5 w-5 text-amber-600" />
              </div>
              Mark slot as not available?
            </DialogTitle>
            <DialogDescription className="pt-1">
              This will send{" "}
              <span className="font-medium text-slate-700">
                {slotNotAvailableCandidate?.fullName ?? "this candidate"}
              </span>{" "}
              back to Division ER for a new date. Division ER will need to
              assign a new arrival date and health check appointment.
            </DialogDescription>
          </DialogHeader>
          <DialogFooter className="gap-2 ">
            <Button
              variant="outline"
              onClick={closeSlotNotAvailableModal}
              disabled={!!markingId}
              className="cursor-pointer"
            >
              Cancel
            </Button>
            <Button
              onClick={handleMarkSlotNotAvailable}
              disabled={!!markingId}
              className="bg-amber-600 hover:bg-amber-700 cursor-pointer"
            >
              {markingId ? (
                <>
                  <Loader2 className="mr-2 h-4 w-4 animate-spin" />
                  Updating...
                </>
              ) : (
                <>
                  <XCircle className=" h-4 w-4 text-white" />
                  <span className="text-white"> Mark Not Available</span>
                </>
              )}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      <Dialog
        open={!!closeConfirmBatch}
        onOpenChange={(open) =>
          !open && !closingBatchId && setCloseConfirmBatch(null)
        }
      >
        <DialogContent
          className="sm:max-w-md rounded-xl bg-white"
          onPointerDownOutside={(e) => closingBatchId && e.preventDefault()}
        >
          <DialogHeader>
            <DialogTitle className="flex items-center gap-2">
              <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-lg bg-red-100">
                <Lock className="h-5 w-5 text-red-600" />
              </div>
              Close batch?
            </DialogTitle>
            <DialogDescription className="pt-1">
              This will permanently close batch{" "}
              <span className="font-medium text-slate-700">
                {closeConfirmBatch?.batchNo}
              </span>
              . No further changes can be made to a closed batch.
            </DialogDescription>
          </DialogHeader>
          <DialogFooter className="gap-2">
            <Button
              variant="outline"
              onClick={() => setCloseConfirmBatch(null)}
              disabled={!!closingBatchId}
              className="cursor-pointer"
            >
              Cancel
            </Button>
            <Button
              onClick={handleConfirmCloseBatch}
              disabled={!!closingBatchId}
              className="bg-red-600 hover:bg-red-700 cursor-pointer"
            >
              {closingBatchId ? (
                <>
                  <Loader2 className="mr-2 h-4 w-4 animate-spin" />
                  Closing...
                </>
              ) : (
                <>
                  <Lock className="h-4 w-4 text-white" />
                  <span className="text-white ml-1">Close Batch</span>
                </>
              )}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      {reportUploadCandidate && (
        <HcuStatusUpdateDialog
          open={!!reportUploadCandidate}
          onOpenChange={(open) => !open && setReportUploadCandidate(null)}
          candidateId={reportUploadCandidate.id}
          candidateName={reportUploadCandidate.name}
          batchType={selectedBatch?.batchType}
          isDependant={selectedBatch?.batchType === "DEPENDANT"}
          onSuccess={() => {
            setReportUploadCandidate(null);
            if (selectedBatchId) fetchBatchCandidates(selectedBatchId);
          }}
        />
      )}
    </div>
  );
}