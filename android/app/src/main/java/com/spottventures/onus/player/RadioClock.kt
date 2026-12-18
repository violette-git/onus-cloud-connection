package com.spottventures.onus.player

import android.net.Uri
import android.os.Bundle
import android.os.Handler
import android.os.Looper
import android.util.Log
import androidx.media3.common.MediaItem
import androidx.media3.common.MediaMetadata
import androidx.media3.common.Player
import androidx.media3.session.MediaSession
import com.google.common.util.concurrent.ListenableFuture
import com.google.common.util.concurrent.SettableFuture
import com.spottventures.onus.BuildConfig
import org.json.JSONObject
import java.net.HttpURLConnection
import java.net.URL
import java.util.concurrent.Executors
import kotlin.math.abs

/** One song slot on the shared ONUS radio schedule. */
data class RadioSlot(
    val playId: String,
    val startsMs: Long,
    val endsMs: Long,
    val title: String,
    val handle: String,
    val audioUrl: String,
    val explicit: Boolean,
    val hostLine: String?
)

/**
 * Keeps the phone on the same radio clock as everyone else.
 * Reads radio_now() from Supabase, works out how far the phone's clock is from the server's
 * (using half the round trip), starts the current song at the right spot and moves to each next
 * song at its scheduled start. Checks again on every song change and every 60 seconds.
 */
class RadioClock(private val player: Player) {

    /** Called when a host break is due. Vesper (device text to speech) plugs in here next. */
    var onHostBreak: ((line: String, durationMs: Long) -> Unit)? = null

    /** Called with the next song's host line while the current song plays, so it can be rendered ahead. */
    var onUpcomingHost: ((line: String) -> Unit)? = null

    /** Voice settings for fades and ducking (null: no fades). */
    var voice: HostVoice? = null

    private var songStartedAt = 0L

    var active = false
        private set

    private val io = Executors.newSingleThreadExecutor()
    private val main = Handler(Looper.getMainLooper())
    @Volatile private var offsetMs = 0L
    private var slots: List<RadioSlot> = emptyList()

    fun nowMs(): Long = System.currentTimeMillis() + offsetMs

    private val tick = object : Runnable {
        override fun run() {
            if (!active) return
            resync()
            main.postDelayed(this, 60_000)
        }
    }

    private val startAtSlot = Runnable { if (active) player.play() }

    /**
     * Volume ramps, every 100 ms on the main thread: the song fades out over its last moments
     * before the next break, the next song fades in, and the music is lowered while the host
     * voice talks over it (a voice preview).
     */
    private val ramp = object : Runnable {
        override fun run() {
            if (!active) { player.volume = 1f; return }
            val v = voice
            var vol = 1f
            val id = player.currentMediaItem?.mediaId ?: ""
            if (v != null && !id.startsWith(HostVoice.HOST_PREFIX)) {
                val s = v.settings()
                val dur = player.duration
                val pos = player.currentPosition
                if (dur > 0 && s.fadeOutMs > 0 && dur - pos < s.fadeOutMs) {
                    vol = ((dur - pos).toFloat() / s.fadeOutMs).coerceIn(0f, 1f)
                }
                if (player.isPlaying && songStartedAt > 0 && s.fadeInMs > 0) {
                    val since = System.currentTimeMillis() - songStartedAt
                    if (since < s.fadeInMs) vol = minOf(vol, (since.toFloat() / s.fadeInMs).coerceIn(0f, 1f))
                }
                if (v.previewing) vol = minOf(vol, s.duckLevel)
            }
            if (abs(player.volume - vol) > 0.01f) player.volume = vol
            main.postDelayed(this, 100)
        }
    }

    private fun upcoming() {
        val i = slots.indexOfFirst { it.playId == player.currentMediaItem?.mediaId }
        val next = if (i >= 0) slots.getOrNull(i + 1) else slots.firstOrNull { it.startsMs > nowMs() }
        next?.hostLine?.let { onUpcomingHost?.invoke(it) }
    }

    private val listener = object : Player.Listener {
        override fun onIsPlayingChanged(isPlaying: Boolean) {
            if (!isPlaying || !active) return
            val slot = slots.firstOrNull { it.playId == player.currentMediaItem?.mediaId } ?: return
            songStartedAt = System.currentTimeMillis()
            val wait = slot.startsMs - nowMs()
            if (wait > 300) {
                // Too early (a host break is still on): wait for the song's scheduled start.
                player.pause()
                main.removeCallbacks(startAtSlot)
                main.postDelayed(startAtSlot, wait)
            }
        }

        override fun onMediaItemTransition(mediaItem: MediaItem?, reason: Int) {
            if (!active) return
            val slot = slots.firstOrNull { it.playId == mediaItem?.mediaId } ?: return
            // A host line that was played before this song leaves the queue.
            main.post {
                for (i in player.currentMediaItemIndex - 1 downTo 0) {
                    if (player.getMediaItemAt(i).mediaId.startsWith(HostVoice.HOST_PREFIX)) player.removeMediaItem(i)
                }
            }
            val wait = slot.startsMs - nowMs()
            if (wait > 300) {
                // Host break between songs: hold the next song until its scheduled start.
                player.pause()
                player.seekTo(0)
                slot.hostLine?.let { onHostBreak?.invoke(it, wait) }
                main.removeCallbacks(startAtSlot)
                main.postDelayed(startAtSlot, wait)
            }
            resync()
            upcoming()
        }
    }

    init {
        player.addListener(listener)
    }

    /** Fetches the schedule and returns the queue with the right start song and position. */
    fun load(): ListenableFuture<MediaSession.MediaItemsWithStartPosition> {
        val out = SettableFuture.create<MediaSession.MediaItemsWithStartPosition>()
        io.execute {
            try {
                val got = fetch()
                main.post {
                    slots = got
                    val now = nowMs()
                    val idx = got.indexOfFirst { it.endsMs > now }
                    if (idx < 0) {
                        out.setException(IllegalStateException("radio is off air"))
                        return@post
                    }
                    val s = got[idx]
                    val pos = (now - s.startsMs).coerceAtLeast(0)
                    active = true
                    main.removeCallbacks(tick)
                    main.postDelayed(tick, 60_000)
                    main.removeCallbacks(ramp)
                    main.post(ramp)
                    songStartedAt = System.currentTimeMillis()
                    if (now < s.startsMs) {
                        main.removeCallbacks(startAtSlot)
                        main.postDelayed(startAtSlot, s.startsMs - now)
                    }
                    Log.i(TAG, "radio start: ${s.title} at ${pos} ms, offset ${offsetMs} ms")
                    Log.i(TAG, "host voice ready: ${voice?.available() ?: false}")
                    out.set(MediaSession.MediaItemsWithStartPosition(got.map { toItem(it) }, idx, pos))
                    got.getOrNull(idx + 1)?.hostLine?.let { onUpcomingHost?.invoke(it) }
                }
            } catch (e: Exception) {
                Log.e(TAG, "radio load failed", e)
                out.setException(e)
            }
        }
        return out
    }

    fun stop() {
        active = false
        main.removeCallbacks(tick)
        main.removeCallbacks(startAtSlot)
        main.removeCallbacks(ramp)
        player.volume = 1f
    }

    fun release() {
        stop()
        player.removeListener(listener)
        io.shutdown()
    }

    /** Compares the player to the clock: seeks if it drifted more than 1.5 s, adds new songs to the end. */
    private fun resync() {
        io.execute {
            val got = try { fetch() } catch (e: Exception) { Log.w(TAG, "resync fetch failed", e); return@execute }
            main.post {
                if (!active) return@post
                val known = slots.map { it.playId }.toSet()
                val fresh = got.filter { it.playId !in known }
                slots = (slots + fresh).filter { it.endsMs > nowMs() - 60_000 }
                if (fresh.isNotEmpty()) player.addMediaItems(fresh.map { toItem(it) })
                val now = nowMs()
                val cur = got.firstOrNull { it.startsMs <= now && it.endsMs > now } ?: return@post
                val curIndex = (0 until player.mediaItemCount).firstOrNull { player.getMediaItemAt(it).mediaId == cur.playId }
                    ?: return@post
                val want = now - cur.startsMs
                if (player.currentMediaItemIndex != curIndex) {
                    player.seekTo(curIndex, want)
                    player.play()
                } else if (abs(player.currentPosition - want) > 1500) {
                    Log.i(TAG, "drift ${player.currentPosition - want} ms, seeking")
                    player.seekTo(want)
                }
            }
        }
    }

    /** Calls radio_now() and updates the clock offset. Runs off the main thread. */
    private fun fetch(): List<RadioSlot> {
        val url = URL(BuildConfig.SUPABASE_URL.trimEnd('/') + "/rest/v1/rpc/radio_now")
        val key = BuildConfig.SUPABASE_PUBLISHABLE_KEY
        val conn = url.openConnection() as HttpURLConnection
        conn.requestMethod = "POST"
        conn.connectTimeout = 8000
        conn.readTimeout = 8000
        conn.doOutput = true
        conn.setRequestProperty("apikey", key)
        conn.setRequestProperty("Authorization", "Bearer $key")
        conn.setRequestProperty("Content-Type", "application/json")
        val sent = System.currentTimeMillis()
        conn.outputStream.use { it.write("{}".toByteArray()) }
        val code = conn.responseCode
        val body = (if (code in 200..299) conn.inputStream else conn.errorStream).bufferedReader().use { it.readText() }
        val back = System.currentTimeMillis()
        conn.disconnect()
        if (code !in 200..299) throw IllegalStateException("radio_now returned $code")
        val json = JSONObject(body)
        val serverNow = json.optLong("server_now_ms", 0L)
        if (serverNow > 0) offsetMs = serverNow - (sent + (back - sent) / 2)
        val items = json.optJSONArray("items") ?: return emptyList()
        val out = ArrayList<RadioSlot>()
        for (i in 0 until items.length()) {
            val o = items.optJSONObject(i) ?: continue
            if (o.optString("kind") != "song") continue // host items: their line rides on the next song and Vesper speaks it
            val t = o.optJSONObject("track") ?: continue
            val car = t.optString("car_audio_key").takeIf { it.isNotEmpty() && it != "null" }
            val key2 = car ?: t.optString("audio_key").takeIf { it.isNotEmpty() && it != "null" } ?: continue
            out.add(
                RadioSlot(
                    playId = "radio:" + o.optString("id"),
                    startsMs = o.optLong("starts_ms"),
                    endsMs = o.optLong("ends_ms"),
                    title = t.optString("title").ifEmpty { "Untitled" },
                    handle = t.optString("handle"),
                    audioUrl = BuildConfig.RADIO_AUDIO_BASE + key2.removePrefix("radio/").split('/').joinToString("/") { Uri.encode(it) },
                    explicit = t.optBoolean("explicit", false),
                    hostLine = o.optString("line").takeIf { it.isNotEmpty() && it != "null" }
                )
            )
        }
        return out
    }

    private fun toItem(s: RadioSlot): MediaItem {
        val extras = Bundle()
        if (s.explicit) extras.putLong("android.media.IS_EXPLICIT", 1L)
        val uri = Uri.parse(s.audioUrl)
        return MediaItem.Builder()
            .setMediaId(s.playId)
            .setUri(uri)
            .setRequestMetadata(MediaItem.RequestMetadata.Builder().setMediaUri(uri).build())
            .setMediaMetadata(
                MediaMetadata.Builder()
                    .setTitle(s.title)
                    .setArtist(if (s.handle.isNotEmpty()) "@${s.handle}" else "ONUS Radio")
                    .setStation("ONUS Radio")
                    .setIsPlayable(true)
                    .setIsBrowsable(false)
                    .setMediaType(MediaMetadata.MEDIA_TYPE_MUSIC)
                    .setExtras(extras)
                    .build()
            )
            .build()
    }

    companion object {
        private const val TAG = "OnusRadio"
    }
}
