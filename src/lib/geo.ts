import { DEFAULT_BOUNDS } from "./constants";
import type { LatLng, ReportCategory } from "./types";

/**
 * Always produces a valid RFC4122 v4 UUID using crypto.randomUUID().
 * Used so reports.id matches the UUID column and report-images storage path.
 */
export function generateUuid(): string {
  if (typeof crypto !== "undefined" && typeof crypto.randomUUID === "function") {
    return crypto.randomUUID();
  }
  if (typeof crypto !== "undefined" && typeof crypto.getRandomValues === "function") {
    const bytes = new Uint8Array(16);
    crypto.getRandomValues(bytes);
    bytes[6] = (bytes[6]! & 0x0f) | 0x40;
    bytes[8] = (bytes[8]! & 0x3f) | 0x80;
    const hex = Array.from(bytes, (b) => b.toString(16).padStart(2, "0")).join("");
    return `${hex.slice(0, 8)}-${hex.slice(8, 12)}-${hex.slice(12, 16)}-${hex.slice(16, 20)}-${hex.slice(20)}`;
  }
  return "xxxxxxxx-xxxx-4xxx-yxxx-xxxxxxxxxxxx".replace(/[xy]/g, (c) => {
    const r = Math.floor(Math.random() * 16);
    const v = c === "x" ? r : (r & 0x3) | 0x8;
    return v.toString(16);
  });
}

/**
 * Strict allowlisted insert payload for reports — never sends sensitive
 * trigger-managed columns (status, confirmations_count, proof_image_url, is_hidden).
 */
export function buildReportInsertPayload(input: {
  id: string;
  user_id: string;
  title: string;
  description: string;
  category: ReportCategory;
  latitude: number;
  longitude: number;
  address_hint: string;
  image_url: string;
}) {
  return {
    id: input.id,
    user_id: input.user_id,
    title: input.title,
    description: input.description,
    category: input.category,
    latitude: input.latitude,
    longitude: input.longitude,
    address_hint: input.address_hint,
    image_url: input.image_url,
  };
}

/**
 * Strict allowlisted update payload for report owners — ONLY permitted columns
 * under column-level REVOKE/GRANT policies.
 */
export function buildOwnerReportUpdatePayload(
  patch: {
    title?: string;
    description?: string;
    category?: ReportCategory;
    address_hint?: string;
  },
  updatedAt = new Date().toISOString(),
) {
  const payload: {
    title?: string;
    description?: string;
    category?: ReportCategory;
    address_hint?: string;
    updated_at: string;
  } = { updated_at: updatedAt };

  if (patch.title !== undefined) payload.title = patch.title;
  if (patch.description !== undefined) payload.description = patch.description;
  if (patch.category !== undefined) payload.category = patch.category;
  if (patch.address_hint !== undefined) payload.address_hint = patch.address_hint;
  return payload;
}

/**
 * Strict allowlisted update payload for profiles — ONLY full_name, avatar_url, updated_at.
 * Never touches points or role.
 */
export function buildProfileUpdatePayload(
  patch: { full_name?: string; avatar_url?: string | null },
  updatedAt = new Date().toISOString(),
) {
  const payload: {
    full_name?: string;
    avatar_url?: string | null;
    updated_at: string;
  } = { updated_at: updatedAt };

  if (patch.full_name !== undefined) payload.full_name = patch.full_name;
  if (patch.avatar_url !== undefined) payload.avatar_url = patch.avatar_url;
  return payload;
}

export function haversineMeters(a: LatLng | null | undefined, b: LatLng | null | undefined): number {
  if (!a || !b) return Infinity;
  const R = 6371000;
  const toRad = (deg: number) => (deg * Math.PI) / 180;
  const dLat = toRad(b.lat - a.lat);
  const dLng = toRad(b.lng - a.lng);
  const lat1 = toRad(a.lat);
  const lat2 = toRad(b.lat);
  const h =
    Math.sin(dLat / 2) ** 2 + Math.cos(lat1) * Math.cos(lat2) * Math.sin(dLng / 2) ** 2;
  return 2 * R * Math.asin(Math.sqrt(h));
}

export function isInBounds(
  lat: number,
  lng: number,
  bounds: { minLat: number; maxLat: number; minLng: number; maxLng: number } = DEFAULT_BOUNDS,
): boolean {
  return (
    lat >= bounds.minLat &&
    lat <= bounds.maxLat &&
    lng >= bounds.minLng &&
    lng <= bounds.maxLng
  );
}

export function formatCoords(lat: number, lng: number, digits = 4): string {
  if (!Number.isFinite(lat) || !Number.isFinite(lng)) return "";
  return `${lat.toFixed(digits)}, ${lng.toFixed(digits)}`;
}

export function formatDistance(meters: number | null | undefined): string {
  if (meters == null || Number.isNaN(meters)) return "";
  if (meters < 1000) return `${Math.round(meters)} m`;
  return `${(meters / 1000).toFixed(1)} km`;
}