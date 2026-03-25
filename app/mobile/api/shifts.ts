import { httpsCallable } from "firebase/functions";
import { functions } from "../lib/firebase";
import { CreateShiftInput, Shift } from "@shiftmarketplace/shared";

type GetShiftsArgs = {
  status?: string;
  limit?: number;
};

export async function getShifts(args: GetShiftsArgs = {}) {
  const fn = httpsCallable<GetShiftsArgs, { shifts: Shift[] }>(
    functions,
    "getShifts",
  );
  const res = await fn(args);
  return res.data.shifts;
}

export async function createShift(payload: CreateShiftInput) {
  const fn = httpsCallable<
    CreateShiftInput,
    { shift: Shift; success: boolean }
  >(functions, "createShift");
  const res = await fn(payload);
  return res.data;
}

export async function acceptShift(payload: { shiftId: string }) {
  const fn = httpsCallable(functions, "acceptShift");
  const res = await fn(payload);
  return res.data;
}

export async function completeShift(payload: { shiftId: string }) {
  const fn = httpsCallable<
    { shiftId: string },
    { success: boolean; message: string; shiftId: string; payoutId: string }
  >(functions, "completeShift");
  const res = await fn(payload);
  return res.data;
}

export async function getShiftPaymentClientSecret(payload: { shiftId: string }) {
  const fn = httpsCallable<
    { shiftId: string },
    {
      paymentIntentId: string;
      status: string;
      clientSecret: string | null;
    }
  >(functions, "getShiftPaymentClientSecret");
  const res = await fn(payload);
  return res.data;
}

export async function getShiftsByIds(shiftIds: string[]) {
  const fn = httpsCallable<{ shiftIds: string[] }, { shifts: Shift[] }>(
    functions,
    "getShiftsByIds",
  );
  const res = await fn({ shiftIds });
  return res.data.shifts;
}
