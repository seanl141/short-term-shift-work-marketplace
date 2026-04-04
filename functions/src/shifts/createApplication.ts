import { onCall, HttpsError } from "firebase-functions/v2/https";
import { getFirestore, type DocumentData } from "firebase-admin/firestore";
import type {
  UserProfile,
  Shift,
  ShiftApplication,
  ShiftApplicationStatus,
} from "@shiftmarketplace/shared";

const VALID_APPLICATION_STATUSES = new Set<string>([
  "pending",
  "accepted",
  "rejected",
  "cancelled_by_business",
  "cancelled_by_worker",
  "cancelled_by_worker_excused",
  "withdrawn",
]);

function normalizeApplicationStatus(data: DocumentData): ShiftApplicationStatus {
  const s = data.status;
  if (typeof s === "string" && VALID_APPLICATION_STATUSES.has(s)) {
    return s as ShiftApplicationStatus;
  }
  return "pending";
}

export const createApplication = onCall(async (request) => {
  if (!request.auth) {
    throw new HttpsError("unauthenticated", "User must be logged in.");
  }

  const db = getFirestore();
  const workerId = request.auth.uid;
  const { shiftId } = request.data ?? {};

  if (!shiftId || typeof shiftId !== "string") {
    throw new HttpsError("invalid-argument", "Missing shiftId.");
  }

  const workerSnapshot = await db.collection("users").doc(workerId).get();
  const workerProfile = workerSnapshot.exists
    ? (workerSnapshot.data() as Partial<UserProfile>)
    : null;

  if (workerProfile?.role !== "worker") {
    throw new HttpsError(
      "permission-denied",
      "Only workers can apply for shifts.",
    );
  }

  const workerName =
    workerProfile?.fullName?.trim() ||
    (typeof request.auth.token.name === "string" ? request.auth.token.name.trim() : "") ||
    "Worker";
  const skills = Array.isArray(workerProfile?.skills) ? workerProfile.skills : [];
  const experienceSummary =
    typeof workerProfile?.experienceSummary === "string"
      ? workerProfile.experienceSummary.trim()
      : "";

  return db.runTransaction(async (transaction) => {
    const shiftRef = db.collection("shifts").doc(shiftId);
    const shiftDoc = await transaction.get(shiftRef);

    if (!shiftDoc.exists) {
      throw new HttpsError("not-found", "Shift does not exist.");
    }

    const shift = shiftDoc.data() as Shift;
    if (shift.status !== "posted") {
      throw new HttpsError(
        "failed-precondition",
        "Shift is no longer accepting applications.",
      );
    }

    const startMs = new Date(shift.startTime).getTime();
    if (!Number.isFinite(startMs) || startMs < Date.now()) {
      throw new HttpsError(
        "failed-precondition",
        "Shift has already started or is no longer open for applications.",
      );
    }

    const existingQuery = await transaction.get(
      db
        .collection("shiftApplications")
        .where("shiftId", "==", shiftId)
        .where("workerId", "==", workerId),
    );

    if (!existingQuery.empty) {
      const docs = existingQuery.docs;
      const statuses = docs.map((d) => normalizeApplicationStatus(d.data()));

      for (const st of statuses) {
        if (st === "pending" || st === "accepted") {
          throw new HttpsError(
            "already-exists",
            "You have already applied for this shift.",
          );
        }
        if (st === "cancelled_by_worker" || st === "cancelled_by_worker_excused") {
          throw new HttpsError(
            "failed-precondition",
            "You cannot apply again for this shift.",
          );
        }
        if (st === "rejected") {
          throw new HttpsError(
            "failed-precondition",
            "Your application was rejected for this shift; you cannot apply again.",
          );
        }
      }

      const canReapply: ShiftApplicationStatus[] = [
        "withdrawn",
        "cancelled_by_business",
      ];

      for (const st of statuses) {
        if (!canReapply.includes(st)) {
          throw new HttpsError(
            "failed-precondition",
            "You cannot apply again for this shift.",
          );
        }
      }

      const sorted = [...docs].sort((a, b) => {
        const ta = new Date(
          (a.data() as ShiftApplication).createdAt ?? "",
        ).getTime();
        const tb = new Date(
          (b.data() as ShiftApplication).createdAt ?? "",
        ).getTime();
        return tb - ta;
      });

      const primaryDoc = sorted[0]!;
      for (let i = 1; i < sorted.length; i++) {
        transaction.delete(sorted[i]!.ref);
      }

      transaction.update(primaryDoc.ref, {
        status: "pending",
        createdAt: new Date().toISOString(),
        reviewedAt: null,
        workerName,
        skills,
        experienceSummary,
      });

      return {
        success: true,
        applicationId: primaryDoc.id,
        message: "Application submitted.",
      };
    }

    const appRef = db.collection("shiftApplications").doc();
    const application: ShiftApplication = {
      id: appRef.id,
      shiftId,
      businessId: shift.businessId,
      workerId,
      workerName,
      skills,
      experienceSummary,
      status: "pending",
      createdAt: new Date().toISOString(),
    };

    transaction.set(appRef, application);

    return {
      success: true,
      applicationId: appRef.id,
      message: "Application submitted.",
    };
  });
});
