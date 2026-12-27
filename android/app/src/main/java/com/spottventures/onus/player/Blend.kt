package com.spottventures.onus.player

import android.content.Context
import android.os.Handler
import android.os.Looper
import android.util.Log
import androidx.media3.common.AudioAttributes
import androidx.media3.common.MediaItem
import androidx.media3.common.PlaybackParameters
import androidx.media3.common.Player
import androidx.media3.exoplayer.ExoPlayer
import org.json.JSONObject
import java.net.HttpURLConnection
import java.net.URL
import java.util.concurrent.Executor
import kotlin.math.PI
import kotlin.math.abs
import kotlin.math.ceil
import kotlin.math.cos
import kotlin.math.max
import kotlin.math.min
import kotlin.math.roundToLong
import kotlin.math.sin

/**
 * What the site measured of a song (src/lib/levels/feel.mjs): its tempo, how sure that is, and where its first and
 * last sounds and beats are. Milliseconds.
 */
data class Feel(val bpm: Double, val sure: Int, val startMs: Long, val firstBeatMs: Long, val endMs: Long, val lastBeatMs: Long)

/** When one song leaves and the next comes in. The same sums as src/lib/features/new/blend.ts. */
data class BlendPlan(val outMs: Long, val inMs: Long, val lengthMs: Long, val rate: Double, val a: Feel?, val b: Feel?) {
    /** How far the next song is behind the beat of the one that leaves, in ms of the next one. 0 when there is no beat to follow. */
    fun behindMs(aAt: Long, bAt: Long): Long {
        if (a == null || b == null) return 0
        val d = (aAt - a.lastBeatMs) / (60_000 / a.bpm) - (bAt - b.firstBeatMs) / (60_000 / b.bpm)
        return ((d - d.roundToLong()) * (60_000 / b.bpm)).roundToLong()
    }

    companion object {
        private const val SURE = 25
        private const val MOST_BEND = 0.06

        fun bend(a: Double, b: Double): Double? = listOf(1.0, 2.0, 0.5).map { b * it / a }.firstOrNull { abs(it - 1) <= MOST_BEND }

        fun of(a: Feel?, b: Feel?, lengthMs: Long): BlendPlan? {
            if (lengthMs <= 45_000) return null
            val end = if (a != null) min(lengthMs, a.endMs + 400) else lengthMs
            val rate = if (a != null && b != null && a.sure >= SURE && b.sure >= SURE) bend(a.bpm, b.bpm) else null
            if (a == null || b == null || rate == null) return BlendPlan(max(0, end - 3500), max(0, (b?.startMs ?: 0) - 50), 3500, 1.0, null, null)
            val every = 60_000 / a.bpm
            val count = if (every * 16 <= 9000) 16 else 8
            val steps = ceil((a.lastBeatMs - (end - count * every)) / every)
            return BlendPlan(max(0, (a.lastBeatMs - steps * every).roundToLong()), max(0, b.firstBeatMs - 20), min(9000.0, count * every).roundToLong(), rate, a, b)
        }

        /** feel.json: { song id: [bpm x 100, sure, strength, brightness, start, first beat, end, last beat] } */
        fun read(json: String): Map<String, Feel> {
            val o = JSONObject(json)
            val out = HashMap<String, Feel>()
            for (id in o.keys()) {
                val v = o.optJSONArray(id) ?: continue
                if (v.length() < 8 || v.optInt(0) <= 0) continue
                out[id] = Feel(v.getInt(0) / 100.0, v.getInt(1), v.getLong(4), v.getLong(5), v.getLong(6), v.getLong(7))
            }
            return out
        }
    }
}

/**
 * Lets one song of a queue run into the next. The phone has one player for everything (the lock screen, the car), so
 * a second, short-lived one takes over the last seconds of the song that leaves, the real one moves on, still silent,
 * finds the beat, and then the two change places in loudness. Anything that goes wrong is a plain change of songs.
 */
class Blend(
    private val ctx: Context,
    private val player: ExoPlayer,
    private val volume: Loudness,
    private val sound: AudioAttributes,
    private val work: Executor,
    /** False while the radio plays or the sleep timer ends with this song. */
    private val allowed: () -> Boolean
) {
    private val main = Handler(Looper.getMainLooper())
    private var feels: Map<String, Feel>? = null
    private var asked = 0L
    private var tail: ExoPlayer? = null
    private var key = ""
    private var plan: BlendPlan? = null

    /** True for the moment this class itself moves the player on, so the change counts as the song's own end. */
    var moving = false
        private set
    private var running = false

    private val look = Runnable { check() }
    private val listener = object : Player.Listener {
        override fun onIsPlayingChanged(isPlaying: Boolean) { if (isPlaying) again(0) }
        override fun onPlayWhenReadyChanged(playWhenReady: Boolean, reason: Int) { if (!playWhenReady) stop() }
        override fun onMediaItemTransition(mediaItem: MediaItem?, reason: Int) { if (!moving) stop(); again(500) }
        override fun onPositionDiscontinuity(old: Player.PositionInfo, new: Player.PositionInfo, reason: Int) {
            // The listener moved in the song.
            if (!moving && !running && reason == Player.DISCONTINUITY_REASON_SEEK) { stop(); again(200) }
        }
    }

    init { player.addListener(listener) }

    private fun again(ms: Long) {
        main.removeCallbacks(look)
        main.postDelayed(look, ms)
    }

    private fun songId(item: MediaItem?): String? {
        val id = item?.mediaMetadata?.extras?.getString("song_id")?.takeIf { it.isNotEmpty() } ?: return null
        return if (item.mediaId.startsWith("radio:") || item.mediaId.startsWith(HostVoice.HOST_PREFIX)) null else id
    }

    private fun check() {
        if (running || !player.isPlaying) return
        val now = player.currentMediaItem ?: return
        val from = songId(now)
        val length = player.duration
        if (!on(ctx) || !allowed() || from == null || length <= 0 || player.repeatMode == Player.REPEAT_MODE_ONE || !player.hasNextMediaItem()) return again(5000)
        val at = player.currentPosition
        val left = length - at
        if (left > 45_000) return again(min(left - 45_000, 20_000))
        load(now)
        val next = player.getMediaItemAt(player.nextMediaItemIndex)
        val to = songId(next)
        if (to == null || to == from) return again(3000)
        val k = "$from>$to"
        if (key != k) {
            drop()
            key = k
            plan = BlendPlan.of(feels?.get(from), feels?.get(to), length)
        }
        val p = plan ?: return
        val until = p.outMs - at
        if (until < -1000) return
        if (until < 15_000 && tail == null) {
            val uri = now.localConfiguration?.uri ?: return
            tail = ExoPlayer.Builder(ctx).setAudioAttributes(sound, false).build().apply {
                setMediaItem(MediaItem.fromUri(uri), p.outMs)
                prepare()
            }
        }
        if (until > 60) return again(if (until > 1000) min(until - 900, 1000) else until)
        go(p)
    }

    private fun go(p: BlendPlan) {
        val t = tail
        if (t == null || t.playbackState != Player.STATE_READY) return drop()
        running = true
        t.volume = volume.level()
        t.playbackParameters = PlaybackParameters(p.rate.toFloat())
        t.play()
        volume.blend = 0f
        moving = true
        player.seekTo(player.nextMediaItemIndex, p.inMs)
        // The change is told to everyone in the same turn of this thread's loop.
        main.post { moving = false }
        val started = System.nanoTime()
        fun sinceMs() = (System.nanoTime() - started) / 1_000_000
        var tries = 0
        var late = 0L
        fun fade(from: Long, length: Long) {
            if (!running) return
            val x = ((sinceMs() - from).toDouble() / length).coerceIn(0.0, 1.0)
            t.volume = (volume.level() * cos(x * PI / 2)).toFloat()
            volume.blend = sin(x * PI / 2).toFloat()
            if (x >= 1) finish() else main.postDelayed({ fade(from, length) }, 40)
        }
        fun align() {
            if (!running) return
            if (!player.isPlaying && sinceMs() < 4000) { main.postDelayed({ align() }, 40); return }
            val off = p.behindMs(t.currentPosition, player.currentPosition)
            if (abs(off) > 25 && tries < 5 && p.b != null) {
                // A jump takes the phone some time, and the other song moves on meanwhile: what is left after one jump is that time.
                if (tries++ > 0) late += off
                // Forward by up to a beat: going back would play a moment twice.
                val jump = off + late
                player.seekTo(player.currentPosition + (if (jump < 10) jump + (60_000 / p.b.bpm).toLong() else jump))
                main.postDelayed({ align() }, 220)
                return
            }
            Log.i(TAG, "blend: beats $off ms apart after $tries jumps, ${sinceMs()} ms in")
            fade(sinceMs(), max(2000, p.lengthMs - sinceMs()))
        }
        main.postDelayed({ align() }, 120)
        Log.i(TAG, "blend: ${p.lengthMs} ms, rate ${p.rate}, beats ${p.a != null}")
    }

    private fun finish() {
        running = false
        volume.blend = 1f
        Log.i(TAG, "blend: done, ${player.currentMediaItem?.mediaId} at ${player.currentPosition} ms, playing ${player.isPlaying}")
        drop()
        again(5000)
    }

    private fun drop() {
        tail?.release()
        tail = null
        key = ""
        plan = null
    }

    /** The listener paused, moved or chose something else. */
    private fun stop() {
        running = false
        if (volume.blend != 1f) volume.blend = 1f
        drop()
    }

    fun release() {
        main.removeCallbacksAndMessages(null)
        player.removeListener(listener)
        stop()
    }

    /** Asks the site the song comes from, once an hour at most. */
    private fun load(item: MediaItem) {
        val now = System.currentTimeMillis()
        if (now - asked < (if (feels == null) 60_000 else 3_600_000)) return
        val uri = item.localConfiguration?.uri ?: return
        if (uri.scheme != "https" || uri.path?.startsWith("/radio/audio/") != true) return
        asked = now
        work.execute {
            try {
                val c = URL("https://${uri.authority}/radio/levels/feel").openConnection() as HttpURLConnection
                c.connectTimeout = 6000
                c.readTimeout = 6000
                val got = try { if (c.responseCode == 200) BlendPlan.read(c.inputStream.bufferedReader().use { it.readText() }) else null } finally { c.disconnect() }
                if (got != null) main.post {
                    feels = got
                    if (!running && tail == null) { key = ""; again(0) }
                }
            } catch (e: Exception) { Log.i(TAG, "blend: no measures (${e.message})") }
        }
    }

    companion object {
        private const val TAG = "OnusBlend"
        private const val PREFS = "onus_radio"
        private const val KEY = "blends"
        fun on(ctx: Context): Boolean = ctx.getSharedPreferences(PREFS, Context.MODE_PRIVATE).getBoolean(KEY, true)
        fun set(ctx: Context, on: Boolean) = ctx.getSharedPreferences(PREFS, Context.MODE_PRIVATE).edit().putBoolean(KEY, on).apply()
    }
}
