import { useEffect, useRef, useState, type MouseEvent, type PointerEvent, type WheelEvent } from "react";
import L from "leaflet";
import { MarkerClusterGroup } from "leaflet.markercluster";
import { Layers, LocateFixed, Minus, Plus } from "lucide-react";
import { MapContainer, Marker, TileLayer, useMap, useMapEvents } from "react-leaflet";
import "leaflet/dist/leaflet.css";
import "leaflet.markercluster/dist/MarkerCluster.Default.css";
import { toast } from "sonner";
import { DEFAULT_ZOOM, MAP_CENTER, STATUS_STYLES } from "@/lib/constants";
import { useGeolocation } from "@/hooks/useGeolocation";
import type { LatLng, MapFocus, Report, ReportCategory, ReportStatus } from "@/lib/types";

const CATEGORY_SVG: Record<ReportCategory, string> = {
  sampah:
    '<path d="M3 6h18"/><path d="M19 6v14a2 2 0 0 1-2 2H7a2 2 0 0 1-2-2V6"/><path d="M8 6V4a2 2 0 0 1 2-2h4a2 2 0 0 1 2 2v2"/><path d="M10 11v6"/><path d="M14 11v6"/>',
  drainase_banjir:
    '<path d="M12 2.7C9.2 6 6 9.3 6 13a6 6 0 0 0 12 0c0-3.7-3.2-7-6-10.3Z"/>',
  fasilitas_rusak:
    '<path d="M14.7 6.3a4 4 0 0 0 5 5l-9.4 9.4a2.8 2.8 0 0 1-4-4Z"/><path d="M14.7 6.3 17 4"/>',
  jalur_gelap:
    '<path d="M9 18h6"/><path d="M10 22h4"/><path d="M8.5 14.5A5 5 0 1 1 15.5 14.5L15 18H9Z"/>',
  ruang_hijau: '<path d="M12 2 7 9h3l-4 6h5v5h2v-5h5l-4-6h3Z"/>',
};

function stopEvent(e: MouseEvent | PointerEvent | WheelEvent) {
  e.stopPropagation();
}

function pinIcon(status: ReportStatus, category: ReportCategory, selected: boolean) {
  const color = STATUS_STYLES[status]?.pin ?? STATUS_STYLES.open.pin;
  const inner = CATEGORY_SVG[category] ?? CATEGORY_SVG.sampah;
  return L.divIcon({
    className: "terrapin-marker",
    html: `<div class="terrapin-pin${selected ? " is-selected" : ""}" style="--pin-color:${color}">
      <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round">${inner}</svg>
    </div>`,
    iconSize: [34, 34],
    iconAnchor: [17, 30],
  });
}

function clusterIcon(cluster: { getChildCount: () => number }) {
  return L.divIcon({
    className: "terrapin-cluster-wrapper",
    html: `<div class="terrapin-cluster"><span>${cluster.getChildCount()}</span></div>`,
    iconSize: L.point(44, 44),
  });
}

function ClusterMarkers({
  reports,
  selectedId,
  onSelectReport,
}: {
  reports: Report[];
  selectedId?: string | null;
  onSelectReport?: (report: Report) => void;
}) {
  const map = useMap();
  const onSelectRef = useRef(onSelectReport);
  onSelectRef.current = onSelectReport;

  useEffect(() => {
    const group = new MarkerClusterGroup({
      chunkedLoading: true,
      showCoverageOnHover: false,
      maxClusterRadius: 48,
      iconCreateFunction: clusterIcon as unknown as (cluster: unknown) => L.DivIcon,
    });

    for (const report of reports) {
      const marker = L.marker([report.latitude, report.longitude], {
        icon: pinIcon(report.status, report.category, report.id === selectedId),
        title: report.title,
        keyboard: true,
      });
      marker.on("click", (ev) => {
        L.DomEvent.stopPropagation(ev);
        onSelectRef.current?.(report);
      });
      group.addLayer(marker as unknown as Parameters<typeof group.addLayer>[0]);
    }

    map.addLayer(group as unknown as L.Layer);
    return () => {
      map.removeLayer(group as unknown as L.Layer);
      group.clearLayers();
    };
  }, [map, reports, selectedId]);

  return null;
}

function MapEvents({
  onViewChange,
  onMapClick,
}: {
  onViewChange?: (view: { lat: number; lng: number; zoom: number }) => void;
  onMapClick?: (pos: LatLng) => void;
}) {
  const map = useMapEvents({
    moveend() {
      if (!onViewChange) return;
      const c = map.getCenter();
      onViewChange({ lat: c.lat, lng: c.lng, zoom: map.getZoom() });
    },
    zoomend() {
      if (!onViewChange) return;
      const c = map.getCenter();
      onViewChange({ lat: c.lat, lng: c.lng, zoom: map.getZoom() });
    },
    click(e) {
      onMapClick?.({ lat: e.latlng.lat, lng: e.latlng.lng });
    },
  });
  return null;
}

function FlyTo({ focus }: { focus?: MapFocus | null }) {
  const map = useMap();
  const lastTs = useRef<number | null>(null);

  useEffect(() => {
    if (!focus || !Number.isFinite(focus.lat) || !Number.isFinite(focus.lng)) return;
    if (lastTs.current === focus.ts) return;
    lastTs.current = focus.ts;
    map.flyTo([focus.lat, focus.lng], focus.zoom ?? Math.max(map.getZoom(), 16), {
      duration: 0.55,
    });
  }, [focus, map]);

  return null;
}

function ResizeHandler() {
  const map = useMap();
  useEffect(() => {
    const invalidate = () => map.invalidateSize();
    const timer = window.setTimeout(invalidate, 200);
    window.addEventListener("resize", invalidate);
    return () => {
      window.clearTimeout(timer);
      window.removeEventListener("resize", invalidate);
    };
  }, [map]);
  return null;
}

function Legend() {
  const ref = useRef<HTMLDivElement>(null);
  useEffect(() => {
    if (ref.current) {
      L.DomEvent.disableClickPropagation(ref.current);
      L.DomEvent.disableScrollPropagation(ref.current);
    }
  }, []);

  return (
    <div
      ref={ref}
      onClick={stopEvent}
      onPointerDown={stopEvent}
      className="absolute bottom-4 left-4 z-[1000] hidden items-center gap-3 rounded-xl border border-outline-variant bg-surface-card/95 px-3 py-2 shadow-soft backdrop-blur-xs sm:flex"
    >
      {(["open", "verified", "resolved"] as const).map((status) => (
        <span key={status} className="inline-flex items-center gap-1.5">
          <span
            className={`h-2.5 w-2.5 rounded-full ${STATUS_STYLES[status].dot}`}
            aria-hidden="true"
          />
          <span className="text-xs font-semibold text-ink">{STATUS_STYLES[status].label}</span>
        </span>
      ))}
    </div>
  );
}

function MapControls({
  map,
  className = "bottom-6 right-4",
}: {
  map: L.Map | null;
  className?: string;
}) {
  const { request, loading } = useGeolocation();
  const containerRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (containerRef.current) {
      L.DomEvent.disableClickPropagation(containerRef.current);
      L.DomEvent.disableScrollPropagation(containerRef.current);
    }
  }, []);

  const handleLocate = async () => {
    const coords = await request();
    if (coords && map) {
      map.flyTo([coords.lat, coords.lng], 17, { duration: 0.6 });
      toast.success("Peta dipusatkan ke lokasi GPS kamu.");
    } else if (!coords) {
      toast.error("Lokasi tidak terdeteksi. Ketuk peta untuk memilih titik secara manual.");
    }
  };

  return (
    <div
      ref={containerRef}
      onClick={stopEvent}
      onMouseDown={stopEvent}
      onPointerDown={stopEvent}
      onDoubleClick={stopEvent}
      onWheel={stopEvent}
      className={`absolute ${className} z-[1000] flex flex-col items-end gap-2`}
    >
      <div className="flex flex-col overflow-hidden rounded-xl border border-outline-variant bg-surface-card shadow-soft">
        <button
          type="button"
          onClick={() => map?.zoomIn()}
          aria-label="Perbesar peta"
          className="flex h-10 w-10 items-center justify-center border-b border-outline-variant text-ink transition-colors hover:bg-surface-low hover:text-primary active:bg-emerald-container focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary"
        >
          <Plus className="h-4 w-4" aria-hidden="true" />
        </button>
        <button
          type="button"
          onClick={() => map?.zoomOut()}
          aria-label="Perkecil peta"
          className="flex h-10 w-10 items-center justify-center text-ink transition-colors hover:bg-surface-low hover:text-primary active:bg-emerald-container focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary"
        >
          <Minus className="h-4 w-4" aria-hidden="true" />
        </button>
      </div>
      <button
        type="button"
        onClick={handleLocate}
        aria-label="Pusatkan lokasi GPS saya"
        disabled={loading}
        className="flex h-10 w-10 items-center justify-center rounded-xl border border-outline-variant bg-surface-card text-ink shadow-soft transition-colors hover:bg-surface-low hover:text-primary active:scale-95 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary disabled:opacity-60"
      >
        <LocateFixed className={`h-5 w-5 ${loading ? "animate-pulse text-primary" : ""}`} aria-hidden="true" />
      </button>
    </div>
  );
}

export interface MapViewProps {
  reports?: Report[];
  selectedId?: string | null;
  onSelectReport?: (report: Report) => void;
  center?: [number, number];
  zoom?: number;
  focus?: MapFocus | null;
  onViewChange?: (view: { lat: number; lng: number; zoom: number }) => void;
  onMapClick?: (pos: LatLng) => void;
  className?: string;
  showLegend?: boolean;
  showControls?: boolean;
  controlsClassName?: string;
  cluster?: boolean;
  interactive?: boolean;
  markerPosition?: LatLng | null;
  draggableMarker?: boolean;
  onMarkerMove?: (pos: LatLng) => void;
}

export default function MapCanvas({
  reports = [],
  selectedId = null,
  onSelectReport,
  center = MAP_CENTER,
  zoom = DEFAULT_ZOOM,
  focus = null,
  onViewChange,
  onMapClick,
  className = "",
  showLegend = true,
  showControls = true,
  controlsClassName = "bottom-6 right-4",
  cluster = true,
  interactive = true,
  markerPosition = null,
  draggableMarker = false,
  onMarkerMove,
}: MapViewProps) {
  const [map, setMap] = useState<L.Map | null>(null);

  return (
    <div className={`relative h-full w-full ${className}`}>
      <MapContainer
        ref={setMap}
        center={center}
        zoom={zoom}
        zoomControl={false}
        scrollWheelZoom={interactive}
        dragging={interactive}
        doubleClickZoom={interactive}
        attributionControl
        className="h-full w-full bg-surface-low"
      >
        <TileLayer
          url="https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png"
          attribution='&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a> contributors'
          maxZoom={19}
        />
        <MapEvents
          {...(onViewChange ? { onViewChange } : {})}
          {...(onMapClick ? { onMapClick } : {})}
        />
        <FlyTo focus={focus} />
        <ResizeHandler />

        {cluster ? (
          <ClusterMarkers
            reports={reports}
            selectedId={selectedId}
            {...(onSelectReport ? { onSelectReport } : {})}
          />
        ) : (
          reports.map((report) => (
            <Marker
              key={report.id}
              position={[report.latitude, report.longitude]}
              icon={pinIcon(report.status, report.category, report.id === selectedId)}
              eventHandlers={{
                click: (ev) => {
                  L.DomEvent.stopPropagation(ev);
                  onSelectReport?.(report);
                },
              }}
            />
          ))
        )}

        {draggableMarker && markerPosition ? (
          <Marker
            position={[markerPosition.lat, markerPosition.lng]}
            draggable
            icon={pinIcon("open", "drainase_banjir", true)}
            eventHandlers={{
              dragend: (event) => {
                const target = event.target as L.Marker;
                const { lat, lng } = target.getLatLng();
                onMarkerMove?.({ lat, lng });
              },
            }}
          />
        ) : null}
      </MapContainer>

      {showLegend ? <Legend /> : null}

      {showControls ? (
        <MapControls map={map} className={controlsClassName} />
      ) : (
        <div className="pointer-events-none absolute bottom-3 right-3 z-[1000]">
          <span className="inline-flex items-center gap-1 rounded-lg border border-outline-variant bg-surface-card/90 px-2 py-1 text-[11px] text-ink-muted shadow-soft">
            <Layers className="h-3 w-3" aria-hidden="true" />
            OpenStreetMap
          </span>
        </div>
      )}
    </div>
  );
}