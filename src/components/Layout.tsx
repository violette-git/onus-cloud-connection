import { Suspense, useCallback, useEffect, useRef, useState, type ReactNode } from "react";
import { Link, NavLink, Outlet, useLocation, useNavigate } from "react-router-dom";
import { Bell, ChevronRight, CircleHelp, Inbox, LogOut, Menu, Plus, Radio as RadioIcon, Settings, User, X } from "lucide-react";
import { useAuth } from "../auth/AuthProvider";
import { useWaiting } from "../hooks/useWaiting";
import { waitingTo, waitingWords } from "../lib/features/new/waiting";
import { AlertSlips } from "./alerts/AlertSlips";
import { TestInvite } from "./testInvite/TestInvite";
import { TourGate } from "../tour/TourGate";
import { Count } from "./alerts/Count";
import { displayName } from "../lib/format";
import { Avatar } from "./Avatar";
import { InstallMenuItem } from "./InstallApp";
import { LogoSideLockup } from "./Logo";
import { OnAirStrip } from "./OnAir";
import { ButtonLink, buttonClass, cx } from "./ui";
import { PageLoading } from "./States";
import { RadioPlayerProvider } from "./radio-player/RadioPlayerProvider";
import { EmbedBar, EmbedPlayerProvider } from "./EmbedPlayer";
import { MiniPlayer } from "./radio-player/MiniPlayer";
import { touchLastActive } from "../lib/features/collabFinding";
import { useFlag } from "../lib/flags";
import { useAdsOn } from "../lib/features/paidSpot";
import { useKidsDoor } from "../lib/features/kids";
import { count as tokenCount, useMyTokens, useTokenRules } from "../lib/features/tokens";
import { TokenMark } from "./tokens/Token";
import { useShows } from "../lib/myOnus";
import { HiddenNote } from "./MyOnus";

/** Finding collaborators: stamp "last active" while signed in (at most once an hour; it limits itself). */
function useTouchLastActive(pathname: string) {
  const { user } = useAuth();
  useEffect(() => {
    if (user) void touchLastActive();
  }, [user, pathname]);
}

interface NavItem {
  to: string;
  label: string;
  end?: boolean;
  /** Shown in the Menu drawer only. The wide header row is full (it fills the 1072px signed in), so these stay out of it. */
  drawerOnly?: boolean;
  /** Steps out of the wide row while Larger text makes it tight (index.css); the footer and Home still have it. */
  roomy?: boolean;
}
const NAV_SIGNED_OUT: NavItem[] = [
  /* ONUS Radio leads the menu. Requests moved to the Menu drawer to make room in the wide row. */
  { to: "/radio", label: "Radio" },
  { to: "/explore", label: "Explore" },
  { to: "/challenges", label: "Challenges", roomy: true },
  { to: "/requests", label: "Requests", drawerOnly: true },
  { to: "/collabs", label: "Collabs" },
  /* Finding collaborators: the artist search, in the Menu drawer (the wide row is full); linked from Collabs and Explore. */
  { to: "/find", label: "Find people", drawerOnly: true },
  /* Together: parties, crews, city scenes, mentors and invites. In the Menu drawer and the footer; each page links the others. */
  { to: "/parties", label: "Listening parties", drawerOnly: true },
  { to: "/make", label: "Make" },
  { to: "/forum", label: "Forum" },
  /* Chat (rooms linked to the ONUS Discord server): in the Menu drawer (the wide row is full); on wide screens it is reached from the footer and the Forum. */
  { to: "/chat", label: "Chat", drawerOnly: true },
  /* ideas-c nav: one entry for Take Lineups, Prompt Detective and the Happy Accident Vault */
  { to: "/play", label: "Play" },
  /* end ideas-c nav */
];
const NAV_SIGNED_IN: NavItem[] = [{ to: "/", label: "Home", end: true }, ...NAV_SIGNED_OUT];

/** "ONUS tokens 92" in the account menu. Nothing while they are switched off. */
function MenuTokens() {
  const { user } = useAuth();
  const t = useMyTokens(user?.id).data;
  if (!t) return null;
  return (
    <Link role="menuitem" to="/tokens" className="flex items-center gap-2.5 rounded-md px-3 py-2 text-sm text-fg-soft hover:bg-ink-700 hover:text-fg">
      <TokenMark className="h-4 w-4" /> ONUS tokens <span className="ml-auto font-semibold tabular-nums text-fg">{tokenCount(t.total)}</span>
    </Link>
  );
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
        className="flex h-11 items-center rounded-full p-0.5 transition-colors hover:bg-ink-700 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent-ring"
      >
        <Avatar profile={mini} size="sm" />
        <span className="sr-only">Open account menu</span>
      </button>
      {open && (
        <div role="menu" className="absolute right-0 top-12 z-40 w-56 rounded-card border border-line bg-ink-850 p-1.5 shadow-2xl moving:animate-pop-in">
          {profile ? (
            <Link role="menuitem" to={`/u/${profile.handle}`} className="block rounded-md border-b border-ink-600 px-3 pb-2.5 pt-1.5 hover:bg-ink-700">
              <p className="truncate text-sm font-medium text-fg">{displayName(mini)}</p>
              <p className="truncate text-xs text-fg-subtle">@{mini.handle}</p>
            </Link>
          ) : (
            <div className="border-b border-ink-600 px-3 pb-2.5 pt-1.5">
              <p className="truncate text-sm font-medium text-fg">{displayName(mini)}</p>
              <p className="truncate text-xs text-fg-subtle">@{mini.handle}</p>
            </div>
          )}
          {profile && (
            <Link role="menuitem" to={`/u/${profile.handle}`} className="mt-1 flex items-center gap-2.5 rounded-md px-3 py-2 text-sm text-fg-soft hover:bg-ink-700 hover:text-fg">
              <User className="h-4 w-4" aria-hidden /> Profile
            </Link>
          )}
          <MenuTokens />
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
  const shows = useShows();
  const kids = useKidsDoor();
  const { user, profile, signOut } = useAuth();
  const tokens = useMyTokens(user?.id).data;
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

  const item = "flex min-h-[48px] items-center justify-between rounded px-3 py-3 font-display text-base font-semibold uppercase tracking-[0.04em] stretch-87 simple:normal-case simple:tracking-normal simple:stretch-100";
  const itemIdle = "text-fg-soft hover:bg-ink-700 hover:text-fg";
  const itemActive = "bg-paper text-accent-fg hover:bg-paper hover:text-accent-fg";
  return (
    <div className="nav-menu-drawer fixed inset-0 z-50 xl:hidden">
      <div className="absolute inset-0 moving:animate-fade-in bg-black/70" onClick={onClose} aria-hidden />
      <nav
        aria-label="Mobile"
        className="absolute inset-y-0 right-0 flex w-[min(320px,88vw)] moving:animate-slide-in flex-col overflow-y-auto overscroll-contain border-l border-ink-600 bg-ink-900 px-4 pb-6 pt-4"
      >
        <div className="flex items-center justify-between">
          <span className="label pl-2">Menu</span>
          <button ref={closeRef} type="button" onClick={onClose} className="inline-flex items-center gap-1.5 rounded-md px-2.5 py-2 text-sm font-medium text-fg-muted hover:bg-ink-700 hover:text-fg">
            <X className="h-5 w-5" aria-hidden /> Close
          </button>
        </div>
        {user &&
          (profile ? (
            <Link
              to={`/u/${profile.handle}`}
              onClick={onClose}
              aria-label={`Your profile, ${displayName(profile)}, @${profile.handle}`}
              className="group mt-4 flex items-center gap-3 rounded-card border border-ink-600 bg-ink-850 px-3 py-3 transition-colors hover:border-fg-muted hover:bg-ink-800 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent-ring"
            >
              <Avatar profile={profile} size="md" />
              <div className="min-w-0 flex-1">
                <p className="truncate text-sm font-medium">{displayName(profile)}</p>
                <p className="truncate text-xs text-fg-subtle">@{profile.handle} · View profile</p>
              </div>
              <ChevronRight className="h-5 w-5 shrink-0 text-fg-subtle transition-transform group-hover:translate-x-0.5 group-hover:text-fg" aria-hidden />
            </Link>
          ) : (
            <div className="mt-4 flex items-center gap-3 rounded-card border border-ink-600 bg-ink-850 px-3 py-3">
              <Avatar profile={{ handle: "you", display_name: null, avatar_url: null }} size="md" />
              <div className="min-w-0">
                <p className="truncate text-sm font-medium">{displayName(profile)}</p>
              </div>
            </div>
          ))}
        <div className="mt-4 flex flex-col gap-1">
          {(user ? NAV_SIGNED_IN : NAV_SIGNED_OUT).filter((n) => shows(n.to)).map((n) => (
            <NavLink key={n.to} to={n.to} end={n.end} className={({ isActive }) => cx(item, isActive ? itemActive : itemIdle)}>
              {n.label}
            </NavLink>
          ))}
          {kids && (
            <a href="/kids/" className={cx(item, itemIdle)}>
              Kids
            </a>
          )}
          <NavLink to="/help" className={({ isActive }) => cx(item, isActive ? itemActive : itemIdle)}>
            <span>Help</span>
            <CircleHelp className="h-5 w-5 text-fg-subtle" aria-hidden />
          </NavLink>
          <InstallMenuItem />
          {user && (
            <>
              <div className="my-2 border-t border-ink-600" />
              <NavLink to="/notifications" className={({ isActive }) => cx(item, isActive ? itemActive : itemIdle)}>
                <span>Notifications</span>
                <Count n={notifications} />
                {notifications > 0 && <span className="sr-only">{notifications} new</span>}
              </NavLink>
              <NavLink to="/inbox" className={({ isActive }) => cx(item, isActive ? itemActive : itemIdle)}>
                <span>Inbox</span>
                <Count n={unread} />
                {unread > 0 && <span className="sr-only">{unread} unread</span>}
              </NavLink>
              {profile && (
                <NavLink to={`/u/${profile.handle}`} className={({ isActive }) => cx(item, isActive ? itemActive : itemIdle)}>
                  Profile
                </NavLink>
              )}
              {tokens && (
                <NavLink to="/tokens" className={({ isActive }) => cx(item, isActive ? itemActive : itemIdle)}>
                  <span>ONUS tokens</span>
                  <span className="tabular-nums">{tokenCount(tokens.total)}</span>
                </NavLink>
              )}
              <NavLink to="/settings" className={({ isActive }) => cx(item, isActive ? itemActive : itemIdle)}>
                Settings
              </NavLink>
            </>
          )}
        </div>
        {/* Right and bottom room so the primary button's offset print shadow is never cut by the drawer edge. */}
        <div className="mt-auto flex flex-col gap-3 pb-1.5 pr-2 pt-6">
          {user ? (
            <>
              <ButtonLink to="/songs/new" size="lg">
                <Plus className="h-4 w-4" aria-hidden /> Add songs
              </ButtonLink>
              {shows("/requests/new") && (
                <ButtonLink to="/requests/new" variant="secondary" size="lg">
                  Request a song
                </ButtonLink>
              )}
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
  const shows = useShows();
  const { user, loading } = useAuth();
  const waiting = useWaiting();
  const unreadCount = waiting.messages;
  const notifCount = waiting.notes;
  const [drawer, setDrawer] = useState(false);
  const menuRef = useRef<HTMLButtonElement>(null);
  // Stable, so the drawer's effect (which moves focus in) runs only when it opens.
  const closeDrawer = useCallback(() => {
    setDrawer(false);
    menuRef.current?.focus();
  }, []);
  const location = useLocation();
  useEffect(() => setDrawer(false), [location.pathname]);

  // NTS-style nav: condensed uppercase, and the page you are on flips to a paper block.
  const navText = "font-display text-sm font-[650] uppercase tracking-[0.04em] stretch-87 simple:normal-case simple:tracking-normal simple:stretch-100";
  // Signed in, the row holds Home, Add songs and the bells too, so its links stand closer together.
  const linkClass = ({ isActive }: { isActive: boolean }) =>
    cx("flex h-12 items-center rounded-sm transition-colors", user ? "px-2" : "px-3", navText, isActive ? "bg-paper text-accent-fg" : "text-fg-soft hover:bg-ink-800 hover:text-fg");
  const iconLinkClass = ({ isActive }: { isActive: boolean }) =>
    cx("relative flex h-12 items-center gap-2 rounded-sm px-2.5 transition-colors", navText, isActive ? "bg-paper text-accent-fg" : "text-fg-soft hover:bg-ink-800 hover:text-fg");

  return (
    <header className="sticky top-0 z-30 border-b border-ink-600 bg-ink-950">
      <div className="container-onus flex h-16 items-center justify-between gap-4">
        <div className="flex items-center gap-6">
          <Link to="/" className="rounded-md py-1 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent-ring" aria-label="ONUS Social home">
            <LogoSideLockup size="sm" sub="Social" />
          </Link>
          {/* The full row needs about 1000px, so it shows from 1280px; narrower screens use the Menu. With Larger text it tightens up to fit (see index.css). */}
          <nav aria-label="Main" className="nav-wide hidden items-center gap-0.5 xl:flex">
            {(user ? NAV_SIGNED_IN : NAV_SIGNED_OUT).filter((n) => !n.drawerOnly && shows(n.to)).map((n) => (
              <NavLink key={n.to} to={n.to} end={n.end} className={(a) => cx(linkClass(a), n.roomy && "nav-roomy")}>
                {n.label}
              </NavLink>
            ))}
          </nav>
        </div>

        <div className="nav-wide hidden items-center gap-1 xl:flex">
          {/* Help sits in the same spot on every page, signed in or out (WCAG 3.2.6). */}
          <NavLink to="/help" className={(a) => cx(iconLinkClass(a), "nav-tip")} data-tour="help" data-tip="Help" data-tip-align="end">
            <CircleHelp className="h-5 w-5" aria-hidden />
            {/* With Larger text between 1280 and 1535px this word is visually hidden (still the link's name) so the row fits. */}
            <span className="nav-word">Help</span>
          </NavLink>
          {loading ? (
            <div className="skeleton h-8 w-40" />
          ) : user ? (
            <>
              {/* The way to add a song is on every page. With Larger text the row is tight, so its word gives way to the plus. */}
              <Link to="/songs/new" className={buttonClass("primary", "sm", "nav-tip mx-2 h-10")} data-tip="Add songs" data-tip-align="end">
                <Plus className="h-4 w-4" aria-hidden />
                <span className="nav-word">Add songs</span>
              </Link>
              {/* The bell and the inbox gave up their words for the button and Challenges; their tips and names still say it. */}
              <NavLink
                to="/notifications"
                className={(a) => cx(iconLinkClass(a), "min-w-11 justify-center")}
                data-tip="Notifications"
                data-tip-align="end"
                aria-label={notifCount > 0 ? `Notifications, ${notifCount} unread` : "Notifications"}
              >
                <span className="relative">
                  <Bell className="h-5 w-5" aria-hidden />
                  <Count on n={notifCount} style={{ top: -11, left: 11 }} />
                </span>
              </NavLink>
              <NavLink
                to="/inbox"
                className={(a) => cx(iconLinkClass(a), "min-w-11 justify-center")}
                data-tip="Inbox"
                data-tip-align="end"
                aria-label={unreadCount > 0 ? `Inbox, ${unreadCount} unread` : "Inbox"}
              >
                <span className="relative">
                  <Inbox className="h-5 w-5" aria-hidden />
                  <Count on n={unreadCount} style={{ top: -11, left: 11 }} />
                </span>
              </NavLink>
              <span className="ml-1">
                <UserMenu />
              </span>
            </>
          ) : (
            <>
              <Link to="/auth" className={cx("flex h-11 items-center rounded-sm px-3 text-fg-soft hover:bg-ink-800 hover:text-fg", navText)}>
                Sign in
              </Link>
              <ButtonLink to="/auth?mode=signup" size="sm">
                Get started
              </ButtonLink>
            </>
          )}
        </div>

        {/* Phones and narrow screens: the radio stays one tap away, beside the Menu. */}
        <div className="flex items-center gap-1 xl:hidden">
          <NavLink
            to="/radio"
            className={({ isActive }) => cx("inline-flex h-11 items-center gap-1.5 rounded-sm px-2.5 hover:bg-ink-800 hover:text-fg", navText, isActive ? "text-fg" : "text-fg-soft")}
          >
            <RadioIcon className="h-5 w-5" aria-hidden />
            {/* Signed in, the bell takes the word's place on the narrowest phones. */}
            <span className={user ? "nav-radio-word" : undefined}>Radio</span>
          </NavLink>
          {user && (
            <Link to={waitingTo(waiting)} className="nav-bell relative inline-flex h-11 w-11 items-center justify-center rounded-sm text-fg-soft hover:bg-ink-800 hover:text-fg" aria-label={`Messages and notifications, ${waitingWords(waiting)}`}>
              <Bell className="h-5 w-5" aria-hidden />
              <Count on n={unreadCount + notifCount} />
            </Link>
          )}
          <button
            type="button"
            ref={menuRef}
            data-tour="menu"
            onClick={() => setDrawer(true)}
            className={cx("nav-menu relative -mr-2 inline-flex h-11 items-center gap-2 rounded-sm px-2.5 text-fg-soft hover:bg-ink-800 hover:text-fg xl:hidden", navText)}
            aria-expanded={drawer}
          >
            <Menu className="h-6 w-6" aria-hidden />
            Menu
          </button>
        </div>
      </div>
      <OnAirStrip />
      <MobileDrawer
        open={drawer}
        onClose={closeDrawer}
        unread={unreadCount}
        notifications={notifCount}
      />
    </header>
  );
}

const FOOTER_LINK = "flex min-h-[44px] items-center text-fg-soft underline-offset-4 hover:text-fg hover:underline sm:min-h-[32px]";

/** The ONUS Discord server: an invite that never expires. */
const DISCORD_INVITE = "https://discord.gg/CVFN7fKTy3";

/** A footer link, unless this person switched it off (lib/myOnus.ts). */
function FootLink({ to, children }: { to: string; children: ReactNode }) {
  if (!useShows()(to)) return null;
  return (
    <Link to={to} className={FOOTER_LINK}>
      {children}
    </Link>
  );
}

function Footer() {
  const discordOn = useFlag("discord_link");
  const ads = useAdsOn();
  const kids = useKidsDoor();
  const tokens = Boolean(useTokenRules().data?.length);
  return (
    <footer className="mt-24 overflow-hidden">
      {/* Broadcast strip */}
      <div className="border-y border-ink-600 bg-ink-900">
        <div className="container-onus flex flex-col gap-1 py-3 sm:flex-row sm:items-center sm:justify-between">
          <p className="label text-fg-soft">Free for everyone.{ads.known && (ads.on ? " Chart spots are never for sale." : " No money changes hands, ever.")}</p>
          <p className="label">Made by AI musicians, for AI musicians</p>
        </div>
      </div>
      <div className="container-onus relative pb-0 pt-12">
        <div className="flex flex-col gap-10 md:flex-row md:items-start md:justify-between">
          <div className="flex flex-col items-start gap-4">
            <LogoSideLockup size="md" sub="Social" />
            <p className="max-w-xs text-sm text-fg-muted">A free 24/7 radio and home for AI musicians on any tool: songs, people, the forum, collabs, song requests and listening games.</p>
          </div>
          <div className="grid grid-cols-2 gap-x-14 gap-y-1 text-sm sm:grid-cols-3">
            <div className="flex flex-col">
              <span className="label mb-2">Community</span>
              <FootLink to="/explore">Explore</FootLink>
              <FootLink to="/forum">Forum</FootLink>
              <FootLink to="/chat">Chat</FootLink>
              {discordOn && <a href={DISCORD_INVITE} target="_blank" rel="noopener noreferrer" className={FOOTER_LINK}>ONUS Discord</a>}
              <FootLink to="/parties">Listening parties</FootLink>
              <FootLink to="/crews">Crews</FootLink>
              <FootLink to="/scenes">City scenes</FootLink>
              <FootLink to="/mentors">Mentors</FootLink>
              <FootLink to="/invite">Invite people</FootLink>
              {tokens && <FootLink to="/tokens">ONUS tokens</FootLink>}
              <FootLink to="/challenges">Challenges</FootLink>
              <FootLink to="/play">Play: listen, vote and guess</FootLink>
              <FootLink to="/radio">ONUS Radio</FootLink>
              <FootLink to="/mood">Mood radio</FootLink>
              {kids && <a href="/kids/" className={FOOTER_LINK}>ONUS Kids</a>}
              <FootLink to="/songs/new">Add songs</FootLink>
            </div>
            <div className="flex flex-col">
              <span className="label mb-2">Make</span>
              <FootLink to="/make">All ways to make</FootLink>
              <FootLink to="/requests">Song requests</FootLink>
              <FootLink to="/requests/new">Request a song</FootLink>
              <FootLink to="/collabs">Collabs</FootLink>
              <FootLink to="/recipes">Prompt recipes</FootLink>
              <FootLink to="/relays">Prompt relays</FootLink>
              <FootLink to="/swap">Review swap</FootLink>
              <FootLink to="/seals">Sealed songs</FootLink>
              <FootLink to="/kids-songs">Your songs, for kids</FootLink>
            </div>
            <div className="flex flex-col">
              <span className="label mb-2">About</span>
              <FootLink to="/help">Help and glossary</FootLink>
              <FootLink to="/developers">Developers</FootLink>
              <FootLink to="/terms">Terms</FootLink>
              <FootLink to="/privacy">Privacy</FootLink>
              <FootLink to="/copyright">Copyright</FootLink>
              <FootLink to="/child-safety">Child safety</FootLink>
            </div>
          </div>
        </div>
        <div className="mt-10 flex flex-col gap-2 border-t border-ink-600 pt-6 text-xs text-fg-muted sm:flex-row sm:items-center sm:justify-between">
          <p>ONUS is an independent community for AI music creators and is not affiliated with Suno, Treblo, Google, ElevenLabs, Udio or any other music tool.</p>
          <p className="font-mono">© {new Date().getFullYear()} ONUS</p>
        </div>
        {/* Giant outlined wordmark, cut cleanly through the middle by the bottom edge (the top half shows). Decoration only. */}
        <div aria-hidden className="footer-mark-crop mt-6 select-none">
          <p className="footer-mark display text-center">ONUS</p>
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
  useTouchLastActive(location.pathname);
  useEffect(() => {
    if (!location.hash) {
      window.scrollTo(0, 0);
      return;
    }
    // A link to a section (/help#words): pages load lazily, so on a fresh load the section is not in the
    // page yet when the browser looks for it. Keep looking for about two seconds, then jump to it.
    let id = location.hash.slice(1);
    try {
      id = decodeURIComponent(id);
    } catch {
      /* keep the raw hash */
    }
    let frame = 0;
    let tries = 0;
    const find = () => {
      const el = document.getElementById(id);
      if (el) el.scrollIntoView({ block: "start" });
      else if (++tries < 120) frame = requestAnimationFrame(find);
    };
    find();
    return () => cancelAnimationFrame(frame);
  }, [location.pathname, location.hash]);
  // The radio and the bar for songs sit above the routes, so both keep playing from page to page.
  return (
    <RadioPlayerProvider>
      <EmbedPlayerProvider>
        <div className="flex min-h-screen flex-col">
          <a href="#main" className="sr-only focus:not-sr-only focus:fixed focus:left-4 focus:top-4 focus:z-50 focus:rounded-sm focus:bg-accent focus:px-3 focus:py-2 focus:font-semibold focus:text-accent-fg">
            Skip to content
          </a>
          <Navbar />
          <main id="main" className="flex-1">
            <HiddenNote />
            <Suspense fallback={<PageLoading />}>
              <Outlet />
            </Suspense>
          </main>
          {/* Signing in is one short screen: the pass has its own Terms and Privacy links. */}
          {!/^\/auth(\/|$)/.test(location.pathname) && <Footer />}
          <EmbedBar />
          <MiniPlayer />
          <TestInvite />
          <TourGate />
          <AlertSlips />
        </div>
      </EmbedPlayerProvider>
    </RadioPlayerProvider>
  );
}
