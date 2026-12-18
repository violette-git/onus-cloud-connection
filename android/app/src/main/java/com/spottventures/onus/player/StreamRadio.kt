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

/** What the server stream says is on air now (GET <stream>/now). */
data class StreamNow(
    val fresh: Boolean,
    val songId: String?,
    val title: String,
    val handle: String,
    val startsMs: Long,
    val updatedMs: Long,
    /** The song's Suno cover, when the stream's /now gives one (else the radio tile). */
    val coverUrl: String? = null
)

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
            return StreamNow(
                fresh = o.optBoolean("fresh", false),
                songId = o.optString("song_id").takeIf { it.isNotEmpty() && it != "null" },
                title = o.optString("title").takeIf { it.isNotEmpty() && it != "null" } ?: "ONUS Radio",
                handle = o.optString("handle").takeIf { it != "null" } ?: "",
                startsMs = o.optLong("starts_ms", 0L),
                updatedMs = o.optLong("updated_ms", 0L),
                coverUrl = CoverArt.sunoCover(o.optString("cover_url"))
            )
        } finally {
            conn.disconnect()
        }
    }

    /** The live stream as one media item, with the song now on air as its title and artist. */
    fun item(n: StreamNow?): MediaItem {
        val uri = Uri.parse(masterUrl())
        val extras = Bundle()
        // The heart and Add to playlist read song_id, same as the clock radio.
        n?.songId?.let { extras.putString("song_id", it) }
        return MediaItem.Builder()
            .setMediaId(STREAM_ID)
            .setUri(uri)
            .setMimeType(MimeTypes.APPLICATION_M3U8)
            .setLiveConfiguration(MediaItem.LiveConfiguration.Builder().build())
            .setRequestMetadata(MediaItem.RequestMetadata.Builder().setMediaUri(uri).build())
            .setMediaMetadata(
                MediaMetadata.Builder()
                    .setTitle(n?.title ?: "ONUS Radio")
                    .setArtist(n?.handle?.takeIf { it.isNotEmpty() }?.let { "@$it" } ?: "ONUS Radio")
                    .setStation("ONUS Radio")
                    .setArtworkUri(n?.coverUrl?.let { CoverArt.uri(it) } ?: BrowseTree.art("tile_radio"))
                    .setIsPlayable(true)
                    .setIsBrowsable(false)
                    .setMediaType(MediaMetadata.MEDIA_TYPE_RADIO_STATION)
                    .setExtras(extras)
                    .build()
            )
            .build()
    }
}
