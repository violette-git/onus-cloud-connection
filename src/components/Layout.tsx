import { useCallback, useEffect, useRef, useState } from "react";
import { Link, NavLink, Outlet, useLocation, useNavigate } from "react-router-dom";
import { Bell, CircleHelp, Inbox, LogOut, Menu, Plus, Settings, User, X } from "lucide-react";
import { useAuth } from "../auth/AuthProvider";
import { useUnreadCount } from "../hooks/useUnread";
import { useNotificationCount } from "../hooks/useSocial";
import { displayName } from "../lib/format";
import { Avatar } from "./Avatar";
import { LogoLockup } from "./Logo";
import { ButtonLink, cx } from "./ui";

interface NavItem {
  to: string;
  label: string;
  end?: boolean;
}
const NAV_SIGNED_OUT: NavItem[] = [
  { to: "/explore", label: "Explore" },
  { to: "/requests", label: "Requests" },
  { to: "/collabs", label: "Collabs" },
  { to: "/make", label: "Make" },
  { to: "/forum", label: "Forum" },
  /* ideas-c nav: one entry for Take Lineups, Prompt Detective and the Happy Accident Vault */
  { to: "/play", label: "Play" },
  /* end ideas-c nav */
];
const NAV_SIGNED_IN: NavItem[] = [{ to: "/", label: "Home", end: true }, ...NAV_SIGNED_OUT];

function CountPill({ n, className }: { n: number; className?: string }) {
  return (
    <span className={cx("min-w-[18px] rounded-full bg-accent px-1.5 text-center text-[11px] font-semibold leading-[18px] text-white ring-2 ring-ink-950", className)} aria-hidden>
      {n > 9 ? "9+" : n}
    </span>
  );
}

function UnreadDot({ className }: { className?: string }) {
  return <span className={cx("block h-2 w-2 rounded-full bg-accent ring-2 ring-ink-950", className)} aria-hidden />;
}

function UserMenu() {
  const { profile, user, signOut } = useAuth();
  const [open, setOpen] = useState(false);
  const ref = useRef<HTMLDivElement>(null);
  const navigate = useNavigate();
  const location = useLocation();

  useEffect(() => setOpen(false), [location.pathname]);
  useEffect(() => {
    if (!open) return;
    const onDown = (e: MouseEvent) => {
      if (ref.current && !ref.current.contains(e.target as Node)) setOpen(false);
    };
    const onKey = (e: KeyboardEvent) => e.key === "Escape" && setOpen(false);
    document.addEventListener("mousedown", onDown);
    document.addEventListener("keydown", onKey);
    return () => {
      document.removeEventListener("mousedown", onDown);
      document.removeEventListener("keydown", onKey);
    };
  }, [open]);

  const mini = profile ?? { handle: user?.email?.split("@")[0] ?? "you", display_name: null, avatar_url: null };

  return (
    <div className="relative" ref={ref}>
      <button
        type="button"
        onClick={() => setOpen((o) => !o)}
        aria-expanded={open}
        aria-haspopup="menu"
        data-tip="Your account"
        data-tip-align="end"
        className="flex items-center rounded-full p-0.5 transition-colors hover:bg-ink-700 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent-ring"
      >
        <Avatar profile={mini} size="sm" />
        <span className="sr-only">Open account menu</span>
      </button>
      {open && (
        <div role="menu" className="absolute right-0 top-11 z-40 w-56 moving:animate-pop-in rounded-card border border-ink-500 bg-ink-850 p-1.5 shadow-2xl">
          <div className="border-b border-ink-600 px-3 pb-2.5 pt-1.5">
            <p className="truncate text-sm font-medium text-fg">{displayName(mini)}</p>
            <p className="truncate text-xs text-fg-subtle">@{mini.handle}</p>
          </div>
          {profile && (
            <Link role="menuitem" to={`/u/${profile.handle}`} className="mt-1 flex items-center gap-2.5 rounded-md px-3 py-2 text-sm text-fg-soft hover:bg-ink-700 hover:text-fg">
              <User className="h-4 w-4" aria-hidden /> Profile
            </Link>
          )}
          <Link role="menuitem" to="/settings" className="flex items-center gap-2.5 rounded-md px-3 py-2 text-sm text-fg-soft hover:bg-ink-700 hover:text-fg">
            <Settings className="h-4 w-4" aria-hidden /> Settings
          </Link>
          <button
            role="menuitem"
            type="button"
            onClick={async () => {
              await signOut();
              navigate("/");
            }}
            className="flex w-full items-center gap-2.5 rounded-md px-3 py-2 text-left text-sm text-fg-soft hover:bg-ink-700 hover:text-fg"
          >
            <LogOut className="h-4 w-4" aria-hidden /> Sign out
          </button>
        </div>
      )}
    </div>
  );
}

function MobileDrawer({ open, onClose, unread, notifications }: { open: boolean; onClose: () => void; unread: number; notifications: number }) {
  const { user, profile, signOut } = useAuth();
  const navigate = useNavigate();
  const closeRef = useRef<HTMLButtonElement>(null);
  useEffect(() => {
    if (!open) return;
    // Start keyboard focus inside the menu, on Close.
    closeRef.current?.focus();
    const onKey = (e: KeyboardEvent) => e.key === "Escape" && onClose();
    document.addEventListener("keydown", onKey);
    const overflow = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    return () => {
      document.removeEventListener("keydown", onKey);
      document.body.style.overflow = overflow;
    };
  }, [open, onClose]);
  if (!open) return null;

  const item = "flex items-center justify-between rounded-lg px-3 py-3 text-base text-fg-soft hover:bg-ink-700 hover:text-fg";
  return (
    <div className="fixed inset-0 z-50 xl:hidden">
      <div className="absolute inset-0 moving:animate-fade-in bg-black/70" onClick={onClose} aria-hidden />
      <nav
        aria-label="Mobile"
        className="absolute inset-y-0 right-0 flex w-[min(320px,88vw)] moving:animate-slide-in flex-col overflow-y-auto overscroll-contain border-l border-ink-600 bg-ink-900 px-4 pb-6 pt-4"
      >
        <div className="flex items-center justify-between">
          <span className="pl-2 text-sm text-fg-subtle">Menu</span>
          <button ref={closeRef} type="button" onClick={onClose} className="inline-flex items-center gap-1.5 rounded-md px-2.5 py-2 text-sm font-medium text-fg-muted hover:bg-ink-700 hover:text-fg">
            <X className="h-5 w-5" aria-hidden /> Close
          </button>
        </div>
        {user && (
          <div className="mt-4 flex items-center gap-3 rounded-card border border-ink-600 bg-ink-850 px-3 py-3">
            <Avatar profile={profile ?? { handle: "you", display_name: null, avatar_url: null }} size="md" />
            <div className="min-w-0">
              <p className="truncate text-sm font-medium">{displayName(profile)}</p>
              {profile && <p className="truncate text-xs text-fg-subtle">@{profile.handle}</p>}
            </div>
          </div>
        )}
        <div className="mt-4 flex flex-col gap-1">
          {(user ? NAV_SIGNED_IN : NAV_SIGNED_OUT).map((n) => (
            <NavLink key={n.to} to={n.to} end={n.end} className={({ isActive }) => cx(item, isActive && "bg-ink-800 text-fg")}>
              {n.label}
            </NavLink>
          ))}
          <NavLink to="/help" className={({ isActive }) => cx(item, isActive && "bg-ink-800 text-fg")}>
            <span>Help</span>
            <CircleHelp className="h-5 w-5 text-fg-subtle" aria-hidden />
          </NavLink>
          {user && (
            <>
              <div className="my-2 border-t border-ink-600" />
              <NavLink to="/notifications" className={({ isActive }) => cx(item, isActive && "bg-ink-800 text-fg")}>
                <span>Notifications</span>
                {notifications > 0 && <span className="rounded-full bg-accent px-2 text-xs font-semibold leading-5 text-white">{notifications}</span>}
              </NavLink>
              <NavLink to="/inbox" className={({ isActive }) => cx(item, isActive && "bg-ink-800 text-fg")}>
                <span>Inbox</span>
                {unread > 0 && <span className="rounded-full bg-accent px-2 text-xs font-semibold leading-5 text-white">{unread}</span>}
              </NavLink>
              {profile && (
                <NavLink to={`/u/${profile.handle}`} className={({ isActive }) => cx(item, isActive && "bg-ink-800 text-fg")}>
                  Profile
                </NavLink>
              )}
              <NavLink to="/settings" className={({ isActive }) => cx(item, isActive && "bg-ink-800 text-fg")}>
                Settings
              </NavLink>
            </>
          )}
        </div>
        <div className="mt-auto flex flex-col gap-2 pt-6">
          {user ? (
            <>
              <ButtonLink to="/songs/new" size="lg">
                <Plus className="h-4 w-4" aria-hidden /> Add a song
              </ButtonLink>
              <ButtonLink to="/requests/new" variant="secondary" size="lg">
                Request a song
              </ButtonLink>
              <button
                type="button"
                onClick={async () => {
                  await signOut();
                  onClose();
                  navigate("/");
                }}
                className="h-12 rounded-lg text-sm text-fg-muted hover:bg-ink-700 hover:text-fg"
              >
                Sign out
              </button>
            </>
          ) : (
            <>
              <ButtonLink to="/auth?mode=signup" size="lg">
                Create an account
              </ButtonLink>
              <ButtonLink to="/auth" variant="secondary" size="lg">
                Sign in
              </ButtonLink>
            </>
          )}
        </div>
      </nav>
    </div>
  );
}

function Navbar() {
  const { user, loading } = useAuth();
  const unread = useUnreadCount();
  const unreadCount = unread.data ?? 0;
  const notif = useNotificationCount();
  const notifCount = notif.data ?? 0;
  const [drawer, setDrawer] = useState(false);
  const menuRef = useRef<HTMLButtonElement>(null);
  // Stable, so the drawer's effect (which moves focus in) runs only when it opens.
  const closeDrawer = useCallback(() => {
    setDrawer(false);
    menuRef.current?.focus();
  }, []);
  const location = useLocation();
  useEffect(() => setDrawer(false), [location.pathname]);

  const linkClass = ({ isActive }: { isActive: boolean }) =>
    cx("rounded-md px-3 py-2 text-sm font-medium transition-colors", isActive ? "text-fg" : "text-fg-muted hover:text-fg");

  return (
    <header className="sticky top-0 z-30 border-b border-ink-600/80 bg-ink-950/80 backdrop-blur-md">
      <div className="container-onus flex h-16 items-center justify-between gap-4">
        <div className="flex items-center gap-8">
          <Link to="/" className="rounded-md py-1 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent-ring" aria-label="ONUS home">
            <LogoLockup size="sm" />
          </Link>
          {/* The full row needs about 1000px, and more with Larger text, so it shows from 1280px; narrower screens use the Menu. */}
          <nav aria-label="Main" className="hidden items-center gap-1 xl:flex">
            {(user ? NAV_SIGNED_IN : NAV_SIGNED_OUT).map((n) => (
              <NavLink key={n.to} to={n.to} end={n.end} className={linkClass}>
                {n.label}
              </NavLink>
            ))}
          </nav>
        </div>

        <div className="hidden items-center gap-2 xl:flex">
          {/* Help sits in the same spot on every page, signed in or out (WCAG 3.2.6). */}
          <NavLink
            to="/help"
            className={({ isActive }) =>
              cx("flex items-center gap-1.5 rounded-md px-2.5 py-2 text-sm font-medium transition-colors", isActive ? "text-fg" : "text-fg-muted hover:bg-ink-800 hover:text-fg")
            }
          >
            <CircleHelp className="h-5 w-5" aria-hidden />
            Help
          </NavLink>
          {loading ? (
            <div className="skeleton h-8 w-40" />
          ) : user ? (
            <>
              {/* Icons carry a visible word too, so no one has to guess what a bell or a tray means. */}
              <NavLink
                to="/notifications"
                className={({ isActive }) =>
                  cx("relative flex items-center gap-2 rounded-md px-2.5 py-2 text-sm font-medium transition-colors", isActive ? "text-fg" : "text-fg-muted hover:bg-ink-800 hover:text-fg")
                }
                aria-label={notifCount > 0 ? `Notifications, ${notifCount} unread` : "Notifications"}
              >
                <span className="relative">
                  <Bell className="h-5 w-5" aria-hidden />
                  {notifCount > 0 && <CountPill n={notifCount} className="absolute -right-2.5 -top-2" />}
                </span>
                <span aria-hidden>Notifications</span>
              </NavLink>
              <NavLink
                to="/inbox"
                className={({ isActive }) =>
                  cx("relative flex items-center gap-2 rounded-md px-2.5 py-2 text-sm font-medium transition-colors", isActive ? "text-fg" : "text-fg-muted hover:bg-ink-800 hover:text-fg")
                }
                aria-label={unreadCount > 0 ? `Inbox, ${unreadCount} unread` : "Inbox"}
              >
                <span className="relative">
                  <Inbox className="h-5 w-5" aria-hidden />
                  {unreadCount > 0 && <UnreadDot className="absolute -right-1 -top-1" />}
                </span>
                <span aria-hidden>Inbox</span>
              </NavLink>
              <span className="ml-1">
                <UserMenu />
              </span>
            </>
          ) : (
            <>
              <Link to="/auth" className="rounded-md px-3 py-2 text-sm font-medium text-fg-muted hover:text-fg">
                Sign in
              </Link>
              <ButtonLink to="/auth?mode=signup" size="sm">
                Get started
              </ButtonLink>
            </>
          )}
        </div>

        <button
          type="button"
          ref={menuRef}
          onClick={() => setDrawer(true)}
          className="relative -mr-2 inline-flex items-center gap-2 rounded-md px-2.5 py-2 text-sm font-medium text-fg-soft hover:bg-ink-800 hover:text-fg xl:hidden"
          aria-expanded={drawer}
        >
          <Menu className="h-6 w-6" aria-hidden />
          Menu
          {user && unreadCount + notifCount > 0 && (
            <>
              <UnreadDot className="absolute left-7 top-1.5" />
              <span className="sr-only">, you have unread items</span>
            </>
          )}
        </button>
      </div>
      <MobileDrawer
        open={drawer}
        onClose={closeDrawer}
        unread={unreadCount}
        notifications={notifCount}
      />
    </header>
  );
}

function Footer() {
  return (
    <footer className="mt-24 border-t border-ink-600">
      <div className="container-onus py-12">
        <div className="flex flex-col gap-10 md:flex-row md:items-start md:justify-between">
          <div className="flex flex-col items-start gap-4">
            <LogoLockup size="md" />
            <p className="max-w-xs text-sm text-fg-muted">A home for Suno musicians: songs, people, the forum, collabs, custom song requests and listening games.</p>
          </div>
          <div className="grid grid-cols-2 gap-x-14 gap-y-2 text-sm sm:grid-cols-3">
            <div className="flex flex-col gap-2">
              <span className="mb-1 font-display text-xs font-semibold uppercase tracking-[0.16em] text-fg-subtle">Community</span>
              <Link to="/explore" className="text-fg-muted hover:text-fg">Explore</Link>
              <Link to="/forum" className="text-fg-muted hover:text-fg">Forum</Link>
              <Link to="/play" className="text-fg-muted hover:text-fg">Play: listen, vote and guess</Link>
              <Link to="/songs/new" className="text-fg-muted hover:text-fg">Add a song</Link>
            </div>
            <div className="flex flex-col gap-2">
              <span className="mb-1 font-display text-xs font-semibold uppercase tracking-[0.16em] text-fg-subtle">Make</span>
              <Link to="/make" className="text-fg-muted hover:text-fg">All ways to make</Link>
              <Link to="/requests" className="text-fg-muted hover:text-fg">Song requests</Link>
              <Link to="/requests/new" className="text-fg-muted hover:text-fg">Request a song</Link>
              <Link to="/collabs" className="text-fg-muted hover:text-fg">Collabs</Link>
              <Link to="/recipes" className="text-fg-muted hover:text-fg">Prompt recipes</Link>
              <Link to="/relays" className="text-fg-muted hover:text-fg">Prompt relays</Link>
              <Link to="/seals" className="text-fg-muted hover:text-fg">Sealed songs</Link>
            </div>
            <div className="flex flex-col gap-2">
              <span className="mb-1 font-display text-xs font-semibold uppercase tracking-[0.16em] text-fg-subtle">About</span>
              <Link to="/help" className="text-fg-muted hover:text-fg">Help and glossary</Link>
              <Link to="/terms" className="text-fg-muted hover:text-fg">Terms</Link>
              <Link to="/privacy" className="text-fg-muted hover:text-fg">Privacy</Link>
            </div>
          </div>
        </div>
        <div className="mt-10 flex flex-col gap-2 border-t border-ink-600 pt-6 text-xs text-fg-subtle sm:flex-row sm:items-center sm:justify-between">
          <p>ONUS is an independent community for Suno creators and is not affiliated with Suno.</p>
          <p>© {new Date().getFullYear()} ONUS</p>
        </div>
      </div>
    </footer>
  );
}

/** Escape hides hover and focus tips until the pointer moves or focus changes (WCAG 1.4.13). */
function useDismissableTips() {
  useEffect(() => {
    const root = document.documentElement;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") root.setAttribute("data-tips-off", "");
    };
    const reset = () => root.removeAttribute("data-tips-off");
    document.addEventListener("keydown", onKey);
    document.addEventListener("pointermove", reset);
    document.addEventListener("focusin", reset);
    return () => {
      document.removeEventListener("keydown", onKey);
      document.removeEventListener("pointermove", reset);
      document.removeEventListener("focusin", reset);
    };
  }, []);
}

export function Layout() {
  const location = useLocation();
  useDismissableTips();
  useEffect(() => {
    window.scrollTo(0, 0);
  }, [location.pathname]);
  return (
    <div className="flex min-h-screen flex-col">
      <a href="#main" className="sr-only focus:not-sr-only focus:fixed focus:left-4 focus:top-4 focus:z-50 focus:rounded-md focus:bg-accent focus:px-3 focus:py-2 focus:text-white">
        Skip to content
      </a>
      <Navbar />
      <main id="main" className="flex-1">
        <Outlet />
      </main>
      <Footer />
    </div>
  );
}
