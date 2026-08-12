import { useEffect, useRef, useState, type ChangeEvent } from "react";
import { Camera, Check, CheckCircle2, Loader2, X } from "lucide-react";
import { toast } from "sonner";
import { useAuth } from "@/hooks/useAuth";
import { useReports } from "@/hooks/useReports";
import { compressImage } from "@/lib/imageCompress";
import { formatBytes } from "@/lib/format";
import { uploadReportImage } from "@/lib/storage";
import { isSupabaseConfigured } from "@/lib/supabaseClient";
import type { CompressedImage, Report } from "@/lib/types";

export default function ResolveModal({
  report,
  onClose,
  onResolved,
}: {
  report: Report;
  onClose: () => void;
  onResolved?: (reportId: string) => void;
}) {
  const { user, openLogin } = useAuth();
  const { resolveReport } = useReports();
  const inputRef = useRef<HTMLInputElement>(null);

  const [photo, setPhoto] = useState<CompressedImage | null>(null);
  const [compressing, setCompressing] = useState(false);
  const [comment, setComment] = useState("");
  const [submitting, setSubmitting] = useState(false);
  const [progressStage, setProgressStage] = useState("");
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    const onKey = (event: KeyboardEvent) => {
      if (event.key === "Escape" && !submitting) onClose();
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [onClose, submitting]);

  const handleFile = async (event: ChangeEvent<HTMLInputElement>) => {
    const file = event.target.files?.[0];
    event.target.value = "";
    if (!file) return;
    setError(null);
    setCompressing(true);
    try {
      const result = await compressImage(file);
      setPhoto(result);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Gagal memproses foto.");
    } finally {
      setCompressing(false);
    }
  };

  const handleSubmit = async () => {
    if (!user) {
      openLogin();
      return;
    }
    if (!photo) {
      setError("Unggah foto bukti penyelesaian terlebih dahulu.");
      return;
    }

    setSubmitting(true);
    setError(null);
    try {
      let proofUrl = photo.dataUrl;

      if (isSupabaseConfigured && user.provider === "supabase") {
        setProgressStage("Mengunggah foto bukti...");
        const upload = await uploadReportImage({
          file: photo.file,
          blob: photo.blob,
          userId: user.id,
          reportId: report.id,
          kind: "proof",
        });
        if (upload.error || !upload.url) {
          const msg = upload.error || "Gagal mengunggah foto bukti ke Supabase Storage.";
          setError(msg);
          toast.error(msg);
          return;
        }
        proofUrl = upload.url;
      }

      setProgressStage("Menyimpan bukti penyelesaian...");
      const result = await resolveReport(report.id, user, {
        proofImageUrl: proofUrl,
        comment: comment.trim() || null,
      });

      if (!result.ok) {
        const msg = result.error || "Gagal menandai laporan selesai.";
        setError(msg);
        toast.error(msg);
        return;
      }

      toast.success("Laporan ditandai selesai! Terima kasih atas kontribusimu (+15 poin).");
      onResolved?.(report.id);
      onClose();
    } catch (err) {
      const msg = err instanceof Error ? err.message : "Gagal mengirim bukti. Coba lagi.";
      setError(msg);
      toast.error(msg);
    } finally {
      setSubmitting(false);
      setProgressStage("");
    }
  };

  return (
    <div
      onClick={(e) => e.stopPropagation()}
      className="fixed inset-0 z-[2000] flex items-end justify-center sm:items-center sm:p-4"
    >
      <button
        type="button"
        aria-label="Tutup modal"
        onClick={() => {
          if (!submitting) onClose();
        }}
        className="absolute inset-0 bg-ink/40 backdrop-blur-[1px]"
      />

      <section
        role="dialog"
        aria-modal="true"
        aria-labelledby="resolve-title"
        className="animate-sheet-in relative z-10 flex max-h-[92vh] w-full max-w-md flex-col overflow-hidden rounded-t-2xl border border-outline-variant bg-surface shadow-sheet sm:rounded-2xl sm:shadow-soft"
      >
        <div className="flex justify-center pb-1 pt-3 sm:hidden" aria-hidden="true">
          <span className="h-1 w-10 rounded-full bg-outline-variant" />
        </div>

        <header className="flex items-center justify-between gap-2 border-b border-outline-variant px-4 pb-3 pt-3">
          <div className="flex min-w-0 flex-col gap-0.5">
            <h1 id="resolve-title" className="font-editorial text-lg font-semibold text-ink">
              Tandai Selesai
            </h1>
            <p className="truncate text-xs text-ink-muted">{report.title}</p>
          </div>
          <button
            type="button"
            onClick={onClose}
            disabled={submitting}
            aria-label="Tutup modal"
            className="inline-flex h-9 w-9 shrink-0 items-center justify-center rounded-lg border border-outline-variant bg-surface-card text-ink transition-colors hover:bg-surface-low focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary disabled:opacity-50"
          >
            <X className="h-4 w-4" aria-hidden="true" />
          </button>
        </header>

        <div className="flex flex-col gap-4 overflow-y-auto p-4">
          <div className="flex flex-col gap-2">
            <span className="text-sm font-semibold text-ink">Unggah foto bukti</span>
            <input
              ref={inputRef}
              type="file"
              accept="image/jpeg,image/png,image/webp,image/heic,image/heif"
              className="hidden"
              onChange={handleFile}
            />
            {photo ? (
              <div className="flex items-center gap-3 rounded-xl border border-sage bg-emerald-container/50 p-3">
                <img
                  src={photo.dataUrl}
                  alt="Pratinjau bukti penyelesaian"
                  className="h-14 w-14 rounded-lg border border-outline-variant object-cover"
                />
                <div className="flex min-w-0 flex-1 flex-col">
                  <span className="inline-flex items-center gap-1 text-xs font-semibold text-on-emerald-container">
                    <CheckCircle2 className="h-3.5 w-3.5" aria-hidden="true" />
                    Foto siap dikirim
                  </span>
                  <span className="text-xs text-ink-muted tabular-nums">
                    Dikompres otomatis ({formatBytes(photo.size)})
                  </span>
                </div>
                <button
                  type="button"
                  onClick={() => inputRef.current?.click()}
                  className="text-xs font-semibold text-primary hover:underline focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary"
                >
                  Ganti
                </button>
              </div>
            ) : (
              <button
                type="button"
                onClick={() => inputRef.current?.click()}
                disabled={compressing}
                className="flex w-full items-center justify-center gap-3 rounded-xl border-2 border-dashed border-sage bg-surface-card p-4 transition-colors hover:bg-emerald-container/40 active:scale-[0.99] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary"
              >
                <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-full bg-emerald-container text-primary">
                  {compressing ? (
                    <Loader2 className="h-5 w-5 animate-spin" aria-hidden="true" />
                  ) : (
                    <Camera className="h-5 w-5" aria-hidden="true" />
                  )}
                </span>
                <span className="text-left">
                  <span className="block text-sm font-semibold text-ink">
                    {compressing ? "Mengompres foto..." : "Ambil atau pilih foto terbaru"}
                  </span>
                  <span className="block text-xs text-ink-muted">
                    Tunjukkan kondisi setelah ditangani
                  </span>
                </span>
              </button>
            )}
          </div>

          <div className="flex flex-col gap-2">
            <span className="text-sm font-semibold text-ink">
              Perbandingan Sebelum &amp; Sesudah
            </span>
            <div className="grid grid-cols-2 gap-3">
              <figure className="flex flex-col overflow-hidden rounded-xl border border-outline-variant bg-surface-card">
                <img
                  src={report.image_url}
                  alt="Kondisi sebelum ditangani"
                  className="h-32 w-full object-cover"
                />
                <figcaption className="flex items-center justify-center border-t border-outline-variant bg-terracotta-container/60 px-2 py-1">
                  <span className="text-[11px] font-semibold text-on-terracotta-container">
                    Sebelum
                  </span>
                </figcaption>
              </figure>
              <figure className="flex flex-col overflow-hidden rounded-xl border border-sage bg-surface-card">
                {photo ? (
                  <img
                    src={photo.dataUrl}
                    alt="Kondisi sesudah ditangani"
                    className="h-32 w-full object-cover"
                  />
                ) : (
                  <div className="flex h-32 w-full items-center justify-center bg-surface-low text-ink-muted">
                    <Camera className="h-6 w-6" aria-hidden="true" />
                  </div>
                )}
                <figcaption className="flex items-center justify-center gap-1 border-t border-sage bg-emerald-container px-2 py-1">
                  <Check className="h-3 w-3 text-primary" aria-hidden="true" />
                  <span className="text-[11px] font-semibold text-on-emerald-container">
                    Sesudah
                  </span>
                </figcaption>
              </figure>
            </div>
          </div>

          <div className="flex flex-col gap-1">
            <label htmlFor="komentar-selesai" className="flex items-center justify-between gap-2">
              <span className="text-sm font-semibold text-ink">Komentar</span>
              <span className="text-xs text-ink-muted">Opsional</span>
            </label>
            <textarea
              id="komentar-selesai"
              rows={3}
              maxLength={500}
              value={comment}
              onChange={(event) => setComment(event.target.value)}
              placeholder="Catatan singkat, misalnya sudah dibersihkan bersama UKM atau petugas kampus..."
              className="w-full rounded-lg border border-outline-variant bg-surface-card px-3 py-2 text-sm text-ink placeholder:text-ink-muted focus:border-primary focus:outline-none focus:ring-1 focus:ring-primary"
            />
          </div>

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
          <button
            type="button"
            onClick={handleSubmit}
            disabled={submitting || compressing || !photo}
            className="inline-flex w-full items-center justify-center gap-2 rounded-lg bg-primary px-4 py-2.5 text-sm font-semibold text-primary-foreground transition-colors hover:bg-emerald active:scale-[0.98] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary focus-visible:ring-offset-2 disabled:cursor-not-allowed disabled:opacity-60"
          >
            {submitting ? (
              <Loader2 className="h-4 w-4 animate-spin" aria-hidden="true" />
            ) : (
              <CheckCircle2 className="h-4 w-4" aria-hidden="true" />
            )}
            <span>{submitting ? progressStage || "Mengirim bukti..." : "Kirim Bukti Selesai"}</span>
          </button>
        </footer>
      </section>
    </div>
  );
}