import { HttpsError, onCall } from "firebase-functions/v2/https";
import { getFirestore, type Query } from "firebase-admin/firestore";
import {
  expirePostedShiftAndApps,
  shiftStartTimeMs,
} from "./expirePostedShiftsCore";

const MAX_LIMIT = 200;

export const getShifts = onCall(async (request) => {
  if (!request.auth) {
    throw new HttpsError("unauthenticated", "User must be logged in.");
  }

  const db = getFirestore();
  const raw = request.data || {};
  const status =
    typeof raw.status === "string" && raw.status.length > 0
      ? raw.status
      : undefined;
  const mine = raw.mine === true;
  const parsedLimit = Number(raw.limit);
  const limit = Math.min(
    Number.isFinite(parsedLimit) && parsedLimit > 0
      ? Math.floor(parsedLimit)
      : 25,
    MAX_LIMIT,
  );

  let query: Query = db.collection("shifts");
  const role = request.auth.token.role as string | undefined;

  if (mine) {
    if (role === "worker") {
      query = query.where("assignedWorkerId", "==", request.auth.uid);
    } else {
      // business (or unset role): all shifts this account created
      query = query.where("businessId", "==", request.auth.uid);
    }
  }

  if (status) {
    query = query.where("status", "==", status);
  }

  query = query.orderBy("createdAt", "desc").limit(limit);

  const snapshot = await query.get();

  const isBusinessMine = mine === true && role !== "worker";
  const nowIso = new Date().toISOString();
  const nowMs = Date.now();
  const autoExpiredIds = new Set<string>();

  if (isBusinessMine) {
    for (const doc of snapshot.docs) {
      const data = doc.data() as Record<string, unknown>;
      if (data.status !== "posted") continue;
      const startMs = shiftStartTimeMs(data);
      if (startMs === null || startMs >= nowMs) continue;

      await expirePostedShiftAndApps(db, doc, nowIso);
      autoExpiredIds.add(doc.id);
    }
  }

  let shifts = snapshot.docs.map((doc) => {
    const data = doc.data();
    const row = { ...data, id: doc.id };
    return autoExpiredIds.has(doc.id) ? { ...row, status: "expired" } : row;
  });

  // Worker browse: hide posted shifts whose start time already passed (scheduler may not have run yet).
  if (!mine && status === "posted") {
    shifts = shifts.filter((s) => {
      const t = shiftStartTimeMs(s as Record<string, unknown>);
      return t !== null && t >= nowMs;
    });
  }

  return { shifts };
});
