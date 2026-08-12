import { useEffect, useMemo, useState } from "react";
import { createFileRoute } from "@tanstack/react-router";
import { Crown, LogIn, Medal, Sparkles, Trophy } from "lucide-react";
import { useAuth } from "@/hooks/useAuth";
import { DUMMY_CONTRIBUTORS } from "@/lib/dummyData";
import { formatNumber, initials } from "@/lib/format";
import { isSupabaseConfigured, supabase } from "@/lib/supabaseClient";

export const Route = createFileRoute("/peringkat")({
  head: () => ({
    meta: [
      { title: "Peringkat Kontributor — TerraPin Unsri" },
      {
        name: "description",
        content:
          "Lihat papan peringkat kontributor paling aktif memetakan dan menyelesaikan isu lingkungan di kampus Universitas Sriwijaya.",
      },
      { property: "og:title", content: "Peringkat Kontributor — TerraPin Unsri" },
      {
        property: "og:description",
        content: "Pahlawan lingkungan kampus Universitas Sriwijaya (Indralaya & Timbangan).",
      },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary_large_image" },
    ],
  }),
  component: LeaderboardPage,
});

interface LeaderboardEntry {
  id: string;
  name: string;
  faculty: string;
  points: number;
  isCurrentUser: boolean;
}

function SegmentedTabs({
  period,
  onChange,
}: {
  period: "weekly" | "allTime";
  onChange: (next: "weekly" | "allTime") => void;
}) {
  return (
    <div
      className="inline-flex items-center rounded-full border border-outline-variant bg-surface-card p-1"
      role="tablist"
      aria-label="Pilih periode peringkat"
    >
      {(
        [
          { id: "weekly", label: "Mingguan" },
          { id: "allTime", label: "Sepanjang Waktu" },
        ] as const
      ).map((tab) => (
        <button
          key={tab.id}
          type="button"
          role="tab"
          aria-selected={period === tab.id}
          onClick={() => onChange(tab.id)}
          className={`rounded-full px-3.5 py-1.5 text-xs font-semibold transition-colors ${
            period === tab.id
              ? "bg-primary text-primary-foreground"
              : "text-ink-muted hover:text-ink"
          }`}
        >
          {tab.label}
        </button>
      ))}
    </div>
  );
}

const PODIUM_STYLES = {
  1: {
    wrapper: "border-amber/50 bg-amber-container/40",
    pedestal: "bg-amber-container text-on-amber-container",
    ring: "ring-amber/40",
    icon: Crown,
    height: "h-28",
  },
  2: {
    wrapper: "border-sage bg-surface-card",
    pedestal: "bg-surface-low text-ink",
    ring: "ring-sage/40",
    icon: Medal,
    height: "h-20",
  },
  3: {
    wrapper: "border-terracotta/40 bg-surface-card",
    pedestal: "bg-terracotta-container text-on-terracotta-container",
    ring: "ring-terracotta/30",
    icon: Medal,
    height: "h-14",
  },
} as const;

function PodiumSpot({ entry, place }: { entry: LeaderboardEntry; place: 1 | 2 | 3 }) {
  const style = PODIUM_STYLES[place];
  const Icon = style.icon;
  const isFirst = place === 1;

  return (
    <div className="flex flex-1 flex-col items-center justify-end gap-2">
      <div
        className={`flex flex-col items-center gap-1 rounded-xl border p-3 text-center ${style.wrapper} ${
          isFirst ? "w-full max-w-[168px]" : "w-full max-w-[150px]"
        }`}
      >
        <span className="inline-flex items-center gap-1 text-[11px] font-semibold text-ink-muted">
          <Icon
            className={`h-4 w-4 ${isFirst ? "text-amber-dark" : "text-ink-muted"}`}
            aria-hidden="true"
          />
          #{place}
        </span>
        <span
          className={`flex items-center justify-center rounded-full bg-primary font-semibold text-primary-foreground ring-2 ${style.ring} ${
            isFirst ? "h-12 w-12 text-sm" : "h-10 w-10 text-xs"
          }`}
        >
          {initials(entry.name)}
        </span>
        <span className="line-clamp-2 max-w-full text-sm font-semibold text-ink">{entry.name}</span>
        <span className="max-w-full truncate text-xs text-ink-muted">{entry.faculty}</span>
        <span className="font-editorial text-xl font-semibold text-primary tabular-nums">
          {formatNumber(entry.points)}
        </span>
      </div>
      <div
        className={`flex w-full max-w-[150px] items-start justify-center rounded-t-xl pt-2 font-editorial text-xl font-semibold tabular-nums ${style.pedestal} ${style.height}`}
        aria-hidden="true"
      >
        {place}
      </div>
    </div>
  );
}

function RankRow({ entry, rank }: { entry: LeaderboardEntry; rank: number }) {
  return (
    <li
      className={`flex items-center gap-3 rounded-xl border p-3 ${
        entry.isCurrentUser
          ? "border-sage bg-emerald-container/60"
          : "border-outline-variant bg-surface-card"
      }`}
    >
      <span className="w-7 shrink-0 text-center font-editorial text-lg font-semibold text-ink-muted tabular-nums">
        {rank}
      </span>
      <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-full bg-surface-low text-xs font-semibold text-ink">
        {initials(entry.name)}
      </span>
      <div className="flex min-w-0 flex-1 flex-col">
        <span className="flex items-center gap-2">
          <span className="truncate text-sm font-semibold text-ink">{entry.name}</span>
          {entry.isCurrentUser ? (
            <span className="shrink-0 rounded-full bg-primary px-2 py-0.5 text-[11px] font-semibold text-primary-foreground">
              Kamu
            </span>
          ) : null}
        </span>
        <span className="truncate text-xs text-ink-muted">{entry.faculty}</span>
      </div>
      <span className="shrink-0 font-editorial text-lg font-semibold text-primary tabular-nums">
        {formatNumber(entry.points)}
      </span>
    </li>
  );
}

function LeaderboardPage() {
  const { user, isAuthenticated, isDemo, openLogin } = useAuth();
  const [period, setPeriod] = useState<"weekly" | "allTime">("weekly");
  const [remoteProfiles, setRemoteProfiles] = useState<LeaderboardEntry[] | null>(null);

  useEffect(() => {
    if (!isSupabaseConfigured || !supabase) return;
    let active = true;
    void (async () => {
      try {
        const { data, error } = await supabase
          .from("profiles")
          .select("id, full_name, points")
          .order("points", { ascending: false })
          .limit(20);
        if (!active || error || !Array.isArray(data) || data.length === 0) return;
        const mapped: LeaderboardEntry[] = data.map((row) => ({
          id: String(row.id),
          name: String(row.full_name || "Kontributor TerraPin"),
          faculty: "Kontributor Unsri",
          points: Number(row.points) || 0,
          isCurrentUser: Boolean(user && row.id === user.id),
        }));
        setRemoteProfiles(mapped);
      } catch {
        /* keep fallback */
      }
    })();
    return () => {
      active = false;
    };
  }, [user]);

  const entries = useMemo<LeaderboardEntry[]>(() => {
    if (remoteProfiles && remoteProfiles.length >= 3) {
      return remoteProfiles
        .map((entry) => ({
          ...entry,
          name:
            entry.isCurrentUser && user?.isAnonymous ? "Kontributor Anonim" : entry.name,
        }))
        .sort((a, b) => b.points - a.points);
    }

    const base: LeaderboardEntry[] = DUMMY_CONTRIBUTORS.map((contributor) => ({
      id: contributor.id,
      name: contributor.name,
      faculty: contributor.faculty,
      points: period === "weekly" ? contributor.weekly : contributor.allTime,
      isCurrentUser: false,
    }));

    if (isAuthenticated && user) {
      base.push({
        id: user.id,
        name: user.isAnonymous ? "Kontributor Anonim" : user.full_name,
        faculty: isDemo ? "Tamu demo" : "Kontributor TerraPin",
        points: user.points || 0,
        isCurrentUser: true,
      });
    }

    return base.sort((a, b) => b.points - a.points);
  }, [remoteProfiles, period, isAuthenticated, user, isDemo]);

  const top = entries.slice(0, 20);
  const podium = top.slice(0, 3);
  const rest = top.slice(3);
  const currentRank = entries.findIndex((entry) => entry.isCurrentUser);
  const currentUserEntry = currentRank >= 0 ? entries[currentRank] : null;

  return (
    <div className="min-h-0 flex-1 overflow-y-auto bg-surface">
      <div className="mx-auto flex w-full max-w-3xl flex-col gap-6 px-4 py-6 sm:px-6 sm:py-8">
        <header className="flex flex-col gap-3">
          <div className="flex flex-wrap items-end justify-between gap-4">
            <div className="flex flex-col gap-1">
              <span className="inline-flex items-center gap-1.5 text-xs font-semibold text-primary">
                <Trophy className="h-4 w-4" aria-hidden="true" />
                Peringkat Kontributor
              </span>
              <h1 className="font-editorial text-3xl font-semibold tracking-tight text-ink sm:text-4xl">
                Pahlawan Lingkungan Kampus
              </h1>
              <p className="max-w-xl text-pretty text-sm text-ink-muted">
                Setiap laporan, konfirmasi warga, bonus terverifikasi, dan bukti penyelesaian
                menambah poin secara otomatis.
              </p>
            </div>
            <SegmentedTabs period={period} onChange={setPeriod} />
          </div>
        </header>

        <section
          aria-label="Tiga kontributor teratas"
          className="flex items-end justify-center gap-2 rounded-2xl border border-outline-variant bg-surface-low p-4 sm:gap-4 sm:p-5"
        >
          {podium[1] ? <PodiumSpot entry={podium[1]} place={2} /> : null}
          {podium[0] ? <PodiumSpot entry={podium[0]} place={1} /> : null}
          {podium[2] ? <PodiumSpot entry={podium[2]} place={3} /> : null}
        </section>

        {isAuthenticated && currentUserEntry ? (
          <section
            aria-label="Posisi kamu"
            className="flex items-center justify-between gap-4 rounded-xl border border-sage bg-emerald-container px-4 py-3"
          >
            <div className="flex items-center gap-3">
              <span className="flex h-10 w-10 items-center justify-center rounded-full bg-primary text-xs font-semibold text-primary-foreground">
                {initials(currentUserEntry.name)}
              </span>
              <div className="flex flex-col">
                <span className="text-sm font-semibold text-on-emerald-container">
                  Posisi kamu #{currentRank + 1}
                </span>
                <span className="text-xs text-on-emerald-container/80">
                  {isDemo
                    ? "Mode demo — poin tersimpan di perangkat ini"
                    : "Poin dihitung otomatis oleh trigger Supabase"}
                </span>
              </div>
            </div>
            <span className="font-editorial text-2xl font-semibold text-primary tabular-nums">
              {formatNumber(currentUserEntry.points)}
            </span>
          </section>
        ) : (
          <section className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-outline-variant bg-surface-card px-4 py-3">
            <div className="flex items-center gap-3">
              <span className="flex h-9 w-9 items-center justify-center rounded-full bg-emerald-container text-primary">
                <Sparkles className="h-4 w-4" aria-hidden="true" />
              </span>
              <p className="max-w-sm text-sm text-ink-muted">
                Masuk untuk mengumpulkan poin dan melihat posisimu di papan peringkat.
              </p>
            </div>
            <button
              type="button"
              onClick={openLogin}
              className="inline-flex items-center gap-1.5 rounded-lg border border-outline-variant bg-surface px-3.5 py-2 text-xs font-semibold text-primary transition-colors hover:bg-emerald-container"
            >
              <LogIn className="h-4 w-4" aria-hidden="true" />
              <span>Masuk</span>
            </button>
          </section>
        )}

        <section aria-label={`Peringkat ${period === "weekly" ? "mingguan" : "sepanjang waktu"}`}>
          <div className="mb-3 flex items-center justify-between gap-2">
            <h2 className="font-editorial text-xl font-semibold text-ink">
              {period === "weekly" ? "Papan Mingguan" : "Papan Sepanjang Waktu"}
            </h2>
            <span className="text-xs text-ink-muted">20 teratas</span>
          </div>
          <ol className="flex flex-col gap-2">
            {rest.map((entry, index) => (
              <RankRow key={entry.id} entry={entry} rank={index + 4} />
            ))}
          </ol>
        </section>

        <section
          aria-label="Cara mengumpulkan poin"
          className="rounded-xl border border-outline-variant bg-surface-card p-5"
        >
          <h2 className="mb-3 font-editorial text-lg font-semibold text-ink">
            Cara Mengumpulkan Poin
          </h2>
          <ul className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
            {[
              { label: "Laporan valid", value: "+10", note: "dipublikasikan dengan foto" },
              { label: "Konfirmasi warga", value: "+2", note: "per laporan berbeda" },
              { label: "Bonus terverifikasi", value: "+5", note: "saat laporan capai 3 konfirmasi" },
              { label: "Tandai selesai", value: "+15", note: "dengan foto bukti penanganan" },
            ].map((item) => (
              <li
                key={item.label}
                className="flex flex-col gap-0.5 rounded-lg border border-outline-variant bg-surface px-3.5 py-3"
              >
                <span className="font-editorial text-xl font-semibold text-primary tabular-nums">
                  {item.value}
                </span>
                <span className="text-xs font-semibold text-ink">{item.label}</span>
                <span className="text-xs text-ink-muted">{item.note}</span>
              </li>
            ))}
          </ul>
        </section>
      </div>
    </div>
  );
}