import { useEffect } from "react";
import { useLocation } from "react-router-dom";
import { setTabTitle } from "../lib/tabTitle";
import { isAppShell } from "../app/shell";

const TITLES: Array<[RegExp, string]> = [
  /* owner admin console */
  [/^\/admin\/?$/, "Admin · ONUS"],
  [/^\/admin\/analytics$/, "Analytics · Admin · ONUS"],
  [/^\/admin\/listeners$/, "Listeners · Admin · ONUS"],
  [/^\/admin\/moderation$/, "Moderation · Admin · ONUS"],
  [/^\/admin\/provenance$/, "Provenance · Admin · ONUS"],
  [/^\/admin\/songs$/, "Songs · Admin · ONUS"],
  [/^\/admin\/songs\/[^/]+$/, "Song · Admin · ONUS"],
  [/^\/admin\/users$/, "Users · Admin · ONUS"],
  [/^\/admin\/users\/[^/]+$/, "User · Admin · ONUS"],
  [/^\/admin\/errors$/, "Errors · Admin · ONUS"],
  [/^\/admin\/health$/, "Health · Admin · ONUS"],
  [/^\/admin\/radio$/, "Radio · Admin · ONUS"],
  [/^\/admin\/posts$/, "Posts · Admin · ONUS"],
  [/^\/admin\/flags$/, "Flags · Admin · ONUS"],
  [/^\/admin\/team$/, "Team · Admin · ONUS"],
  [/^\/admin\/audit$/, "Audit log · Admin · ONUS"],
  [/^\/admin\/.+$/, "Admin · ONUS"],
  [/^\/$/, "ONUS: a home for AI musicians"],
  [/^\/explore$/, "Explore · ONUS"],
  [/^\/songs\/new$/, "Add songs · ONUS"],
  [/^\/songs\/[^/]+$/, "Song · ONUS"],
  [/^\/songs\/[^/]+\/family$/, "Family tree · ONUS"],
  [/^\/recipes\/new$/, "Share a recipe · ONUS"],
  [/^\/recipes\/[^/]+$/, "Prompt recipe · ONUS"],
  [/^\/recipes$/, "Prompt recipes · ONUS"],
  [/^\/relays\/new$/, "Start a relay · ONUS"],
  [/^\/relays\/[^/]+$/, "Prompt relay · ONUS"],
  [/^\/relays$/, "Prompt relays · ONUS"],
  [/^\/make$/, "Make · ONUS"],
  [/^\/posts\/[^/]+$/, "Post · ONUS"],
  [/^\/playlists\/[^/]+$/, "Playlist · ONUS"],
  [/^\/forum\/new$/, "New topic · ONUS"],
  [/^\/forum\/[^/]+$/, "Forum topic · ONUS"],
  [/^\/forum$/, "Forum · ONUS"],
  [/^\/chat\/[^/]+$/, "Chat room · ONUS"],
  [/^\/chat$/, "Chat · ONUS"],
  [/^\/notifications$/, "Notifications · ONUS"],
  [/^\/u\/[^/]+\/followers$/, "Followers · ONUS"],
  [/^\/u\/[^/]+\/following$/, "Following · ONUS"],
  [/^\/requests\/new$/, "Request a song · ONUS"],
  [/^\/requests\/[^/]+$/, "Song request · ONUS"],
  [/^\/requests$/, "Song requests · ONUS"],
  [/^\/collabs\/new$/, "Start a collab · ONUS"],
  [/^\/collabs\/[^/]+\/edit$/, "Edit collab · ONUS"],
  [/^\/find$/, "Find people · ONUS"],
  [/^\/rooms\/new$/, "Open a room · ONUS"],
  [/^\/rooms\/[^/]+$/, "Collab room · ONUS"],
  [/^\/rooms$/, "Collab rooms · ONUS"],
  [/^\/challenges\/[^/]+$/, "Weekly challenge · ONUS"],
  [/^\/challenges$/, "Weekly challenges · ONUS"],
  [/^\/curators$/, "Curators · ONUS"],
  [/^\/swap$/, "Review swap · ONUS"],
  [/^\/mood$/, "Mood radio · ONUS"],
  [/^\/year$/, "Your year in ONUS"],
  [/^\/tokens$/, "ONUS tokens"],
  [/^\/parties(\/|$)/, "Listening parties · ONUS"],
  [/^\/crews(\/|$)/, "Crews · ONUS"],
  [/^\/scenes(\/|$)/, "City scenes · ONUS"],
  [/^\/mentors$/, "Mentors · ONUS"],
  [/^\/(invite|join)(\/|$)/, "Join ONUS"],
  [/^\/shoutouts$/, "Call the station · ONUS"],
  [/^\/battles$/, "Song battles · ONUS"],
  [/^\/radio-hours$/, "Book the radio · ONUS"],
  [/^\/releases$/, "Release planner · ONUS"],
  [/^\/collabs\/[^/]+$/, "Collab · ONUS"],
  [/^\/collabs$/, "Collabs · ONUS"],
  [/^\/u\/[^/]+$/, "Profile · ONUS"],
  [/^\/inbox/, "Inbox · ONUS"],
  [/^\/settings$/, "Settings · ONUS"],
  [/^\/auth$/, "Sign in · ONUS"],
  [/^\/auth\/callback$/, "Signing in · ONUS"],
  [/^\/auth\/app$/, "Back to the ONUS app · ONUS"],
  [/^\/auth\/welcome$/, "Pick your handle · ONUS"],
  [/^\/reset$/, "Reset password · ONUS"],
  [/^\/terms$/, "Terms · ONUS"],
  [/^\/privacy$/, "Privacy · ONUS"],
  [/^\/copyright$/, "Copyright · ONUS"],
  [/^\/child-safety$/, "Child safety · ONUS"],
  [/^\/help(\/|$)/, "Help · ONUS"],
  /* ideas-c titles */
  [/^\/play$/, "Play · ONUS"],
  [/^\/radio$/, "ONUS Radio"],
  [/^\/me\/song-files$/, "Add songs · ONUS"],
  [/^\/lineups\/new$/, "Start a lineup · ONUS"],
  [/^\/lineups\/[^/]+$/, "Take Lineup · ONUS"],
  [/^\/lineups$/, "Take Lineups · ONUS"],
  [/^\/vault$/, "Happy Accident Vault · ONUS"],
  [/^\/detective\/new$/, "Open a case · ONUS"],
  [/^\/detective\/[^/]+$/, "Prompt Detective case · ONUS"],
  [/^\/detective$/, "Prompt Detective · ONUS"],
  /* end ideas-c titles */
  [/^\/seals\/new$/, "Seal a song · ONUS"],
  [/^\/seals\/[^/]+\/edit$/, "Edit a sealed song · ONUS"],
  [/^\/seals$/, "Sealed songs · ONUS"],
  [/^\/sealed\/[^/]+$/, "A sealed song · ONUS"],
];

/** Screens only the phone app has (src/app). */
const APP_TITLES: Record<string, string> = {
  "/": "Listen",
  "/radio": "Listen",
  "/player": "Player",
  "/radio/station": "ONUS Radio",
  "/search": "Search",
  "/library": "Library",
  "/liked": "Liked songs",
  "/played": "Played lately",
  "/my-songs": "Your songs",
  "/community": "Community",
  "/feed": "Feed",
  "/you": "You",
};

/** Default title per route; pages with real content can refine it with useTitle. */
export function useDocumentTitle() {
  const { pathname } = useLocation();
  useEffect(() => {
    const own = isAppShell() && APP_TITLES[pathname];
    if (own) {
      setTabTitle(`${own} · ONUS`);
      return;
    }
    const match = TITLES.find(([re]) => re.test(pathname));
    setTabTitle(match ? match[1] : "Page not found · ONUS");
  }, [pathname]);
}

export function useTitle(title: string | null | undefined) {
  useEffect(() => {
    if (!title) return;
    // Run after the route-level default title effect, which fires later in the same commit.
    queueMicrotask(() => {
      setTabTitle(`${title} · ONUS`);
    });
  }, [title]);
}
