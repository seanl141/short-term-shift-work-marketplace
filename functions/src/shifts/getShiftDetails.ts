// Callable Cloud Function that returns enriched shift details
// including business info and geocoded coordinates for the map.
// Uses Google Geocoding API for accurate address resolution.

import { HttpsError, onCall } from "firebase-functions/v2/https";
import { getFirestore } from "firebase-admin/firestore";
import type { Shift, UserProfile } from "@shiftmarketplace/shared";

/**
 * Geocodes an address using the Google Geocoding API.
 * Returns lat/lng or null if geocoding fails.
 */
const googleGeocode = async (
  address: string,
): Promise<{ latitude: number; longitude: number } | null> => {
  const apiKey = process.env.GOOGLE_GEOCODING_API_KEY;

  if (!apiKey) {
    console.warn(
      "GOOGLE_GEOCODING_API_KEY not configured — skipping geocoding.",
    );
    return null;
  }

  const params = new URLSearchParams({
    address: address,
    key: apiKey,
    // Bias results towards Ireland for better Eircode/Irish address accuracy
    region: "ie",
  });

  try {
    const res = await fetch(
      `https://maps.googleapis.com/maps/api/geocode/json?${params.toString()}`,
    );

    if (!res.ok) {
      console.warn(`Google Geocoding HTTP error: ${res.status}`);
      return null;
    }

    const data = (await res.json()) as {
      status: string;
      results: Array<{
        geometry: {
          location: { lat: number; lng: number };
        };
      }>;
    };

    if (data.status !== "OK" || !data.results[0]) {
      console.warn(`Google Geocoding status: ${data.status}`);
      return null;
    }

    const { lat, lng } = data.results[0].geometry.location;
    return { latitude: lat, longitude: lng };
  } catch (err) {
    console.warn("Google Geocoding error:", err);
    return null;
  }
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

  console.log("GEOCODE DEBUG:", {
    apiKeyExists: !!process.env.GOOGLE_GEOCODING_API_KEY,
    apiKeyLength: process.env.GOOGLE_GEOCODING_API_KEY?.length ?? 0,
    addressToGeocode: shift.location || businessAddress,
  });

  // 3. Geocode if we don't have coordinates yet
  //    Priority: shift.location first, then businessAddress as fallback
  if (businessLat === null || businessLng === null) {
    const addressToGeocode = shift.location || businessAddress;

    if (addressToGeocode) {
      const coords = await googleGeocode(addressToGeocode);

      if (coords) {
        businessLat = coords.latitude;
        businessLng = coords.longitude;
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
