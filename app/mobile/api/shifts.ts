import { httpsCallable } from "firebase/functions";
import { functions } from "../lib/firebase";
<<<<<<< HEAD
import {
  CreateShiftInput,
  Shift,
  UpdatePostedShiftInput,
} from "@shiftmarketplace/shared";
=======
import { CreateShiftInput, Shift } from "@/lib/shared";
>>>>>>> feature/read-cv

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

export async function getCalendarShifts() {
  const fn = httpsCallable<void, { shifts: Shift[] }>(functions, "getCalendarShifts");
  const res = await fn();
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

export async function submitWorkerEmergencyExceptionRequest(payload: {
  shiftId: string;
  reason: string;
  requestId?: string;
}) {
  const fn = httpsCallable<
    { shiftId: string; reason: string; requestId?: string },
    { success: boolean; requestId: string; message: string; updated?: boolean }
  >(functions, "submitWorkerEmergencyExceptionRequest");
  const res = await fn(payload);
  return res.data;
}

export type WorkerPendingEmergencyRequestRow = {
  id: string;
  shiftId: string;
  reason: string;
};

export type WorkerPendingEmergencyExceptionBundle = {
  requests: WorkerPendingEmergencyRequestRow[];
  /** Present when Functions include it; latest accept/reject per shiftId. */
  resolvedByShiftId?: Record<string, "accepted" | "rejected">;
};

export async function getPendingEmergencyExceptionRequestsForWorker() {
  const fn = httpsCallable<
    void,
    WorkerPendingEmergencyExceptionBundle
  >(functions, "getPendingEmergencyExceptionRequestsForWorker");
  const res = await fn();
  return res.data;
}

export type EmergencyExceptionRequestRow = {
  id: string;
  shiftId: string;
  shiftTitle: string;
  workerId: string;
  workerName: string;
  reason: string;
  createdAt: string;
  status: string;
};

export async function getEmergencyExceptionRequestsForBusiness() {
  const fn = httpsCallable<
    void,
    { requests: EmergencyExceptionRequestRow[] }
  >(functions, "getEmergencyExceptionRequestsForBusiness");
  const res = await fn();
  return res.data.requests;
}

export type EmergencyExceptionOutcomeRow = {
  id: string;
  shiftId: string;
  shiftTitle: string;
  status: "accepted" | "rejected";
  reviewedAt: string;
  createdAt: string;
};

export async function getEmergencyExceptionOutcomesForWorker() {
  const fn = httpsCallable<
    void,
    { outcomes: EmergencyExceptionOutcomeRow[] }
  >(functions, "getEmergencyExceptionOutcomesForWorker");
  const res = await fn();
  return res.data.outcomes;
}

export async function respondToEmergencyExceptionRequest(payload: {
  requestId: string;
  action: "accept" | "reject";
}) {
  const fn = httpsCallable<
    { requestId: string; action: "accept" | "reject" },
    { success: boolean; message: string }
  >(functions, "respondToEmergencyExceptionRequest");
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
