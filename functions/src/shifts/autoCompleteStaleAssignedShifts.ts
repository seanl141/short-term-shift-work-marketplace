import { onSchedule } from "firebase-functions/v2/scheduler";
import { getFirestore } from "firebase-admin/firestore";
import type { Shift } from "@shiftmarketplace/shared";
import { completeAssignedShiftCore } from "./completeShiftCore";
import { shiftEndTimeMs } from "./expirePostedShiftsCore";

/**
 * Hours after `endTime` before auto-complete (default 72). Set env
 * `AUTO_COMPLETE_HOURS_AFTER_END` for staging (e.g. `0.05` ≈ 3 minutes).
 */
function autoCompleteMsAfterEnd(): number {
  const raw = process.env.AUTO_COMPLETE_HOURS_AFTER_END;
  if (raw != null && String(raw).trim() !== "") {
    const h = Number.parseFloat(String(raw).trim());
    if (Number.isFinite(h) && h >= 0) {
      return Math.round(h * 60 * 60 * 1000);
    }
  }
  return 72 * 60 * 60 * 1000;
}

/**
 * Shifts still `accepted` or `in_progress` 72h after `endTime` are auto-completed
 * (same payment flow as "Mark as completed"). No-show is not reported by this job.
 */
export const autoCompleteStaleAssignedShifts = onSchedule(
  {
    schedule: "every 5 minutes",
    region: "europe-west2",
    timeoutSeconds: 300,
  },
  async () => {
    const db = getFirestore();
    const now = Date.now();
    const graceMs = autoCompleteMsAfterEnd();
    let autoCompleted = 0;

    console.log(
      `autoCompleteStaleAssignedShifts: tick graceMs=${graceMs} (${(graceMs / 3600000).toFixed(3)}h after end)`,
    );

    try {
      for (const status of ["accepted", "in_progress"] as const) {
        const snap = await db
          .collection("shifts")
          .where("status", "==", status)
          .get();

        for (const shiftDoc of snap.docs) {
          const freshSnap = await shiftDoc.ref.get();
          if (!freshSnap.exists) continue;
          const raw = freshSnap.data() as Record<string, unknown>;
          const shift = raw as unknown as Shift;
          if (shift.status !== "accepted" && shift.status !== "in_progress") {
            continue;
          }
          const endMs = shiftEndTimeMs(raw);
          if (endMs === null) {
            console.warn(
              `autoCompleteStaleAssignedShifts: bad endTime on ${shiftDoc.id}`,
            );
            continue;
          }
          if (now < endMs + graceMs) continue;

          try {
            const result = await completeAssignedShiftCore(
              shiftDoc.ref,
              shift,
              { autoCompleted: true },
            );
            if (result.ok) {
              autoCompleted += 1;
              console.log(
                `autoCompleteStaleAssignedShifts: completed ${shiftDoc.id}`,
              );
            } else if (result.message !== "already_completed") {
              console.warn(
                `autoCompleteStaleAssignedShifts: skip ${shiftDoc.id}: ${result.message}`,
              );
            }
          } catch (e) {
            console.error(
              `autoCompleteStaleAssignedShifts: error ${shiftDoc.id}:`,
              e,
            );
          }
        }
      }

      if (autoCompleted > 0) {
        console.log(
          `autoCompleteStaleAssignedShifts: auto-completed ${autoCompleted} shift(s).`,
        );
      }
    } catch (e) {
      console.error("autoCompleteStaleAssignedShifts failed:", e);
      throw e;
    }
  },
);
