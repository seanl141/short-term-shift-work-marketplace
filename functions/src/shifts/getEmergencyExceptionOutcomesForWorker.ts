import { onCall, HttpsError } from "firebase-functions/v2/https";
import { getFirestore, type Timestamp } from "firebase-admin/firestore";

export type EmergencyExceptionOutcomeDto = {
  id: string;
  shiftId: string;
  shiftTitle: string;
  status: "accepted" | "rejected";
  reviewedAt: string;
  createdAt: string;
};

function tsToIso(value: unknown): string {
  if (value == null) return "";
  if (typeof (value as Timestamp).toDate === "function") {
    return (value as Timestamp).toDate().toISOString();
  }
  if (typeof value === "string") return value;
  return "";
}

function tsMs(value: unknown): number {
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

/**
 * Resolved emergency exception requests for the signed-in worker (accepted or
 * rejected by the business). Single-field query on workerId; filter/sort in memory.
 */
export const getEmergencyExceptionOutcomesForWorker = onCall(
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
        typeof data.status === "string" ? data.status.trim().toLowerCase() : "";
      const shiftId = typeof data.shiftId === "string" ? data.shiftId : "";
      const shiftTitle =
        typeof data.shiftTitle === "string" ? data.shiftTitle : "";
      const reviewedAtIso = tsToIso(data.reviewedAt);
      const createdAtIso = tsToIso(data.createdAt);
      const sortMs = Math.max(tsMs(data.reviewedAt), tsMs(data.createdAt));

      return {
        id: doc.id,
        shiftId,
        shiftTitle,
        statusRaw,
        reviewedAtIso,
        createdAtIso,
        sortMs,
      };
    });

    const outcomes: EmergencyExceptionOutcomeDto[] = rows
      .filter(
        (r) => r.statusRaw === "accepted" || r.statusRaw === "rejected",
      )
      .sort((a, b) => b.sortMs - a.sortMs)
      .slice(0, 50)
      .map((r) => ({
        id: r.id,
        shiftId: r.shiftId,
        shiftTitle: r.shiftTitle || "Shift",
        status: r.statusRaw as "accepted" | "rejected",
        reviewedAt: r.reviewedAtIso || r.createdAtIso,
        createdAt: r.createdAtIso,
      }));

    return { outcomes };
  },
);
