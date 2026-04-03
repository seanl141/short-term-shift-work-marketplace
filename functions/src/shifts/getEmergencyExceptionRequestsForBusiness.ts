import { onCall, HttpsError } from "firebase-functions/v2/https";
import { getFirestore, type Timestamp } from "firebase-admin/firestore";

export type EmergencyExceptionRequestDto = {
  id: string;
  shiftId: string;
  shiftTitle: string;
  workerId: string;
  workerName: string;
  reason: string;
  createdAt: string;
  status: string;
};

function tsToIso(value: unknown): string {
  if (value == null) return "";
  if (typeof (value as Timestamp).toDate === "function") {
    return (value as Timestamp).toDate().toISOString();
  }
  if (typeof value === "string") return value;
  return "";
}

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

export const getEmergencyExceptionRequestsForBusiness = onCall(
  async (request) => {
    if (!request.auth) {
      throw new HttpsError("unauthenticated", "User must be logged in.");
    }

    const businessId = request.auth.uid;
    const db = getFirestore();

    /**
     * Single-field filter only — no composite index required (avoids deploy /
     * “Building” index failures). Sort and status filter in memory.
     */
    const snap = await db
      .collection("emergencyExceptionRequests")
      .where("businessId", "==", businessId)
      .limit(200)
      .get();

    const rows = snap.docs.map((doc) => {
      const data = doc.data();
      const status =
        typeof data.status === "string" ? data.status : "pending";
      return {
        id: doc.id,
        shiftId: typeof data.shiftId === "string" ? data.shiftId : "",
        shiftTitle: typeof data.shiftTitle === "string" ? data.shiftTitle : "",
        workerId: typeof data.workerId === "string" ? data.workerId : "",
        workerName:
          typeof data.workerName === "string" ? data.workerName : "Worker",
        reason: typeof data.reason === "string" ? data.reason : "",
        createdAt: tsToIso(data.createdAt),
        status,
        _sortMs: createdAtMs(data.createdAt),
      };
    });

    const requests: EmergencyExceptionRequestDto[] = rows
      .filter((r) => String(r.status).toLowerCase() === "pending")
      .sort((a, b) => b._sortMs - a._sortMs)
      .slice(0, 50)
      .map(({ _sortMs: _ignored, ...dto }) => dto);

    return { requests };
  },
);
