/** Earliest shift start relative to "now" (hours). */
export const SHIFT_START_MIN_HOURS_FROM_NOW = 1;

/** Latest shift start relative to "now" (hours). */
export const SHIFT_START_MAX_HOURS_FROM_NOW = 48;

const MS_PER_HOUR = 60 * 60 * 1000;

/** Maximum duration for a business-posted shift (start → end). */
export const SHIFT_MAX_DURATION_HOURS = 24;
export const SHIFT_MAX_DURATION_MS = SHIFT_MAX_DURATION_HOURS * MS_PER_HOUR;

/**
 * Validates start/end: finite times, end after start, duration at most {@link SHIFT_MAX_DURATION_HOURS} hours.
 */
export function validateShiftScheduleBounds(
  startTimeIso: string,
  endTimeIso: string,
): { ok: true } | { ok: false; message: string } {
  const startMs = new Date(startTimeIso).getTime();
  const endMs = new Date(endTimeIso).getTime();
  if (!Number.isFinite(startMs) || !Number.isFinite(endMs)) {
    return { ok: false, message: "Invalid start or end time." };
  }
  if (endMs <= startMs) {
    return { ok: false, message: "End time must be after start time." };
  }
  if (endMs - startMs > SHIFT_MAX_DURATION_MS) {
    return {
      ok: false,
      message: `A shift cannot be longer than ${SHIFT_MAX_DURATION_HOURS} hours.`,
    };
  }
  return { ok: true };
}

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
    const n = SHIFT_START_MIN_HOURS_FROM_NOW;
    const unit = n === 1 ? "hour" : "hours";
    return {
      ok: false,
      message: `The shift must start at least ${n} ${unit} from now.`,
    };
  }
  if (startMs > maxMs) {
    return {
      ok: false,
      message: `The shift must start within the next ${SHIFT_START_MAX_HOURS_FROM_NOW} hours.`,
    };
  }
  return { ok: true };
}
