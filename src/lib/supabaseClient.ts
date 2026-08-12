import { createClient, type SupabaseClient } from "@supabase/supabase-js";

const supabaseUrl = (import.meta.env["VITE_SUPABASE_URL"] as string | undefined)?.trim() ?? "";
const supabaseAnonKey =
  (import.meta.env["VITE_SUPABASE_ANON_KEY"] as string | undefined)?.trim() ?? "";

export const isSupabaseConfigured = Boolean(supabaseUrl && supabaseAnonKey);

export const supabase: SupabaseClient | null = isSupabaseConfigured
  ? createClient(supabaseUrl, supabaseAnonKey, {
      auth: {
        persistSession: true,
        autoRefreshToken: true,
        detectSessionInUrl: true,
      },
    })
  : null;

export function translateSupabaseError(error: unknown, fallback: string): string {
  const raw =
    typeof error === "string"
      ? error
      : error && typeof error === "object" && "message" in error
        ? String((error as { message?: unknown }).message ?? "")
        : "";

  const lower = raw.toLowerCase();
  if (!raw) return fallback;
  if (lower.includes("invalid login credentials")) {
    return "Email atau kata sandi salah. Periksa kembali lalu coba lagi.";
  }
  if (lower.includes("email not confirmed")) {
    return "Email belum dikonfirmasi. Buka kotak masuk email kamu untuk verifikasi.";
  }
  if (lower.includes("user already registered") || lower.includes("already been registered")) {
    return "Email ini sudah terdaftar. Silakan beralih ke tab Masuk.";
  }
  if (lower.includes("password should be at least")) {
    return "Kata sandi minimal 6 karakter.";
  }
  if (lower.includes("rate limit") || lower.includes("too many requests")) {
    return "Terlalu banyak percobaan. Tunggu beberapa saat sebelum mencoba lagi.";
  }
  if (
    lower.includes("row-level security") ||
    lower.includes("permission denied") ||
    lower.includes("42501")
  ) {
    return "Aksi diblokir oleh kebijakan keamanan server (RLS). Pastikan kamu sudah masuk dengan akun yang valid.";
  }
  if (lower.includes("duplicate key") || lower.includes("23505")) {
    return "Data serupa sudah tercatat sebelumnya.";
  }
  if (lower.includes("failed to fetch") || lower.includes("networkerror")) {
    return "Tidak dapat terhubung ke server Supabase. Periksa koneksi internet kamu.";
  }
  return raw || fallback;
}