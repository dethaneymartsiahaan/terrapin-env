import { useEffect, useMemo, useRef, useState } from "react";
import {
  AlertTriangle,
  ArrowLeft,
  ArrowRight,
  Camera,
  CheckCircle2,
  Image as ImageIcon,
  Info,
  Loader2,
  LocateFixed,
  MapPin,
  RefreshCw,
  Send,
  Trash2,
  X,
} from "lucide-react";
import { toast } from "sonner";
import { CATEGORIES, DAILY_REPORT_LIMIT, MAP_CENTER } from "@/lib/constants";
import { formatCoords, generateUuid, isInBounds } from "@/lib/geo";
import { formatBytes } from "@/lib/format";
import { compressImage } from "@/lib/imageCompress";
import { uploadReportImage } from "@/lib/storage";
import { isSupabaseConfigured } from "@/lib/supabaseClient";
import { useAuth } from "@/hooks/useAuth";
import { useReports } from "@/hooks/useReports";
import { useGeolocation } from "@/hooks/useGeolocation";
import type { CompressedImage, LatLng, MapFocus, Report, ReportCategory } from "@/lib/types";
import { CategoryIcon } from "./StatusChip";
import MapView from "./MapView";

const STEP_TITLES = ["Titik lokasi", "Bukti visual", "Detail singkat"] as const;
const DEFAULT_POSITION: LatLng = { lat: MAP_CENTER[0], lng: MAP_CENTER[1] };

function StepProgress({ step }: { step: number }) {
  return (
    <div
      className="grid grid-cols-3 gap-1.5"
      role="progressbar"
      aria-valuenow={step}
      aria-valuemin={1}
      aria-valuemax={3}
      aria-label={`Progres langkah ${step} dari 3`}
    >
      {[1, 2, 3].map((index) => (
        <div
          key={index}
          className={`h-1.5 rounded-full transition-colors ${
            index <= step ? "bg-primary" : "bg-outline-variant"
          }`}
        />
      ))}
    </div>
  );
}

export default function ReportWizard({
  open,
  onClose,
  onCreated,
  onOpenReport,
  initialPosition,
}: {
  open: boolean;
  onClose: () => void;
  onCreated?: (report: Report) => void;
  onOpenReport?: (report: Report) => void;
  initialPosition?: LatLng;
}) {
  const { user, openLogin } = useAuth();
  const { createReport, canCreateReport, findNearbyDuplicate } = useReports();
  const { request } = useGeolocation();

  const [step, setStep] = useState(1);
  const [position, setPosition] = useState<LatLng>(initialPosition ?? DEFAULT_POSITION);
  const [addressHint, setAddressHint] = useState("");
  const [focus, setFocus] = useState<MapFocus | null>(null);
  const [gpsLoading, setGpsLoading] = useState(false);

  const [photo, setPhoto] = useState<CompressedImage | null>(null);
  const [compressing, setCompressing] = useState(false);
  const [photoError, setPhotoError] = useState<string | null>(null);

  const [title, setTitle] = useState("");
  const [category, setCategory] = useState<ReportCategory | "">("");
  const [description, setDescription] = useState("");
  const [submittedStep3, setSubmittedStep3] = useState(false);

  const [error, setError] = useState<string | null>(null);
  const [publishing, setPublishing] = useState(false);
  const [publishStage, setPublishStage] = useState("");

  const cameraRef = useRef<HTMLInputElement>(null);
  const galleryRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    if (!open) return;
    setStep(1);
    setPosition(initialPosition ?? DEFAULT_POSITION);
    setAddressHint("");
    setFocus(null);
    setPhoto(null);
    setPhotoError(null);
    setTitle("");
    setCategory("");
    setDescription("");
    setSubmittedStep3(false);
    setError(null);
    setPublishing(false);
    setPublishStage("");
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open]);

  const inBounds = isInBounds(position.lat, position.lng);
  const titleValid = title.trim().length >= 5 && title.trim().length <= 80;
  const step1Valid = inBounds;
  const step2Valid = Boolean(photo) && !compressing;
  const step3Valid = titleValid && Boolean(category);

  const duplicate = useMemo(() => {
    if (!category) return null;
    return findNearbyDuplicate({
      category,
      latitude: position.lat,
      longitude: position.lng,
    });
  }, [category, position.lat, position.lng, findNearbyDuplicate]);

  if (!open) return null;

  const handleGps = async () => {
    setGpsLoading(true);
    const coords = await request();
    setGpsLoading(false);
    if (!coords) {
      toast.error("Lokasi tidak terdeteksi. Ketuk peta untuk memilih titik secara manual.");
      return;
    }
    if (!isInBounds(coords.lat, coords.lng)) {
      toast.error("Lokasi kamu di luar area layanan TerraPin (Unsri Indralaya & Timbangan).");
      return;
    }
    setPosition(coords);
    setFocus({ lat: coords.lat, lng: coords.lng, zoom: 17, ts: Date.now() });
    toast.success("Lokasi GPS terkunci. Geser pin bila perlu.");
  };

  const handleFile = async (file?: File) => {
    if (!file) return;
    setPhotoError(null);
    setCompressing(true);
    try {
      const result = await compressImage(file);
      setPhoto(result);
    } catch (err) {
      setPhotoError(err instanceof Error ? err.message : "Gagal memproses foto.");
    } finally {
      setCompressing(false);
    }
  };

  const handlePublish = async () => {
    setSubmittedStep3(true);
    if (!user) {
      openLogin();
      toast.info("Masuk dulu untuk mempublikasikan. Draf kamu tetap tersimpan.");
      return;
    }
    if (!step1Valid || !step2Valid || !step3Valid || !photo || !category) {
      setError("Lengkapi lokasi, foto, judul minimal 5 karakter, dan kategori terlebih dahulu.");
      return;
    }
    if (!canCreateReport(user.id)) {
      setError(`Batas ${DAILY_REPORT_LIMIT} laporan per 24 jam tercapai. Coba lagi nanti.`);
      return;
    }

    setPublishing(true);
    setError(null);
    try {
      // Generate UUID upfront so Storage path `${userId}/${reportId}/...` matches reports.id UUID.
      const reportId = generateUuid();
      let imageUrl = photo.dataUrl;

      if (isSupabaseConfigured && user.provider === "supabase") {
        setPublishStage("Mengunggah foto...");
        const upload = await uploadReportImage({
          file: photo.file,
          blob: photo.blob,
          userId: user.id,
          reportId,
          kind: "report",
        });
        if (upload.error || !upload.url) {
          const msg = upload.error || "Gagal mengunggah foto ke penyimpanan Supabase.";
          setError(msg);
          toast.error(msg);
          return;
        }
        imageUrl = upload.url;
      }

      setPublishStage("Menyimpan laporan...");
      const result = await createReport({
        id: reportId,
        user_id: user.id,
        title: title.trim(),
        description: description.trim(),
        category,
        latitude: position.lat,
        longitude: position.lng,
        address_hint: addressHint.trim(),
        image_url: imageUrl,
        reporter: { full_name: user.full_name, avatar_url: user.avatar_url },
      });

      if (!result.ok || !result.report) {
        const msg = result.error || "Gagal mempublikasikan laporan.";
        setError(msg);
        toast.error(msg);
        return;
      }

      toast.success("Laporan berhasil dipublikasikan! (+10 poin)");
      onCreated?.(result.report);
      onClose();
    } catch (err) {
      const msg = err instanceof Error ? err.message : "Gagal mempublikasikan laporan. Coba lagi.";
      setError(msg);
      toast.error(msg);
    } finally {
      setPublishing(false);
      setPublishStage("");
    }
  };

  const goNext = () => {
    setError(null);
    if (step === 1 && !step1Valid) {
      toast.error("Pilih lokasi di dalam area layanan TerraPin.");
      return;
    }
    if (step === 2 && !step2Valid) {
      toast.error("Unggah satu foto bukti kondisi lapangan terlebih dahulu.");
      return;
    }
    setStep((prev) => Math.min(3, prev + 1));
  };

  const goBack = () => {
    setError(null);
    if (step === 1) {
      onClose();
      return;
    }
    setStep((prev) => Math.max(1, prev - 1));
  };

  return (
    <div onClick={(e) => e.stopPropagation()} className="fixed inset-0 z-[1900] flex justify-end">
      <button
        type="button"
        aria-label="Tutup form laporan"
        onClick={() => {
          if (!publishing) onClose();
        }}
        className="absolute inset-0 bg-ink/40 backdrop-blur-[1px]"
      />

      <section
        role="dialog"
        aria-modal="true"
        aria-labelledby="wizard-title"
        className="animate-drawer-in relative z-10 flex h-full w-full max-w-md flex-col border-outline-variant bg-surface shadow-sheet sm:border-l"
      >
        <header className="flex shrink-0 flex-col gap-3 border-b border-outline-variant bg-surface-card px-4 pb-3 pt-4">
          <div className="flex items-center justify-between gap-2">
            <button
              type="button"
              onClick={goBack}
              disabled={publishing}
              aria-label={step === 1 ? "Tutup form laporan" : "Kembali ke langkah sebelumnya"}
              className="inline-flex h-9 w-9 items-center justify-center rounded-lg border border-outline-variant bg-surface-card text-ink transition-colors hover:bg-surface-low focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary"
            >
              <ArrowLeft className="h-4 w-4" aria-hidden="true" />
            </button>
            <span className="text-xs font-semibold text-ink-muted tabular-nums">
              Langkah {step} dari 3
            </span>
            <button
              type="button"
              onClick={onClose}
              disabled={publishing}
              aria-label="Tutup form laporan"
              className="inline-flex h-9 w-9 items-center justify-center rounded-lg border border-outline-variant bg-surface-card text-ink transition-colors hover:bg-surface-low focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary"
            >
              <X className="h-4 w-4" aria-hidden="true" />
            </button>
          </div>
          <StepProgress step={step} />
        </header>

        <div className="flex min-h-0 flex-1 flex-col gap-4 overflow-y-auto p-4">
          <div className="flex flex-col gap-1">
            <h1 id="wizard-title" className="font-editorial text-2xl font-semibold text-ink">
              {STEP_TITLES[step - 1]}
            </h1>
            <p className="text-pretty text-xs leading-relaxed text-ink-muted">
              {step === 1
                ? "Geser peta, ketuk lokasi, atau tarik pin untuk menandai titik masalah sekitar kampus Unsri."
                : step === 2
                  ? "Unggah foto kondisi lapangan agar warga dan pengelola kampus mudah memverifikasi."
                  : "Beri judul jelas dan pilih kategori agar laporan cepat ditindaklanjuti."}
            </p>
          </div>

          {step === 1 ? (
            <>
              <div className="h-64 overflow-hidden rounded-xl border border-outline-variant">
                <MapView
                  reports={[]}
                  center={[position.lat, position.lng]}
                  zoom={16}
                  focus={focus}
                  showLegend={false}
                  showControls={false}
                  cluster={false}
                  markerPosition={position}
                  draggableMarker
                  onMarkerMove={(next) => {
                    setPosition(next);
                    setError(null);
                  }}
                  onMapClick={(next) => {
                    setPosition(next);
                    setError(null);
                  }}
                />
              </div>

              <div className="flex flex-wrap items-center justify-between gap-2">
                <span
                  className={`inline-flex items-center gap-1 rounded-lg border px-2.5 py-1 text-xs tabular-nums ${
                    inBounds
                      ? "border-outline-variant bg-surface-card text-ink-muted"
                      : "border-terracotta/40 bg-terracotta-container text-on-terracotta-container"
                  }`}
                >
                  <MapPin className="h-3.5 w-3.5" aria-hidden="true" />
                  {formatCoords(position.lat, position.lng)}
                </span>
                <span className="inline-flex items-center gap-1 text-xs text-ink-muted">
                  <Info className="h-3.5 w-3.5" aria-hidden="true" />
                  Tarik pin atau ketuk peta
                </span>
              </div>

              {!inBounds ? (
                <p
                  role="alert"
                  className="rounded-lg border border-terracotta/30 bg-terracotta-container px-3 py-2 text-xs text-on-terracotta-container"
                >
                  Titik di luar area layanan TerraPin (Unsri Indralaya &amp; Timbangan). Geser pin
                  ke dalam area peta.
                </p>
              ) : null}

              <button
                type="button"
                onClick={handleGps}
                disabled={gpsLoading}
                className="inline-flex w-full items-center justify-center gap-2 rounded-lg border border-outline-variant bg-surface-card px-4 py-2.5 text-sm font-semibold text-primary transition-colors hover:border-sage hover:bg-emerald-container active:scale-[0.98] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary disabled:opacity-60"
              >
                {gpsLoading ? (
                  <Loader2 className="h-4 w-4 animate-spin" aria-hidden="true" />
                ) : (
                  <LocateFixed className="h-4 w-4" aria-hidden="true" />
                )}
                <span>{gpsLoading ? "Mendeteksi GPS..." : "Gunakan Lokasi GPS Saya"}</span>
              </button>

              <div className="flex flex-col gap-1">
                <label htmlFor="petunjuk-alamat" className="flex items-center justify-between gap-2">
                  <span className="text-sm font-semibold text-ink">Petunjuk alamat</span>
                  <span className="text-xs text-ink-muted">Opsional</span>
                </label>
                <input
                  id="petunjuk-alamat"
                  type="text"
                  value={addressHint}
                  onChange={(event) => setAddressHint(event.target.value)}
                  maxLength={160}
                  placeholder="Contoh: Dekat gerbang Timbangan, sebelah pos satpam"
                  className="w-full rounded-lg border border-outline-variant bg-surface-card px-3 py-2.5 text-sm text-ink placeholder:text-ink-muted focus:border-primary focus:outline-none focus:ring-1 focus:ring-primary"
                />
              </div>
            </>
          ) : null}

          {step === 2 ? (
            <>
              <input
                ref={cameraRef}
                type="file"
                accept="image/jpeg,image/png,image/webp,image/heic,image/heif"
                capture="environment"
                className="hidden"
                onChange={(event) => {
                  void handleFile(event.target.files?.[0]);
                  event.target.value = "";
                }}
              />
              <input
                ref={galleryRef}
                type="file"
                accept="image/jpeg,image/png,image/webp,image/heic,image/heif"
                className="hidden"
                onChange={(event) => {
                  void handleFile(event.target.files?.[0]);
                  event.target.value = "";
                }}
              />

              {photo ? (
                <div className="flex flex-col gap-2.5">
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-sm font-semibold text-ink">Pratinjau foto</span>
                    <button
                      type="button"
                      onClick={() => galleryRef.current?.click()}
                      className="inline-flex items-center gap-1 rounded text-xs font-semibold text-primary hover:underline"
                    >
                      <RefreshCw className="h-3.5 w-3.5" aria-hidden="true" />
                      <span>Ganti foto</span>
                    </button>
                  </div>
                  <div className="overflow-hidden rounded-xl border border-outline-variant bg-surface-card">
                    <div className="relative h-48 w-full bg-surface-low">
                      <img
                        src={photo.dataUrl}
                        alt="Pratinjau foto laporan"
                        className="h-full w-full object-cover"
                      />
                    </div>
                    <div className="flex items-center gap-2 border-t border-outline-variant bg-emerald-container/60 px-3 py-2">
                      <CheckCircle2 className="h-4 w-4 shrink-0 text-primary" aria-hidden="true" />
                      <span className="text-xs text-on-emerald-container">
                        Dikompres otomatis ({formatBytes(photo.size)}) • EXIF dihapus
                      </span>
                    </div>
                  </div>
                  <button
                    type="button"
                    onClick={() => setPhoto(null)}
                    className="inline-flex items-center justify-center gap-1.5 rounded-lg border border-outline-variant bg-surface-card px-3 py-2 text-xs font-semibold text-ink-muted transition-colors hover:bg-surface-low"
                  >
                    <Trash2 className="h-3.5 w-3.5" aria-hidden="true" />
                    Hapus foto
                  </button>
                </div>
              ) : (
                <div className="flex flex-col items-center gap-3 rounded-xl border-2 border-dashed border-sage bg-surface-card p-6 text-center">
                  <span className="flex h-12 w-12 items-center justify-center rounded-full bg-emerald-container text-primary">
                    {compressing ? (
                      <Loader2 className="h-6 w-6 animate-spin" aria-hidden="true" />
                    ) : (
                      <Camera className="h-6 w-6" aria-hidden="true" />
                    )}
                  </span>
                  <div className="flex flex-col gap-1">
                    <p className="text-sm font-semibold text-ink">
                      {compressing ? "Mengompres foto..." : "Ambil atau pilih foto kondisi"}
                    </p>
                    <p className="text-xs text-ink-muted">
                      JPG, PNG, atau WebP • dikompres otomatis maks 1280px &amp; ≤ 500 KB
                    </p>
                  </div>
                  <div className="grid w-full grid-cols-2 gap-2 pt-1">
                    <button
                      type="button"
                      onClick={() => cameraRef.current?.click()}
                      disabled={compressing}
                      className="inline-flex items-center justify-center gap-1.5 rounded-lg border border-sage bg-emerald-container px-3 py-2.5 text-sm font-semibold text-on-emerald-container transition-colors hover:bg-sage-container active:scale-[0.98] disabled:opacity-60"
                    >
                      <Camera className="h-4 w-4" aria-hidden="true" />
                      <span>Kamera</span>
                    </button>
                    <button
                      type="button"
                      onClick={() => galleryRef.current?.click()}
                      disabled={compressing}
                      className="inline-flex items-center justify-center gap-1.5 rounded-lg border border-outline-variant bg-surface px-3 py-2.5 text-sm font-semibold text-ink transition-colors hover:bg-surface-low active:scale-[0.98] disabled:opacity-60"
                    >
                      <ImageIcon className="h-4 w-4" aria-hidden="true" />
                      <span>Galeri</span>
                    </button>
                  </div>
                </div>
              )}

              {photoError ? (
                <p
                  role="alert"
                  className="rounded-lg border border-terracotta/30 bg-terracotta-container px-3 py-2 text-xs text-on-terracotta-container"
                >
                  {photoError}
                </p>
              ) : null}
            </>
          ) : null}

          {step === 3 ? (
            <>
              <div className="flex flex-col gap-1">
                <label htmlFor="judul-laporan" className="text-sm font-semibold text-ink">
                  Judul laporan
                </label>
                <input
                  id="judul-laporan"
                  type="text"
                  value={title}
                  onChange={(event) => setTitle(event.target.value)}
                  maxLength={80}
                  placeholder="Contoh: Selokan tersumbat dekat gerbang Timbangan"
                  className={`w-full rounded-lg border bg-surface-card px-3 py-2.5 text-sm text-ink placeholder:text-ink-muted focus:outline-none focus:ring-1 ${
                    (submittedStep3 || title.length > 0) && !titleValid
                      ? "border-terracotta focus:border-terracotta focus:ring-terracotta"
                      : "border-outline-variant focus:border-primary focus:ring-primary"
                  }`}
                />
                <div className="flex items-center justify-between">
                  <span
                    className={`text-xs ${
                      (submittedStep3 || title.length > 0) && !titleValid
                        ? "text-terracotta-dark"
                        : "text-ink-muted"
                    }`}
                  >
                    {(submittedStep3 || title.length > 0) && title.trim().length < 5
                      ? "Judul minimal 5 karakter"
                      : "Wajib diisi"}
                  </span>
                  <span className="text-xs text-ink-muted tabular-nums">{title.length} / 80</span>
                </div>
              </div>

              <div className="flex flex-col gap-2">
                <span className="text-sm font-semibold text-ink">Kategori</span>
                <div
                  className="flex flex-wrap gap-2"
                  role="radiogroup"
                  aria-label="Pilih kategori masalah"
                >
                  {CATEGORIES.map((item) => {
                    const active = category === item.value;
                    return (
                      <button
                        key={item.value}
                        type="button"
                        role="radio"
                        aria-checked={active}
                        onClick={() => setCategory(item.value)}
                        className={`inline-flex items-center gap-1.5 rounded-full border px-3 py-1.5 text-xs font-semibold transition-all duration-150 active:scale-[0.97] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary ${
                          active
                            ? "border-primary/40 bg-emerald-container text-on-emerald-container"
                            : "border-outline-variant bg-surface-card text-ink hover:bg-surface-low"
                        }`}
                      >
                        <CategoryIcon category={item.value} />
                        <span>{item.label}</span>
                      </button>
                    );
                  })}
                </div>
                {submittedStep3 && !category ? (
                  <p className="text-xs text-terracotta-dark" role="alert">
                    Pilih salah satu kategori masalah.
                  </p>
                ) : null}
              </div>

              <div className="flex flex-col gap-1">
                <label
                  htmlFor="deskripsi-laporan"
                  className="flex items-center justify-between gap-2"
                >
                  <span className="text-sm font-semibold text-ink">Deskripsi</span>
                  <span className="text-xs text-ink-muted">Opsional • maks. 500</span>
                </label>
                <textarea
                  id="deskripsi-laporan"
                  rows={3}
                  maxLength={500}
                  value={description}
                  onChange={(event) => setDescription(event.target.value)}
                  placeholder="Ceritakan kondisi singkat atau dampaknya bagi pejalan kaki/pengendara..."
                  className="w-full rounded-lg border border-outline-variant bg-surface-card px-3 py-2 text-sm text-ink placeholder:text-ink-muted focus:border-primary focus:outline-none focus:ring-1 focus:ring-primary"
                />
                <div className="flex justify-end">
                  <span className="text-xs text-ink-muted tabular-nums">
                    {description.length} / 500
                  </span>
                </div>
              </div>

              {duplicate ? (
                <div className="flex flex-col gap-2 rounded-xl border border-amber/40 bg-amber-container/60 p-3">
                  <div className="flex items-start gap-2">
                    <AlertTriangle
                      className="mt-0.5 h-4 w-4 shrink-0 text-amber-dark"
                      aria-hidden="true"
                    />
                    <div className="flex flex-col gap-0.5">
                      <p className="text-xs font-semibold text-on-amber-container">
                        Laporan serupa sudah ada dalam radius 25 meter
                      </p>
                      <p className="text-xs text-on-amber-container">
                        “{duplicate.title}”. Konfirmasi laporan itu bila kondisinya sama, atau tetap
                        buat laporan baru.
                      </p>
                    </div>
                  </div>
                  {onOpenReport ? (
                    <button
                      type="button"
                      onClick={() => {
                        onClose();
                        onOpenReport(duplicate);
                      }}
                      className="self-start rounded-lg border border-amber/50 bg-surface-card px-3 py-1 text-xs font-semibold text-amber-dark transition-colors hover:bg-surface-low"
                    >
                      Lihat &amp; konfirmasi laporan tersebut
                    </button>
                  ) : null}
                </div>
              ) : null}

              <section
                aria-label="Ringkasan lokasi dan foto"
                className="flex items-center gap-3 rounded-xl border border-outline-variant bg-surface-low p-3"
              >
                {photo ? (
                  <img
                    src={photo.dataUrl}
                    alt="Foto bukti kondisi lapangan"
                    className="h-14 w-14 shrink-0 rounded-lg border border-outline-variant object-cover"
                  />
                ) : (
                  <span className="flex h-14 w-14 shrink-0 items-center justify-center rounded-lg border border-outline-variant bg-surface-card text-ink-muted">
                    <Camera className="h-5 w-5" aria-hidden="true" />
                  </span>
                )}
                <div className="flex min-w-0 flex-1 flex-col gap-0.5">
                  <div className="flex items-center gap-1 text-primary">
                    <MapPin className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
                    <span className="truncate text-xs font-semibold">
                      {addressHint || `Koordinat ${formatCoords(position.lat, position.lng)}`}
                    </span>
                  </div>
                  <span className="text-xs text-ink-muted">
                    {photo ? `1 foto terlampir • ${formatBytes(photo.size)}` : "Belum ada foto"} •
                    siap dipublikasikan
                  </span>
                </div>
              </section>
            </>
          ) : null}

          {error ? (
            <p
              role="alert"
              className="rounded-lg border border-terracotta/30 bg-terracotta-container px-3 py-2 text-xs text-on-terracotta-container"
            >
              {error}
            </p>
          ) : null}
        </div>

        <footer className="shrink-0 border-t border-outline-variant bg-surface-card p-4">
          {step < 3 ? (
            <button
              type="button"
              onClick={goNext}
              disabled={step === 2 ? !step2Valid : !step1Valid}
              className="inline-flex w-full items-center justify-center gap-2 rounded-lg bg-primary px-4 py-2.5 text-sm font-semibold text-primary-foreground transition-colors hover:bg-emerald active:scale-[0.98] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary focus-visible:ring-offset-2 disabled:cursor-not-allowed disabled:opacity-60"
            >
              <span>Lanjut</span>
              <ArrowRight className="h-4 w-4" aria-hidden="true" />
            </button>
          ) : (
            <button
              type="button"
              onClick={handlePublish}
              disabled={publishing}
              className="inline-flex w-full items-center justify-center gap-2 rounded-lg bg-primary px-4 py-2.5 text-sm font-semibold text-primary-foreground transition-colors hover:bg-emerald active:scale-[0.98] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary focus-visible:ring-offset-2 disabled:cursor-not-allowed disabled:opacity-60"
            >
              {publishing ? (
                <Loader2 className="h-4 w-4 animate-spin" aria-hidden="true" />
              ) : (
                <Send className="h-4 w-4" aria-hidden="true" />
              )}
              <span>{publishing ? publishStage || "Mempublikasikan..." : "Publikasikan Laporan"}</span>
            </button>
          )}
        </footer>
      </section>
    </div>
  );
}