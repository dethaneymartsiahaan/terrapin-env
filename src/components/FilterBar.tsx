import type { MouseEvent, PointerEvent, ReactNode, WheelEvent } from "react";
import { CATEGORIES, STATUSES } from "@/lib/constants";
import type { ReportCategory, ReportStatus } from "@/lib/types";
import { CategoryIcon, StatusDot } from "./StatusChip";

function stopEvent(event: MouseEvent | PointerEvent | WheelEvent) {
  event.stopPropagation();
}

function Chip({
  active,
  onClick,
  children,
  className = "",
}: {
  active: boolean;
  onClick: () => void;
  children: ReactNode;
  className?: string;
}) {
  return (
    <button
      type="button"
      onClick={(e) => {
        e.stopPropagation();
        onClick();
      }}
      aria-pressed={active}
      className={`inline-flex shrink-0 items-center gap-1.5 rounded-full border px-3 py-1.5 text-xs font-semibold transition-all duration-150 active:scale-[0.97] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary ${
        active
          ? "border-primary/40 bg-emerald-container text-on-emerald-container shadow-xs"
          : "border-outline-variant bg-surface-card text-ink hover:border-sage hover:bg-surface-low"
      } ${className}`}
    >
      {children}
    </button>
  );
}

function toggle<T>(list: T[], value: T): T[] {
  return list.includes(value) ? list.filter((v) => v !== value) : [...list, value];
}

export default function FilterBar({
  categories = [],
  statuses = [],
  onChangeCategories,
  onChangeStatuses,
  variant = "sidebar",
  className = "",
}: {
  categories: ReportCategory[];
  statuses: ReportStatus[];
  onChangeCategories: (next: ReportCategory[]) => void;
  onChangeStatuses: (next: ReportStatus[]) => void;
  variant?: "sidebar" | "mobile";
  className?: string;
}) {
  const isMobile = variant === "mobile";
  const wrapClass = isMobile
    ? "flex flex-nowrap gap-2 overflow-x-auto no-scrollbar pb-0.5"
    : "flex flex-wrap gap-2";

  return (
    <div
      onClick={stopEvent}
      onMouseDown={stopEvent}
      onPointerDown={stopEvent}
      onDoubleClick={stopEvent}
      onWheel={stopEvent}
      className={`flex flex-col gap-4 ${className}`}
    >
      <div className="flex flex-col gap-2">
        <span className="text-xs font-semibold tracking-wide text-ink-muted uppercase">
          Kategori Masalah
        </span>
        <div className={wrapClass} role="group" aria-label="Filter kategori masalah">
          <Chip active={categories.length === 0} onClick={() => onChangeCategories([])}>
            <span>Semua</span>
          </Chip>
          {CATEGORIES.map((category) => (
            <Chip
              key={category.value}
              active={categories.includes(category.value)}
              onClick={() => onChangeCategories(toggle(categories, category.value))}
            >
              <CategoryIcon category={category.value} />
              <span>{category.label}</span>
            </Chip>
          ))}
        </div>
      </div>

      <div className="flex flex-col gap-2">
        <span className="text-xs font-semibold tracking-wide text-ink-muted uppercase">
          Status Laporan
        </span>
        <div className={wrapClass} role="group" aria-label="Filter status laporan">
          <Chip active={statuses.length === 0} onClick={() => onChangeStatuses([])}>
            <span>Semua</span>
          </Chip>
          {STATUSES.map((status) => (
            <Chip
              key={status.value}
              active={statuses.includes(status.value)}
              onClick={() => onChangeStatuses(toggle(statuses, status.value))}
            >
              <StatusDot status={status.value} />
              <span>{status.label}</span>
            </Chip>
          ))}
        </div>
      </div>
    </div>
  );
}