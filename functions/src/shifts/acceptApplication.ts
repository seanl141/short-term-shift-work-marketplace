import { onCall, HttpsError } from "firebase-functions/v2/https";
import { getFirestore } from "firebase-admin/firestore";
import Stripe from "stripe";
import "dotenv/config";
import type { ShiftApplication, Shift } from "@shiftmarketplace/shared";
import { google } from "googleapis";
import { oauth2Client } from "../google/oauth";

const stripe = new Stripe(process.env.STRIPE_SECRET_KEY!, {
  apiVersion: "2026-01-28.clover",
});

function amountCentsForShift(shift: Shift): number {
  const start = new Date(shift.startTime).getTime();
  const end = new Date(shift.endTime).getTime();
  const durationHours = (end - start) / (1000 * 60 * 60);
  const amountEur = durationHours * shift.hourlyRate;
  const cents = Math.round(amountEur * 100);
  return Math.max(100, cents); // minimum €1
}

export const acceptApplication = onCall(async (request) => {
  console.log("ENV CHECK", {
    stripeKeyPresent: !!process.env.STRIPE_SECRET_KEY,
    project: process.env.GCLOUD_PROJECT,
  });

  if (!request.auth) {
    throw new HttpsError("unauthenticated", "User must be logged in.");
  }

  const businessId = request.auth.uid;
  const { applicationId } = request.data ?? {};

  if (!applicationId || typeof applicationId !== "string") {
    throw new HttpsError("invalid-argument", "Missing applicationId.");
  }

  const db = getFirestore();
  const now = new Date().toISOString();

  const txResult = await db.runTransaction(async (transaction) => {
    const appRef = db.collection("shiftApplications").doc(applicationId);
    const appDoc = await transaction.get(appRef);

    if (!appDoc.exists) {
      throw new HttpsError("not-found", "Application not found.");
    }

    const app = appDoc.data() as ShiftApplication;
    if (app.businessId !== businessId) {
      throw new HttpsError("permission-denied", "You do not own this shift.");
    }
    if (app.status !== "pending") {
      throw new HttpsError(
        "failed-precondition",
        "This application has already been reviewed.",
      );
    }

    const shiftRef = db.collection("shifts").doc(app.shiftId);
    const shiftDoc = await transaction.get(shiftRef);
    if (!shiftDoc.exists) {
      throw new HttpsError("not-found", "Shift not found.");
    }
    const shift = shiftDoc.data() as Shift;
    if (shift.businessId !== businessId) {
      throw new HttpsError("permission-denied", "You do not own this shift.");
    }
    if (shift.status !== "posted") {
      throw new HttpsError(
        "failed-precondition",
        "Shift is no longer open for applications.",
      );
    }

    const otherAppsSnapshot = await transaction.get(
      db
        .collection("shiftApplications")
        .where("shiftId", "==", app.shiftId)
        .where("status", "==", "pending"),
    );

    transaction.update(appRef, {
      status: "accepted",
      reviewedAt: now,
    });

    transaction.update(shiftRef, {
      status: "accepted",
      assignedWorkerId: app.workerId,
      assignedWorkerName: app.workerName,
      acceptedAt: now,
    });

    otherAppsSnapshot.docs.forEach((doc) => {
      if (doc.id !== applicationId) {
        transaction.update(doc.ref, { status: "rejected", reviewedAt: now });
      }
    });

    return { shiftId: app.shiftId, applicationId };
  });

  const shiftId = txResult.shiftId;
  const shiftSnap = await db.collection("shifts").doc(shiftId).get();
  if (!shiftSnap.exists) {
    throw new HttpsError("internal", "Shift not found after accept.");
  }
  const shift = shiftSnap.data() as Shift;
  const amountCents = amountCentsForShift(shift);

  const payoutsEnabled = (process.env.STRIPE_PAYOUTS_ENABLED ?? "").toLowerCase() === "true";
  let workerStripeAccountId: string | undefined;
  if (payoutsEnabled && shift.assignedWorkerId) {
    const workerDoc = await db.collection("users").doc(shift.assignedWorkerId).get();
    workerStripeAccountId = workerDoc.exists
      ? (workerDoc.data()?.stripeAccountId as string | undefined)
      : undefined;
  }

  const piParams: Stripe.PaymentIntentCreateParams = {
    amount: amountCents,
    currency: "eur",
    capture_method: "manual",
    automatic_payment_methods: { enabled: true },
    metadata: {
      shiftId,
      applicationId,
      businessId,
      workerId: shift.assignedWorkerId ?? "",
    },
  };
  if (workerStripeAccountId) {
    piParams.transfer_data = { destination: workerStripeAccountId };
  }
  const pi = await stripe.paymentIntents.create(piParams);

  // Create Google Calendar event
  try {
    const workerId = shift.assignedWorkerId;
    if (workerId) {
      const workerDoc = await db.collection("users").doc(workerId).get();
      const refreshToken = workerDoc.data()?.googleCalendar?.refreshToken;

      if (refreshToken) {
        oauth2Client.setCredentials({ refresh_token: refreshToken });

        const calendar = google.calendar({
          version: "v3",
          auth: oauth2Client,
        });

        const event = await calendar.events.insert({
          calendarId: "primary",
          requestBody: {
            summary: shift.title,
            description: shift.description,
            location: shift.location,
            start: {
              dateTime: shift.startTime,
            },
            end: {
              dateTime: shift.endTime,
            },
          },
        });

        await db.collection("shifts").doc(shiftId).update({
          googleEventId: event.data.id,
        });
      }
    }
  } catch (err) {
    console.error("Calendar event creation failed:", err);
  }

  await db.collection("shifts").doc(shiftId).update({
    paymentIntentId: pi.id,
    paymentAmountCents: amountCents,
    payoutViaDestination: !!workerStripeAccountId,
  });

  return {
    success: true,
    message: "Application accepted. Complete payment to authorize the shift.",
    shiftId,
    applicationId,
    clientSecret: pi.client_secret ?? null,
    paymentIntentId: pi.id,
    amountCents,
  };
});
