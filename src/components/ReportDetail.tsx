import { useMemo, useState } from "react";
import {
  ArrowLeft,
  Check,
  CheckCircle2,
  Clock,
  Flag,
  Loader2,
  MapPin,
  Navigation,
  Pencil,
  RotateCcw,
  Share2,
  ThumbsUp,
  Trash2,
  X,
} from "lucide-react";
import { toast } from "sonner";
import { CategoryTag, StatusChip } from "./StatusChip";
import ResolveModal from "./ResolveModal";
import { useAuth } from "@/hooks/useAuth";
import { useReports } from "@/hooks/useReports";
import { useGeolocation } from "@/hooks/useGeolocation";
import { CATEGORIES, CONFIRM_RADIUS_M, CONFIRM_THRESHOLD, categoryLabel } from "@/lib/constants";
import { formatCoords, haversineMeters } from "@/lib/geo";
import { formatDate, initials, timeAgo } from "@/lib/format";
import type { PersonSummary, Report, ReportCategory } from "@/lib/types";
import { Button } from "@/components/ui/button";
import { AlertDialog, AlertDialogContent, AlertDialogHeader, AlertDialogTitle, AlertDialogDescription, AlertDialogFooter } from "@/components/ui/alert-dialog";

function withTimeout<T>(promise: Promise<T>, ms: number): Promise<T | null> {
  return Promise.race([
    promise,
    new Promise<null>((resolve) => {
      setTimeout(() => resolve(null), ms);
    }),
  ]);
}

const AVATAR_STYLES: Record<string, string> = {
  create: "bg-terracotta-container text-on-terracotta-container",
  confirm: "bg-emerald-container text-on-emerald-container",
  resolve: "bg-amber-container text-on-amber-container",
};

interface TimelineEntry {
  id: string;
  type: "create" | "confirm" | "resolve";
  at: string;
  user: PersonSummary;
  comment: string | null;
  proof: string | null;
}

function TimelineItem({ entry }: { entry: TimelineEntry }) {
  const name = entry.user?.full_name || "Mahasiswa TerraPin";
  return (
    <li className="flex items-start gap-3">
      <span
        className={`flex h-8 w-8 shrink-0 items-center justify-center rounded-full text-xs font-semibold ${
          AVATAR_STYLES[entry.type] ?? AVATAR_STYLES["confirm"]
        }`}
      >
        {initials(name)}
      </span>
      <div className="flex min-w-0 flex-1 flex-col gap-1">
        <p className="text-xs leading-relaxed text-ink">
          <strong className="font-semibold">{name}</strong>{" "}
          {entry.type === "create"
            ? "membuat laporan awal dengan foto lapangan."
            : entry.type === "resolve"
              ? "menandai masalah ini selesai dan menambahkan foto bukti."
              : "mengonfirmasi masalah ini."}
        </p>
        {entry.comment ? (
          <p className="rounded-lg bg-surface-low px-2.5 py-1.5 text-xs text-ink-muted">
            “{entry.comment}”
          </p>
        ) : null}
        {entry.proof ? (
          <img
            src={entry.proof}
            alt="Foto bukti penyelesaian"
            loading="lazy"
            className="mt-1 h-32 w-full max-w-[220px] rounded-lg border border-sage object-cover"
          />
        ) : null}
        <span className="text-[11px] text-ink-muted tabular-nums">{timeAgo(entry.at)}</span>
      </div>
    </li>
  );
}

export default function ReportDetail({
  report,
  onBack,
}: {
  report: Report;
  onBack: () => void;
}) {
  const { user, openLogin } = useAuth();
  const { confirmReport, flagReport, reopenReport, updateReport, deleteReport } = useReports();
  const { request } = useGeolocation();

  const [resolveOpen, setResolveOpen] = useState(false);
  const [confirming, setConfirming] = useState(false);
  const [reopening, setReopening] = useState(false);
  const [flagging, setFlagging] = useState(false);
  const [deleteOpen, setDeleteOpen] = useState(false);
  const [deleting, setDeleting] = useState(false);
  const [deleteError, setDeleteError] = useState<string | null>(null);

  // Owner edit state (restricted to allowed columns: title, description, category, address_hint)
  const [editing, setEditing] = useState(false);
  const [editTitle, setEditTitle] = useState(report.title);
  const [editCategory, setEditCategory] = useState<ReportCategory>(report.category);
  const [editAddress, setEditAddress] = useState(report.address_hint);
  const [editDesc, setEditDesc] = useState(report.description);
  const [editError, setEditError] = useState<string | null>(null);
  const [savingEdit, setSavingEdit] = useState(false);

  const isOwn = Boolean(user && report.user_id === user.id);
  const alreadyConfirmed = Boolean(user && report.confirmed_by.includes(user.id));
  const count = report.confirmations_count || 0;
  const progress = Math.min(count, CONFIRM_THRESHOLD);
  const progressPct = Math.round((progress / CONFIRM_THRESHOLD) * 100);

  const timeline = useMemo<TimelineEntry[]>(() => {
    const items: TimelineEntry[] = [
      {
        id: "create",
        type: "create",
        at: report.created_at,
        user: report.reporter,
        comment: null,
        proof: null,
      },
      ...report.activities.map((activity) => ({
        id: activity.id,
        type: activity.action_type,
        at: activity.created_at,
        user: activity.user,
        comment: activity.comment,
        proof: activity.proof_image_url,
      })),
    ];
    return items.sort((a, b) => new Date(b.at).getTime() - new Date(a.at).getTime());
  }, [report]);

  const startEdit = () => {
    setEditTitle(report.title);
    setEditCategory(report.category);
    setEditAddress(report.address_hint);
    setEditDesc(report.description);
    setEditError(null);
    setEditing(true);
  };

  const handleSaveEdit = async () => {
    const trimmedTitle = editTitle.trim();
    if (trimmedTitle.length < 5 || trimmedTitle.length > 80) {
      setEditError("Judul laporan harus 5–80 karakter.");
      return;
    }
    setSavingEdit(true);
    setEditError(null);
    const result = await updateReport(report.id, {
      title: trimmedTitle,
      category: editCategory,
      address_hint: editAddress.trim(),
      description: editDesc.trim(),
    });
    setSavingEdit(false);
    if (!result.ok) {
      const msg = result.error || "Gagal menyimpan perubahan.";
      setEditError(msg);
      toast.error(msg);
      return;
    }
    setEditing(false);
    toast.success("Detail laporan berhasil diperbarui.");
  };

  const handleConfirm = async () => {
    if (!user) {
      openLogin();
      return;
    }
    setConfirming(true);
    try {
      const coords = await withTimeout(request(), 2500);
      const result = await confirmReport(report.id, user);
      if (!result.ok) {
        toast.error(result.error || "Gagal mencatat konfirmasi.");
        return;
      }
      if (coords) {
        const distance = haversineMeters(coords, {
          lat: report.latitude,
          lng: report.longitude,
        });
        if (distance > CONFIRM_RADIUS_M) {
          toast.info("Lokasi kamu di luar radius 200 m. Konfirmasi tetap tercatat.");
        }
      }
      toast.success(
        result.becameVerified
          ? "Laporan kini Terverifikasi komunitas (3+ konfirmasi)! (+2 poin)"
          : "Konfirmasi warga tercatat. Terima kasih! (+2 poin)",
      );
    } finally {
      setConfirming(false);
    }
  };

  const handleFlag = async () => {
    if (!user) {
      openLogin();
      return;
    }
    setFlagging(true);
    const result = await flagReport(report.id, user);
    setFlagging(false);
    if (!result.ok) {
      toast.error(result.error || "Gagal menandai laporan.");
      return;
    }
    toast.success(
      result.hidden
        ? "Laporan disembunyikan sementara karena cukup banyak penandaan."
        : "Laporan ditandai untuk ditinjau moderator.",
    );
  };

  const handleReopen = async () => {
    if (!user) {
      openLogin();
      return;
    }
    setReopening(true);
    const result = await reopenReport(report.id, user);
    setReopening(false);
    if (!result.ok) {
      toast.error(result.error || "Gagal membuka kembali laporan.");
      return;
    }
    toast.success("Laporan dibuka kembali sebagai Terbuka.");
  };

  const handleDelete = async () => {
    if (deleting) return;
    setDeleting(true);
    setDeleteError(null);
    try {
      const result = await deleteReport(report.id);
      if (!result.ok) {
        const message = result.error || "Gagal menghapus laporan. Coba lagi.";
        setDeleteError(message);
        toast.error(message);
        return;
      }
      setDeleteOpen(false);
      toast.success("Laporan berhasil dihapus.");
      onBack();
    } catch {
      setDeleteError("Koneksi gagal. Coba hapus laporan lagi.");
      toast.error("Koneksi gagal. Coba hapus laporan lagi.");
    } finally {
      setDeleting(false);
    }
  };

  const handleShare = async () => {
    const url = `${window.location.origin}/?report=${report.id}&lat=${report.latitude}&lng=${report.longitude}&z=17`;
    try {
      if (navigator.share) {
        await navigator.share({ title: report.title, text: "Lihat laporan ini di TerraPin", url });
        return;
      }
      await navigator.clipboard.writeText(url);
      toast.success("Tautan laporan disalin ke papan klip.");
    } catch {
      /* cancelled */
    }
  };

  const confirmDisabled = report.status === "resolved" || isOwn || alreadyConfirmed;
  const confirmLabel = alreadyConfirmed
    ? "Sudah kamu konfirmasi"
    : isOwn
      ? "Laporanmu sendiri"
      : "Konfirmasi Warga (+1)";

  return (
    <div className="animate-pop-in flex h-full min-h-0 flex-col bg-surface">
      <header className="flex shrink-0 items-center justify-between gap-2 border-b border-outline-variant bg-surface-card px-4 py-3">
        <button
          type="button"
          onClick={onBack}
          aria-label="Kembali ke daftar laporan"
          className="inline-flex h-9 w-9 items-center justify-center rounded-lg border border-outline-variant bg-surface-card text-ink transition-colors hover:bg-surface-low active:scale-95 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary"
        >
          <ArrowLeft className="h-4 w-4" aria-hidden="true" />
        </button>
        <span className="text-sm font-semibold text-ink">Detail Laporan</span>
        <div className="flex items-center gap-1.5">
          {isOwn ? (
            <Button type="button" variant="outline" size="icon" aria-label="Hapus laporan" title="Hapus laporan" disabled={savingEdit || deleting} className="text-destructive" onClick={(event) => { event.stopPropagation(); setDeleteError(null); setDeleteOpen(true); }}>
              <Trash2 aria-hidden="true" />
            </Button>
          ) : null}
          {isOwn && !editing ? (
            <button
              type="button"
              onClick={startEdit}
              aria-label="Ubah laporan"
              className="inline-flex h-9 w-9 items-center justify-center rounded-lg border border-outline-variant bg-surface-card text-ink transition-colors hover:bg-surface-low hover:text-primary focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary"
            >
              <Pencil className="h-4 w-4" aria-hidden="true" />
            </button>
          ) : null}
          <button
            type="button"
            onClick={handleShare}
            aria-label="Bagikan laporan"
            className="inline-flex h-9 w-9 items-center justify-center rounded-lg border border-outline-variant bg-surface-card text-ink transition-colors hover:bg-surface-low focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary"
          >
            <Share2 className="h-4 w-4" aria-hidden="true" />
          </button>
        </div>
      </header>

      <AlertDialog open={deleteOpen} onOpenChange={(open) => { if (!deleting) setDeleteOpen(open); }}>
        <AlertDialogContent className="max-w-[calc(100%-2rem)] rounded-lg sm:max-w-md" onClick={(event) => event.stopPropagation()} onPointerDown={(event) => event.stopPropagation()} onWheel={(event) => event.stopPropagation()} onEscapeKeyDown={(event) => { if (deleting) event.preventDefault(); }}>
          <AlertDialogHeader>
            <AlertDialogTitle>Hapus laporan ini?</AlertDialogTitle>
            <AlertDialogDescription className="break-words">
              Laporan “{report.title}” akan dihapus permanen dan tidak dapat dikembalikan.
            </AlertDialogDescription>
          </AlertDialogHeader>
          {deleteError ? <p role="alert" className="text-sm text-destructive">{deleteError}</p> : null}
          <AlertDialogFooter className="gap-2">
            <Button type="button" variant="outline" disabled={deleting} onClick={() => setDeleteOpen(false)}>Batal</Button>
            <Button type="button" variant="destructive" disabled={deleting} onClick={handleDelete}>
              {deleting ? <Loader2 className="animate-spin" aria-hidden="true" /> : <Trash2 aria-hidden="true" />}
              {deleting ? "Menghapus..." : "Ya, Hapus"}
            </Button>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>

      <div className="min-h-0 flex-1 overflow-y-auto pb-6">
        <div className="relative h-56 w-full overflow-hidden border-b border-outline-variant bg-surface-low">
          <img src={report.image_url} alt={report.title} className="h-full w-full object-cover" />
          <div className="absolute left-4 top-4 flex flex-wrap items-center gap-2">
            <StatusChip status={report.status} />
          </div>
        </div>

        <div className="flex flex-col gap-5 px-4 pt-4">
          {editing ? (
            <section className="flex flex-col gap-3 rounded-xl border border-sage bg-surface-card p-4">
              <div className="flex items-center justify-between">
                <h2 className="font-editorial text-base font-semibold text-ink">Edit Laporan</h2>
                <button
                  type="button"
                  onClick={() => setEditing(false)}
                  className="text-ink-muted hover:text-ink"
                  aria-label="Batal edit"
                >
                  <X className="h-4 w-4" />
                </button>
              </div>
              <div className="flex flex-col gap-1">
                <label htmlFor="edit-report-title" className="text-xs font-semibold text-ink">
                  Judul
                </label>
                <input
                  id="edit-report-title"
                  type="text"
                  maxLength={80}
                  value={editTitle}
                  onChange={(e) => setEditTitle(e.target.value)}
                  className="w-full rounded-lg border border-outline-variant bg-surface px-3 py-2 text-sm text-ink focus:border-primary focus:outline-none focus:ring-1 focus:ring-primary"
                />
              </div>
              <div className="flex flex-col gap-1">
                <label htmlFor="edit-report-cat" className="text-xs font-semibold text-ink">
                  Kategori
                </label>
                <select
                  id="edit-report-cat"
                  value={editCategory}
                  onChange={(e) => setEditCategory(e.target.value as ReportCategory)}
                  className="w-full rounded-lg border border-outline-variant bg-surface px-3 py-2 text-sm text-ink focus:border-primary focus:outline-none focus:ring-1 focus:ring-primary"
                >
                  {CATEGORIES.map((c) => (
                    <option key={c.value} value={c.value}>
                      {c.label}
                    </option>
                  ))}
                </select>
              </div>
              <div className="flex flex-col gap-1">
                <label htmlFor="edit-report-addr" className="text-xs font-semibold text-ink">
                  Petunjuk alamat
                </label>
                <input
                  id="edit-report-addr"
                  type="text"
                  maxLength={160}
                  value={editAddress}
                  onChange={(e) => setEditAddress(e.target.value)}
                  className="w-full rounded-lg border border-outline-variant bg-surface px-3 py-2 text-sm text-ink focus:border-primary focus:outline-none focus:ring-1 focus:ring-primary"
                />
              </div>
              <div className="flex flex-col gap-1">
                <label htmlFor="edit-report-desc" className="text-xs font-semibold text-ink">
                  Deskripsi
                </label>
                <textarea
                  id="edit-report-desc"
                  rows={3}
                  maxLength={500}
                  value={editDesc}
                  onChange={(e) => setEditDesc(e.target.value)}
                  className="w-full rounded-lg border border-outline-variant bg-surface px-3 py-2 text-sm text-ink focus:border-primary focus:outline-none focus:ring-1 focus:ring-primary"
                />
              </div>
              {editError ? (
                <p className="text-xs text-terracotta-dark" role="alert">
                  {editError}
                </p>
              ) : null}
              <div className="flex items-center justify-end gap-2">
                <button
                  type="button"
                  onClick={() => setEditing(false)}
                  className="rounded-lg border border-outline-variant bg-surface px-3 py-1.5 text-xs font-semibold text-ink-muted hover:bg-surface-low"
                >
                  Batal
                </button>
                <button
                  type="button"
                  onClick={handleSaveEdit}
                  disabled={savingEdit}
                  className="inline-flex items-center gap-1.5 rounded-lg bg-primary px-3 py-1.5 text-xs font-semibold text-primary-foreground hover:bg-emerald disabled:opacity-60"
                >
                  {savingEdit ? (
                    <Loader2 className="h-3.5 w-3.5 animate-spin" />
                  ) : (
                    <Check className="h-3.5 w-3.5" />
                  )}
                  <span>Simpan</span>
                </button>
              </div>
            </section>
          ) : (
            <section className="flex flex-col gap-3">
              <div className="flex flex-wrap items-center gap-2">
                <CategoryTag category={report.category} />
                {report.address_hint ? (
                  <span className="inline-flex items-center gap-1 rounded-full border border-outline-variant bg-surface-low px-2.5 py-1 text-xs font-medium text-ink-muted">
                    <MapPin className="h-3 w-3 shrink-0" aria-hidden="true" />
                    <span className="max-w-[200px] truncate">{report.address_hint}</span>
                  </span>
                ) : null}
              </div>

              <h1 className="text-pretty font-editorial text-2xl font-semibold leading-snug text-ink">
                {report.title}
              </h1>

              {report.description ? (
                <p className="text-sm leading-relaxed text-ink-muted">{report.description}</p>
              ) : null}

              <div className="flex items-start gap-2 text-ink-muted">
                <Navigation className="mt-0.5 h-4 w-4 shrink-0 text-primary" aria-hidden="true" />
                <p className="text-xs leading-relaxed text-ink-muted">
                  {report.address_hint || categoryLabel(report.category)} • Kampus Unsri Indralaya{" "}
                  <span className="block text-[11px] tabular-nums sm:inline">
                    ({formatCoords(report.latitude, report.longitude)})
                  </span>
                </p>
              </div>

              <div className="flex items-center justify-between gap-2 border-t border-outline-variant pt-2.5">
                <div className="flex items-center gap-2">
                  <span className="flex h-7 w-7 items-center justify-center rounded-full bg-emerald-container text-[11px] font-semibold text-on-emerald-container">
                    {initials(report.reporter?.full_name)}
                  </span>
                  <span className="text-xs font-medium text-ink">
                    {report.reporter?.full_name || "Mahasiswa TerraPin"}
                  </span>
                </div>
                <span className="inline-flex items-center gap-1 text-xs text-ink-muted tabular-nums">
                  <Clock className="h-3 w-3" aria-hidden="true" />
                  {timeAgo(report.created_at)}
                </span>
              </div>
            </section>
          )}

          <section
            aria-label="Progres konfirmasi warga"
            className="flex flex-col gap-2 rounded-xl border border-outline-variant bg-surface-card p-3.5"
          >
            <div className="flex items-center justify-between gap-2">
              <span className="text-sm font-semibold text-ink">Konfirmasi Warga</span>
              <span className="text-xs font-semibold text-primary tabular-nums">
                {Math.min(count, CONFIRM_THRESHOLD)} dari {CONFIRM_THRESHOLD} konfirmasi
              </span>
            </div>
            <div
              className="h-2 w-full overflow-hidden rounded-full bg-surface-low"
              role="progressbar"
              aria-valuenow={progress}
              aria-valuemin={0}
              aria-valuemax={CONFIRM_THRESHOLD}
              aria-label={`${count} konfirmasi`}
            >
              <div
                className="h-full rounded-full bg-emerald transition-all duration-500"
                style={{ width: `${progressPct}%` }}
              />
            </div>
            <p className="text-xs text-ink-muted">
              {report.status === "resolved"
                ? "Masalah sudah ditandai selesai dengan foto bukti."
                : progress >= CONFIRM_THRESHOLD
                  ? `Terverifikasi oleh ${count} warga sekitar kampus.`
                  : `Butuh ${CONFIRM_THRESHOLD - progress} konfirmasi lagi agar status naik menjadi Terverifikasi.`}
            </p>
          </section>

          <section aria-label="Tindakan laporan" className="flex flex-col gap-2">
            <button
              type="button"
              onClick={handleConfirm}
              disabled={confirmDisabled || confirming}
              className="inline-flex w-full items-center justify-center gap-2 rounded-lg bg-primary px-4 py-2.5 text-sm font-semibold text-primary-foreground transition-colors hover:bg-emerald active:scale-[0.98] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary focus-visible:ring-offset-2 disabled:cursor-not-allowed disabled:opacity-55"
            >
              {confirming ? (
                <Loader2 className="h-4 w-4 animate-spin" aria-hidden="true" />
              ) : (
                <ThumbsUp className="h-4 w-4" aria-hidden="true" />
              )}
              <span>{confirming ? "Mencatat konfirmasi..." : confirmLabel}</span>
            </button>

            {report.status === "resolved" ? (
              <button
                type="button"
                onClick={handleReopen}
                disabled={reopening}
                className="inline-flex w-full items-center justify-center gap-2 rounded-lg border border-outline-variant bg-surface-card px-4 py-2.5 text-sm font-semibold text-primary transition-colors hover:bg-emerald-container active:scale-[0.98] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary disabled:opacity-60"
              >
                {reopening ? (
                  <Loader2 className="h-4 w-4 animate-spin" aria-hidden="true" />
                ) : (
                  <RotateCcw className="h-4 w-4" aria-hidden="true" />
                )}
                <span>Buka Kembali Laporan</span>
              </button>
            ) : (
              <button
                type="button"
                onClick={() => (user ? setResolveOpen(true) : openLogin())}
                className="inline-flex w-full items-center justify-center gap-2 rounded-lg border border-outline-variant bg-surface-card px-4 py-2.5 text-sm font-semibold text-primary transition-colors hover:border-sage hover:bg-emerald-container active:scale-[0.98] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary"
              >
                <CheckCircle2 className="h-4 w-4" aria-hidden="true" />
                <span>Tandai Selesai</span>
              </button>
            )}

            <div className="flex justify-center pt-1">
              <button
                type="button"
                onClick={handleFlag}
                disabled={flagging}
                className="inline-flex items-center gap-1.5 rounded px-2 py-1 text-xs text-ink-muted underline underline-offset-2 transition-colors hover:text-terracotta-dark focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary disabled:opacity-60"
              >
                <Flag className="h-3.5 w-3.5" aria-hidden="true" />
                <span>{flagging ? "Mengirim..." : "Laporkan laporan ini"}</span>
              </button>
            </div>
          </section>

          <section
            aria-label="Linimasa aktivitas"
            className="flex flex-col gap-3 border-t border-outline-variant pt-4"
          >
            <div className="flex items-center justify-between gap-2">
              <h2 className="font-editorial text-lg font-semibold text-ink">Linimasa Aktivitas</h2>
              <span className="text-xs text-ink-muted tabular-nums">
                {formatDate(report.created_at)}
              </span>
            </div>
            <ol className="flex flex-col gap-3">
              {timeline.map((entry) => (
                <TimelineItem key={entry.id} entry={entry} />
              ))}
            </ol>
          </section>
        </div>
      </div>

      {resolveOpen ? (
        <ResolveModal report={report} onClose={() => setResolveOpen(false)} />
      ) : null}
    </div>
  );
}