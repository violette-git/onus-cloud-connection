/**
 * The Admin row on the You tab, for people with an admin role only. It asks for the role when You opens, never
 * when the app does, and the console itself loads when the row is pressed. Hiding the row is only tidiness:
 * the database checks the role on every page and every action.
 */
import { useMemo } from "react";
import { useQuery } from "@tanstack/react-query";
import { LayoutDashboard } from "lucide-react";
import { useAuth } from "../auth/AuthProvider";
import { adminWaitingLine, adminWaitingTotal, askRole, readKeptRole } from "../lib/features/new/adminWaiting";
import { Lead } from "./parts";

const KEY = "onus.admin";
const kept = (user: string) => {
  try {
    return readKeptRole(window.localStorage.getItem(KEY), user);
  } catch {
    return null;
  }
};
const loadAdmin = () => import("../lib/features/admin");

export function AdminLead() {
  const { user } = useAuth();
  const id = user?.id ?? "";
  const before = useMemo(() => (id ? kept(id) : null), [id]);
  // The same key as the console's own question, so opening it right after does not ask twice.
  const who = useQuery({
    queryKey: ["admin", "whoami", id],
    enabled: Boolean(id) && askRole(before, Date.now()),
    staleTime: 60_000,
    queryFn: async () => {
      const me = await (await loadAdmin()).fetchWhoami();
      try {
        window.localStorage.setItem(KEY, JSON.stringify({ user: id, admin: Boolean(me.role), at: Date.now() }));
      } catch {
        /* private window */
      }
      return me;
    },
  });
  const admin = who.data ? Boolean(who.data.role) : Boolean(before?.admin);
  const caps = who.data?.caps ?? [];
  const counts = useQuery({ queryKey: ["admin", "overview"], enabled: caps.includes("overview"), staleTime: 60_000, queryFn: async () => (await loadAdmin()).fetchOverview() });
  const checks = useQuery({ queryKey: ["admin", "song-checks"], enabled: caps.includes("roles"), staleTime: 60_000, queryFn: async () => (await loadAdmin()).fetchSongChecks() });
  const testers = useQuery({ queryKey: ["admin", "android-test"], enabled: caps.includes("emails"), staleTime: 60_000, queryFn: async () => (await import("../lib/features/testInviteAdmin")).fetchAndroidTest() });
  if (!admin) return null;
  const k = { ...counts.data?.kpis, song_checks: checks.data?.waiting.length ?? 0, android_test: testers.data?.people.filter((p) => p.state === "waiting").length ?? 0 };
  const n = counts.data ? adminWaitingTotal(k) : 0;
  return (
    <div className="oa-admin" data-waiting={n > 0 || undefined}>
      <Lead
        icon={<LayoutDashboard aria-hidden />}
        title="Admin"
        note={counts.data ? (adminWaitingLine(k) ?? "Nothing is waiting") : "Reports, songs, members and the radio"}
        to="/admin/menu"
        end={n > 0 ? <span className="oa-adminn">{n > 99 ? "99+" : n}</span> : undefined}
      />
    </div>
  );
}
