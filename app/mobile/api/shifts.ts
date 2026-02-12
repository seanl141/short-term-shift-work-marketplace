import { httpsCallable } from "firebase/functions";
import { functions } from "../lib/firebase";

type GetShiftsArgs = {
  status?: string;
  limit?: number;
};

export async function getShifts(args: GetShiftsArgs = {}) {
  const fn = httpsCallable<GetShiftsArgs, { shifts: any[] }>(
    functions,
    "getShifts"
  );

  const res = await fn(args);
  return res.data.shifts;
}

export async function createShift(payload: any) {
  const fn = httpsCallable(functions, "createShift");
  const res = await fn(payload);
  return res.data;
}

export async function acceptShift(payload: {
  shiftId: string;
  workerId: string;
}) {
  const fn = httpsCallable(functions, "acceptShift");
  const res = await fn(payload);
  return res.data;
}
