"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.dominantApplicationStatusForShift = dominantApplicationStatusForShift;
exports.applicationStatusByShiftIdFromApplications = applicationStatusByShiftIdFromApplications;
/** Matches worker `blocksApply` (except `rejected`, handled next for duplicate rows). */
const APPLY_BLOCKING = [
    "pending",
    "accepted",
    "cancelled_by_worker",
    "cancelled_by_worker_excused",
];
/**
 * When more than one `shiftApplications` row exists for the same shift (e.g. duplicates),
 * pick the status that should drive worker UI. Prefer apply-blocking statuses; then any
 * `rejected` (permanent); otherwise the newest row by `createdAt`.
 */
function dominantApplicationStatusForShift(applications, shiftId) {
    const forShift = applications.filter((a) => a.shiftId === shiftId);
    if (forShift.length === 0)
        return undefined;
    if (forShift.length === 1)
        return forShift[0].status;
    for (const st of APPLY_BLOCKING) {
        const hit = forShift.find((a) => a.status === st);
        if (hit)
            return st;
    }
    if (forShift.some((a) => a.status === "rejected")) {
        return "rejected";
    }
    const sorted = [...forShift].sort((a, b) => new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime());
    return sorted[0]?.status;
}
function applicationStatusByShiftIdFromApplications(applications) {
    const out = {};
    for (const shiftId of new Set(applications.map((a) => a.shiftId))) {
        const st = dominantApplicationStatusForShift(applications, shiftId);
        if (st !== undefined)
            out[shiftId] = st;
    }
    return out;
}
//# sourceMappingURL=shiftApplicationStatusResolve.js.map