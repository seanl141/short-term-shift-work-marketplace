import { dedupeWorkerSkills } from "@/lib/shared";
import { processWorkerCv } from "../api/workerProfile";
import { pickWorkerCvFile, uploadWorkerCv } from "./workerCv";
import type { WorkerCvFormState } from "./workerProfileForm";

export interface ProcessedWorkerCvResult {
  cvState: WorkerCvFormState;
  parsedSkills: string[];
}

export async function uploadAndProcessWorkerCv(
  uid: string,
  onStateChange?: (state: Partial<WorkerCvFormState>) => void,
) {
  const file = await pickWorkerCvFile();
  if (!file) {
    return null;
  }

  onStateChange?.({
    cvParsingStatus: "uploaded",
    cvParsingError: null,
    cvStatusMessage: "Uploading your CV and preparing skill suggestions...",
  });

  const uploadedCv = await uploadWorkerCv(uid, file);

  console.log("[workerCv] upload metadata prepared for parsing", {
    storedCvPath: uploadedCv.cvPath,
    storedCvUrl: uploadedCv.cvUrl,
    storedCvFileName: uploadedCv.cvFileName,
  });

  onStateChange?.({
    ...uploadedCv,
    cvParsingStatus: "processing",
    cvParsingError: null,
    cvStatusMessage: "Parsing your CV for likely skills...",
  });

  const parsedCv = await processWorkerCv({
    cvPath: uploadedCv.cvPath,
    cvFileName: uploadedCv.cvFileName,
    cvContentType: uploadedCv.cvContentType,
    cvSizeBytes: uploadedCv.cvSizeBytes,
    cvUrl: uploadedCv.cvUrl,
  });

  console.log("[workerCv] parsing result received in app", {
    returnedCvPath: parsedCv.cvPath,
    returnedCvUrl: parsedCv.cvUrl,
    returnedCvFileName: parsedCv.cvFileName,
    returnedParsingStatus: parsedCv.cvParsingStatus,
    returnedParsingError: parsedCv.cvParsingError,
    returnedParsedSkills: parsedCv.parsedSkills,
  });

  return {
    cvState: {
      cvFileName: parsedCv.cvFileName,
      cvContentType: parsedCv.cvContentType,
      cvSizeBytes: parsedCv.cvSizeBytes,
      cvPath: parsedCv.cvPath,
      cvUrl: parsedCv.cvUrl,
      cvUploadedAt: parsedCv.cvUploadedAt,
      cvProcessedAt: parsedCv.cvProcessedAt,
      cvParsingStatus: parsedCv.cvParsingStatus,
      cvParsingError: parsedCv.cvParsingError,
      cvStatusMessage: parsedCv.message,
    },
    parsedSkills: dedupeWorkerSkills(parsedCv.parsedSkills),
  } satisfies ProcessedWorkerCvResult;
}
