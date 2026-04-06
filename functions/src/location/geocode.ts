// HTTP-triggered Firebase Function for address → coordinate geocoding
// Uses OpenStreetMap Nominatim and enforces a valid User-Agent per usage policy

import { onRequest } from "firebase-functions/v2/https";
import type { Response } from "express";
import { geocodeAddress } from "./index"; // Import from reusable location module

/**
 * Builds a compliant Nominatim User-Agent.
 * Priority:
 *  1. Explicit NOMINATIM_USER_AGENT
 *  2. Derived from NOMINATIM_EMAIL
 * Returns empty string if neither is configured.
 */
const buildUserAgent = (): string => {
  const explicit = process.env.NOMINATIM_USER_AGENT?.trim();
  if (explicit) return explicit;

  const email = process.env.NOMINATIM_EMAIL?.trim();
  if (!email) return "";

  return `short-term-shift-work-marketplace (${email})`;
};

/**
 * Centralised JSON error response helper.
 * Keeps response format consistent across early returns.
 */
const sendError = (res: Response, status: number, message: string): void => {
  res.status(status).json({ error: message });
};

/**
 * POST /geocode
 * Body: { address: string }
 *
 * Minimal HTTP endpoint demonstrating geocoding configuration.
 * This function intentionally performs no persistence or business logic.
 */
export const geocode = onRequest(async (req, res) => {
  // Enforce HTTP method
  if (req.method !== "POST") {
    res.set("Allow", "POST");
    sendError(res, 405, "Use POST with JSON { address: string }.");
    return;
  }

  // Extract address from either parsed JSON or raw string body
  let address: string | undefined;
  if (typeof req.body === "string") {
    try {
      const parsed = JSON.parse(req.body) as { address?: unknown };
      if (typeof parsed.address === "string") address = parsed.address;
    } catch {
      sendError(res, 400, "Invalid JSON body.");
      return;
    }
  } else if (req.body && typeof req.body === "object") {
    const body = req.body as { address?: unknown };
    if (typeof body.address === "string") address = body.address;
  }

  // Validate input
  if (!address?.trim()) {
    sendError(res, 400, "Address is required.");
    return;
  }

  // Resolve Nominatim User-Agent (required by usage policy)
  const userAgent = buildUserAgent();
  if (!userAgent) {
    sendError(res, 500, "Nominatim User-Agent is not configured.");
    return;
  }

  try {
    // Delegate actual geocoding to reusable location module
    const { lat, lng } = await geocodeAddress(address, userAgent);
    res.status(200).json({ lat, lng });
    return;
  } catch (err) {
    // Distinguish timeouts from upstream failures
    const message = err instanceof Error ? err.message : "Geocoding failed.";
    const status =
      err instanceof Error && err.name === "AbortError" ? 504 : 502;
    sendError(res, status, message);
    return;
  }
});
