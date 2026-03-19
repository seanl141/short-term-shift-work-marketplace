import { httpsCallable } from "firebase/functions";
import { functions } from "../lib/firebase";
import type { ShiftDetails } from "@shiftmarketplace/shared";

interface GetShiftDetailsInput {
  shiftId: string;
}

interface GetShiftDetailsResponse {
  shift: ShiftDetails["shift"];
  business: ShiftDetails["business"];
}

const getShiftDetailsFn = httpsCallable<
  GetShiftDetailsInput,
  GetShiftDetailsResponse
>(functions, "getShiftDetails");

export const getShiftDetails = async (
  shiftId: string,
): Promise<GetShiftDetailsResponse> => {
  const result = await getShiftDetailsFn({ shiftId });
  return result.data;
};
