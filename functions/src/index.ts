import { initializeApp } from "firebase-admin/app";
import { setGlobalOptions } from "firebase-functions/v2";
import * as dotenv from "dotenv";
dotenv.config();

initializeApp();
setGlobalOptions({ region: "europe-west2" });

export { createShift } from "./shifts/createShift";
export { getShifts } from "./shifts/getShifts";
export { acceptShift } from "./shifts/acceptShift";
export { createApplication } from "./shifts/createApplication";
export { getApplicationsForBusiness } from "./shifts/getApplicationsForBusiness";
export { getMyApplications } from "./shifts/getMyApplications";
export { acceptApplication } from "./shifts/acceptApplication";
export { rejectApplication } from "./shifts/rejectApplication";
export { completeShift } from "./shifts/completeShift";
export { geocode } from "./location/geocode";
export { createPaymentIntent } from "./payments/createPaymentIntent";
export { createConnectOnboardingLink } from "./payments/createConnectOnboardingLink";
export { getConnectAccountStatus } from "./payments/getConnectAccountStatus";
export { createPayoutRecord } from "./payments/createPayoutRecord";
export { markPayoutPaid } from "./payments/markPayoutPaid";
export { issuePayoutToWorker } from "./payments/issuePayoutToWorker";
export { getPayoutsForWorker } from "./payments/getPayoutsForWorker";
export { getCalendarShifts } from "./shifts/getCalendarShifts"
export { googleAuthStart } from "./google/googleAuthStart";
export { googleOAuthCallback } from "./google/googleOAuthCallback";
export { rateWorkerForShift } from "./ratings/rateWorkerForShift";
export { getRatingsForShifts } from "./ratings/getRatingsForShifts";