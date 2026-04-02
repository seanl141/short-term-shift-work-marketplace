import type { Firestore } from "firebase-admin/firestore";

/** Rolling window for “recent” no-show stats (employer-reported). */
export const NO_SHOW_STATS_WINDOW_DAYS = 30;

export function noShowReportedSinceIso(): string {
  const d = new Date();
  d.setUTCDate(d.getUTCDate() - NO_SHOW_STATS_WINDOW_DAYS);
  return d.toISOString();
}

/** Count of shifts marked cancelled_no_show for this worker in the last 30 days. */
export async function countNoShowsLast30Days(
  db: Firestore,
  workerId: string,
): Promise<number> {
  const since = noShowReportedSinceIso();
  const aggregate = await db
    .collection("shifts")
    .where("assignedWorkerId", "==", workerId)
    .where("status", "==", "cancelled_no_show")
    .where("workerNoShowReportedAt", ">=", since)
    .count()
    .get();
  return aggregate.data().count;
}

export async function countNoShowsLast30DaysForWorkers(
  db: Firestore,
  workerIds: string[],
): Promise<Map<string, number>> {
  const unique = [...new Set(workerIds.filter(Boolean))];
  const map = new Map<string, number>();
  if (unique.length === 0) return map;

  await Promise.all(
    unique.map(async (id) => {
      const c = await countNoShowsLast30Days(db, id);
      map.set(id, c);
    }),
  );

  return map;
}
