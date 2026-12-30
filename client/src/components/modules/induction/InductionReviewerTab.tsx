"use client";

import { useCallback, useEffect, useMemo, useState } from "react";
import toast from "react-hot-toast";
import {
  Bell,
  CalendarCheck,
  Check,
  Loader2,
  RefreshCw,
  Search,
  Send,
  X,
} from "lucide-react";

import PaginationComponent from "@/components/modules/division-head/ui/PaginationComponent";

import {
  cancelOrRescheduleBooking,
  completeInductionSession,
  decideCancellationRequest,
  getInductionRequests,
  getInductionSlots,
  getPendingCancellationRequests,
  getSessionRoster,
  reviewInductionBooking,
  sendManualInductionReminder,
  sendRequestToBook,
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
import { BookingStatusBadge, formatShortDate } from "./InductionStatusBadge";
import type { InductionRequestRow, InductionSlot } from "./types";

interface InductionReviewerTabProps {
  isHeadOrAdmin?: boolean;
}

export default function InductionReviewerTab({
  isHeadOrAdmin = false,
}: InductionReviewerTabProps) {
  const [subTab, setSubTab] = useState<
    "REVIEW_QUEUE" | "FOLLOW_UPS" | "SESSION_ROSTER" | "CANCELLATIONS"
  >("REVIEW_QUEUE");
  const [loading, setLoading] = useState(true);
  const [loadingFollowUps, setLoadingFollowUps] = useState(false);

  const [pendingRequests, setPendingRequests] = useState<InductionRequestRow[]>([]);
  const [unbookedRequests, setUnbookedRequests] = useState<InductionRequestRow[]>([]);
  const [slots, setSlots] = useState<InductionSlot[]>([]);
  const [pendingCancellations, setPendingCancellations] = useState<any[]>([]);

  // Follow-ups server-side pagination & filters
  const [followUpPage, setFollowUpPage] = useState(1);
  const [followUpLimit, setFollowUpLimit] = useState(20);
  const [followUpTotal, setFollowUpTotal] = useState(0);
  const [followUpTotalPages, setFollowUpTotalPages] = useState(1);
  const [followUpSearch, setFollowUpSearch] = useState("");
  const [followUpType, setFollowUpType] = useState<"ALL" | "NEW_JOINER" | "REFRESHER">("ALL");

  // Review action modal (Reject / Assign Another Slot / Reviewer Cancel for Approval)
  const [reviewBookingId, setReviewBookingId] = useState<string | null>(null);
  const [reviewAction, setReviewAction] = useState<
    "REJECT" | "ASSIGN_ANOTHER_SLOT" | "REVIEWER_CANCEL_FOR_APPROVAL"
  >("REJECT");
  const [reviewReason, setReviewReason] = useState("");
  const [reassignSlotId, setReassignSlotId] = useState("");

  // Follow-up selection & manual reminder modal
  const [followUpSelected, setFollowUpSelected] = useState<string[]>([]);
  const [showReminderModal, setShowReminderModal] = useState(false);
  const [reminderRoles, setReminderRoles] = useState<
    ("DIVISION_ER" | "DIVISION_HEAD" | "HRBP" | "HRBP_HEAD")[]
  >(["DIVISION_ER", "HRBP"]);
  const [reminderNote, setReminderNote] = useState("");

  // Session Roster
  const [activeSlotId, setActiveSlotId] = useState<string>("");
  const [rosterData, setRosterData] = useState<any>(null);
  const [attendanceMap, setAttendanceMap] = useState<
    Record<string, { status: "ATTENDED" | "NO_SHOW"; completionDate: string }>
  >({});
  const [completingSession, setCompletingSession] = useState(false);

  const loadCore = useCallback(async () => {
    setLoading(true);
    try {
      const [reqRes, slotRes, cancelRes] = await Promise.all([
        getInductionRequests({
          employeeStatus: "NOT_COMPLETED",
          bookingStatus: "PENDING_CONFIRMATION",
        }),
        getInductionSlots(),
        getPendingCancellationRequests(),
      ]);
      setPendingRequests(reqRes.data || []);
      setSlots(slotRes.data || []);
      setPendingCancellations(cancelRes.data || []);
    } catch (err: any) {
      toast.error(err?.message || "Failed to load reviewer workspace");
    } finally {
      setLoading(false);
    }
  }, []);

  const loadFollowUps = useCallback(async () => {
    setLoadingFollowUps(true);
    try {
      const res = await getInductionRequests({
        employeeStatus: "NOT_COMPLETED",
        bookingStatus: "UNBOOKED",
        inductionType: followUpType === "ALL" ? undefined : followUpType,
        search: followUpSearch.trim() || undefined,
        page: followUpPage,
        limit: followUpLimit,
      });
      setUnbookedRequests(res.data || []);
      setFollowUpTotal(res.pagination?.total ?? res.data?.length ?? 0);
      setFollowUpTotalPages(res.pagination?.totalPages ?? 1);
    } catch (err: any) {
      toast.error(err?.message || "Failed to load unbooked employees");
    } finally {
      setLoadingFollowUps(false);
    }
  }, [followUpType, followUpSearch, followUpPage, followUpLimit]);

  const loadAll = useCallback(async () => {
    await Promise.all([loadCore(), loadFollowUps()]);
  }, [loadCore, loadFollowUps]);

  useEffect(() => {
    loadCore();
  }, [loadCore]);

  useEffect(() => {
    const t = setTimeout(() => {
      loadFollowUps();
    }, 200);
    return () => clearTimeout(t);
  }, [loadFollowUps]);

  // Group pending confirmation bookings by bookingId
  const pendingBookings = useMemo(() => {
    const map = new Map<
      string,
      {
        bookingId: string;
        divisionName: string;
        subdivisionName: string;
        slotDate: string;
        slotTime: string;
        venueName: string;
        remark: string | null;
        items: InductionRequestRow[];
      }
    >();
    for (const r of pendingRequests) {
      if (r.bookingStatus !== "PENDING_CONFIRMATION" || !r.booking) continue;
      const b = r.booking;
      const entry = map.get(b.id) ?? {
        bookingId: b.id,
        divisionName: r.divisionName,
        subdivisionName: r.subdivisionName,
        slotDate: b.slot.slotDate,
        slotTime: `${b.slot.startTime}–${b.slot.endTime}`,
        venueName: b.venueName,
        remark: b.remark,
        items: [],
      };
      entry.items.push(r);
      map.set(b.id, entry);
    }
    return [...map.values()];
  }, [pendingRequests]);

  const activeSessionSlots = useMemo(
    () => slots.filter((s) => !s.isSessionCompleted && (s.bookings?.length ?? 0) > 0),
    [slots],
  );

  const handleConfirmBooking = async (bookingId: string) => {
    try {
      await reviewInductionBooking(bookingId, { action: "CONFIRM" });
      toast.success("Booking confirmed.");
      await loadAll();
    } catch (err: any) {
      toast.error(err?.message || "Failed to confirm booking");
    }
  };

  const handleSubmitReviewModal = async () => {
    if (!reviewBookingId) return;
    if (!reviewReason.trim()) {
      toast.error("Please enter a reason.");
      return;
    }
    try {
      if (reviewAction === "REVIEWER_CANCEL_FOR_APPROVAL") {
        await cancelOrRescheduleBooking(reviewBookingId, {
          action: "REVIEWER_CANCEL_FOR_APPROVAL",
          reason: reviewReason.trim(),
        });
        toast.success("Cancellation sent to Onboarding Head for approval.");
      } else {
        if (reviewAction === "ASSIGN_ANOTHER_SLOT" && !reassignSlotId) {
          toast.error("Please select a new slot.");
          return;
        }
        await reviewInductionBooking(reviewBookingId, {
          action: reviewAction,
          reason: reviewReason.trim(),
          newSlotId:
            reviewAction === "ASSIGN_ANOTHER_SLOT" ? reassignSlotId : undefined,
        });
        toast.success(
          reviewAction === "REJECT"
            ? "Booking rejected."
            : "Alternative slot proposed to ER.",
        );
      }
      setReviewBookingId(null);
      setReviewReason("");
      setReassignSlotId("");
      await loadAll();
    } catch (err: any) {
      toast.error(err?.message || "Action failed");
    }
  };

  const loadRosterForSlot = async (slotId: string) => {
    setActiveSlotId(slotId);
    try {
      const res = await getSessionRoster(slotId);
      setRosterData(res.data);
      const defaultDate = res.data?.slotDate
        ? String(res.data.slotDate).slice(0, 10)
        : new Date().toISOString().slice(0, 10);
      const initMap: Record<
        string,
        { status: "ATTENDED" | "NO_SHOW"; completionDate: string }
      > = {};
      for (const b of res.data?.bookings || []) {
        for (const r of b.requests || []) {
          initMap[r.id] = {
            status: r.attendanceStatus || "ATTENDED",
            completionDate: defaultDate,
          };
        }
      }
      setAttendanceMap(initMap);
    } catch (err: any) {
      toast.error(err?.message || "Failed to load session roster");
    }
  };

  const handleCompleteSession = async () => {
    if (!activeSlotId) return;
    const entries = Object.entries(attendanceMap).map(([requestId, val]) => ({
      requestId,
      attendanceStatus: val.status,
      completionDate: val.status === "ATTENDED" ? val.completionDate : undefined,
    }));
    if (entries.length === 0) {
      toast.error("No attendees in this session.");
      return;
    }

    setCompletingSession(true);
    try {
      const res = await completeInductionSession(activeSlotId, { entries });
      toast.success(
        `Session completed (${res.data.attendedCount} attended, ${res.data.noShowCount} no-show).`,
      );
      setRosterData(null);
      setActiveSlotId("");
      await loadAll();
    } catch (err: any) {
      toast.error(err?.message || "Failed to complete session");
    } finally {
      setCompletingSession(false);
    }
  };

  const handleRequestToBook = async () => {
    if (followUpSelected.length === 0) {
      toast.error("Select at least one unbooked employee.");
      return;
    }
    try {
      await sendRequestToBook({ requestIds: followUpSelected });
      toast.success("Request to Book sent.");
      setFollowUpSelected([]);
      await loadAll();
    } catch (err: any) {
      toast.error(err?.message || "Failed to send Request to Book");
    }
  };

  const handleSendManualReminder = async () => {
    if (followUpSelected.length === 0 || reminderRoles.length === 0) {
      toast.error("Select employees and at least one recipient role.");
      return;
    }
    try {
      await sendManualInductionReminder({
        requestIds: followUpSelected,
        recipientRoles: reminderRoles,
        messageNote: reminderNote.trim() || undefined,
      });
      toast.success("Manual reminder sent.");
      setShowReminderModal(false);
      setReminderNote("");
      setFollowUpSelected([]);
      await loadAll();
    } catch (err: any) {
      toast.error(err?.message || "Failed to send manual reminder");
    }
  };

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex flex-wrap items-center gap-1 rounded-lg bg-slate-100 p-1">
          <button
            type="button"
            onClick={() => setSubTab("REVIEW_QUEUE")}
            className={`rounded-md px-3 py-1.5 text-xs font-semibold ${
              subTab === "REVIEW_QUEUE" ? "bg-white text-slate-900 shadow-xs" : "text-slate-600"
            }`}
          >
            Booking Review ({pendingBookings.length})
          </button>
          <button
            type="button"
            onClick={() => setSubTab("FOLLOW_UPS")}
            className={`rounded-md px-3 py-1.5 text-xs font-semibold ${
              subTab === "FOLLOW_UPS" ? "bg-white text-slate-900 shadow-xs" : "text-slate-600"
            }`}
          >
            Not Booked / Follow-Ups ({followUpTotal})
          </button>
          <button
            type="button"
            onClick={() => setSubTab("SESSION_ROSTER")}
            className={`rounded-md px-3 py-1.5 text-xs font-semibold ${
              subTab === "SESSION_ROSTER" ? "bg-white text-slate-900 shadow-xs" : "text-slate-600"
            }`}
          >
            Session Day Roster ({activeSessionSlots.length})
          </button>
          <button
            type="button"
            onClick={() => setSubTab("CANCELLATIONS")}
            className={`rounded-md px-3 py-1.5 text-xs font-semibold ${
              subTab === "CANCELLATIONS" ? "bg-white text-slate-900 shadow-xs" : "text-slate-600"
            }`}
          >
            Cancellation Approvals ({pendingCancellations.length})
          </button>
        </div>

        <Button variant="outline" size="sm" onClick={loadAll}>
          <RefreshCw className={`h-3.5 w-3.5 ${loading ? "animate-spin" : ""}`} />
        </Button>
      </div>

      {/* 1. Booking Review Queue */}
      {subTab === "REVIEW_QUEUE" && (
        <div className="space-y-4">
          {pendingBookings.length === 0 ? (
            <div className="rounded-xl border bg-white p-10 text-center text-sm text-slate-400">
              No bookings awaiting confirmation.
            </div>
          ) : (
            pendingBookings.map((b) => (
              <div
                key={b.bookingId}
                className="rounded-xl border border-slate-200 bg-white p-4 space-y-3"
              >
                <div className="flex flex-wrap items-center justify-between gap-2 border-b pb-3">
                  <div>
                    <p className="text-sm font-semibold text-slate-900">
                      {b.divisionName} / {b.subdivisionName} — {formatShortDate(b.slotDate)} (
                      {b.slotTime})
                    </p>
                    <p className="text-xs text-slate-500">
                      Venue: {b.venueName} {b.remark ? `· Remark: ${b.remark}` : ""}
                    </p>
                  </div>
                  <div className="flex flex-wrap gap-2">
                    <Button
                      size="sm"
                      className="bg-slate-900 text-white hover:bg-slate-800"
                      onClick={() => handleConfirmBooking(b.bookingId)}
                    >
                      <Check className="mr-1.5 h-3.5 w-3.5" />
                      Confirm
                    </Button>
                    <Button
                      size="sm"
                      variant="outline"
                      onClick={() => {
                        setReviewBookingId(b.bookingId);
                        setReviewAction("ASSIGN_ANOTHER_SLOT");
                        setReviewReason("");
                        setReassignSlotId("");
                      }}
                    >
                      Assign Another Slot
                    </Button>
                    <Button
                      size="sm"
                      variant="outline"
                      className="text-red-600"
                      onClick={() => {
                        setReviewBookingId(b.bookingId);
                        setReviewAction("REJECT");
                        setReviewReason("");
                      }}
                    >
                      <X className="mr-1.5 h-3.5 w-3.5" />
                      Reject
                    </Button>
                  </div>
                </div>
                <Table>
                  <TableHeader>
                    <TableRow>
                      <TableHead>Employee</TableHead>
                      <TableHead>Attendee Type</TableHead>
                      <TableHead>Staff</TableHead>
                      <TableHead>Due Date</TableHead>
                    </TableRow>
                  </TableHeader>
                  <TableBody>
                    {b.items.map((item) => (
                      <TableRow key={item.id}>
                        <TableCell className="font-medium">{item.employeeName}</TableCell>
                        <TableCell>
                          <Badge variant="outline">
                            {item.inductionType === "NEW_JOINER" ? "New Joiner" : "Refresher"}
                          </Badge>
                        </TableCell>
                        <TableCell className="text-xs">{item.localOrExpat}</TableCell>
                        <TableCell className="text-xs">{formatShortDate(item.dueDate)}</TableCell>
                      </TableRow>
                    ))}
                  </TableBody>
                </Table>
              </div>
            ))
          )}
        </div>
      )}

      {/* 2. Follow-ups (Request to Book + Manual Reminders) */}
      {subTab === "FOLLOW_UPS" && (
        <div className="rounded-xl border border-slate-200 bg-white">
          <div className="flex flex-wrap items-center justify-between gap-3 border-b px-4 py-3">
            <h3 className="text-sm font-semibold text-slate-900">
              Not Booked / Booking Requested ({followUpTotal})
            </h3>
            <div className="flex flex-wrap items-center gap-2">
              <div className="relative w-56">
                <Search className="pointer-events-none absolute left-2.5 top-2 h-3.5 w-3.5 text-slate-400" />
                <Input
                  placeholder="Search name, ID, NIC..."
                  value={followUpSearch}
                  onChange={(e) => {
                    setFollowUpSearch(e.target.value);
                    setFollowUpPage(1);
                    setFollowUpSelected([]);
                  }}
                  className="h-8 pl-8 text-xs"
                />
              </div>
              <Select
                value={followUpType}
                onValueChange={(val) => {
                  setFollowUpType(val as "ALL" | "NEW_JOINER" | "REFRESHER");
                  setFollowUpPage(1);
                  setFollowUpSelected([]);
                }}
              >
                <SelectTrigger className="h-8 w-36 text-xs">
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="ALL">All Types</SelectItem>
                  <SelectItem value="NEW_JOINER">New Joiners</SelectItem>
                  <SelectItem value="REFRESHER">Refreshers</SelectItem>
                </SelectContent>
              </Select>
              <Button
                size="sm"
                variant="outline"
                disabled={followUpSelected.length === 0}
                onClick={handleRequestToBook}
              >
                <Send className="mr-1.5 h-3.5 w-3.5" />
                Request to Book ({followUpSelected.length})
              </Button>
              <Button
                size="sm"
                className="bg-slate-900 text-white hover:bg-slate-800"
                disabled={followUpSelected.length === 0}
                onClick={() => setShowReminderModal(true)}
              >
                <Bell className="mr-1.5 h-3.5 w-3.5" />
                Send Manual Reminder
              </Button>
            </div>
          </div>

          <div className="overflow-x-auto">
            <Table>
              <TableHeader>
                <TableRow>
                  <TableHead className="w-10">
                    <Checkbox
                      checked={
                        unbookedRequests.length > 0 &&
                        unbookedRequests.every((r) => followUpSelected.includes(r.id))
                      }
                      onCheckedChange={(v) => {
                        const pageIds = unbookedRequests.map((r) => r.id);
                        setFollowUpSelected((prev) =>
                          v
                            ? Array.from(new Set([...prev, ...pageIds]))
                            : prev.filter((id) => !pageIds.includes(id)),
                        );
                      }}
                    />
                  </TableHead>
                  <TableHead className="whitespace-normal">Employee</TableHead>
                  <TableHead className="whitespace-normal">Division / Sub-division</TableHead>
                  <TableHead className="whitespace-normal">Type</TableHead>
                  <TableHead className="whitespace-normal">Due Date</TableHead>
                  <TableHead className="whitespace-normal">Status</TableHead>
                  <TableHead className="whitespace-normal">Last Reminder</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {loadingFollowUps ? (
                  <TableRow>
                    <TableCell colSpan={7} className="py-10 text-center text-xs text-slate-400">
                      <Loader2 className="mx-auto h-5 w-5 animate-spin text-slate-400" />
                    </TableCell>
                  </TableRow>
                ) : unbookedRequests.length === 0 ? (
                  <TableRow>
                    <TableCell colSpan={7} className="py-8 text-center text-xs text-slate-400">
                      No unbooked induction records match your filters.
                    </TableCell>
                  </TableRow>
                ) : (
                  unbookedRequests.map((r) => (
                    <TableRow key={r.id}>
                      <TableCell>
                        <Checkbox
                          checked={followUpSelected.includes(r.id)}
                          onCheckedChange={(v) =>
                            setFollowUpSelected((prev) =>
                              v ? [...prev, r.id] : prev.filter((id) => id !== r.id),
                            )
                          }
                        />
                      </TableCell>
                      <TableCell className="whitespace-normal font-medium">
                        <div>{r.employeeName}</div>
                        <div className="text-[11px] font-normal text-slate-500">
                          {r.employeeIdCode || r.employeeNo || "—"} · {r.localOrExpat}
                        </div>
                      </TableCell>
                      <TableCell className="whitespace-normal text-xs">
                        {r.divisionName} / {r.subdivisionName}
                      </TableCell>
                      <TableCell className="whitespace-normal">
                        <Badge variant="outline" className="text-[11px]">
                          {r.inductionType === "NEW_JOINER" ? "New Joiner" : "Refresher"}
                        </Badge>
                      </TableCell>
                      <TableCell className="whitespace-normal text-xs">
                        <span className={r.isOverdue ? "font-semibold text-red-600" : ""}>
                          {formatShortDate(r.dueDate)} {r.isOverdue ? "(Overdue)" : ""}
                        </span>
                      </TableCell>
                      <TableCell className="whitespace-normal">
                        <BookingStatusBadge status={r.bookingStatus} />
                      </TableCell>
                      <TableCell className="whitespace-normal text-xs text-slate-500">
                        {r.lastReminderAt
                          ? `${formatShortDate(r.lastReminderAt)} (${r.lastReminderType})`
                          : "None"}
                      </TableCell>
                    </TableRow>
                  ))
                )}
              </TableBody>
            </Table>
          </div>
          {followUpTotal > 0 && (
            <div className="border-t border-slate-100 p-4">
              <PaginationComponent
                currentPage={followUpPage}
                totalPages={followUpTotalPages}
                itemsPerPage={followUpLimit}
                totalItems={followUpTotal}
                itemsPerPageOptions={[10, 20, 50, 100]}
                onPageChange={setFollowUpPage}
                onItemsPerPageChange={(val) => {
                  setFollowUpLimit(val);
                  setFollowUpPage(1);
                }}
              />
            </div>
          )}
        </div>
      )}

      {/* 3. Session Day Roster */}
      {subTab === "SESSION_ROSTER" && (
        <div className="grid grid-cols-1 gap-5 lg:grid-cols-12">
          <div className="lg:col-span-4 rounded-xl border bg-white p-4 space-y-2">
            <h3 className="text-sm font-semibold text-slate-900">Scheduled Sessions</h3>
            {activeSessionSlots.length === 0 ? (
              <p className="text-xs text-slate-400">No active sessions with bookings.</p>
            ) : (
              activeSessionSlots.map((slot) => (
                <button
                  key={slot.id}
                  type="button"
                  onClick={() => loadRosterForSlot(slot.id)}
                  className={`w-full rounded-lg border p-3 text-left text-xs transition ${
                    activeSlotId === slot.id
                      ? "border-slate-900 bg-slate-900 text-white"
                      : "border-slate-200 hover:border-slate-400"
                  }`}
                >
                  <div className="font-semibold">
                    {formatShortDate(slot.slotDate)} · {slot.startTime}–{slot.endTime}
                  </div>
                  <div className="mt-1 opacity-80">
                    {slot.bookings?.length ?? 0} sub-division team(s) booked
                  </div>
                </button>
              ))
            )}
          </div>

          <div className="lg:col-span-8 rounded-xl border bg-white p-4">
            {!rosterData ? (
              <p className="py-12 text-center text-sm text-slate-400">
                Select a session on the left to open the Session Roster.
              </p>
            ) : (
              <div className="space-y-4">
                <div className="flex flex-wrap items-center justify-between gap-2 border-b pb-3">
                  <div>
                    <h3 className="text-sm font-semibold text-slate-900">
                      Session Roster — {formatShortDate(rosterData.slotDate)} (
                      {rosterData.startTime}–{rosterData.endTime})
                    </h3>
                    <p className="text-xs text-slate-500">
                      Teams sharing this slot are listed separately. Mark Attended or No-show.
                    </p>
                  </div>
                  <Button
                    className="bg-slate-900 text-white hover:bg-slate-800"
                    disabled={completingSession}
                    onClick={handleCompleteSession}
                  >
                    {completingSession ? (
                      <Loader2 className="mr-1.5 h-4 w-4 animate-spin" />
                    ) : (
                      <CalendarCheck className="mr-1.5 h-4 w-4" />
                    )}
                    Complete Session
                  </Button>
                </div>

                {(rosterData.bookings || []).map((booking: any) => (
                  <div key={booking.id} className="rounded-lg border p-3 space-y-2">
                    <div className="flex items-center justify-between">
                      <span className="text-xs font-semibold text-slate-800">
                        {booking.divisionCode} / {booking.subdivisionCode} · Venue:{" "}
                        {booking.venueName}
                      </span>
                      <Button
                        size="sm"
                        variant="ghost"
                        className="text-red-600 h-7 text-xs"
                        onClick={() => {
                          setReviewBookingId(booking.id);
                          setReviewAction("REVIEWER_CANCEL_FOR_APPROVAL");
                        }}
                      >
                        Cancel (For Head Approval)
                      </Button>
                    </div>
                    <Table>
                      <TableHeader>
                        <TableRow>
                          <TableHead>Employee</TableHead>
                          <TableHead>Type</TableHead>
                          <TableHead>Attendance</TableHead>
                          <TableHead>Completion Date</TableHead>
                        </TableRow>
                      </TableHeader>
                      <TableBody>
                        {(booking.requests || []).map((r: any) => {
                          const person = r.employee ?? r.candidate;
                          const val = attendanceMap[r.id] || {
                            status: "ATTENDED",
                            completionDate: String(rosterData.slotDate).slice(0, 10),
                          };
                          return (
                            <TableRow key={r.id}>
                              <TableCell className="text-xs font-medium">
                                {person?.fullName ?? "Employee"}
                              </TableCell>
                              <TableCell>
                                <Badge variant="outline" className="text-[11px]">
                                  {r.inductionType === "NEW_JOINER" ? "New Joiner" : "Refresher"}
                                </Badge>
                              </TableCell>
                              <TableCell>
                                <Select
                                  value={val.status}
                                  onValueChange={(st: "ATTENDED" | "NO_SHOW") =>
                                    setAttendanceMap((prev) => ({
                                      ...prev,
                                      [r.id]: { ...val, status: st },
                                    }))
                                  }
                                >
                                  <SelectTrigger className="h-8 w-32 text-xs"><SelectValue /></SelectTrigger>
                                  <SelectContent>
                                    <SelectItem value="ATTENDED">Attended</SelectItem>
                                    <SelectItem value="NO_SHOW">No-show</SelectItem>
                                  </SelectContent>
                                </Select>
                              </TableCell>
                              <TableCell>
                                {val.status === "ATTENDED" ? (
                                  <Input
                                    type="date"
                                    className="h-8 w-40 text-xs"
                                    value={val.completionDate}
                                    onChange={(e) =>
                                      setAttendanceMap((prev) => ({
                                        ...prev,
                                        [r.id]: { ...val, completionDate: e.target.value },
                                      }))
                                    }
                                  />
                                ) : (
                                  <span className="text-xs text-slate-400">Must re-sit</span>
                                )}
                              </TableCell>
                            </TableRow>
                          );
                        })}
                      </TableBody>
                    </Table>
                  </div>
                ))}
              </div>
            )}
          </div>
        </div>
      )}

      {/* 4. Cancellation & Reschedule Approvals (Onboarding Head) */}
      {subTab === "CANCELLATIONS" && (
        <div className="space-y-4">
          {pendingCancellations.length === 0 ? (
            <div className="rounded-xl border bg-white p-10 text-center text-sm text-slate-400">
              No pending cancellation or reschedule approval requests.
            </div>
          ) : (
            pendingCancellations.map((c) => {
              const attendees = c.booking?.requests || [];
              return (
                <div
                  key={c.id}
                  className="rounded-xl border border-slate-200 bg-white p-4 space-y-3"
                >
                  <div className="flex flex-wrap items-start justify-between gap-3 border-b border-slate-100 pb-3">
                    <div className="space-y-1 text-xs">
                      <div className="flex flex-wrap items-center gap-2">
                        <span className="text-sm font-semibold text-slate-900">
                          {c.divisionName || c.booking?.divisionCode} /{" "}
                          {c.subdivisionName || c.booking?.subdivisionCode}
                        </span>
                        <Badge variant="outline" className="text-[11px]">
                          {c.type === "REVIEWER_CANCELLATION"
                            ? "Reviewer-Initiated Cancellation"
                            : "ER Not-Completed Reschedule Request"}
                        </Badge>
                      </div>
                      <div className="text-slate-600">
                        Current Slot: {formatShortDate(c.booking?.slot?.slotDate)} ·{" "}
                        {c.booking?.slot?.startTime}–{c.booking?.slot?.endTime}
                        {c.booking?.venueName ? ` · ${c.booking.venueName}` : ""}
                        {c.proposedSlot &&
                          ` → Proposed: ${formatShortDate(c.proposedSlot.slotDate)} · ${c.proposedSlot.startTime}–${c.proposedSlot.endTime}`}
                      </div>
                      <div className="text-slate-500">
                        Reason: <span className="text-slate-700">{c.reason}</span>
                        {c.requestedByName && (
                          <span className="ml-2 text-slate-400">
                            · Requested by {c.requestedByName}
                          </span>
                        )}
                      </div>
                    </div>
                    {isHeadOrAdmin && (
                      <div className="flex gap-2">
                        <Button
                          size="sm"
                          variant="outline"
                          onClick={async () => {
                            try {
                              await decideCancellationRequest(c.id, { decision: "REJECT" });
                              toast.success("Cancellation rejected; booking remains Confirmed.");
                              await loadAll();
                            } catch (err: any) {
                              toast.error(err?.message || "Failed to reject cancellation");
                            }
                          }}
                        >
                          <X className="mr-1.5 h-3.5 w-3.5" />
                          Reject
                        </Button>
                        <Button
                          size="sm"
                          className="bg-slate-900 text-white hover:bg-slate-800"
                          onClick={async () => {
                            try {
                              await decideCancellationRequest(c.id, { decision: "APPROVE" });
                              toast.success("Cancellation/reschedule approved.");
                              await loadAll();
                            } catch (err: any) {
                              toast.error(err?.message || "Failed to approve cancellation");
                            }
                          }}
                        >
                          <Check className="mr-1.5 h-3.5 w-3.5" />
                          Approve
                        </Button>
                      </div>
                    )}
                  </div>

                  {attendees.length === 0 ? (
                    <p className="text-xs text-slate-400">
                      No linked candidate/employee records on this booking.
                    </p>
                  ) : (
                    <Table>
                      <TableHeader>
                        <TableRow>
                          <TableHead>Candidate / Employee</TableHead>
                          <TableHead>ID / NIC</TableHead>
                          <TableHead>Department &amp; Role</TableHead>
                          <TableHead>Attendee Type</TableHead>
                          <TableHead>Staff</TableHead>
                          <TableHead>Due Date</TableHead>
                        </TableRow>
                      </TableHeader>
                      <TableBody>
                        {attendees.map((item: InductionRequestRow & {
                          employee?: {
                            fullName?: string;
                            employeeNo?: string | null;
                            employeeId?: string | null;
                            nicOrPassport?: string;
                            email?: string;
                            positionAppliedFor?: string;
                            department?: { name?: string };
                            designation?: { title?: string };
                          };
                          candidate?: {
                            fullName?: string;
                            employeeNo?: string | null;
                            employeeId?: string | null;
                            nicOrPassport?: string;
                            email?: string;
                            positionAppliedFor?: string;
                            department?: { name?: string };
                            designation?: { title?: string };
                          };
                        }) => {
                          const person = item.employee ?? item.candidate;
                          const name = item.employeeName || person?.fullName || "Unknown";
                          const idCode =
                            item.employeeNo ||
                            item.employeeIdCode ||
                            person?.employeeNo ||
                            person?.employeeId ||
                            "—";
                          const nic = item.nicOrPassport || person?.nicOrPassport || "";
                          const dept = item.department || person?.department?.name || "";
                          const roleTitle =
                            item.designation ||
                            person?.designation?.title ||
                            person?.positionAppliedFor ||
                            "";
                          const email = item.email || person?.email || "";
                          return (
                            <TableRow key={item.id}>
                              <TableCell className="whitespace-normal">
                                <div className="font-medium text-slate-900">{name}</div>
                                {email && (
                                  <div className="text-[11px] text-slate-500">{email}</div>
                                )}
                              </TableCell>
                              <TableCell className="text-xs whitespace-normal">
                                <div>{idCode}</div>
                                {nic && (
                                  <div className="text-[11px] text-slate-500">{nic}</div>
                                )}
                              </TableCell>
                              <TableCell className="text-xs whitespace-normal">
                                <div>{roleTitle || "—"}</div>
                                {dept && (
                                  <div className="text-[11px] text-slate-500">{dept}</div>
                                )}
                              </TableCell>
                              <TableCell>
                                <Badge variant="outline" className="text-[11px]">
                                  {item.inductionType === "NEW_JOINER"
                                    ? "New Joiner"
                                    : "Refresher"}
                                </Badge>
                              </TableCell>
                              <TableCell className="text-xs">
                                {item.localOrExpat || (item.isExpat ? "Expat" : "Local")}
                              </TableCell>
                              <TableCell className="text-xs">
                                <span
                                  className={
                                    item.isOverdue ? "font-semibold text-red-600" : ""
                                  }
                                >
                                  {formatShortDate(item.dueDate)}
                                  {item.isOverdue ? " (Overdue)" : ""}
                                </span>
                              </TableCell>
                            </TableRow>
                          );
                        })}
                      </TableBody>
                    </Table>
                  )}
                </div>
              );
            })
          )}
        </div>
      )}

      {/* Reject / Assign Slot / Reviewer Cancel Modal */}
      <Dialog open={Boolean(reviewBookingId)} onOpenChange={() => setReviewBookingId(null)}>
        <DialogContent className="sm:max-w-lg">
          <DialogHeader>
            <DialogTitle>
              {reviewAction === "REJECT"
                ? "Reject Induction Booking"
                : reviewAction === "ASSIGN_ANOTHER_SLOT"
                  ? "Assign Another Slot"
                  : "Initiate Cancellation (Onboarding Head Approval)"}
            </DialogTitle>
          </DialogHeader>
          <div className="min-w-0 space-y-3">
            {reviewAction === "ASSIGN_ANOTHER_SLOT" && (
              <div>
                <label className="mb-1 block text-xs font-medium text-slate-600">
                  Select Alternative Slot
                </label>
                <Select value={reassignSlotId} onValueChange={setReassignSlotId}>
                  <SelectTrigger className="w-full min-w-0 text-xs [&>[data-slot=select-value]]:!block [&>[data-slot=select-value]]:truncate">
                    <SelectValue placeholder="Choose slot..." />
                  </SelectTrigger>
                  <SelectContent className="max-w-[calc(100vw-2rem)] sm:max-w-[464px]">
                    {slots
                      .filter((s) => {
                        if (!s.isActive || s.isSessionCompleted) return false;
                        const currentBooking = pendingBookings.find(
                          (b) => b.bookingId === reviewBookingId,
                        );
                        return currentBooking
                          ? s.id !== currentBooking.items[0]?.booking?.slotId
                          : true;
                      })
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
              <label className="mb-1 block text-xs font-medium text-slate-600">
                Reason (required)
              </label>
              <Textarea
                rows={3}
                value={reviewReason}
                onChange={(e) => setReviewReason(e.target.value)}
                placeholder="Enter reason..."
                className="text-xs resize-none"
              />
            </div>
          </div>
          <DialogFooter className="gap-2 pt-1">
            <Button variant="outline" onClick={() => setReviewBookingId(null)}>
              Cancel
            </Button>
            <Button
              className="bg-slate-900 text-white hover:bg-slate-800"
              onClick={handleSubmitReviewModal}
            >
              Submit
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      {/* Manual Reminder Recipient Picker Modal */}
      <Dialog open={showReminderModal} onOpenChange={setShowReminderModal}>
        <DialogContent className="sm:max-w-lg">
          <DialogHeader>
            <DialogTitle>Send Manual Induction Reminder</DialogTitle>
          </DialogHeader>
          <div className="min-w-0 space-y-3">
            <p className="text-xs text-slate-600">
              Choose who should receive this reminder ({followUpSelected.length} selected):
            </p>
            <div className="grid grid-cols-2 gap-2">
              {(
                [
                  ["DIVISION_ER", "Division ER"],
                  ["DIVISION_HEAD", "Division Head"],
                  ["HRBP", "HRBP"],
                  ["HRBP_HEAD", "HRBP Head"],
                ] as const
              ).map(([roleKey, label]) => (
                <label key={roleKey} className="flex items-center gap-2 text-xs cursor-pointer">
                  <Checkbox
                    checked={reminderRoles.includes(roleKey)}
                    onCheckedChange={(v) =>
                      setReminderRoles((prev) =>
                        v ? [...prev, roleKey] : prev.filter((r) => r !== roleKey),
                      )
                    }
                  />
                  <span>{label}</span>
                </label>
              ))}
            </div>
            <Textarea
              rows={2}
              placeholder="Optional note..."
              value={reminderNote}
              onChange={(e) => setReminderNote(e.target.value)}
              className="text-xs resize-none"
            />
          </div>
          <DialogFooter className="gap-2 pt-1">
            <Button variant="outline" onClick={() => setShowReminderModal(false)}>
              Cancel
            </Button>
            <Button
              className="bg-slate-900 text-white hover:bg-slate-800"
              onClick={handleSendManualReminder}
            >
              Send Reminder
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  );
}
