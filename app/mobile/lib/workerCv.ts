import * as DocumentPicker from "expo-document-picker";
import type { FirebaseError } from "firebase/app";
import { getDownloadURL, ref, uploadBytes } from "firebase/storage";
import { storage } from "./firebase";

export const MAX_WORKER_CV_SIZE_BYTES = 8 * 1024 * 1024;

const ALLOWED_WORKER_CV_MIME_TYPES = new Set([
  "application/pdf",
  "image/jpeg",
  "image/jpg",
  "image/png",
  "image/webp",
  "image/heic",
  "image/heif",
]);

const ALLOWED_WORKER_CV_EXTENSIONS = new Set([
  "pdf",
  "jpg",
  "jpeg",
  "png",
  "webp",
  "heic",
  "heif",
]);

export interface SelectedWorkerCvFile {
  uri: string;
  fileName: string;
  contentType: string;
  sizeBytes: number;
}

export interface UploadedWorkerCv {
  cvPath: string;
  cvUrl: string;
  cvFileName: string;
  cvContentType: string;
  cvSizeBytes: number;
  cvUploadedAt: string;
}

const logWorkerCv = (message: string, payload?: Record<string, unknown>) => {
  if (payload) {
    console.log(`[workerCv] ${message}`, payload);
    return;
  }

  console.log(`[workerCv] ${message}`);
};

const extensionFor = (fileName: string) => {
  const parts = fileName.split(".");
  return parts.length > 1 ? parts[parts.length - 1]?.toLowerCase() ?? "" : "";
};

const inferredContentTypeFor = (
  fileName: string,
  mimeType?: string | null,
) => {
  const normalizedMimeType = mimeType?.trim().toLowerCase() ?? "";
  if (ALLOWED_WORKER_CV_MIME_TYPES.has(normalizedMimeType)) {
    return normalizedMimeType === "image/jpg" ? "image/jpeg" : normalizedMimeType;
  }

  const extension = extensionFor(fileName);
  switch (extension) {
    case "pdf":
      return "application/pdf";
    case "jpg":
    case "jpeg":
      return "image/jpeg";
    case "png":
      return "image/png";
    case "webp":
      return "image/webp";
    case "heic":
      return "image/heic";
    case "heif":
      return "image/heif";
    default:
      return "";
  }
};

export const formatFileSize = (sizeBytes?: number | null) => {
  if (!sizeBytes || sizeBytes <= 0) {
    return "";
  }

  if (sizeBytes < 1024 * 1024) {
    return `${Math.max(1, Math.round(sizeBytes / 1024))} KB`;
  }

  return `${(sizeBytes / (1024 * 1024)).toFixed(1)} MB`;
};

const extensionForContentType = (contentType: string) => {
  switch (contentType) {
    case "application/pdf":
      return "pdf";
    case "image/jpeg":
      return "jpg";
    case "image/png":
      return "png";
    case "image/webp":
      return "webp";
    case "image/heic":
      return "heic";
    case "image/heif":
      return "heif";
    default:
      return "";
  }
};

export const buildWorkerCvStoragePath = (
  uid: string,
  file: Pick<SelectedWorkerCvFile, "contentType" | "fileName">,
) => {
  const extension =
    extensionForContentType(file.contentType) || extensionFor(file.fileName) || "pdf";

  return `worker-cvs/${uid}/latest-cv.${extension}`;
};

const validateWorkerCvAsset = (asset: DocumentPicker.DocumentPickerAsset) => {
  const fileName = asset.name?.trim() || "worker-cv";
  const contentType = inferredContentTypeFor(fileName, asset.mimeType);
  const extension = extensionFor(fileName);

  if (!contentType || !ALLOWED_WORKER_CV_EXTENSIONS.has(extension)) {
    throw new Error("Please upload a PDF, JPG, PNG, WEBP, HEIC, or HEIF file.");
  }

  if (!asset.uri) {
    throw new Error("Unable to access that file. Please choose it again.");
  }

  if (typeof asset.size !== "number" || Number.isNaN(asset.size)) {
    throw new Error("We could not read the file size. Please choose a different CV file.");
  }

  if (asset.size > MAX_WORKER_CV_SIZE_BYTES) {
    throw new Error("Please choose a CV smaller than 8 MB.");
  }

  return {
    uri: asset.uri,
    fileName,
    contentType,
    sizeBytes: asset.size,
  } satisfies SelectedWorkerCvFile;
};

export const pickWorkerCvFile = async () => {
  const result = await DocumentPicker.getDocumentAsync({
    multiple: false,
    copyToCacheDirectory: true,
    type: ["application/pdf", "image/*"],
  });

  if (result.canceled || result.assets.length === 0) {
    logWorkerCv("selection cancelled");
    return null;
  }

  const selectedFile = validateWorkerCvAsset(result.assets[0]);

  logWorkerCv("file selected", {
    fileUri: selectedFile.uri,
    fileName: selectedFile.fileName,
    mimeType: selectedFile.contentType,
    fileSizeBytes: selectedFile.sizeBytes,
  });

  return selectedFile;
};

export const uploadWorkerCv = async (
  uid: string,
  file: SelectedWorkerCvFile,
) => {
  if (!uid) {
    throw new Error("Missing user id.");
  }

  const cvPath = buildWorkerCvStoragePath(uid, file);
  const storageRef = ref(storage, cvPath);

  logWorkerCv("upload starting", {
    fileUri: file.uri,
    fileName: file.fileName,
    mimeType: file.contentType,
    fileSizeBytes: file.sizeBytes,
    uid,
    storagePath: cvPath,
    storageBucket: storage.app.options.storageBucket ?? null,
  });

  try {
    const response = await fetch(file.uri);

    logWorkerCv("local fetch completed", {
      ok: response.ok,
      status: response.status,
      responseType: response.type,
      responseUrl: response.url,
      responseContentType: response.headers.get("content-type"),
    });

    if (!response.ok) {
      throw new Error(
        `Unable to read the selected CV file. fetch(${file.uri}) returned ${response.status}.`,
      );
    }

    const blob = await response.blob();

    logWorkerCv("blob created", {
      blobType: blob.type || null,
      blobSize:
        "size" in blob && typeof blob.size === "number" ? blob.size : null,
    });

    const snapshot = await uploadBytes(storageRef, blob, {
      contentType: file.contentType,
      customMetadata: {
        originalFileName: file.fileName,
      },
    });

    logWorkerCv("upload completed", {
      bucket: snapshot.metadata.bucket,
      fullPath: snapshot.metadata.fullPath,
      contentType: snapshot.metadata.contentType,
      size: snapshot.metadata.size,
    });

    const cvUrl = await getDownloadURL(storageRef);

    logWorkerCv("download URL created", {
      storagePath: cvPath,
      downloadUrlPreview: cvUrl.slice(0, 120),
    });

    return {
      cvPath,
      cvUrl,
      cvFileName: file.fileName,
      cvContentType: file.contentType,
      cvSizeBytes: file.sizeBytes,
      cvUploadedAt: new Date().toISOString(),
    } satisfies UploadedWorkerCv;
  } catch (error) {
    const firebaseError = error as FirebaseError & {
      customData?: unknown;
      serverResponse?: unknown;
    };

    console.error("[workerCv] upload failed", {
      fileUri: file.uri,
      fileName: file.fileName,
      mimeType: file.contentType,
      fileSizeBytes: file.sizeBytes,
      uid,
      storagePath: cvPath,
      storageBucket: storage.app.options.storageBucket ?? null,
      errorCode: firebaseError?.code ?? null,
      errorMessage: firebaseError?.message ?? String(error),
      customData: firebaseError?.customData ?? null,
      serverResponse: firebaseError?.serverResponse ?? null,
      fullError: firebaseError,
    });

    throw error;
  }
};
