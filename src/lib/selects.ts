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
