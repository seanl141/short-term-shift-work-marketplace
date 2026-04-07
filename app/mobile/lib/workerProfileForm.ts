import {
  dedupeWorkerSkills,
  type UserProfile,
  type WorkerCvParsingStatus,
} from "@/lib/shared";

export interface WorkerCvFormState {
  cvFileName: string | null;
  cvContentType: string | null;
  cvSizeBytes: number | null;
  cvPath: string | null;
  cvUrl: string | null;
  cvUploadedAt: string | null;
  cvProcessedAt: string | null;
  cvParsingStatus: WorkerCvParsingStatus | null;
  cvParsingError: string | null;
  cvStatusMessage: string | null;
}

export const emptyWorkerCvState: WorkerCvFormState = {
  cvFileName: null,
  cvContentType: null,
  cvSizeBytes: null,
  cvPath: null,
  cvUrl: null,
  cvUploadedAt: null,
  cvProcessedAt: null,
  cvParsingStatus: null,
  cvParsingError: null,
  cvStatusMessage: null,
};

export const workerCvStateFromProfile = (
  profile: UserProfile | null,
): WorkerCvFormState => {
  if (!profile?.cvPath) {
    return emptyWorkerCvState;
  }

  const status = profile.cvParsingStatus ?? "uploaded";
  const parsedSkills = dedupeWorkerSkills(profile.parsedSkills ?? []);

  return {
    cvFileName: profile.cvFileName ?? null,
    cvContentType: profile.cvContentType ?? null,
    cvSizeBytes:
      typeof profile.cvSizeBytes === "number" ? profile.cvSizeBytes : null,
    cvPath: profile.cvPath ?? null,
    cvUrl: profile.cvUrl ?? null,
    cvUploadedAt: profile.cvUploadedAt ?? null,
    cvProcessedAt: profile.cvProcessedAt ?? null,
    cvParsingStatus: status,
    cvParsingError: profile.cvParsingError ?? null,
    cvStatusMessage:
      status === "completed"
        ? parsedSkills.length > 0
          ? "Detected skills are already selected below. Adjust anything before saving."
          : "Your CV was parsed, but we did not confidently detect any skills. You can still add them manually below."
        : status === "unsupported"
          ? "Your CV was uploaded successfully. Automatic skill extraction currently works best for PDFs."
          : profile.cvParsingError ?? null,
  };
};

export const errorMessageFor = (error: unknown, fallback: string) => {
  if (
    error &&
    typeof error === "object" &&
    "message" in error &&
    typeof error.message === "string"
  ) {
    return error.message;
  }

  return fallback;
};
