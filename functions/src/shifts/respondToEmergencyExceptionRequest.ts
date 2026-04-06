import { onCall, HttpsError } from "firebase-functions/v2/https";
import { getFirestore, FieldValue } from "firebase-admin/firestore";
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

function assertRequestData(data: {
  requestId?: unknown;
  action?: unknown;
}): { requestId: string; action: "accept" | "reject" } {
  const requestId =
    typeof data.requestId === "string" ? data.requestId.trim() : "";
  const actionRaw = typeof data.action === "string" ? data.action.trim() : "";
  if (!requestId) {
    throw new HttpsError("invalid-argument", "Missing requestId.");
  }
  if (actionRaw !== "accept" && actionRaw !== "reject") {
    throw new HttpsError(
      "invalid-argument",
      "action must be \"accept\" or \"reject\".",
    );
  }
  return { requestId, action: actionRaw };
}

export const respondToEmergencyExceptionRequest = onCall(async (request) => {
  if (!request.auth) {
    throw new HttpsError("unauthenticated", "User must be logged in.");
  }

  const businessId = request.auth.uid;
  const { requestId, action } = assertRequestData(
    request.data as { requestId?: unknown; action?: unknown },
  );

  const db = getFirestore();
  const reqRef = db.collection("emergencyExceptionRequests").doc(requestId);
  const reqSnap = await reqRef.get();
  if (!reqSnap.exists) {
    throw new HttpsError("not-found", "Request not found.");
  }

  const reqData = reqSnap.data() as {
    businessId?: string;
    shiftId?: string;
    workerId?: string;
    status?: string;
  };

  if (reqData.businessId !== businessId) {
    throw new HttpsError(
      "permission-denied",
      "You cannot respond to this request.",
    );
  }
  if (reqData.status !== "pending") {
    throw new HttpsError(
      "failed-precondition",
      "This request has already been handled.",
    );
  }

  const shiftId = typeof reqData.shiftId === "string" ? reqData.shiftId : "";
  const workerId = typeof reqData.workerId === "string" ? reqData.workerId : "";
  if (!shiftId || !workerId) {
    throw new HttpsError("failed-precondition", "Request data is incomplete.");
  }

  if (action === "reject") {
    await reqRef.update({
      status: "rejected",
      reviewedAt: FieldValue.serverTimestamp(),
      reviewedByBusinessId: businessId,
    });
    return {
      success: true,
      message: "You have declined this emergency exception request.",
    };
  }

  // accept
  const shiftRef = db.collection("shifts").doc(shiftId);
  const shiftSnap = await shiftRef.get();
  if (!shiftSnap.exists) {
    throw new HttpsError("not-found", "Shift not found.");
  }
  const shift = shiftSnap.data() as Shift;
  if (shift.businessId !== businessId) {
    throw new HttpsError("permission-denied", "You do not own this shift.");
  }
  if (shift.assignedWorkerId !== workerId) {
    throw new HttpsError(
      "failed-precondition",
      "The assigned worker no longer matches this request.",
    );
  }
  if (shift.status !== "accepted" && shift.status !== "in_progress") {
    throw new HttpsError(
      "failed-precondition",
      "This shift is no longer active with this worker.",
    );
  }

  const paymentIntentId = shift.paymentIntentId ?? null;
  if (paymentIntentId) {
    try {
      const pi = await stripe.paymentIntents.retrieve(paymentIntentId);
      if (pi.status === "succeeded") {
        throw new HttpsError(
          "failed-precondition",
          "Payment was already captured. This cannot be released automatically.",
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

  await db.runTransaction(async (transaction) => {
    const r = await transaction.get(reqRef);
    if (!r.exists) {
      throw new HttpsError("not-found", "Request not found.");
    }
    const rd = r.data() as { status?: string; businessId?: string };
    if (rd.businessId !== businessId) {
      throw new HttpsError("permission-denied", "You cannot respond.");
    }
    if (rd.status !== "pending") {
      throw new HttpsError(
        "failed-precondition",
        "This request was already handled.",
      );
    }

    const fresh = await transaction.get(shiftRef);
    if (!fresh.exists) {
      throw new HttpsError("not-found", "Shift not found.");
    }
    const s = fresh.data() as Shift;
    if (s.businessId !== businessId || s.assignedWorkerId !== workerId) {
      throw new HttpsError(
        "failed-precondition",
        "Shift assignment no longer matches this request.",
      );
    }
    if (s.status !== "accepted" && s.status !== "in_progress") {
      throw new HttpsError(
        "failed-precondition",
        "This shift is no longer active with this worker.",
      );
    }

    const nowIso = new Date().toISOString();
    const acceptedApps = await transaction.get(
      db
        .collection("shiftApplications")
        .where("shiftId", "==", shiftId)
        .where("status", "==", "accepted")
        .where("workerId", "==", workerId),
    );

    transaction.update(shiftRef, {
      status: "cancelled_by_worker_excused",
      paymentIntentId: null,
      paymentAmountCents: null,
      payoutViaDestination: null,
      googleEventId: null,
    });

    acceptedApps.docs.forEach((doc) => {
      transaction.update(doc.ref, {
        status: "cancelled_by_worker_excused",
        reviewedAt: nowIso,
      });
    });

    transaction.update(reqRef, {
      status: "accepted",
      reviewedAt: FieldValue.serverTimestamp(),
      reviewedByBusinessId: businessId,
    });
  });

  return {
    success: true,
    message: paymentIntentId ?
      "Exception accepted. The shift is closed with no pay for this booking; the worker is excused (not counted as a no-show). Payment hold released." :
      "Exception accepted. The shift is closed with no pay for this booking; the worker is excused (not counted as a no-show).",
  };
});
