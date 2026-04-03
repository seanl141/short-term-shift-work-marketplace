/** Earliest shift start relative to "now" (hours). `0` = may start at current time. */
export const SHIFT_START_MIN_HOURS_FROM_NOW = 0;

/** Latest shift start relative to "now" (hours). */
export const SHIFT_START_MAX_HOURS_FROM_NOW = 48;

const MS_PER_HOUR = 60 * 60 * 1000;

export function getShiftStartTimeBounds(now: Date = new Date()): {
  min: Date;
  max: Date;
} {
  const t = now.getTime();
  return {
    min: new Date(t + SHIFT_START_MIN_HOURS_FROM_NOW * MS_PER_HOUR),
    max: new Date(t + SHIFT_START_MAX_HOURS_FROM_NOW * MS_PER_HOUR),
  };
}

export function validateShiftStartTimeWindow(
  startTimeIso: string,
  now: Date = new Date(),
): { ok: true } | { ok: false; message: string } {
  const startMs = new Date(startTimeIso).getTime();
  if (!Number.isFinite(startMs)) {
    return { ok: false, message: "Invalid start time." };
  }
  const { min, max } = getShiftStartTimeBounds(now);
  const minMs = min.getTime();
  const maxMs = max.getTime();
  if (startMs < minMs) {
    return {
      ok: false,
      message:
        SHIFT_START_MIN_HOURS_FROM_NOW <= 0
          ? "Shift start cannot be in the past."
          : `Shift start must be at least ${SHIFT_START_MIN_HOURS_FROM_NOW} hour(s) from now.`,
    };
  }
  if (startMs > maxMs) {
    return {
      ok: false,
      message: `Shift start must be within the next ${SHIFT_START_MAX_HOURS_FROM_NOW} hours.`,
    };
  }
  return { ok: true };
}
