import { describe, expect, it } from "vitest";
import {
  buildOwnerReportUpdatePayload,
  buildProfileUpdatePayload,
  buildReportInsertPayload,
  generateUuid,
  haversineMeters,
  isInBounds,
} from "@/lib/geo";
import { DUPLICATE_RADIUS_M, MAP_CENTER } from "@/lib/constants";

const UUID_V4_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;

describe("TerraPin domain & security rules", () => {
  it("generates valid RFC4122 UUIDs for report IDs and storage paths", () => {
    const id1 = generateUuid();
    const id2 = generateUuid();
    expect(id1).toMatch(UUID_V4_RE);
    expect(id2).toMatch(UUID_V4_RE);
    expect(id1).not.toBe(id2);
  });

  it("excludes sensitive trigger-owned columns from report inserts", () => {
    const payload = buildReportInsertPayload({
      id: generateUuid(),
      user_id: generateUuid(),
      title: "Selokan tersumbat",
      description: "Air meluap saat hujan",
      category: "drainase_banjir",
      latitude: -3.2194,
      longitude: 104.6468,
      address_hint: "Gerbang Timbangan",
      image_url: "https://example.supabase.co/storage/v1/object/public/report-images/u/r/1.jpg",
    });

    expect(Object.keys(payload).sort()).toEqual([
      "address_hint",
      "category",
      "description",
      "id",
      "image_url",
      "latitude",
      "longitude",
      "title",
      "user_id",
    ]);
    expect("status" in payload).toBe(false);
    expect("confirmations_count" in payload).toBe(false);
    expect("proof_image_url" in payload).toBe(false);
    expect("is_hidden" in payload).toBe(false);
  });

  it("restricts owner report updates strictly to allowed columns", () => {
    const payload = buildOwnerReportUpdatePayload(
      {
        title: "Judul baru",
        description: "Deskripsi baru",
        category: "sampah",
        address_hint: "Belakang Kantin",
      },
      "2026-12-07T02:00:00.000Z",
    );

    expect(Object.keys(payload).sort()).toEqual([
      "address_hint",
      "category",
      "description",
      "title",
      "updated_at",
    ]);
    expect("status" in payload).toBe(false);
    expect("confirmations_count" in payload).toBe(false);
    expect("proof_image_url" in payload).toBe(false);
    expect("is_hidden" in payload).toBe(false);
  });

  it("restricts profile updates strictly to full_name, avatar_url, and updated_at", () => {
    const payload = buildProfileUpdatePayload(
      { full_name: "Alya Nabila", avatar_url: null },
      "2026-12-07T02:00:00.000Z",
    );

    expect(Object.keys(payload).sort()).toEqual(["avatar_url", "full_name", "updated_at"]);
    expect("points" in payload).toBe(false);
    expect("role" in payload).toBe(false);
  });

  it("validates Unsri Indralaya bounds and 25m duplicate radius", () => {
    expect(isInBounds(MAP_CENTER[0], MAP_CENTER[1])).toBe(true);
    expect(isInBounds(-6.2, 106.8)).toBe(false);

    const nearMeters = haversineMeters(
      { lat: -3.2194, lng: 104.6468 },
      { lat: -3.2195, lng: 104.6469 },
    );
    const farMeters = haversineMeters(
      { lat: -3.2194, lng: 104.6468 },
      { lat: -3.221, lng: 104.6489 },
    );
    expect(nearMeters).toBeLessThanOrEqual(DUPLICATE_RADIUS_M);
    expect(farMeters).toBeGreaterThan(DUPLICATE_RADIUS_M);
  });
});