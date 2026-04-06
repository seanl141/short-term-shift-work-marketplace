import { onCall, HttpsError } from "firebase-functions/v2/https";
import { getFirestore, FieldValue } from "firebase-admin/firestore";
import type { Shift } from "@shiftmarketplace/shared";

/** Same window as worker self-cancel: within this many ms of start, normal cancel is closed. */
const MIN_MS_BEFORE_START = 2 * 60 * 60 * 1000;

const REASON_MIN = 15;
const REASON_MAX = 2500;

export const submitWorkerEmergencyExceptionRequest = onCall(async (request) => {
  if (!request.auth) {
    throw new HttpsError("unauthenticated", "User must be logged in.");
  }

  const workerId = request.auth.uid;
  const shiftId =
    typeof request.data?.shiftId === "string" ? request.data.shiftId.trim() : "";
  const requestIdRaw =
    typeof request.data?.requestId === "string" ?
      request.data.requestId.trim() :
      "";
  const reasonRaw =
    typeof request.data?.reason === "string" ? request.data.reason : "";
  const reason = reasonRaw.trim();

  if (!shiftId) {
    throw new HttpsError("invalid-argument", "Missing shiftId.");
  }
  if (reason.length < REASON_MIN || reason.length > REASON_MAX) {
    throw new HttpsError(
      "invalid-argument",
      `Please provide a reason between ${REASON_MIN} and ${REASON_MAX} characters.`,
    );
  }

  const db = getFirestore();
  const shiftRef = db.collection("shifts").doc(shiftId);
  const shiftSnap = await shiftRef.get();
  if (!shiftSnap.exists) {
    throw new HttpsError("not-found", "Shift not found.");
  }

  const shift = shiftSnap.data() as Shift;
  if (shift.assignedWorkerId !== workerId) {
    throw new HttpsError(
      "permission-denied",
      "You are not assigned to this shift.",
    );
  }
  if (shift.status !== "accepted" && shift.status !== "in_progress") {
    throw new HttpsError(
      "failed-precondition",
      "Only an assigned, active shift can use this request.",
    );
  }

  const startMs = new Date(shift.startTime).getTime();
  const endMs = new Date(shift.endTime).getTime();
  if (Number.isNaN(startMs) || Number.isNaN(endMs)) {
    throw new HttpsError("failed-precondition", "Shift has invalid times.");
  }

  const now = Date.now();
  if (endMs <= now) {
    throw new HttpsError(
      "failed-precondition",
      "This shift has already ended.",
    );
  }

  if (startMs - now >= MIN_MS_BEFORE_START) {
    throw new HttpsError(
      "failed-precondition",
      "You can still cancel this shift from the app more than 2 hours before it starts.",
    );
  }

  if (requestIdRaw) {
    const reqRef = db.collection("emergencyExceptionRequests").doc(requestIdRaw);
    const reqSnap = await reqRef.get();
    if (!reqSnap.exists) {
      throw new HttpsError("not-found", "Emergency request not found.");
    }
    const existing = reqSnap.data() as {
      workerId?: string;
      shiftId?: string;
      status?: string;
    };
    if (existing.workerId !== workerId) {
      throw new HttpsError("permission-denied", "Not allowed to update this request.");
    }
    if (existing.shiftId !== shiftId) {
      throw new HttpsError("invalid-argument", "Shift does not match this request.");
    }
    if (String(existing.status ?? "").toLowerCase() !== "pending") {
      throw new HttpsError(
        "failed-precondition",
        "This request is no longer pending and cannot be edited.",
      );
    }

    await reqRef.update({
      reason,
      updatedAt: FieldValue.serverTimestamp(),
    });

    return {
      success: true,
      requestId: requestIdRaw,
      updated: true,
      message:
        "Your request has been updated. The business will see the new message.",
    };
  }

  const existingSnap = await db
    .collection("emergencyExceptionRequests")
    .where("shiftId", "==", shiftId)
    .where("workerId", "==", workerId)
    .limit(20)
    .get();

  const hasPending = existingSnap.docs.some(
    (d) =>
      String((d.data() as { status?: string }).status ?? "")
        .toLowerCase()
        .trim() === "pending",
  );
  if (hasPending) {
    throw new HttpsError(
      "already-exists",
      "You already have a pending emergency exception request for this shift.",
    );
  }

  const hasResolved = existingSnap.docs.some((d) => {
    const s = String((d.data() as { status?: string }).status ?? "")
      .toLowerCase()
      .trim();
    return s === "rejected" || s === "accepted";
  });
  if (hasResolved) {
    throw new HttpsError(
      "failed-precondition",
      "An emergency exception for this shift was already decided. You cannot submit another request.",
    );
  }

  const docRef = await db.collection("emergencyExceptionRequests").add({
    shiftId,
    workerId,
    businessId: shift.businessId,
    shiftTitle: shift.title ?? "",
    workerName: (shift.assignedWorkerName ?? "").trim() || "Worker",
    reason,
    status: "pending",
    createdAt: FieldValue.serverTimestamp(),
  });

  return {
    success: true,
    requestId: docRef.id,
    updated: false,
    message:
      "Your request has been submitted. Please use Messages to contact the business if you need help right away.",
  };
});
