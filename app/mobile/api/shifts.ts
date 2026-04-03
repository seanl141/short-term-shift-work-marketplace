import { httpsCallable } from "firebase/functions";
import { functions } from "../lib/firebase";
import {
  CreateShiftInput,
  Shift,
  UpdatePostedShiftInput,
} from "@shiftmarketplace/shared";

type GetShiftsArgs = {
  status?: string;
  limit?: number;
  /** When true, scope to this user: business → `businessId`, worker → `assignedWorkerId` */
  mine?: boolean;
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

export async function updatePostedShift(payload: UpdatePostedShiftInput) {
  const fn = httpsCallable<
    UpdatePostedShiftInput,
    { shift: Shift; success: boolean }
  >(functions, "updatePostedShift");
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

export async function reportWorkerNoShow(payload: {
  shiftId: string;
  note?: string;
}) {
  const fn = httpsCallable<
    { shiftId: string; note?: string },
    { success: boolean; message: string; shiftId: string }
  >(functions, "reportWorkerNoShow");
  const res = await fn(payload);
  return res.data;
}

export async function cancelPostedShift(payload: { shiftId: string }) {
  const fn = httpsCallable<
    { shiftId: string },
    { success: boolean; message: string; shiftId: string }
  >(functions, "cancelPostedShift");
  const res = await fn(payload);
  return res.data;
}

export async function businessCancelAcceptedShift(payload: { shiftId: string }) {
  const fn = httpsCallable<
    { shiftId: string },
    { success: boolean; message: string; shiftId: string }
  >(functions, "businessCancelAcceptedShift");
  const res = await fn(payload);
  return res.data;
}

export async function workerCancelAcceptedShift(payload: { shiftId: string }) {
  const fn = httpsCallable<
    { shiftId: string },
    { success: boolean; message: string; shiftId: string }
  >(functions, "workerCancelAcceptedShift");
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

export async function getMyNoShowCount30d() {
  const fn = httpsCallable<void, { count: number }>(
    functions,
    "getMyNoShowCount30d",
  );
  const res = await fn();
  return res.data.count;
}

export async function getShiftsByIds(shiftIds: string[]) {
  const fn = httpsCallable<{ shiftIds: string[] }, { shifts: Shift[] }>(
    functions,
    "getShiftsByIds",
  );
  const res = await fn({ shiftIds });
  return res.data.shifts;
}
