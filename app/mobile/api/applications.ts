import { httpsCallable } from "firebase/functions";
import { functions } from "../lib/firebase";
import type { ShiftApplication } from "@shiftmarketplace/shared";

export async function createApplication(payload: { shiftId: string }) {
  const fn = httpsCallable<{ shiftId: string }, { success: boolean; applicationId: string; message: string }>(
    functions,
    "createApplication",
  );
  const res = await fn(payload);
  return res.data;
}

export async function getApplicationsForBusiness() {
  const fn = httpsCallable<unknown, { applications: ShiftApplication[] }>(
    functions,
    "getApplicationsForBusiness",
  );
  const res = await fn({});
  return res.data.applications;
}

export type AcceptApplicationResult = {
  success: boolean;
  message: string;
  shiftId: string;
  applicationId: string;
  clientSecret: string | null;
  paymentIntentId: string | null;
  amountCents: number;
};

export async function acceptApplication(payload: { applicationId: string }) {
  const fn = httpsCallable<{ applicationId: string }, AcceptApplicationResult>(
    functions,
    "acceptApplication",
  );
  const res = await fn(payload);
  return res.data;
}

export async function confirmApplicationAcceptance(payload: {
  applicationId: string;
  paymentIntentId: string;
}) {
  const fn = httpsCallable<
    { applicationId: string; paymentIntentId: string },
    { success: boolean; message: string; applicationId: string; shiftId: string }
  >(functions, "confirmApplicationAcceptance");
  const res = await fn(payload);
  return res.data;
}

export async function rejectApplication(payload: { applicationId: string }) {
  const fn = httpsCallable<
    { applicationId: string },
    { success: boolean; message: string; applicationId: string }
  >(functions, "rejectApplication");
  const res = await fn(payload);
  return res.data;
}

export async function getMyApplications() {
  const fn = httpsCallable<unknown, { applications: ShiftApplication[] }>(
    functions,
    "getMyApplications",
  );
  const res = await fn({});
  return res.data.applications;
}

export async function withdrawApplication(payload: { shiftId: string }) {
  const fn = httpsCallable<
    { shiftId: string },
    { success: boolean; message: string; applicationId: string; shiftId: string }
  >(functions, "withdrawApplication");
  const res = await fn(payload);
  return res.data;
}
