/**
 * The ONUS admin console shell: a sticky left sidebar (220px) with the ONUS mark, links that hide
 * when the role cannot use them, count badges for the queues, and footer links. On a phone a top bar
 * takes its place: the way to the menu page (Menu.tsx) with what waits, and the way back to ONUS
 * (phone.css). Pages render in the Outlet with the admin's whoami as outlet context (see kit.tsx useWhoami).
 */
import { Suspense, useEffect, useLayoutEffect, type ComponentType } from "react";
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
  Smartphone,
  Store,
  ToggleRight,
  UserCog,
  Users,
  Ear,
  FileQuestion,
  Baby,
  Tags,
  ChevronLeft,
  X,
} from "lucide-react";
import { useAuth } from "../../auth/AuthProvider";
import { LogoMark } from "../../components/Logo";
import { ErrorState } from "../../components/States";
import { ButtonLink, cx } from "../../components/ui";
import { AdminNavContext, homeOf, inApp, useSideMenu, type AdminNav } from "./adminNav";
import { SkeletonRows } from "./kit";
import { fetchAndroidTest } from "../../lib/features/testInviteAdmin";
import { adminKidsKey, fetchAdminKids } from "../../lib/features/kids";
import "./phone.css";
import { ADMIN_DEMO, ROLE_LABEL, adminKeys, fetchOverview, fetchSongChecks, fetchWhoami, type AdminCap, type AdminWhoami } from "../../lib/features/admin";

type BadgeKey = "open_reports" | "open_errors" | "provenance_waiting" | "song_checks" | "android_test" | "kids";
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
      { to: "/admin/kids", label: "Kids", cap: "roles", icon: Baby, badge: "kids" },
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
      { to: "/admin/android-test", label: "Android test", cap: "emails", icon: Smartphone, badge: "android_test" },
      { to: "/admin/radio", label: "Radio", cap: "radio", icon: Radio },
      { to: "/admin/discord", label: "Discord", cap: "radio", icon: MessagesSquare },
      { to: "/admin/posts", label: "Posts", cap: "radio", icon: Megaphone },
      { to: "/admin/paid-spot", label: "Paid spot", cap: "flags", icon: Store },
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
  const testers = useQuery({ queryKey: adminKeys.androidTest, queryFn: fetchAndroidTest, enabled: can("emails"), staleTime: 60_000 });
  const kids = useQuery({ queryKey: adminKidsKey, queryFn: fetchAdminKids, enabled: can("roles"), staleTime: 60_000 });
  const k = counts.data ? { ...counts.data.kpis, kids: kids.data?.waiting.length ?? 0, song_checks: checks.data?.waiting.length ?? 0, android_test: testers.data?.people.filter((p) => p.state === "waiting").length ?? 0 } : undefined;

  const side = useSideMenu();
  const { pathname } = useLocation();
  const inMenu = pathname.replace(/\/+$/, "") === "/admin/menu";
  const home = homeOf();
  const nav: AdminNav = {
    groups: NAV.map((g) => ({
      group: g.group,
      items: g.items.filter((i) => can(i.cap)).map((i) => ({ to: i.to, label: i.label, icon: i.icon, queue: Boolean(i.badge), n: i.badge && k ? k[i.badge] : undefined })),
    })).filter((g) => g.items.length),
    kpis: counts.data?.kpis,
  };
  const waiting = nav.groups.flatMap((g) => g.items).reduce((a, i) => a + (i.n ?? 0), 0);
  // The app remembers where each page was left. The website does not, and a long list would open the next page at its end.
  useLayoutEffect(() => {
    if (!side && !inApp() && !window.location.hash) window.scrollTo(0, 0);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [pathname]);
  // In the app this stands inside the app's own <main>.
  const Main = inApp() ? "div" : "main";

  return (
    <AdminNavContext.Provider value={nav}>
      <div className={cx("desk min-h-screen text-fg", side && "flex")} data-phone={!side || undefined}>
        <a href="#admin-main" className="sr-only focus:not-sr-only focus:fixed focus:left-3 focus:top-3 focus:z-50 focus:bg-accent focus:px-3 focus:py-2 focus:text-accent-fg">
          Skip to content
        </a>
        <aside
          hidden={!side}
          className={cx("no-scrollbar sticky top-0 z-30 h-screen w-[220px] shrink-0 flex-col items-stretch overflow-y-auto overflow-x-hidden border-r border-ink-600 bg-ink-900", side && "flex")}
        >
          <Link to="/admin" className="flex shrink-0 items-center gap-2.5 border-b border-ink-600 px-5 py-5" aria-label="ONUS admin overview">
            <LogoMark size={26} />
            <span className="flex flex-col leading-none">
              <span className="wordmark wordmark-plain text-[12px]" data-text="ONUS" aria-hidden>
                ONUS
              </span>
              <span className="mt-1 font-mono text-[0.625rem] font-bold uppercase tracking-[0.24em] text-accent-text">Admin</span>
            </span>
          </Link>

          <nav aria-label="Admin" className="flex flex-1 shrink-0 flex-col gap-5 px-3 py-5">
            {NAV.map((g) => {
              const items = g.items.filter((i) => can(i.cap));
              if (!items.length) return null;
              return (
                <div key={g.group} className="flex flex-col gap-0.5">
                  <p className="px-2 pb-1.5 font-mono text-[0.625rem] font-semibold uppercase tracking-[0.14em] text-fg-subtle">{g.group}</p>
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
                            <span className={cx("absolute bottom-1 left-0 top-1 w-[3px] bg-accent", !isActive && "opacity-0")} aria-hidden />
                            <Icon className={cx("h-4 w-4 shrink-0", isActive ? "text-accent-text" : "text-fg-subtle group-hover:text-fg-soft")} />
                            <span className="flex-1">{i.label}</span>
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

          <div className="flex shrink-0 flex-col items-stretch gap-0.5 border-t border-ink-600 px-3 py-4">
            <p className="px-2.5 pb-2 text-xs text-fg-subtle">
              {me.handle ? `@${me.handle}` : "Signed in"} · {me.role ? ROLE_LABEL[me.role] : ""}
            </p>
            <FooterLink to={home} icon={ArrowLeft} label="Back to ONUS" />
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
        {!side && <TopBar inMenu={inMenu} waiting={waiting} home={home} />}

        <Main id="admin-main" className={cx("min-w-0 flex-1", side ? "px-10 pb-16 pt-9" : "desk-main")}>
          {ADMIN_DEMO && (
            <p className="mb-5 inline-flex items-center gap-2 bg-flare px-2.5 py-1 font-mono text-[0.6875rem] font-bold uppercase tracking-[0.12em] text-accent-fg" role="note">
              Demo data · not the real ONUS numbers
            </p>
          )}
          <div className="mx-auto max-w-[1240px]">
            <Suspense fallback={<SkeletonRows rows={6} />}>
              <Outlet context={me} />
            </Suspense>
          </div>
        </Main>
      </div>
    </AdminNavContext.Provider>
  );
}

/** The phone's bar: back to the menu with how much waits there, and out to ONUS. On the menu itself, only the way out. */
function TopBar({ inMenu, waiting, home }: { inMenu: boolean; waiting: number; home: string }) {
  const navigate = useNavigate();
  const { state } = useLocation();
  return (
    <header className="desk-bar">
      {inMenu ? (
        <span className="desk-mark">
          <LogoMark size={24} />
          ONUS
        </span>
      ) : (
        <Link
          to="/admin/menu"
          className="desk-tomenu"
          onClick={(e) => {
            // Came from the menu: step back to it, so the phone's own back button does not walk through it twice.
            if (e.metaKey || e.ctrlKey || !(state as { fromMenu?: boolean } | null)?.fromMenu) return;
            e.preventDefault();
            navigate(-1);
          }}
        >
          <ChevronLeft aria-hidden />
          Admin menu
          {waiting > 0 && (
            <span className="desk-n" aria-label={`, ${waiting} waiting`}>
              {waiting > 99 ? "99+" : waiting}
            </span>
          )}
        </Link>
      )}
      <Link to={home} className="desk-out">
        <span>
          <span className="desk-long">Back to </span>ONUS
        </span>
        <X aria-hidden />
      </Link>
    </header>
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
    <div className="min-h-screen bg-ink-950 px-6 py-16" aria-busy="true">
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
