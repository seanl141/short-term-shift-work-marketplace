"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.SHIFT_START_MAX_HOURS_FROM_NOW = exports.SHIFT_START_MIN_HOURS_FROM_NOW = void 0;
exports.getShiftStartTimeBounds = getShiftStartTimeBounds;
exports.validateShiftStartTimeWindow = validateShiftStartTimeWindow;
/** Earliest shift start relative to "now" (hours). `0` = may start at current time. */
exports.SHIFT_START_MIN_HOURS_FROM_NOW = 0;
/** Latest shift start relative to "now" (hours). */
exports.SHIFT_START_MAX_HOURS_FROM_NOW = 48;
const MS_PER_HOUR = 60 * 60 * 1000;
function getShiftStartTimeBounds(now = new Date()) {
    const t = now.getTime();
    return {
        min: new Date(t + exports.SHIFT_START_MIN_HOURS_FROM_NOW * MS_PER_HOUR),
        max: new Date(t + exports.SHIFT_START_MAX_HOURS_FROM_NOW * MS_PER_HOUR),
    };
}
function validateShiftStartTimeWindow(startTimeIso, now = new Date()) {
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
            message: exports.SHIFT_START_MIN_HOURS_FROM_NOW <= 0
                ? "Shift start cannot be in the past."
                : `Shift start must be at least ${exports.SHIFT_START_MIN_HOURS_FROM_NOW} hour(s) from now.`,
        };
    }
    if (startMs > maxMs) {
        return {
            ok: false,
            message: `Shift start must be within the next ${exports.SHIFT_START_MAX_HOURS_FROM_NOW} hours.`,
        };
    }
    return { ok: true };
}
//# sourceMappingURL=shiftStartWindow.js.map