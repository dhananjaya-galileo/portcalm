import { z } from "zod";
import { healthCheckTimeSlotsMeetBuffer } from "./healthCheckAppointmentTime";

/** HH:MM (24h). Division ER sends three slots as "08:00|09:30|14:00". */
const HEALTH_CHECK_TIME_PART = /^([01]\d|2[0-3]):[0-5]\d$/;

const HealthCheckStatusSchema = z.enum([
  "PENDING",
  "COMPLETED",
  "APPROVED",
  "REJECTED",
]);

export const UpdateFlightAndHealthCheckSchema = z.object({
  // Flight Details (Candidate table)
  flightNumber: z
    .string()
    .max(50, { message: "Flight number cannot exceed 50 characters" })
    .nullable()
    .optional(),
  departureDateTime: z.coerce
    .date({ message: "Invalid departure date/time" })
    .nullable()
    .optional(),
  arrivalDateTime: z.coerce
    .date({ message: "Invalid arrival date/time" })
    .nullable()
    .optional(),
  // Arrival time in Sri Lanka (HH:mm from the time picker); printed on the Daily Arrival Letter
  arrivalTime: z
    .string()
    .trim()
    .regex(/^([01]\d|2[0-3]):[0-5]\d(:[0-5]\d)?$/, { message: "Arrival time must be in HH:mm format" })
    .or(z.literal(""))
    .nullable()
    .optional(),
  departureLocation: z
    .string()
    .max(100, { message: "Departure location cannot exceed 100 characters" })
    .nullable()
    .optional(),
  arrivalLocation: z
    .string()
    .max(100, { message: "Arrival location cannot exceed 100 characters" })
    .nullable()
    .optional(),

  // Health Check Appointment (CandidateVisaImmigration table)
  healthCheckAppointment: z.coerce
    .date({ message: "Invalid health check appointment date" })
    .nullable()
    .optional(),
  healthCheckAppointmentTime: z
    .string()
    .max(80, {
      message: "Health check appointment times cannot exceed 80 characters",
    })
    .nullable()
    .optional()
    .refine(
      (val) => {
        if (val === undefined || val === null) return true;
        const trimmed = val.trim();
        if (trimmed.length === 0) return true;
        const parts = trimmed
          .split("|")
          .map((s) => s.trim())
          .filter(Boolean);
        if (parts.length !== 3) return false;
        return parts.every((p) => HEALTH_CHECK_TIME_PART.test(p));
      },
      {
        message:
          "Health check time must be exactly three HH:MM values separated by | (e.g. 08:00|09:30|14:00)",
      },
    )
    .refine(
      (val) => {
        if (val === undefined || val === null) return true;
        const trimmed = val.trim();
        if (trimmed.length === 0) return true;
        const parts = trimmed
          .split("|")
          .map((s) => s.trim())
          .filter(Boolean);
        if (parts.length !== 3) return true;
        return healthCheckTimeSlotsMeetBuffer(parts);
      },
      {
        message:
          "Each health check time slot must be at least 2 hours apart from the others",
      },
    ),
  healthCheckResultStatus: HealthCheckStatusSchema.nullable().optional(),
  scope: z.enum(["CANDIDATE", "EMPLOYEE", "DEPENDANT"]).optional(),
});

export type UpdateFlightAndHealthCheckInput = z.infer<
  typeof UpdateFlightAndHealthCheckSchema
>;
