/** Earliest shift start relative to "now" (hours). */
export const SHIFT_START_MIN_HOURS_FROM_NOW = 1;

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
