import { Link } from "@tanstack/react-router";
import { LogIn, LogOut, Map as MapIcon, MapPin, Trophy, UserRound } from "lucide-react";
import { useAuth } from "@/hooks/useAuth";
import { initials } from "@/lib/format";
import ImpactCounter from "./ImpactCounter";

const NAV = [
  { to: "/" as const, label: "Peta", icon: MapIcon, exact: true },
  { to: "/peringkat" as const, label: "Peringkat", icon: Trophy, exact: false },
  { to: "/profil" as const, label: "Profil", icon: UserRound, exact: false },
];

export default function Header() {
  const { user, isAuthenticated, openLogin, requestLogout } = useAuth();

  return (
    <header className="z-50 flex h-16 shrink-0 items-center justify-between gap-3 border-b border-outline-variant bg-surface-card px-4 sm:px-6">
      <div className="flex min-w-0 items-center gap-3">
        <Link
          to="/"
          className="flex items-center gap-2.5 rounded-lg transition-opacity hover:opacity-90 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary"
        >
          <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg bg-emerald-container text-primary">
            <MapPin className="h-5 w-5" aria-hidden="true" />
          </span>
          <span className="font-editorial text-xl font-semibold tracking-tight text-ink">
            TerraPin
          </span>
        </Link>
        <span className="hidden h-5 w-px bg-outline-variant xl:inline-block" aria-hidden="true" />
        <p className="hidden truncate text-xs text-ink-muted xl:block">
          Peta Laporan Lingkungan Kampus Unsri Indralaya &amp; Timbangan
        </p>
      </div>

      <div className="flex shrink-0 items-center gap-2 sm:gap-4">
        <ImpactCounter className="hidden lg:flex" />

        <nav className="flex items-center gap-1" aria-label="Navigasi utama">
          {NAV.map((item) => {
            const Icon = item.icon;
            return (
              <Link
                key={item.to}
                to={item.to}
                activeOptions={{ exact: item.exact }}
                activeProps={{
                  className: "bg-emerald-container text-primary",
                }}
                inactiveProps={{
                  className: "text-ink-muted hover:bg-surface-low hover:text-ink",
                }}
                className="inline-flex items-center gap-1.5 rounded-lg px-2.5 py-2 text-sm font-semibold transition-colors active:scale-[0.98] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary"
              >
                <Icon className="h-4 w-4" aria-hidden="true" />
                <span className="hidden sm:inline">{item.label}</span>
              </Link>
            );
          })}
        </nav>

        <span className="h-5 w-px bg-outline-variant" aria-hidden="true" />

        {isAuthenticated && user ? (
          <div className="flex items-center gap-1.5">
            <Link
              to="/profil"
              className="inline-flex items-center gap-2 rounded-lg px-1.5 py-1 transition-colors hover:bg-surface-low focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary"
              aria-label="Buka profil saya"
            >
              <span className="flex h-8 w-8 items-center justify-center rounded-full bg-primary text-xs font-semibold text-primary-foreground">
                {initials(user.full_name)}
              </span>
              <span className="hidden flex-col leading-tight sm:flex">
                <span className="max-w-[120px] truncate text-xs font-semibold text-ink">
                  {user.full_name}
                </span>
                <span className="text-[11px] text-ink-muted tabular-nums">{user.points} poin</span>
              </span>
            </Link>
            <button
              type="button"
              onClick={requestLogout}
              aria-label="Keluar dari akun"
              title="Keluar"
              className="inline-flex h-8 w-8 items-center justify-center rounded-lg text-ink-muted transition-colors hover:bg-terracotta-container hover:text-terracotta-dark active:scale-95 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary"
            >
              <LogOut className="h-4 w-4" aria-hidden="true" />
            </button>
          </div>
        ) : (
          <button
            type="button"
            onClick={openLogin}
            className="inline-flex items-center justify-center gap-1.5 rounded-lg border border-outline-variant bg-surface-card px-3 py-2 text-sm font-semibold text-primary transition-colors hover:border-sage hover:bg-emerald-container active:scale-[0.98] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary sm:px-4"
          >
            <LogIn className="h-4 w-4" aria-hidden="true" />
            <span>Masuk</span>
          </button>
        )}
      </div>
    </header>
  );
}