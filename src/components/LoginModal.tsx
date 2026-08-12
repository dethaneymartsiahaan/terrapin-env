import { useEffect, useState, type FormEvent } from "react";
import { Loader2, LogIn, Mail, MapPin, UserPlus, X } from "lucide-react";
import { toast } from "sonner";
import { useAuth } from "@/hooks/useAuth";
import { isSupabaseConfigured } from "@/lib/supabaseClient";

function GoogleMark() {
  return (
    <svg viewBox="0 0 24 24" className="h-4 w-4" aria-hidden="true">
      <path
        fill="#4285F4"
        d="M23.5 12.27c0-.79-.07-1.54-.2-2.27H12v4.3h6.46a5.53 5.53 0 0 1-2.4 3.63v3h3.88c2.27-2.09 3.56-5.17 3.56-8.66Z"
      />
      <path
        fill="#34A853"
        d="M12 24c3.24 0 5.96-1.08 7.94-2.91l-3.88-3c-1.08.72-2.45 1.15-4.06 1.15-3.13 0-5.78-2.11-6.73-4.95H1.28v3.09A12 12 0 0 0 12 24Z"
      />
      <path
        fill="#FBBC05"
        d="M5.27 14.29a7.2 7.2 0 0 1 0-4.58V6.62H1.28a12 12 0 0 0 0 10.76l3.99-3.09Z"
      />
      <path
        fill="#EA4335"
        d="M12 4.75c1.76 0 3.34.6 4.58 1.79l3.44-3.44C17.95 1.19 15.24 0 12 0A12 12 0 0 0 1.28 6.62l3.99 3.09C6.22 6.86 8.87 4.75 12 4.75Z"
      />
    </svg>
  );
}

const EMAIL_REGEX = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

export default function LoginModal() {
  const {
    loginOpen,
    closeLogin,
    signInWithGoogle,
    signInWithEmail,
    demoLogin,
    authLoading,
  } = useAuth();

  const [mode, setMode] = useState<"signin" | "signup">("signin");
  const [fullName, setFullName] = useState("");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [fieldErrors, setFieldErrors] = useState<{
    fullName?: string | undefined;
    email?: string | undefined;
    password?: string | undefined;
  }>({});
  const [formError, setFormError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    if (!loginOpen) return;
    const onKey = (event: KeyboardEvent) => {
      if (event.key === "Escape") closeLogin();
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [loginOpen, closeLogin]);

  useEffect(() => {
    if (loginOpen) {
      setFormError(null);
      setFieldErrors({});
      setBusy(false);
    }
  }, [loginOpen, mode]);

  if (!loginOpen) return null;

  const validate = () => {
    const nextErrors: { fullName?: string; email?: string; password?: string } = {};
    const trimmedEmail = email.trim();

    if (mode === "signup" && fullName.trim().length > 0 && fullName.trim().length < 2) {
      nextErrors.fullName = "Nama lengkap minimal 2 karakter.";
    }
    if (!trimmedEmail) {
      nextErrors.email = "Email wajib diisi (contoh: nama@student.unsri.ac.id).";
    } else if (!EMAIL_REGEX.test(trimmedEmail)) {
      nextErrors.email = "Format email tidak valid.";
    }
    if (!password) {
      nextErrors.password = "Kata sandi wajib diisi.";
    } else if (password.length < 6) {
      nextErrors.password = "Kata sandi minimal 6 karakter.";
    }

    setFieldErrors(nextErrors);
    return Object.keys(nextErrors).length === 0;
  };

  const handleSubmit = async (event: FormEvent) => {
    event.preventDefault();
    setFormError(null);
    if (!validate()) return;

    setBusy(true);
    const result = await signInWithEmail({
      email: email.trim(),
      password,
      ...(fullName.trim() ? { fullName: fullName.trim() } : {}),
      mode,
    });
    setBusy(false);

    if (!result.ok) {
      if (result.message) {
        toast.info(result.message);
        setMode("signin");
      } else {
        const errMsg = result.error || "Terjadi kesalahan saat memproses akun.";
        setFormError(errMsg);
        toast.error(errMsg);
      }
      return;
    }

    toast.success(
      mode === "signup"
        ? "Akun berhasil dibuat. Selamat bergabung di TerraPin!"
        : "Berhasil masuk. Selamat berkontribusi!",
    );
  };

  const handleGoogle = async () => {
    setFormError(null);
    setBusy(true);
    const result = await signInWithGoogle();
    setBusy(false);
    if (!result.ok) {
      const errMsg = result.error || "Gagal masuk dengan Google.";
      setFormError(errMsg);
      toast.error(errMsg);
    } else if (!isSupabaseConfigured) {
      toast.success("Masuk dalam mode demo lokal.");
    }
  };

  const handleDemo = () => {
    demoLogin({ full_name: "Tamu TerraPin" });
    toast.success("Masuk sebagai tamu demo. Jelajahi dan coba semua fitur!");
  };

  const isLoading = busy || authLoading;

  return (
    <div className="fixed inset-0 z-[2100] flex items-center justify-center p-4">
      <button
        type="button"
        aria-label="Tutup dialog masuk"
        onClick={closeLogin}
        className="absolute inset-0 bg-ink/40 backdrop-blur-[1px]"
      />
      <section
        role="dialog"
        aria-modal="true"
        aria-labelledby="login-title"
        className="animate-pop-in relative z-10 w-full max-w-sm rounded-2xl border border-outline-variant bg-surface p-6 shadow-soft"
      >
        <button
          type="button"
          onClick={closeLogin}
          aria-label="Tutup"
          className="absolute right-3 top-3 inline-flex h-8 w-8 items-center justify-center rounded-lg text-ink-muted transition-colors hover:bg-surface-low hover:text-ink focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary"
        >
          <X className="h-4 w-4" aria-hidden="true" />
        </button>

        <div className="mb-5 flex flex-col items-center gap-2 text-center">
          <span className="flex h-11 w-11 items-center justify-center rounded-full bg-emerald-container text-primary">
            <MapPin className="h-5 w-5" aria-hidden="true" />
          </span>
          <h1 id="login-title" className="font-editorial text-xl font-semibold text-ink">
            {mode === "signin" ? "Masuk ke TerraPin" : "Daftar Akun TerraPin"}
          </h1>
          <p className="text-xs leading-relaxed text-ink-muted">
            Masuk untuk melapor, mengonfirmasi laporan warga, dan mencatat bukti penyelesaian.
          </p>
        </div>

        <div
          role="tablist"
          aria-label="Mode autentikasi"
          className="mb-4 grid grid-cols-2 rounded-xl border border-outline-variant bg-surface-low p-1"
        >
          {[
            { id: "signin" as const, label: "Masuk" },
            { id: "signup" as const, label: "Daftar" },
          ].map((tab) => (
            <button
              key={tab.id}
              type="button"
              role="tab"
              aria-selected={mode === tab.id}
              onClick={() => setMode(tab.id)}
              className={`rounded-lg py-1.5 text-xs font-semibold transition-colors ${
                mode === tab.id
                  ? "bg-surface-card text-primary shadow-xs"
                  : "text-ink-muted hover:text-ink"
              }`}
            >
              {tab.label}
            </button>
          ))}
        </div>

        <form onSubmit={handleSubmit} noValidate className="flex flex-col gap-3.5">
          {mode === "signup" ? (
            <div className="flex flex-col gap-1">
              <label htmlFor="login-fullname" className="text-xs font-semibold text-ink">
                Nama lengkap <span className="font-normal text-ink-muted">(opsional)</span>
              </label>
              <input
                id="login-fullname"
                type="text"
                autoComplete="name"
                value={fullName}
                onChange={(e) => {
                  setFullName(e.target.value);
                  setFieldErrors((prev) => ({ ...prev, fullName: undefined }));
                }}
                placeholder="Contoh: Alya Nabila"
                className="w-full rounded-lg border border-outline-variant bg-surface-card px-3 py-2 text-sm text-ink placeholder:text-ink-muted focus:border-primary focus:outline-none focus:ring-1 focus:ring-primary"
              />
              {fieldErrors.fullName ? (
                <p className="text-xs text-terracotta-dark" role="alert">
                  {fieldErrors.fullName}
                </p>
              ) : null}
            </div>
          ) : null}

          <div className="flex flex-col gap-1">
            <label htmlFor="login-email" className="text-xs font-semibold text-ink">
              Email kampus atau pribadi
            </label>
            <div
              className={`flex items-center gap-2 rounded-lg border bg-surface-card px-3 focus-within:ring-1 ${
                fieldErrors.email
                  ? "border-terracotta focus-within:border-terracotta focus-within:ring-terracotta"
                  : "border-outline-variant focus-within:border-primary focus-within:ring-primary"
              }`}
            >
              <Mail className="h-4 w-4 shrink-0 text-ink-muted" aria-hidden="true" />
              <input
                id="login-email"
                type="email"
                autoComplete="email"
                value={email}
                onChange={(e) => {
                  setEmail(e.target.value);
                  setFieldErrors((prev) => ({ ...prev, email: undefined }));
                }}
                placeholder="nama@student.unsri.ac.id"
                aria-invalid={Boolean(fieldErrors.email)}
                className="w-full border-0 bg-transparent py-2 text-sm text-ink placeholder:text-ink-muted focus:outline-none"
              />
            </div>
            {fieldErrors.email ? (
              <p className="text-xs text-terracotta-dark" role="alert">
                {fieldErrors.email}
              </p>
            ) : null}
          </div>

          <div className="flex flex-col gap-1">
            <label htmlFor="login-password" className="text-xs font-semibold text-ink">
              Kata sandi
            </label>
            <input
              id="login-password"
              type="password"
              autoComplete={mode === "signup" ? "new-password" : "current-password"}
              value={password}
              onChange={(e) => {
                setPassword(e.target.value);
                setFieldErrors((prev) => ({ ...prev, password: undefined }));
              }}
              placeholder="Minimal 6 karakter"
              aria-invalid={Boolean(fieldErrors.password)}
              className={`w-full rounded-lg border bg-surface-card px-3 py-2 text-sm text-ink placeholder:text-ink-muted focus:outline-none focus:ring-1 ${
                fieldErrors.password
                  ? "border-terracotta focus:border-terracotta focus:ring-terracotta"
                  : "border-outline-variant focus:border-primary focus:ring-primary"
              }`}
            />
            {fieldErrors.password ? (
              <p className="text-xs text-terracotta-dark" role="alert">
                {fieldErrors.password}
              </p>
            ) : null}
          </div>

          {formError ? (
            <p
              role="alert"
              className="rounded-lg border border-terracotta/30 bg-terracotta-container px-3 py-2 text-xs text-on-terracotta-container"
            >
              {formError}
            </p>
          ) : null}

          <button
            type="submit"
            disabled={isLoading}
            className="inline-flex w-full items-center justify-center gap-2 rounded-lg bg-primary px-4 py-2.5 text-sm font-semibold text-primary-foreground transition-colors hover:bg-emerald active:scale-[0.98] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary focus-visible:ring-offset-2 disabled:opacity-60"
          >
            {isLoading ? (
              <Loader2 className="h-4 w-4 animate-spin" aria-hidden="true" />
            ) : mode === "signin" ? (
              <LogIn className="h-4 w-4" aria-hidden="true" />
            ) : (
              <UserPlus className="h-4 w-4" aria-hidden="true" />
            )}
            <span>
              {isLoading
                ? mode === "signin"
                  ? "Memproses masuk..."
                  : "Mendaftarkan akun..."
                : mode === "signin"
                  ? "Masuk"
                  : "Daftar Sekarang"}
            </span>
          </button>
        </form>

        <div className="my-4 flex items-center gap-2">
          <span className="h-px flex-1 bg-outline-variant" aria-hidden="true" />
          <span className="text-xs text-ink-muted">atau</span>
          <span className="h-px flex-1 bg-outline-variant" aria-hidden="true" />
        </div>

        <button
          type="button"
          onClick={handleGoogle}
          disabled={isLoading}
          className="inline-flex w-full items-center justify-center gap-2 rounded-lg border border-outline-variant bg-surface-card px-4 py-2 text-sm font-semibold text-ink transition-colors hover:bg-surface-low active:scale-[0.98] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary disabled:opacity-60"
        >
          <GoogleMark />
          <span>Lanjutkan dengan Google</span>
        </button>

        <div className="mt-3 text-center">
          <button
            type="button"
            onClick={handleDemo}
            className="rounded px-2 py-1 text-xs font-medium text-ink-muted underline underline-offset-2 transition-colors hover:text-primary focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary"
          >
            Lanjutkan sebagai tamu demo
          </button>
        </div>
      </section>
    </div>
  );
}