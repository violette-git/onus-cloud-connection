import { lazy, Suspense, useEffect } from "react";
import { Navigate, Route, Routes, useLocation, useSearchParams } from "react-router-dom";
import { Layout } from "./components/Layout";
import { RequireAuth } from "./components/RequireAuth";
import { PageLoading } from "./components/States";
import { useDocumentTitle } from "./hooks/useDocumentTitle";
import { useHistoryKeeper } from "./hooks/useHistoryKeeper";
import { usePageViews } from "./hooks/usePageViews";
import { useAuth } from "./auth/AuthProvider";
import { isAppShell } from "./app/shell";
import Landing from "./pages/Landing";

const RequestsBoard = lazy(() => import("./pages/RequestsBoard"));
const RequestNew = lazy(() => import("./pages/RequestNew"));
const RequestDetail = lazy(() => import("./pages/RequestDetail"));
const CollabsBoard = lazy(() => import("./pages/CollabsBoard"));
const CollabNew = lazy(() => import("./pages/CollabNew"));
const CollabDetail = lazy(() => import("./pages/CollabDetail"));
const FindPage = lazy(() => import("./pages/Find"));
const RoomsPage = lazy(() => import("./pages/Rooms"));
const RoomNew = lazy(() => import("./pages/RoomNew"));
const RoomDetail = lazy(() => import("./pages/RoomDetail"));
const ProfilePage = lazy(() => import("./pages/Profile"));
const InboxPage = lazy(() => import("./pages/Inbox"));
const GroupChatPage = lazy(() => import("./pages/GroupChat"));
const ThreadPage = lazy(() => import("./pages/Thread"));
const SettingsPage = lazy(() => import("./pages/Settings"));
const MyOnusPage = lazy(() => import("./pages/MyOnus"));
const AuthPage = lazy(() => import("./pages/Auth"));
const AuthCallbackPage = lazy(() => import("./pages/AuthCallback"));
const AuthAppReturnPage = lazy(() => import("./pages/AuthAppReturn"));
const AuthWelcomePage = lazy(() => import("./pages/AuthWelcome"));
const ResetPage = lazy(() => import("./pages/Reset"));
const TermsPage = lazy(() => import("./pages/Terms"));
const PrivacyPage = lazy(() => import("./pages/Privacy"));
const CopyrightPage = lazy(() => import("./pages/Copyright"));
const ChildSafetyPage = lazy(() => import("./pages/ChildSafety"));
const HelpPage = lazy(() => import("./pages/Help"));
const HelpGuidePage = lazy(() => import("./pages/HelpGuide"));
const NotFound = lazy(() => import("./pages/NotFound"));
const Home = lazy(() => import("./pages/Home"));
const Explore = lazy(() => import("./pages/Explore"));
const AddSongs = lazy(() => import("./pages/AddSongs"));
const SongNew = lazy(() => import("./pages/SongNew"));
const SongDetail = lazy(() => import("./pages/SongDetail"));
const PostDetail = lazy(() => import("./pages/PostDetail"));
const FollowList = lazy(() => import("./pages/FollowList"));
const PlaylistDetail = lazy(() => import("./pages/PlaylistDetail"));
const Forum = lazy(() => import("./pages/Forum"));
const ForumNew = lazy(() => import("./pages/ForumNew"));
const ForumTopic = lazy(() => import("./pages/ForumTopic"));
const Notifications = lazy(() => import("./pages/Notifications"));
const SongFamily = lazy(() => import("./pages/SongFamily"));
const Recipes = lazy(() => import("./pages/Recipes"));
const RecipeNew = lazy(() => import("./pages/RecipeNew"));
const RecipeDetail = lazy(() => import("./pages/RecipeDetail"));
const Relays = lazy(() => import("./pages/Relays"));
const RelayNew = lazy(() => import("./pages/RelayNew"));
const RelayDetail = lazy(() => import("./pages/RelayDetail"));
const Make = lazy(() => import("./pages/Make"));
/* ideas-c (Take Lineup, Happy Accident Vault, Prompt Detective): lazy pages */
const Play = lazy(() => import("./pages/Play"));
const LineupsBoard = lazy(() => import("./pages/LineupsBoard"));
const LineupNew = lazy(() => import("./pages/LineupNew"));
const LineupDetail = lazy(() => import("./pages/LineupDetail"));
const Vault = lazy(() => import("./pages/Vault"));
const DetectiveBoard = lazy(() => import("./pages/DetectiveBoard"));
const DetectiveNew = lazy(() => import("./pages/DetectiveNew"));
const DetectiveDetail = lazy(() => import("./pages/DetectiveDetail"));
/* end ideas-c */
/* Sealed Song and Chip-In (ideas 6 and 7) */
const SealsPage = lazy(() => import("./pages/Seals"));
const SealNew = lazy(() => import("./pages/SealNew"));
const SealEdit = lazy(() => import("./pages/SealEdit"));
const SealedPage = lazy(() => import("./pages/Sealed"));
/* ONUS Radio */
const RadioPage = lazy(() => import("./pages/Radio"));
/* Getting heard: weekly challenges and the curator queue */
const ChallengesPage = lazy(() => import("./pages/Challenges"));
const ChallengeDetailPage = lazy(() => import("./pages/ChallengeDetail"));
const CuratorsPage = lazy(() => import("./pages/Curators"));
const SwapPage = lazy(() => import("./pages/Swap"));
const PressKitPage = lazy(() => import("./pages/PressKit"));
const StatsPage = lazy(() => import("./pages/Stats"));
const BattlesPage = lazy(() => import("./pages/Battles"));
const MoodPage = lazy(() => import("./pages/Mood"));
const YearPage = lazy(() => import("./pages/Year"));
const PartiesPage = lazy(() => import("./pages/Parties"));
const PartyPage = lazy(() => import("./pages/Party"));
const CrewsPage = lazy(() => import("./pages/Crews"));
const CrewPage = lazy(() => import("./pages/Crews").then((m) => ({ default: m.CrewPage })));
const ScenesPage = lazy(() => import("./pages/Scenes"));
const ScenePage = lazy(() => import("./pages/Scenes").then((m) => ({ default: m.ScenePage })));
const MentorsPage = lazy(() => import("./pages/Mentors"));
const InvitePage = lazy(() => import("./pages/Invite"));
const TokensPage = lazy(() => import("./pages/Tokens"));
const JoinPage = lazy(() => import("./pages/Invite").then((m) => ({ default: m.JoinPage })));
const ShoutoutsPage = lazy(() => import("./pages/Shoutouts"));
const RadioHoursPage = lazy(() => import("./pages/RadioHours"));
const ReleasesPage = lazy(() => import("./pages/Releases"));
const VersionsPage = lazy(() => import("./pages/Versions"));
const VersionTestPage = lazy(() => import("./pages/VersionTest"));
const GuessPage = lazy(() => import("./pages/Guess"));
const AdminGame = lazy(() => import("./pages/admin/Game"));
/* chat (Discord bridge) */
const ChatPage = lazy(() => import("./pages/Chat"));
const ChatRoomPage = lazy(() => import("./pages/ChatRoom"));

/* Owner admin console: its own shell outside the site Layout (src/pages/admin). The demo build skips sign-in. */
const ADMIN_DEMO = import.meta.env.VITE_ADMIN_DEMO === "1";
const AdminLayout = lazy(() => import("./pages/admin/AdminLayout"));
const AdminMenu = lazy(() => import("./pages/admin/Menu"));
const AdminOverview = lazy(() => import("./pages/admin/Overview"));
const AdminAnalytics = lazy(() => import("./pages/admin/Analytics"));
const AdminListeners = lazy(() => import("./pages/admin/Listeners"));
const AdminModeration = lazy(() => import("./pages/admin/Moderation"));
const AdminProvenance = lazy(() => import("./pages/admin/Provenance"));
const AdminSongChecks = lazy(() => import("./pages/admin/SongChecks"));
const AdminSongs = lazy(() => import("./pages/admin/Songs"));
const AdminSongDetail = lazy(() => import("./pages/admin/SongDetail"));
const AdminLabels = lazy(() => import("./pages/admin/Labels"));
const AdminUsers = lazy(() => import("./pages/admin/Users"));
const AdminUserDetail = lazy(() => import("./pages/admin/UserDetail"));
const AdminPaidSpot = lazy(() => import("./pages/admin/PaidSpot"));
const AdminAndroidTest = lazy(() => import("./pages/admin/AndroidTest"));
const AdminErrors = lazy(() => import("./pages/admin/Errors"));
const AdminHealth = lazy(() => import("./pages/admin/Health"));
const AdminRadio = lazy(() => import("./pages/admin/Radio"));
const AdminDiscord = lazy(() => import("./pages/admin/Discord"));
const AdminPosts = lazy(() => import("./pages/admin/Posts"));
const AdminFlags = lazy(() => import("./pages/admin/Flags"));
const AdminTeam = lazy(() => import("./pages/admin/Team"));
const AdminAudit = lazy(() => import("./pages/admin/Audit"));

/* The phone app's own frame and screens (src/app). The website never loads them. */
const AppLayout = lazy(() => import("./app/AppLayout"));
const ListenPage = lazy(() => import("./app/Listen").then((m) => ({ default: m.ListenPage })));
const PlayerPage = lazy(() => import("./app/Listen").then((m) => ({ default: m.PlayerPage })));
const appTab = (name: "AppExplore" | "SearchPage" | "LibraryPage" | "LikedPage" | "PlayedPage" | "TrendingPage" | "MySongsPage" | "CommunityPage" | "YouPage") =>
  lazy(() => import("./app/Tabs").then((m) => ({ default: m[name] })));
const AppExplore = appTab("AppExplore");
const SearchPage = appTab("SearchPage");
const LibraryPage = appTab("LibraryPage");
const LikedPage = appTab("LikedPage");
const PlayedPage = appTab("PlayedPage");
const TrendingPage = appTab("TrendingPage");
const MySongsPage = appTab("MySongsPage");
const CommunityPage = appTab("CommunityPage");
const YouPage = appTab("YouPage");

/** Screens only the app has. */
const APP_ROUTES = (
  <>
    <Route path="player" element={<PlayerPage />} />
    <Route path="radio/station" element={<RadioPage />} />
    <Route path="search" element={<SearchPage />} />
    <Route path="library" element={<LibraryPage />} />
    <Route path="liked" element={<LikedPage />} />
    <Route path="played" element={<PlayedPage />} />
    <Route
      path="my-songs"
      element={
        <RequireAuth>
          <MySongsPage />
        </RequireAuth>
      }
    />
    <Route path="community" element={<CommunityPage />} />
    <Route
      path="feed"
      element={
        <RequireAuth>
          <Home />
        </RequireAuth>
      }
    />
    <Route path="you" element={<YouPage />} />
  </>
);

/** In the app, Explore opens on its own first screen; "See all" and genres open the site's full lists. */
function AppExploreRoute() {
  const { search } = useLocation();
  if (search.length < 2) return <AppExplore />;
  const q = new URLSearchParams(search);
  return q.get("tab") === "trending" || (q.has("chart") && !q.has("tab")) ? <TrendingPage /> : <Explore />;
}

/** Signed out: the landing page. Signed in: the home feed. */
function IndexRoute() {
  const { user, loading } = useAuth();
  if (loading) return <PageLoading />;
  return user ? <Home /> : <Landing />;
}

/** The one box for adding songs, or the full form when an address asks for a tool (/songs/new?tool=treblo). */
function AddSongsRoute() {
  const [params] = useSearchParams();
  return params.get("tool") ? <SongNew /> : <AddSongs />;
}

/** After the first page settles, fetch the main menu pages in the background so the first tap opens at once. */
const WARM = [
  () => import("./pages/Explore"),
  () => import("./pages/RequestsBoard"),
  () => import("./pages/CollabsBoard"),
  () => import("./pages/Make"),
  () => import("./pages/Forum"),
  () => import("./pages/Play"),
  () => import("./pages/Help"),
  () => import("./pages/Auth"),
];
function useWarmMainPages() {
  useEffect(() => {
    if (typeof window === "undefined") return;
    const conn = (navigator as Navigator & { connection?: { saveData?: boolean } }).connection;
    if (conn?.saveData) return;
    const run = () => WARM.forEach((load) => load().catch(() => undefined));
    const w = window as Window & { requestIdleCallback?: (cb: () => void, o?: { timeout: number }) => number };
    if (w.requestIdleCallback) w.requestIdleCallback(run, { timeout: 4000 });
    else window.setTimeout(run, 2500);
  }, []);
}

function AdminNotFound() {
  return (
    <div className="py-10">
      <p className="label">Admin</p>
      <h1 className="display mt-3 text-5xl">No such page</h1>
      <p className="mt-4 text-fg-soft">That admin page does not exist. Pick one from the menu.</p>
    </div>
  );
}

/** The admin console. On the website it has the window to itself. In the app it opens inside the app's frame, so the music plays on. */
const ADMIN_ROUTES = (
  <Route
    path="admin"
    element={
      ADMIN_DEMO ? (
        <AdminLayout />
      ) : (
        <RequireAuth>
          <AdminLayout />
        </RequireAuth>
      )
    }
  >
    <Route index element={<AdminOverview />} />
    <Route path="menu" element={<AdminMenu />} />
    <Route path="analytics" element={<AdminAnalytics />} />
    <Route path="listeners" element={<AdminListeners />} />
    <Route path="moderation" element={<AdminModeration />} />
    <Route path="provenance" element={<AdminProvenance />} />
    <Route path="song-checks" element={<AdminSongChecks />} />
    <Route path="game" element={<AdminGame />} />
    <Route path="songs" element={<AdminSongs />} />
    <Route path="songs/:id" element={<AdminSongDetail />} />
    <Route path="labels" element={<AdminLabels />} />
    <Route path="users" element={<AdminUsers />} />
    <Route path="users/:id" element={<AdminUserDetail />} />
    <Route path="android-test" element={<AdminAndroidTest />} />
    <Route path="paid-spot" element={<AdminPaidSpot />} />
    <Route path="errors" element={<AdminErrors />} />
    <Route path="health" element={<AdminHealth />} />
    <Route path="radio" element={<AdminRadio />} />
    <Route path="discord" element={<AdminDiscord />} />
    <Route path="posts" element={<AdminPosts />} />
    <Route path="flags" element={<AdminFlags />} />
    <Route path="team" element={<AdminTeam />} />
    <Route path="audit" element={<AdminAudit />} />
    <Route path="*" element={<AdminNotFound />} />
  </Route>
);

function Fallback() {
  return <PageLoading />;
}

export function App() {
  useDocumentTitle();
  usePageViews();
  useHistoryKeeper();
  useWarmMainPages();
  const app = isAppShell();
  return (
    <Suspense fallback={<Fallback />}>
      <Routes>
        {!app && ADMIN_ROUTES}
        <Route element={app ? <AppLayout /> : <Layout />}>
          {app && APP_ROUTES}
          {app && ADMIN_ROUTES}
          <Route index element={app ? <ListenPage /> : <IndexRoute />} />
          <Route path="explore" element={app ? <AppExploreRoute /> : <Explore />} />
          <Route
            path="songs/new"
            element={
              <RequireAuth>
                <AddSongsRoute />
              </RequireAuth>
            }
          />
          <Route path="songs/shared" element={<Navigate to="/songs/new?shared=1&missed=1" replace />} />
          <Route path="songs/:id" element={<SongDetail />} />
          <Route path="songs/:id/family" element={<SongFamily />} />
          <Route path="posts/:id" element={<PostDetail />} />
          <Route path="playlists/:id" element={<PlaylistDetail />} />
          <Route path="forum" element={<Forum />} />
          <Route
            path="forum/new"
            element={
              <RequireAuth>
                <ForumNew />
              </RequireAuth>
            }
          />
          <Route path="forum/:id" element={<ForumTopic />} />
          <Route path="chat" element={<ChatPage />} />
          <Route path="chat/:slug" element={<ChatRoomPage />} />
          <Route
            path="notifications"
            element={
              <RequireAuth>
                <Notifications />
              </RequireAuth>
            }
          />
          <Route path="recipes" element={<Recipes />} />
          <Route
            path="recipes/new"
            element={
              <RequireAuth>
                <RecipeNew />
              </RequireAuth>
            }
          />
          <Route path="recipes/:id" element={<RecipeDetail />} />
          <Route path="relays" element={<Relays />} />
          <Route
            path="relays/new"
            element={
              <RequireAuth>
                <RelayNew />
              </RequireAuth>
            }
          />
          <Route path="relays/:id" element={<RelayDetail />} />
          <Route path="make" element={<Make />} />
          <Route path="requests" element={<RequestsBoard />} />
          <Route
            path="requests/new"
            element={
              <RequireAuth>
                <RequestNew />
              </RequireAuth>
            }
          />
          <Route path="requests/:id" element={<RequestDetail />} />
          <Route path="collabs" element={<CollabsBoard />} />
          <Route
            path="collabs/new"
            element={
              <RequireAuth>
                <CollabNew />
              </RequireAuth>
            }
          />
          <Route path="collabs/:id" element={<CollabDetail />} />
          {/* Finding collaborators: edit a looking-for post, artist search, collab rooms */}
          <Route
            path="collabs/:id/edit"
            element={
              <RequireAuth>
                <CollabNew />
              </RequireAuth>
            }
          />
          <Route path="find" element={<FindPage />} />
          <Route path="rooms" element={<RoomsPage />} />
          <Route
            path="rooms/new"
            element={
              <RequireAuth>
                <RoomNew />
              </RequireAuth>
            }
          />
          <Route path="rooms/:id" element={<RoomDetail />} />
          {/* ideas-c routes: Take Lineup, Happy Accident Vault, Prompt Detective */}
          <Route path="tokens" element={<TokensPage />} />
          <Route path="play" element={<Play />} />
          <Route path="radio" element={app ? <ListenPage only="radio" /> : <RadioPage />} />
          <Route path="me/song-files" element={<Navigate to="/songs/new" replace />} />
          <Route path="lineups" element={<LineupsBoard />} />
          <Route
            path="lineups/new"
            element={
              <RequireAuth>
                <LineupNew />
              </RequireAuth>
            }
          />
          <Route path="lineups/:id" element={<LineupDetail />} />
          <Route path="vault" element={<Vault />} />
          <Route path="detective" element={<DetectiveBoard />} />
          <Route
            path="detective/new"
            element={
              <RequireAuth>
                <DetectiveNew />
              </RequireAuth>
            }
          />
          <Route path="detective/:id" element={<DetectiveDetail />} />
          {/* end ideas-c routes */}
          {/* Sealed Song: the creator's list and form, and the recipient's private page */}
          <Route
            path="seals"
            element={
              <RequireAuth>
                <SealsPage />
              </RequireAuth>
            }
          />
          <Route
            path="seals/new"
            element={
              <RequireAuth>
                <SealNew />
              </RequireAuth>
            }
          />
          <Route
            path="seals/:id/edit"
            element={
              <RequireAuth>
                <SealEdit />
              </RequireAuth>
            }
          />
          <Route path="sealed/:token" element={<SealedPage />} />
          <Route path="u/:handle" element={<ProfilePage />} />
          <Route path="u/:handle/followers" element={<FollowList mode="followers" />} />
          <Route path="u/:handle/following" element={<FollowList mode="following" />} />
          <Route
            path="inbox"
            element={
              <RequireAuth>
                <InboxPage />
              </RequireAuth>
            }
          />
          <Route
            path="inbox/g/:id"
            element={
              <RequireAuth>
                <GroupChatPage />
              </RequireAuth>
            }
          />
          <Route
            path="inbox/:handle"
            element={
              <RequireAuth>
                <ThreadPage />
              </RequireAuth>
            }
          />
          <Route
            path="settings"
            element={
              <RequireAuth>
                <SettingsPage />
              </RequireAuth>
            }
          />
          <Route
            path="settings/my-onus"
            element={
              <RequireAuth>
                <MyOnusPage />
              </RequireAuth>
            }
          />
          <Route path="auth" element={<AuthPage />} />
          {/* The way back from Google, GitHub and the others: on the web, from the phone's browser to the app, and picking a handle. */}
          <Route path="auth/callback" element={<AuthCallbackPage />} />
          <Route path="auth/app" element={<AuthAppReturnPage />} />
          <Route path="auth/welcome" element={<AuthWelcomePage />} />
          <Route path="reset" element={<ResetPage />} />
          <Route path="terms" element={<TermsPage />} />
          <Route path="privacy" element={<PrivacyPage />} />
          <Route path="copyright" element={<CopyrightPage />} />
          <Route path="child-safety" element={<ChildSafetyPage />} />
          <Route path="help" element={<HelpPage />} />
          <Route path="help/:slug" element={<HelpGuidePage />} />
          <Route path="challenges" element={<ChallengesPage />} />
          <Route path="challenges/:id" element={<ChallengeDetailPage />} />
          <Route path="curators" element={<CuratorsPage />} />
          <Route path="swap" element={<SwapPage />} />
          <Route path="battles" element={<BattlesPage />} />
          <Route path="mood" element={<MoodPage />} />
          <Route
            path="year"
            element={
              <RequireAuth>
                <YearPage />
              </RequireAuth>
            }
          />
          <Route path="parties" element={<PartiesPage />} />
          <Route path="parties/:id" element={<PartyPage />} />
          <Route path="crews" element={<CrewsPage />} />
          <Route path="crews/:id" element={<CrewPage />} />
          <Route path="scenes" element={<ScenesPage />} />
          <Route path="scenes/:key" element={<ScenePage />} />
          <Route path="mentors" element={<MentorsPage />} />
          <Route path="invite" element={<InvitePage />} />
          <Route path="join/:handle" element={<JoinPage />} />
          <Route
            path="shoutouts"
            element={
              <RequireAuth>
                <ShoutoutsPage />
              </RequireAuth>
            }
          />
          <Route
            path="radio-hours"
            element={
              <RequireAuth>
                <RadioHoursPage />
              </RequireAuth>
            }
          />
          <Route
            path="releases"
            element={
              <RequireAuth>
                <ReleasesPage />
              </RequireAuth>
            }
          />
          <Route path="versions" element={<VersionsPage />} />
          <Route path="versions/:id" element={<VersionTestPage />} />
          <Route
            path="stats"
            element={
              <RequireAuth>
                <StatsPage />
              </RequireAuth>
            }
          />
          <Route path="u/:handle/press" element={<PressKitPage />} />
          <Route path="guess" element={<GuessPage />} />
          <Route path="*" element={<NotFound />} />
        </Route>
      </Routes>
    </Suspense>
  );
}
