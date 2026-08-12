import { useMemo, useState } from "react";
import { createFileRoute, useNavigate } from "@tanstack/react-router";
import {
  BadgeCheck,
  Check,
  CheckCircle2,
  Loader2,
  LogIn,
  LogOut,
  Mail,
  MapPin,
  Pencil,
  ShieldCheck,
  Sparkles,
  ThumbsUp,
  Trophy,
  UserRound,
  X,
  type LucideIcon,
} from "lucide-react";
import { toast } from "sonner";
import { useAuth } from "@/hooks/useAuth";
import { useReports } from "@/hooks/useReports";
import { DUMMY_CONTRIBUTORS } from "@/lib/dummyData";
import { formatNumber, initials } from "@/lib/format";
import type { Report } from "@/lib/types";
import ReportCard from "@/components/ReportCard";

export const Route = createFileRoute("/profil")({
  head: () => ({
    meta: [
      { title: "Profil Kontributor — TerraPin Unsri" },
      {
        name: "description",
        content:
          "Kelola profil kontributor, pantau perolehan poin, dan lihat riwayat laporan lingkungan kampus Universitas Sriwijaya.",
      },
      { property: "og:title", content: "Profil Kontributor — TerraPin Unsri" },
      {
        property: "og:description",
        content: "Ringkasan kontribusi, poin, dan riwayat laporan lingkungan di TerraPin.",
      },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary_large_image" },
    ],
  }),
  component: ProfilePage,
});

function GuestProfile({ onLogin, onDemo }: { onLogin: () => void; onDemo: () => void }) {
  return (
    <div className="min-h-0 flex-1 overflow-y-auto bg-surface">
      <div className="mx-auto flex w-full max-w-xl flex-col gap-5 px-4 py-8 sm:px-6">
        <section className="flex flex-col items-center gap-5 rounded-2xl border border-outline-variant bg-surface-card p-6 text-center shadow-soft sm:p-8">
          <span className="flex h-16 w-16 items-center justify-center rounded-full bg-emerald-container text-primary">
            <UserRound className="h-8 w-8" aria-hidden="true" />
          </span>
          <div className="flex flex-col gap-1.5">
            <h1 className="font-editorial text-2xl font-semibold text-ink">Profil Kontributor</h1>
            <p className="text-pretty text-sm text-ink-muted">
              Masuk untuk menyimpan poin, melacak riwayat laporan, dan muncul di papan peringkat
              kontributor TerraPin.
            </p>
          </div>

          <ul className="grid w-full gap-2 text-left sm:grid-cols-3">
            {[
              { icon: MapPin, label: "Lapor & pantau titik" },
              { icon: ThumbsUp, label: "Konfirmasi masalah" },
              { icon: Trophy, label: "Kumpulkan poin" },
            ].map((item) => {
              const Icon = item.icon;
              return (
                <li
                  key={item.label}
                  className="flex flex-col gap-1 rounded-xl border border-outline-variant bg-surface px-3 py-2.5"
                >
                  <Icon className="h-4 w-4 text-primary" aria-hidden="true" />
                  <span className="text-xs font-semibold text-ink">{item.label}</span>
                </li>
              );
            })}
          </ul>

          <div className="flex w-full flex-col gap-2">
            <button
              type="button"
              onClick={onLogin}
              className="inline-flex w-full items-center justify-center gap-2 rounded-lg bg-primary px-4 py-2.5 text-sm font-semibold text-primary-foreground transition-colors hover:bg-emerald active:scale-[0.98]"
            >
              <LogIn className="h-4 w-4" aria-hidden="true" />
              <span>Masuk atau Daftar</span>
            </button>
            <button
              type="button"
              onClick={onDemo}
              className="inline-flex w-full items-center justify-center gap-2 rounded-lg border border-outline-variant bg-surface px-4 py-2.5 text-sm font-semibold text-primary transition-colors hover:bg-emerald-container active:scale-[0.98]"
            >
              <Sparkles className="h-4 w-4" aria-hidden="true" />
              <span>Coba sebagai tamu demo</span>
            </button>
          </div>

          <p className="text-xs text-ink-muted">
            Pengunjung tetap bisa menjelajah peta dan membuka detail laporan tanpa masuk.
          </p>
        </section>
      </div>
    </div>
  );
}

function StatCard({ icon: Icon, value, label }: { icon: LucideIcon; value: number; label: string }) {
  return (
    <div className="flex flex-col gap-1 rounded-xl border border-outline-variant bg-surface-card p-3.5">
      <span className="inline-flex items-center gap-1.5 text-xs font-semibold text-ink-muted">
        <Icon className="h-3.5 w-3.5 text-primary" aria-hidden="true" />
        {label}
      </span>
      <span className="font-editorial text-2xl font-semibold text-ink tabular-nums">
        {formatNumber(value)}
      </span>
    </div>
  );
}

function ProfilePage() {
  const {
    user,
    isAuthenticated,
    isDemo,
    openLogin,
    demoLogin,
    updateProfile,
    requestLogout,
  } = useAuth();
  const { reports } = useReports();
  const navigate = useNavigate();

  const [editing, setEditing] = useState(false);
  const [name, setName] = useState("");
  const [nameError, setNameError] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);

  const myReports = useMemo(() => {
    if (!user) return [];
    return reports
      .filter((report) => report.user_id === user.id)
      .sort((a, b) => new Date(b.created_at).getTime() - new Date(a.created_at).getTime());
  }, [reports, user]);

  const stats = useMemo(() => {
    const resolved = myReports.filter((report) => report.status === "resolved").length;
    const verified = myReports.filter((report) => report.status === "verified").length;
    const confirmations = myReports.reduce(
      (total, report) => total + (report.confirmations_count || 0),
      0,
    );
    return { total: myReports.length, resolved, verified, confirmations };
  }, [myReports]);

  const rank = useMemo(() => {
    if (!user) return null;
    const scores = DUMMY_CONTRIBUTORS.map((contributor) => contributor.allTime);
    return scores.filter((score) => score > (user.points || 0)).length + 1;
  }, [user]);

  if (!isAuthenticated || !user) {
    return (
      <GuestProfile
        onLogin={openLogin}
        onDemo={() => {
          demoLogin();
          toast.success("Masuk sebagai tamu demo. Selamat menjelajah!");
        }}
      />
    );
  }

  const displayName = user.isAnonymous ? "Kontributor Anonim" : user.full_name;

  const startEditing = () => {
    setName(user.full_name || "");
    setNameError(null);
    setEditing(true);
  };

  const handleSave = async () => {
    const trimmed = name.trim();
    if (trimmed.length < 2 || trimmed.length > 50) {
      setNameError("Nama harus terdiri dari 2–50 karakter.");
      return;
    }
    setSaving(true);
    setNameError(null);
    const result = await updateProfile({ full_name: trimmed });
    setSaving(false);
    if (!result.ok) {
      const msg = result.error || "Gagal memperbarui profil.";
      setNameError(msg);
      toast.error(msg);
      return;
    }
    setEditing(false);
    toast.success("Nama profil berhasil diperbarui.");
  };

  const handleAnonymous = async (checked: boolean) => {
    await updateProfile({ isAnonymous: checked });
    toast.info(
      checked
        ? "Namamu akan tampil sebagai anonim di papan peringkat."
        : "Namamu kembali tampil di papan peringkat.",
    );
  };

  const openReport = (report: Report) => {
    void navigate({
      to: "/",
      search: {
        report: report.id,
        lat: report.latitude,
        lng: report.longitude,
        z: 17,
      },
    });
  };

  return (
    <div className="min-h-0 flex-1 overflow-y-auto bg-surface">
      <div className="mx-auto flex w-full max-w-3xl flex-col gap-6 px-4 py-6 sm:px-6 sm:py-8">
        <header className="flex flex-col gap-1">
          <span className="inline-flex items-center gap-1.5 text-xs font-semibold text-primary">
            <UserRound className="h-4 w-4" aria-hidden="true" />
            Profil
          </span>
          <h1 className="font-editorial text-3xl font-semibold tracking-tight text-ink sm:text-4xl">
            Kontribusi Kamu
          </h1>
        </header>

        <section
          aria-label="Ringkasan profil"
          className="flex flex-col gap-4 rounded-2xl border border-outline-variant bg-surface-card p-5 shadow-soft sm:p-6"
        >
          <div className="flex flex-wrap items-start justify-between gap-4">
            <div className="flex min-w-0 items-center gap-3.5">
              {user.avatar_url ? (
                <img
                  src={user.avatar_url}
                  alt=""
                  className="h-16 w-16 shrink-0 rounded-full border border-outline-variant object-cover"
                />
              ) : (
                <span className="flex h-16 w-16 shrink-0 items-center justify-center rounded-full bg-primary font-editorial text-xl font-semibold text-primary-foreground">
                  {initials(displayName)}
                </span>
              )}
              <div className="flex min-w-0 flex-col gap-1">
                <div className="flex flex-wrap items-center gap-2">
                  <h2 className="truncate font-editorial text-xl font-semibold text-ink">
                    {displayName}
                  </h2>
                  {isDemo ? (
                    <span className="rounded-full bg-amber-container px-2.5 py-0.5 text-[11px] font-semibold text-on-amber-container">
                      Demo
                    </span>
                  ) : (
                    <span className="inline-flex items-center gap-1 rounded-full bg-emerald-container px-2.5 py-0.5 text-[11px] font-semibold text-on-emerald-container">
                      <BadgeCheck className="h-3 w-3" aria-hidden="true" />
                      Terverifikasi
                    </span>
                  )}
                </div>
                {user.email ? (
                  <span className="inline-flex items-center gap-1.5 truncate text-xs text-ink-muted">
                    <Mail className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
                    {user.email}
                  </span>
                ) : null}
                {user.isAnonymous ? (
                  <span className="inline-flex items-center gap-1.5 text-xs text-ink-muted">
                    <ShieldCheck className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
                    Tampil anonim di papan peringkat
                  </span>
                ) : null}
              </div>
            </div>

            <div className="flex items-center gap-4">
              <div className="flex flex-col items-end">
                <span className="font-editorial text-3xl font-semibold text-primary tabular-nums">
                  {formatNumber(user.points || 0)}
                </span>
                <span className="text-xs text-ink-muted">poin</span>
              </div>
              {rank ? (
                <div className="flex flex-col items-end border-l border-outline-variant pl-4">
                  <span className="inline-flex items-center gap-1 font-editorial text-xl font-semibold text-ink tabular-nums">
                    <Trophy className="h-4 w-4 text-amber-dark" aria-hidden="true" />#{rank}
                  </span>
                  <span className="text-xs text-ink-muted">peringkat</span>
                </div>
              ) : null}
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2 border-t border-outline-variant pt-4">
            {editing ? (
              <div className="flex w-full flex-col gap-2 sm:w-auto">
                <div className="flex flex-col gap-2 sm:flex-row sm:items-center">
                  <label htmlFor="edit-nama" className="sr-only">
                    Nama tampilan
                  </label>
                  <input
                    id="edit-nama"
                    type="text"
                    value={name}
                    maxLength={50}
                    onChange={(event) => {
                      setName(event.target.value);
                      setNameError(null);
                    }}
                    className="w-full rounded-lg border border-outline-variant bg-surface px-3 py-2 text-sm text-ink focus:border-primary focus:outline-none focus:ring-1 focus:ring-primary sm:w-64"
                  />
                  <div className="flex gap-2">
                    <button
                      type="button"
                      onClick={handleSave}
                      disabled={saving}
                      className="inline-flex items-center gap-1.5 rounded-lg bg-primary px-3 py-2 text-xs font-semibold text-primary-foreground transition-colors hover:bg-emerald disabled:opacity-60"
                    >
                      {saving ? (
                        <Loader2 className="h-3.5 w-3.5 animate-spin" aria-hidden="true" />
                      ) : (
                        <Check className="h-3.5 w-3.5" aria-hidden="true" />
                      )}
                      <span>{saving ? "Menyimpan..." : "Simpan"}</span>
                    </button>
                    <button
                      type="button"
                      onClick={() => setEditing(false)}
                      className="inline-flex items-center gap-1 rounded-lg border border-outline-variant bg-surface px-3 py-2 text-xs font-semibold text-ink-muted transition-colors hover:bg-surface-low"
                    >
                      <X className="h-3.5 w-3.5" aria-hidden="true" />
                      <span>Batal</span>
                    </button>
                  </div>
                </div>
                {nameError ? (
                  <p className="text-xs text-terracotta-dark" role="alert">
                    {nameError}
                  </p>
                ) : null}
              </div>
            ) : (
              <button
                type="button"
                onClick={startEditing}
                className="inline-flex items-center gap-1.5 rounded-lg border border-outline-variant bg-surface px-3 py-2 text-xs font-semibold text-primary transition-colors hover:bg-emerald-container active:scale-[0.98]"
              >
                <Pencil className="h-3.5 w-3.5" aria-hidden="true" />
                <span>Ubah nama</span>
              </button>
            )}

            <button
              type="button"
              onClick={requestLogout}
              className="ml-auto inline-flex items-center gap-1.5 rounded-lg border border-outline-variant bg-surface px-3 py-2 text-xs font-semibold text-terracotta-dark transition-colors hover:bg-terracotta-container active:scale-[0.98]"
            >
              <LogOut className="h-3.5 w-3.5" aria-hidden="true" />
              <span>Keluar</span>
            </button>
          </div>
        </section>

        {isDemo ? (
          <section className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-amber/40 bg-amber-container/50 p-4">
            <div className="flex items-start gap-2.5">
              <Sparkles className="mt-0.5 h-4 w-4 shrink-0 text-amber-dark" aria-hidden="true" />
              <p className="text-xs leading-relaxed text-on-amber-container">
                Kamu masuk sebagai tamu demo. Poin dan laporan tersimpan di perangkat ini. Masuk
                dengan akun untuk menyinkronkan ke Supabase eksternal.
              </p>
            </div>
            <button
              type="button"
              onClick={openLogin}
              className="rounded-lg border border-amber/50 bg-surface px-3 py-1.5 text-xs font-semibold text-amber-dark transition-colors hover:bg-surface-low"
            >
              Masuk dengan akun
            </button>
          </section>
        ) : null}

        <section aria-label="Statistik kontribusi" className="grid grid-cols-2 gap-3 sm:grid-cols-4">
          <StatCard icon={MapPin} value={stats.total} label="Laporan" />
          <StatCard icon={CheckCircle2} value={stats.resolved} label="Teratasi" />
          <StatCard icon={BadgeCheck} value={stats.verified} label="Terverifikasi" />
          <StatCard icon={ThumbsUp} value={stats.confirmations} label="Konfirmasi diterima" />
        </section>

        <section
          aria-label="Preferensi privasi"
          className="rounded-xl border border-outline-variant bg-surface-card p-4"
        >
          <label className="flex cursor-pointer items-center justify-between gap-4">
            <input
              type="checkbox"
              checked={Boolean(user.isAnonymous)}
              onChange={(event) => void handleAnonymous(event.target.checked)}
              className="sr-only"
            />
            <div className="flex items-start gap-3">
              <ShieldCheck className="mt-0.5 h-5 w-5 shrink-0 text-primary" aria-hidden="true" />
              <div className="flex flex-col gap-0.5">
                <span className="text-sm font-semibold text-ink">
                  Tampil anonim di papan peringkat
                </span>
                <span className="text-xs text-ink-muted">
                  Namamu diganti “Kontributor Anonim”. Statistik dan poin tetap dihitung.
                </span>
              </div>
            </div>
            <span
              className={`relative h-6 w-11 shrink-0 rounded-full transition-colors ${
                user.isAnonymous ? "bg-primary" : "bg-outline-variant"
              }`}
              aria-hidden="true"
            >
              <span
                className={`absolute left-0.5 top-0.5 h-5 w-5 rounded-full bg-surface-card shadow transition-transform ${
                  user.isAnonymous ? "translate-x-5" : "translate-x-0"
                }`}
              />
            </span>
          </label>
        </section>

        <section aria-label="Riwayat laporan saya">
          <div className="mb-3 flex items-center justify-between gap-2">
            <h2 className="font-editorial text-xl font-semibold text-ink">Riwayat Laporan</h2>
            <span className="text-xs text-ink-muted tabular-nums">{stats.total} laporan</span>
          </div>

          {myReports.length === 0 ? (
            <div className="flex flex-col items-center gap-3 rounded-xl border border-dashed border-sage bg-surface-card px-4 py-8 text-center">
              <span className="flex h-11 w-11 items-center justify-center rounded-full bg-emerald-container text-primary">
                <MapPin className="h-5 w-5" aria-hidden="true" />
              </span>
              <div className="flex flex-col gap-1">
                <p className="text-sm font-semibold text-ink">Belum ada laporan</p>
                <p className="text-xs text-ink-muted">
                  Mulai petakan masalah lingkungan pertama di sekitar kampus.
                </p>
              </div>
              <button
                type="button"
                onClick={() => void navigate({ to: "/" })}
                className="inline-flex items-center gap-1.5 rounded-lg bg-primary px-3.5 py-2 text-xs font-semibold text-primary-foreground transition-colors hover:bg-emerald"
              >
                <MapPin className="h-3.5 w-3.5" aria-hidden="true" />
                <span>Buka Peta</span>
              </button>
            </div>
          ) : (
            <div className="flex flex-col gap-3">
              {myReports.map((report) => (
                <ReportCard key={report.id} report={report} onClick={openReport} />
              ))}
            </div>
          )}
        </section>
      </div>
    </div>
  );
}