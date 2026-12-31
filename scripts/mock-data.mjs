// Labeled demo data for local checks only (screenshots --mock and ssr-check).
// The app itself never ships or shows this data. Every name starts with "Demo".
//
// mockRest(method, url, accept, user, body) answers a Supabase REST or RPC request the way
// PostgREST would, for the small filter subset the app uses.

import { mock_tokens } from "./mock-tokens.mjs";
import { ideasB } from "./mock-ideas-b.mjs";
import { ideasGifts } from "./mock-ideas-gifts.mjs";
import { mock_convo } from "./mock-convo.mjs";
import { mock_trending } from "./mock-trending.mjs";
import { mock_collab } from "./mock-collab.mjs";
import { mock_growth } from "./mock-growth.mjs";
import { mock_guess } from "./mock-guess.mjs";
import { mock_embed } from "./mock-embed.mjs";
import { mock_track } from "./mock-track.mjs";
import { mock_swap } from "./mock-swap.mjs";
import { mock_tools } from "./mock-tools.mjs";
import { mock_hours } from "./mock-hours.mjs";
import { mock_shouts } from "./mock-shouts.mjs";
import { mock_together } from "./mock-together.mjs";
import { mock_mood } from "./mock-mood.mjs";
import { mock_moments } from "./mock-moments.mjs";
import { mock_listening } from "./mock-listening.mjs";
import { mock_more } from "./mock-more.mjs";
import { mock_talk } from "./mock-talk.mjs";
import { mock_sends } from "./mock-sends.mjs";
import { ADMIN_LIVE_ROUTES, ADMIN_MOCK_ROUTES, ADMIN_RPCS, ADMIN_TABLES } from "./mock-admin.mjs";
import { SOCIAL_MOCK_ROUTES, SOCIAL_TABLES } from "./mock-social.mjs";
import { GUIDE_SLUGS } from "../src/guides/slugs.ts";

export const SUPABASE = "https://lskrhgtxospgnjucjtdp.supabase.co";
export const STORAGE_KEY = "sb-lskrhgtxospgnjucjtdp-auth-token";

const now = Date.now();
export const iso = (minsAgo) => new Date(now - minsAgo * 60000).toISOString();
const day = (daysAhead) => new Date(now + daysAhead * 86400000).toISOString().slice(0, 10);
export const uuid = (n) => `00000000-0000-4000-8000-${String(n).padStart(12, "0")}`;

/* ---------------- people ---------------- */
export const ME = { id: uuid(1), handle: "demo_you", display_name: "Demo You", avatar_url: null, suno_handle: "demo.you" };
export const P2 = { id: uuid(2), handle: "demo_creator", display_name: "Demo Creator", avatar_url: null, suno_handle: "demo.creator" };
export const P3 = { id: uuid(3), handle: "demo_listener", display_name: "Demo Listener", avatar_url: null, suno_handle: null };
const P4 = { id: uuid(4), handle: "demo_newcomer", display_name: "Demo Newcomer", avatar_url: null, suno_handle: null };

const fullProfile = (p, extra = {}) => ({
  ...p,
  bio: "Demo profile used only for local checks.",
  genres: ["Pop", "R&B", "Lo-fi"],
  skills: ["Songwriting", "Vocals"],
  open_to_requests: true,
  open_to_collabs: true,
  created_at: iso(60 * 24 * 40),
  banner_url: null,
  location: null,
  links: [],
  accent: "violet",
  pinned_song_id: null,
  ...extra,
});

export const profiles = [
  fullProfile(ME, { location: "Demo City", links: ["https://example.com/demo", "https://www.youtube.com/@demo"], accent: "teal", pinned_song_id: uuid(701) }),
  fullProfile(P2, { accent: "amber", accent_custom: "#2b4a8c", genres: ["Soul", "Lo-fi", "House"], created_at: iso(60 * 24 * 20) }),
  fullProfile(P3, { open_to_requests: false, accent: "mono", created_at: iso(60 * 24 * 10) }),
  fullProfile(P4, { bio: null, genres: ["Rock"], open_to_requests: false, open_to_collabs: false, created_at: iso(60 * 5) }),
];
export const fullMe = profiles[0];
const byId = (id) => profiles.find((p) => p.id === id);
const mini = (p) => (p ? { id: p.id, handle: p.handle, display_name: p.display_name, avatar_url: p.avatar_url, suno_handle: p.suno_handle } : null);
const card = (p) => (p ? { ...mini(p), bio: p.bio, genres: p.genres, open_to_requests: p.open_to_requests, open_to_collabs: p.open_to_collabs, created_at: p.created_at } : null);

/* ---------------- requests, collabs, messages (v2) ---------------- */
const requests = [
  { id: uuid(101), requester_id: ME.id, title: "Demo request: a birthday song for my sister", brief: "Demo brief. She loves 90s R&B and road trips.\nPlease mention her dog.", occasion: "Birthday", genres: ["R&B", "Pop"], mood: "Warm, playful", budget_tokens: null, deadline: day(9), status: "open", creator_id: null },
  { id: uuid(102), requester_id: P3.id, title: "Demo request: first dance song", brief: "Demo brief for a slow first dance.", occasion: "Wedding", genres: ["Soul", "Indie"], mood: "Tender", budget_tokens: null, deadline: null, status: "open", creator_id: null },
  { id: uuid(103), requester_id: P3.id, title: "Demo request: team launch anthem with a very long title to test wrapping", brief: "Demo brief.", occasion: "Product launch", genres: ["Electronic", "House", "Pop", "Cinematic", "Rock"], mood: "Big", budget_tokens: null, deadline: day(3), status: "open", creator_id: null },
  { id: uuid(104), requester_id: ME.id, title: "Demo request: delivered example", brief: "Demo brief for a delivered request.", occasion: null, genres: ["Lo-fi"], mood: null, budget_tokens: null, deadline: null, status: "delivered", creator_id: P2.id },
].map((r, i) => ({ ...r, created_at: iso(30 + i * 180), updated_at: iso(10) }));

const pitches = [
  { id: uuid(201), request_id: uuid(101), creator_id: P2.id, message: "Demo claim. I would build it around a road trip chorus.", price_tokens: null, sample_url: "https://suno.com/song/" + uuid(901), status: "pending", created_at: iso(20) },
  { id: uuid(202), request_id: uuid(101), creator_id: P3.id, message: "Demo claim with no sample.", price_tokens: null, sample_url: null, status: "pending", created_at: iso(15) },
];
const deliveries = [
  { id: uuid(301), request_id: uuid(104), creator_id: P2.id, suno_url: "https://suno.com/song/" + uuid(902), suno_song_id: uuid(902), note: "Demo delivery note.", created_at: iso(12) },
  { id: uuid(302), request_id: uuid(104), creator_id: P2.id, suno_url: "https://suno.com/s/demoShort", suno_song_id: null, note: null, created_at: iso(300) },
];
const collabs = [
  { id: uuid(401), author_id: P2.id, title: "Demo collab: need a soulful hook", description: "Demo description for a lo-fi track that needs vocals.", looking_for: ["Vocals", "Lyrics"], genres: ["Lo-fi", "Soul"], suno_url: "https://suno.com/song/" + uuid(903), status: "open" },
  { id: uuid(402), author_id: ME.id, title: "Demo collab: cover art for an EP", description: "Demo description for cover art.", looking_for: ["Cover art"], genres: ["Indie"], suno_url: null, status: "open" },
].map((c, i) => ({ ...c, created_at: iso(45 + i * 200) }));
const collabReplies = [{ id: uuid(501), post_id: uuid(401), author_id: ME.id, message: "Demo reply. I can try a hook.", suno_url: "https://suno.com/s/demoReply", created_at: iso(5) }];
const messages = [
  { id: uuid(601), sender_id: P2.id, recipient_id: ME.id, body: "Demo message: thanks for picking my claim!", created_at: iso(90), read_at: iso(80) },
  { id: uuid(602), sender_id: ME.id, recipient_id: P2.id, body: "Demo reply: can you make the chorus a bit longer?", created_at: iso(60), read_at: null },
  { id: uuid(603), sender_id: P3.id, recipient_id: ME.id, body: "Demo unread message.", created_at: iso(4), read_at: null },
];

/* ---------------- social suite (v2.1) ---------------- */
const songs = [
  { id: uuid(701), owner_id: ME.id, n: 911, title: "Demo song: Porch Light", description: "Demo description. Written on a slow Sunday.", genres: ["Soul", "Lo-fi"], mins: 60 * 24 * 3, tool: { model_version: "v5.5" } },
  { id: uuid(702), owner_id: P2.id, n: 912, title: "Demo song: Night Bus Home", description: null, genres: ["House", "Electronic"], mins: 60 * 30, tool: { model_version: "v4.5+", ai_level: "ai_generated", credits: "Demo credits: my lyrics, Suno vocals and instrumental, mixed by me" } },
  { id: uuid(703), owner_id: P2.id, n: 913, title: "Demo song: Paper Boats", description: "Demo description for a gentle folk tune.", genres: ["Folk"], mins: 60 * 5 },
  { id: uuid(704), owner_id: P3.id, n: 914, title: "Demo song with a deliberately long title to test how rows truncate on phones", description: null, genres: ["Pop", "R&B"], mins: 25 },
  // The delivered song from the backed request (same Suno id as delivery 301), for the Made with credits.
  { id: uuid(705), owner_id: P2.id, n: 902, title: "Demo song: backed birthday song", description: null, genres: ["Lo-fi"], mins: 60 * 24 * 12 },
  // Songs from other tools (multi-tool uploads): no Suno link, the tool's own page link, plan, model and AI label.
  {
    id: uuid(706), owner_id: ME.id, title: "Demo song: Treblo Tidewater", description: "Demo description. Made with Treblo.", genres: ["Ambient"], mins: 60 * 24 * 20,
    tool: { made_with: "treblo", source_url: "https://treblo.com/song/demo-tidewater", made_plan: "pro", model_version: "v2", ai_level: "ai_core", provenance_status: null },
  },
  {
    id: uuid(707), owner_id: P2.id, title: "Demo song: Udio Glass Harbor", description: null, genres: ["Indie"], mins: 60 * 24 * 21,
    tool: { made_with: "udio", source_url: "https://www.udio.com/songs/demoGlassHarbor", made_plan: "standard", model_version: null, ai_level: "ai_generated", radio_ok: false },
  },
  {
    id: uuid(708), owner_id: P3.id, title: "Demo song: Eleven Orchard", description: null, genres: ["Pop"], mins: 60 * 24 * 22,
    tool: { made_with: "eleven_music", source_url: null, made_plan: "creator", model_version: "v1", ai_level: "ai_generated", radio_ok: false, provenance_status: "verified", provenance_source: "eleven_watermark", provenance_checked_at: iso(60 * 24 * 21) },
  },
  // A human-made song, added as a SoundCloud link (ONUS Guess task): plays in SoundCloud's own player.
  {
    id: uuid(709), owner_id: P3.id, title: "Demo song: Porch Session Take Two", description: "Demo description. Recorded live, no AI.", genres: ["Folk"], mins: 60 * 24 * 40,
    tool: { made_with: "other", source_url: "https://soundcloud.com/demo-listener/porch-session-take-two", made_plan: null, model_version: null, ai_level: "no_ai" },
  },
  // MANY_SONGS=120: enough demo songs for a full chart (scripts/trending-check.mjs).
  ...Array.from({ length: Number(globalThis.process?.env?.MANY_SONGS ?? 0) }, (_, i) => ({
    id: uuid(70000 + i), owner_id: [ME.id, P2.id, P3.id][i % 3], n: 71000 + i, title: `Demo song ${i + 10}: ${["Slow Kettle", "Porch Radio", "Left on Read Again and Again", "Tin Roof", "Six Missed Calls"][i % 5]}`,
    description: null, genres: [["Folk"], ["House", "Electronic"], ["Pop"]][i % 3], mins: 60 * 24 * (i % 2 ? 1 : 400), tool: { model_version: "v5.5" },
  })),
].map((s) => ({
  id: s.id,
  owner_id: s.owner_id,
  suno_url: s.n ? `https://suno.com/song/${uuid(s.n)}` : null,
  suno_song_id: s.n ? uuid(s.n) : null,
  title: s.title,
  description: s.description,
  genres: s.genres,
  created_at: iso(s.mins),
  made_with: "suno",
  made_plan: null,
  model_version: null,
  ai_level: null,
  credits: null,
  source_url: null,
  eleven_enterprise_license: false,
  radio_ok: true,
  provenance_status: null,
  provenance_source: null,
  provenance_checked_at: null,
  ...(s.tool ?? {}),
}));
const songWithOwner = (s) => (s ? { ...s, owner: mini(byId(s.owner_id)) } : null);

const posts = [
  { id: uuid(801), author_id: P2.id, body: "Demo post: finally finished the bridge on this one. Headphones recommended.", song_id: uuid(702), mins: 40, edited_at: null },
  { id: uuid(802), author_id: ME.id, body: "Demo post: what prompt tricks do you use to keep vocals dry?", song_id: null, mins: 60 * 7, edited_at: iso(60 * 6) },
  { id: uuid(803), author_id: P3.id, body: "Demo post from yesterday.", song_id: null, mins: 60 * 26, edited_at: null },
].map((p) => ({ id: p.id, author_id: p.author_id, body: p.body, song_id: p.song_id, created_at: iso(p.mins), edited_at: p.edited_at }));

const comments = [
  { id: uuid(1001), author_id: P2.id, song_id: uuid(701), post_id: null, parent_id: null, body: "Demo comment: love the chord change at the end.", created_at: iso(120) },
  { id: uuid(1002), author_id: ME.id, song_id: uuid(701), post_id: null, parent_id: uuid(1001), body: "Demo reply: thank you!", created_at: iso(100) },
  { id: uuid(1003), author_id: P3.id, song_id: null, post_id: uuid(801), parent_id: null, body: "Demo comment on a post.", created_at: iso(30) },
  // Song conversations: a Reddit-style tree on Porch Light, 5 levels deep at its deepest (scripts/mock-convo.mjs adds the votes).
  { id: uuid(1004), author_id: P2.id, song_id: uuid(701), post_id: null, parent_id: uuid(1002), body: "Demo reply: was the key change on purpose or a happy accident?", created_at: iso(95) },
  { id: uuid(1005), author_id: ME.id, song_id: uuid(701), post_id: null, parent_id: uuid(1004), body: "Demo reply: a happy accident. I kept the take because of it.", created_at: iso(90) },
  { id: uuid(1006), author_id: P3.id, song_id: uuid(701), post_id: null, parent_id: uuid(1005), body: "Demo reply: that is the best kind.", created_at: iso(80) },
  { id: uuid(1007), author_id: P3.id, song_id: uuid(701), post_id: null, parent_id: uuid(1001), body: "Demo reply: same here, the last chorus hits hard.", created_at: iso(70) },
  { id: uuid(1008), author_id: P3.id, song_id: uuid(701), post_id: null, parent_id: null, body: "Demo comment: the vocals sit a little low in the mix for me.", created_at: iso(60) },
  { id: uuid(1009), author_id: P2.id, song_id: uuid(701), post_id: null, parent_id: uuid(1008), body: "Demo reply: try it on headphones, it opens up.", created_at: iso(50) },
  { id: uuid(1010), author_id: P4.id, song_id: uuid(701), post_id: null, parent_id: null, body: "Demo comment: first time hearing this, added it to my late night list.", created_at: iso(20) },
  { id: uuid(1011), author_id: P4.id, song_id: uuid(701), post_id: null, parent_id: null, body: "Demo comment: buried by downvotes, so it starts folded.", created_at: iso(10) },
];
const songLikes = [
  { song_id: uuid(702), user_id: ME.id },
  { song_id: uuid(701), user_id: P2.id },
];
const postLikes = [{ post_id: uuid(801), user_id: ME.id }];
const follows = [
  { follower_id: ME.id, followee_id: P2.id },
  { follower_id: P2.id, followee_id: ME.id },
  { follower_id: P3.id, followee_id: ME.id },
];
const genreFollows = [
  { user_id: ME.id, genre: "Soul" },
  { user_id: ME.id, genre: "Demo genre" },
];
const playlists = [
  { id: uuid(1101), owner_id: ME.id, title: "Demo playlist: late night", description: "Demo description for a playlist.", created_at: iso(60 * 24) },
  { id: uuid(1102), owner_id: ME.id, title: "Demo playlist: empty", description: null, created_at: iso(60 * 2) },
];
const playlistSongs = [
  { playlist_id: uuid(1101), song_id: uuid(702), position: 1 },
  { playlist_id: uuid(1101), song_id: uuid(701), position: 2 },
  { playlist_id: uuid(1101), song_id: uuid(704), position: 3 },
];
const videos = [{ id: uuid(1201), owner_id: ME.id, title: "Demo video: visualizer", youtube_id: "aqz-KE-bpKQ", created_at: iso(60 * 50) }];
const topics = [
  { id: uuid(1301), author_id: P2.id, category: "prompts", title: "Demo topic: style tags that keep vocals upfront", body: "Demo body. Share what works for you.", song_id: uuid(702), created_at: iso(60 * 30), last_activity_at: iso(20), reply_count: 2 },
  { id: uuid(1302), author_id: ME.id, category: "feedback", title: "Demo topic: is my mix too bright?", body: "Demo body asking for feedback.", song_id: null, created_at: iso(60 * 50), last_activity_at: iso(60 * 49), reply_count: 0 },
];
const forumReplies = [
  { id: uuid(1401), topic_id: uuid(1301), author_id: ME.id, body: "Demo forum reply.", created_at: iso(60) },
  { id: uuid(1402), topic_id: uuid(1301), author_id: P3.id, body: "Another demo forum reply.", created_at: iso(20) },
];
const notifications = [
  { id: uuid(1501), user_id: ME.id, actor_id: P2.id, kind: "song_like", song_id: uuid(701), post_id: null, topic_id: null, request_id: null, collab_id: null, read_at: null, created_at: iso(15) },
  { id: uuid(1502), user_id: ME.id, actor_id: P3.id, kind: "follow", song_id: null, post_id: null, topic_id: null, request_id: null, collab_id: null, read_at: null, created_at: iso(50) },
  { id: uuid(1503), user_id: ME.id, actor_id: P2.id, kind: "pitch", song_id: null, post_id: null, topic_id: null, request_id: uuid(101), collab_id: null, read_at: iso(60 * 30), created_at: iso(60 * 31) },
  { id: uuid(1504), user_id: ME.id, actor_id: P3.id, kind: "forum_reply", song_id: null, post_id: null, topic_id: uuid(1302), request_id: null, collab_id: null, read_at: iso(60 * 40), created_at: iso(60 * 41) },
];

// Songs in messages and tags in comments (scripts/mock-sends.mjs).
const SENDS = mock_sends({ uuid, iso, songs, profiles, ME, P2, P3, P4, comments, messages });
notifications.push(...SENDS.notifications);

const count = (rows, pred) => rows.filter(pred).length;
const songStats = songs.map((s) => ({
  song_id: s.id,
  like_count: count(songLikes, (l) => l.song_id === s.id),
  comment_count: count(comments, (c) => c.song_id === s.id),
}));
const postStats = posts.map((p) => ({
  post_id: p.id,
  like_count: count(postLikes, (l) => l.post_id === p.id),
  comment_count: count(comments, (c) => c.post_id === p.id),
}));
const profileStats = profiles.map((p) => ({
  profile_id: p.id,
  follower_count: count(follows, (f) => f.followee_id === p.id),
  following_count: count(follows, (f) => f.follower_id === p.id),
  song_count: count(songs, (s) => s.owner_id === p.id),
}));

// Family Tree, Prompt Recipes and Prompt Relay fixtures (scripts/mock-ideas-b.mjs).
const IDEAS_B = ideasB({ uuid, iso, mini, byId, songs, ME, P2, P3 });
// Sealed Song and request backing fixtures (scripts/mock-ideas-gifts.mjs). No tokens, no money.
const GIFTS = ideasGifts({ uuid, iso, mini, byId, ME, P2, P3 });
// Song conversations fixtures (scripts/mock-convo.mjs, scripts/mock-trending.mjs).
const CONVO = mock_convo({ uuid, iso, mini, byId, songs, ME, P2, P3, P4, comments, songLikes });
const TREND = mock_trending({ uuid, iso, mini, byId, songs, ME, P2, P3 });
const COLLAB = mock_collab({ uuid, iso, mini, byId, songs, profiles, collabs, ME, P2, P3 });
// Getting heard fixtures: challenges, curators, badges, TikTok and Vimeo videos (scripts/mock-growth.mjs).
const GROWTH = mock_growth({ uuid, iso, mini, byId, songs, videos, ME, P2, P3, P4 });
// ONUS Guess fixtures (scripts/mock-guess.mjs).
const GUESS = mock_guess({ uuid, ME, P2, P3 });
// Review swaps and the founding artist badge (scripts/mock-swap.mjs).
const SWAP = mock_swap({ uuid, iso, songs, ME, P2, P3 });
// Albums, press kits, two versions and an artist's numbers (scripts/mock-tools.mjs).
const TOOLS = mock_tools({ uuid, iso, songs, ME, P2 });
// First plays, artist hours, battles and release plans (scripts/mock-hours.mjs).
const HOURS = mock_hours({ uuid, iso, songs, ME, P2, P3 });
// Dedications and voice messages for the radio (scripts/mock-shouts.mjs).
const SHOUTS = mock_shouts({ uuid, iso, songs, ME, P2 });
playlists.push(...TOOLS.playlists);
playlistSongs.push(...TOOLS.playlistSongs);
// The fuller feed, reposts, shared playlists and groups (scripts/mock-more.mjs).
const MORE = mock_more({ uuid, iso, songs, profiles, ME, P2, P3, P4, posts, playlists, playlistSongs, notifications, songStats, postStats });
// Lyric cards and comments that point at a moment (scripts/mock-moments.mjs).
const MOMENTS = mock_moments({ uuid, comments });
// While you were away, your days and the listening history (scripts/mock-listening.mjs).
const LISTENING = mock_listening({ uuid, songs, people: [ME, P2, P3] });
GROWTH.tables.profile_badges.push(...SWAP.badges);
notifications.push(...SWAP.notifications);
// Usage counts, site errors and feature flags (scripts/mock-track.mjs).
const TRACK = mock_track();
/* ---------------- ideas-c: Take Lineup, Happy Accident Vault, Prompt Detective ---------------- */
const songUrl = (n) => `https://suno.com/song/${uuid(n)}`;
const lineupRows = [
  { id: uuid(1601), creator_id: P2.id, title: "Demo lineup: which take of Porch Light should I keep?", prompt: "Demo prompt: warm soul, brushed drums, late night porch.", status: "open", closes_at: iso(-60 * 30), winner_take_id: null, song_id: null, vote_count: 2, created_at: iso(60 * 5), closed_at: null },
  { id: uuid(1602), creator_id: P2.id, title: "Demo lineup: closed example", prompt: "Demo prompt for a closed lineup.", status: "closed", closes_at: null, winner_take_id: uuid(1613), song_id: uuid(703), vote_count: 2, created_at: iso(60 * 50), closed_at: iso(60 * 2) },
  { id: uuid(1603), creator_id: ME.id, title: "Demo lineup: my own lineup", prompt: "Demo prompt for my own lineup.", status: "open", closes_at: null, winner_take_id: null, song_id: null, vote_count: 3, created_at: iso(60 * 3), closed_at: null },
];
const lineupTakes = [
  { id: uuid(1611), lineup_id: uuid(1601), suno_url: songUrl(1911), label: "Demo label: slow", position: 1 },
  { id: uuid(1612), lineup_id: uuid(1601), suno_url: songUrl(1912), label: null, position: 2 },
  { id: uuid(1613), lineup_id: uuid(1602), suno_url: songUrl(1913), label: "Demo label: the keeper", position: 1 },
  { id: uuid(1614), lineup_id: uuid(1602), suno_url: songUrl(1914), label: "Demo label: brighter", position: 2 },
  { id: uuid(1615), lineup_id: uuid(1602), suno_url: songUrl(1915), label: null, position: 3 },
  { id: uuid(1616), lineup_id: uuid(1603), suno_url: songUrl(1916), label: "Demo label: first try", position: 1 },
  { id: uuid(1617), lineup_id: uuid(1603), suno_url: songUrl(1917), label: null, position: 2 },
].map((t) => ({ ...t, created_at: iso(60 * 5) }));
const lineupVotes = [
  { lineup_id: uuid(1601), voter_id: ME.id, take_id: uuid(1611), reason: "Demo reason: the slower one breathes." },
  { lineup_id: uuid(1602), voter_id: P3.id, take_id: uuid(1613), reason: "Demo reason: the chorus lands harder." },
  { lineup_id: uuid(1602), voter_id: ME.id, take_id: uuid(1614), reason: null },
].map((v) => ({ ...v, created_at: iso(60), updated_at: iso(60) }));
const lineupTallies = lineupTakes
  .filter((t) => t.lineup_id === uuid(1602))
  .map((t) => ({ lineup_id: t.lineup_id, take_id: t.id, position: t.position, label: t.label, suno_url: t.suno_url, votes: count(lineupVotes, (v) => v.take_id === t.id), is_winner: t.id === uuid(1613) }));
const accidentRows = [
  { id: uuid(1701), song_id: uuid(701), marked_by: P2.id, at_seconds: 83, kind: "key_change", note: "Demo accident: the whole band jumps up a key.", creator_verdict: null, creator_prompt_note: null, verdict_at: null },
  { id: uuid(1702), song_id: uuid(702), marked_by: ME.id, at_seconds: 145, kind: "stray_ad_lib", note: "Demo accident: a little laugh before the drop.", creator_verdict: "pure_accident", creator_prompt_note: "Demo prompt note: I only asked for dry vocals.", verdict_at: iso(30) },
].map((a) => ({ ...a, created_at: iso(120) }));
const accidentVotes = [
  { accident_id: uuid(1701), user_id: ME.id, created_at: iso(20) },
  { accident_id: uuid(1702), user_id: P3.id, created_at: iso(20) },
  { accident_id: uuid(1702), user_id: P2.id, created_at: iso(20) },
];
const caseRows = [
  { id: uuid(1801), creator_id: P2.id, title: "Demo case: guess my lo-fi prompt", song_id: uuid(702), suno_url: songUrl(912), reveal_at: iso(-60 * 48), status: "open", guess_count: 4, revealed_at: null },
  { id: uuid(1802), creator_id: P2.id, title: "Demo case: revealed example", song_id: null, suno_url: songUrl(1922), reveal_at: iso(60 * 3), status: "revealed", guess_count: 2, revealed_at: iso(60 * 3) },
  { id: uuid(1803), creator_id: ME.id, title: "Demo case: my own case", song_id: uuid(701), suno_url: songUrl(911), reveal_at: iso(-60 * 5), status: "open", guess_count: 0, revealed_at: null },
].map((c) => ({ ...c, created_at: iso(60 * 10) }));
const caseSecrets = [
  { case_id: uuid(1801), true_tags: ["lo-fi", "piano"], true_prompt: null },
  { case_id: uuid(1802), true_tags: ["soul", "female vocals", "piano"], true_prompt: "Demo true prompt: soul, female vocals, piano, rainy." },
  { case_id: uuid(1803), true_tags: ["soul", "lo-fi"], true_prompt: "Demo secret prompt for my case." },
];
const caseGuesses = [{ case_id: uuid(1801), guesser_id: ME.id, tags: ["lo-fi", "synth"], created_at: iso(30), updated_at: iso(30) }];
const caseScores = [
  { case_id: uuid(1802), guesser_id: ME.id, tags: ["piano", "soul", "synth"], hits: ["piano", "soul"], score: 2, total_tags: 3, created_at: iso(60 * 4) },
  { case_id: uuid(1802), guesser_id: P3.id, tags: ["piano"], hits: ["piano"], score: 1, total_tags: 3, created_at: iso(60 * 5) },
];
const ideasCNotifications = [
  { id: uuid(1505), kind: "lineup_closed", actor_id: P2.id, lineup_id: uuid(1602), song_id: null, case_id: null, mins: 100 },
  { id: uuid(1506), kind: "accident_marked", actor_id: P2.id, lineup_id: null, song_id: uuid(701), case_id: null, mins: 110 },
  { id: uuid(1507), kind: "case_revealed", actor_id: P2.id, lineup_id: null, song_id: null, case_id: uuid(1802), mins: 120 },
].map((n) => ({ id: n.id, user_id: ME.id, actor_id: n.actor_id, kind: n.kind, song_id: n.song_id, post_id: null, topic_id: null, request_id: null, collab_id: null, lineup_id: n.lineup_id, case_id: n.case_id, read_at: iso(n.mins - 5), created_at: iso(n.mins) }));
notifications.push(...ideasCNotifications);
/* end ideas-c fixtures */
/* weather takes fixtures (idea 9): takes of Paper Boats for every time of day plus rain, so a take always fits */
const weatherTakes = [
  ["morning", 931, "Demo take: brighter, more guitar"],
  ["afternoon", 932, null],
  ["evening", 933, "Demo take: slower"],
  ["late_night", 934, "Demo take: just piano"],
  ["rain", 935, null],
].map(([moment, n, label], i) => ({
  id: uuid(2101 + i),
  song_id: uuid(703),
  moment,
  suno_url: songUrl(n),
  suno_song_id: uuid(n),
  label,
  position: i + 1,
  created_at: iso(60),
  updated_at: iso(60),
}));
/* end weather takes fixtures */

/* Late Night Radio fixtures: the schedule is built at call time, so the current song is always on air */
const radioTrack = (n, songId, title, handle, ms) => ({
  id: uuid(2200 + n), song_id: songId, title, handle, audio_key: `radio/${String(n).repeat(32).slice(0, 32)}.mp3`, content_type: "audio/mpeg", duration_ms: ms, first_upload: n === 3,
  explicit: n === 1, car_audio_key: null,
});
const RADIO_TRACKS = [
  radioTrack(1, uuid(702), "Demo song: Night Bus Home", P2.handle, 184000),
  radioTrack(2, uuid(701), "Demo song: Porch Light", ME.handle, 151000),
  radioTrack(3, uuid(703), "Demo song: Paper Boats", P2.handle, 203000),
];
// Parties, crews, city scenes, mentors and invites (scripts/mock-together.mjs).
const TOGETHER = mock_together({ uuid, iso, songs, ME, P2, P3, radioTracks: RADIO_TRACKS });
// Mood radio and the year (scripts/mock-mood.mjs).
const MOOD = mock_mood({ uuid, songs, ME, P2, P3 });
function radioNow() {
  const t = Date.now();
  const items = [];
  let at = t - 61000 - 7000;
  let id = 2301;
  const lines = [
    "Settle in. This is Demo song: Night Bus Home, from @demo_creator.",
    "That was Demo song: Night Bus Home from @demo_creator. Now, Demo song: Porch Light by @demo_you.",
    "First time on the air for @demo_creator. This is Demo song: Paper Boats. Welcome to the station.",
  ];
  RADIO_TRACKS.forEach((tr, i) => {
    items.push({ id: id++, kind: "host", starts_ms: at, ends_ms: at + 7000, line: lines[i], host: { id: "main", name: "Dez" }, track: tr });
    at += 7000;
    items.push({ id: id++, kind: "song", starts_ms: at, ends_ms: at + tr.duration_ms, line: lines[i], host: { id: "main", name: "Dez" }, track: tr, ...(i === 0 ? { shout: SHOUTS.now } : {}) });
    at += tr.duration_ms;
  });
  return { server_now_ms: t, on_air: true, track_count: RADIO_TRACKS.length, host: { name: "Dez" }, items: items.filter((x) => x.ends_ms > t) };
}
/* radio_tracks rows double as song files (song files migration): ME's Porch Light (still waits for the streaming permission), and Demo Creator's explicit Night Bus Home */
const songFileRow = (n, songId, uploader, title, ms, extra = {}) => ({
  id: uuid(2200 + n), song_id: songId, uploader_id: uploader, status: "active", on_radio: true, explicit: false, duration_ms: ms,
  content_type: "audio/mpeg", byte_size: 4_800_000, car_r2_key: null, car_byte_size: null, created_at: iso(90),
  suno_plan: "pro", paid_download_confirmed_at: iso(90), radio_grace_until: null,
  stream_license_at: iso(1), pro_group: "none", stream_license_grace_until: null,
  song: { id: songId, title }, ...extra,
});
const radioTracksMine = [
  songFileRow(2, uuid(701), ME.id, "Demo song: Porch Light", 151000, { content_type: "audio/mp4", car_r2_key: `radio/${"2".repeat(32)}.mp3`, car_byte_size: 2_400_000, stream_license_at: null, pro_group: null, stream_license_grace_until: "2027-01-04T06:00:00Z" }),
  songFileRow(1, uuid(702), P2.id, "Demo song: Night Bus Home", 184000, { explicit: true }),
];
/* ONUS Radio channels (format v1): the flagship has time blocks, the other channels play their own demo clocks.
   Names and taglines are the station's own; the songs on them are demo songs. As on the server, a channel is on
   the dial once it has enough songs, and asking for one that is not plays the flagship.
   MOCK_NO_LINEUP=1 (node only) leaves radio_lineup out, to check the one-station fallback. */
/* ONUS Featured: the month is open, with last month's demo song still on the station. Adds really go through here. */
const featuredState = { used: null, on: true, earlier: [{ song_id: uuid(704), title: "Demo song: Slow Kettle", cover_url: null, month: "2026-11-01", playing: true }] };
const featuredMine = () => {
  const own = [{ song_id: uuid(701), title: "Demo song: Porch Light", cover_url: null }, { song_id: uuid(706), title: "Demo song: Treblo Tidewater", cover_url: null }];
  const f = featuredState;
  return { month: "2026-12-01", next_month: "2027-01-01", used: f.used !== null, this_month: f.used && { song_id: f.used.song_id, title: f.used.title, on: f.on },
    on_station: [...(f.used && f.on ? [{ ...f.used, month: "2026-12-01", playing: true }] : []), ...f.earlier], can_add: own.filter((s) => !(f.on && f.used?.song_id === s.song_id)) };
};
const refuse = (message) => ({ __error: { code: "P0001", message } });
const FEATURED_RPCS = {
  featured_mine: () => featuredMine(),
  featured_add: (args) => {
    const f = featuredState;
    if (f.used) return refuse(`You already added "${f.used.title}" for December. Your next one opens January 1`);
    f.used = featuredMine().can_add.find((s) => s.song_id === args.p_song) ?? null;
    f.on = true;
    return f.used ? featuredMine() : refuse("You can only add your own songs");
  },
  featured_remove: (args) => {
    if (featuredState.used?.song_id === args.p_song) featuredState.on = false;
    featuredState.earlier = featuredState.earlier.filter((s) => s.song_id !== args.p_song);
    return featuredMine();
  },
};
const NO_LINEUP = typeof process !== "undefined" && process.env?.MOCK_NO_LINEUP === "1";
const demoBlock = (id, name, tagline, start, end) => ({ id, name, tagline, start_min: start, end_min: end, days: null, genres: [], lean: 0.7 });
const demoChannel = (sort, id, name, track_count, tagline, genres) => ({ id, name, tagline, genres, live: false, sort, track_count, blocks: [], block_now: null, block_next: null });
const FEATURED_SOON = typeof process !== "undefined" && process.env?.MOCK_FEATURED === "soon";
const RUSH_OPEN = typeof process !== "undefined" && process.env?.MOCK_RUSH === "open";
const RUSH_NEW = typeof process !== "undefined" && process.env?.MOCK_RUSH === "new";
const RADIO_CHANNELS = [
  {
    id: "onus", name: "ONUS Radio", tagline: "Everything sent to ONUS, all day. Shows change by the hour.", genres: [], live: true, sort: 0, track_count: 90,
    blocks: [
      demoBlock("late_night", "Late Night", "Demo tagline: low lights and slow songs.", 0, 360),
      demoBlock("first_light", "First Light", "Demo tagline: easing into the day.", 360, 600),
      { ...demoBlock("daytime", "Daytime", "Demo tagline: a bit of everything.", 600, 900), lean: 0 },
      demoBlock("drive", "Drive Time", "Demo tagline: windows down.", 900, 1140),
      demoBlock("prime", "Prime Time", "Demo tagline: the loud hours.", 1140, 1440),
    ],
    block_now: null, block_next: null,
  },
  // ONUS Featured: open with 6 songs. MOCK_FEATURED=soon (node only) empties it.
  demoChannel(2, "featured", "ONUS Featured", FEATURED_SOON ? 0 : 6, "One song a month from each artist, picked by the artist.", []),
  demoChannel(5, "experimental", "ONUS Experimental", 21, "No format. Glitch, noise and songs that break the rules.", ["Experimental"]),
  demoChannel(10, "heavy", "ONUS Heavy", 14, "Metal, rock and the loud stuff.", ["Metal", "Rock", "Punk", "Hardcore"]),
  // ONUS Rush waits for songs with 2 of 5 in. MOCK_RUSH=open (node only) puts it on the dial, MOCK_RUSH=new empties it.
  demoChannel(15, "rush", "ONUS Rush", RUSH_OPEN ? 7 : RUSH_NEW ? 0 : 2, "Hardstyle, drum and bass and jungle. Fast, all day.", ["Drum and bass", "Hardstyle", "Jungle"]),
  demoChannel(20, "beats", "ONUS Beats", 18, "Hip hop, R&B and soul.", ["Hip hop", "Rap", "R&B", "Soul", "Funk", "Trap"]),
  demoChannel(30, "drift", "ONUS Drift", 27, "Electronic, house, lo-fi and ambient.", ["Electronic", "House", "Lo-fi", "Ambient", "Techno", "Dance", "Vaporwave"]),
  demoChannel(32, "indie", "ONUS Indie", 12, "Indie and its neighbors: folk, dream pop and bedroom songs.", ["Indie", "Alt", "Alternative", "Folk", "Shoegaze"]),
  demoChannel(34, "country", "ONUS Backroads", 9, "Country and its neighbors: folk, blues and acoustic songs.", ["Country", "Americana", "Folk", "Blues", "Bluegrass"]),
  demoChannel(36, "human", "ONUS Human", 6, "Songs labeled Human by their artists.", []),
  GROWTH.radioChannel,
];
const openChannels = () => RADIO_CHANNELS.filter((c) => c.live || (c.id === "rush" ? RUSH_OPEN : c.track_count > 0));
function radioLineup() {
  return { version: 1, station: "ONUS Radio", tz: "America/Chicago", host: { name: "Dez" }, channels: openChannels(),
    opening: RADIO_CHANNELS.filter((c) => (c.id === "rush" && !RUSH_OPEN) || (c.id === "featured" && FEATURED_SOON)).map(({ id, name, tagline, genres, sort, track_count }) => ({ id, name, tagline, genres, sort, have: track_count, need: id === "featured" ? 1 : 5 })) };
}
function radioChannelNow(id) {
  const ch = openChannels().find((c) => c.id === id) ?? RADIO_CHANNELS[0];
  const base = radioNow();
  const channel = { id: ch.id, name: ch.name, live: ch.live };
  if (ch.id === "onus") return { ...base, channel, block: null, next_block: null };
  // The genre channels play the same demo songs in another order, so each shows something different.
  const order = [[1, 2, 0], [2, 0, 1], [0, 1, 2]][(ch.sort >> 1) % 3];
  const t = base.server_now_ms;
  const items = [];
  let at = t - 40000;
  let n = 2400 + ch.sort * 50;
  for (const i of order) {
    const tr = RADIO_TRACKS[i];
    const line = `Demo line: this is ${tr.title} on ${ch.name}.`;
    items.push({ id: n++, kind: "host", starts_ms: at - 7000, ends_ms: at, line, track: tr });
    items.push({ id: n++, kind: "song", starts_ms: at, ends_ms: at + tr.duration_ms, line, track: tr });
    at += tr.duration_ms + 7000;
  }
  return { ...base, track_count: ch.track_count, items: items.filter((x) => x.ends_ms > t), channel, block: null, next_block: null };
}
/* end Late Night Radio fixtures */
// The player for other websites (scripts/mock-embed.mjs).
const EMBED = mock_embed({ uuid, ME, P2, songs, radioTracks: RADIO_TRACKS, radioChannelNow });

/* Profile extras fixtures: featured items (the view's shape) and collaborators from the demo request, relay and link */
const featuredRow = (n, profileId, position, item) => {
  const song = item.kind === "song" ? songs.find((x) => x.id === item.id) : null;
  const video = item.kind === "video" ? videos.find((x) => x.id === item.id) : null;
  return {
    feature_id: uuid(2400 + n), profile_id: profileId, position, kind: item.kind,
    song_id: song?.id ?? null, video_id: video?.id ?? null, title: (song ?? video).title,
    suno_url: song?.suno_url ?? null, suno_song_id: song?.suno_song_id ?? null, description: song?.description ?? null,
    genres: song?.genres ?? null, youtube_id: video?.youtube_id ?? null, item_created_at: (song ?? video).created_at,
  };
};
const profileFeatured = [
  featuredRow(1, ME.id, 1, { kind: "song", id: uuid(701) }),
  featuredRow(2, ME.id, 2, { kind: "video", id: uuid(1201) }),
  featuredRow(3, P2.id, 1, { kind: "song", id: uuid(703) }),
  featuredRow(4, P2.id, 2, { kind: "song", id: uuid(702) }),
  featuredRow(5, P2.id, 3, { kind: "song", id: uuid(705) }),
];
const collaboratorRow = (p, counts, mins) => ({
  collaborator_id: p.id, handle: p.handle, display_name: p.display_name, avatar_url: p.avatar_url, bio: byId(p.id).bio, genres: byId(p.id).genres,
  open_to_requests: byId(p.id).open_to_requests, open_to_collabs: byId(p.id).open_to_collabs,
  request_count: 0, relay_count: 0, song_link_count: 0, ...counts, last_worked_at: iso(mins),
});
// Matches the fixtures: request 104 (ME and P2, delivered), revealed relay RL2 (P2 and P3), confirmed cover link (P3's song from ME's).
const COLLABORATORS = {
  [ME.id]: [collaboratorRow(P2, { request_count: 1 }, 10), collaboratorRow(P3, { song_link_count: 1 }, 895)],
  [P2.id]: [collaboratorRow(ME, { request_count: 1 }, 10), collaboratorRow(P3, { relay_count: 1 }, 60 * 39)],
  [P3.id]: [collaboratorRow(P2, { relay_count: 1 }, 60 * 39), collaboratorRow(ME, { song_link_count: 1 }, 895)],
};
/* end profile extras fixtures */


/* chat (Discord bridge) fixtures: every name and text is labeled Demo */
const chatRooms = [
  { id: uuid(5101), slug: "general", name: "General", about: "Demo room: say hi, talk about music.", sort: 1, enabled: true, discord_channel_id: "112233445566778899", linked_at: iso(600), created_at: iso(900) },
  { id: uuid(5102), slug: "collabs", name: "Collabs", about: "Demo room: find people to make songs with.", sort: 2, enabled: true, discord_channel_id: null, linked_at: null, created_at: iso(900) },
  { id: uuid(5103), slug: "feedback", name: "Feedback on songs", about: "Demo room: honest, kind feedback.", sort: 3, enabled: true, discord_channel_id: null, linked_at: null, created_at: iso(900) },
];
const chatMsg = (n, room, extra) => ({
  id: uuid(5200 + n), room_id: room, source: "onus", author_id: null, discord_author_name: null, discord_author_avatar_url: null,
  reply_to: null, created_at: iso(60 - n), edited_at: null, author: null, ...extra,
});
const chatMessages = [
  chatMsg(1, uuid(5101), { author_id: P2.id, author: mini(P2), body: "Demo hello from the General room." }),
  chatMsg(2, uuid(5101), { source: "discord", discord_author_name: "Demo Discord Friend", discord_author_avatar_url: "https://cdn.discordapp.com/embed/avatars/2.png", body: "Demo message from Discord: who is working on a chorus tonight?" }),
  chatMsg(3, uuid(5101), { author_id: ME.id, author: mini(ME), body: "Demo reply: me, a slow one.", reply_to: uuid(5202) }),
  chatMsg(4, uuid(5102), { author_id: P3.id, author: mini(P3), body: "Demo: looking for a singer for a lo-fi track." }),
];
/* end chat fixtures */

export const tables = {
  profiles,
  song_requests: requests.map((r) => ({ ...r, requester: mini(byId(r.requester_id)), creator: mini(byId(r.creator_id)) })),
  request_pitches: pitches.map((p) => ({ ...p, creator: mini(byId(p.creator_id)) })),
  deliveries: deliveries.map((d) => {
    const r = requests.find((x) => x.id === d.request_id);
    return { ...d, creator: mini(P2), request: { id: r.id, title: r.title, status: r.status } };
  }),
  collab_posts: collabs.map((c) => ({ ...c, author: mini(byId(c.author_id)) })),
  collab_replies: collabReplies.map((r) => ({ ...r, author: mini(byId(r.author_id)) })),
  messages: messages.map((m) => ({ ...m, sender: mini(byId(m.sender_id)), recipient: mini(byId(m.recipient_id)), song: songWithOwner(songs.find((s) => s.id === m.song_id)) })),
  songs: songs.map(songWithOwner),
  posts: posts.map((p) => ({ ...p, author: mini(byId(p.author_id)), song: songWithOwner(songs.find((s) => s.id === p.song_id)) })),
  comments: comments.map((c) => ({ ...c, author: mini(byId(c.author_id)) })),
  song_likes: songLikes,
  post_likes: postLikes,
  follows: follows.map((f) => ({ ...f, follower: card(byId(f.follower_id)), followee: card(byId(f.followee_id)) })),
  genre_follows: genreFollows,
  ...HOURS.tables,
  // songs: what the album shelf on a profile embeds.
  playlists: playlists.map((p) => ({ kind: "playlist", ...p, owner: mini(byId(p.owner_id)), people: MORE.peopleOf(p.id), songs: playlistSongs.filter((x) => x.playlist_id === p.id).map((x) => ({ position: x.position, song: songs.find((s) => s.id === x.song_id) })) })),
  playlist_songs: playlistSongs.map((ps) => ({ ...ps, adder: MORE.adder(ps), song: songWithOwner(songs.find((s) => s.id === ps.song_id)) })),
  videos,
  forum_topics: topics.map((t) => ({ ...t, author: mini(byId(t.author_id)), song: songWithOwner(songs.find((s) => s.id === t.song_id)) })),
  forum_replies: forumReplies.map((r) => ({ ...r, author: mini(byId(r.author_id)) })),
  notifications: [...notifications.map((n) => ({ ...n, actor: mini(byId(n.actor_id)) })), ...IDEAS_B.notifications, ...GIFTS.notifications, ...COLLAB.notifications].sort((a, b) => b.created_at.localeCompare(a.created_at)),
  song_stats: songStats,
  post_stats: postStats,
  profile_stats: profileStats,
  ...IDEAS_B.tables,
  /* ideas-c tables */
  lineups: lineupRows.map((l) => ({ ...l, creator: mini(byId(l.creator_id)) })),
  lineup_takes: lineupTakes,
  lineup_votes: lineupVotes.map((v) => ({ ...v, voter: mini(byId(v.voter_id)) })),
  lineup_tallies: lineupTallies,
  accidents: accidentRows.map((a) => ({ ...a, marker: mini(byId(a.marked_by)) })),
  accident_votes: accidentVotes,
  accident_vault: accidentRows.map((a) => {
    const s = songs.find((x) => x.id === a.song_id);
    return { ...a, song_title: s.title, song_owner_id: s.owner_id, suno_url: s.suno_url, metoo_count: count(accidentVotes, (v) => v.accident_id === a.id) };
  }),
  detective_cases: caseRows.map((c) => ({ ...c, creator: mini(byId(c.creator_id)) })),
  detective_case_secrets: caseSecrets,
  detective_guesses: caseGuesses,
  detective_scores: caseScores,
  /* end ideas-c tables */
  song_weather_takes: weatherTakes,
  radio_tracks: radioTracksMine,
  radio_reports: [],
  profile_featured: profileFeatured,
  ...GIFTS.tables,
  ...CONVO.tables,
  ...MOMENTS.tables,
  ...TREND.tables,
  ...COLLAB.tables,
  ...GROWTH.tables,
  ...TRACK.tables,
  ...SENDS.tables,
  ...MORE.tables,
  ...EMBED.tables,
  chat_rooms: chatRooms,
  chat_messages: chatMessages,
  /* admin console: feature flags and roles (Demo You is an owner) */
  ...ADMIN_TABLES,
  /* admin console: launch posts (/admin/posts) */
  ...SOCIAL_TABLES,
};

const TALK = mock_talk({ uuid, iso, ME, P2, P3, tables, groups: MORE.groups, said: TOGETHER.said });

const TOKENS = mock_tokens();

const rpcs = {
  trending_songs: () => [
    { song_id: uuid(702), recent_likes: 1 },
    { song_id: uuid(701), recent_likes: 1 },
  ],
  ...IDEAS_B.rpcs,
  ...GIFTS.rpcs,
  ...CONVO.rpcs,
  ...TREND.rpcs,
  ...COLLAB.rpcs,
  ...GROWTH.rpcs,
  ...TRACK.rpcs,
  ...SENDS.rpcs,
  ...MORE.rpcs,
  ...GUESS.rpcs,
  ...EMBED.rpcs,
  ...SWAP.rpcs,
  ...TOOLS.rpcs,
  ...HOURS.rpcs,
  ...SHOUTS.rpcs,
  ...TOGETHER.rpcs,
  ...TALK.rpcs,
  ...MOOD.rpcs,
  radio_shout_may: () => true,
  radio_call_add: () => uuid(6507),
  radio_calls_done: () => [],
  radio_call_heard_by: () => true,
  radio_shout_drop: ({ p_id }) => SHOUTS.drop(p_id),
  ...LISTENING.rpcs,
  ...TOKENS.rpcs,
  ...FEATURED_RPCS,
  /* admin console RPCs (scripts/mock-admin.mjs) */
  ...ADMIN_RPCS,
  radio_now: () => radioNow(),
  // streaming permission (stream license migration): saved on the demo rows so the page shows the saved state
  song_file_license: (args) => {
    const row = radioTracksMine.find((r) => r.id === args.p_track);
    if (row) Object.assign(row, { stream_license_at: new Date().toISOString(), stream_license_grace_until: null, pro_group: args.p_pro });
    return row ?? null;
  },
  song_file_license_all: (args) => {
    const waiting = radioTracksMine.filter((r) => r.uploader_id === ME.id && !r.stream_license_at);
    waiting.forEach((r) => Object.assign(r, { stream_license_at: new Date().toISOString(), stream_license_grace_until: null, pro_group: args.p_pro }));
    return waiting.length;
  },
  radio_hosts_cast: () => ({
    enabled: true, second_host: true, host: "main", second: "second",
    hosts: [["main", "Dez", "kokoro-aoede"], ["chill", "Hush", "kokoro-nicole"], ["loud", "Pepper", "supertonic-f2"], ["second", "Pops", "supertonic-m5"]].map(([id, name, voice]) => ({ id, name, voice, prev_voice: null })),
    cast: [["beats", "main", "second", ["R&B", "Soul"], "chill"], ["drift", "chill", "second"], ["indie", "chill", "second"], ["experimental", "loud", "second"], ["rush", "loud", null], ["heavy", "loud", null]].map(([channel, host, second, swap_genres = [], swap_host = null]) => ({ channel, host, second, swap_genres, swap_host })),
  }),
  ...(NO_LINEUP ? {} : { radio_lineup: () => radioLineup(), radio_channel_now: (args) => radioChannelNow(args.p_channel) }),
  profile_collaborators: (args) => COLLABORATORS[args.p_profile] ?? [],
  set_profile_features: (args) => (Array.isArray(args.p_items) ? args.p_items.length : 0),
  /* ideas-c: the demo ballot is always lineup 1601's takes, lettered A and B */
  lineup_ballot: () =>
    lineupTakes
      .filter((t) => t.lineup_id === uuid(1601))
      .reverse()
      .map((t, i) => ({ take_id: t.id, letter: String.fromCharCode(65 + i), suno_url: t.suno_url, is_my_vote: lineupVotes.some((v) => v.take_id === t.id && v.voter_id === ME.id) })),
};

/* ---------------- tiny PostgREST ---------------- */
const unquote = (s) => s.replace(/^"|"$/g, "");
const likeTest = (value, pattern) => String(value ?? "").toLowerCase().includes(pattern.replace(/[%*]/g, "").toLowerCase());

function testCondition(row, cond) {
  // cond like: handle.ilike.*demo* or a.eq.1
  const [col, op, ...rest] = cond.split(".");
  const v = rest.join(".");
  if (op === "eq") return String(row[col]) === v;
  if (op === "ilike") return likeTest(row[col], v);
  return false;
}

export function applyFilters(rows, params) {
  let out = rows;
  for (const [key, raw] of params) {
    if (["select", "order", "limit", "offset"].includes(key)) continue;
    if (key === "or") {
      const inner = raw.replace(/^\(|\)$/g, "");
      const groups = inner.includes("and(") ? [...inner.matchAll(/and\(([^)]*)\)/g)].map((m) => m[1].split(",")) : inner.split(",").map((c) => [c]);
      out = out.filter((r) => groups.some((g) => g.every((c) => testCondition(r, c))));
      continue;
    }
    const [op, ...rest] = raw.split(".");
    const val = rest.join(".");
    if (op === "eq") out = out.filter((r) => String(r[key]).toLowerCase() === val.toLowerCase());
    else if (op === "neq") out = out.filter((r) => String(r[key]) !== val);
    else if (op === "is" && val === "null") out = out.filter((r) => r[key] == null);
    else if (op === "in") {
      const want = val.replace(/^\(|\)$/g, "").split(",").map(unquote);
      out = out.filter((r) => want.includes(String(r[key])));
    } else if (op === "cs") {
      const want = val.replace(/^\{|\}$/g, "").split(",").map(unquote);
      out = out.filter((r) => want.every((w) => (r[key] ?? []).some((x) => x.toLowerCase() === w.toLowerCase())));
    } else if (op === "ilike") out = out.filter((r) => likeTest(r[key], val));
  }
  const order = params.get("order");
  if (order) {
    const [col, dir = "asc"] = order.split(",")[0].split(".");
    out = [...out].sort((a, b) => {
      const x = a[col];
      const y = b[col];
      const c = typeof x === "number" && typeof y === "number" ? x - y : String(x ?? "").localeCompare(String(y ?? ""));
      return dir === "desc" ? -c : c;
    });
  }
  const offset = Number(params.get("offset") ?? 0);
  const limit = Number(params.get("limit") ?? 1000);
  return out.slice(offset, offset + limit);
}

const CORS = { "access-control-allow-origin": "*", "access-control-allow-headers": "*", "access-control-expose-headers": "content-range" };

/**
 * Answer one Supabase request. Returns { status, headers, body } where body is a JSON string or null.
 * Writes succeed without changing the fixtures.
 */
export function mockRest(method, urlString, accept = "", user = ME, body = null) {
  const url = new URL(urlString);
  const json = (status, data, extra = {}) => ({ status, headers: { ...CORS, "content-type": "application/json", ...extra }, body: JSON.stringify(data) });
  if (method === "OPTIONS") return { status: 204, headers: CORS, body: null };
  if (url.pathname.startsWith("/auth/v1/user")) return json(200, user);
  if (url.pathname === "/auth/v1/settings") return json(200, { external: { email: true, google: true, github: true, facebook: true, discord: true, apple: true } });
  if (url.pathname.startsWith("/auth/v1/")) return json(200, {});
  if (url.pathname.startsWith("/rest/v1/rpc/")) {
    const name = url.pathname.replace("/rest/v1/rpc/", "");
    const fn = rpcs[name];
    let args = {};
    try {
      args = body ? JSON.parse(body) : Object.fromEntries(url.searchParams);
    } catch {
      args = {};
    }
    const out = fn ? fn(args) : null;
    return out?.__error ? json(400, out.__error) : json(200, out);
  }
  const table = url.pathname.replace("/rest/v1/", "");
  const rows = applyFilters(tables[table] ?? [], url.searchParams);
  const range = { "content-range": `0-${Math.max(rows.length - 1, 0)}/${rows.length}` };
  if (method === "HEAD") return { status: 200, headers: { ...CORS, ...range }, body: null };
  if (method === "POST" && body && /^(messages|chat_messages)$/.test(table)) TALK.post(table, JSON.parse(body));
  if (method !== "GET") return json(201, { id: uuid(999) });
  const single = accept.includes("vnd.pgrst.object");
  return json(200, single ? (rows[0] ?? null) : rows, range);
}

export function fakeSession() {
  const b64 = (obj) => Buffer.from(JSON.stringify(obj)).toString("base64url");
  const exp = Math.floor(now / 1000) + 3600 * 24;
  const jwt = `${b64({ alg: "HS256", typ: "JWT" })}.${b64({ sub: ME.id, exp, role: "authenticated", aud: "authenticated", email: "demo@example.com" })}.demo`;
  return {
    access_token: jwt,
    token_type: "bearer",
    expires_in: 3600 * 24,
    expires_at: exp,
    refresh_token: "demo-refresh",
    user: { id: ME.id, aud: "authenticated", role: "authenticated", email: "demo@example.com", app_metadata: {}, user_metadata: {}, created_at: iso(60 * 24 * 40) },
  };
}

/** Routes worth checking, with ids from the fixtures. `expect` is text that must render in mock mode. */
const missing = "11111111-2222-4333-8444-555555555555";
export const MOCK_ROUTES = [
  ["home-feed", "/", "Demo post: finally finished the bridge"],
  ["explore-trending", "/explore", "Demo song: Night Bus Home"],
  ["explore-new", "/explore?tab=new", "Demo song: Paper Boats"],
  ["explore-musicians", "/explore?tab=musicians", "Demo Newcomer"],
  ["explore-genres", "/explore?tab=genres", "Lo-fi"],
  ["explore-genre-soul", "/explore?tab=genres&genre=Soul", "Demo song: Porch Light"],
  ["song-new", "/songs/new", "Put your song files in here"],
  ["song-new-form", "/songs/new?tool=suno", "Which tool did you make it with?"],
  ["song-new-treblo", "/songs/new?tool=treblo", "Link to the song on Treblo"],
  ["song-new-udio", "/songs/new?tool=udio", "They open on udio.com"],
  ["song-new-eleven", "/songs/new?tool=eleven_music", "Enterprise music license"],
  ["song-detail-treblo", `/songs/${uuid(706)}`, "Made with Treblo"],
  ["song-detail-udio", `/songs/${uuid(707)}`, "open on udio.com"],
  ["song-detail-eleven", `/songs/${uuid(708)}`, "checked by its watermark"],
  ["explore-new-treblo", "/explore?tab=new&made_with=treblo", "Demo song: Treblo Tidewater"],
  ["settings-ai-label", "/settings", "Add an AI label to"],
  ["song-detail-own", `/songs/${uuid(701)}`, "Demo comment: love the chord change"],
  ["song-detail-other", `/songs/${uuid(702)}`, "More from @demo_creator"],
  ["post-detail", `/posts/${uuid(801)}`, "Demo comment on a post."],
  ["playlist", `/playlists/${uuid(1101)}`, "Demo playlist: late night"],
  ["playlist-empty", `/playlists/${uuid(1102)}`, "This playlist is empty"],
  ["forum", "/forum", "Demo topic: style tags"],
  ["forum-feedback", "/forum?category=feedback", "Demo topic: is my mix too bright?"],
  ["forum-new", "/forum/new", "Start a topic"],
  ["forum-topic", `/forum/${uuid(1301)}`, "Another demo forum reply."],
  ["notifications", "/notifications", "liked your song"],
  ["profile-own", `/u/${ME.handle}`, "Demo song: Porch Light"],
  ["profile-own-posts", `/u/${ME.handle}?tab=posts`, "keep vocals dry"],
  ["profile-own-playlists", `/u/${ME.handle}?tab=playlists`, "Demo playlist: late night"],
  ["profile-own-videos", `/u/${ME.handle}?tab=videos`, "Demo video: visualizer"],
  ["profile-other", `/u/${P2.handle}`, "Demo song: Paper Boats"],
  ["profile-other-delivered", `/u/${P2.handle}?tab=delivered`, "Demo request: delivered example"],
  ["followers", `/u/${ME.handle}/followers`, "Demo Listener"],
  ["following", `/u/${ME.handle}/following`, "Demo Creator"],
  ["settings", "/settings", "Followed genres"],
  ["requests", "/requests", "Demo request: first dance song"],
  ["requests-new", "/requests/new", "Request a song"],
  ["request-detail-requester-open", `/requests/${uuid(101)}`, "Demo claim. I would build it"],
  ["request-detail-requester-delivered", `/requests/${uuid(104)}`, "Demo delivery note."],
  ["request-detail-creator-pitch", `/requests/${uuid(102)}`, "Demo request: first dance song"],
  ["collabs", "/collabs", "Demo collab: need a soulful hook"],
  ["collabs-new", "/collabs/new", "Start a collab"],
  ["collab-detail", `/collabs/${uuid(401)}`, "Demo reply. I can try a hook."],
  ["inbox", "/inbox", "Demo unread message."],
  ["inbox-thread", `/inbox/${P2.handle}`, "can you make the chorus a bit longer"],
  ["auth", "/auth", "Continue with Google"],
  ["auth-app-return", "/auth/app?code=demo", "Open the ONUS app"],
  ["reset", "/reset", "ONUS"],
  ["terms", "/terms", "Terms"],
  ["privacy", "/privacy", "Privacy"],
  ["copyright", "/copyright", "Copyright"],
  ["child-safety", "/child-safety", "Child safety"],
  ["help", "/help", "Words we use"],
  ["developers", "/developers", "Page by page"],
  ["help-search", "/help?q=cant+log+in", "I can't sign in"],
  ["help-nothing", "/help?q=zzzzzz", "No guide for that yet"],
  ...GUIDE_SLUGS.map((s) => [`guide-${s}`, `/help/${s}`, "Read next"]),
  ["not-found", "/this-page-does-not-exist", "ONUS"],
  ["song-missing", `/songs/${missing}`, "Song not found"],
  ...IDEAS_B.mockRoutes,
  /* ideas-c routes */
  ["play", "/play", "Listen, vote and guess"],
  ["lineups", "/lineups", "Demo lineup: which take of Porch Light"],
  ["lineups-closed", "/lineups?status=closed", "Demo lineup: closed example"],
  ["lineup-new", "/lineups/new", "Start a lineup"],
  ["lineup-vote", `/lineups/${uuid(1601)}`, "Take B picked"],
  ["lineup-creator", `/lineups/${uuid(1603)}`, "people have voted"],
  ["lineup-closed", `/lineups/${uuid(1602)}`, "Demo reason: the chorus lands harder."],
  ["vault", "/vault", "Demo accident: the whole band jumps up a key."],
  ["vault-kind", "/vault?kind=stray_ad_lib", "Demo accident: a little laugh"],
  ["song-accidents-owner", `/songs/${uuid(701)}`, "Your song. Was this on purpose?"],
  ["song-accidents-other", `/songs/${uuid(702)}`, "Demo prompt note: I only asked for dry vocals."],
  ["detective", "/detective", "Demo case: guess my lo-fi prompt"],
  ["detective-revealed", "/detective?status=revealed", "Demo case: revealed example"],
  ["detective-new", "/detective/new", "Open a case"],
  ["detective-guess", `/detective/${uuid(1801)}`, "Your guess"],
  ["detective-creator", `/detective/${uuid(1803)}`, "Your secret prompt"],
  ["detective-answer", `/detective/${uuid(1802)}`, "Top detectives"],
  ["notifications-ideas-c", "/notifications", "picked the keeper in the lineup you voted on"],
  ["help-ideas-c", "/help", "Happy accident"],
  ["lineup-missing", `/lineups/${missing}`, "Lineup not found"],
  ["case-missing", `/detective/${missing}`, "Case not found"],
  /* end ideas-c routes */
  /* weather takes routes */
  ["song-weather-takes", `/songs/${uuid(703)}`, "Hear the other takes"],
  ["song-weather-owner-empty", `/songs/${uuid(701)}`, "Set up weather takes"],
  ["help-weather-takes", "/help", "Weather takes"],
  /* end weather takes routes */
  /* Late Night Radio routes */
  ["radio", "/radio", "Demo song: Night Bus Home"],
  ["radio-up-next", "/radio", "Demo song: Paper Boats"],
  ["radio-host-caption", "/radio", "On the mic: Dez"],
  ["radio-my-tracks", "/radio", "Your songs on the radio"],
  ["song-file-owner", `/songs/${uuid(701)}`, "Audio file attached"],
  ["song-file-other", `/songs/${uuid(702)}`, "This song can play in the ONUS app"],
  ["play-radio", "/play", "ONUS Radio"],
  ["help-radio", "/help", "All of them are AI voices"],
  ["radio-channels", "/radio", NO_LINEUP ? "One station for everyone" : "ONUS Heavy"],
  ["radio-schedule", "/radio", NO_LINEUP ? "Demo song: Night Bus Home" : "Today on ONUS Radio"],
  ["radio-channel-heavy", "/radio?ch=heavy", NO_LINEUP ? "Demo song: Night Bus Home" : "Coming up on ONUS Heavy"],
  ["radio-channel-human", "/radio?ch=human", NO_LINEUP ? "Demo song: Night Bus Home" : "Coming up on ONUS Human"],
  ["radio-channel-featured", "/radio?ch=featured", NO_LINEUP ? "Demo song: Night Bus Home" : FEATURED_SOON ? "ONUS Featured opens with its first song" : "One song a month, and you choose it"],
  ["radio-channel-rush", "/radio?ch=rush", NO_LINEUP ? "Demo song: Night Bus Home" : RUSH_OPEN ? "Coming up on ONUS Rush" : "ONUS Rush isn't on yet"],
  ["radio-channel-closed", "/radio?ch=picks", "Demo song: Night Bus Home"],
  ["radio-channel-unknown", "/radio?ch=nope", "Demo song: Night Bus Home"],
  /* end Late Night Radio routes */
  /* profile extras routes */
  ["profile-featured-own", `/u/${ME.handle}`, "Edit featured"],
  ["profile-featured-other", `/u/${P2.handle}`, "Demo song: backed birthday song"],
  ["profile-collaborators", `/u/${ME.handle}?tab=collaborators`, "1 song request"],
  ["profile-collaborators-other", `/u/${P2.handle}?tab=collaborators`, "1 prompt relay"],
  ["profile-collaborators-empty", `/u/demo_newcomer?tab=collaborators`, "No collaborators yet"],
  ["settings-featured", "/settings", "Featured on your profile"],
  ["settings-featured-list", "/settings", "2 of 6 used"],
  ["explore-open-collabs", "/explore?tab=musicians&open=collabs", "Open to collabs"],
  ["collabs-find-people", "/collabs", "Find people open to collabs"],
  ["help-first", "/help", "What are you stuck on?"],
  /* end profile extras routes */
  ...GIFTS.mockRoutes,
  ...CONVO.mockRoutes,
  ...TREND.mockRoutes,
  ...COLLAB.mockRoutes,
  ...GROWTH.mockRoutes,
  ...TRACK.mockRoutes,
  ...SENDS.mockRoutes,
  ...MORE.mockRoutes,
  /* chat (Discord bridge) */
  ["chat", "/chat", "Feedback on songs"],
  ["chat-last", "/chat", "Demo You: Demo reply: me, a slow one."],
  ["chat-room", "/chat/general", "Demo message from Discord"],
  ["chat-room-discord-note", "/chat/general", "This room is linked to the ONUS Discord server"],
  ["chat-room-reply", "/chat/general", "Answers Demo Discord Friend"],
  ["chat-room-unlinked", "/chat/collabs", "Demo: looking for a singer"],
  ["chat-missing", "/chat/nope", "That chat room was not found"],
  /* admin console */
  ...GUESS.routes,
  ...EMBED.routes,
  ...SWAP.mockRoutes,
  ...TOOLS.mockRoutes,
  ...HOURS.mockRoutes,
  ...SHOUTS.mockRoutes,
  ...TOGETHER.mockRoutes,
  ...MOOD.mockRoutes,
  ...MOMENTS.mockRoutes,
  ...LISTENING.mockRoutes,
  ...ADMIN_MOCK_ROUTES,
  ...SOCIAL_MOCK_ROUTES,
];

/** Routes for the real-network run (Supabase unreachable here, so error and empty states). */
export const LIVE_ROUTES = [
  ["landing", "/"],
  ["explore", "/explore"],
  ["explore-musicians", "/explore?tab=musicians"],
  ["explore-genres", "/explore?tab=genres"],
  ["song-detail", `/songs/${missing}`],
  ["song-new", "/songs/new"],
  ["post-detail", `/posts/${missing}`],
  ["playlist", `/playlists/${missing}`],
  ["forum", "/forum"],
  ["forum-new", "/forum/new"],
  ["forum-topic", `/forum/${missing}`],
  ["notifications", "/notifications"],
  ["requests", "/requests"],
  ["requests-new", "/requests/new"],
  ["request-detail", `/requests/${missing}`],
  ["collabs", "/collabs"],
  ["collabs-new", "/collabs/new"],
  ["collab-detail", `/collabs/${missing}`],
  ["profile", "/u/someone"],
  ["profile-collaborators", "/u/someone?tab=collaborators"],
  ["followers", "/u/someone/followers"],
  ["following", "/u/someone/following"],
  ["inbox", "/inbox"],
  ["inbox-thread", "/inbox/someone"],
  ["settings", "/settings"],
  ["auth", "/auth"],
  ["auth-signup", "/auth?mode=signup"],
  ["auth-app-return", "/auth/app"],
  ["reset", "/reset"],
  ["terms", "/terms"],
  ["privacy", "/privacy"],
  ["copyright", "/copyright"],
  ["child-safety", "/child-safety"],
  ["help", "/help"],
  ["guide", "/help/song-on-the-radio"],
  ["developers", "/developers"],
  ["not-found", "/this-page-does-not-exist"],
  ...IDEAS_B.liveRoutes,
  /* ideas-c routes */
  ["play", "/play"],
  ["lineups", "/lineups"],
  ["lineup-new", "/lineups/new"],
  ["lineup-detail", `/lineups/${missing}`],
  ["vault", "/vault"],
  ["detective", "/detective"],
  ["detective-new", "/detective/new"],
  ["detective-detail", `/detective/${missing}`],
  /* end ideas-c routes */
  ["radio", "/radio"],
  ...GIFTS.liveRoutes,
  ...CONVO.liveRoutes,
  ...TREND.liveRoutes,
  ...COLLAB.liveRoutes,
  ...GROWTH.liveRoutes,
  ["chat", "/chat"],
  ["chat-room", "/chat/general"],
  ...GUESS.liveRoutes,
  ...SWAP.liveRoutes,
  ...TOOLS.liveRoutes,
  ...HOURS.liveRoutes,
  ...ADMIN_LIVE_ROUTES,
];
