import { httpsCallable } from "firebase/functions";
import type { WorkerCvParsingStatus } from "@/lib/shared";
import { functions } from "../lib/firebase";

export interface ProcessWorkerCvInput {
  cvPath: string;
  cvFileName: string;
  cvContentType: string;
  cvSizeBytes: number;
  cvUrl: string;
}

export interface ProcessWorkerCvResult {
  parsedSkills: string[];
  cvPath: string;
  cvFileName: string;
  cvContentType: string;
  cvSizeBytes: number;
  cvUrl: string;
  cvUploadedAt: string;
  cvProcessedAt: string | null;
  cvParsingStatus: WorkerCvParsingStatus;
  cvParsingError: string | null;
  message: string | null;
}

export async function processWorkerCv(payload: ProcessWorkerCvInput) {
  console.log("[workerCv] calling processWorkerCv", {
    cvPath: payload.cvPath,
    cvUrl: payload.cvUrl,
    cvFileName: payload.cvFileName,
    cvContentType: payload.cvContentType,
    cvSizeBytes: payload.cvSizeBytes,
  });

  const fn = httpsCallable<ProcessWorkerCvInput, ProcessWorkerCvResult>(
    functions,
    "processWorkerCv",
  );

  try {
    const res = await fn(payload);

    console.log("[workerCv] processWorkerCv succeeded", {
      cvPath: res.data.cvPath,
      cvUrl: res.data.cvUrl,
      cvFileName: res.data.cvFileName,
      cvParsingStatus: res.data.cvParsingStatus,
      cvParsingError: res.data.cvParsingError,
      parsedSkillsCount: res.data.parsedSkills.length,
      message: res.data.message,
    });

    return res.data;
  } catch (error) {
    console.error("[workerCv] processWorkerCv failed", {
      cvPath: payload.cvPath,
      cvUrl: payload.cvUrl,
      cvFileName: payload.cvFileName,
      error,
    });
    throw error;
  }
}
