import type { KeyboardEvent, MouseEvent, PointerEvent } from "react";
import { ThumbsUp } from "lucide-react";
import { timeAgo } from "@/lib/format";
import { categoryLabel } from "@/lib/constants";
import type { Report } from "@/lib/types";
import { StatusChip } from "./StatusChip";

const PLACEHOLDER =
  "data:image/svg+xml,%3Csvg xmlns='http://www.w3.org/2000/svg' width='160' height='160'%3E%3Crect width='160' height='160' fill='%23E6F4EE'/%3E%3Cpath d='M80 44c-11 0-20 9-20 20 0 15 20 36 20 36s20-21 20-36c0-11-9-20-20-20zm0 28a8 8 0 110-16 8 8 0 010 16z' fill='%23047857'/%3E%3C/svg%3E";

export default function ReportCard({
  report,
  onClick,
  active = false,
  distance = null,
}: {
  report: Report;
  onClick?: (report: Report) => void;
  active?: boolean;
  distance?: string | null;
}) {
  const handleClick = (event: MouseEvent) => {
    event.stopPropagation();
    onClick?.(report);
  };

  const handlePointerDown = (event: PointerEvent) => {
    event.stopPropagation();
  };

  const handleKeyDown = (event: KeyboardEvent) => {
    if (event.key === "Enter" || event.key === " ") {
      event.preventDefault();
      event.stopPropagation();
      onClick?.(report);
    }
  };

  return (
    <article
      role="button"
      tabIndex={0}
      onClick={handleClick}
      onPointerDown={handlePointerDown}
      onKeyDown={handleKeyDown}
      aria-label={`Buka detail laporan: ${report.title}`}
      className={`group flex cursor-pointer items-start gap-3 rounded-xl border bg-surface-card p-3 transition-all duration-150 active:scale-[0.99] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary ${
        active
          ? "border-primary bg-emerald-container/25 ring-1 ring-primary/20"
          : "border-outline-variant hover:border-sage hover:shadow-xs"
      }`}
    >
      <img
        src={report.image_url || PLACEHOLDER}
        alt={report.title}
        onError={(event) => {
          event.currentTarget.src = PLACEHOLDER;
        }}
        className="h-20 w-20 shrink-0 rounded-lg border border-outline-variant object-cover"
      />
      <div className="flex min-w-0 flex-1 flex-col gap-1">
        <div className="flex items-center justify-between gap-2">
          <StatusChip status={report.status} size="sm" />
          <span className="shrink-0 text-[11px] text-ink-muted tabular-nums">
            {distance != null ? distance : timeAgo(report.created_at)}
          </span>
        </div>
        <h3 className="line-clamp-2 text-sm font-semibold leading-snug text-ink transition-colors group-hover:text-primary">
          {report.title}
        </h3>
        <div className="flex items-center justify-between gap-2 pt-0.5">
          <span className="truncate text-xs text-ink-muted">{categoryLabel(report.category)}</span>
          <span className="inline-flex shrink-0 items-center gap-1 text-ink-muted">
            <ThumbsUp className="h-3.5 w-3.5" aria-hidden="true" />
            <span className="text-xs font-semibold tabular-nums">
              {report.confirmations_count || 0}
            </span>
          </span>
        </div>
      </div>
    </article>
  );
}