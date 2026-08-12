import { Suspense, lazy, useEffect, useState } from "react";
import { MapPin } from "lucide-react";
import type { MapViewProps } from "./MapCanvas";

const LazyMapCanvas = lazy(() => import("./MapCanvas"));

function MapPlaceholder({ className = "" }: { className?: string }) {
  return (
    <div
      className={`flex h-full w-full flex-col items-center justify-center gap-2 bg-surface-low text-ink-muted ${className}`}
    >
      <span className="flex h-10 w-10 items-center justify-center rounded-full bg-emerald-container text-primary">
        <MapPin className="h-5 w-5" aria-hidden="true" />
      </span>
      <span className="text-xs font-medium">Memuat peta kampus Unsri...</span>
    </div>
  );
}

export default function MapView(props: MapViewProps) {
  const [mounted, setMounted] = useState(false);

  useEffect(() => {
    setMounted(true);
  }, []);

  if (!mounted) {
    return <MapPlaceholder {...(props.className ? { className: props.className } : {})} />;
  }

  return (
    <Suspense
      fallback={<MapPlaceholder {...(props.className ? { className: props.className } : {})} />}
    >
      <LazyMapCanvas {...props} />
    </Suspense>
  );
}