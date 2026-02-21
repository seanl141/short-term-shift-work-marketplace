import { onCall, HttpsError } from "firebase-functions/v2/https";
import { getFirestore } from "firebase-admin/firestore";
import type { ShiftApplication } from "@shiftmarketplace/shared";

export const getApplicationsForBusiness = onCall(async (request) => {
  if (!request.auth) {
    throw new HttpsError("unauthenticated", "User must be logged in.");
  }

  const businessId = request.auth.uid;
  const db = getFirestore();

  const snapshot = await db
    .collection("shiftApplications")
    .where("businessId", "==", businessId)
    .get();

  const applications: ShiftApplication[] = snapshot.docs
    .map((doc) => {
      const data = doc.data();
      return {
        id: doc.id,
        shiftId: data.shiftId,
        businessId: data.businessId,
        workerId: data.workerId,
        workerName: data.workerName ?? "",
        skills: Array.isArray(data.skills) ? data.skills : [],
        experienceSummary: typeof data.experienceSummary === "string" ? data.experienceSummary : "",
        status: data.status ?? "pending",
        createdAt: data.createdAt ?? "",
        reviewedAt: data.reviewedAt ?? null,
      } as ShiftApplication;
    })
    .sort((a, b) => new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime());

  return { applications };
});
