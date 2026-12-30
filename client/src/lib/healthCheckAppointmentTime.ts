/** Pipe-separated storage: "08:00|09:30|14:00" (Division ER — three proposed HCU slots). */

export const HEALTH_CHECK_TIME_SLOT_SEPARATOR = "|";

/** Selectable HCU appointment times (24h HH:MM). */
export const HEALTH_CHECK_TIME_SLOTS = [
  "08:00",
  "08:30",
  "09:00",
  "09:30",
  "10:00",
  "10:30",
  "11:00",
  "11:30",
  "13:00",
  "13:30",
  "14:00",
  "14:30",
] as const;

/** Minimum gap between proposed HCU time slots (e.g. 08:00 → next slot from 10:00). */
export const HEALTH_CHECK_TIME_SLOT_BUFFER_MINUTES = 2 * 60;

export function parseHealthCheckTimeSlotToMinutes(slot: string): number {
  const [h, m] = slot.split(":").map(Number);
  return h * 60 + m;
}

/**
 * Slots available for a picker:
 * - `priorSlots`: earlier selections; next slot must be >= each prior + buffer
 * - `otherSelectedSlots`: later selections; excluded (no duplicate times)
 */
export function getAvailableHealthCheckTimeSlots(
  priorSlots: string[],
  otherSelectedSlots: string[] = [],
  bufferMinutes: number = HEALTH_CHECK_TIME_SLOT_BUFFER_MINUTES,
): string[] {
  const excluded = new Set(
    [...priorSlots, ...otherSelectedSlots].filter(Boolean),
  );
  const priorMinutes = priorSlots
    .filter(Boolean)
    .map(parseHealthCheckTimeSlotToMinutes);
  const laterMinutes = otherSelectedSlots
    .filter(Boolean)
    .map(parseHealthCheckTimeSlotToMinutes);

  return HEALTH_CHECK_TIME_SLOTS.filter((slot) => {
    if (excluded.has(slot)) return false;
    const slotMinutes = parseHealthCheckTimeSlotToMinutes(slot);
    const afterPrior = priorMinutes.every(
      (prior) => slotMinutes >= prior + bufferMinutes,
    );
    const beforeLater = laterMinutes.every(
      (later) => slotMinutes <= later - bufferMinutes,
    );
    return afterPrior && beforeLater;
  });
}

/** True when every pair of slots is at least `bufferMinutes` apart. */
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

/** Clear slot 2 / 3 when an upstream change breaks the 2-hour buffer. */
export function pruneInvalidDownstreamHealthCheckSlots<
  T extends {
    healthCheckTimeSlot1: string;
    healthCheckTimeSlot2: string;
    healthCheckTimeSlot3: string;
  },
>(state: T): T {
  const next = { ...state };
  const slot1 = next.healthCheckTimeSlot1;
  const slot2Options = getAvailableHealthCheckTimeSlots(
    [slot1].filter(Boolean),
    [next.healthCheckTimeSlot3].filter(Boolean),
  );
  if (
    next.healthCheckTimeSlot2 &&
    !slot2Options.includes(next.healthCheckTimeSlot2)
  ) {
    next.healthCheckTimeSlot2 = "";
  }
  const slot3Options = getAvailableHealthCheckTimeSlots(
    [slot1, next.healthCheckTimeSlot2].filter(Boolean),
  );
  if (
    next.healthCheckTimeSlot3 &&
    !slot3Options.includes(next.healthCheckTimeSlot3)
  ) {
    next.healthCheckTimeSlot3 = "";
  }
  return next;
}

export function parseHealthCheckTimeSlots(
  stored: string | null | undefined,
): [string, string, string] {
  if (!stored?.trim()) return ["", "", ""];
  const parts = stored.split(HEALTH_CHECK_TIME_SLOT_SEPARATOR).map((s) => s.trim());
  return [parts[0] ?? "", parts[1] ?? "", parts[2] ?? ""];
}

/** All non-empty proposed slots (1–3) from Division ER. */
export function getProposedHealthCheckTimeSlots(
  stored: string | null | undefined,
): string[] {
  if (!stored?.trim()) return [];
  return stored
    .split(HEALTH_CHECK_TIME_SLOT_SEPARATOR)
    .map((s) => s.trim())
    .filter(Boolean);
}

export function joinHealthCheckTimeSlots(a: string, b: string, c: string): string {
  return [a, b, c]
    .map((s) => s.trim())
    .filter((s) => s.length > 0 && s !== "none")
    .join(HEALTH_CHECK_TIME_SLOT_SEPARATOR);
}

/** Human-readable label for tables and detail views. */
export function formatHealthCheckAppointmentTimesDisplay(
  stored: string | null | undefined,
): string {
  if (!stored?.trim()) return "";
  const parts = stored
    .split(HEALTH_CHECK_TIME_SLOT_SEPARATOR)
    .map((s) => s.trim())
    .filter(Boolean);
  if (parts.length === 0) return "";
  return parts.join(", ");
}
