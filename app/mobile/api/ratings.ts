import { httpsCallable } from "firebase/functions";
import { functions } from "../lib/firebase";
import type {
  Shift,
  ShiftRating,
  RateWorkerForShiftInput,
  BusinessRating,
  RateBusinessForShiftInput,
} from "@shiftmarketplace/shared";

export async function rateWorkerForShift(payload: RateWorkerForShiftInput) {
  const fn = httpsCallable<
    RateWorkerForShiftInput,
    {
      success: boolean;
      ratingId: string;
      shiftId: string;
      workerId: string;
      rating: number;
    }
  >(functions, "rateWorkerForShift");
  const res = await fn(payload);
  return res.data;
}

export async function getRatingsForShifts(shiftIds: string[]) {
  const fn = httpsCallable<{ shiftIds: string[] }, { ratings: ShiftRating[] }>(
    functions,
    "getRatingsForShifts",
  );
  const res = await fn({ shiftIds });
  return res.data.ratings;
}

export async function getMyCompletedShifts() {
  const fn = httpsCallable<void, { shifts: Shift[] }>(
    functions,
    "getMyCompletedShifts",
  );
  const res = await fn();
  return res.data.shifts;
}

export async function rateBusinessForShift(payload: RateBusinessForShiftInput) {
  const fn = httpsCallable<
    RateBusinessForShiftInput,
    {
      success: boolean;
      ratingId: string;
      shiftId: string;
      businessId: string;
      rating: number;
    }
  >(functions, "rateBusinessForShift");
  const res = await fn(payload);
  return res.data;
}

export async function getBusinessRatingsForShifts(shiftIds: string[]) {
  const fn = httpsCallable<
    { shiftIds: string[] },
    { ratings: BusinessRating[] }
  >(functions, "getBusinessRatingsForShifts");
  const res = await fn({ shiftIds });
  return res.data.ratings;
}
