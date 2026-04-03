import { HttpsError, onCall } from "firebase-functions/v2/https";
import { getFirestore, type Query } from "firebase-admin/firestore";
import {
  expirePostedShiftAndApps,
  shiftStartTimeMs,
} from "./expirePostedShiftsCore";

const MAX_LIMIT = 200;

type MineScope = "worker" | "business";

/** Firestore profile wins over JWT so "mine" queries match the account type users see in the app. */
function resolveMineScope(
  profileRole: unknown,
  tokenRole: string | undefined,
): MineScope {
  if (profileRole === "worker") return "worker";
  if (profileRole === "business") return "business";
  return tokenRole === "worker" ? "worker" : "business";
}

export const getShifts = onCall(async (request) => {
  if (!request.auth) {
    throw new HttpsError("unauthenticated", "User must be logged in.");
  }

  const db = getFirestore();
  const uid = request.auth.uid;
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

  let mineScope: MineScope | null = null;
  if (mine) {
    const userSnap = await db.collection("users").doc(uid).get();
    const profileRole = userSnap.exists
      ? userSnap.data()?.role
      : undefined;
    mineScope = resolveMineScope(
      profileRole,
      request.auth.token.role as string | undefined,
    );
  }

  let query: Query = db.collection("shifts");

  if (mine && mineScope) {
    if (mineScope === "worker") {
      query = query.where("assignedWorkerId", "==", uid);
    } else {
      query = query.where("businessId", "==", uid);
    }
  }

  if (status) {
    query = query.where("status", "==", status);
  }

  query = query.orderBy("createdAt", "desc").limit(limit);

  const snapshot = await query.get();

  const isBusinessMine = mine === true && mineScope === "business";
  const nowIso = new Date().toISOString();
  const nowMs = Date.now();
  const autoExpiredIds = new Set<string>();

  if (isBusinessMine) {
    for (const doc of snapshot.docs) {
      const data = doc.data() as Record<string, unknown>;
      if (data.businessId !== uid) continue;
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

  if (mine && mineScope) {
    shifts = shifts.filter((s) => {
      const row = s as Record<string, unknown>;
      if (mineScope === "worker") {
        return row.assignedWorkerId === uid;
      }
      return row.businessId === uid;
    });
  }

  // Worker browse: hide posted shifts whose start time already passed (scheduler may not have run yet).
  if (!mine && status === "posted") {
    shifts = shifts.filter((s) => {
      const t = shiftStartTimeMs(s as Record<string, unknown>);
      return t !== null && t >= nowMs;
    });
  }

  return { shifts };
});
