"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.SHIFT_START_MAX_HOURS_FROM_NOW = exports.SHIFT_START_MIN_HOURS_FROM_NOW = void 0;
exports.getShiftStartTimeBounds = getShiftStartTimeBounds;
exports.validateShiftStartTimeWindow = validateShiftStartTimeWindow;
/** Earliest shift start relative to "now" (hours). */
exports.SHIFT_START_MIN_HOURS_FROM_NOW = 1;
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
        const n = exports.SHIFT_START_MIN_HOURS_FROM_NOW;
        const unit = n === 1 ? "hour" : "hours";
        return {
            ok: false,
            message: `The shift must start at least ${n} ${unit} from now.`,
        };
    }
    if (startMs > maxMs) {
        return {
            ok: false,
            message: `The shift must start within the next ${exports.SHIFT_START_MAX_HOURS_FROM_NOW} hours.`,
        };
    }
    return { ok: true };
}
//# sourceMappingURL=shiftStartWindow.js.map