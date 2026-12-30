"use client";

import React, { useMemo, useState } from "react";
import {
  CalendarCheck2,
  CheckCircle2,
  ChevronDown,
  Loader2,
  PauseCircle,
  Plane,
  PlayCircle,
  Settings2,
  Stethoscope,
  XCircle,
} from "lucide-react";
import toast from "react-hot-toast";

import { Badge } from "@/components/ui/badge";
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
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { Textarea } from "@/components/ui/textarea";
import {
  approvePcecCoverLetter,
  holdPcecCoverLetter,
  rejectPcecCoverLetter,
  resumePcecCoverLetter,
  updateFlightAndHealthCheck,
} from "@/api/division-er";
import { uploadHcuBookingDetails } from "@/api/visa-team";
import {
  HEALTH_CHECK_TIME_SLOTS,
  healthCheckTimeSlotsMeetBuffer,
  joinHealthCheckTimeSlots,
  parseHealthCheckTimeSlots,
} from "@/lib/healthCheckAppointmentTime";
import { Candidate } from "@/components/modules/executive/DetailsPage/types";
import { BookingDetailsFields } from "@/components/common/hcu/BookingDetailsFields";
import { HealthCheckScheduleFields } from "@/components/common/hcu/HealthCheckScheduleFields";
import {
  type BookingDetailsForm,
  type HealthCheckScheduleForm,
  getHealthCheckBufferedDate,
  isHealthCheckSlotsComplete,
  toLocalDateTimeInput,
  toYMD,
  validateHealthCheckSchedule,
} from "@/components/common/hcu/hcuFormUtils";

// The ticket is saved as AIR-TICKET when Division uploads it and as HC-BOOKING
// when Visa Team confirms the HCU slot — either one counts as already uploaded.
const BOOKING_TICKET_DOCUMENT_TYPES = ["AIR-TICKET", "HC-BOOKING"];

type HcuTab = "booking" | "health-check";

interface SuperAdminDivisionActionsProps {
  candidate: Candidate;
  onSuccess: () => void;
}

/**
 * Super Admin stand-in for Division ER actions on a single candidate:
 *  - WO (PCEC cover letter) Hold / Approve / Cancel / Resume — same as Division ER "WO Confirmation"
 *  - HCU submit (Booking Details / Health Check Schedule) — same as Division ER "LE Arrival & HCU"
 */
export default function SuperAdminDivisionActions({
  candidate,
  onSuccess,
}: SuperAdminDivisionActionsProps) {
  const selfVisa = useMemo(
    () =>
      candidate.visaImmigration?.find(
        (vi) => vi.relationWithCandidate === "SELF" || !vi.relationWithCandidate,
      ) ?? null,
    [candidate.visaImmigration],
  );
  const arrival = candidate.arrivalDateTime ?? selfVisa?.arrivalDateToSriLanka ?? null;
  const healthCheckBufferedDate = getHealthCheckBufferedDate(arrival);
  const hasExistingTicket = !!candidate.documents?.some(
    (d) => !!d.documentType && BOOKING_TICKET_DOCUMENT_TYPES.includes(d.documentType) && d.fileKey,
  );

  /* ---- WO confirmation (hold / approve / cancel / resume) ---- */
  // Mirrors the Division ER "WO Confirmation" page: PENDING offers
  // Hold / Approve / Cancel, PENDING + on hold offers only Resume.
  const woStatus = candidate.pcecCoverLetter?.approvalStatus ?? null;
  const isWoPending = woStatus === "PENDING";
  const isWoOnHold = isWoPending && !!candidate.pcecCoverLetter?.isHold;
  const [approveOpen, setApproveOpen] = useState(false);
  const [approving, setApproving] = useState(false);
  const [cancelOpen, setCancelOpen] = useState(false);
  const [cancelNotes, setCancelNotes] = useState("");
  const [canceling, setCanceling] = useState(false);
  const [holdResumeAction, setHoldResumeAction] = useState<"hold" | "resume" | null>(null);
  const [woBusy, setWoBusy] = useState(false);

  const handleApprove = async () => {
    setApproving(true);
    try {
      await approvePcecCoverLetter(candidate.id);
      toast.success("PCEC cover letter approved");
      setApproveOpen(false);
      onSuccess();
    } catch (err: unknown) {
      toast.error(err instanceof Error ? err.message : "Failed to approve");
    } finally {
      setApproving(false);
    }
  };

  const handleHold = async () => {
    setWoBusy(true);
    try {
      await holdPcecCoverLetter(candidate.id);
      toast.success("Candidate put on hold");
      setHoldResumeAction(null);
      onSuccess();
    } catch (err: unknown) {
      toast.error(err instanceof Error ? err.message : "Failed to put on hold");
    } finally {
      setWoBusy(false);
    }
  };

  const handleResume = async () => {
    setWoBusy(true);
    try {
      await resumePcecCoverLetter(candidate.id);
      toast.success("Candidate resumed");
      setHoldResumeAction(null);
      onSuccess();
    } catch (err: unknown) {
      toast.error(err instanceof Error ? err.message : "Failed to resume candidate");
    } finally {
      setWoBusy(false);
    }
  };

  const handleCancelConfirm = async () => {
    setCanceling(true);
    try {
      await rejectPcecCoverLetter(candidate.id, cancelNotes || undefined);
      toast.success("PCEC cover letter rejected");
      setCancelOpen(false);
      onSuccess();
    } catch (err: unknown) {
      toast.error(err instanceof Error ? err.message : "Failed to reject");
    } finally {
      setCanceling(false);
    }
  };

  /* ---- HCU submit ---- */
  const [hcuOpen, setHcuOpen] = useState(false);
  const [hcuTab, setHcuTab] = useState<HcuTab>("booking");
  const [saving, setSaving] = useState(false);
  const [bookingForm, setBookingForm] = useState<BookingDetailsForm>({
    arrivalDateTime: "",
    flightNumber: "",
    departureDateTime: "",
    departureLocation: "",
    arrivalLocation: "Colombo",
  });
  const [bookingTicketFile, setBookingTicketFile] = useState<File | null>(null);
  const [healthCheckForm, setHealthCheckForm] = useState<HealthCheckScheduleForm>({
    healthCheckAppointment: "",
    healthCheckTimeSlot1: "",
    healthCheckTimeSlot2: "",
    healthCheckTimeSlot3: "",
  });

  const openHcuDialog = () => {
    setBookingForm({
      arrivalDateTime: toYMD(arrival),
      flightNumber: candidate.flightNumber ?? "",
      departureDateTime: toLocalDateTimeInput(candidate.departureDateTime),
      departureLocation: candidate.departureLocation ?? "",
      arrivalLocation: candidate.arrivalLocation || "Colombo",
    });
    setBookingTicketFile(null);
    // Pre-fill only a complete, valid set of proposed slots; otherwise start empty.
    const parsed = parseHealthCheckTimeSlots(selfVisa?.healthCheckAppointmentTime);
    const validSlots = new Set<string>(HEALTH_CHECK_TIME_SLOTS);
    const [s1, s2, s3] =
      parsed.every((s) => validSlots.has(s)) && healthCheckTimeSlotsMeetBuffer(parsed)
        ? parsed
        : ["", "", ""];
    // Show the saved appointment date when it is still valid; fall back to the earliest allowed date
    const savedAppointment = toYMD(selfVisa?.healthCheckAppointment);
    const appointmentDate =
      savedAppointment && (!healthCheckBufferedDate || savedAppointment >= healthCheckBufferedDate)
        ? savedAppointment
        : healthCheckBufferedDate || savedAppointment;
    setHealthCheckForm({
      healthCheckAppointment: appointmentDate,
      healthCheckTimeSlot1: s1,
      healthCheckTimeSlot2: s2,
      healthCheckTimeSlot3: s3,
    });
    setHcuTab("booking");
    setHcuOpen(true);
  };

  const closeHcuDialog = () => {
    if (saving) return;
    setHcuOpen(false);
    setBookingTicketFile(null);
  };

  const handleSaveBooking = async () => {
    if (!bookingForm.arrivalDateTime) {
      toast.error("Please enter arrival date");
      return;
    }
    if (!bookingTicketFile && !hasExistingTicket) {
      toast.error("Please upload air/booking ticket (image or PDF)");
      return;
    }
    if (bookingForm.departureDateTime.startsWith("T")) {
      toast.error("Please select the departure date for the chosen departure time");
      return;
    }
    setSaving(true);
    try {
      const res = (await updateFlightAndHealthCheck(candidate.id, {
        arrivalDateTime: bookingForm.arrivalDateTime || null,
        flightNumber: bookingForm.flightNumber || null,
        // Send as ISO so the server stores the browser-local time, not a server-timezone guess
        departureDateTime: bookingForm.departureDateTime
          ? new Date(bookingForm.departureDateTime).toISOString()
          : null,
        departureLocation: bookingForm.departureLocation || null,
        arrivalLocation: bookingForm.arrivalLocation || null,
        scope: "CANDIDATE",
      })) as { success?: boolean; message?: string };
      if (res?.success === false) {
        toast.error(res?.message || "Update failed");
        return;
      }
      if (bookingTicketFile) {
        const uploadRes = await uploadHcuBookingDetails(candidate.id, bookingTicketFile, "CANDIDATE");
        if (!uploadRes.success) {
          toast.error(uploadRes.message || "Booking details saved, but ticket upload failed");
          return;
        }
        toast.success("Booking details and ticket uploaded");
      } else {
        toast.success("Booking details updated");
      }
      setHcuOpen(false);
      setBookingTicketFile(null);
      onSuccess();
    } catch (error) {
      toast.error((error as Error)?.message || "Failed to update");
    } finally {
      setSaving(false);
    }
  };

  const handleSaveHealthCheck = async () => {
    const error = validateHealthCheckSchedule(healthCheckForm, healthCheckBufferedDate);
    if (error) {
      toast.error(error);
      return;
    }
    setSaving(true);
    try {
      const res = (await updateFlightAndHealthCheck(candidate.id, {
        healthCheckAppointment: healthCheckForm.healthCheckAppointment || null,
        healthCheckAppointmentTime: joinHealthCheckTimeSlots(
          healthCheckForm.healthCheckTimeSlot1,
          healthCheckForm.healthCheckTimeSlot2,
          healthCheckForm.healthCheckTimeSlot3,
        ),
        scope: "CANDIDATE",
      })) as { success?: boolean; message?: string };
      if (res?.success !== false) {
        toast.success("Health check schedule updated");
        setHcuOpen(false);
        onSuccess();
      } else {
        toast.error(res?.message || "Update failed");
      }
    } catch (err) {
      toast.error((err as Error)?.message || "Failed to update");
    } finally {
      setSaving(false);
    }
  };

  return (
    <>
      <div className="flex items-center gap-2">
        {isWoOnHold && (
          <Badge className="bg-blue-100 text-blue-700 border-blue-200 gap-1 text-xs">
            <PauseCircle className="h-3 w-3" />
            WO On Hold
          </Badge>
        )}
        {woStatus === "APPROVED" && (
          <Badge className="bg-emerald-100 text-emerald-700 border-emerald-200 gap-1 text-xs">
            <CheckCircle2 className="h-3 w-3" />
            WO Approved
          </Badge>
        )}
        {woStatus === "REJECTED" && (
          <Badge className="bg-red-100 text-red-700 border-red-200 gap-1 text-xs">
            <XCircle className="h-3 w-3" />
            WO Cancelled
          </Badge>
        )}

        <DropdownMenu>
          <DropdownMenuTrigger asChild>
            <Button variant="default" className="h-9 gap-2">
              <Settings2 className="h-4 w-4" />
              Division Actions
              <ChevronDown className="h-4 w-4" />
            </Button>
          </DropdownMenuTrigger>
          <DropdownMenuContent align="end" className="w-48">
            {isWoPending &&
              (isWoOnHold ? (
                <DropdownMenuItem
                  onClick={() => setHoldResumeAction("resume")}
                  className="gap-2 text-emerald-600 focus:text-emerald-700"
                >
                  <PlayCircle className="h-4 w-4" />
                  WO Resume
                </DropdownMenuItem>
              ) : (
                <>
                  <DropdownMenuItem
                    onClick={() => setHoldResumeAction("hold")}
                    className="gap-2 text-blue-600 focus:text-blue-700"
                  >
                    <PauseCircle className="h-4 w-4" />
                    WO Hold
                  </DropdownMenuItem>
                  <DropdownMenuItem
                    onClick={() => setApproveOpen(true)}
                    className="gap-2 text-emerald-600 focus:text-emerald-700"
                  >
                    <CheckCircle2 className="h-4 w-4" />
                    WO Approve
                  </DropdownMenuItem>
                  <DropdownMenuItem
                    onClick={() => {
                      setCancelNotes("");
                      setCancelOpen(true);
                    }}
                    className="gap-2 text-red-600 focus:text-red-700"
                  >
                    <XCircle className="h-4 w-4" />
                    WO Cancel
                  </DropdownMenuItem>
                </>
              ))}
            <DropdownMenuItem onClick={openHcuDialog} className="gap-2 text-blue-600 focus:text-blue-700">
              <Stethoscope className="h-4 w-4" />
              HCU Submit
            </DropdownMenuItem>
          </DropdownMenuContent>
        </DropdownMenu>
      </div>

      {/* WO hold / resume confirmation */}
      <Dialog
        open={!!holdResumeAction}
        onOpenChange={(open) => !open && !woBusy && setHoldResumeAction(null)}
      >
        <DialogContent className="max-w-md">
          <DialogHeader>
            <DialogTitle
              className={`flex items-center gap-2 ${
                holdResumeAction === "hold" ? "text-blue-600" : "text-emerald-600"
              }`}
            >
              {holdResumeAction === "hold" ? (
                <PauseCircle className="h-5 w-5" />
              ) : (
                <PlayCircle className="h-5 w-5" />
              )}
              {holdResumeAction === "hold" ? "Hold WO Confirmation" : "Resume WO Confirmation"}
            </DialogTitle>
            <DialogDescription>
              Are you sure you want to {holdResumeAction === "hold" ? "put on hold" : "resume"} the
              WO confirmation (PCEC cover letter) for{" "}
              <span className="font-semibold text-gray-900">{candidate.fullName}</span>?
            </DialogDescription>
          </DialogHeader>
          <DialogFooter className="gap-2">
            <Button variant="outline" onClick={() => setHoldResumeAction(null)} disabled={woBusy}>
              Cancel
            </Button>
            <Button
              onClick={holdResumeAction === "hold" ? handleHold : handleResume}
              disabled={woBusy}
              className={`text-white gap-1.5 ${
                holdResumeAction === "hold"
                  ? "bg-blue-600 hover:bg-blue-700"
                  : "bg-emerald-600 hover:bg-emerald-700"
              }`}
            >
              {woBusy ? (
                <Loader2 className="h-4 w-4 animate-spin" />
              ) : holdResumeAction === "hold" ? (
                <PauseCircle className="h-4 w-4" />
              ) : (
                <PlayCircle className="h-4 w-4" />
              )}
              {holdResumeAction === "hold" ? "Hold" : "Resume"}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      {/* WO cancel */}
      <Dialog open={cancelOpen} onOpenChange={(open) => !canceling && setCancelOpen(open)}>
        <DialogContent className="max-w-md">
          <DialogHeader>
            <DialogTitle className="flex items-center gap-2 text-red-600">
              <XCircle className="h-5 w-5" />
              Cancel PCEC Cover Letter
            </DialogTitle>
            <DialogDescription>
              Canceling cover letter for{" "}
              <span className="font-semibold text-gray-900">{candidate.fullName}</span>. The
              candidate will need to re-upload. You can optionally provide a reason.
            </DialogDescription>
          </DialogHeader>
          <Textarea
            placeholder="Cancellation reason (optional)"
            value={cancelNotes}
            onChange={(e) => setCancelNotes(e.target.value)}
            rows={3}
            className="resize-none"
          />
          <DialogFooter className="gap-2">
            <Button variant="outline" onClick={() => setCancelOpen(false)} disabled={canceling}>
              Cancel
            </Button>
            <Button
              onClick={handleCancelConfirm}
              disabled={canceling}
              className="bg-red-600 hover:bg-red-700 text-white gap-1.5"
            >
              {canceling ? (
                <Loader2 className="h-4 w-4 animate-spin" />
              ) : (
                <XCircle className="h-4 w-4" />
              )}
              Confirm Cancel
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      {/* WO approve confirmation */}
      <Dialog open={approveOpen} onOpenChange={(open) => !approving && setApproveOpen(open)}>
        <DialogContent className="max-w-md">
          <DialogHeader>
            <DialogTitle className="flex items-center gap-2 text-emerald-600">
              <CheckCircle2 className="h-5 w-5" />
              Approve WO Confirmation
            </DialogTitle>
            <DialogDescription>
              Are you sure you want to approve the WO confirmation (PCEC cover letter) for{" "}
              <span className="font-semibold text-gray-900">{candidate.fullName}</span>?
            </DialogDescription>
          </DialogHeader>
          <DialogFooter className="gap-2">
            <Button variant="outline" onClick={() => setApproveOpen(false)} disabled={approving}>
              Cancel
            </Button>
            <Button
              onClick={handleApprove}
              disabled={approving}
              className="bg-emerald-600 hover:bg-emerald-700 text-white gap-1.5"
            >
              {approving ? (
                <Loader2 className="h-4 w-4 animate-spin" />
              ) : (
                <CheckCircle2 className="h-4 w-4" />
              )}
              Approve
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      {/* HCU submit — candidate only */}
      <Dialog open={hcuOpen} onOpenChange={(open) => (open ? setHcuOpen(true) : closeHcuDialog())}>
        <DialogContent className="w-[calc(100vw-1.5rem)] max-w-lg bg-white rounded-2xl shadow-xl border border-slate-200 max-h-[90vh] overflow-y-auto p-0">
          <DialogHeader className="pb-4 border-b border-slate-100 bg-linear-to-br from-blue-50 to-white p-4 sm:p-6">
            <DialogTitle className="text-xl font-semibold text-slate-800 flex items-center gap-2">
              <Stethoscope className="h-5 w-5 text-blue-600" />
              HCU Submit
            </DialogTitle>
            <DialogDescription className="text-slate-600 mt-1">
              Booking and health check details for{" "}
              <span className="font-medium text-slate-800">{candidate.fullName}</span>
            </DialogDescription>
          </DialogHeader>

          <Tabs
            value={hcuTab}
            onValueChange={(v) => !saving && setHcuTab(v as HcuTab)}
            className="px-4 sm:px-6 pt-4"
          >
            <TabsList className="grid w-full grid-cols-2">
              <TabsTrigger value="booking" className="gap-2">
                <Plane className="h-4 w-4" />
                Booking Details
              </TabsTrigger>
              <TabsTrigger value="health-check" className="gap-2">
                <CalendarCheck2 className="h-4 w-4" />
                Health Check Schedule
              </TabsTrigger>
            </TabsList>

            <TabsContent value="booking">
              <BookingDetailsFields
                className="space-y-5 py-4"
                value={bookingForm}
                onChange={setBookingForm}
                ticketFile={bookingTicketFile}
                onTicketFileChange={setBookingTicketFile}
                hasExistingTicket={hasExistingTicket}
              />
              <DialogFooter className="gap-2 border-t border-slate-100 py-4 sm:flex-row flex-col-reverse">
                <Button
                  variant="outline"
                  onClick={closeHcuDialog}
                  disabled={saving}
                  className="border-slate-300 rounded-lg w-full sm:w-auto"
                >
                  Cancel
                </Button>
                <Button
                  onClick={handleSaveBooking}
                  disabled={
                    saving ||
                    !bookingForm.arrivalDateTime ||
                    (!bookingTicketFile && !hasExistingTicket)
                  }
                  className="bg-blue-600 hover:bg-blue-700 text-white rounded-lg px-5 shadow-sm w-full sm:w-auto"
                >
                  {saving ? <Loader2 className="h-4 w-4 animate-spin" /> : <span>Save</span>}
                </Button>
              </DialogFooter>
            </TabsContent>

            <TabsContent value="health-check">
              <HealthCheckScheduleFields
                className="space-y-5 py-4"
                value={healthCheckForm}
                onChange={setHealthCheckForm}
                bufferedDate={healthCheckBufferedDate}
              />
              <DialogFooter className="gap-2 border-t border-slate-100 py-4 sm:flex-row flex-col-reverse">
                <Button
                  variant="outline"
                  onClick={closeHcuDialog}
                  disabled={saving}
                  className="border-slate-300 rounded-lg w-full sm:w-auto"
                >
                  Cancel
                </Button>
                <Button
                  onClick={handleSaveHealthCheck}
                  disabled={
                    saving ||
                    !healthCheckForm.healthCheckAppointment ||
                    !isHealthCheckSlotsComplete(healthCheckForm)
                  }
                  className="bg-emerald-600 hover:bg-emerald-700 text-white rounded-lg px-5 shadow-sm w-full sm:w-auto"
                >
                  {saving ? <Loader2 className="h-4 w-4 animate-spin" /> : <span>Save</span>}
                </Button>
              </DialogFooter>
            </TabsContent>
          </Tabs>
        </DialogContent>
      </Dialog>
    </>
  );
}
