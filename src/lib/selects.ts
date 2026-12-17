/** PostgREST select strings with profile embeds. Foreign key names follow Postgres defaults. */
const P = "id,handle,display_name,avatar_url";
const P_SUNO = "id,handle,display_name,avatar_url,suno_handle";

export const REQUEST_SELECT = `*, requester:profiles!song_requests_requester_id_fkey(${P}), creator:profiles!song_requests_creator_id_fkey(${P_SUNO})`;
export const REQUEST_LIST_SELECT = `*, requester:profiles!song_requests_requester_id_fkey(${P})`;
export const PITCH_SELECT = `*, creator:profiles!request_pitches_creator_id_fkey(${P_SUNO})`;
export const DELIVERY_SELECT = `*, creator:profiles!deliveries_creator_id_fkey(${P_SUNO})`;
export const DELIVERY_WITH_REQUEST_SELECT = `*, request:song_requests!deliveries_request_id_fkey(id,title,status)`;
export const COLLAB_SELECT = `*, author:profiles!collab_posts_author_id_fkey(${P_SUNO})`;
export const REPLY_SELECT = `*, author:profiles!collab_replies_author_id_fkey(${P_SUNO})`;
export const MESSAGE_SELECT = `*, sender:profiles!messages_sender_id_fkey(${P}), recipient:profiles!messages_recipient_id_fkey(${P})`;

/* Social suite */
export const SONG_SELECT = `*, owner:profiles!songs_owner_id_fkey(${P_SUNO})`;
export const POST_SELECT = `*, author:profiles!posts_author_id_fkey(${P}), song:songs!posts_song_id_fkey(*, owner:profiles!songs_owner_id_fkey(${P}))`;
export const COMMENT_SELECT = `*, author:profiles!comments_author_id_fkey(${P})`;
export const FORUM_TOPIC_SELECT = `*, author:profiles!forum_topics_author_id_fkey(${P})`;
export const FORUM_TOPIC_DETAIL_SELECT = `*, author:profiles!forum_topics_author_id_fkey(${P}), song:songs!forum_topics_song_id_fkey(*, owner:profiles!songs_owner_id_fkey(${P}))`;
export const FORUM_REPLY_SELECT = `*, author:profiles!forum_replies_author_id_fkey(${P})`;
export const NOTIFICATION_SELECT = `*, actor:profiles!notifications_actor_id_fkey(${P})`;
export const FOLLOWER_SELECT = `follower:profiles!follows_follower_id_fkey(${P}, bio, genres)`;
export const FOLLOWEE_SELECT = `followee:profiles!follows_followee_id_fkey(${P}, bio, genres)`;
export const PLAYLIST_SELECT = `*, owner:profiles!playlists_owner_id_fkey(${P})`;
export const PLAYLIST_SONG_SELECT = `playlist_id, song_id, position, song:songs!playlist_songs_song_id_fkey(*, owner:profiles!songs_owner_id_fkey(${P}))`;
/** Columns for profile cards in lists (directory, followers, who to follow). */
export const PROFILE_CARD = `${P}, bio, genres, open_to_requests, open_to_collabs, created_at`;
