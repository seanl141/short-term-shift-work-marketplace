import { onCall, HttpsError } from "firebase-functions/v2/https";
import { getFirestore } from "firebase-admin/firestore";
import {
  type Shift,
  type UpdatePostedShiftInput,
  validateShiftStartTimeWindow,
} from "@shiftmarketplace/shared";

export const updatePostedShift = onCall(async (request) => {
  if (!request.auth) {
    throw new HttpsError("unauthenticated", "User must be logged in.");
  }

  const businessId = request.auth.uid;
  const data = request.data as Partial<UpdatePostedShiftInput>;
  const shiftId = typeof data.shiftId === "string" ? data.shiftId.trim() : "";

  if (!shiftId) {
    throw new HttpsError("invalid-argument", "Missing shiftId.");
  }

  if (
    !data.title?.trim() ||
    !data.location?.trim() ||
    !data.startTime ||
    !data.endTime ||
    data.hourlyRate == null
  ) {
    throw new HttpsError("invalid-argument", "Missing required fields.");
  }

  const hourlyRate = Number(data.hourlyRate);
  if (!Number.isFinite(hourlyRate) || hourlyRate <= 0) {
    throw new HttpsError("invalid-argument", "Invalid hourly rate.");
  }

  const startMs = new Date(data.startTime).getTime();
  const endMs = new Date(data.endTime).getTime();
  if (!Number.isFinite(startMs) || !Number.isFinite(endMs) || endMs <= startMs) {
    throw new HttpsError(
      "invalid-argument",
      "End time must be after start time.",
    );
  }

  const startWindow = validateShiftStartTimeWindow(data.startTime);
  if (!startWindow.ok) {
    throw new HttpsError("invalid-argument", startWindow.message);
  }

  const db = getFirestore();
  const shiftRef = db.collection("shifts").doc(shiftId);

  await db.runTransaction(async (transaction) => {
    const shiftSnap = await transaction.get(shiftRef);
    if (!shiftSnap.exists) {
      throw new HttpsError("not-found", "Shift not found.");
    }

    const shift = shiftSnap.data() as Shift;
    if (shift.businessId !== businessId) {
      throw new HttpsError("permission-denied", "You do not own this shift.");
    }
    if (shift.status !== "posted") {
      throw new HttpsError(
        "failed-precondition",
        "Only open shifts can be edited.",
      );
    }

    const appsQuery = db
      .collection("shiftApplications")
      .where("shiftId", "==", shiftId);
    const appsSnap = await transaction.get(appsQuery);

    const blocking = appsSnap.docs.some((d) => {
      const st = d.data().status;
      return st === "pending" || st === "accepted";
    });

    if (blocking) {
      throw new HttpsError(
        "failed-precondition",
        "This shift has pending or accepted applications and cannot be edited.",
      );
    }

    const requiredSkills = Array.isArray(data.requiredSkills)
      ? data.requiredSkills
      : [];

    transaction.update(shiftRef, {
      title: data.title!.trim(),
      description:
        typeof data.description === "string" ? data.description.trim() : "",
      location: data.location!.trim(),
      hourlyRate,
      startTime: data.startTime,
      endTime: data.endTime,
      requiredSkills,
    });
  });

  const updatedSnap = await shiftRef.get();
  const updated = updatedSnap.data() as Shift;
  return {
    success: true,
    shift: { ...updated, id: shiftRef.id },
  };
});
