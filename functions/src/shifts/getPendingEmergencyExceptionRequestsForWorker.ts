import { onCall, HttpsError } from "firebase-functions/v2/https";
import { getFirestore, type Timestamp } from "firebase-admin/firestore";

export type WorkerPendingEmergencyRow = {
  id: string;
  shiftId: string;
  reason: string;
};

function createdAtMs(value: unknown): number {
  if (value == null) return 0;
  if (typeof (value as Timestamp).toDate === "function") {
    return (value as Timestamp).toDate().getTime();
  }
  if (typeof value === "string") {
    const t = new Date(value).getTime();
    return Number.isFinite(t) ? t : 0;
  }
  return 0;
}

function reviewedAtMs(value: unknown): number {
  return createdAtMs(value);
}

/**
 * Pending emergency exception requests for the signed-in worker (one row per shift,
 * newest wins). Single-field filter on workerId only — pending filter in memory.
 */
export const getPendingEmergencyExceptionRequestsForWorker = onCall(
  async (request) => {
    if (!request.auth) {
      throw new HttpsError("unauthenticated", "User must be logged in.");
    }

    const workerId = request.auth.uid;
    const db = getFirestore();

    const snap = await db
      .collection("emergencyExceptionRequests")
      .where("workerId", "==", workerId)
      .limit(200)
      .get();

    const rows = snap.docs.map((doc) => {
      const data = doc.data();
      const statusRaw =
        typeof data.status === "string" ? data.status : "pending";
      const status = String(statusRaw).toLowerCase().trim();
      const shiftIdRaw = typeof data.shiftId === "string" ? data.shiftId : "";
      const shiftId = shiftIdRaw.trim();
      const createdMs = createdAtMs(data.createdAt);
      const eventMs = Math.max(createdMs, reviewedAtMs(data.reviewedAt));
      return {
        id: doc.id,
        shiftId,
        reason: typeof data.reason === "string" ? data.reason : "",
        status,
        _sortMs: createdMs,
        _eventMs: eventMs,
      };
    });

    const pending = rows.filter((r) => r.status === "pending");

    const byShift = new Map<string, WorkerPendingEmergencyRow>();
    for (const r of pending.sort((a, b) => b._sortMs - a._sortMs)) {
      if (!r.shiftId) continue;
      if (!byShift.has(r.shiftId)) {
        byShift.set(r.shiftId, {
          id: r.id,
          shiftId: r.shiftId,
          reason: r.reason,
        });
      }
    }

    /** Latest accepted/rejected per shift (newest by reviewed/created time). */
    const resolvedByShiftId: Record<string, "accepted" | "rejected"> = {};
    const resolved = rows.filter(
      (r) => r.status === "accepted" || r.status === "rejected",
    );
    for (const r of resolved.sort((a, b) => b._eventMs - a._eventMs)) {
      if (!r.shiftId) continue;
      if (resolvedByShiftId[r.shiftId]) continue;
      resolvedByShiftId[r.shiftId] = r.status as "accepted" | "rejected";
    }

    return {
      requests: Array.from(byShift.values()),
      resolvedByShiftId,
    };
  },
);
