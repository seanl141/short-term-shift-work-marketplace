import type { Firestore, QueryDocumentSnapshot } from "firebase-admin/firestore";

const MAX_BATCH_OPERATIONS = 500;

function shiftTimeFieldMs(value: unknown): number | null {
  if (typeof value === "string") {
    const t = new Date(value).getTime();
    return Number.isFinite(t) ? t : null;
  }
  if (
    value &&
    typeof value === "object" &&
    "toDate" in value &&
    typeof (value as { toDate?: unknown }).toDate === "function"
  ) {
    const d = (value as { toDate: () => Date }).toDate();
    const t = d.getTime();
    return Number.isFinite(t) ? t : null;
  }
  return null;
}

/** Parse Firestore/string shift start time to epoch ms. */
export function shiftStartTimeMs(data: Record<string, unknown>): number | null {
  return shiftTimeFieldMs(data.startTime);
}

/** Parse Firestore/string shift end time to epoch ms. */
export function shiftEndTimeMs(data: Record<string, unknown>): number | null {
  return shiftTimeFieldMs(data.endTime);
}

/** Set shift to expired and cancel pending applications (same semantics as cancelPostedShift). */
export async function expirePostedShiftAndApps(
  db: Firestore,
  shiftDoc: QueryDocumentSnapshot,
  nowIso: string,
): Promise<void> {
  const appsSnap = await db
    .collection("shiftApplications")
    .where("shiftId", "==", shiftDoc.id)
    .where("status", "==", "pending")
    .get();

  let batch = db.batch();
  let ops = 0;

  const flush = async () => {
    if (ops > 0) {
      await batch.commit();
      batch = db.batch();
      ops = 0;
    }
  };

  batch.update(shiftDoc.ref, { status: "expired" });
  ops += 1;

  for (const appDoc of appsSnap.docs) {
    if (ops >= MAX_BATCH_OPERATIONS) {
      await flush();
    }
    batch.update(appDoc.ref, {
      status: "cancelled_by_business",
      reviewedAt: nowIso,
    });
    ops += 1;
  }

  await flush();
}
