"use client";

import { useCallback, useEffect, useMemo, useState } from "react";
import toast from "react-hot-toast";
import {
  Calendar,
  Check,
  CheckCircle,
  Loader2,
  Plus,
  RefreshCw,
  Search,
  XCircle,
} from "lucide-react";

import {
  cancelOrRescheduleBooking,
  getAvailableInductionSlots,
  getInductionRequests,
  getInductionVenues,
  manualCreateInductionRequests,
  recordInductionAcknowledgment,
  respondToReassignment,
  submitInductionBooking,
} from "@/api/induction";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Checkbox } from "@/components/ui/checkbox";
import {
  Dialog,
  DialogContent,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";
import { Textarea } from "@/components/ui/textarea";
import {
  AcknowledgmentStatusBadge,
  BookingStatusBadge,
  EmployeeInductionStatusBadge,
  formatShortDate,
} from "./InductionStatusBadge";
import PaginationComponent from "@/components/modules/division-head/ui/PaginationComponent";
import type {
  AvailableCalendarSlot,
  InductionRequestRow,
  InductionVenue,
} from "./types";

interface InductionBookingTabProps {
  readOnly?: boolean;
  refresherOnly?: boolean;
  canAcknowledgeOnBehalf?: boolean;
}

export default function InductionBookingTab({
  readOnly = false,
  refresherOnly = false,
  canAcknowledgeOnBehalf = true,
}: InductionBookingTabProps) {
  const [sectionTab, setSectionTab] = useState<"NEW_JOINER" | "REFRESHER" | "ALL">(
    refresherOnly ? "REFRESHER" : "NEW_JOINER",
  );
  const [search, setSearch] = useState("");
  const [statusFilter, setStatusFilter] = useState("ALL");
  const [staffFilter, setStaffFilter] = useState<"ALL" | "LOCAL" | "EXPAT">("ALL");
  const [page, setPage] = useState(1);
  const [limit, setLimit] = useState(20);
  const [totalItems, setTotalItems] = useState(0);
  const [totalPages, setTotalPages] = useState(1);
  const [loading, setLoading] = useState(true);

  const [requests, setRequests] = useState<InductionRequestRow[]>([]);
  const [venues, setVenues] = useState<InductionVenue[]>([]);
  const [availableSlots, setAvailableSlots] = useState<AvailableCalendarSlot[]>([]);
  const [bookingWindowDays, setBookingWindowDays] = useState(14);
  const [cutoffDays, setCutoffDays] = useState(1);

  // Selection & Booking Panel
  const [selectedIds, setSelectedIds] = useState<string[]>([]);
  const [selectedDate, setSelectedDate] = useState<string>("");
  const [selectedSlotId, setSelectedSlotId] = useState<string>("");
  const [selectedVenueId, setSelectedVenueId] = useState<string>("");
  const [remark, setRemark] = useState("");
  const [submitting, setSubmitting] = useState(false);

  // Reassignment modal
  const [reassignTarget, setReassignTarget] = useState<InductionRequestRow | null>(null);
  const [declineSlotId, setDeclineSlotId] = useState("");
  const [respondingReassign, setRespondingReassign] = useState(false);

  // Cancel / Reschedule modal
  const [cancelTarget, setCancelTarget] = useState<InductionRequestRow | null>(null);
  const [cancelAction, setCancelAction] = useState<
    "CANCEL" | "RESCHEDULE" | "REQUEST_NOT_COMPLETED_RESCHEDULE"
  >("CANCEL");
  const [cancelReason, setCancelReason] = useState("");
  const [cancelNewSlotId, setCancelNewSlotId] = useState("");
  const [cancelling, setCancelling] = useState(false);

  // Manual request modal
  const [showManualAdd, setShowManualAdd] = useState(false);
  const [manualTargetType, setManualTargetType] = useState<"EMPLOYEE" | "CANDIDATE">("EMPLOYEE");
  const [manualInductionType, setManualInductionType] = useState<"NEW_JOINER" | "REFRESHER">(
    "NEW_JOINER",
  );
  const [manualIdsInput, setManualIdsInput] = useState("");
  const [addingManual, setAddingManual] = useState(false);

  const loadData = useCallback(async () => {
    setLoading(true);
    try {
      const [reqRes, venueRes, slotRes] = await Promise.all([
        getInductionRequests({
          inductionType: refresherOnly ? "REFRESHER" : sectionTab,
          bookingStatus: statusFilter !== "ALL" ? statusFilter : undefined,
          employeeType: staffFilter,
          search: search || undefined,
          page,
          limit,
        }),
        getInductionVenues(),
        readOnly
          ? Promise.resolve({
              data: {
                advanceBookingWindowDays: 14,
                cancellationCutoffDays: 1,
                slots: [],
              },
            })
          : getAvailableInductionSlots(),
      ]);

      setRequests(reqRes.data || []);
      setTotalItems(reqRes.pagination?.total ?? reqRes.data?.length ?? 0);
      setTotalPages(reqRes.pagination?.totalPages ?? 1);
      setVenues(venueRes.data || []);
      setAvailableSlots(slotRes.data?.slots || []);
      setBookingWindowDays(slotRes.data?.advanceBookingWindowDays ?? 14);
      setCutoffDays(slotRes.data?.cancellationCutoffDays ?? 1);
      if (venueRes.data?.length) {
        setSelectedVenueId((prev) => prev || venueRes.data[0].id);
      }
    } catch (err: any) {
      toast.error(err?.message || "Failed to load induction booking data");
    } finally {
      setLoading(false);
    }
  }, [sectionTab, statusFilter, staffFilter, search, page, limit, refresherOnly, readOnly]);

  useEffect(() => {
    const timer = setTimeout(() => {
      loadData();
    }, 200);
    return () => clearTimeout(timer);
  }, [loadData]);

  const bookableRows = useMemo(
    () =>
      requests.filter(
        (r) =>
          r.employeeStatus === "NOT_COMPLETED" &&
          (r.bookingStatus === "NOT_BOOKED" || r.bookingStatus === "BOOKING_REQUESTED"),
      ),
    [requests],
  );

  const datesWithSlots = useMemo(() => {
    const map = new Map<string, AvailableCalendarSlot[]>();
    for (const s of availableSlots) {
      const list = map.get(s.slotDate) ?? [];
      list.push(s);
      map.set(s.slotDate, list);
    }
    return [...map.entries()].map(([date, slots]) => ({
      date,
      slots,
      hasAvailable: slots.some((s) => s.isAvailable),
    }));
  }, [availableSlots]);

  useEffect(() => {
    if (!selectedDate && datesWithSlots.length > 0) {
      const firstOpen = datesWithSlots.find((d) => d.hasAvailable) ?? datesWithSlots[0];
      setSelectedDate(firstOpen.date);
    }
  }, [datesWithSlots, selectedDate]);

  const slotsForSelectedDate = useMemo(
    () => availableSlots.filter((s) => s.slotDate === selectedDate),
    [availableSlots, selectedDate],
  );

  const handleBookSelected = async () => {
    if (selectedIds.length === 0) {
      toast.error("Select at least one employee to book.");
      return;
    }
    if (!selectedSlotId) {
      toast.error("Please pick an available time slot.");
      return;
    }
    const venueObj = venues.find((v) => v.id === selectedVenueId);
    if (!venueObj) {
      toast.error("Please select a venue.");
      return;
    }

    setSubmitting(true);
    try {
      await submitInductionBooking({
        requestIds: selectedIds,
        slotId: selectedSlotId,
        venueId: venueObj.id,
        venueName: venueObj.name,
        remark: remark.trim() || undefined,
      });
      toast.success("Induction booking submitted.");
      setSelectedIds([]);
      setSelectedSlotId("");
      setRemark("");
      await loadData();
    } catch (err: any) {
      toast.error(err?.message || "Failed to submit booking");
    } finally {
      setSubmitting(false);
    }
  };

  const handleRespondReassign = async (action: "ACCEPT" | "DECLINE_AND_REBOOK") => {
    if (!reassignTarget?.booking) return;
    if (action === "DECLINE_AND_REBOOK" && !declineSlotId) {
      toast.error("Please pick an alternative slot when declining.");
      return;
    }

    setRespondingReassign(true);
    try {
      await respondToReassignment(reassignTarget.booking.id, {
        action,
        newSlotId: action === "DECLINE_AND_REBOOK" ? declineSlotId : undefined,
      });
      toast.success(
        action === "ACCEPT"
          ? "Reassigned slot accepted and confirmed."
          : "Declined and submitted new slot for confirmation.",
      );
      setReassignTarget(null);
      setDeclineSlotId("");
      await loadData();
    } catch (err: any) {
      toast.error(err?.message || "Failed to respond to reassignment");
    } finally {
      setRespondingReassign(false);
    }
  };

  const handleCancelOrReschedule = async () => {
    if (!cancelTarget?.booking) return;
    if (!cancelReason.trim()) {
      toast.error("Please provide a reason.");
      return;
    }
    if (
      (cancelAction === "RESCHEDULE" ||
        cancelAction === "REQUEST_NOT_COMPLETED_RESCHEDULE") &&
      !cancelNewSlotId
    ) {
      toast.error("Please select a new time slot.");
      return;
    }

    setCancelling(true);
    try {
      await cancelOrRescheduleBooking(cancelTarget.booking.id, {
        action: cancelAction,
        reason: cancelReason.trim(),
        newSlotId: cancelNewSlotId || undefined,
      });
      toast.success("Booking update submitted.");
      setCancelTarget(null);
      setCancelReason("");
      setCancelNewSlotId("");
      await loadData();
    } catch (err: any) {
      toast.error(err?.message || "Failed to update booking");
    } finally {
      setCancelling(false);
    }
  };

  const handleAcknowledge = async (requestId: string) => {
    try {
      await recordInductionAcknowledgment(requestId);
      toast.success("Employee acknowledgment recorded.");
      await loadData();
    } catch (err: any) {
      toast.error(err?.message || "Failed to record acknowledgment");
    }
  };

  return (
    <div className="space-y-5">
      {/* Sub-navigation: New Joiner vs Refresher */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-1 rounded-lg bg-slate-100 p-1">
          {!refresherOnly && (
            <button
              type="button"
              onClick={() => {
                setSectionTab("NEW_JOINER");
                setSelectedIds([]);
                setPage(1);
              }}
              className={`rounded-md px-3.5 py-1.5 text-xs font-semibold transition ${
                sectionTab === "NEW_JOINER"
                  ? "bg-white text-slate-900 shadow-xs"
                  : "text-slate-600"
              }`}
            >
              New Joiners
            </button>
          )}
          <button
            type="button"
            onClick={() => {
              setSectionTab("REFRESHER");
              setSelectedIds([]);
              setPage(1);
            }}
            className={`rounded-md px-3.5 py-1.5 text-xs font-semibold transition ${
              sectionTab === "REFRESHER"
                ? "bg-white text-slate-900 shadow-xs"
                : "text-slate-600"
            }`}
          >
            Annual Refreshers
          </button>
          {!refresherOnly && (
            <button
              type="button"
              onClick={() => {
                setSectionTab("ALL");
                setSelectedIds([]);
                setPage(1);
              }}
              className={`rounded-md px-3.5 py-1.5 text-xs font-semibold transition ${
                sectionTab === "ALL"
                  ? "bg-white text-slate-900 shadow-xs"
                  : "text-slate-600"
              }`}
            >
              All (Mixed Bulk Booking)
            </button>
          )}
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <div className="relative w-56">
            <Search className="absolute left-2.5 top-2.5 h-3.5 w-3.5 text-slate-400" />
            <Input
              placeholder="Search name, ID, NIC..."
              value={search}
              onChange={(e) => {
                setSearch(e.target.value);
                setPage(1);
              }}
              className="h-8 pl-8 text-xs"
            />
          </div>
          <Select
            value={staffFilter}
            onValueChange={(v: any) => {
              setStaffFilter(v);
              setPage(1);
            }}
          >
            <SelectTrigger className="h-8 w-28 text-xs"><SelectValue /></SelectTrigger>
            <SelectContent>
              <SelectItem value="ALL">All Staff</SelectItem>
              <SelectItem value="LOCAL">Local</SelectItem>
              <SelectItem value="EXPAT">Expat</SelectItem>
            </SelectContent>
          </Select>
          <Select
            value={statusFilter}
            onValueChange={(v) => {
              setStatusFilter(v);
              setPage(1);
            }}
          >
            <SelectTrigger className="h-8 w-44 text-xs"><SelectValue /></SelectTrigger>
            <SelectContent>
              <SelectItem value="ALL">All Booking Statuses</SelectItem>
              <SelectItem value="NOT_BOOKED">Not booked</SelectItem>
              <SelectItem value="BOOKING_REQUESTED">Booking requested</SelectItem>
              <SelectItem value="PENDING_CONFIRMATION">Pending confirmation</SelectItem>
              <SelectItem value="REASSIGNED">Reassigned</SelectItem>
              <SelectItem value="CONFIRMED">Confirmed</SelectItem>
              <SelectItem value="PENDING_CANCELLATION_APPROVAL">Pending cancellation</SelectItem>
            </SelectContent>
          </Select>
          <Button variant="outline" size="sm" onClick={loadData}>
            <RefreshCw className={`h-3.5 w-3.5 ${loading ? "animate-spin" : ""}`} />
          </Button>
          {!readOnly && (
            <Button variant="outline" size="sm" onClick={() => setShowManualAdd(true)}>
              <Plus className="mr-1.5 h-3.5 w-3.5" />
              Manual Add
            </Button>
          )}
        </div>
      </div>

      {/* Main Split Layout: Employee List + Calendar Slot Booking Panel */}
      <div className={`grid grid-cols-1 gap-6 ${readOnly ? "" : "lg:grid-cols-12"}`}>
        <div className={`${readOnly ? "" : "lg:col-span-8"} rounded-xl border border-slate-200 bg-white`}>
          <div className="flex items-center justify-between border-b px-4 py-3">
            <div>
              <h3 className="text-sm font-semibold text-slate-900">
                Induction List ({totalItems})
              </h3>
              <p className="text-xs text-slate-500">
                {readOnly
                  ? "View-only induction status for your assigned divisions."
                  : `Select employees (individually or in bulk) and pick an available slot up to ${bookingWindowDays} days ahead.`}
              </p>
            </div>
            {!readOnly && bookableRows.length > 0 && (
              <Button
                variant="outline"
                size="sm"
                onClick={() =>
                  setSelectedIds(
                    selectedIds.length === bookableRows.length
                      ? []
                      : bookableRows.map((r) => r.id),
                  )
                }
              >
                {selectedIds.length === bookableRows.length
                  ? "Clear Selection"
                  : `Select All Bookable (${bookableRows.length})`}
              </Button>
            )}
          </div>

          {loading ? (
            <div className="flex h-48 items-center justify-center">
              <Loader2 className="h-5 w-5 animate-spin text-slate-500" />
            </div>
          ) : (
            <div className="overflow-x-auto">
              <Table>
                <TableHeader>
                  <TableRow>
                    {!readOnly && <TableHead className="w-9" />}
                    <TableHead>Employee</TableHead>
                    <TableHead>Sub-division</TableHead>
                    <TableHead>Type &amp; Due</TableHead>
                    <TableHead>Status &amp; Slot</TableHead>
                    {!readOnly && <TableHead className="text-right">Actions</TableHead>}
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {requests.length === 0 ? (
                    <TableRow>
                      <TableCell
                        colSpan={readOnly ? 4 : 6}
                        className="py-10 text-center text-sm text-slate-400"
                      >
                        No induction records found for your assigned sub-divisions. If you expected to see records, ask your administrator to check your sub-division assignment.
                      </TableCell>
                    </TableRow>
                  ) : (
                    requests.map((r) => {
                      const canSelect =
                        !readOnly &&
                        r.employeeStatus === "NOT_COMPLETED" &&
                        (r.bookingStatus === "NOT_BOOKED" ||
                          r.bookingStatus === "BOOKING_REQUESTED");
                      const checked = selectedIds.includes(r.id);

                      return (
                        <TableRow key={r.id}>
                          {!readOnly && (
                            <TableCell>
                              <Checkbox
                                disabled={!canSelect}
                                checked={checked}
                                onCheckedChange={(v) => {
                                  setSelectedIds((prev) =>
                                    v ? [...prev, r.id] : prev.filter((id) => id !== r.id),
                                  );
                                }}
                              />
                            </TableCell>
                          )}
                          <TableCell className="whitespace-normal">
                            <div className="font-medium text-slate-900">{r.employeeName}</div>
                            <div className="text-[11px] text-slate-500">
                              {r.employeeNo || r.nicOrPassport} · {r.localOrExpat}
                            </div>
                          </TableCell>
                          <TableCell className="text-xs whitespace-normal">
                            <div>{r.divisionName}</div>
                            <div className="text-slate-500">{r.subdivisionName}</div>
                          </TableCell>
                          <TableCell className="whitespace-normal space-y-1">
                            <Badge variant="outline" className="text-[11px]">
                              {r.inductionType === "NEW_JOINER" ? "New Joiner" : "Refresher"}
                            </Badge>
                            <div
                              className={`text-xs ${
                                r.isOverdue ? "font-semibold text-red-600" : "text-slate-600"
                              }`}
                            >
                              Due: {formatShortDate(r.dueDate)}
                            </div>
                          </TableCell>
                          <TableCell className="whitespace-normal">
                            <div className="space-y-1">
                              <div className="flex flex-wrap items-center gap-1">
                                <BookingStatusBadge status={r.bookingStatus} />
                                <EmployeeInductionStatusBadge
                                  status={r.employeeStatus}
                                  isOverdue={r.isOverdue}
                                />
                                <AcknowledgmentStatusBadge status={r.acknowledgmentStatus} />
                              </div>
                              {r.booking?.slot && (
                                <div className="text-[11px] text-slate-500">
                                  {formatShortDate(r.booking.slot.slotDate)} ·{" "}
                                  {r.booking.slot.startTime}–{r.booking.slot.endTime} ·{" "}
                                  {r.booking.venueName}
                                </div>
                              )}
                            </div>
                          </TableCell>
                          {!readOnly && (
                            <TableCell className="text-right">
                              <div className="flex justify-end gap-1.5">
                                {r.bookingStatus === "REASSIGNED" && r.booking && (
                                  <Button
                                    size="sm"
                                    variant="outline"
                                    onClick={() => setReassignTarget(r)}
                                  >
                                    Respond Slot
                                  </Button>
                                )}
                                {(r.bookingStatus === "CONFIRMED" ||
                                  r.bookingStatus === "PENDING_CONFIRMATION") &&
                                  r.employeeStatus === "NOT_COMPLETED" &&
                                  r.booking && (
                                    <Button
                                      size="sm"
                                      variant="ghost"
                                      onClick={() => {
                                        setCancelTarget(r);
                                        setCancelAction("CANCEL");
                                      }}
                                    >
                                      Cancel / Move
                                    </Button>
                                  )}
                                {canAcknowledgeOnBehalf &&
                                  r.employeeStatus === "COMPLETED" &&
                                  r.acknowledgmentStatus === "PENDING" && (
                                    <Button
                                      size="sm"
                                      variant="outline"
                                      onClick={() => handleAcknowledge(r.id)}
                                    >
                                      <CheckCircle className="mr-1 h-3.5 w-3.5 text-teal-600" />
                                      Acknowledge
                                    </Button>
                                  )}
                              </div>
                            </TableCell>
                          )}
                        </TableRow>
                      );
                    })
                  )}
                </TableBody>
              </Table>
            </div>
          )}
          {totalItems > 0 && (
            <PaginationComponent
              currentPage={page}
              totalPages={totalPages}
              itemsPerPage={limit}
              totalItems={totalItems}
              onPageChange={setPage}
              onItemsPerPageChange={(nextLimit) => {
                setLimit(nextLimit);
                setPage(1);
              }}
              itemsPerPageOptions={[10, 20, 50, 100]}
            />
          )}
        </div>

        {/* Right Panel: Slot-Based Calendar Picker */}
        {!readOnly && (
          <div className="lg:col-span-4 rounded-xl border border-slate-200 bg-white p-4 space-y-4 h-fit">
            <div className="flex items-center justify-between">
              <div>
                <h3 className="text-sm font-semibold text-slate-900">Book Induction Slot</h3>
                <p className="text-xs text-slate-500">
                  {selectedIds.length} employee(s) selected
                </p>
              </div>
              <Calendar className="h-4 w-4 text-slate-400" />
            </div>

            <div>
              <label className="mb-1.5 block text-xs font-medium text-slate-600">
                1. Pick an Available Date
              </label>
              {datesWithSlots.length === 0 ? (
                <p className="rounded-lg border border-dashed p-3 text-xs text-slate-400">
                  No induction dates published in the next {bookingWindowDays} days.
                </p>
              ) : (
                <div className="grid grid-cols-3 gap-1.5 max-h-40 overflow-y-auto">
                  {datesWithSlots.map((d) => (
                    <button
                      key={d.date}
                      type="button"
                      disabled={!d.hasAvailable}
                      onClick={() => {
                        setSelectedDate(d.date);
                        setSelectedSlotId("");
                      }}
                      className={`rounded-lg border px-2 py-1.5 text-left text-xs transition ${
                        selectedDate === d.date
                          ? "border-slate-900 bg-slate-900 text-white"
                          : d.hasAvailable
                            ? "border-slate-200 hover:border-slate-400"
                            : "border-slate-100 bg-slate-50 text-slate-300 cursor-not-allowed"
                      }`}
                    >
                      <div className="font-semibold">{formatShortDate(d.date)}</div>
                      <div className="text-[10px] opacity-80">
                        {d.hasAvailable
                          ? `${d.slots.filter((s) => s.isAvailable).length} open`
                          : "Unavailable"}
                      </div>
                    </button>
                  ))}
                </div>
              )}
            </div>

            <div>
              <label className="mb-1.5 block text-xs font-medium text-slate-600">
                2. Pick a Time Slot
              </label>
              <div className="space-y-1.5 max-h-44 overflow-y-auto">
                {slotsForSelectedDate.length === 0 ? (
                  <p className="text-xs text-slate-400">Select a date above.</p>
                ) : (
                  slotsForSelectedDate.map((slot) => (
                    <button
                      key={slot.id}
                      type="button"
                      disabled={!slot.isAvailable}
                      onClick={() => setSelectedSlotId(slot.id)}
                      className={`flex w-full items-center justify-between rounded-lg border px-3 py-2 text-xs transition ${
                        selectedSlotId === slot.id
                          ? "border-indigo-600 bg-indigo-50 text-indigo-900 font-semibold"
                          : slot.isAvailable
                            ? "border-slate-200 hover:border-slate-400"
                            : "border-slate-100 bg-slate-50 text-slate-400 cursor-not-allowed"
                      }`}
                    >
                      <span>
                        {slot.startTime} – {slot.endTime}
                      </span>
                      <span className="text-[11px]">
                        {slot.blockedReason
                          ? "Blocked"
                          : slot.holidayName
                            ? slot.holidayName
                            : slot.isAvailable
                              ? slot.bookedByMyTeam
                                ? slot.remainingSubDivisions === 0
                                  ? "Booked by your team (can add more)"
                                  : "Booked by your team (open)"
                                : "Available"
                              : "Full"}
                      </span>
                    </button>
                  ))
                )}
              </div>
            </div>

            <div>
              <label className="mb-1 block text-xs font-medium text-slate-600">
                3. Select Venue
              </label>
              <Select value={selectedVenueId} onValueChange={setSelectedVenueId}>
                <SelectTrigger className="w-full min-w-0 text-xs"><SelectValue placeholder="Choose venue..." /></SelectTrigger>
                <SelectContent>
                  {venues.map((v) => (
                    <SelectItem key={v.id} value={v.id}>{v.name}</SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>

            <div>
              <label className="mb-1 block text-xs font-medium text-slate-600">
                4. Remark (optional, e.g., translator required)
              </label>
              <Textarea
                rows={2}
                placeholder="Optional note for Onboarding team..."
                value={remark}
                onChange={(e) => setRemark(e.target.value)}
                className="text-xs resize-none"
              />
            </div>

            <Button
              className="w-full bg-slate-900 text-white hover:bg-slate-800"
              disabled={submitting || selectedIds.length === 0 || !selectedSlotId}
              onClick={handleBookSelected}
            >
              {submitting ? (
                <Loader2 className="mr-2 h-4 w-4 animate-spin" />
              ) : (
                <Check className="mr-2 h-4 w-4" />
              )}
              Confirm Booking ({selectedIds.length})
            </Button>

            <p className="text-[11px] text-slate-400">
              Cancel or reschedule is allowed directly up to {cutoffDays} day(s) before the session.
            </p>
          </div>
        )}
      </div>

      {/* Reassignment Acceptance Dialog */}
      <Dialog open={Boolean(reassignTarget)} onOpenChange={() => setReassignTarget(null)}>
        <DialogContent className="sm:max-w-lg">
          <DialogHeader>
            <DialogTitle>Respond to Reassigned Induction Slot</DialogTitle>
          </DialogHeader>
          {reassignTarget?.booking && (
            <div className="min-w-0 space-y-3 text-sm">
              <div className="rounded-lg bg-purple-50 p-3 text-xs text-purple-900">
                <p className="font-semibold">
                  Proposed Slot: {formatShortDate(reassignTarget.booking.slot.slotDate)} ·{" "}
                  {reassignTarget.booking.slot.startTime}–{reassignTarget.booking.slot.endTime}
                </p>
                <p className="mt-1">
                  Reason: {reassignTarget.booking.reviewerReason || "No reason provided"}
                </p>
              </div>
              <div>
                <label className="mb-1 block text-xs font-medium text-slate-600">
                  Or decline & choose another available slot:
                </label>
                <Select value={declineSlotId} onValueChange={setDeclineSlotId}>
                  <SelectTrigger className="w-full min-w-0 text-xs [&>[data-slot=select-value]]:!block [&>[data-slot=select-value]]:truncate">
                    <SelectValue placeholder="Pick alternative slot..." />
                  </SelectTrigger>
                  <SelectContent className="max-w-[calc(100vw-2rem)] sm:max-w-[464px]">
                    {availableSlots
                      .filter((s) => s.isAvailable)
                      .map((s) => (
                        <SelectItem
                          key={s.id}
                          value={s.id}
                          className="focus:bg-slate-100 focus:text-slate-900"
                        >
                          {formatShortDate(s.slotDate)} · {s.startTime}–{s.endTime}
                        </SelectItem>
                      ))}
                  </SelectContent>
                </Select>
              </div>
            </div>
          )}
          <DialogFooter className="gap-2 pt-1">
            <Button
              variant="outline"
              disabled={respondingReassign || !declineSlotId}
              onClick={() => handleRespondReassign("DECLINE_AND_REBOOK")}
            >
              Decline & Rebook
            </Button>
            <Button
              className="bg-slate-900 text-white hover:bg-slate-800"
              disabled={respondingReassign}
              onClick={() => handleRespondReassign("ACCEPT")}
            >
              Accept Proposed Slot
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      {/* Cancel / Reschedule Dialog */}
      <Dialog
        open={Boolean(cancelTarget)}
        onOpenChange={(open) => {
          if (!open) {
            setCancelTarget(null);
            setCancelReason("");
            setCancelNewSlotId("");
          }
        }}
      >
        <DialogContent className="sm:max-w-lg">
          <DialogHeader>
            <DialogTitle>Cancel or Reschedule Booking</DialogTitle>
          </DialogHeader>
          <div className="min-w-0 space-y-3">
            {cancelTarget?.booking && (
              <div className="rounded-lg border border-slate-200 bg-slate-50 px-3 py-2.5 text-xs text-slate-700">
                <div className="font-semibold text-slate-900">{cancelTarget.employeeName}</div>
                <div className="mt-0.5 text-slate-500">
                  Current slot: {formatShortDate(cancelTarget.booking.slot.slotDate)} ·{" "}
                  {cancelTarget.booking.slot.startTime}–{cancelTarget.booking.slot.endTime} ·{" "}
                  {cancelTarget.booking.venueName}
                </div>
              </div>
            )}
            <div>
              <label className="mb-1 block text-xs font-medium text-slate-600">Action</label>
              <Select value={cancelAction} onValueChange={(v: any) => setCancelAction(v)}>
                <SelectTrigger className="w-full min-w-0 text-xs [&>[data-slot=select-value]]:!block [&>[data-slot=select-value]]:truncate">
                  <SelectValue />
                </SelectTrigger>
                <SelectContent className="max-w-[calc(100vw-2rem)] sm:max-w-[464px]">
                  <SelectItem value="CANCEL" className="focus:bg-slate-100 focus:text-slate-900">
                    Cancel booking (before cut-off)
                  </SelectItem>
                  <SelectItem value="RESCHEDULE" className="focus:bg-slate-100 focus:text-slate-900">
                    Reschedule to another slot (before cut-off)
                  </SelectItem>
                  <SelectItem
                    value="REQUEST_NOT_COMPLETED_RESCHEDULE"
                    className="whitespace-normal leading-snug focus:bg-slate-100 focus:text-slate-900"
                  >
                    Session not completed / inside cut-off — Request Onboarding Head reschedule approval
                  </SelectItem>
                </SelectContent>
              </Select>
            </div>
            {(cancelAction === "RESCHEDULE" ||
              cancelAction === "REQUEST_NOT_COMPLETED_RESCHEDULE") && (
              <div>
                <label className="mb-1 block text-xs font-medium text-slate-600">
                  Select New / Proposed Slot
                </label>
                <Select value={cancelNewSlotId} onValueChange={setCancelNewSlotId}>
                  <SelectTrigger className="w-full min-w-0 text-xs [&>[data-slot=select-value]]:!block [&>[data-slot=select-value]]:truncate">
                    <SelectValue placeholder="Choose slot..." />
                  </SelectTrigger>
                  <SelectContent className="max-w-[calc(100vw-2rem)] sm:max-w-[464px]">
                    {availableSlots
                      .filter((s) => s.isAvailable)
                      .map((s) => (
                        <SelectItem
                          key={s.id}
                          value={s.id}
                          className="focus:bg-slate-100 focus:text-slate-900"
                        >
                          {formatShortDate(s.slotDate)} · {s.startTime}–{s.endTime}
                        </SelectItem>
                      ))}
                  </SelectContent>
                </Select>
              </div>
            )}
            <div>
              <label className="mb-1 block text-xs font-medium text-slate-600">Reason</label>
              <Textarea
                rows={3}
                value={cancelReason}
                onChange={(e) => setCancelReason(e.target.value)}
                placeholder="Reason for cancellation or reschedule..."
                className="text-xs resize-none"
              />
            </div>
          </div>
          <DialogFooter className="gap-2 pt-1">
            <Button
              variant="outline"
              onClick={() => {
                setCancelTarget(null);
                setCancelReason("");
                setCancelNewSlotId("");
              }}
            >
              Close
            </Button>
            <Button
              className="bg-slate-900 text-white hover:bg-slate-800"
              disabled={cancelling}
              onClick={handleCancelOrReschedule}
            >
              {cancelling ? (
                <Loader2 className="mr-1.5 h-4 w-4 animate-spin" />
              ) : cancelAction === "CANCEL" ? (
                <XCircle className="mr-1.5 h-4 w-4" />
              ) : (
                <Check className="mr-1.5 h-4 w-4" />
              )}
              Submit
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      {/* Manual Request Addition Dialog */}
      <Dialog open={showManualAdd} onOpenChange={setShowManualAdd}>
        <DialogContent className="sm:max-w-lg">
          <DialogHeader>
            <DialogTitle>Manually Add Induction Request</DialogTitle>
          </DialogHeader>
          <div className="min-w-0 space-y-3">
            <div className="grid grid-cols-2 gap-3">
              <div>
                <label className="mb-1 block text-xs font-medium text-slate-600">Record Type</label>
                <Select
                  value={manualTargetType}
                  onValueChange={(v: "EMPLOYEE" | "CANDIDATE") => setManualTargetType(v)}
                >
                  <SelectTrigger className="w-full min-w-0 text-xs"><SelectValue /></SelectTrigger>
                  <SelectContent>
                    <SelectItem value="EMPLOYEE">Employee</SelectItem>
                    <SelectItem value="CANDIDATE">Candidate</SelectItem>
                  </SelectContent>
                </Select>
              </div>
              <div>
                <label className="mb-1 block text-xs font-medium text-slate-600">
                  Induction Type
                </label>
                <Select
                  value={manualInductionType}
                  onValueChange={(v: "NEW_JOINER" | "REFRESHER") => setManualInductionType(v)}
                >
                  <SelectTrigger className="w-full min-w-0 text-xs"><SelectValue /></SelectTrigger>
                  <SelectContent>
                    <SelectItem value="NEW_JOINER">New Joiner</SelectItem>
                    <SelectItem value="REFRESHER">Refresher</SelectItem>
                  </SelectContent>
                </Select>
              </div>
            </div>
            <div>
              <label className="mb-1 block text-xs font-medium text-slate-600">
                Employee No / NIC or Passport / IDs (comma or newline separated)
              </label>
              <Textarea
                rows={3}
                placeholder="e.g., EMP001, 199512345678"
                value={manualIdsInput}
                onChange={(e) => setManualIdsInput(e.target.value)}
                className="text-xs resize-none"
              />
            </div>
          </div>
          <DialogFooter className="gap-2 pt-1">
            <Button variant="outline" onClick={() => setShowManualAdd(false)}>
              Cancel
            </Button>
            <Button
              className="bg-slate-900 text-white hover:bg-slate-800"
              disabled={addingManual}
              onClick={async () => {
                const targetIds = manualIdsInput
                  .split(/[\n,]+/)
                  .map((s) => s.trim())
                  .filter(Boolean);
                if (targetIds.length === 0) {
                  toast.error("Enter at least one Employee No / NIC / ID.");
                  return;
                }
                setAddingManual(true);
                try {
                  await manualCreateInductionRequests({
                    targetType: manualTargetType,
                    targetIds,
                    inductionType: manualInductionType,
                  });
                  toast.success("Manual induction request(s) added.");
                  setShowManualAdd(false);
                  setManualIdsInput("");
                  await loadData();
                } catch (err: any) {
                  toast.error(err?.message || "Failed to add manual induction request");
                } finally {
                  setAddingManual(false);
                }
              }}
            >
              {addingManual && <Loader2 className="mr-1.5 h-4 w-4 animate-spin" />}
              Add Request
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  );
}
