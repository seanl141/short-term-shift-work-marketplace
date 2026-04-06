/**
 * Canonical latitude/longitude representation used across the project.
 * Units:
 *  - latitude  ∈ [-90, 90]
 *  - longitude ∈ [-180, 180]
 */
export type LatLng = { lat: number; lng: number };

/** Mean Earth radius in kilometres (WGS84 approximation). */
const EARTH_RADIUS_KM = 6371;

/** Maximum time allowed for external geocoding requests. */
const DEFAULT_TIMEOUT_MS = 10000;

/** Converts degrees to radians. */
const toRadians = (degrees: number): number => (degrees * Math.PI) / 180;

/**
 * Computes the great-circle distance between two geographic coordinates.
 *
 * Uses the Haversine formula, which is accurate for short and long distances
 * and does not require any external dependencies.
 *
 * @param a First coordinate
 * @param b Second coordinate
 * @return Distance in kilometres
 */
export const haversineKm = (a: LatLng, b: LatLng): number => {
  const lat1 = toRadians(a.lat);
  const lat2 = toRadians(b.lat);
  const dLat = lat2 - lat1;
  const dLng = toRadians(b.lng - a.lng);

  const sinLat = Math.sin(dLat / 2);
  const sinLng = Math.sin(dLng / 2);

  const h =
    sinLat * sinLat +
    Math.cos(lat1) * Math.cos(lat2) * sinLng * sinLng;

  return 2 * EARTH_RADIUS_KM * Math.asin(Math.sqrt(h));
};

/**
 * Minimal subset of fields returned by the Nominatim search API.
 * Latitude and longitude are provided as strings and must be parsed.
 */
type NominatimSearchResult = { lat: string; lon: string };

/**
 * Geocodes a human-readable address into geographic coordinates using
 * the OpenStreetMap Nominatim search endpoint.
 *
 * Notes:
 * - Requires a valid, identifying User-Agent per Nominatim usage policy.
 * - Uses native fetch (Node 18+) with AbortController for timeout handling.
 * - Returns only the first match to keep behaviour deterministic.
 *
 * @param address   Free-text address or postcode
 * @param userAgent Identifying User-Agent string for Nominatim requests
 * @return Parsed latitude/longitude pair
 * @throws Error if input is invalid, request fails, or coordinates are malformed
 */
export const geocodeAddress = async (
  address: string,
  userAgent: string,
): Promise<LatLng> => {
  if (!address?.trim()) {
    throw new Error("Address is required for geocoding.");
  }

  if (!userAgent?.trim()) {
    throw new Error("Nominatim User-Agent is required for geocoding.");
  }

  // Construct query parameters according to Nominatim API spec
  const params = new URLSearchParams({
    q: address.trim(),
    format: "jsonv2",
    limit: "1",
  });

  // Enforce an upper bound on request duration
  const controller = new AbortController();
  const timeout = setTimeout(() => controller.abort(), DEFAULT_TIMEOUT_MS);

  try {
    const res = await fetch(
      `https://nominatim.openstreetmap.org/search?${params.toString()}`,
      {
        method: "GET",
        signal: controller.signal,
        headers: { "User-Agent": userAgent },
      },
    );

    if (!res.ok) {
      throw new Error(`Geocoding failed with HTTP ${res.status}.`);
    }

    const data = (await res.json()) as NominatimSearchResult[];
    const first = data[0];

    if (!first) {
      throw new Error("Geocoding returned no results.");
    }

    // Parse and validate numeric coordinates
    const lat = Number(first.lat);
    const lng = Number(first.lon);

    if (!Number.isFinite(lat) || !Number.isFinite(lng)) {
      throw new Error("Geocoding returned invalid coordinates.");
    }

    return { lat, lng };
  } finally {
    // Ensure timer is cleared even if request errors or times out
    clearTimeout(timeout);
  }
};

