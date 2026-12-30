/* -------------------------------------------------------------------------- */
/*  Shared helpers for HCU Booking Details / Health Check Schedule forms      */
/*  (used by Division ER LE Arrival & HCU and Super Admin Division Actions)   */
/* -------------------------------------------------------------------------- */

import { healthCheckTimeSlotsMeetBuffer } from "@/lib/healthCheckAppointmentTime";

export const BOOKING_UPLOAD_ACCEPTED_TYPES = ["application/pdf", "image/jpeg"];
export const BOOKING_UPLOAD_MAX_SIZE_BYTES = 5 * 1024 * 1024;

export type BookingDetailsForm = {
  arrivalDateTime: string;
  flightNumber: string;
  departureDateTime: string;
  departureLocation: string;
  arrivalLocation: string;
};

export type HealthCheckScheduleForm = {
  healthCheckAppointment: string;
  healthCheckTimeSlot1: string;
  healthCheckTimeSlot2: string;
  healthCheckTimeSlot3: string;
};

export function dateToLocalYMD(date: Date): string {
  const y = date.getFullYear();
  const m = String(date.getMonth() + 1).padStart(2, "0");
  const d = String(date.getDate()).padStart(2, "0");
  return `${y}-${m}-${d}`;
}

export function toYMD(d: string | null | undefined): string {
  if (!d) return "";
  try {
    return dateToLocalYMD(new Date(d));
  } catch {
    return "";
  }
}

/** ISO date-time → local "YYYY-MM-DDTHH:MM:00" (the departure date/time form format). */
export function toLocalDateTimeInput(d: string | null | undefined): string {
  if (!d) return "";
  const date = new Date(d);
  if (Number.isNaN(date.getTime())) return "";
  const hh = String(date.getHours()).padStart(2, "0");
  const mm = String(date.getMinutes()).padStart(2, "0");
  return `${dateToLocalYMD(date)}T${hh}:${mm}:00`;
}

/** Health check is allowed from 7 days after arrival. */
export function getHealthCheckBufferedDate(arrival: string | null | undefined): string {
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

/** Returns an error message when the booking ticket file is not acceptable. */
export function validateBookingTicketFile(file: File): string | null {
  if (!BOOKING_UPLOAD_ACCEPTED_TYPES.includes(file.type)) {
    return "Please upload only PDF, JPG, or JPEG files";
  }
  if (file.size > BOOKING_UPLOAD_MAX_SIZE_BYTES) {
    return "File size must be 5MB or less";
  }
  return null;
}

/** Returns an error message when the health check form is not complete / valid. */
export function validateHealthCheckSchedule(
  form: HealthCheckScheduleForm,
  bufferedDate: string,
): string | null {
  if (!form.healthCheckAppointment) {
    return "Please enter health check appointment date";
  }
  if (bufferedDate && form.healthCheckAppointment < bufferedDate) {
    return `Health check date must be on or after ${bufferedDate}`;
  }
  if (!isHealthCheckSlotsComplete(form)) {
    return "Please select all three health check time slots";
  }
  if (
    !healthCheckTimeSlotsMeetBuffer([
      form.healthCheckTimeSlot1,
      form.healthCheckTimeSlot2,
      form.healthCheckTimeSlot3,
    ])
  ) {
    return "Each health check time slot must be at least 2 hours apart from the others";
  }
  return null;
}

export function isHealthCheckSlotsComplete(form: HealthCheckScheduleForm): boolean {
  return [form.healthCheckTimeSlot1, form.healthCheckTimeSlot2, form.healthCheckTimeSlot3].every(
    (s) => !!s && s !== "none",
  );
}
