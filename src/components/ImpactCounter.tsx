import { useReports } from "@/hooks/useReports";
import { formatNumber } from "@/lib/format";

function Stat({ value, label, accent = false }: { value: number; label: string; accent?: boolean }) {
  return (
    <div className="flex items-baseline gap-1.5">
      <span
        className={`font-editorial text-xl font-semibold tracking-tight tabular-nums ${
          accent ? "text-primary" : "text-ink"
        }`}
      >
        {formatNumber(value)}
      </span>
      <span className="text-xs text-ink-muted">{label}</span>
    </div>
  );
}

export default function ImpactCounter({
  variant = "compact",
  className = "",
}: {
  variant?: "compact" | "full";
  className?: string;
}) {
  const { stats } = useReports();

  if (variant === "full") {
    const items = [
      { value: stats.total, label: "Titik terpetakan", accent: false },
      { value: stats.resolved, label: "Titik teratasi", accent: true },
      { value: stats.contributors, label: "Kontributor aktif", accent: false },
    ];
    return (
      <div className={`grid grid-cols-3 gap-2 ${className}`}>
        {items.map((item) => (
          <div
            key={item.label}
            className="flex flex-col gap-0.5 rounded-xl border border-outline-variant bg-surface-card p-3"
          >
            <span
              className={`font-editorial text-xl font-semibold tabular-nums ${
                item.accent ? "text-primary" : "text-ink"
              }`}
            >
              {formatNumber(item.value)}
            </span>
            <span className="text-xs text-ink-muted">{item.label}</span>
          </div>
        ))}
      </div>
    );
  }

  return (
    <div className={`flex items-center gap-4 ${className}`} aria-label="Statistik dampak komunitas">
      <Stat value={stats.total} label="titik terpetakan" />
      <span className="h-4 w-px bg-outline-variant" aria-hidden="true" />
      <Stat value={stats.resolved} label="titik teratasi" accent />
      <span className="h-4 w-px bg-outline-variant" aria-hidden="true" />
      <Stat value={stats.contributors} label="kontributor aktif" />
    </div>
  );
}