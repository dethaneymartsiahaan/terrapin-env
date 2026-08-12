import { act, renderHook, waitFor, cleanup } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import type { ReactNode } from "react";
import { getSeedReports } from "@/lib/dummyData";
import type { UserProfile } from "@/lib/types";

const state = vi.hoisted(() => ({
  configured: false,
  user: null as UserProfile | null,
  rows: [] as unknown[],
  deleteData: [] as { id: string }[],
  deleteError: null as { message: string } | null,
  deleteFn: vi.fn(),
  filters: vi.fn(),
}));
vi.mock("@/hooks/useAuth", () => ({ useAuth: () => ({ user: state.user, addDemoPoints: vi.fn(), refreshProfile: vi.fn() }) }));
vi.mock("@/lib/supabaseClient", () => ({
  get isSupabaseConfigured() { return state.configured; },
  translateSupabaseError: (_: unknown, fallback: string) => fallback,
  supabase: {
    from: () => ({
      select: () => ({ eq: () => ({ order: () => ({ limit: async () => ({ data: state.rows, error: null }) }) }) }),
      delete: () => {
        state.deleteFn();
        const query = {
          eq: (column: string, value: string) => { state.filters(column, value); return query; },
          select: async () => ({ data: state.deleteData, error: state.deleteError }),
        };
        return query;
      },
    }),
  },
}));
import { ReportsProvider, useReports } from "@/hooks/useReports";
const wrapper = ({ children }: { children: ReactNode }) => <ReportsProvider>{children}</ReportsProvider>;
const seed = getSeedReports()[0];
if (!seed) throw new Error("Missing seed report");
const report = seed;
const owner: UserProfile = { id: report.user_id, email: "test@example.com", full_name: "Pemilik", avatar_url: null, role: "user", points: 0, isAnonymous: false, provider: "demo" };
const remoteRow = { ...report, profiles: report.reporter, report_activities: [] };

beforeEach(() => {
  localStorage.clear();
  vi.clearAllMocks();
  state.configured = false;
  state.user = { ...owner };
  state.rows = [remoteRow];
  state.deleteData = [{ id: report.id }];
  state.deleteError = null;
});
afterEach(cleanup);

async function ready() {
  const hook = renderHook(() => useReports(), { wrapper });
  await waitFor(() => expect(hook.result.current.loading).toBe(false));
  return hook;
}
describe("owner report deletion", () => {
  it("allows the owner to delete their report and persists the removal", async () => {
    const hook = await ready();
    await act(async () => { expect(await hook.result.current.deleteReport(report.id)).toEqual({ ok: true }); });
    expect(hook.result.current.reports.some(r => r.id === report.id)).toBe(false);
    expect(JSON.parse(localStorage.getItem("terrapin:reports:v2") || "[]").some((r: { id: string }) => r.id === report.id)).toBe(false);
    expect(state.deleteFn).not.toHaveBeenCalled();
  });
  it("rejects another user before sending a delete request", async () => {
    state.user = { ...owner, id: "other-user", provider: "supabase" };
    state.configured = true;
    const hook = await ready();
    await act(async () => { expect((await hook.result.current.deleteReport(report.id)).ok).toBe(false); });
    expect(hook.result.current.reports).toHaveLength(1);
    expect(state.deleteFn).not.toHaveBeenCalled();
  });
  it("rejects signed-out deletion", async () => {
    state.user = null;
    const hook = await ready();
    await act(async () => { expect((await hook.result.current.deleteReport(report.id)).ok).toBe(false); });
    expect(hook.result.current.reports.some(r => r.id === report.id)).toBe(true);
  });
  it("requires the remote deleted ID and constrains deletion to the current owner", async () => {
    state.configured = true;
    state.user = { ...owner, provider: "supabase" };
    const hook = await ready();
    await act(async () => { expect((await hook.result.current.deleteReport(report.id)).ok).toBe(true); });
    expect(state.filters.mock.calls).toEqual([["id", report.id], ["user_id", owner.id]]);
    expect(hook.result.current.reports).toEqual([]);
  });
  it("keeps the report when RLS returns zero deleted rows", async () => {
    state.configured = true;
    state.user = { ...owner, provider: "supabase" };
    state.deleteData = [];
    const hook = await ready();
    await act(async () => { expect((await hook.result.current.deleteReport(report.id)).ok).toBe(false); });
    expect(hook.result.current.reports).toHaveLength(1);
  });
  it("keeps the report when the server returns an error", async () => {
    state.configured = true;
    state.user = { ...owner, provider: "supabase" };
    state.deleteError = { message: "permission denied" };
    const hook = await ready();
    await act(async () => { expect((await hook.result.current.deleteReport(report.id)).ok).toBe(false); });
    expect(hook.result.current.reports).toHaveLength(1);
  });
  it("does not resurrect deleted reports when the remote list is empty", async () => {
    state.configured = true;
    state.rows = [];
    const hook = await ready();
    expect(hook.result.current.reports).toEqual([]);
    await act(async () => { await hook.result.current.refreshReports(); });
    expect(hook.result.current.reports).toEqual([]);
  });
  it("preserves an empty local list after deleting the last report", async () => {
    localStorage.setItem("terrapin:reports:v2", "[]");
    const hook = await ready();
    expect(hook.result.current.reports).toEqual([]);
  });
});
