import { useEffect, useState } from "react";
import { useNavigate } from "@tanstack/react-router";
import { Loader2, LogOut } from "lucide-react";
import { toast } from "sonner";
import { useAuth } from "@/hooks/useAuth";

export default function LogoutConfirmDialog() {
  const { logoutConfirmOpen, cancelLogout, signOut, user } = useAuth();
  const navigate = useNavigate();
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    if (!logoutConfirmOpen) return;
    const onKey = (event: KeyboardEvent) => {
      if (event.key === "Escape" && !busy) cancelLogout();
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [logoutConfirmOpen, busy, cancelLogout]);

  if (!logoutConfirmOpen) return null;

  const handleConfirm = async () => {
    setBusy(true);
    const result = await signOut();
    setBusy(false);
    if (!result.ok) {
      toast.error(result.error || "Gagal keluar dari akun.");
      return;
    }
    toast.success("Berhasil keluar");
    void navigate({ to: "/" });
  };

  return (
    <div className="fixed inset-0 z-[2200] flex items-center justify-center p-4">
      <button
        type="button"
        aria-label="Tutup konfirmasi keluar"
        onClick={() => {
          if (!busy) cancelLogout();
        }}
        className="absolute inset-0 bg-ink/40 backdrop-blur-[1px]"
      />
      <section
        role="alertdialog"
        aria-modal="true"
        aria-labelledby="logout-confirm-title"
        aria-describedby="logout-confirm-desc"
        className="animate-pop-in relative z-10 w-full max-w-sm rounded-2xl border border-outline-variant bg-surface-card p-6 shadow-soft"
      >
        <div className="flex items-start gap-3">
          <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-full bg-terracotta-container text-terracotta-dark">
            <LogOut className="h-5 w-5" aria-hidden="true" />
          </span>
          <div className="flex flex-col gap-1">
            <h2
              id="logout-confirm-title"
              className="font-editorial text-lg font-semibold text-ink"
            >
              Yakin ingin keluar dari akun?
            </h2>
            <p id="logout-confirm-desc" className="text-sm leading-relaxed text-ink-muted">
              Sesi {user?.email ? `(${user.email})` : "kamu"} akan diakhiri. Kamu tetap dapat
              menjelajahi peta sebagai tamu.
            </p>
          </div>
        </div>

        <div className="mt-6 flex items-center justify-end gap-2">
          <button
            type="button"
            onClick={cancelLogout}
            disabled={busy}
            className="inline-flex items-center justify-center rounded-lg border border-outline-variant bg-surface px-4 py-2 text-sm font-semibold text-ink transition-colors hover:bg-surface-low active:scale-[0.98] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary disabled:opacity-60"
          >
            Batal
          </button>
          <button
            type="button"
            onClick={handleConfirm}
            disabled={busy}
            className="inline-flex items-center justify-center gap-2 rounded-lg bg-terracotta px-4 py-2 text-sm font-semibold text-destructive-foreground transition-colors hover:bg-terracotta-dark active:scale-[0.98] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-terracotta disabled:opacity-60"
          >
            {busy ? <Loader2 className="h-4 w-4 animate-spin" aria-hidden="true" /> : null}
            <span>{busy ? "Keluar..." : "Ya, Keluar"}</span>
          </button>
        </div>
      </section>
    </div>
  );
}