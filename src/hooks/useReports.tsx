import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useRef,
  useState,
  type ReactNode,
} from "react";
import { isSupabaseConfigured, supabase, translateSupabaseError } from "@/lib/supabaseClient";
import { getSeedReports } from "@/lib/dummyData";
import {
  CONFIRM_THRESHOLD,
  DAILY_REPORT_LIMIT,
  DUPLICATE_RADIUS_M,
  POINTS,
} from "@/lib/constants";
import {
  buildOwnerReportUpdatePayload,
  buildReportInsertPayload,
  generateUuid,
  haversineMeters,
} from "@/lib/geo";
import type {
  ActionType,
  PersonSummary,
  Report,
  ReportActivity,
  ReportCategory,
  ReportStatus,
  UserProfile,
} from "@/lib/types";
import { useAuth } from "./useAuth";

const STORAGE_KEY = "terrapin:reports:v2";

interface RawProfile {
  full_name?: string | null;
  avatar_url?: string | null;
}

interface RawActivity {
  id: string;
  action_type: string;
  proof_image_url?: string | null;
  comment?: string | null;
  created_at: string;
  user_id?: string | null;
  profiles?: RawProfile | null;
  user?: RawProfile | null;
}

interface RawReport {
  id: string;
  user_id: string;
  title: string;
  description?: string | null;
  category: string;
  latitude: number | string;
  longitude: number | string;
  address_hint?: string | null;
  image_url: string;
  proof_image_url?: string | null;
  status?: string | null;
  confirmations_count?: number | string | null;
  is_hidden?: boolean | null;
  created_at: string;
  updated_at?: string | null;
  profiles?: RawProfile | null;
  reporter?: RawProfile | null;
  report_activities?: RawActivity[] | null;
}

interface ReportStats {
  total: number;
  resolved: number;
  verified: number;
  open: number;
  contributors: number;
  confirmations: number;
}

interface CreateReportInput {
  id?: string;
  user_id?: string;
  title: string;
  description?: string;
  category: ReportCategory;
  latitude: number;
  longitude: number;
  address_hint?: string;
  image_url: string;
  reporter?: PersonSummary;
}

interface ActionResult {
  ok: boolean;
  error?: string;
  report?: Report;
  becameVerified?: boolean;
  count?: number;
  hidden?: boolean;
}

interface ReportsContextValue {
  reports: Report[];
  visibleReports: Report[];
  stats: ReportStats;
  source: "dummy" | "local" | "supabase";
  loading: boolean;
  remoteError: string | null;
  getReport: (id: string) => Report | null;
  refreshReports: () => Promise<void>;
  createReport: (payload: CreateReportInput) => Promise<ActionResult>;
  deleteReport: (reportId: string) => Promise<ActionResult>;
  updateReport: (
    reportId: string,
    patch: {
      title?: string;
      description?: string;
      category?: ReportCategory;
      address_hint?: string;
    },
  ) => Promise<ActionResult>;
  confirmReport: (reportId: string, actor: UserProfile | null) => Promise<ActionResult>;
  resolveReport: (
    reportId: string,
    actor: UserProfile | null,
    opts: { proofImageUrl: string; comment?: string | null },
  ) => Promise<ActionResult>;
  reopenReport: (reportId: string, actor: UserProfile | null) => Promise<ActionResult>;
  flagReport: (reportId: string, actor: UserProfile | null, reason?: string) => Promise<ActionResult>;
  countRecentByUser: (userId: string) => number;
  canCreateReport: (userId: string) => boolean;
  findNearbyDuplicate: (params: {
    category: ReportCategory | "";
    latitude: number;
    longitude: number;
    excludeId?: string;
  }) => Report | null;
}

const ReportsContext = createContext<ReportsContextValue | null>(null);

function mapActivity(a: RawActivity): ReportActivity {
  const actionType: ActionType = a.action_type === "resolve" ? "resolve" : "confirm";
  return {
    id: a.id,
    action_type: actionType,
    proof_image_url: a.proof_image_url ?? null,
    comment: a.comment ?? null,
    created_at: a.created_at,
    user_id: a.user_id ?? null,
    user: {
      full_name:
        a.profiles?.full_name ||
        a.user?.full_name ||
        (actionType === "resolve" ? "Relawan TerraPin" : "Mahasiswa TerraPin"),
      avatar_url: a.profiles?.avatar_url || a.user?.avatar_url || null,
    },
  };
}

function mapRow(row: RawReport): Report {
  const activities = (row.report_activities ?? [])
    .map(mapActivity)
    .sort((a, b) => new Date(a.created_at).getTime() - new Date(b.created_at).getTime());
  const reporter = row.profiles ?? row.reporter ?? {};
  const confirmedBy = activities
    .filter((a) => a.action_type === "confirm")
    .map((a) => a.user_id)
    .filter((id): id is string => Boolean(id));
  const resolveActivity = [...activities].reverse().find((a) => a.action_type === "resolve");
  const rawStatus = row.status;
  const status: ReportStatus =
    rawStatus === "verified" || rawStatus === "resolved" ? rawStatus : "open";

  return {
    id: row.id,
    user_id: row.user_id,
    title: row.title,
    description: row.description ?? "",
    category: row.category as ReportCategory,
    latitude: Number(row.latitude),
    longitude: Number(row.longitude),
    address_hint: row.address_hint ?? "",
    image_url: row.image_url,
    status,
    confirmations_count: Number(row.confirmations_count) || 0,
    is_hidden: Boolean(row.is_hidden),
    created_at: row.created_at,
    updated_at: row.updated_at || row.created_at,
    reporter: {
      full_name: reporter.full_name || "Mahasiswa TerraPin",
      avatar_url: reporter.avatar_url || null,
    },
    confirmed_by: confirmedBy,
    flagged_by: [],
    proof_image_url: row.proof_image_url || resolveActivity?.proof_image_url || null,
    activities,
  };
}

async function fetchRemoteReports(): Promise<{ rows: Report[] | null; error?: string }> {
  if (!isSupabaseConfigured || !supabase) return { rows: null };
  try {
    const { data, error } = await supabase
      .from("reports")
      .select(
        "*, report_activities(*, profiles:user_id(full_name, avatar_url)), profiles:user_id(full_name, avatar_url)",
      )
      .eq("is_hidden", false)
      .order("created_at", { ascending: false })
      .limit(500);

    if (!error && Array.isArray(data)) {
      return { rows: (data as RawReport[]).map(mapRow) };
    }

    const fallback = await supabase
      .from("reports")
      .select("*")
      .eq("is_hidden", false)
      .order("created_at", { ascending: false })
      .limit(500);

    if (!fallback.error && Array.isArray(fallback.data)) {
      return { rows: (fallback.data as RawReport[]).map(mapRow) };
    }

    return {
      rows: null,
      error: translateSupabaseError(
        fallback.error ?? error,
        "Gagal memuat laporan dari Supabase. Menampilkan data contoh lokal.",
      ),
    };
  } catch (err) {
    return {
      rows: null,
      error: translateSupabaseError(
        err,
        "Koneksi ke Supabase terganggu. Menampilkan data contoh lokal.",
      ),
    };
  }
}

async function fetchSingleRemoteReport(reportId: string): Promise<Report | null> {
  if (!isSupabaseConfigured || !supabase) return null;
  try {
    const { data, error } = await supabase
      .from("reports")
      .select(
        "*, report_activities(*, profiles:user_id(full_name, avatar_url)), profiles:user_id(full_name, avatar_url)",
      )
      .eq("id", reportId)
      .maybeSingle();

    if (!error && data) return mapRow(data as RawReport);

    const fallback = await supabase.from("reports").select("*").eq("id", reportId).maybeSingle();
    if (!fallback.error && fallback.data) return mapRow(fallback.data as RawReport);
  } catch {
    /* ignore */
  }
  return null;
}

export function ReportsProvider({ children }: { children: ReactNode }) {
  const { user, addDemoPoints, refreshProfile } = useAuth();
  const [reports, setReports] = useState<Report[]>(getSeedReports);
  const [source, setSource] = useState<"dummy" | "local" | "supabase">("dummy");
  const [loading, setLoading] = useState(true);
  const [remoteError, setRemoteError] = useState<string | null>(null);
  const reportsRef = useRef<Report[]>(reports);
  const hydratedLocalRef = useRef(false);

  useEffect(() => {
    reportsRef.current = reports;
    if (!hydratedLocalRef.current || source === "supabase") return;
    try {
      window.localStorage.setItem(STORAGE_KEY, JSON.stringify(reports));
    } catch {
      /* ignore storage quota error */
    }
  }, [reports, source]);

  const refreshReports = useCallback(async () => {
    if (!isSupabaseConfigured || !supabase) {
      setLoading(false);
      return;
    }
    const { rows, error } = await fetchRemoteReports();
    if (error) {
      setRemoteError(error);
    } else {
      setRemoteError(null);
    }
    if (rows) {
      setReports(rows);
      setSource("supabase");
    }
    setLoading(false);
  }, []);

  useEffect(() => {
    let active = true;

    async function init() {
      if (!isSupabaseConfigured || !supabase) {
        try {
          const raw = window.localStorage.getItem(STORAGE_KEY);
          if (raw) {
            const parsed = JSON.parse(raw) as unknown;
            if (active && Array.isArray(parsed)) {
              setReports(parsed as Report[]);
              setSource("local");
            }
          }
        } catch {
          /* keep seed data */
        }
        hydratedLocalRef.current = true;
        if (active) setLoading(false);
        return;
      }

      const { rows, error } = await fetchRemoteReports();
      if (!active) return;
      if (error) setRemoteError(error);
      if (rows) {
        setReports(rows);
        setSource("supabase");
      } else {
        try {
          const raw = window.localStorage.getItem(STORAGE_KEY);
          if (raw) {
            const parsed = JSON.parse(raw) as unknown;
            if (Array.isArray(parsed)) {
              setReports(parsed as Report[]);
              setSource("local");
            }
          }
        } catch {
          /* keep seed data */
        }
      }
      hydratedLocalRef.current = true;
      setLoading(false);
    }

    void init();
    return () => {
      active = false;
    };
  }, []);

  const getReport = useCallback(
    (id: string) => reportsRef.current.find((r) => r.id === id) ?? null,
    [],
  );

  const createReport = useCallback(
    async (payload: CreateReportInput): Promise<ActionResult> => {
      const reportId = payload.id || generateUuid();
      const now = new Date().toISOString();

      if (isSupabaseConfigured && supabase && user?.provider === "supabase") {
        try {
          const insertPayload = buildReportInsertPayload({
            id: reportId,
            user_id: user.id,
            title: payload.title,
            description: payload.description ?? "",
            category: payload.category,
            latitude: payload.latitude,
            longitude: payload.longitude,
            address_hint: payload.address_hint ?? "",
            image_url: payload.image_url,
          });

          const { error } = await supabase.from("reports").insert(insertPayload);
          if (error) {
            return {
              ok: false,
              error: translateSupabaseError(error, "Gagal menyimpan laporan ke Supabase."),
            };
          }

          const fresh = await fetchSingleRemoteReport(reportId);
          const created: Report = fresh ?? {
            ...insertPayload,
            status: "open",
            confirmations_count: 0,
            is_hidden: false,
            proof_image_url: null,
            created_at: now,
            updated_at: now,
            reporter: {
              full_name: user.full_name,
              avatar_url: user.avatar_url,
            },
            confirmed_by: [],
            flagged_by: [],
            activities: [],
          };

          setReports((prev) => [created, ...prev.filter((r) => r.id !== created.id)]);
          setSource("supabase");
          await refreshProfile();
          return { ok: true, report: created };
        } catch (err) {
          return {
            ok: false,
            error: translateSupabaseError(err, "Gagal menghubungi Supabase saat mengirim laporan."),
          };
        }
      }

      // Demo / offline fallback mode
      const report: Report = {
        id: reportId,
        user_id: payload.user_id || user?.id || "demo-user",
        title: payload.title,
        description: payload.description ?? "",
        category: payload.category,
        latitude: payload.latitude,
        longitude: payload.longitude,
        address_hint: payload.address_hint ?? "",
        image_url: payload.image_url,
        proof_image_url: null,
        status: "open",
        confirmations_count: 0,
        is_hidden: false,
        created_at: now,
        updated_at: now,
        reporter: {
          full_name: payload.reporter?.full_name || user?.full_name || "Mahasiswa TerraPin",
          avatar_url: payload.reporter?.avatar_url || user?.avatar_url || null,
        },
        confirmed_by: [],
        flagged_by: [],
        activities: [],
      };

      setReports((prev) => [report, ...prev]);
      setSource((prev) => (prev === "supabase" ? prev : "local"));
      addDemoPoints(POINTS.report);
      return { ok: true, report };
    },
    [user, addDemoPoints, refreshProfile],
  );

  const updateReport = useCallback(
    async (
      reportId: string,
      patch: {
        title?: string;
        description?: string;
        category?: ReportCategory;
        address_hint?: string;
      },
    ): Promise<ActionResult> => {
      const existing = reportsRef.current.find((r) => r.id === reportId);
      if (!existing) return { ok: false, error: "Laporan tidak ditemukan." };
      if (!user || existing.user_id !== user.id) {
        return { ok: false, error: "Hanya pembuat laporan yang dapat mengubah data ini." };
      }

      const allowed = buildOwnerReportUpdatePayload(patch);

      if (isSupabaseConfigured && supabase && user.provider === "supabase") {
        try {
          const { error } = await supabase
            .from("reports")
            .update(allowed)
            .eq("id", reportId)
            .eq("user_id", user.id);
          if (error) {
            return {
              ok: false,
              error: translateSupabaseError(error, "Gagal memperbarui laporan di Supabase."),
            };
          }
          const fresh = await fetchSingleRemoteReport(reportId);
          if (fresh) {
            setReports((prev) => prev.map((r) => (r.id === reportId ? fresh : r)));
            return { ok: true, report: fresh };
          }
        } catch (err) {
          return {
            ok: false,
            error: translateSupabaseError(err, "Koneksi ke server gagal saat memperbarui laporan."),
          };
        }
      }

      let updatedReport: Report | undefined;
      setReports((prev) =>
        prev.map((r) => {
          if (r.id !== reportId) return r;
          updatedReport = {
            ...r,
            ...(allowed.title !== undefined ? { title: allowed.title } : {}),
            ...(allowed.description !== undefined ? { description: allowed.description } : {}),
            ...(allowed.category !== undefined ? { category: allowed.category } : {}),
            ...(allowed.address_hint !== undefined ? { address_hint: allowed.address_hint } : {}),
            updated_at: allowed.updated_at,
          };
          return updatedReport;
        }),
      );
      return updatedReport ? { ok: true, report: updatedReport } : { ok: true };
    },
    [user],
  );

  const deleteReport = useCallback(
    async (reportId: string): Promise<ActionResult> => {
      const report = reportsRef.current.find((r) => r.id === reportId);
      if (!report) return { ok: false, error: "Laporan tidak ditemukan." };
      if (!user || report.user_id !== user.id) {
        return { ok: false, error: "Hanya pembuat laporan yang dapat menghapus laporan ini." };
      }

      if (user.provider === "supabase") {
        if (!isSupabaseConfigured || !supabase) {
          return { ok: false, error: "Koneksi Supabase belum tersedia. Laporan belum dihapus." };
        }
        try {
          const { data, error } = await supabase
            .from("reports")
            .delete()
            .eq("id", reportId)
            .eq("user_id", user.id)
            .select("id");
          if (error) {
            return { ok: false, error: translateSupabaseError(error, "Gagal menghapus laporan. Coba lagi.") };
          }
          if (!data?.some((row: { id: string }) => row.id === reportId)) {
            return { ok: false, error: "Laporan belum dihapus. Izin hapus ditolak atau laporan sudah tidak tersedia. Muat ulang dan coba lagi." };
          }
        } catch (error) {
          return { ok: false, error: translateSupabaseError(error, "Koneksi gagal. Laporan belum dihapus.") };
        }
      } else if (source === "supabase") {
        return { ok: false, error: "Masuk dengan akun Supabase pemilik laporan untuk menghapusnya." };
      }

      setReports((prev) => prev.filter((r) => r.id !== reportId));
      if (user.provider === "supabase") await refreshProfile();
      return { ok: true };
    },
    [user, source, refreshProfile],
  );

  const countRecentByUser = useCallback((userId: string) => {
    const since = Date.now() - 24 * 60 * 60 * 1000;
    return reportsRef.current.filter(
      (r) => r.user_id === userId && new Date(r.created_at).getTime() >= since,
    ).length;
  }, []);

  const canCreateReport = useCallback(
    (userId: string) => countRecentByUser(userId) < DAILY_REPORT_LIMIT,
    [countRecentByUser],
  );

  const findNearbyDuplicate = useCallback(
    ({
      category,
      latitude,
      longitude,
      excludeId,
    }: {
      category: ReportCategory | "";
      latitude: number;
      longitude: number;
      excludeId?: string;
    }): Report | null => {
      if (!category) return null;
      return (
        reportsRef.current.find((r) => {
          if (r.id === excludeId) return false;
          if (r.category !== category) return false;
          if (r.status === "resolved" || r.is_hidden) return false;
          const dist = haversineMeters(
            { lat: latitude, lng: longitude },
            { lat: r.latitude, lng: r.longitude },
          );
          return dist <= DUPLICATE_RADIUS_M;
        }) ?? null
      );
    },
    [],
  );

  const confirmReport = useCallback(
    async (reportId: string, actor: UserProfile | null): Promise<ActionResult> => {
      const report = reportsRef.current.find((r) => r.id === reportId);
      if (!report) return { ok: false, error: "Laporan tidak ditemukan." };
      if (!actor) return { ok: false, error: "Masuk dulu untuk mengonfirmasi laporan." };
      if (report.user_id === actor.id) {
        return { ok: false, error: "Kamu tidak bisa mengonfirmasi laporanmu sendiri." };
      }
      if (report.confirmed_by.includes(actor.id)) {
        return { ok: false, error: "Kamu sudah mengonfirmasi laporan ini." };
      }
      if (report.status === "resolved") {
        return { ok: false, error: "Laporan ini sudah ditandai selesai." };
      }

      if (isSupabaseConfigured && supabase && actor.provider === "supabase") {
        try {
          const { error } = await supabase.from("report_activities").insert({
            report_id: reportId,
            user_id: actor.id,
            action_type: "confirm",
          });
          if (error) {
            return {
              ok: false,
              error: translateSupabaseError(error, "Gagal mencatat konfirmasi di Supabase."),
            };
          }

          const fresh = await fetchSingleRemoteReport(reportId);
          if (fresh) {
            setReports((prev) => prev.map((r) => (r.id === reportId ? fresh : r)));
          }
          await refreshProfile();

          const becameVerified = report.status === "open" && fresh?.status === "verified";
          return {
            ok: true,
            becameVerified,
            count: fresh?.confirmations_count ?? report.confirmations_count + 1,
          };
        } catch (err) {
          return {
            ok: false,
            error: translateSupabaseError(err, "Koneksi gagal saat mengirim konfirmasi."),
          };
        }
      }

      // Demo / offline fallback mode
      const nextCount = (report.confirmations_count || 0) + 1;
      const becameVerified = report.status === "open" && nextCount >= CONFIRM_THRESHOLD;
      const now = new Date().toISOString();
      const activity: ReportActivity = {
        id: generateUuid(),
        action_type: "confirm",
        comment: null,
        proof_image_url: null,
        created_at: now,
        user_id: actor.id,
        user: { full_name: actor.full_name, avatar_url: actor.avatar_url },
      };

      setReports((prev) =>
        prev.map((r) => {
          if (r.id !== reportId) return r;
          return {
            ...r,
            confirmations_count: nextCount,
            confirmed_by: [...r.confirmed_by, actor.id],
            status: becameVerified ? "verified" : r.status,
            updated_at: now,
            activities: [...r.activities, activity],
          };
        }),
      );

      addDemoPoints(POINTS.confirm);
      return { ok: true, becameVerified, count: nextCount };
    },
    [addDemoPoints, refreshProfile],
  );

  const resolveReport = useCallback(
    async (
      reportId: string,
      actor: UserProfile | null,
      { proofImageUrl, comment }: { proofImageUrl: string; comment?: string | null },
    ): Promise<ActionResult> => {
      const report = reportsRef.current.find((r) => r.id === reportId);
      if (!report) return { ok: false, error: "Laporan tidak ditemukan." };
      if (!actor) return { ok: false, error: "Masuk dulu untuk menandai selesai." };
      if (!proofImageUrl) return { ok: false, error: "Foto bukti penyelesaian wajib diunggah." };

      if (isSupabaseConfigured && supabase && actor.provider === "supabase") {
        try {
          const { error } = await supabase.from("report_activities").insert({
            report_id: reportId,
            user_id: actor.id,
            action_type: "resolve",
            proof_image_url: proofImageUrl,
            comment: comment || null,
          });
          if (error) {
            return {
              ok: false,
              error: translateSupabaseError(error, "Gagal mengirim bukti penyelesaian ke Supabase."),
            };
          }

          const fresh = await fetchSingleRemoteReport(reportId);
          if (fresh) {
            setReports((prev) => prev.map((r) => (r.id === reportId ? fresh : r)));
          }
          await refreshProfile();
          return { ok: true };
        } catch (err) {
          return {
            ok: false,
            error: translateSupabaseError(err, "Koneksi gagal saat mengirim bukti penyelesaian."),
          };
        }
      }

      // Demo / offline fallback mode
      const now = new Date().toISOString();
      const activity: ReportActivity = {
        id: generateUuid(),
        action_type: "resolve",
        comment: comment || null,
        proof_image_url: proofImageUrl,
        created_at: now,
        user_id: actor.id,
        user: { full_name: actor.full_name, avatar_url: actor.avatar_url },
      };

      setReports((prev) =>
        prev.map((r) => {
          if (r.id !== reportId) return r;
          return {
            ...r,
            status: "resolved",
            updated_at: now,
            proof_image_url: proofImageUrl,
            activities: [...r.activities, activity],
          };
        }),
      );

      addDemoPoints(POINTS.resolve);
      return { ok: true };
    },
    [addDemoPoints, refreshProfile],
  );

  const reopenReport = useCallback(
    async (reportId: string, actor: UserProfile | null): Promise<ActionResult> => {
      const report = reportsRef.current.find((r) => r.id === reportId);
      if (!report) return { ok: false, error: "Laporan tidak ditemukan." };
      if (!actor) return { ok: false, error: "Masuk dulu untuk membuka kembali laporan." };

      if (isSupabaseConfigured && supabase && actor.provider === "supabase") {
        return {
          ok: false,
          error:
            "Status laporan dikelola otomatis oleh sistem keamanan server. Buat laporan baru jika masalah muncul kembali.",
        };
      }

      const now = new Date().toISOString();
      setReports((prev) =>
        prev.map((r) => (r.id === reportId ? { ...r, status: "open", updated_at: now } : r)),
      );
      return { ok: true };
    },
    [],
  );

  const flagReport = useCallback(
    async (reportId: string, actor: UserProfile | null, reason = ""): Promise<ActionResult> => {
      const report = reportsRef.current.find((r) => r.id === reportId);
      if (!report) return { ok: false, error: "Laporan tidak ditemukan." };
      if (!actor) return { ok: false, error: "Masuk dulu untuk melaporkan laporan ini." };
      if (report.flagged_by.includes(actor.id)) {
        return { ok: false, error: "Kamu sudah menandai laporan ini." };
      }

      if (isSupabaseConfigured && supabase && actor.provider === "supabase") {
        try {
          const { error } = await supabase.from("report_flags").insert({
            report_id: reportId,
            user_id: actor.id,
            reason: reason || "Dilaporkan oleh pengguna",
          });
          if (error) {
            return {
              ok: false,
              error: translateSupabaseError(error, "Gagal menandai laporan di Supabase."),
            };
          }
          setReports((prev) =>
            prev.map((r) =>
              r.id === reportId ? { ...r, flagged_by: [...r.flagged_by, actor.id] } : r,
            ),
          );
          return { ok: true, hidden: false };
        } catch (err) {
          return {
            ok: false,
            error: translateSupabaseError(err, "Koneksi gagal saat menandai laporan."),
          };
        }
      }

      const flaggedBy = [...report.flagged_by, actor.id];
      const willHide = flaggedBy.length >= 3;
      setReports((prev) =>
        prev.map((r) =>
          r.id === reportId ? { ...r, flagged_by: flaggedBy, is_hidden: willHide || r.is_hidden } : r,
        ),
      );
      return { ok: true, hidden: willHide };
    },
    [],
  );

  const stats = useMemo<ReportStats>(() => {
    const visible = reports.filter((r) => !r.is_hidden);
    const resolved = visible.filter((r) => r.status === "resolved").length;
    const verified = visible.filter((r) => r.status === "verified").length;
    const open = visible.filter((r) => r.status === "open").length;
    const contributors = new Set(visible.map((r) => r.user_id).filter(Boolean)).size;
    const confirmations = visible.reduce((total, r) => total + (r.confirmations_count || 0), 0);
    return {
      total: visible.length,
      resolved,
      verified,
      open,
      contributors,
      confirmations,
    };
  }, [reports]);

  const visibleReports = useMemo(() => reports.filter((r) => !r.is_hidden), [reports]);

  const value = useMemo<ReportsContextValue>(
    () => ({
      reports,
      visibleReports,
      stats,
      source,
      loading,
      remoteError,
      getReport,
      refreshReports,
      createReport,
      updateReport,
      deleteReport,
      confirmReport,
      resolveReport,
      reopenReport,
      flagReport,
      countRecentByUser,
      canCreateReport,
      findNearbyDuplicate,
    }),
    [
      reports,
      visibleReports,
      stats,
      source,
      loading,
      remoteError,
      getReport,
      refreshReports,
      createReport,
      updateReport,
      deleteReport,
      confirmReport,
      resolveReport,
      reopenReport,
      flagReport,
      countRecentByUser,
      canCreateReport,
      findNearbyDuplicate,
    ],
  );

  return <ReportsContext.Provider value={value}>{children}</ReportsContext.Provider>;
}

export function useReports(): ReportsContextValue {
  const ctx = useContext(ReportsContext);
  if (!ctx) throw new Error("useReports must be used within ReportsProvider");
  return ctx;
}