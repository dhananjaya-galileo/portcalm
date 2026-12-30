/** HH:MM (24h) health check slot helpers — keep in sync with client/src/lib/healthCheckAppointmentTime.ts */

export const HEALTH_CHECK_TIME_SLOT_BUFFER_MINUTES = 2 * 60;

export function parseHealthCheckTimeSlotToMinutes(slot: string): number {
  const [h, m] = slot.split(":").map(Number);
  return h * 60 + m;
}

export function healthCheckTimeSlotsMeetBuffer(
  slots: string[],
  bufferMinutes: number = HEALTH_CHECK_TIME_SLOT_BUFFER_MINUTES,
): boolean {
  const minutes = slots.filter(Boolean).map(parseHealthCheckTimeSlotToMinutes);
  if (minutes.length <= 1) return true;
  for (let i = 0; i < minutes.length; i++) {
    for (let j = i + 1; j < minutes.length; j++) {
      if (Math.abs(minutes[i] - minutes[j]) < bufferMinutes) return false;
    }
  }
  return true;
}
