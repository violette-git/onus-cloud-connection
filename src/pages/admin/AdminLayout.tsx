/**
 * The ONUS admin console shell: a sticky left sidebar (220px) with the ONUS mark, links that hide
 * when the role cannot use them, count badges for the queues, and footer links. Under 860px the
 * sidebar becomes a top strip that scrolls sideways. Pages render in the Outlet with the admin's
 * whoami as outlet context (see kit.tsx useWhoami).
 */
import { Suspense, useEffect, type ComponentType } from "react";
import { Link, NavLink, Outlet, useLocation, useNavigate } from "react-router-dom";
import { useQuery } from "@tanstack/react-query";
import {
  Activity,
  ArrowLeft,
  BadgeCheck,
  Braces,
  Bug,
  ChartLine,
  Headphones,
  LayoutDashboard,
  LogOut,
  Megaphone,
  MessagesSquare,
  Music,
  Radio,
  ScrollText,
  ShieldAlert,
  ToggleRight,
  UserCog,
  Users,
  Ear,
  FileQuestion,
  Tags,
} from "lucide-react";
import { backupAlarm } from "../../lib/features/backups";
import { useAuth } from "../../auth/AuthProvider";
import { LogoMark } from "../../components/Logo";
import { ErrorState } from "../../components/States";
import { ButtonLink, cx } from "../../components/ui";
import { SkeletonRows } from "./kit";
import { ADMIN_DEMO, ROLE_LABEL, adminKeys, fetchBackups, fetchOverview, fetchSongChecks, fetchWhoami, type AdminCap, type AdminWhoami } from "../../lib/features/admin";

type BadgeKey = "open_reports" | "open_errors" | "provenance_waiting" | "song_checks";
interface NavItem {
  to: string;
  label: string;
  cap: AdminCap;
  icon: ComponentType<{ className?: string }>;
  badge?: BadgeKey;
  end?: boolean;
}
const NAV: Array<{ group: string; items: NavItem[] }> = [
  {
    group: "Watch",
    items: [
      { to: "/admin", label: "Overview", cap: "overview", icon: LayoutDashboard, end: true },
      { to: "/admin/analytics", label: "Analytics", cap: "analytics", icon: ChartLine },
      { to: "/admin/listeners", label: "Listeners", cap: "listeners", icon: Headphones },
      { to: "/admin/health", label: "Health", cap: "health", icon: Activity },
    ],
  },
  {
    group: "Review",
    items: [
      { to: "/admin/moderation", label: "Moderation", cap: "moderate", icon: ShieldAlert, badge: "open_reports" },
      { to: "/admin/provenance", label: "Provenance", cap: "provenance", icon: BadgeCheck, badge: "provenance_waiting" },
      { to: "/admin/song-checks", label: "Song checks", cap: "roles", icon: FileQuestion, badge: "song_checks" },
      { to: "/admin/game", label: "Guess game", cap: "provenance", icon: Ear },
      { to: "/admin/errors", label: "Errors", cap: "errors", icon: Bug, badge: "open_errors" },
    ],
  },
  {
    group: "Manage",
    items: [
      { to: "/admin/songs", label: "Songs", cap: "songs", icon: Music },
      { to: "/admin/labels", label: "Labels", cap: "songs", icon: Tags },
      { to: "/admin/users", label: "Users", cap: "users", icon: Users },
      { to: "/admin/radio", label: "Radio", cap: "radio", icon: Radio },
      { to: "/admin/discord", label: "Discord", cap: "radio", icon: MessagesSquare },
      { to: "/admin/posts", label: "Posts", cap: "radio", icon: Megaphone },
      { to: "/admin/flags", label: "Flags", cap: "flags", icon: ToggleRight },
      { to: "/admin/api", label: "API", cap: "flags", icon: Braces },
      { to: "/admin/team", label: "Team", cap: "roles", icon: UserCog },
      { to: "/admin/audit", label: "Audit log", cap: "audit", icon: ScrollText },
    ],
  },
];

export default function AdminLayout() {
  const { user } = useAuth();
  const who = useQuery({ queryKey: adminKeys.whoami(user?.id ?? "demo"), queryFn: fetchWhoami, enabled: Boolean(user) || ADMIN_DEMO, staleTime: 60_000 });

  if (who.isLoading) return <AdminLoading />;
  if (who.isError || !who.data) {
    return (
      <div className="min-h-screen bg-ink-950 px-6 py-16">
        <div className="mx-auto max-w-xl">
          <ErrorState error={who.error} onRetry={() => void who.refetch()} />
        </div>
      </div>
    );
  }
  if (!who.data.role) return <NotForYou />;
  return <Shell me={who.data} />;
}

/**
 * Links in the console point at panels on a page ("#an-top-songs", "#an-day"). Data loads after the
 * route changes, so look for the panel a few times before giving up.
 */
function useHashScroll() {
  const { pathname, search, hash } = useLocation();
  useEffect(() => {
    if (!hash || hash.length < 2) return;
    const id = decodeURIComponent(hash.slice(1));
    let tries = 0;
    let timer = 0;
    const look = () => {
      const el = document.getElementById(id);
      if (el) {
        const reduce = window.matchMedia?.("(prefers-reduced-motion: reduce)").matches;
        el.scrollIntoView({ behavior: reduce ? "auto" : "smooth", block: "start" });
        return;
      }
      if (++tries < 20) timer = window.setTimeout(look, 100);
    };
    timer = window.setTimeout(look, 30);
    return () => window.clearTimeout(timer);
  }, [pathname, search, hash]);
}

function Shell({ me }: { me: AdminWhoami }) {
  useHashScroll();
  const { signOut } = useAuth();
  const navigate = useNavigate();
  const can = (c: AdminCap) => me.caps.includes(c);
  const counts = useQuery({ queryKey: adminKeys.overview, queryFn: fetchOverview, enabled: can("overview"), staleTime: 60_000 });
  const checks = useQuery({ queryKey: adminKeys.songChecks, queryFn: fetchSongChecks, enabled: can("roles"), staleTime: 60_000 });
  const k = counts.data ? { ...counts.data.kpis, song_checks: checks.data?.waiting.length ?? 0 } : undefined;
  const backups = useQuery({ queryKey: adminKeys.backups, queryFn: fetchBackups, enabled: can("health"), staleTime: 60_000 });
  const alarm = backupAlarm(backups.data, Date.now());

  return (
    <div className="min-h-screen text-fg min-[860px]:flex">
      <a href="#admin-main" className="sr-only focus:not-sr-only focus:fixed focus:left-3 focus:top-3 focus:z-50 focus:bg-accent focus:px-3 focus:py-2 focus:text-accent-fg">
        Skip to content
      </a>
      <aside
        className={cx(
          "sticky top-0 z-30 border-ink-600 bg-ink-900",
          "flex flex-row items-center gap-1 overflow-x-auto border-b px-3 py-2 no-scrollbar",
          "min-[860px]:h-screen min-[860px]:w-[220px] min-[860px]:shrink-0 min-[860px]:flex-col min-[860px]:items-stretch min-[860px]:gap-0 min-[860px]:overflow-y-auto min-[860px]:overflow-x-hidden min-[860px]:border-b-0 min-[860px]:border-r min-[860px]:px-0 min-[860px]:py-0",
        )}
      >
        <Link to="/admin" className="flex shrink-0 items-center gap-2.5 pr-3 min-[860px]:border-b min-[860px]:border-ink-600 min-[860px]:px-5 min-[860px]:py-5" aria-label="ONUS admin overview">
          <LogoMark size={26} />
          <span className="flex flex-col leading-none">
            <span className="wordmark wordmark-plain text-[12px]" data-text="ONUS" aria-hidden>
              ONUS
            </span>
            <span className="mt-1 font-mono text-[0.625rem] font-bold uppercase tracking-[0.24em] text-accent-text">Admin</span>
          </span>
        </Link>

        <nav aria-label="Admin" className="flex shrink-0 flex-row gap-1 min-[860px]:flex-1 min-[860px]:flex-col min-[860px]:gap-5 min-[860px]:px-3 min-[860px]:py-5">
          {NAV.map((g) => {
            const items = g.items.filter((i) => can(i.cap));
            if (!items.length) return null;
            return (
              <div key={g.group} className="flex flex-row gap-1 min-[860px]:flex-col min-[860px]:gap-0.5">
                <p className="hidden px-2 pb-1.5 font-mono text-[0.625rem] font-semibold uppercase tracking-[0.14em] text-fg-subtle min-[860px]:block">{g.group}</p>
                {items.map((i) => {
                  const n = i.badge && k ? k[i.badge] : 0;
                  const Icon = i.icon;
                  return (
                    <NavLink
                      key={i.to}
                      to={i.to}
                      end={i.end}
                      className={({ isActive }) =>
                        cx(
                          "group relative flex min-h-9 shrink-0 items-center gap-2.5 whitespace-nowrap rounded-sm px-2.5 text-sm transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent-ring",
                          isActive ? "bg-ink-800 font-semibold text-fg" : "text-fg-muted hover:bg-ink-850 hover:text-fg",
                        )
                      }
                    >
                      {({ isActive }) => (
                        <>
                          <span className={cx("absolute bottom-1 left-0 top-1 hidden w-[3px] bg-accent min-[860px]:block", !isActive && "opacity-0")} aria-hidden />
                          <Icon className={cx("h-4 w-4 shrink-0", isActive ? "text-accent-text" : "text-fg-subtle group-hover:text-fg-soft")} />
                          <span className="min-[860px]:flex-1">{i.label}</span>
                          {n > 0 && (
                            <span className="inline-flex h-5 min-w-5 items-center justify-center rounded-full bg-flare px-1.5 font-mono text-[0.6875rem] font-bold tabular-nums text-accent-fg" aria-label={`${n} waiting`}>
                              {n > 99 ? "99+" : n}
                            </span>
                          )}
                        </>
                      )}
                    </NavLink>
                  );
                })}
              </div>
            );
          })}
        </nav>

        <div className="flex shrink-0 flex-row items-center gap-1 border-ink-600 pl-2 min-[860px]:flex-col min-[860px]:items-stretch min-[860px]:gap-0.5 min-[860px]:border-t min-[860px]:px-3 min-[860px]:py-4">
          <p className="hidden px-2.5 pb-2 text-xs text-fg-subtle min-[860px]:block">
            {me.handle ? `@${me.handle}` : "Signed in"} · {me.role ? ROLE_LABEL[me.role] : ""}
          </p>
          <FooterLink to="/" icon={ArrowLeft} label="Back to ONUS" />
          <FooterLink to="/radio" icon={Radio} label="Radio" />
          <button
            type="button"
            onClick={() => {
              void signOut().then(() => navigate("/"));
            }}
            className="flex min-h-9 shrink-0 items-center gap-2.5 whitespace-nowrap rounded-sm px-2.5 text-sm text-fg-muted transition-colors hover:bg-ink-850 hover:text-fg focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent-ring"
          >
            <LogOut className="h-4 w-4 shrink-0 text-fg-subtle" aria-hidden />
            Sign out
          </button>
        </div>
      </aside>

      <main id="admin-main" className="min-w-0 flex-1 px-5 pb-16 pt-6 sm:px-8 min-[860px]:px-10 min-[860px]:pt-9">
        {ADMIN_DEMO && (
          <p className="mb-5 inline-flex items-center gap-2 bg-flare px-2.5 py-1 font-mono text-[0.6875rem] font-bold uppercase tracking-[0.12em] text-accent-fg" role="note">
            Demo data · not the real ONUS numbers
          </p>
        )}
        <div className="mx-auto max-w-[1240px]">
          {alarm && (
            <Link to="/admin/health#health-backups-h" className="mb-6 block border-l-4 border-danger bg-ink-850 px-4 py-3 text-sm text-fg hover:bg-ink-800 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent-ring" role="alert">
              <strong className="font-semibold text-danger">Backups need a look.</strong> {alarm}
            </Link>
          )}
          <Suspense fallback={<SkeletonRows rows={6} />}>
            <Outlet context={me} />
          </Suspense>
        </div>
      </main>
    </div>
  );
}

function FooterLink({ to, icon: Icon, label }: { to: string; icon: ComponentType<{ className?: string }>; label: string }) {
  return (
    <Link to={to} className="flex min-h-9 shrink-0 items-center gap-2.5 whitespace-nowrap rounded-sm px-2.5 text-sm text-fg-muted transition-colors hover:bg-ink-850 hover:text-fg focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent-ring">
      <Icon className="h-4 w-4 shrink-0 text-fg-subtle" />
      {label}
    </Link>
  );
}

function AdminLoading() {
  return (
    <div className="min-h-screen bg-ink-950 px-6 py-16 min-[860px]:pl-[260px]" aria-busy="true">
      <p role="status" className="label text-accent-text">
        Opening the admin console
      </p>
      <div className="skeleton mt-6 h-12 w-1/2 max-w-sm" />
      <div className="skeleton mt-8 h-32 w-full max-w-4xl" />
    </div>
  );
}

function NotForYou() {
  return (
    <div className="flex min-h-screen items-center justify-center bg-ink-950 px-6 py-16">
      <div className="max-w-lg text-center">
        <LogoMark size={44} className="mx-auto" />
        <p className="label mt-8">Staff only</p>
        <h1 className="display mt-3 text-5xl sm:text-6xl">Backstage is closed</h1>
        <p className="mt-4 text-fg-soft">This part of ONUS is only for ONUS admins. Everything you can do as a member is on the main site.</p>
        <ButtonLink to="/" className="mt-8">
          Back to ONUS
        </ButtonLink>
      </div>
    </div>
  );
}
