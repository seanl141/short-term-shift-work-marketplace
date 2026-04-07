import {
  WORKER_SKILL_CATALOG,
  WORKER_SKILL_KEYWORDS,
  dedupeWorkerSkills,
} from "@shiftmarketplace/shared";

type PdfParseResult = {
  text?: string;
};

// const pdfParse = require("pdf-parse") as (
//   dataBuffer: Buffer,
// ) => Promise<PdfParseResult>;

// This handles the way pdf-parse exports itself in most Node environments
const pdfParseImport = require("pdf-parse");
const pdfParse = (pdfParseImport.default || pdfParseImport) as (
  dataBuffer: Buffer,
) => Promise<PdfParseResult>;

export const MAX_WORKER_CV_SIZE_BYTES = 8 * 1024 * 1024;

const ALLOWED_WORKER_CV_CONTENT_TYPES = new Set([
  "application/pdf",
  "image/jpeg",
  "image/png",
  "image/webp",
  "image/heic",
  "image/heif",
]);

export const buildWorkerCvStoragePath = (uid: string, extension = "pdf") =>
  `worker-cvs/${uid}/latest-cv.${extension}`;

export const normalizeWorkerCvContentType = (contentType?: string | null) =>
  contentType?.trim().toLowerCase() ?? "";

export const isAllowedWorkerCvContentType = (contentType?: string | null) =>
  ALLOWED_WORKER_CV_CONTENT_TYPES.has(
    normalizeWorkerCvContentType(contentType),
  );

const escapeRegExp = (value: string) =>
  value.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");

const keywordPatternFor = (keyword: string) => {
  const normalizedKeyword = keyword
    .trim()
    .toLowerCase()
    .replace(/&/g, " and ")
    .replace(/[^a-z0-9]+/g, " ")
    .replace(/\s+/g, " ")
    .trim();

  if (!normalizedKeyword) {
    return null;
  }

  const parts = normalizedKeyword.split(" ").filter(Boolean);
  const finalIndex = parts.length - 1;

  if (
    finalIndex >= 0 &&
    /^[a-z]{4,}$/.test(parts[finalIndex]) &&
    !parts[finalIndex].endsWith("s")
  ) {
    parts[finalIndex] = `${parts[finalIndex]}(?:s|es)?`;
  } else if (finalIndex >= 0) {
    parts[finalIndex] = escapeRegExp(parts[finalIndex]);
  }

  const regexParts = parts.map((part, index) =>
    index === finalIndex ? part : escapeRegExp(part),
  );

  return new RegExp(`\\b${regexParts.join("\\s+")}\\b`, "i");
};

export const extractLikelySkillsFromText = (text: string) => {
  const normalizedText = text
    .toLowerCase()
    .replace(/&/g, " and ")
    .replace(/[^a-z0-9]+/g, " ")
    .replace(/\s+/g, " ")
    .trim();

  if (!normalizedText) {
    return [];
  }

  const matches: string[] = [];

  for (const skill of WORKER_SKILL_CATALOG) {
    const keywords = WORKER_SKILL_KEYWORDS[skill] ?? [];
    const found = keywords.some((keyword) => {
      const pattern = keywordPatternFor(keyword);
      return pattern ? pattern.test(normalizedText) : false;
    });

    if (found) {
      matches.push(skill);
    }
  }

  return dedupeWorkerSkills(matches);
};

export const extractWorkerCvText = async (
  fileBuffer: Buffer,
  contentType: string,
) => {
  const normalizedContentType = normalizeWorkerCvContentType(contentType);

  if (normalizedContentType === "application/pdf") {
    const parsed = await pdfParse(fileBuffer);
    return {
      status: "completed" as const,
      text: parsed.text?.trim() ?? "",
      message: null,
    };
  }

  if (normalizedContentType.startsWith("image/")) {
    return {
      status: "unsupported" as const,
      text: "",
      message:
        "Your CV was uploaded successfully. Automatic skill extraction currently works best for PDFs.",
    };
  }

  throw new Error(
    "Unsupported CV file type. Please upload a PDF or common image format.",
  );
};
