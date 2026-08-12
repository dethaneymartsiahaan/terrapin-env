import {
  useEffect,
  useMemo,
  useRef,
  useState,
  type MouseEvent,
  type PointerEvent,
  type WheelEvent,
} from "react";
import { createFileRoute, useNavigate } from "@tanstack/react-router";
import { AlertTriangle, MapPin, Plus, Search, SlidersHorizontal, X } from "lucide-react";
import MapView from "@/components/MapView";
import ReportCard from "@/components/ReportCard";
import ReportDetail from "@/components/ReportDetail";
import FilterBar from "@/components/FilterBar";
import BottomSheet, { type SheetSnap } from "@/components/BottomSheet";
import ReportWizard from "@/components/ReportWizard";
import { useReports } from "@/hooks/useReports";
import {
  CATEGORIES,
  DEFAULT_ZOOM,
  MAP_CENTER,
  MAX_ZOOM,
  MIN_ZOOM,
  STATUSES,
  categoryLabel,
} from "@/lib/constants";
import { isInBounds } from "@/lib/geo";
import type { MapFocus, Report, ReportCategory, ReportStatus } from "@/lib/types";

const VALID_CATEGORIES = new Set<string>(CATEGORIES.map((c) => c.value));
const VALID_STATUSES = new Set<string>(STATUSES.map((s) => s.value));

interface MapSearchParams {
  lat?: number;
  lng?: number;
  z?: number;
  cat?: string;
  status?: string;
  q?: string;
  report?: string;
}

function parseSearch(raw: Record<string, unknown>): MapSearchParams {
  const out: MapSearchParams = {};
  const lat = Number(raw["lat"]);
  const lng = Number(raw["lng"]);
  const z = Number.parseInt(String(raw["z"] ?? ""), 10);
  if (Number.isFinite(lat) && Number.isFinite(lng) && isInBounds(lat, lng)) {
    out.lat = lat;
    out.lng = lng;
  }
  if (Number.isFinite(z) && z >= MIN_ZOOM && z <= MAX_ZOOM) {
    out.z = z;
  }
  if (typeof raw["cat"] === "string" && raw["cat"].trim()) out.cat = raw["cat"].trim();
  if (typeof raw["status"] === "string" && raw["status"].trim()) out.status = raw["status"].trim();
  if (typeof raw["q"] === "string" && raw["q"].trim()) out.q = raw["q"].trim();
  if (typeof raw["report"] === "string" && raw["report"].trim()) out.report = raw["report"].trim();
  return out;
}

export const Route = createFileRoute("/")({
  validateSearch: parseSearch,
  head: () => ({
    meta: [
      { title: "TerraPin — Peta Masalah Lingkungan Unsri Indralaya & Timbangan" },
      {
        name: "description",
        content:
          "Jelajahi dan laporkan isu sampah, drainase, fasilitas rusak, jalur gelap, dan ruang hijau di sekitar Universitas Sriwijaya Indralaya & Timbangan.",
      },
      {
        property: "og:title",
        content: "TerraPin — Peta Masalah Lingkungan Unsri Indralaya & Timbangan",
      },
      {
        property: "og:description",
        content:
          "Peta pelaporan isu lingkungan berbasis komunitas Universitas Sriwijaya dengan konfirmasi warga dan bukti penyelesaian.",
      },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary_large_image" },
    ],
  }),
  component: MapPage,
});

function stopEvent(event: MouseEvent | PointerEvent | WheelEvent) {
  event.stopPropagation();
}

function SearchBox({
  value,
  onChange,
  className = "",
}: {
  value: string;
  onChange: (next: string) => void;
  className?: string;
}) {
  return (
    <div
      onClick={stopEvent}
      onPointerDown={stopEvent}
      className={`flex items-center gap-2 rounded-lg border border-outline-variant bg-surface-card px-3 py-2 focus-within:border-primary focus-within:ring-1 focus-within:ring-primary ${className}`}
    >
      <Search className="h-4 w-4 shrink-0 text-ink-muted" aria-hidden="true" />
      <input
        type="search"
        value={value}
        onChange={(event) => onChange(event.target.value)}
        placeholder="Cari laporan atau lokasi..."
        aria-label="Cari laporan berdasarkan judul, lokasi, atau kategori"
        className="w-full min-w-0 border-0 bg-transparent text-sm text-ink placeholder:text-ink-muted focus:outline-none"
      />
      {value ? (
        <button
          type="button"
          onClick={() => onChange("")}
          aria-label="Hapus pencarian"
          className="shrink-0 rounded text-ink-muted transition-colors hover:text-ink focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary"
        >
          <X className="h-3.5 w-3.5" aria-hidden="true" />
        </button>
      ) : null}
    </div>
  );
}

function SortToggle({
  value,
  onChange,
}: {
  value: "newest" | "priority";
  onChange: (next: "newest" | "priority") => void;
}) {
  return (
    <div className="inline-flex items-center rounded-full border border-outline-variant bg-surface-card p-0.5">
      {(
        [
          { id: "newest", label: "Terbaru" },
          { id: "priority", label: "Prioritas" },
        ] as const
      ).map((option) => (
        <button
          key={option.id}
          type="button"
          onClick={() => onChange(option.id)}
          aria-pressed={value === option.id}
          className={`rounded-full px-2.5 py-1 text-xs font-semibold transition-colors ${
            value === option.id
              ? "bg-emerald-container text-on-emerald-container"
              : "text-ink-muted hover:text-ink"
          }`}
        >
          {option.label}
        </button>
      ))}
    </div>
  );
}

function EmptyState({ onReport }: { onReport: () => void }) {
  return (
    <div className="flex flex-col items-center gap-3 rounded-xl border border-dashed border-sage bg-surface-card px-4 py-8 text-center">
      <span className="flex h-11 w-11 items-center justify-center rounded-full bg-emerald-container text-primary">
        <MapPin className="h-5 w-5" aria-hidden="true" />
      </span>
      <div className="flex flex-col gap-1">
        <p className="text-sm font-semibold text-ink">Belum ada laporan yang cocok</p>
        <p className="text-xs text-ink-muted">
          Ubah filter pencarian atau jadilah yang pertama memetakan masalah lingkungan sekitar
          kampus.
        </p>
      </div>
      <button
        type="button"
        onClick={onReport}
        className="inline-flex items-center gap-1.5 rounded-lg bg-primary px-3.5 py-2 text-xs font-semibold text-primary-foreground transition-colors hover:bg-emerald active:scale-[0.98]"
      >
        <Plus className="h-3.5 w-3.5" aria-hidden="true" />
        <span>Buat Laporan</span>
      </button>
    </div>
  );
}

function ListSkeleton() {
  return (
    <div className="flex flex-col gap-3" aria-hidden="true">
      {[0, 1, 2].map((item) => (
        <div
          key={item}
          className="flex animate-pulse items-start gap-3 rounded-xl border border-outline-variant bg-surface-card p-3"
        >
          <span className="h-20 w-20 shrink-0 rounded-lg bg-surface-low" />
          <div className="flex flex-1 flex-col gap-2 pt-1">
            <span className="h-3 w-16 rounded bg-surface-low" />
            <span className="h-3 w-full rounded bg-surface-low" />
            <span className="h-3 w-2/3 rounded bg-surface-low" />
          </div>
        </div>
      ))}
    </div>
  );
}

function MapPage() {
  const { visibleReports, reports, stats, source, loading, remoteError } = useReports();
  const search = Route.useSearch();
  const navigate = useNavigate({ from: Route.fullPath });

  const [view, setView] = useState(() => ({
    lat: search.lat ?? MAP_CENTER[0],
    lng: search.lng ?? MAP_CENTER[1],
    zoom: search.z ?? DEFAULT_ZOOM,
  }));
  const [categories, setCategories] = useState<ReportCategory[]>(() =>
    (search.cat ?? "")
      .split(",")
      .filter((v): v is ReportCategory => VALID_CATEGORIES.has(v)),
  );
  const [statuses, setStatuses] = useState<ReportStatus[]>(() =>
    (search.status ?? "")
      .split(",")
      .filter((v): v is ReportStatus => VALID_STATUSES.has(v)),
  );
  const [query, setQuery] = useState(() => search.q ?? "");
  const [sortBy, setSortBy] = useState<"newest" | "priority">("newest");
  const [focus, setFocus] = useState<MapFocus | null>(() =>
    search.lat != null && search.lng != null
      ? { lat: search.lat, lng: search.lng, zoom: search.z ?? 17, ts: 1 }
      : null,
  );
  const [selectedId, setSelectedId] = useState<string | null>(() => search.report ?? null);
  const [sheetSnap, setSheetSnap] = useState<SheetSnap>(() => (search.report ? "half" : "peek"));
  const [mobileFiltersOpen, setMobileFiltersOpen] = useState(false);
  const [wizardOpen, setWizardOpen] = useState(false);
  const lastSyncedReportRef = useRef<string | undefined>(search.report);

  // Sync when navigating from ProfilePage with ?report=...
  useEffect(() => {
    if (search.report === lastSyncedReportRef.current) return;
    lastSyncedReportRef.current = search.report;
    if (search.report) {
      setSelectedId(search.report);
      setSheetSnap("half");
      if (search.lat != null && search.lng != null) {
        setFocus({ lat: search.lat, lng: search.lng, zoom: search.z ?? 17, ts: Date.now() });
      }
    }
  }, [search.report, search.lat, search.lng, search.z]);

  const selectedReport = useMemo(
    () => reports.find((report) => report.id === selectedId) ?? null,
    [reports, selectedId],
  );

  useEffect(() => {
    if (selectedId && !selectedReport && !loading) setSelectedId(null);
  }, [selectedId, selectedReport, loading]);

  useEffect(() => {
    const nextSearch: MapSearchParams = {};
    if (categories.length) nextSearch.cat = categories.join(",");
    if (statuses.length) nextSearch.status = statuses.join(",");
    if (query.trim()) nextSearch.q = query.trim();
    if (selectedId) nextSearch.report = selectedId;
    lastSyncedReportRef.current = selectedId ?? undefined;
    void navigate({ search: nextSearch, replace: true });
  }, [categories, statuses, query, selectedId, navigate]);

  const filtered = useMemo(() => {
    const needle = query.trim().toLowerCase();
    const list = visibleReports.filter((report) => {
      if (categories.length && !categories.includes(report.category)) return false;
      if (statuses.length && !statuses.includes(report.status)) return false;
      if (!needle) return true;
      return (
        report.title.toLowerCase().includes(needle) ||
        report.address_hint.toLowerCase().includes(needle) ||
        categoryLabel(report.category).toLowerCase().includes(needle) ||
        report.reporter.full_name.toLowerCase().includes(needle)
      );
    });

    if (sortBy === "priority") {
      return [...list].sort((a, b) => {
        const diff = (b.confirmations_count || 0) - (a.confirmations_count || 0);
        if (diff !== 0) return diff;
        return new Date(b.created_at).getTime() - new Date(a.created_at).getTime();
      });
    }
    return [...list].sort(
      (a, b) => new Date(b.created_at).getTime() - new Date(a.created_at).getTime(),
    );
  }, [visibleReports, categories, statuses, query, sortBy]);

  const mapReports = useMemo(() => {
    if (!selectedReport || filtered.some((report) => report.id === selectedReport.id)) {
      return filtered;
    }
    return [...filtered, selectedReport];
  }, [filtered, selectedReport]);

  const openWizard = () => {
    setMobileFiltersOpen(false);
    setWizardOpen(true);
  };

  const handleSelectReport = (report: Report) => {
    setMobileFiltersOpen(false);
    setSelectedId(report.id);
    setFocus({ lat: report.latitude, lng: report.longitude, zoom: 17, ts: Date.now() });
    setSheetSnap((current) => (current === "peek" ? "half" : current));
  };

  const handleBack = () => {
    setSelectedId(null);
    setSheetSnap("peek");
  };

  const handleCreated = (report: Report) => {
    setSelectedId(report.id);
    setFocus({ lat: report.latitude, lng: report.longitude, zoom: 17, ts: Date.now() });
    setView({ lat: report.latitude, lng: report.longitude, zoom: 17 });
    setSheetSnap("half");
  };

  const resetFilters = () => {
    setCategories([]);
    setStatuses([]);
    setQuery("");
  };

  const activeFilterCount = categories.length + statuses.length;
  const hasFilters = activeFilterCount > 0 || query.trim().length > 0;

  const listContent = (
    <div className="flex flex-col gap-4 p-4">
      {remoteError ? (
        <div
          role="status"
          className="flex items-start gap-2 rounded-xl border border-amber/40 bg-amber-container/60 p-3 text-xs text-on-amber-container"
        >
          <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0 text-amber-dark" aria-hidden="true" />
          <span>{remoteError}</span>
        </div>
      ) : null}

      <div className="flex flex-wrap items-center gap-x-3 gap-y-1 text-xs text-ink-muted">
        <span className="tabular-nums">{stats.total} titik terpetakan</span>
        <span aria-hidden="true">•</span>
        <span className="tabular-nums">{stats.resolved} teratasi</span>
        <span aria-hidden="true">•</span>
        <span className="tabular-nums">{stats.contributors} kontributor</span>
      </div>

      <FilterBar
        categories={categories}
        statuses={statuses}
        onChangeCategories={setCategories}
        onChangeStatuses={setStatuses}
      />

      <div className="flex items-center justify-between gap-2 border-t border-outline-variant pt-3">
        <span className="text-xs font-semibold text-ink tabular-nums">
          {filtered.length} laporan{hasFilters ? " cocok" : ""}
        </span>
        <SortToggle value={sortBy} onChange={setSortBy} />
      </div>

      <div className="flex flex-col gap-3">
        {loading && filtered.length === 0 ? <ListSkeleton /> : null}
        {!loading && filtered.length === 0 ? (
          <EmptyState onReport={openWizard} />
        ) : (
          filtered.map((report) => (
            <ReportCard
              key={report.id}
              report={report}
              active={report.id === selectedId}
              onClick={handleSelectReport}
            />
          ))
        )}
      </div>

      {hasFilters ? (
        <button
          type="button"
          onClick={resetFilters}
          className="self-start text-xs font-semibold text-primary hover:underline focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary"
        >
          Reset pencarian &amp; filter
        </button>
      ) : null}
    </div>
  );

  return (
    <div className="flex min-h-0 flex-1 flex-col">
      <div className="grid min-h-0 flex-1 grid-cols-1 lg:grid-cols-[minmax(0,7fr)_minmax(360px,3fr)]">
        <section className="relative min-h-0" aria-label="Peta masalah lingkungan">
          <MapView
            reports={mapReports}
            selectedId={selectedId}
            onSelectReport={handleSelectReport}
            center={[view.lat, view.lng]}
            zoom={view.zoom}
            focus={focus}
            onViewChange={(next) => setView(next)}
            controlsClassName="bottom-[212px] right-4 lg:bottom-6"
          />

          <div
            onClick={stopEvent}
            onMouseDown={stopEvent}
            onPointerDown={stopEvent}
            onDoubleClick={stopEvent}
            onWheel={stopEvent}
            className="absolute inset-x-4 top-4 z-[1000] flex items-center gap-2 lg:hidden"
          >
            <SearchBox value={query} onChange={setQuery} className="flex-1 bg-surface shadow-soft" />
            <button
              type="button"
              onClick={(e) => {
                e.stopPropagation();
                setMobileFiltersOpen((prev) => !prev);
              }}
              aria-expanded={mobileFiltersOpen}
              aria-label="Buka filter laporan"
              className="relative flex h-10 w-10 shrink-0 items-center justify-center rounded-lg border border-outline-variant bg-surface text-ink shadow-soft transition-colors hover:bg-surface-low active:scale-95 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary"
            >
              <SlidersHorizontal className="h-4 w-4" aria-hidden="true" />
              {activeFilterCount > 0 ? (
                <span className="absolute -right-1 -top-1 flex h-4 min-w-4 items-center justify-center rounded-full bg-primary px-1 text-[10px] font-semibold text-primary-foreground tabular-nums">
                  {activeFilterCount}
                </span>
              ) : null}
            </button>
          </div>

          {mobileFiltersOpen ? (
            <div
              onClick={stopEvent}
              onMouseDown={stopEvent}
              onPointerDown={stopEvent}
              onDoubleClick={stopEvent}
              onWheel={stopEvent}
              className="animate-pop-in absolute inset-x-4 top-[68px] z-[1000] max-h-[calc(100%-96px)] overflow-y-auto rounded-xl border border-outline-variant bg-surface p-4 shadow-soft lg:hidden"
            >
              <div className="mb-3 flex items-center justify-between gap-2">
                <span className="text-sm font-semibold text-ink">Filter laporan</span>
                <button
                  type="button"
                  onClick={() => setMobileFiltersOpen(false)}
                  aria-label="Tutup filter"
                  className="inline-flex h-7 w-7 items-center justify-center rounded-lg text-ink-muted transition-colors hover:bg-surface-low hover:text-ink"
                >
                  <X className="h-4 w-4" aria-hidden="true" />
                </button>
              </div>
              <FilterBar
                categories={categories}
                statuses={statuses}
                onChangeCategories={setCategories}
                onChangeStatuses={setStatuses}
                variant="mobile"
              />
              {hasFilters ? (
                <button
                  type="button"
                  onClick={resetFilters}
                  className="mt-4 text-xs font-semibold text-primary hover:underline"
                >
                  Reset semua
                </button>
              ) : null}
            </div>
          ) : null}

          <button
            type="button"
            onClick={(e) => {
              e.stopPropagation();
              openWizard();
            }}
            onPointerDown={stopEvent}
            className="absolute bottom-[212px] left-4 z-[1000] inline-flex items-center gap-1.5 rounded-full bg-primary px-4 py-2.5 text-sm font-semibold text-primary-foreground shadow-soft transition-colors hover:bg-emerald active:scale-[0.97] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary focus-visible:ring-offset-2 lg:hidden"
          >
            <Plus className="h-4 w-4" aria-hidden="true" />
            <span>Lapor</span>
          </button>
        </section>

        <aside className="hidden min-h-0 flex-col border-l border-outline-variant bg-surface lg:flex">
          {selectedReport ? (
            <ReportDetail report={selectedReport} onBack={handleBack} />
          ) : (
            <div className="flex min-h-0 flex-1 flex-col">
              <div className="flex shrink-0 flex-col gap-3 border-b border-outline-variant p-4">
                <div className="flex flex-col gap-0.5">
                  <h1 className="font-editorial text-xl font-semibold text-ink">
                    Jelajahi Laporan
                  </h1>
                  <p className="text-xs text-ink-muted">
                    Pilih pin di peta atau kartu di bawah untuk melihat detail dan konfirmasi warga.
                  </p>
                </div>
                <button
                  type="button"
                  onClick={openWizard}
                  className="inline-flex w-full items-center justify-center gap-2 rounded-lg bg-primary px-4 py-2.5 text-sm font-semibold text-primary-foreground transition-colors hover:bg-emerald active:scale-[0.98] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary focus-visible:ring-offset-2"
                >
                  <Plus className="h-4 w-4" aria-hidden="true" />
                  <span>Buat Laporan Baru</span>
                </button>
                <SearchBox value={query} onChange={setQuery} />
              </div>
              <div className="min-h-0 flex-1 overflow-y-auto">{listContent}</div>
              <footer className="flex shrink-0 items-center justify-between gap-2 border-t border-outline-variant bg-surface-low px-4 py-2.5">
                <span className="text-xs text-ink-muted">
                  Warna pin menandai status laporan di lapangan.
                </span>
                <span className="shrink-0 rounded-full border border-outline-variant bg-surface-card px-2 py-0.5 text-[11px] font-medium text-ink-muted">
                  {source === "supabase" ? "Supabase Live" : "Mode Contoh"}
                </span>
              </footer>
            </div>
          )}
        </aside>
      </div>

      <BottomSheet snap={sheetSnap} onSnapChange={setSheetSnap} label="Laporan di sekitar">
        {selectedReport ? (
          <ReportDetail report={selectedReport} onBack={handleBack} />
        ) : (
          listContent
        )}
      </BottomSheet>

      <ReportWizard
        open={wizardOpen}
        onClose={() => setWizardOpen(false)}
        onCreated={handleCreated}
        onOpenReport={(report) => {
          setWizardOpen(false);
          handleSelectReport(report);
        }}
        {...(isInBounds(view.lat, view.lng)
          ? { initialPosition: { lat: view.lat, lng: view.lng } }
          : {})}
      />
    </div>
  );
}
