import { initializeApp } from "firebase-admin/app";
import { setGlobalOptions } from "firebase-functions/v2";
import * as dotenv from "dotenv";
dotenv.config();

initializeApp();
setGlobalOptions({ region: "europe-west2" });

export { createShift } from "./shifts/createShift";
export { updatePostedShift } from "./shifts/updatePostedShift";
export { cancelPostedShift } from "./shifts/cancelPostedShift";
export { getShifts } from "./shifts/getShifts";
export { acceptShift } from "./shifts/acceptShift";
export { createApplication } from "./shifts/createApplication";
export { withdrawApplication } from "./shifts/withdrawApplication";
export { getApplicationsForBusiness } from "./shifts/getApplicationsForBusiness";
export { getMyApplications } from "./shifts/getMyApplications";
export { acceptApplication } from "./shifts/acceptApplication";
export { confirmApplicationAcceptance } from "./shifts/confirmApplicationAcceptance";
export { rejectApplication } from "./shifts/rejectApplication";
export { completeShift } from "./shifts/completeShift";
export { reportWorkerNoShow } from "./shifts/reportWorkerNoShow";
export { businessCancelAcceptedShift } from "./shifts/businessCancelAcceptedShift";
export { workerCancelAcceptedShift } from "./shifts/workerCancelAcceptedShift";
export { submitWorkerEmergencyExceptionRequest } from "./shifts/submitWorkerEmergencyExceptionRequest";
export { getPendingEmergencyExceptionRequestsForWorker } from "./shifts/getPendingEmergencyExceptionRequestsForWorker";
export { getEmergencyExceptionRequestsForBusiness } from "./shifts/getEmergencyExceptionRequestsForBusiness";
export { respondToEmergencyExceptionRequest } from "./shifts/respondToEmergencyExceptionRequest";
export { getEmergencyExceptionOutcomesForWorker } from "./shifts/getEmergencyExceptionOutcomesForWorker";
export { geocode } from "./location/geocode";
export { createPaymentIntent } from "./payments/createPaymentIntent";
export { createConnectOnboardingLink } from "./payments/createConnectOnboardingLink";
export { getConnectAccountStatus } from "./payments/getConnectAccountStatus";
export { createPayoutRecord } from "./payments/createPayoutRecord";
export { markPayoutPaid } from "./payments/markPayoutPaid";
export { issuePayoutToWorker } from "./payments/issuePayoutToWorker";
export { getPayoutsForWorker } from "./payments/getPayoutsForWorker";
export { getCalendarShifts } from "./shifts/getCalendarShifts";
export { googleAuthStart } from "./google/googleAuthStart";
export { googleOAuthCallback } from "./google/googleOAuthCallback";
export { rateWorkerForShift } from "./ratings/rateWorkerForShift";
export { getRatingsForShifts } from "./ratings/getRatingsForShifts";
export { getMyCompletedShifts } from "./shifts/getMyCompletedShifts";
export { getMyNoShowCount30d } from "./shifts/getMyNoShowCount30d";
export { getShiftsByIds } from "./shifts/getShiftsByIds";
export { rateBusinessForShift } from "./ratings/rateBusinessForShift";
export { getBusinessRatingsForShifts } from "./ratings/getBusinessRatingsForShifts";
<<<<<<< HEAD
export { getBusinessRatingsForBusiness } from "./ratings/getBusinessRatingsForBusiness";
export { getWorkerRatingsForWorker } from "./ratings/getWorkerRatingsForWorker";
export { getShiftDetails } from "./shifts/getShiftDetails";
export { getShiftPaymentClientSecret } from "./shifts/getShiftPaymentClientSecret";
export { expirePostedShifts } from "./shifts/expirePostedShifts";
export { autoCompleteStaleAssignedShifts } from "./shifts/autoCompleteStaleAssignedShifts";
=======
export { processWorkerCv } from "./workers/processWorkerCv";
>>>>>>> feature/read-cv
