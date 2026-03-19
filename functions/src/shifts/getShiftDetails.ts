import { HttpsError, onCall } from "firebase-functions/v2/https";
import { getFirestore } from "firebase-admin/firestore";
import type { Shift, UserProfile } from "@shiftmarketplace/shared";
import { geocodeAddress } from "../location/index";

/**
 * Builds a Nominatim-compliant User-Agent string.
 * Required by the Nominatim usage policy.
 */
const buildUserAgent = (): string => {
  const explicit = process.env.NOMINATIM_USER_AGENT?.trim();
  if (explicit) return explicit;

  const email = process.env.NOMINATIM_EMAIL?.trim();
  if (!email) return "";

  return `short-term-shift-work-marketplace (${email})`;
};

export const getShiftDetails = onCall(async (request) => {
  if (!request.auth) {
    throw new HttpsError("unauthenticated", "User must be logged in.");
  }

  const { shiftId } = request.data ?? {};

  if (!shiftId || typeof shiftId !== "string") {
    throw new HttpsError("invalid-argument", "shiftId is required.");
  }

  const db = getFirestore();

  // 1. Fetch the shift document
  const shiftDoc = await db.collection("shifts").doc(shiftId).get();

  if (!shiftDoc.exists) {
    throw new HttpsError("not-found", "Shift not found.");
  }

  const shift = shiftDoc.data() as Shift;

  // 2. Fetch the business profile for extra details
  let businessName = shift.businessName ?? "Unknown business";
  let businessDescription: string | null = null;
  let businessAddress: string | null = null;
  let businessLat: number | null = null;
  let businessLng: number | null = null;

  try {
    const businessDoc = await db
      .collection("users")
      .doc(shift.businessId)
      .get();

    if (businessDoc.exists) {
      const profile = businessDoc.data() as Partial<UserProfile>;

      businessName =
        profile.businessName?.trim() ||
        profile.fullName?.trim() ||
        businessName;

      businessDescription = profile.businessDescription?.trim() || null;
      businessAddress = profile.businessAddress?.trim() || null;

      // Use stored coordinates from profile if available
      if (profile.location?.latitude && profile.location?.longitude) {
        businessLat = profile.location.latitude;
        businessLng = profile.location.longitude;
      }
    }
  } catch (err) {
    // Non-critical — we still return the shift data
    console.warn("Failed to fetch business profile:", err);
  }

  // 3. Geocode the address if we don't have coordinates yet
  if (businessLat === null || businessLng === null) {
    const addressToGeocode = businessAddress || shift.location;

    if (addressToGeocode) {
      const userAgent = buildUserAgent();

      if (userAgent) {
        try {
          const coords = await geocodeAddress(addressToGeocode, userAgent);
          businessLat = coords.lat;
          businessLng = coords.lng;
        } catch (err) {
          // Geocoding is best-effort — the frontend handles null coords gracefully
          console.warn("Geocoding failed for address:", addressToGeocode, err);
        }
      } else {
        console.warn(
          "Nominatim User-Agent not configured — skipping geocoding.",
        );
      }
    }
  }

  // 4. Return enriched shift details
  return {
    shift,
    business: {
      name: businessName,
      description: businessDescription,
      address: businessAddress,
      location:
        businessLat !== null && businessLng !== null
          ? { latitude: businessLat, longitude: businessLng }
          : null,
    },
  };
});
