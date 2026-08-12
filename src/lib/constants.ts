import type { ReportCategory, ReportStatus } from "./types";

export const MAP_CENTER: [number, number] = [-3.217, 104.65];
export const DEFAULT_ZOOM = 15;
export const MIN_ZOOM = 11;
export const MAX_ZOOM = 19;

export const DEFAULT_BOUNDS = {
  minLat: -3.35,
  maxLat: -2.9,
  minLng: 104.55,
  maxLng: 104.85,
} as const;

export const CONFIRM_THRESHOLD = 3;
export const CONFIRM_RADIUS_M = 200;
export const DUPLICATE_RADIUS_M = 25;
export const DAILY_REPORT_LIMIT = 5;
export const MAX_IMAGE_EDGE = 1280;
export const MAX_IMAGE_BYTES = 500 * 1024;

export const POINTS = {
  report: 10,
  confirm: 2,
  resolve: 15,
  verifiedBonus: 5,
} as const;

export interface CategoryMeta {
  value: ReportCategory;
  label: string;
  short: string;
  icon: string;
}

export const CATEGORIES: readonly CategoryMeta[] = [
  { value: "sampah", label: "Tumpukan Sampah", short: "Sampah", icon: "trash-2" },
  { value: "drainase_banjir", label: "Drainase & Banjir", short: "Drainase", icon: "droplets" },
  { value: "fasilitas_rusak", label: "Fasilitas Umum Rusak", short: "Fasilitas", icon: "wrench" },
  { value: "jalur_gelap", label: "Jalur Gelap/Rawan", short: "Jalur Gelap", icon: "lightbulb-off" },
  { value: "ruang_hijau", label: "Kerusakan Ruang Hijau", short: "Ruang Hijau", icon: "trees" },
];

export const CATEGORY_MAP: Record<ReportCategory, CategoryMeta> = {
  sampah: CATEGORIES[0]!,
  drainase_banjir: CATEGORIES[1]!,
  fasilitas_rusak: CATEGORIES[2]!,
  jalur_gelap: CATEGORIES[3]!,
  ruang_hijau: CATEGORIES[4]!,
};

export interface StatusMeta {
  value: ReportStatus;
  label: string;
  labelId: string;
  color: string;
}

export const STATUSES: readonly StatusMeta[] = [
  { value: "open", label: "Terbuka", labelId: "Open", color: "#C2553A" },
  { value: "verified", label: "Terverifikasi", labelId: "Verified", color: "#B45309" },
  { value: "resolved", label: "Selesai", labelId: "Resolved", color: "#047857" },
];

export const STATUS_STYLES: Record<
  ReportStatus,
  { chip: string; dot: string; pin: string; label: string }
> = {
  open: {
    chip: "bg-terracotta-container text-on-terracotta-container border-terracotta/20",
    dot: "bg-terracotta",
    pin: "#C2553A",
    label: "Terbuka",
  },
  verified: {
    chip: "bg-amber-container text-on-amber-container border-amber/25",
    dot: "bg-amber-dark",
    pin: "#B45309",
    label: "Terverifikasi",
  },
  resolved: {
    chip: "bg-emerald-container text-on-emerald-container border-sage/40",
    dot: "bg-emerald",
    pin: "#047857",
    label: "Selesai",
  },
};

export function categoryLabel(value: string): string {
  return (CATEGORY_MAP as Record<string, CategoryMeta | undefined>)[value]?.label ?? value;
}

export function statusLabel(value: string): string {
  return (STATUS_STYLES as Record<string, { label: string } | undefined>)[value]?.label ?? value;
}