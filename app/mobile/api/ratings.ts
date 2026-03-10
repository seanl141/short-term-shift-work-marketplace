import { httpsCallable } from "firebase/functions";
import { functions } from "../lib/firebase";
import type { ShiftRating, RateWorkerForShiftInput } from "@shiftmarketplace/shared";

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
  const fn = httpsCallable<
    { shiftIds: string[] },
    { ratings: ShiftRating[] }
  >(functions, "getRatingsForShifts");
  const res = await fn({ shiftIds });
  return res.data.ratings;
}
