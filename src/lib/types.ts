export type RequestStatus = "open" | "in_progress" | "delivered" | "completed" | "cancelled";
export type PitchStatus = "pending" | "accepted" | "declined" | "withdrawn";
export type CollabStatus = "open" | "closed";
export type ReportTarget =
  | "profile"
  | "request"
  | "pitch"
  | "delivery"
  | "collab"
  | "reply"
  | "message"
  | "song"
  | "post"
  | "comment"
  | "forum_topic"
  | "forum_reply"
  | "swap_review"
  | "playlist";
export type Accent = "violet" | "blue" | "teal" | "green" | "amber" | "rose" | "mono";
export type ForumCategory = "general" | "feedback" | "prompts" | "showcase" | "collabs" | "help";
export type NotificationKind =
  | "follow"
  | "song_like"
  | "post_like"
  | "comment"
  | "reply"
  | "forum_reply"
  | "pitch"
  | "pitch_accepted"
  | "delivery"
  | "request_completed"
  | "collab_reply"
  | "link_proposed"
  | "link_confirmed"
  | "recipe_forked"
  | "lineup_closed"
  | "accident_marked"
  | "case_revealed"
  | "seal_reaction"
  | "pledge_added"
  | "relay_turn"
  | "relay_revealed"
  | "collab_match"
  | "take_added"
  | "take_accepted"
  | "swap_review"
  | "swap_thanks"
  | "radio_soon"
  | "battle_on"
  | "charted"
  | "shout_new"
  | "shout_on"
  | "file_cleared"
  | "file_kept_off"
  | "party_soon"
  | "crew_ask"
  | "crew_in"
  | "mentor_ask"
  | "mentor_yes"
  | "invite_in"
  | "tag"
  | "test_invite"
  | "test_link"
  | "test_yes"
  | "repost"
  | "playlist_ask"
  | "playlist_in"
  | "playlist_song"
  | "group_in"
  | "kids_ask"
  | "kids_yes"
  | "kids_on"
  | "kids_no";

export interface Profile {
  id: string;
  handle: string;
  display_name: string | null;
  bio: string | null;
  avatar_url: string | null;
  suno_handle: string | null;
  genres: string[] | null;
  skills: string[] | null;
  open_to_requests: boolean;
  open_to_collabs: boolean;
  created_at: string;
  banner_url?: string | null;
  location?: string | null;
  links?: string[] | null;
  accent?: Accent | null;
  /** Custom profile color as #rrggbb (lowercase). Wins over `accent` when set. */
  accent_custom?: string | null;
  /** Older single pinned song. Kept in step with the first featured song. */
  pinned_song_id?: string | null;
}

/** The small slice of a profile we embed next to content. */
export interface ProfileMini {
  id?: string;
  handle: string;
  display_name: string | null;
  avatar_url: string | null;
  suno_handle?: string | null;
}

export interface SongRequest {
  id: string;
  requester_id: string;
  title: string;
  brief: string;
  occasion: string | null;
  genres: string[] | null;
  mood: string | null;
  /** Retired: the database keeps this column but forces it to null. Never send it. */
  budget_tokens?: null;
  deadline: string | null;
  status: RequestStatus;
  creator_id: string | null;
  created_at: string;
  updated_at: string;
  requester?: ProfileMini | null;
  creator?: ProfileMini | null;
}

export interface Pitch {
  id: string;
  request_id: string;
  creator_id: string;
  message: string;
  /** Retired: the database forces this to null. Never send it. A pitch row is now an artist's claim. */
  price_tokens?: null;
  sample_url: string | null;
  status: PitchStatus;
  created_at: string;
  creator?: ProfileMini | null;
}

export interface Delivery {
  id: string;
  request_id: string;
  creator_id: string;
  suno_url: string;
  suno_song_id: string | null;
  note: string | null;
  created_at: string;
  creator?: ProfileMini | null;
  request?: { id: string; title: string; status: RequestStatus } | null;
}

export interface CollabPost {
  id: string;
  author_id: string;
  title: string;
  description: string;
  looking_for: string[] | null;
  genres: string[] | null;
  suno_url: string | null;
  status: CollabStatus;
  created_at: string;
  author?: ProfileMini | null;
}

export interface CollabReply {
  id: string;
  post_id: string;
  author_id: string;
  message: string;
  suno_url: string | null;
  created_at: string;
  author?: ProfileMini | null;
}

export interface Message {
  id: string;
  sender_id: string;
  recipient_id: string;
  body: string;
  created_at: string;
  read_at: string | null;
  /** The message it answers. */
  reply_to?: string | null;
  edited_at?: string | null;
  /** Taken away by its writer. Its words are gone, a note that it was there stays. */
  deleted_at?: string | null;
  reactions?: Array<{ emoji: string; user_id: string; created_at: string }>;
  /** A song sent along. has_song stays true when that song is gone, and then song is null. */
  song_id?: string | null;
  has_song?: boolean;
  song?: Song | null;
  sender?: ProfileMini | null;
  recipient?: ProfileMini | null;
}

export interface Song {
  id: string;
  owner_id: string;
  /** Suno songs only (made_with = suno); null for every other tool. */
  suno_url: string | null;
  suno_song_id: string | null;
  title: string;
  description: string | null;
  genres: string[] | null;
  created_at: string;
  /** Tool the song was made with (src/lib/tools.ts). Older rows and old databases: treat missing as suno. */
  made_with?: import("./tools").ToolId;
  /** Plan the artist was on when they made it (ids per tool in src/lib/tools.ts). */
  made_plan?: string | null;
  /** Model version, like v6. */
  model_version?: string | null;
  /** Only on lists beside a chart: the radio host whose pick of the week it is. */
  host_pick?: string;
  /** 4-level AI label; null means the artist hasn't said yet. */
  ai_level?: import("./tools").AiLevel | null;
  /** The artist's own credits line, in their words (up to 200 characters). */
  credits?: string | null;
  /** Song page on the tool's own site (non-Suno tools; required for Udio, which is link only). */
  source_url?: string | null;
  /** Eleven Music only: the artist has an Enterprise music license, so the song may play on the radio. */
  eleven_enterprise_license?: boolean;
  /** Set by the database from the tool rules: may the song's file play on ONUS Radio at all. */
  radio_ok?: boolean;
  /** Content credential check on the uploaded file, set only by the site worker. */
  provenance_status?: import("./tools").ProvenanceStatus | null;
  provenance_source?: string | null;
  provenance_checked_at?: string | null;
  /** Cover image (Suno image host only); null: the generated plate. Read from Suno before Dec 21 2026; that lookup is off now. */
  cover_url?: string | null;
  /** When ONUS last looked for the Suno cover (the lookup is off since Dec 21 2026). */
  cover_checked_at?: string | null;
  /** True when cover_url was read from the song's Suno page before Dec 21 2026. */
  cover_from_suno?: boolean;
  /** When true (the default) the song's lyrics in song_lyrics are readable by everyone. */
  share_lyrics?: boolean;
  /** The owner wrote the lyrics and lets the ONUS Radio AI hosts read them. Off by default. */
  hosts_may_use_lyrics?: boolean;
  /** The Suno style prompt (comma separated style words), typed or pasted by the owner. */
  style?: string | null;
  owner?: ProfileMini | null;
}

export interface Post {
  id: string;
  author_id: string;
  body: string;
  song_id: string | null;
  created_at: string;
  edited_at: string | null;
  /** Someone else's song passed on to the followers. The words may be empty. */
  is_repost?: boolean;
  author?: ProfileMini | null;
  song?: Song | null;
}

export interface Comment {
  id: string;
  author_id: string;
  song_id: string | null;
  post_id: string | null;
  parent_id: string | null;
  body: string;
  created_at: string;
  /** The moment of the song it is about. Only on a song's own comments, never on a reply. */
  at_ms?: number | null;
  author?: ProfileMini | null;
  /** The people it names with an @. */
  tags?: import("./features/new/tags").CommentTag[] | null;
}

export interface Playlist {
  id: string;
  owner_id: string;
  title: string;
  description: string | null;
  created_at?: string;
  owner?: ProfileMini | null;
  /** An album holds only its owner's own songs. */
  kind?: "playlist" | "album";
  /** YYYY-MM-DD, albums only. */
  released_on?: string | null;
  /** The song whose cover the album carries, albums only. */
  cover_song_id?: string | null;
  /** The people who build it with its owner, as far as the viewer may see (playlist_people). */
  people?: Array<{ state: "asked" | "in" | "no"; user: ProfileMini | null }>;
}

/** One of your playlists, or one you build with its owner (my_playlists). */
export interface MyPlaylist extends Omit<Playlist, "people"> {
  state: "mine" | "in" | "asked";
  /** How many build it with the owner. */
  people: number;
  owner_handle: string;
  owner_name: string | null;
}

export interface PlaylistSong {
  playlist_id: string;
  song_id: string;
  position: number;
  added_by?: string | null;
  adder?: ProfileMini | null;
  song?: Song | null;
}

export interface Video {
  id: string;
  owner_id: string;
  title: string;
  youtube_id: string;
  created_at?: string;
}

export interface ForumTopic {
  id: string;
  author_id: string;
  category: ForumCategory;
  title: string;
  body: string;
  song_id: string | null;
  created_at: string;
  last_activity_at: string;
  reply_count: number;
  author?: ProfileMini | null;
  song?: Song | null;
}

export interface ForumReply {
  id: string;
  topic_id: string;
  author_id: string;
  body: string;
  created_at?: string;
  author?: ProfileMini | null;
}

export interface AppNotification {
  id: string;
  user_id: string;
  actor_id: string | null;
  kind: NotificationKind;
  song_id: string | null;
  post_id: string | null;
  topic_id: string | null;
  request_id: string | null;
  collab_id: string | null;
  recipe_id?: string | null;
  lineup_id?: string | null;
  case_id?: string | null;
  seal_id?: string | null;
  relay_id?: string | null;
  room_id?: string | null;
  /** The comment it is about (kind "tag"). */
  comment_id?: string | null;
  playlist_id?: string | null;
  group_id?: string | null;
  read_at: string | null;
  created_at: string;
  actor?: ProfileMini | null;
}

export interface SongStats {
  song_id: string;
  like_count: number;
  comment_count: number;
}

export interface PostStats {
  post_id: string;
  like_count: number;
  comment_count: number;
}

export interface ProfileStats {
  profile_id: string;
  follower_count: number;
  following_count: number;
  song_count: number;
}

/* ------------------------------------------------------------------ */
/* Ideas 1-8 (migration onus_ideas_1_8)                                */
/* ------------------------------------------------------------------ */

/* 1. Family Tree */
export type SongLinkKind = "remix" | "cover" | "prompt_fork" | "inspired_by" | "answered_request" | "from_collab";
export type SongLinkStatus = "pending" | "confirmed" | "declined";

export interface SongLink {
  id: string;
  child_song_id: string;
  parent_song_id: string | null;
  /** Set only when the parent is a Suno song that is not on ONUS. */
  parent_suno_url: string | null;
  kind: SongLinkKind;
  request_id: string | null;
  collab_id: string | null;
  note: string | null;
  status: SongLinkStatus;
  created_by: string;
  created_at: string;
  decided_at: string | null;
  creator?: ProfileMini | null;
  child?: Song | null;
  parent?: Song | null;
}

/** One edge from song_family(): generation is negative for ancestors, positive for descendants. */
export interface FamilyEdge {
  link_id: string;
  child_song_id: string;
  parent_song_id: string | null;
  parent_suno_url: string | null;
  kind: SongLinkKind;
  status: SongLinkStatus;
  generation: number;
}

/* 2. Prompt Recipes */
export interface Recipe {
  id: string;
  author_id: string;
  title: string;
  style_prompt: string;
  structure_tags: string[];
  notes: string | null;
  source_song_id: string | null;
  share_lyrics: boolean;
  lyrics: string | null;
  parent_recipe_id: string | null;
  created_at: string;
  updated_at: string;
  author?: ProfileMini | null;
}

export interface RecipeStats {
  recipe_id: string;
  yield_count: number;
  fork_count: number;
}

export interface RecipeSong {
  recipe_id: string;
  song_id: string;
  added_by: string;
  created_at: string;
  song?: Song | null;
}

export interface RecipeForkDiff {
  fork_id: string;
  parent_id: string;
  fork_author_id: string;
  parent_author_id: string;
  parent_title: string;
  fork_title: string;
  parent_style_prompt: string;
  fork_style_prompt: string;
  style_changed: boolean;
  parent_structure_tags: string[];
  fork_structure_tags: string[];
  tags_added: string[];
  tags_removed: string[];
  parent_notes: string | null;
  fork_notes: string | null;
  notes_changed: boolean;
  forked_at: string;
}

/* 3. Take Lineup */
export type LineupStatus = "open" | "closed";

export interface Lineup {
  id: string;
  creator_id: string;
  title: string;
  prompt: string;
  status: LineupStatus;
  closes_at: string | null;
  winner_take_id: string | null;
  song_id: string | null;
  /** Total votes so far. Per-take counts stay hidden until the lineup closes. */
  vote_count: number;
  created_at: string;
  closed_at: string | null;
  creator?: ProfileMini | null;
}

/** Full take row: readable by the creator, and by everyone once the lineup closes. */
export interface LineupTake {
  id: string;
  lineup_id: string;
  suno_url: string;
  label: string | null;
  position: number;
  created_at: string;
}

/** A take as a listener sees it while voting: shuffled per viewer, lettered, no label. */
export interface BallotTake {
  take_id: string;
  letter: string;
  suno_url: string;
  is_my_vote: boolean;
}

export interface LineupVote {
  lineup_id: string;
  voter_id: string;
  take_id: string;
  reason: string | null;
  created_at: string;
  updated_at: string;
  voter?: ProfileMini | null;
}

export interface LineupTally {
  lineup_id: string;
  take_id: string;
  position: number;
  label: string | null;
  suno_url: string;
  votes: number;
  is_winner: boolean;
}

/* 4. Happy Accident Vault */
export type AccidentKind =
  | "key_change"
  | "stray_ad_lib"
  | "surprise_instrument"
  | "genre_swerve"
  | "vocal_glitch"
  | "lyric_twist"
  | "other";
export type AccidentVerdict = "on_purpose" | "pure_accident";

export interface Accident {
  id: string;
  song_id: string;
  marked_by: string;
  at_seconds: number;
  kind: AccidentKind;
  note: string | null;
  creator_verdict: AccidentVerdict | null;
  creator_prompt_note: string | null;
  verdict_at: string | null;
  created_at: string;
  marker?: ProfileMini | null;
}

/** Row of the accident_vault view (site-wide browse). */
export interface AccidentVaultRow extends Omit<Accident, "marker"> {
  song_title: string;
  song_owner_id: string;
  suno_url: string;
  metoo_count: number;
}

/* 5. Prompt Detective */
export type CaseStatus = "open" | "revealed";

export interface DetectiveCase {
  id: string;
  creator_id: string;
  title: string;
  song_id: string | null;
  suno_url: string;
  reveal_at: string;
  status: CaseStatus;
  guess_count: number;
  created_at: string;
  revealed_at: string | null;
  creator?: ProfileMini | null;
}

/** The hidden prompt. Readable by the creator, and by everyone after reveal_at. */
export interface DetectiveSecret {
  case_id: string;
  true_tags: string[];
  true_prompt: string | null;
}

export interface DetectiveGuess {
  case_id: string;
  guesser_id: string;
  tags: string[];
  created_at: string;
  updated_at: string;
}

export interface DetectiveScore {
  case_id: string;
  guesser_id: string;
  tags: string[];
  hits: string[];
  score: number;
  total_tags: number;
  created_at: string;
}

/* 6. Sealed Song */
export interface Seal {
  id: string;
  creator_id: string;
  request_id: string | null;
  recipient_name: string;
  /** Secret for the recipient link. Only ever returned to the creator. */
  token: string;
  title: string;
  lyric_line: string | null;
  suno_url: string;
  message: string | null;
  unlock_at: string | null;
  opened_at: string | null;
  created_at: string;
  updated_at: string;
}

/** 1 = title and message, 2 = plus the lyric line, 3 = plus the song link. */
export type SealStage = 1 | 2 | 3;

/** What open_seal() lets the recipient's link show right now. */
export interface SealView {
  locked: boolean;
  unlock_at: string | null;
  recipient_name: string;
  creator_handle: string;
  creator_display_name: string | null;
  /** 0 while locked. */
  stage: number;
  title: string | null;
  message: string | null;
  lyric_line: string | null;
  suno_url: string | null;
  reaction: string | null;
}

export interface SealReaction {
  seal_id: string;
  creator_id: string;
  reaction: string;
  from_name: string | null;
  song_title: string | null;
  show_on_profile: boolean;
  created_at: string;
  updated_at: string;
}

/* 7. Backing a request: fans back a request with a promise to stream or share it. No tokens, no money. */
export interface RequestPot {
  request_id: string;
  /** How many backers the requester hopes for, 1 to 10000. Null means no goal. */
  goal_backers: number | null;
  deadline: string | null;
  closed_at: string | null;
  created_at: string;
}

/** Row of the request_pot_progress view. */
export interface PotProgress extends RequestPot {
  backer_count: number;
  stream_count: number;
  share_count: number;
  /** Null when there is no goal. */
  percent_of_goal: number | null;
  is_open: boolean;
}

export interface Pledge {
  id: string;
  request_id: string;
  user_id: string;
  /** "I'll stream it when it's out." */
  will_stream: boolean;
  /** "I'll share it." */
  will_share: boolean;
  memory: string | null;
  created_at: string;
  updated_at: string;
  user?: ProfileMini | null;
}

/** ONUS-only reputation score. Not money, not Suno credits, and it cannot be bought, sold or traded. */
export interface ReputationPoint {
  user_id: string;
  request_id: string;
  points: number;
  reason: "filled_request";
  created_at: string;
}

/** Row of the profile_points view. */
export interface ProfilePoints {
  user_id: string;
  points: number;
  requests_filled: number;
}

export interface RequestContributor {
  request_id: string;
  user_id: string;
  handle: string;
  display_name: string | null;
  avatar_url: string | null;
  created_at: string;
}

/* 8. Prompt Relay */
export type RelayStatus = "gathering" | "finished" | "revealed";
export type RelayPieceKind = "style_tag" | "lyric_line" | "section_tag";

export interface Relay {
  id: string;
  creator_id: string;
  title: string;
  piece_kinds: RelayPieceKind[];
  max_players: number;
  status: RelayStatus;
  piece_count: number;
  finisher_id: string | null;
  final_suno_url: string | null;
  created_at: string;
  finished_at: string | null;
  revealed_at: string | null;
  creator?: ProfileMini | null;
}

export interface RelayPlayer {
  relay_id: string;
  user_id: string;
  joined_at: string;
  user?: ProfileMini | null;
}

export interface RelayPiece {
  relay_id: string;
  position: number;
  user_id: string | null;
  kind: RelayPieceKind;
  text: string;
  created_at: string;
  user?: ProfileMini | null;
}

/** relay_previous_piece(): the only piece a player may see before the reveal. */
export interface RelayTurnView {
  relay_status: RelayStatus;
  your_turn: boolean;
  your_position: number | null;
  next_kind: RelayPieceKind | null;
  prev_position: number | null;
  prev_kind: RelayPieceKind | null;
  prev_text: string | null;
}

/* ------------------------------------------------------------------ */
/* Profile extras (migration onus_profile_extras)                      */
/* ------------------------------------------------------------------ */

export type FeatureKind = "song" | "video";

/** One row of the profile_featured view: an item the viewer may see, in the owner's order. */
export interface FeaturedItem {
  feature_id: string;
  profile_id: string;
  position: number;
  kind: FeatureKind;
  song_id: string | null;
  video_id: string | null;
  title: string;
  suno_url: string | null;
  suno_song_id: string | null;
  description: string | null;
  genres: string[] | null;
  youtube_id: string | null;
  item_created_at: string;
}

/** One person from profile_collaborators(): counts are real, finished, public work together. */
export interface Collaborator {
  collaborator_id: string;
  handle: string;
  display_name: string | null;
  avatar_url: string | null;
  bio: string | null;
  genres: string[] | null;
  open_to_requests: boolean;
  open_to_collabs: boolean;
  request_count: number;
  relay_count: number;
  song_link_count: number;
  last_worked_at: string;
}

/* Song conversations (migration 20261219210000) */
export interface CommentVote {
  comment_id: string;
  user_id: string;
  value: -1 | 1;
  created_at?: string;
}

export interface CommentScore {
  comment_id: string;
  ups: number;
  downs: number;
}

export type ReactionTarget = "song" | "comment";

export interface Reaction {
  target_type: ReactionTarget;
  target_id: string;
  user_id: string;
  emoji: string;
  created_at?: string;
}

export interface ReactionCount {
  target_type: ReactionTarget;
  target_id: string;
  emoji: string;
  n: number;
}

export interface HeatVote {
  user_id: string;
  song_id: string;
  given_at: string;
}

export interface SongConversationStats {
  song_id: string;
  like_count: number;
  dislike_count: number;
  comment_count: number;
  reaction_count: number;
  heat_count: number;
}

/* ------------------------------------------------------------------ finding collaborators (20261221062000) */

export type CollabRole =
  | "vocalist"
  | "lyricist"
  | "producer"
  | "mixer"
  | "mastering"
  | "player"
  | "band_member"
  | "cover_artist"
  | "video_maker"
  | "human_singer_for_ai_track";
export type CollabScope = "one_song" | "ep" | "ongoing_band";
/** How people are thanked. There is no cash option, ever. */
export type CollabCredit = "credit_only" | "skill_swap" | "co_write_split";
export type MakerLabel = "human" | "ai" | "hybrid";

/** The "looking for" columns on collab_posts (all optional on older posts). */
export interface CollabPostLookingFor {
  roles_wanted?: CollabRole[];
  remote_ok?: boolean;
  city?: string | null;
  scope?: CollabScope | null;
  credit?: CollabCredit | null;
  tools?: string[];
  song_id?: string | null;
}

/** The collaborator columns on profiles. */
export interface ProfileCollabExtras {
  roles?: CollabRole[];
  instruments?: string[];
  influences?: string[];
  available_now?: boolean;
  daw?: string | null;
  ai_tools?: string[];
  maker_label?: MakerLabel | null;
  voice_type?: string | null;
  voice_range?: string | null;
  last_active_at?: string | null;
}

/** One row of artist_search(). */
export interface ArtistCard {
  id: string;
  handle: string;
  display_name: string | null;
  avatar_url: string | null;
  bio: string | null;
  genres: string[] | null;
  roles: CollabRole[];
  ai_tools: string[];
  maker_label: MakerLabel | null;
  available_now: boolean;
  location: string | null;
  last_active_at: string | null;
  song_count: number;
  has_audio: boolean;
}

export type ArtistSort = "last_active" | "newest" | "songs";

/** Filters shared by /find (artists) and saved search alerts (collab posts). Empty means any. */
export interface FindFilters {
  role?: CollabRole;
  genre?: string;
  tool?: string;
  city?: string;
  scope?: CollabScope;
  credit?: CollabCredit;
  available?: boolean;
  has_audio?: boolean;
  sort?: ArtistSort;
}

export interface SavedSearch {
  id: string;
  owner_id: string;
  name: string;
  filters: FindFilters;
  alerts: boolean;
  created_at: string;
}

export interface CollabBroadcast {
  id: string;
  post_id: string;
  sender_id: string;
  recipient_count: number;
  recipients: string[];
  created_at: string;
}

export interface CollabBroadcastPreview {
  matches: number;
  already_sent: boolean;
  left_today: number;
  needs_roles: boolean;
  open: boolean;
}

export interface Block {
  blocker_id: string;
  blocked_id: string;
  created_at: string;
}

export type CollabRoomStatus = "open" | "closed";
export type CollabTakeStatus = "pending" | "accepted" | "archived";

export interface CollabRoom {
  id: string;
  owner_id: string;
  title: string;
  brief: string;
  song_id: string | null;
  collab_post_id: string | null;
  forked_from: string | null;
  allow_forks: boolean;
  status: CollabRoomStatus;
  created_at: string;
  updated_at: string;
  owner?: ProfileMini | null;
  song?: { id: string; title: string } | null;
}

export interface CollabTake {
  id: string;
  room_id: string;
  author_id: string;
  role: CollabRole;
  note: string | null;
  link_url: string | null;
  r2_key: string | null;
  content_type: string | null;
  byte_size: number | null;
  duration_ms: number | null;
  status: CollabTakeStatus;
  decided_at: string | null;
  created_at: string;
  author?: ProfileMini | null;
}

export interface SongCredit {
  id: string;
  song_id: string;
  person_id: string;
  role: CollabRole;
  from_room: string | null;
  from_take: string | null;
  created_at: string;
  person?: ProfileMini | null;
  song?: { id: string; title: string } | null;
}

/* Getting heard: weekly challenges, curators, music videos (migration 20261221063000_onus_challenges_curators_videos.sql) */

export type ChallengeStatus = "draft" | "open" | "judging" | "closed";

/** A weekly challenge. Free entry; the prize is exposure (badge, home feature, Curator Picks radio). */
export interface Challenge {
  id: string;
  title: string;
  brief: string;
  from_request_id: string | null;
  starts_at: string;
  ends_at: string;
  status: ChallengeStatus;
  created_by: string;
  created_at: string;
  closed_at: string | null;
  request?: Pick<SongRequest, "id" | "title" | "requester_id"> | null;
  /** Who started it. They pick the winners when it came from no request. */
  creator?: Pick<ProfileMini, "handle" | "display_name"> | null;
}

export interface ChallengeEntry {
  id: string;
  challenge_id: string;
  entrant_id: string;
  song_id: string;
  note: string | null;
  created_at: string;
  shortlisted_at: string | null;
  /** 1, 2 or 3 once the judges pick winners. */
  winner_rank: number | null;
  entrant?: ProfileMini | null;
  song?: Song | null;
}

export interface Curator {
  user_id: string;
  note: string | null;
  genres: string[];
  created_at: string;
  profile?: ProfileMini | null;
}

export type CuratorVerdict = "pick" | "pass";

/** A song an artist sent to the curators (3 a week, free). */
export interface CuratorQueueItem {
  id: string;
  song_id: string;
  sender_id: string;
  note: string | null;
  created_at: string;
  withdrawn_at?: string | null;
  /** From curator_queue_next(): how many curators picked it so far. */
  pick_count?: number;
  song?: Song | null;
  sender?: ProfileMini | null;
}

export interface CuratorPick {
  queue_id: string;
  curator_id: string;
  song_id: string;
  verdict: CuratorVerdict;
  note: string | null;
  created_at: string;
  curator?: ProfileMini | null;
}

export type ProfileBadgeKind = "challenge_winner" | "curator" | "founding_artist" | "first_finder";

export interface ProfileBadge {
  profile_id: string;
  kind: ProfileBadgeKind;
  label: string;
  challenge_id: string | null;
  challenge_title: string | null;
  /** The place in a challenge, the founding artist's number (1 to 100), or how many songs a finder found. */
  rank: number | null;
  song_id: string | null;
  awarded_at: string | null;
}

/** home_features: challenge winners from the last 14 days. */
export interface HomeFeature {
  kind: "challenge_winner";
  challenge_id: string;
  challenge_title: string;
  rank: number;
  song_id: string;
  profile_id: string;
  featured_at: string;
  song?: Song | null;
  profile?: ProfileMini | null;
}

export type VideoProvider = "youtube" | "tiktok" | "vimeo";
export type VideoTool = "flow" | "veo" | "runway" | "luma" | "kling" | "pika" | "other" | "none";

/** A videos row with the multi-provider columns. YouTube rows carry youtube_id; TikTok and Vimeo rows carry external_id. */
export interface VideoRow {
  id: string;
  owner_id: string;
  title: string;
  provider: VideoProvider;
  youtube_id: string | null;
  external_id: string | null;
  song_id: string | null;
  made_with: VideoTool | null;
  ai_level: "ai_generated" | "ai_core" | "ai_production" | "no_ai" | null;
  created_at?: string;
}
