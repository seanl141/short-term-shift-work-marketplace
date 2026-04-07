import { getFirestore } from "firebase-admin/firestore";
import { getStorage } from "firebase-admin/storage";
import { HttpsError, onCall } from "firebase-functions/v2/https";
import type { UserProfile } from "@shiftmarketplace/shared";
import {
  MAX_WORKER_CV_SIZE_BYTES,
  extractLikelySkillsFromText,
  extractWorkerCvText,
  isAllowedWorkerCvContentType,
  normalizeWorkerCvContentType,
} from "./cvParsing";

type ProcessWorkerCvRequest = {
  cvPath?: unknown;
  cvFileName?: unknown;
  cvContentType?: unknown;
  cvSizeBytes?: unknown;
  cvUrl?: unknown;
};

type ProcessWorkerCvResponse = {
  parsedSkills: string[];
  cvPath: string;
  cvFileName: string;
  cvContentType: string;
  cvSizeBytes: number;
  cvUrl: string;
  cvUploadedAt: string;
  cvProcessedAt: string | null;
  cvParsingStatus: UserProfile["cvParsingStatus"];
  cvParsingError: string | null;
  message: string | null;
};

const extractBucketNameFromDownloadUrl = (downloadUrl: string) => {
  try {
    const parsedUrl = new URL(downloadUrl);
    const pathParts = parsedUrl.pathname.split("/").filter(Boolean);
    const bucketIndex = pathParts.findIndex((part) => part === "b");

    if (bucketIndex >= 0 && bucketIndex + 1 < pathParts.length) {
      return decodeURIComponent(pathParts[bucketIndex + 1]);
    }
  } catch (error) {
    console.error("[processWorkerCv] could not parse bucket from cvUrl", {
      downloadUrl,
      error,
    });
  }

  return null;
};

const persistWorkerCvMetadata = async (
  userRef: FirebaseFirestore.DocumentReference,
  label: string,
  payload: Partial<UserProfile>,
) => {
  try {
    await userRef.set(payload, { merge: true });
    console.log("[processWorkerCv] Firestore update succeeded", {
      label,
      storedCvPath: payload.cvPath ?? null,
      storedCvUrl: payload.cvUrl ?? null,
      cvParsingStatus: payload.cvParsingStatus ?? null,
      cvParsingError: payload.cvParsingError ?? null,
      parsedSkillsCount: Array.isArray(payload.parsedSkills)
        ? payload.parsedSkills.length
        : null,
    });
  } catch (error) {
    console.error("[processWorkerCv] Firestore update failed", {
      label,
      storedCvPath: payload.cvPath ?? null,
      storedCvUrl: payload.cvUrl ?? null,
      cvParsingStatus: payload.cvParsingStatus ?? null,
      cvParsingError: payload.cvParsingError ?? null,
      error,
    });
    throw error;
  }
};

const messageForDetectedSkills = (parsedSkills: string[]) => {
  if (parsedSkills.length === 0) {
    return "Your CV was parsed, but we did not confidently detect any skills. You can still add them manually.";
  }

  if (parsedSkills.length === 1) {
    return `We detected 1 likely skill from your CV: ${parsedSkills[0]}.`;
  }

  return `We detected ${parsedSkills.length} likely skills from your CV.`;
};

export const processWorkerCv = onCall(
  async (request): Promise<ProcessWorkerCvResponse> => {
    if (!request.auth) {
      throw new HttpsError("unauthenticated", "User must be logged in.");
    }

    const { cvPath, cvFileName, cvContentType, cvSizeBytes, cvUrl } =
      (request.data ?? {}) as ProcessWorkerCvRequest;

    const storagePathPrefix = `worker-cvs/${request.auth.uid}/`;

    if (
      typeof cvPath !== "string" ||
      !cvPath.trim() ||
      !cvPath.trim().startsWith(storagePathPrefix)
    ) {
      throw new HttpsError("invalid-argument", "Missing or invalid CV path.");
    }

    if (typeof cvFileName !== "string" || !cvFileName.trim()) {
      throw new HttpsError("invalid-argument", "Missing CV file name.");
    }

    if (typeof cvContentType !== "string" || !cvContentType.trim()) {
      throw new HttpsError("invalid-argument", "Missing CV file type.");
    }

    if (
      typeof cvSizeBytes !== "number" ||
      Number.isNaN(cvSizeBytes) ||
      cvSizeBytes <= 0
    ) {
      throw new HttpsError("invalid-argument", "Missing CV file size.");
    }

    if (typeof cvUrl !== "string" || !cvUrl.trim()) {
      throw new HttpsError("invalid-argument", "Missing CV URL.");
    }

    const normalizedContentType = normalizeWorkerCvContentType(cvContentType);
    if (!isAllowedWorkerCvContentType(normalizedContentType)) {
      throw new HttpsError(
        "invalid-argument",
        "Unsupported CV file type. Please upload a PDF or common image format.",
      );
    }

    if (cvSizeBytes > MAX_WORKER_CV_SIZE_BYTES) {
      throw new HttpsError(
        "invalid-argument",
        "Please upload a CV smaller than 8 MB.",
      );
    }

    const uid = request.auth.uid;
    const db = getFirestore();
    const userRef = db.collection("users").doc(uid);
    const userSnapshot = await userRef.get();
    const userProfile = userSnapshot.exists
      ? (userSnapshot.data() as Partial<UserProfile>)
      : null;

    if (userProfile?.role === "business") {
      throw new HttpsError(
        "permission-denied",
        "Business accounts cannot upload worker CVs.",
      );
    }

    const storedCvPath = cvPath.trim();
    const storedCvUrl = cvUrl.trim();
    const cvUploadedAt = new Date().toISOString();
    const bucketNameFromUrl = extractBucketNameFromDownloadUrl(storedCvUrl);
    const storageBucket =
      bucketNameFromUrl != null
        ? getStorage().bucket(bucketNameFromUrl)
        : getStorage().bucket();

    console.log("[processWorkerCv] received parsing request", {
      uid,
      inputCvPath: storedCvPath,
      inputCvUrl: storedCvUrl,
      inputCvFileName: cvFileName.trim(),
      inputCvContentType: normalizedContentType,
      inputCvSizeBytes: cvSizeBytes,
      defaultBucket: getStorage().bucket().name,
      resolvedBucket: storageBucket.name,
    });

    await persistWorkerCvMetadata(userRef, "processing-start", {
      cvFileName: cvFileName.trim(),
      cvContentType: normalizedContentType,
      cvSizeBytes,
      cvPath: storedCvPath,
      cvUrl: storedCvUrl,
      cvUploadedAt,
      cvProcessedAt: null,
      cvParsingStatus: "processing",
      cvParsingError: null,
    } satisfies Partial<UserProfile>);

    console.log("[processWorkerCv] stored CV metadata", {
      uid,
      storedCvPath,
      storedCvUrl,
    });

    const storageFile = storageBucket.file(storedCvPath);

    try {
      const [exists] = await storageFile.exists();
      if (!exists) {
        console.error("[processWorkerCv] storage object not found", {
          uid,
          bucket: storageBucket.name,
          notFoundPath: storedCvPath,
          notFoundUrl: storedCvUrl,
          source: "storageFile.exists() returned false",
        });
        throw new Error("The uploaded CV could not be found in storage.");
      }

      const [metadata] = await storageFile.getMetadata();
      const actualContentType = normalizeWorkerCvContentType(
        metadata.contentType || normalizedContentType,
      );
      const actualSizeBytes = Number(metadata.size ?? cvSizeBytes);

      console.log("[processWorkerCv] storage metadata loaded", {
        uid,
        storedCvPath,
        storedCvUrl,
        storageBucket: storageBucket.name,
        metadataName: metadata.name,
        metadataBucket: metadata.bucket,
        metadataContentType: metadata.contentType,
        metadataSize: metadata.size,
      });

      if (!isAllowedWorkerCvContentType(actualContentType)) {
        throw new Error(
          "Unsupported CV file type. Please upload a PDF or common image format.",
        );
      }

      if (actualSizeBytes > MAX_WORKER_CV_SIZE_BYTES) {
        throw new Error("Please upload a CV smaller than 8 MB.");
      }

      const [fileBuffer] = await storageFile.download();
      const extracted = await extractWorkerCvText(
        fileBuffer,
        actualContentType,
      );
      const parsedSkills = extractLikelySkillsFromText(extracted.text);
      const cvProcessedAt = new Date().toISOString();
      const cvParsingStatus = extracted.status;
      const message =
        extracted.message ?? messageForDetectedSkills(parsedSkills);

      await persistWorkerCvMetadata(userRef, "processing-success", {
        cvFileName: cvFileName.trim(),
        cvContentType: actualContentType,
        cvSizeBytes: actualSizeBytes,
        cvPath: storedCvPath,
        cvUrl: storedCvUrl,
        cvUploadedAt,
        cvProcessedAt,
        cvParsingStatus,
        cvParsingError: null,
        parsedSkills,
      } satisfies Partial<UserProfile>);

      return {
        parsedSkills,
        cvPath: storedCvPath,
        cvFileName: cvFileName.trim(),
        cvContentType: actualContentType,
        cvSizeBytes: actualSizeBytes,
        cvUrl: storedCvUrl,
        cvUploadedAt,
        cvProcessedAt,
        cvParsingStatus,
        cvParsingError: null,
        message,
      };
    } catch (error) {
      const message =
        error instanceof Error
          ? error.message
          : "We saved your CV, but could not parse it right now.";
      const cvProcessedAt = new Date().toISOString();

      console.error("[processWorkerCv] parsing failed", {
        uid,
        storedCvPath,
        storedCvUrl,
        storageBucket: storageBucket.name,
        message,
        error,
      });

      await persistWorkerCvMetadata(userRef, "processing-failed", {
        cvFileName: cvFileName.trim(),
        cvContentType: normalizedContentType,
        cvSizeBytes,
        cvPath: storedCvPath,
        cvUrl: storedCvUrl,
        cvUploadedAt,
        cvProcessedAt,
        cvParsingStatus: "failed",
        cvParsingError: message,
        parsedSkills: [],
      } satisfies Partial<UserProfile>);

      return {
        parsedSkills: [],
        cvPath: storedCvPath,
        cvFileName: cvFileName.trim(),
        cvContentType: normalizedContentType,
        cvSizeBytes,
        cvUrl: storedCvUrl,
        cvUploadedAt,
        cvProcessedAt,
        cvParsingStatus: "failed",
        cvParsingError: message,
        message,
      };
    }
  },
);
