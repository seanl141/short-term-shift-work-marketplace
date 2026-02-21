import { httpsCallable } from "firebase/functions";
import { functions } from "../lib/firebase";

export type ConnectOnboardingResult = {
  url: string;
  stripeAccountId: string;
};

export type ConnectAccountStatus = {
  hasAccount: boolean;
  detailsSubmitted: boolean;
  stripeAccountId?: string;
};

export async function createConnectOnboardingLink(): Promise<ConnectOnboardingResult> {
  const fn = httpsCallable<unknown, ConnectOnboardingResult>(
    functions,
    "createConnectOnboardingLink",
  );
  const res = await fn({});
  return res.data;
}

export async function getConnectAccountStatus(): Promise<ConnectAccountStatus> {
  const fn = httpsCallable<unknown, ConnectAccountStatus>(
    functions,
    "getConnectAccountStatus",
  );
  const res = await fn({});
  return res.data;
}
