import {
  getFirestore,
  type DocumentReference,
  type Firestore,
} from "firebase-admin/firestore";
import Stripe from "stripe";
import type { Shift } from "@shiftmarketplace/shared";

const stripe = new Stripe(process.env.STRIPE_SECRET_KEY!, {
  apiVersion: "2026-01-28.clover",
});

export type CompleteShiftCoreSuccess = {
  ok: true;
  shiftId: string;
  payoutId: string;
  message: string;
};

export type CompleteShiftCoreFailure = {
  ok: false;
  shiftId: string;
  message: string;
};

export type CompleteShiftCoreResult =
  | CompleteShiftCoreSuccess
  | CompleteShiftCoreFailure;

async function existingPayoutIdForShift(
  db: Firestore,
  shiftId: string,
): Promise<string | null> {
  const snap = await db
    .collection("payouts")
    .where("shiftId", "==", shiftId)
    .limit(1)
    .get();
  if (snap.empty) return null;
  return snap.docs[0].id;
}

async function createAndSettlePayout(
  db: Firestore,
  shiftRef: DocumentReference,
  shift: Shift,
  shiftId: string,
  businessId: string,
  workerId: string,
  amountCents: number,
): Promise<CompleteShiftCoreSuccess> {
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

  const payoutsEnabled =
    (process.env.STRIPE_PAYOUTS_ENABLED ?? "").toLowerCase() === "true";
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
            ok: true,
            shiftId,
            payoutId,
            message:
              "Shift completed. Worker payout could not be sent yet (insufficient balance in your Stripe account).",
          };
        }
        return {
          ok: true,
          shiftId,
          payoutId,
          message: `Shift completed but transfer failed: ${msg}. Retry payout later.`,
        };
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
    ok: true,
    shiftId,
    payoutId,
    message: "Shift completed. Payment captured and worker payout recorded.",
  };
}

/**
 * Capture PaymentIntent, set shift completed, create payout (same as callable completeShift).
 * No auth checks — caller must only invoke for eligible shifts.
 *
 * For scheduled auto-complete (`autoCompleted`), Stripe auth may already have expired
 * (~7 days) before "end + 72h". Then we still set `completed` without capture and record why.
 */
export async function completeAssignedShiftCore(
  shiftRef: DocumentReference,
  shift: Shift,
  options?: { autoCompleted?: boolean },
): Promise<CompleteShiftCoreResult> {
  const shiftId = shiftRef.id;
  const db = getFirestore();
  const businessId = shift.businessId;

  if (shift.status === "completed") {
    return {
      ok: false,
      shiftId,
      message: "already_completed",
    };
  }
  if (shift.status !== "accepted" && shift.status !== "in_progress") {
    return {
      ok: false,
      shiftId,
      message: "invalid_status",
    };
  }

  const paymentIntentId = shift.paymentIntentId ?? null;
  if (!paymentIntentId) {
    return {
      ok: false,
      shiftId,
      message: "no_payment_intent",
    };
  }
  const amountCents = shift.paymentAmountCents ?? 0;
  const workerId = shift.assignedWorkerId;
  if (!workerId) {
    return {
      ok: false,
      shiftId,
      message: "no_worker",
    };
  }

  try {
    const pi = await stripe.paymentIntents.retrieve(paymentIntentId);

    if (pi.status === "requires_capture") {
      await stripe.paymentIntents.capture(paymentIntentId);
    } else if (options?.autoCompleted) {
      if (pi.status === "succeeded") {
        // Already captured (e.g. capture elsewhere); complete shift and ensure payout exists.
        const autoIso = new Date().toISOString();
        await shiftRef.update({
          status: "completed",
          autoCompletedAt: autoIso,
        });
        const existingPid = await existingPayoutIdForShift(db, shiftId);
        if (existingPid) {
          return {
            ok: true,
            shiftId,
            payoutId: existingPid,
            message:
              "Shift auto-completed; payment was already captured. Existing payout kept.",
          };
        }
        const payoutResult = await createAndSettlePayout(
          db,
          shiftRef,
          shift,
          shiftId,
          businessId,
          workerId,
          amountCents,
        );
        return {
          ...payoutResult,
          message:
            "Shift auto-completed after grace period (payment already captured).",
        };
      }
      if (
        pi.status === "canceled" ||
        pi.status === "requires_payment_method"
      ) {
        const autoIso = new Date().toISOString();
        await shiftRef.update({
          status: "completed",
          autoCompletedAt: autoIso,
          autoCompleteWithoutCapture: true,
          autoCompletePaymentIntentStatus: pi.status,
        });
        return {
          ok: true,
          shiftId,
          payoutId: "",
          message:
            "Shift auto-completed; card authorization had expired so nothing was captured. Handle payment outside the app if you still owe the worker.",
        };
      }
      return {
        ok: false,
        shiftId,
        message: `payment_intent_${pi.status}`,
      };
    } else {
      return {
        ok: false,
        shiftId,
        message: `payment_intent_${pi.status}`,
      };
    }
  } catch (stripeErr: unknown) {
    const msg =
      stripeErr instanceof Error ? stripeErr.message : "Payment capture failed.";
    return {
      ok: false,
      shiftId,
      message: `capture_failed:${msg}`,
    };
  }

  const updatePayload: Record<string, unknown> = {
    status: "completed",
  };
  if (options?.autoCompleted) {
    updatePayload.autoCompletedAt = new Date().toISOString();
  }
  await shiftRef.update(updatePayload);

  const payoutResult = await createAndSettlePayout(
    db,
    shiftRef,
    shift,
    shiftId,
    businessId,
    workerId,
    amountCents,
  );
  if (options?.autoCompleted) {
    return {
      ...payoutResult,
      message: "Shift auto-completed after grace period.",
    };
  }
  return payoutResult;
}
