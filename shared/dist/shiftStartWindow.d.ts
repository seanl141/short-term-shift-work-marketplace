/** Earliest shift start relative to "now" (hours). */
export declare const SHIFT_START_MIN_HOURS_FROM_NOW = 1;
/** Latest shift start relative to "now" (hours). */
export declare const SHIFT_START_MAX_HOURS_FROM_NOW = 48;
/** Maximum duration for a business-posted shift (start → end). */
export declare const SHIFT_MAX_DURATION_HOURS = 24;
export declare const SHIFT_MAX_DURATION_MS: number;
/**
 * Validates start/end: finite times, end after start, duration at most {@link SHIFT_MAX_DURATION_HOURS} hours.
 */
export declare function validateShiftScheduleBounds(startTimeIso: string, endTimeIso: string): {
    ok: true;
} | {
    ok: false;
    message: string;
};
export declare function getShiftStartTimeBounds(now?: Date): {
    min: Date;
    max: Date;
};
export declare function validateShiftStartTimeWindow(startTimeIso: string, now?: Date): {
    ok: true;
} | {
    ok: false;
    message: string;
};
//# sourceMappingURL=shiftStartWindow.d.ts.map