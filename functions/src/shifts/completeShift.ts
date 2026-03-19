import { onCall, HttpsError } from "firebase-functions/v2/https";
import { getFirestore } from "firebase-admin/firestore";
import Stripe from "stripe";
import "dotenv/config";
import type { Shift } from "@shiftmarketplace/shared";

const stripe = new Stripe(process.env.STRIPE_SECRET_KEY!, {
  apiVersion: "2026-01-28.clover",
});

export const completeShift = onCall(async (request) => {
  if (!request.auth) {
    throw new HttpsError("unauthenticated", "User must be logged in.");
  }

  const businessId = request.auth.uid;
  const { shiftId } = request.data ?? {};

  if (!shiftId || typeof shiftId !== "string") {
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
  if (shift.status === "completed") {
    return {
      success: true,
      message: "Shift was already completed.",
      shiftId,
      payoutId: "",
    };
  }
  if (shift.status !== "accepted" && shift.status !== "in_progress") {
    throw new HttpsError(
      "failed-precondition",
      "Shift can only be completed when status is accepted or in progress.",
    );
  }
  const paymentIntentId = shift.paymentIntentId ?? null;
  if (!paymentIntentId) {
    throw new HttpsError(
      "failed-precondition",
      "Shift has no payment to capture.",
    );
  }
  const amountCents = shift.paymentAmountCents ?? 0;
  const workerId = shift.assignedWorkerId;
  if (!workerId) {
    throw new HttpsError("failed-precondition", "Shift has no assigned worker.");
  }

  try {
    const pi = await stripe.paymentIntents.retrieve(paymentIntentId);
    if (pi.status !== "requires_capture") {
      const actionable =
        pi.status === "requires_payment_method" ||
        pi.status === "requires_confirmation" ||
        pi.status === "requires_action"
          ? "Payment is not authorized yet. Please authorize payment for this shift first."
          : `PaymentIntent is currently ${pi.status}.`;
      throw new HttpsError(
        "failed-precondition",
        `${actionable} PaymentIntent ${paymentIntentId}.`,
      );
    }

    await stripe.paymentIntents.capture(paymentIntentId);
  } catch (stripeErr: unknown) {
    if (stripeErr instanceof HttpsError) {
      throw stripeErr;
    }
    const msg =
      stripeErr instanceof Error ? stripeErr.message : "Payment capture failed.";
    throw new HttpsError(
      "failed-precondition",
      `Payment capture failed: ${msg}. Check Stripe Dashboard for PaymentIntent ${paymentIntentId}.`,
    );
  }

  await shiftRef.update({
    status: "completed",
  });

  const nowIso = new Date().toISOString();
  const payoutRef = db.collection("payouts").doc();
  const payoutId = payoutRef.id;
  const payoutRecord = {
    shiftId,
    shiftTitle: shift.title ?? "",
    workerUid: workerId,
    employerUid: businessId,
    amount: amountCents,
    currency: "eur",
    status: "pending" as const,
    stripeTransferId: null as string | null,
    createdAt: nowIso,
    updatedAt: nowIso,
  };
  await payoutRef.set(payoutRecord);

  const payoutsEnabled = (process.env.STRIPE_PAYOUTS_ENABLED ?? "").toLowerCase() === "true";
  const paidAt = new Date().toISOString();
  const payoutViaDestination = shift.payoutViaDestination === true;

  if (!payoutsEnabled) {
    await payoutRef.update({
      status: "paid",
      mode: "mock",
      paidAt,
      updatedAt: paidAt,
    });
  } else if (payoutViaDestination) {
    await payoutRef.update({
      status: "paid",
      mode: "stripe_destination",
      paidAt,
      updatedAt: paidAt,
    });
  } else {
    const workerSnap = await db.collection("users").doc(workerId).get();
    const workerData = workerSnap.exists ? workerSnap.data() : null;
    const stripeAccountId = workerData?.stripeAccountId as string | undefined;

    if (stripeAccountId) {
      try {
        const transfer = await stripe.transfers.create({
          amount: amountCents,
          currency: "eur",
          destination: stripeAccountId,
          metadata: { payoutId, workerUid: workerId, shiftId },
        });
        await payoutRef.update({
          status: "paid",
          mode: "stripe",
          stripeTransferId: transfer.id,
          paidAt,
          updatedAt: paidAt,
        });
      } catch (transferErr: unknown) {
        const msg =
          transferErr instanceof Error ? transferErr.message : "Transfer failed.";
        const isInsufficientFunds = /insufficient/i.test(msg);
        if (isInsufficientFunds) {
          await payoutRef.update({ updatedAt: paidAt });
          return {
            success: true,
            message:
              "Shift completed. Worker payout could not be sent yet (insufficient balance in your Stripe account). Add test funds (e.g. with test card 4000000000000077) and retry payout later.",
            shiftId,
            payoutId,
          };
        }
        throw new HttpsError(
          "failed-precondition",
          `Shift completed and payout recorded, but transfer to worker failed: ${msg}. You can retry payout later.`,
        );
      }
    } else {
      await payoutRef.update({
        status: "paid",
        mode: "mock",
        paidAt,
        updatedAt: paidAt,
      });
    }
  }

  return {
    success: true,
    message: "Shift completed. Payment captured and worker payout recorded.",
    shiftId,
    payoutId,
  };
});
