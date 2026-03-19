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

export const confirmApplicationAcceptance = onCall(async (request) => {
  if (!request.auth) {
    throw new HttpsError("unauthenticated", "User must be logged in.");
  }

  const businessId = request.auth.uid;
  const { applicationId, paymentIntentId } = request.data ?? {};

  if (!applicationId || typeof applicationId !== "string") {
    throw new HttpsError("invalid-argument", "Missing applicationId.");
  }
  if (!paymentIntentId || typeof paymentIntentId !== "string") {
    throw new HttpsError("invalid-argument", "Missing paymentIntentId.");
  }

  const pi = await stripe.paymentIntents.retrieve(paymentIntentId);
  if (pi.status !== "requires_capture") {
    throw new HttpsError(
      "failed-precondition",
      `Payment is not authorized. Current status: ${pi.status}.`,
    );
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

    const metaShiftId = pi.metadata?.shiftId ?? "";
    const metaAppId = pi.metadata?.applicationId ?? "";
    const metaBusinessId = pi.metadata?.businessId ?? "";
    const metaWorkerId = pi.metadata?.workerId ?? "";
    if (
      metaShiftId !== app.shiftId ||
      metaAppId !== applicationId ||
      metaBusinessId !== businessId ||
      metaWorkerId !== app.workerId
    ) {
      throw new HttpsError(
        "failed-precondition",
        "Payment authorization does not match this application.",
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
      paymentIntentId: pi.id,
      paymentAmountCents: pi.amount,
      payoutViaDestination: !!pi.transfer_data?.destination,
    });

    otherAppsSnapshot.docs.forEach((doc) => {
      if (doc.id !== applicationId) {
        transaction.update(doc.ref, { status: "rejected", reviewedAt: now });
      }
    });

    return { shiftId: app.shiftId, shift };
  });

  // Create Google Calendar event after the acceptance is finalized.
  try {
    const workerId = txResult.shift.assignedWorkerId;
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
            summary: txResult.shift.title,
            description: txResult.shift.description,
            location: txResult.shift.location,
            start: { dateTime: txResult.shift.startTime },
            end: { dateTime: txResult.shift.endTime },
          },
        });

        await db.collection("shifts").doc(txResult.shiftId).update({
          googleEventId: event.data.id,
        });
      }
    }
  } catch (err) {
    console.error("Calendar event creation failed:", err);
  }

  return {
    success: true,
    message: "Worker accepted and payment authorization recorded.",
    applicationId,
    shiftId: txResult.shiftId,
  };
});

