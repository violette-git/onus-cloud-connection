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
export const MESSAGE_SELECT = `*, sender:profiles!messages_sender_id_fkey(${P}), recipient:profiles!messages_recipient_id_fkey(${P}), song:songs!messages_song_id_fkey(id,title)`;
/** A conversation: each message with the song it carries, as much of it as a cover, its tags and a player need. */
export const THREAD_SELECT = `*, reactions:message_reactions(emoji,user_id,created_at), song:songs!messages_song_id_fkey(id,owner_id,title,genres,created_at,cover_url,cover_checked_at,suno_url,suno_song_id,made_with,model_version,ai_level,source_url, owner:profiles!songs_owner_id_fkey(${P}))`;

/* Social suite */
export const SONG_SELECT = `*, owner:profiles!songs_owner_id_fkey(${P_SUNO})`;
export const POST_SELECT = `*, author:profiles!posts_author_id_fkey(${P}), song:songs!posts_song_id_fkey(*, owner:profiles!songs_owner_id_fkey(${P}))`;
export const COMMENT_SELECT = `*, author:profiles!comments_author_id_fkey(${P}), tags:comment_tags(handle, user:profiles!comment_tags_user_id_fkey(id,handle))`;
export const FORUM_TOPIC_SELECT = `*, author:profiles!forum_topics_author_id_fkey(${P})`;
export const FORUM_TOPIC_DETAIL_SELECT = `*, author:profiles!forum_topics_author_id_fkey(${P}), song:songs!forum_topics_song_id_fkey(*, owner:profiles!songs_owner_id_fkey(${P}))`;
export const FORUM_REPLY_SELECT = `*, author:profiles!forum_replies_author_id_fkey(${P})`;
export const NOTIFICATION_SELECT = `*, actor:profiles!notifications_actor_id_fkey(${P})`;
export const FOLLOWER_SELECT = `follower:profiles!follows_follower_id_fkey(${P}, bio, genres)`;
export const FOLLOWEE_SELECT = `followee:profiles!follows_followee_id_fkey(${P}, bio, genres)`;
export const PLAYLIST_SELECT = `*, owner:profiles!playlists_owner_id_fkey(${P}), people:playlist_people(state, user:profiles!playlist_people_user_id_fkey(${P}))`;
export const PLAYLIST_SONG_SELECT = `playlist_id, song_id, position, added_by, adder:profiles!playlist_songs_added_by_fkey(${P}), song:songs!playlist_songs_song_id_fkey(*, owner:profiles!songs_owner_id_fkey(${P}))`;
/** Columns for profile cards in lists (directory, followers, who to follow). */
export const PROFILE_CARD = `${P}, bio, genres, open_to_requests, open_to_collabs, created_at`;

/* Ideas 1-8 */
export const SONG_LINK_SELECT = `*, creator:profiles!song_links_created_by_fkey(${P}), child:songs!song_links_child_song_id_fkey(*, owner:profiles!songs_owner_id_fkey(${P})), parent:songs!song_links_parent_song_id_fkey(*, owner:profiles!songs_owner_id_fkey(${P}))`;
export const RECIPE_SELECT = `*, author:profiles!recipes_author_id_fkey(${P})`;
export const RECIPE_SONG_SELECT = `*, song:songs!recipe_songs_song_id_fkey(*, owner:profiles!songs_owner_id_fkey(${P}))`;
export const LINEUP_SELECT = `*, creator:profiles!lineups_creator_id_fkey(${P_SUNO})`;
export const LINEUP_VOTE_SELECT = `*, voter:profiles!lineup_votes_voter_id_fkey(${P})`;
export const ACCIDENT_SELECT = `*, marker:profiles!accidents_marked_by_fkey(${P})`;
export const CASE_SELECT = `*, creator:profiles!detective_cases_creator_id_fkey(${P})`;
/** Backer rows. Lists columns by name so the retired tokens column is never read. */
export const PLEDGE_COLUMNS = "id,request_id,user_id,will_stream,will_share,memory,created_at,updated_at";
export const PLEDGE_SELECT = `${PLEDGE_COLUMNS}, user:profiles!pledges_user_id_fkey(${P})`;
export const RELAY_SELECT = `*, creator:profiles!relays_creator_id_fkey(${P})`;
export const RELAY_PLAYER_SELECT = `*, user:profiles!relay_players_user_id_fkey(${P})`;
export const RELAY_PIECE_SELECT = `*, user:profiles!relay_pieces_user_id_fkey(${P})`;
