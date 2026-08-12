import {
  Droplets,
  LightbulbOff,
  MapPin,
  Trash2,
  Trees,
  Wrench,
  type LucideIcon,
} from "lucide-react";
import { CATEGORY_MAP, STATUS_STYLES, categoryLabel } from "@/lib/constants";
import type { ReportCategory, ReportStatus } from "@/lib/types";

const ICONS: Record<ReportCategory, LucideIcon> = {
  sampah: Trash2,
  drainase_banjir: Droplets,
  fasilitas_rusak: Wrench,
  jalur_gelap: LightbulbOff,
  ruang_hijau: Trees,
};

export function CategoryIcon({
  category,
  className = "h-3.5 w-3.5",
}: {
  category: string;
  className?: string;
}) {
  const Icon = (ICONS as Record<string, LucideIcon | undefined>)[category] ?? MapPin;
  return <Icon className={className} aria-hidden="true" />;
}

export function StatusChip({
  status,
  className = "",
  size = "md",
}: {
  status: ReportStatus;
  className?: string;
  size?: "sm" | "md";
}) {
  const style = STATUS_STYLES[status] ?? STATUS_STYLES.open;
  const text = size === "sm" ? "text-[11px] leading-tight" : "text-xs leading-tight";
  return (
    <span
      className={`inline-flex items-center gap-1.5 rounded-full border px-2.5 py-0.5 font-semibold tracking-tight ${text} ${style.chip} ${className}`}
    >
      <span className={`h-1.5 w-1.5 rounded-full ${style.dot}`} aria-hidden="true" />
      <span>{style.label}</span>
    </span>
  );
}

export function CategoryTag({
  category,
  className = "",
}: {
  category: string;
  className?: string;
}) {
  return (
    <span
      className={`inline-flex items-center gap-1.5 rounded-full border border-outline-variant bg-surface-low px-2.5 py-1 text-xs font-medium text-ink-muted ${className}`}
    >
      <CategoryIcon category={category} />
      <span className="truncate">{categoryLabel(category)}</span>
    </span>
  );
}

export function StatusDot({
  status,
  className = "",
}: {
  status: ReportStatus;
  className?: string;
}) {
  const style = STATUS_STYLES[status] ?? STATUS_STYLES.open;
  return (
    <span
      className={`inline-block h-2 w-2 rounded-full ${style.dot} ${className}`}
      aria-hidden="true"
    />
  );
}

export function categoryShort(category: string): string {
  return (CATEGORY_MAP as Record<string, { short: string } | undefined>)[category]?.short ?? categoryLabel(category);
}