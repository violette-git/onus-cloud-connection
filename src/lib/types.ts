export type RequestStatus = "open" | "in_progress" | "delivered" | "completed" | "cancelled";
export type PitchStatus = "pending" | "accepted" | "declined" | "withdrawn";
export type CollabStatus = "open" | "closed";
export type ReportTarget = "profile" | "request" | "pitch" | "delivery" | "collab" | "reply" | "message";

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
