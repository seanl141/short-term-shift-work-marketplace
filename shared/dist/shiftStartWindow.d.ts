/** Earliest shift start relative to "now" (hours). `0` = may start at current time. */
export declare const SHIFT_START_MIN_HOURS_FROM_NOW = 0;
/** Latest shift start relative to "now" (hours). */
export declare const SHIFT_START_MAX_HOURS_FROM_NOW = 48;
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