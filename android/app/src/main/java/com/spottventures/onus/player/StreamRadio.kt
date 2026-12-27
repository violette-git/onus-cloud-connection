package com.spottventures.onus.player

import android.net.Uri
import android.os.Bundle
import androidx.media3.common.MediaItem
import androidx.media3.common.MediaMetadata
import androidx.media3.common.MimeTypes
import com.spottventures.onus.BuildConfig
import org.json.JSONObject
import java.net.HttpURLConnection
import java.net.URL
import java.net.URLEncoder

/** What the server stream says is on air now (GET <stream>/now). */
data class StreamNow(
    val fresh: Boolean,
    /** Only a real ONUS song id (uuid), the same rule as the website. Null for host breaks and the live mic. */
    val songId: String?,
    val title: String,
    val handle: String,
    val startsMs: Long,
    val updatedMs: Long,
    /** The song's Suno cover, when the stream's /now gives one (else the radio tile). */
    val coverUrl: String? = null,
    /** "song", "voice" (an AI host break) or "live" (the live mic). */
    val kind: String = "song",
    /** Free-text credit for host breaks and the live mic. */
    val artist: String? = null,
    /** Tape Deck's channel and time block (now.json "channel" and "block"), when it sends them. */
    val channel: String? = null,
    val blockId: String? = null,
    val blockName: String? = null,
    val blockEndsMs: Long = 0L
) {
    /** Changes whenever what is on air changes, also between two host breaks with no song id. */
    val key: String get() = "$kind|${songId ?: ""}|$title|$startsMs"
}

/**
 * The server radio stream: one HLS feed (128 kbps AAC and 64 kbps HE-AAC) that every phone plays.
 * It follows the same schedule as radio_now, so switching between it and the shared clock lands
 * on the same song.
 */
object StreamRadio {
    const val STREAM_ID = "radio:stream"

    private fun base(): String = BuildConfig.RADIO_STREAM_URL.trim().trimEnd('/')

    /** True when a stream address is built in. Empty means clock only. */
    fun configured(): Boolean = base().startsWith("https://")

    fun masterUrl(): String = base() + "/hls/master.m3u8"

    private val SONG_UUID = Regex("^[0-9a-fA-F]{8}-[0-9a-fA-F]{4}-[0-9a-fA-F]{4}-[0-9a-fA-F]{4}-[0-9a-fA-F]{12}$")

    private fun clean(v: String?): String? = v?.trim()?.takeIf { it.isNotEmpty() && it != "null" }?.take(200)

    /** GET /now with a short timeout. Runs off the main thread. Throws on any failure. */
    fun now(): StreamNow {
        val conn = URL(base() + "/now").openConnection() as HttpURLConnection
        conn.requestMethod = "GET"
        conn.connectTimeout = 3000
        conn.readTimeout = 3000
        conn.setRequestProperty("Accept", "application/json")
        try {
            val code = conn.responseCode
            if (code !in 200..299) throw IllegalStateException("stream /now returned $code")
            val o = JSONObject(conn.inputStream.bufferedReader().use { it.readText() })
            val kind = when (o.optString("kind")) { "voice" -> "voice"; "live" -> "live"; else -> "song" }
            val title = clean(o.optString("title"))
            val handle = if (kind == "song") clean(o.optString("handle"))?.removePrefix("@") else null
            // The Tape Deck may send its own library id; only an ONUS song id counts, like on the website.
            var songId = if (kind == "song") clean(o.optString("song_id"))?.takeIf { SONG_UUID.matches(it) } else null
            if (songId == null && kind == "song" && title != null && handle != null) songId = findOnusSong(title, handle)
            val block = o.optJSONObject("block")
            return StreamNow(
                fresh = o.optBoolean("fresh", false),
                songId = songId,
                title = title ?: when (kind) { "voice" -> "ONUS Radio hosts"; "live" -> "Live on the mic"; else -> "ONUS Radio" },
                handle = handle ?: "",
                startsMs = o.optLong("starts_ms", 0L),
                updatedMs = o.optLong("updated_ms", 0L),
                coverUrl = CoverArt.sunoCover(o.optString("cover_url")),
                kind = kind,
                artist = clean(o.optString("artist")),
                channel = clean(o.optString("channel"))?.takeIf { RadioLineupJson.validId(it) },
                blockId = block?.let { clean(it.optString("id")) },
                blockName = block?.let { clean(it.optString("name"))?.take(60) },
                blockEndsMs = block?.optLong("ends_ms", 0L) ?: 0L
            )
        } finally {
            conn.disconnect()
        }
    }

    /** Title and handle to ONUS song id, remembered for the run. A miss is remembered too. */
    private val found = java.util.concurrent.ConcurrentHashMap<String, String>()

    /**
     * The ONUS song with this exact title (any case) by this @handle, the same lookup the website
     * makes. Only a single match counts, so a wrong song is never liked. Null on no match or error.
     */
    fun findOnusSong(title: String, handle: String): String? {
        val k = title.lowercase() + "\u0000" + handle.lowercase()
        found[k]?.let { return it.ifEmpty { null } }
        val base = BuildConfig.SUPABASE_URL.trim().trimEnd('/')
        if (!base.startsWith("https://")) return null
        fun enc(v: String) = URLEncoder.encode(v, "UTF-8").replace("+", "%20")
        val pattern = title.trim().replace(Regex("[\\\\%_]")) { "\\" + it.value }
        val url = base + "/rest/v1/songs?select=id,owner:profiles!songs_owner_id_fkey!inner(handle)" +
            "&title=ilike." + enc(pattern) + "&owner.handle=eq." + enc(handle) + "&limit=2"
        return try {
            val conn = URL(url).openConnection() as HttpURLConnection
            conn.connectTimeout = 3000
            conn.readTimeout = 3000
            val key = BuildConfig.SUPABASE_PUBLISHABLE_KEY
            conn.setRequestProperty("apikey", key)
            conn.setRequestProperty("Authorization", "Bearer $key")
            conn.setRequestProperty("Accept", "application/json")
            try {
                if (conn.responseCode !in 200..299) return null
                val arr = org.json.JSONArray(conn.inputStream.bufferedReader().use { it.readText() })
                val id = if (arr.length() == 1) arr.getJSONObject(0).optString("id").takeIf { SONG_UUID.matches(it) } else null
                found[k] = id ?: ""
                id
            } finally {
                conn.disconnect()
            }
        } catch (e: Exception) {
            null
        }
    }

    /**
     * The live stream as one media item, with the song now on air as its title and artist, and
     * the channel and block as the station line ("@handle · ONUS Radio, Late Night").
     */
    fun item(n: StreamNow?, channelName: String = FLAGSHIP_NAME, blockName: String? = null, channelId: String = FLAGSHIP_CHANNEL): MediaItem {
        val uri = Uri.parse(masterUrl())
        val extras = Bundle()
        // The heart and Add to playlist read song_id, same as the clock radio.
        n?.songId?.let { extras.putString("song_id", it) }
        val label = stationLabel(channelName, blockName)
        val plain = n?.handle?.takeIf { it.isNotEmpty() }?.let { "@$it" } ?: n?.artist ?: channelName
        extras.putString(RadioClock.EXTRA_ARTIST_PLAIN, plain)
        extras.putString(RadioClock.EXTRA_CHANNEL_ID, channelId)
        blockName?.let { extras.putString(RadioClock.EXTRA_BLOCK_NAME, it) }
        return MediaItem.Builder()
            .setMediaId(STREAM_ID)
            .setUri(uri)
            .setMimeType(MimeTypes.APPLICATION_M3U8)
            .setLiveConfiguration(MediaItem.LiveConfiguration.Builder().build())
            .setRequestMetadata(MediaItem.RequestMetadata.Builder().setMediaUri(uri).build())
            .setMediaMetadata(
                MediaMetadata.Builder()
                    .setTitle(n?.title ?: channelName)
                    .setArtist(if (plain == channelName) label else "$plain \u00b7 $label")
                    .setAlbumTitle(label)
                    .setSubtitle(label)
                    .setStation(channelName)
                    .setArtworkUri((n?.coverUrl ?: SongArt.card(n?.songId))?.let { SongArt.uri(it, n?.songId, true) } ?: BrowseTree.art("tile_radio"))
                    .setIsPlayable(true)
                    .setIsBrowsable(false)
                    .setMediaType(MediaMetadata.MEDIA_TYPE_RADIO_STATION)
                    .setExtras(extras)
                    .build()
            )
            .build()
    }
}
