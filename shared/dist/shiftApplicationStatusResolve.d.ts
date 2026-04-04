import type { ShiftApplication, ShiftApplicationStatus } from "./types/shift";
/**
 * When more than one `shiftApplications` row exists for the same shift (e.g. duplicates),
 * pick the status that should drive worker UI. Prefer apply-blocking statuses; then any
 * `rejected` (permanent); otherwise the newest row by `createdAt`.
 */
export declare function dominantApplicationStatusForShift(applications: ShiftApplication[], shiftId: string): ShiftApplicationStatus | undefined;
export declare function applicationStatusByShiftIdFromApplications(applications: ShiftApplication[]): Record<string, ShiftApplicationStatus>;
//# sourceMappingURL=shiftApplicationStatusResolve.d.ts.map