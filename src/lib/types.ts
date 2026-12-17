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
  | "forum_reply";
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
  | "collab_reply";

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
  budget_cents: number | null;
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
  price_cents: number | null;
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
  sender?: ProfileMini | null;
  recipient?: ProfileMini | null;
}

export interface Song {
  id: string;
  owner_id: string;
  suno_url: string;
  suno_song_id: string | null;
  title: string;
  description: string | null;
  genres: string[] | null;
  created_at: string;
  owner?: ProfileMini | null;
}

export interface Post {
  id: string;
  author_id: string;
  body: string;
  song_id: string | null;
  created_at: string;
  edited_at: string | null;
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
  author?: ProfileMini | null;
}

export interface Playlist {
  id: string;
  owner_id: string;
  title: string;
  description: string | null;
  created_at?: string;
  owner?: ProfileMini | null;
}

export interface PlaylistSong {
  playlist_id: string;
  song_id: string;
  position: number;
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
