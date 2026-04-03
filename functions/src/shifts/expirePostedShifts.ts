import { onSchedule } from "firebase-functions/v2/scheduler";
import { getFirestore } from "firebase-admin/firestore";
import {
  expirePostedShiftAndApps,
  shiftStartTimeMs,
} from "./expirePostedShiftsCore";

/**
 * Auto-expire open shifts once their scheduled start time has passed (still unfilled).
 * Uses only `status == posted` (no composite index). Filters by start time in the function.
 */
export const expirePostedShifts = onSchedule(
  { schedule: "every 5 minutes", region: "europe-west2" },
  async () => {
    const db = getFirestore();
    const nowIso = new Date().toISOString();
    const nowMs = Date.now();
    let updated = 0;

    try {
      const snap = await db
        .collection("shifts")
        .where("status", "==", "posted")
        .get();

      for (const shiftDoc of snap.docs) {
        const data = shiftDoc.data() as Record<string, unknown>;
        const startMs = shiftStartTimeMs(data);
        if (startMs === null || startMs >= nowMs) continue;

        await expirePostedShiftAndApps(db, shiftDoc, nowIso);
        updated += 1;
      }

      if (updated > 0) {
        console.log(`expirePostedShifts: expired ${updated} shift(s).`);
      }
    } catch (e) {
      console.error("expirePostedShifts failed:", e);
      throw e;
    }
  },
);
