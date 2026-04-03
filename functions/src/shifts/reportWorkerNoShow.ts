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

export const reportWorkerNoShow = onCall(async (request) => {
  if (!request.auth) {
    throw new HttpsError("unauthenticated", "User must be logged in.");
  }

  const businessId = request.auth.uid;
  const raw = request.data ?? {};
  const shiftId = typeof raw.shiftId === "string" ? raw.shiftId : "";
  const noteRaw = raw.note != null ? String(raw.note).trim() : "";
  const note = noteRaw ? noteRaw.slice(0, 2000) : null;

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
  if (shift.businessId !== businessId) {
    throw new HttpsError("permission-denied", "You do not own this shift.");
  }

  if (shift.status === "cancelled_no_show") {
    return {
      success: true,
      message: "A worker no-show was already reported for this shift.",
      shiftId,
    };
  }

  if (shift.status === "cancelled_by_worker_excused") {
    throw new HttpsError(
      "failed-precondition",
      "This shift was closed with an excused emergency release; you cannot report a no-show.",
    );
  }

  if (shift.status !== "accepted" && shift.status !== "in_progress") {
    throw new HttpsError(
      "failed-precondition",
      "You can only report a no-show for a shift that is accepted or in progress.",
    );
  }

  const endMs = new Date(shift.endTime).getTime();
  if (Number.isNaN(endMs)) {
    throw new HttpsError(
      "failed-precondition",
      "This shift has an invalid end time.",
    );
  }
  if (Date.now() <= endMs) {
    throw new HttpsError(
      "failed-precondition",
      "You can only report a no-show after the shift's scheduled end time.",
    );
  }

  const paymentIntentId = shift.paymentIntentId ?? null;
  if (paymentIntentId) {
    try {
      const pi = await stripe.paymentIntents.retrieve(paymentIntentId);
      if (pi.status === "succeeded") {
        throw new HttpsError(
          "failed-precondition",
          "Payment was already captured for this shift. Contact support if the worker did not attend.",
        );
      }
      if (pi.status === "canceled") {
        // Already released; continue to update shift
      } else if (CANCELABLE_PI_STATUSES.has(pi.status)) {
        await stripe.paymentIntents.cancel(paymentIntentId);
      } else {
        throw new HttpsError(
          "failed-precondition",
          `PaymentIntent is ${pi.status}. Cannot release authorization automatically.`,
        );
      }
    } catch (err: unknown) {
      if (err instanceof HttpsError) {
        throw err;
      }
      const msg =
        err instanceof Error ? err.message : "Payment cancellation failed.";
      throw new HttpsError(
        "failed-precondition",
        `Could not release payment hold: ${msg}`,
      );
    }
  }

  const nowIso = new Date().toISOString();
  await shiftRef.update({
    status: "cancelled_no_show",
    workerNoShowReportedAt: nowIso,
    workerNoShowNote: note,
  });

  return {
    success: true,
    message: paymentIntentId
      ? "No-show recorded. The payment authorization has been released."
      : "No-show recorded.",
    shiftId,
  };
});
