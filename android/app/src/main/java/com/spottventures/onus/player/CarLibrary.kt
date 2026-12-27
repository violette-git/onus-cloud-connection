package com.spottventures.onus.player

import android.content.Context
import android.content.SharedPreferences
import android.net.Uri
import android.os.Bundle
import android.util.Log
import androidx.media3.common.MediaItem
import androidx.media3.common.MediaMetadata
import androidx.security.crypto.EncryptedSharedPreferences
import androidx.security.crypto.MasterKey
import com.spottventures.onus.BuildConfig
import org.json.JSONArray
import org.json.JSONObject
import java.net.HttpURLConnection
import java.net.URL

/**
 * The signed-in Supabase session, kept on the phone with EncryptedSharedPreferences.
 * The web page is the owner while it runs (it calls setSession on sign in, token refresh and sign out).
 * When the app is closed and the token is near expiry, this refreshes it itself and saves the new pair.
 * Race risk: if the page and this both refresh the same refresh token at once, one of them loses
 * (Supabase rotates refresh tokens). The page wins on its next onAuthStateChange, so it heals itself.
 */
object SessionStore {
    private const val TAG = "OnusSession"
    @Volatile private var prefs: SharedPreferences? = null
    @Volatile var webAlive: Boolean = false

    private fun prefs(ctx: Context): SharedPreferences? {
        prefs?.let { return it }
        return try {
            val key = MasterKey.Builder(ctx.applicationContext).setKeyScheme(MasterKey.KeyScheme.AES256_GCM).build()
            EncryptedSharedPreferences.create(
                ctx.applicationContext, "onus_session", key,
                EncryptedSharedPreferences.PrefKeyEncryptionScheme.AES256_SIV,
                EncryptedSharedPreferences.PrefValueEncryptionScheme.AES256_GCM
            ).also { prefs = it }
        } catch (e: Exception) {
            Log.w(TAG, "secure storage not available: ${e.message}")
            null
        }
    }

    fun save(ctx: Context, access: String?, refresh: String?, expiresAt: Long) {
        val p = prefs(ctx) ?: return
        if (access.isNullOrEmpty() || refresh.isNullOrEmpty()) {
            p.edit().clear().apply()
        } else {
            p.edit().putString("access", access).putString("refresh", refresh).putLong("expires_at", expiresAt).apply()
        }
    }

    fun signedIn(ctx: Context): Boolean = !prefs(ctx)?.getString("refresh", null).isNullOrEmpty()

    /** A usable access token, refreshing it here when the page is not running. Null when signed out. Off the main thread. */
    @Synchronized
    fun accessToken(ctx: Context): String? {
        val p = prefs(ctx) ?: return null
        val access = p.getString("access", null) ?: return null
        val refresh = p.getString("refresh", null) ?: return null
        val expiresAt = p.getLong("expires_at", 0L)
        val nowS = System.currentTimeMillis() / 1000
        if (expiresAt - nowS > 120) return access
        if (webAlive && expiresAt > nowS) return access // the page refreshes it and tells us
        return try {
            val url = URL(BuildConfig.SUPABASE_URL.trimEnd('/') + "/auth/v1/token?grant_type=refresh_token")
            val body = JSONObject().put("refresh_token", refresh).toString()
            val (code, text) = Api.post(url, body, null)
            if (code !in 200..299) {
                Log.w(TAG, "refresh failed $code")
                if (code == 400 || code == 401) p.edit().clear().apply()
                return null
            }
            val o = JSONObject(text)
            val a = o.optString("access_token")
            val r = o.optString("refresh_token")
            val exp = o.optLong("expires_at", nowS + o.optLong("expires_in", 3600))
            save(ctx, a, r, exp)
            a
        } catch (e: Exception) {
            Log.w(TAG, "refresh error: ${e.message}")
            if (expiresAt > nowS) access else null
        }
    }
}

/** Small Supabase REST helper for the car lists. */
object Api {
    fun post(url: URL, body: String, bearer: String?): Pair<Int, String> {
        val key = BuildConfig.SUPABASE_PUBLISHABLE_KEY
        val conn = url.openConnection() as HttpURLConnection
        conn.requestMethod = "POST"
        conn.connectTimeout = 8000
        conn.readTimeout = 8000
        conn.doOutput = true
        conn.setRequestProperty("apikey", key)
        conn.setRequestProperty("Authorization", "Bearer ${bearer ?: key}")
        conn.setRequestProperty("Content-Type", "application/json")
        try {
            conn.outputStream.use { it.write(body.toByteArray()) }
            val code = conn.responseCode
            val text = (if (code in 200..299) conn.inputStream else conn.errorStream)?.bufferedReader()?.use { it.readText() } ?: ""
            return code to text
        } finally {
            conn.disconnect()
        }
    }

    /** GET under /rest/v1 with the user's token (or the public key). Null on any failure. Off the main thread. */
    fun get(ctx: Context, pathAndQuery: String): String? {
        val key = BuildConfig.SUPABASE_PUBLISHABLE_KEY
        val token = SessionStore.accessToken(ctx)
        return try {
            val conn = URL(BuildConfig.SUPABASE_URL.trimEnd('/') + "/rest/v1/" + pathAndQuery).openConnection() as HttpURLConnection
            conn.connectTimeout = 8000
            conn.readTimeout = 8000
            conn.setRequestProperty("apikey", key)
            conn.setRequestProperty("Authorization", "Bearer ${token ?: key}")
            conn.setRequestProperty("Accept", "application/json")
            try {
                if (conn.responseCode !in 200..299) null else conn.inputStream.bufferedReader().use { it.readText() }
            } finally {
                conn.disconnect()
            }
        } catch (e: Exception) {
            Log.w("OnusCar", "get failed: ${e.message}")
            null
        }
    }

    /** The signed-in user's id, read from the access token. Null when signed out. Off the main thread. */
    fun userId(ctx: Context): String? {
        val token = SessionStore.accessToken(ctx) ?: return null
        return try {
            val part = token.split(".").getOrNull(1) ?: return null
            val json = String(android.util.Base64.decode(part, android.util.Base64.URL_SAFE or android.util.Base64.NO_PADDING or android.util.Base64.NO_WRAP))
            JSONObject(json).optString("sub").takeIf { it.isNotEmpty() }
        } catch (e: Exception) {
            null
        }
    }

    fun rpc(ctx: Context, name: String, args: JSONObject): String? {
        val token = SessionStore.accessToken(ctx)
        val url = URL(BuildConfig.SUPABASE_URL.trimEnd('/') + "/rest/v1/rpc/$name")
        val (code, text) = post(url, args.toString(), token)
        if (code !in 200..299) {
            Log.w("OnusCar", "$name returned $code")
            return null
        }
        return text
    }
}

/** Builds the Liked, Playlists, New and search lists from car_songs / car_playlists. */
object CarLibrary {
    const val SIGN_IN = "signin"
    const val PL_PREFIX = "pl:"
    const val SONG_PREFIX = "song:"
    private const val SITE = "https://onus-2rv.pages.dev"

    /** Song ids that are liked, so the heart button knows its state. */
    val liked = java.util.concurrent.ConcurrentHashMap<String, Boolean>()

    /** Items handed out in lists, so a car that sends back only an id gets the full item. */
    val known = java.util.concurrent.ConcurrentHashMap<String, MediaItem>()

    /**
     * The last lists read, ready to play, by "new", "liked", "search" or "pl:<playlist id>". A row's id ends in its
     * list ("song:<track>@liked"), because a car sends back only the id of the row that was tapped.
     */
    private val lists = java.util.concurrent.ConcurrentHashMap<String, List<MediaItem>>()

    private fun listKey(scope: String, arg: String?): String = if (scope == "playlist") PL_PREFIX + arg else scope

    /** The list a tapped row stands in, or null when the id is not a row of a song list. */
    fun listOf(mediaId: String?): String? =
        mediaId?.takeIf { it.startsWith(SONG_PREFIX) }?.substringAfter('@', "")?.ifEmpty { null }

    /** The whole list a tapped row stands in, and the row's place in it. Null when that list is not at hand. */
    fun listWith(mediaId: String): Pair<List<MediaItem>, Int>? {
        val list = lists[listOf(mediaId) ?: return null] ?: return null
        val at = list.indexOfFirst { it.mediaId == mediaId }
        return if (at < 0) null else list to at
    }

    /** The same after the app was restarted under an open car screen: reads the list again. Off the main thread. */
    fun readListWith(ctx: Context, mediaId: String): Pair<List<MediaItem>, Int>? {
        val key = listOf(mediaId) ?: return null
        when {
            key.startsWith(PL_PREFIX) -> songs(ctx, "playlist", key.removePrefix(PL_PREFIX))
            key == "new" || key == "liked" -> songs(ctx, key, null)
        }
        return listWith(mediaId)
    }

    fun songs(ctx: Context, scope: String, arg: String?): List<MediaItem> {
        val args = JSONObject().put("p_scope", scope).put("p_limit", 100)
        if (arg != null) args.put("p_arg", arg)
        val text = Api.rpc(ctx, "car_songs", args) ?: throw java.io.IOException("car_songs failed")
        val arr = JSONArray(text)
        val out = ArrayList<MediaItem>()
        for (i in 0 until arr.length()) {
            val o = arr.optJSONObject(i) ?: continue
            toItem(o, listKey(scope, arg))?.let { out.add(it) }
        }
        lists[listKey(scope, arg)] = out.map { SongArt.playing(it) }
        return out
    }

    fun playlists(ctx: Context): List<MediaItem> {
        val text = Api.rpc(ctx, "car_playlists", JSONObject()) ?: throw java.io.IOException("car_playlists failed")
        val arr = JSONArray(text)
        val out = ArrayList<MediaItem>()
        for (i in 0 until arr.length()) {
            val o = arr.optJSONObject(i) ?: continue
            val n = o.optInt("playable_count", 0)
            playlistTitles[o.optString("id")] = o.optString("title").ifEmpty { "Playlist" }
            out.add(
                MediaItem.Builder().setMediaId(PL_PREFIX + o.optString("id"))
                    .setMediaMetadata(
                        MediaMetadata.Builder().setTitle(o.optString("title").ifEmpty { "Playlist" })
                            .setSubtitle(if (n == 1) "1 song" else "$n songs")
                            .setIsBrowsable(true).setIsPlayable(false)
                            .setArtworkUri(BrowseTree.art("tile_playlist"))
                            .setMediaType(MediaMetadata.MEDIA_TYPE_PLAYLIST).build()
                    ).build()
            )
        }
        return out
    }

    /** Song ids the user disliked, so the thumbs-down button knows its state. */
    val disliked = java.util.concurrent.ConcurrentHashMap<String, Boolean>()

    /** Songs whose dislike state was read from the database this run. */
    private val dislikeChecked = java.util.concurrent.ConcurrentHashMap<String, Boolean>()

    fun dislikeKnown(songId: String): Boolean = dislikeChecked.containsKey(songId) || disliked.containsKey(songId)

    /**
     * The same vote the website's vote bar makes (set_song_vote): 1 like, -1 dislike, 0 neither.
     * A like takes away a dislike and the other way round. Returns the vote now kept, or null.
     */
    fun vote(ctx: Context, songId: String, value: Int): Int? {
        val text = Api.rpc(ctx, "set_song_vote", JSONObject().put("p_song", songId).put("p_value", value)) ?: return null
        val now = text.trim().toIntOrNull() ?: return null
        liked[songId] = now == 1
        disliked[songId] = now == -1
        dislikeChecked[songId] = true
        return now
    }

    fun like(ctx: Context, songId: String, on: Boolean): Boolean? {
        val now = vote(ctx, songId, if (on) 1 else 0) ?: return null
        return now == 1
    }

    fun dislike(ctx: Context, songId: String, on: Boolean): Boolean? {
        val now = vote(ctx, songId, if (on) -1 else 0) ?: return null
        return now == -1
    }

    /** Reads whether the user disliked this song (one read per song per run). Off the main thread. */
    fun loadDislike(ctx: Context, songId: String) {
        val uid = Api.userId(ctx) ?: return
        dislikeChecked[songId] = true
        val text = Api.get(ctx, "song_dislikes?select=song_id&song_id=eq.$songId&user_id=eq.$uid&limit=1") ?: return
        disliked[songId] = try { org.json.JSONArray(text).length() > 0 } catch (e: Exception) { false }
    }

    /** Adds a song to one of the user's playlists. True: added, false: it was already there, null: failed. */
    fun playlistAdd(ctx: Context, playlistId: String, songId: String): Boolean? {
        val text = Api.rpc(ctx, "car_playlist_add", JSONObject().put("p_playlist", playlistId).put("p_song", songId)) ?: return null
        return text.trim() == "true"
    }

    /** Makes a new playlist with this song in it. Returns the new playlist id, or null. */
    fun playlistCreate(ctx: Context, name: String, songId: String?): String? {
        val args = JSONObject().put("p_name", name)
        if (songId != null) args.put("p_song", songId)
        val text = Api.rpc(ctx, "car_playlist_create", args) ?: return null
        return text.trim().trim('"').takeIf { it.isNotEmpty() && it != "null" }
    }

    /** Playlist ids and titles from the last car_playlists read, for the Add to playlist list. */
    val playlistTitles = java.util.concurrent.ConcurrentHashMap<String, String>()

    @Volatile var likedLoaded = false

    /** Fills the liked map once, so the heart is right for radio songs that never came from a list. */
    fun loadLiked(ctx: Context) {
        try { songs(ctx, "liked", null); likedLoaded = true } catch (e: Exception) { Log.w("OnusCar", "liked load failed: ${e.message}") }
    }

    const val ADD_TO = "addto"
    const val ADD_PREFIX = "addto:"
    const val ADD_NEW = "addto:new"
    const val ADD_VOICE = "addto:voice"

    /** A row that only shows a message (for example "Made Road trip"). Not playable. */
    fun infoItem(msg: String): MediaItem = MediaItem.Builder().setMediaId("info")
        .setMediaMetadata(
            MediaMetadata.Builder().setTitle(msg)
                .setIsBrowsable(false).setIsPlayable(false).build()
        ).build()

    fun action(id: String, title: String, subtitle: String? = null): MediaItem = MediaItem.Builder().setMediaId(id)
        .setMediaMetadata(
            MediaMetadata.Builder().setTitle(title).setSubtitle(subtitle)
                .setIsBrowsable(false).setIsPlayable(true)
                .setArtworkUri(BrowseTree.art("tile_playlist"))
                .setMediaType(MediaMetadata.MEDIA_TYPE_MUSIC).build()
        ).build()

    fun folderItem(id: String, title: String, subtitle: String?, type: Int): MediaItem = MediaItem.Builder().setMediaId(id)
        .setMediaMetadata(
            MediaMetadata.Builder().setTitle(title).setSubtitle(subtitle)
                .setIsBrowsable(true).setIsPlayable(false)
                .setArtworkUri(BrowseTree.art("tile_playlist"))
                .setMediaType(type).build()
        ).build()

    const val OFFLINE = "offline"

    /** Shown as the only row when a car list could not load. Not playable. */
    fun offlineItem(): MediaItem = MediaItem.Builder().setMediaId(OFFLINE)
        .setMediaMetadata(
            MediaMetadata.Builder().setTitle("No connection. Try again in a moment.")
                .setIsBrowsable(false).setIsPlayable(false).build()
        ).build()

    fun signInItem(): MediaItem = MediaItem.Builder().setMediaId(SIGN_IN)
        .setMediaMetadata(
            MediaMetadata.Builder().setTitle("Sign in on your phone to see your playlists")
                .setIsBrowsable(false).setIsPlayable(false).build()
        ).build()

    fun abs(path: String?): String? {
        if (path.isNullOrEmpty() || path == "null") return null
        if (path.startsWith("http")) return path
        return SITE + (if (path.startsWith("/")) "" else "/") + path
    }

    private fun toItem(o: JSONObject, list: String): MediaItem? {
        val audio = abs(o.optString("car_audio_path")) ?: abs(o.optString("audio_path")) ?: return null
        val songId = o.optString("song_id")
        val isLiked = o.optBoolean("liked", false)
        if (songId.isNotEmpty()) liked[songId] = isLiked
        val extras = Bundle()
        extras.putString("song_id", songId)
        if (o.optBoolean("explicit", false)) extras.putLong("android.media.IS_EXPLICIT", 1L)
        val uri = Uri.parse(audio)
        val handle = o.optString("handle")
        val name = o.optString("display_name").takeIf { it.isNotEmpty() && it != "null" }
        val meta = MediaMetadata.Builder()
            .setTitle(o.optString("title").ifEmpty { "Untitled" })
            .setArtist(name ?: if (handle.isNotEmpty()) "@$handle" else "ONUS")
            .setIsPlayable(true).setIsBrowsable(false)
            .setMediaType(MediaMetadata.MEDIA_TYPE_MUSIC)
            .setUserRating(androidx.media3.common.HeartRating(isLiked))
            .setExtras(extras)
        // The song's Suno cover first, then its ONUS design, then the plain song tile. The dots come when it plays.
        val art = CoverArt.sunoCover(o.optString("cover_url")) ?: abs(o.optString("art_path"))
        meta.setArtworkUri(art?.let { SongArt.uri(it, songId, false) } ?: BrowseTree.art("tile_song"))
        val dur = o.optLong("duration_ms", 0L)
        if (dur > 0) meta.setDurationMs(dur)
        val item = MediaItem.Builder()
            .setMediaId(SONG_PREFIX + o.optString("track_id").ifEmpty { songId } + "@" + list)
            .setUri(uri)
            .setRequestMetadata(MediaItem.RequestMetadata.Builder().setMediaUri(uri).build())
            .setMediaMetadata(meta.build())
            .build()
        known[item.mediaId] = item
        return item
    }
}
