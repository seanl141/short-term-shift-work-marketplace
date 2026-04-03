import { onCall, HttpsError } from "firebase-functions/v2/https";
import { getFirestore } from "firebase-admin/firestore";
import Stripe from "stripe";
import "dotenv/config";
import type { Shift } from "@shiftmarketplace/shared";

const stripe = new Stripe(process.env.STRIPE_SECRET_KEY!, {
  apiVersion: "2026-01-28.clover",
});

const CANCELABLE_PI_STATUSES = new Set([
  "requires_payment_method",
  "requires_confirmation",
  "requires_action",
  "requires_capture",
  "processing",
]);

/** Minimum time before shift start when worker may cancel an accepted shift. */
const MIN_MS_BEFORE_START = 2 * 60 * 60 * 1000;

export const workerCancelAcceptedShift = onCall(async (request) => {
  if (!request.auth) {
    throw new HttpsError("unauthenticated", "User must be logged in.");
  }

  const workerId = request.auth.uid;
  const shiftId =
    typeof request.data?.shiftId === "string" ? request.data.shiftId : "";
  if (!shiftId) {
    throw new HttpsError("invalid-argument", "Missing shiftId.");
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
  if (shift.status !== "accepted") {
    throw new HttpsError(
      "failed-precondition",
      "Only accepted shifts can be cancelled this way.",
    );
  }

  const startMs = new Date(shift.startTime).getTime();
  if (Number.isNaN(startMs)) {
    throw new HttpsError("failed-precondition", "Shift has an invalid start time.");
  }
  if (startMs - Date.now() < MIN_MS_BEFORE_START) {
    throw new HttpsError(
      "failed-precondition",
      "You can only cancel at least 2 hours before the shift start time.",
    );
  }

  const paymentIntentId = shift.paymentIntentId ?? null;
  if (paymentIntentId) {
    try {
      const pi = await stripe.paymentIntents.retrieve(paymentIntentId);
      if (pi.status === "succeeded") {
        throw new HttpsError(
          "failed-precondition",
          "Payment was already captured. This shift cannot be cancelled automatically.",
        );
      }
      if (pi.status === "canceled") {
        // continue
      } else if (CANCELABLE_PI_STATUSES.has(pi.status)) {
        await stripe.paymentIntents.cancel(paymentIntentId);
      } else {
        throw new HttpsError(
          "failed-precondition",
          `PaymentIntent is ${pi.status}. Cannot release authorization automatically.`,
        );
      }
    } catch (err: unknown) {
      if (err instanceof HttpsError) throw err;
      const msg =
        err instanceof Error ? err.message : "Payment cancellation failed.";
      throw new HttpsError(
        "failed-precondition",
        `Could not release payment hold: ${msg}`,
      );
    }
  }

  const nowIso = new Date().toISOString();

  await db.runTransaction(async (transaction) => {
    const fresh = await transaction.get(shiftRef);
    if (!fresh.exists) {
      throw new HttpsError("not-found", "Shift not found.");
    }
    const s = fresh.data() as Shift;
    if (s.assignedWorkerId !== workerId) {
      throw new HttpsError(
        "permission-denied",
        "You are not assigned to this shift.",
      );
    }
    if (s.status !== "accepted") {
      throw new HttpsError(
        "failed-precondition",
        "This shift is no longer accepted.",
      );
    }
    const start = new Date(s.startTime).getTime();
    if (Number.isNaN(start) || start - Date.now() < MIN_MS_BEFORE_START) {
      throw new HttpsError(
        "failed-precondition",
        "You can only cancel at least 2 hours before the shift start time.",
      );
    }

    const acceptedApps = await transaction.get(
      db
        .collection("shiftApplications")
        .where("shiftId", "==", shiftId)
        .where("status", "==", "accepted")
        .where("workerId", "==", workerId),
    );

    transaction.update(shiftRef, {
      status: "posted",
      assignedWorkerId: null,
      assignedWorkerName: null,
      acceptedAt: null,
      paymentIntentId: null,
      paymentAmountCents: null,
      payoutViaDestination: null,
      googleEventId: null,
    });

    acceptedApps.docs.forEach((doc) => {
      transaction.update(doc.ref, {
        status: "cancelled_by_worker",
        reviewedAt: nowIso,
      });
    });
  });

  return {
    success: true,
    message: paymentIntentId
      ? "Shift cancelled. The payment authorization has been released."
      : "Shift cancelled.",
    shiftId,
  };
});

