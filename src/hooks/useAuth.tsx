import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useState,
  type ReactNode,
} from "react";
import type { User } from "@supabase/supabase-js";
import { isSupabaseConfigured, supabase, translateSupabaseError } from "@/lib/supabaseClient";
import { buildProfileUpdatePayload } from "@/lib/geo";
import type { UserProfile } from "@/lib/types";

const DEMO_KEY = "terrapin:demo-user";
const ANON_KEY = (id: string) => `terrapin:anon:${id}`;
const POINTS_KEY = (id: string) => `terrapin:points:${id}`;

interface AuthResult {
  ok: boolean;
  error?: string;
  message?: string;
}

interface AuthContextValue {
  user: UserProfile | null;
  loading: boolean;
  authLoading: boolean;
  isAuthenticated: boolean;
  isDemo: boolean;
  loginOpen: boolean;
  logoutConfirmOpen: boolean;
  openLogin: () => void;
  closeLogin: () => void;
  requestLogout: () => void;
  cancelLogout: () => void;
  demoLogin: (overrides?: Partial<UserProfile>) => AuthResult;
  signInWithGoogle: () => Promise<AuthResult>;
  signInWithEmail: (params: {
    email: string;
    password: string;
    fullName?: string;
    mode?: "signin" | "signup";
  }) => Promise<AuthResult>;
  signOut: () => Promise<AuthResult>;
  addDemoPoints: (delta: number) => void;
  refreshProfile: () => Promise<void>;
  updateProfile: (patch: {
    full_name?: string;
    avatar_url?: string | null;
    isAnonymous?: boolean;
  }) => Promise<AuthResult>;
}

const AuthContext = createContext<AuthContextValue | null>(null);

function readLocal<T>(key: string): T | null {
  if (typeof window === "undefined") return null;
  try {
    const raw = window.localStorage.getItem(key);
    return raw ? (JSON.parse(raw) as T) : null;
  } catch {
    return null;
  }
}

function writeLocal(key: string, value: unknown): void {
  if (typeof window === "undefined") return;
  try {
    if (value == null) window.localStorage.removeItem(key);
    else window.localStorage.setItem(key, JSON.stringify(value));
  } catch {
    /* ignore quota / privacy errors */
  }
}

function loadDemoPoints(id: string, fallback = 0): number {
  if (typeof window === "undefined") return fallback;
  try {
    const raw = window.localStorage.getItem(POINTS_KEY(id));
    if (raw == null) return fallback;
    const num = Number(raw);
    return Number.isFinite(num) ? num : fallback;
  } catch {
    return fallback;
  }
}

function saveDemoPoints(id: string, value: number): void {
  if (typeof window === "undefined") return;
  try {
    window.localStorage.setItem(POINTS_KEY(id), String(value));
  } catch {
    /* ignore */
  }
}

function normalizeDemo(raw: Partial<UserProfile>): UserProfile {
  const id = raw.id || "demo-user";
  return {
    id,
    email: raw.email || "tamu@student.unsri.ac.id",
    full_name: raw.full_name || "Tamu TerraPin",
    avatar_url: raw.avatar_url || null,
    role: "user",
    points: loadDemoPoints(id, raw.points ?? 0),
    isAnonymous: Boolean(raw.isAnonymous ?? readLocal<boolean>(ANON_KEY(id))),
    provider: "demo",
  };
}

async function buildSupabaseUser(authUser: User): Promise<UserProfile> {
  let profile: {
    full_name?: string | null;
    avatar_url?: string | null;
    role?: string | null;
    points?: number | null;
  } | null = null;

  if (supabase) {
    try {
      const { data } = await supabase
        .from("profiles")
        .select("full_name, avatar_url, role, points")
        .eq("id", authUser.id)
        .maybeSingle();
      profile = data;
    } catch {
      profile = null;
    }
  }

  const meta = (authUser.user_metadata ?? {}) as Record<string, unknown>;
  const metaName =
    typeof meta["full_name"] === "string"
      ? meta["full_name"]
      : typeof meta["name"] === "string"
        ? meta["name"]
        : "";
  const metaAvatar = typeof meta["avatar_url"] === "string" ? meta["avatar_url"] : null;

  const fullName =
    profile?.full_name ||
    metaName ||
    (authUser.email ? authUser.email.split("@")[0] || "Pengguna TerraPin" : "Pengguna TerraPin");

  return {
    id: authUser.id,
    email: authUser.email ?? null,
    full_name: fullName,
    avatar_url: profile?.avatar_url ?? metaAvatar,
    role: profile?.role || "user",
    points: Number(profile?.points ?? 0),
    isAnonymous: Boolean(readLocal<boolean>(ANON_KEY(authUser.id))),
    provider: "supabase",
  };
}

export function AuthProvider({ children }: { children: ReactNode }) {
  const [user, setUser] = useState<UserProfile | null>(null);
  const [loading, setLoading] = useState(true);
  const [loginOpen, setLoginOpen] = useState(false);
  const [logoutConfirmOpen, setLogoutConfirmOpen] = useState(false);
  const [authLoading, setAuthLoading] = useState(false);

  useEffect(() => {
    let active = true;
    const demo = readLocal<Partial<UserProfile>>(DEMO_KEY);

    async function init() {
      if (!isSupabaseConfigured || !supabase) {
        if (active && demo) setUser(normalizeDemo(demo));
        if (active) setLoading(false);
        return;
      }
      try {
        const { data } = await supabase.auth.getSession();
        if (!active) return;
        if (data?.session?.user) {
          const next = await buildSupabaseUser(data.session.user);
          if (active) setUser(next);
        } else if (demo) {
          setUser(normalizeDemo(demo));
        }
      } catch {
        if (active && demo) setUser(normalizeDemo(demo));
      } finally {
        if (active) setLoading(false);
      }
    }

    void init();

    let unsubscribe: (() => void) | undefined;
    if (isSupabaseConfigured && supabase) {
      const { data } = supabase.auth.onAuthStateChange((_event, session) => {
        if (session?.user) {
          void buildSupabaseUser(session.user).then((next) => {
            if (active) setUser(next);
          });
        } else {
          setUser((prev) => (prev?.provider === "demo" ? prev : null));
        }
      });
      unsubscribe = () => data.subscription.unsubscribe();
    }

    return () => {
      active = false;
      unsubscribe?.();
    };
  }, []);

  useEffect(() => {
    if (user?.provider === "demo") {
      writeLocal(DEMO_KEY, {
        id: user.id,
        email: user.email,
        full_name: user.full_name,
        avatar_url: user.avatar_url,
        isAnonymous: user.isAnonymous,
        points: user.points,
      });
    }
  }, [user]);

  const openLogin = useCallback(() => setLoginOpen(true), []);
  const closeLogin = useCallback(() => setLoginOpen(false), []);
  const requestLogout = useCallback(() => setLogoutConfirmOpen(true), []);
  const cancelLogout = useCallback(() => setLogoutConfirmOpen(false), []);

  const refreshProfile = useCallback(async () => {
    if (!isSupabaseConfigured || !supabase) return;
    try {
      const { data } = await supabase.auth.getUser();
      if (data?.user) {
        const next = await buildSupabaseUser(data.user);
        setUser(next);
      }
    } catch {
      /* keep existing user snapshot */
    }
  }, []);

  const demoLogin = useCallback((overrides: Partial<UserProfile> = {}): AuthResult => {
    const next = normalizeDemo({
      id: "demo-user",
      email: "tamu@student.unsri.ac.id",
      full_name: "Tamu TerraPin",
      ...overrides,
    });
    next.points = overrides.points ?? loadDemoPoints(next.id, 0);
    setUser(next);
    writeLocal(DEMO_KEY, next);
    setLoginOpen(false);
    return { ok: true };
  }, []);

  const signInWithGoogle = useCallback(async (): Promise<AuthResult> => {
    if (!isSupabaseConfigured || !supabase) {
      return demoLogin({ full_name: "Tamu Google" });
    }
    setAuthLoading(true);
    try {
      const { error } = await supabase.auth.signInWithOAuth({
        provider: "google",
        options: { redirectTo: window.location.origin },
      });
      if (error) throw error;
      setLoginOpen(false);
      return { ok: true };
    } catch (err) {
      return {
        ok: false,
        error: translateSupabaseError(
          err,
          "Gagal masuk dengan Google. Coba lagi atau pakai mode demo.",
        ),
      };
    } finally {
      setAuthLoading(false);
    }
  }, [demoLogin]);

  const signInWithEmail = useCallback(
    async ({
      email,
      password,
      fullName,
      mode = "signin",
    }: {
      email: string;
      password: string;
      fullName?: string;
      mode?: "signin" | "signup";
    }): Promise<AuthResult> => {
      if (!isSupabaseConfigured || !supabase) {
        return demoLogin({
          email,
          full_name: fullName?.trim() || email.split("@")[0] || "Tamu TerraPin",
        });
      }
      setAuthLoading(true);
      try {
        if (mode === "signup") {
          const trimmedName = fullName?.trim() || email.split("@")[0] || "Mahasiswa TerraPin";
          const { data, error } = await supabase.auth.signUp({
            email,
            password,
            options: {
              data: { full_name: trimmedName },
              emailRedirectTo: window.location.origin,
            },
          });
          if (error) throw error;
          if (data?.session?.user) {
            const next = await buildSupabaseUser(data.session.user);
            setUser(next);
            setLoginOpen(false);
            return { ok: true };
          }
          return {
            ok: false,
            message:
              "Pendaftaran berhasil! Tautan verifikasi sudah dikirim ke email kamu. Konfirmasi dulu sebelum masuk.",
          };
        }

        const { data, error } = await supabase.auth.signInWithPassword({ email, password });
        if (error) throw error;
        if (data?.user) {
          const next = await buildSupabaseUser(data.user);
          setUser(next);
        }
        setLoginOpen(false);
        return { ok: true };
      } catch (err) {
        return {
          ok: false,
          error: translateSupabaseError(err, "Gagal masuk. Periksa email dan kata sandi."),
        };
      } finally {
        setAuthLoading(false);
      }
    },
    [demoLogin],
  );

  const signOut = useCallback(async (): Promise<AuthResult> => {
    setAuthLoading(true);
    writeLocal(DEMO_KEY, null);
    try {
      if (isSupabaseConfigured && supabase) {
        const { error } = await supabase.auth.signOut();
        if (error) {
          return {
            ok: false,
            error: translateSupabaseError(error, "Gagal keluar dari akun. Coba lagi."),
          };
        }
      }
      setUser(null);
      setLogoutConfirmOpen(false);
      return { ok: true };
    } catch (err) {
      return {
        ok: false,
        error: translateSupabaseError(err, "Gagal keluar dari akun. Periksa koneksi internet."),
      };
    } finally {
      setAuthLoading(false);
    }
  }, []);

  // Demo/offline points only. In Supabase mode, triggers own profiles.points.
  const addDemoPoints = useCallback((delta: number) => {
    setUser((prev) => {
      if (!prev || prev.provider !== "demo") return prev;
      const points = Math.max(0, (prev.points || 0) + delta);
      saveDemoPoints(prev.id, points);
      return { ...prev, points };
    });
  }, []);

  const updateProfile = useCallback(
    async (patch: {
      full_name?: string;
      avatar_url?: string | null;
      isAnonymous?: boolean;
    }): Promise<AuthResult> => {
      if (!user) return { ok: false, error: "Kamu belum masuk." };

      if (patch.isAnonymous !== undefined) {
        writeLocal(ANON_KEY(user.id), patch.isAnonymous);
      }

      const hasRemoteFields = patch.full_name !== undefined || patch.avatar_url !== undefined;

      if (hasRemoteFields && isSupabaseConfigured && supabase && user.provider === "supabase") {
        try {
          const allowedPatch: { full_name?: string; avatar_url?: string | null } = {};
          if (patch.full_name !== undefined) allowedPatch.full_name = patch.full_name;
          if (patch.avatar_url !== undefined) allowedPatch.avatar_url = patch.avatar_url;
          const payload = buildProfileUpdatePayload(allowedPatch);

          const { error } = await supabase.from("profiles").update(payload).eq("id", user.id);
          if (error) {
            return {
              ok: false,
              error: translateSupabaseError(error, "Gagal memperbarui profil di Supabase."),
            };
          }
        } catch (err) {
          return {
            ok: false,
            error: translateSupabaseError(err, "Gagal terhubung ke server saat memperbarui profil."),
          };
        }
      }

      setUser((prev) => {
        if (!prev) return prev;
        return {
          ...prev,
          ...(patch.full_name !== undefined ? { full_name: patch.full_name } : {}),
          ...(patch.avatar_url !== undefined ? { avatar_url: patch.avatar_url } : {}),
          ...(patch.isAnonymous !== undefined ? { isAnonymous: patch.isAnonymous } : {}),
        };
      });

      return { ok: true };
    },
    [user],
  );

  const value = useMemo<AuthContextValue>(
    () => ({
      user,
      loading,
      authLoading,
      isAuthenticated: Boolean(user),
      isDemo: user?.provider === "demo",
      loginOpen,
      logoutConfirmOpen,
      openLogin,
      closeLogin,
      requestLogout,
      cancelLogout,
      demoLogin,
      signInWithGoogle,
      signInWithEmail,
      signOut,
      addDemoPoints,
      refreshProfile,
      updateProfile,
    }),
    [
      user,
      loading,
      authLoading,
      loginOpen,
      logoutConfirmOpen,
      openLogin,
      closeLogin,
      requestLogout,
      cancelLogout,
      demoLogin,
      signInWithGoogle,
      signInWithEmail,
      signOut,
      addDemoPoints,
      refreshProfile,
      updateProfile,
    ],
  );

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
}

export function useAuth(): AuthContextValue {
  const ctx = useContext(AuthContext);
  if (!ctx) throw new Error("useAuth must be used within AuthProvider");
  return ctx;
}