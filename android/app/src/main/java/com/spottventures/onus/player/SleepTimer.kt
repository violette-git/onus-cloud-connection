package com.spottventures.onus.player

import android.os.Handler
import android.os.SystemClock
import android.util.Log
import androidx.media3.exoplayer.ExoPlayer

/** The sleep timer's numbers, apart from the player so they can be tested without a phone. */
object SleepRules {
    /** The sound goes down over the last part, then the player pauses. */
    const val FADE_MS = 20_000L
    /** On the live stream nobody knows when a song ends: a short way down starts when the next one is heard. */
    const val SHORT_FADE_MS = 4_000L
    /** Closer to its end than this, a song that gives way to another has ended. Before that somebody changed it. */
    const val ENDED_MS = 3_000L
    /** "End of this song" is forgotten after this long with nothing playing. */
    const val FORGET_MS = 10 * 60_000L

    fun level(leftMs: Long, fadeMs: Long = FADE_MS): Float = (leftMs.toFloat() / fadeMs).coerceIn(0f, 1f)

    /** When to look again: five times a second on the way down, else rarely. */
    fun nextLook(leftMs: Long): Long = if (leftMs <= FADE_MS) leftMs.coerceIn(20L, 200L) else minOf(30_000L, leftMs - FADE_MS)

    /** The timer ran out in the player's sleep, long after the music was paused: a new play must not be stopped by it. */
    fun stale(endsAt: Long, lastWanted: Long, now: Long): Boolean = endsAt in 1..now && now - lastWanted > 60_000L
}

/**
 * Pauses whatever plays (a song, the radio on either of its ways, in the car too) at a set time or at the end of the song.
 * It lives in the playback service, on the player's thread. While music plays the player keeps the phone awake, so the
 * timer is on time with the screen off. It never closes anything: play goes on from there.
 */
class SleepTimer(private val player: ExoPlayer, private val loud: Loudness, private val pause: () -> Unit) {

    private val main = Handler(player.applicationLooper)
    private val look = Runnable { check() }

    /** The end on the phone's running clock, so a change of the time of day moves nothing. 0: off, or not known yet. */
    private var endsAt = 0L
    var endOfSong = false
        private set
    /** The next song on the live stream is heard: going down now. */
    private var shortFade = false
    private var songId: String? = null
    private var songLeft: Long? = null
    /** The last time the listener wanted music. */
    private var wantedAt = 0L

    val on: Boolean get() = endsAt > 0 || endOfSong

    /** The end as clock time in ms, or null when it is off or not known yet. */
    fun at(): Long? = if (endsAt > 0) System.currentTimeMillis() + (endsAt - now()) else null

    private fun now() = SystemClock.elapsedRealtime()

    fun set(minutes: Double) {
        reset()
        endsAt = now() + (minutes.coerceIn(0.0, 24.0 * 60) * 60_000).toLong().coerceAtLeast(1L)
        wantedAt = now()
        Log.i(TAG, "sleep timer: $minutes min")
        check()
        changed?.invoke()
    }

    fun setEndOfSong() {
        reset()
        endOfSong = true
        wantedAt = now()
        Log.i(TAG, "sleep timer: end of this song")
        check()
        changed?.invoke()
    }

    fun clear() {
        if (!on) return
        reset()
        loud.slow = 1f
        Log.i(TAG, "sleep timer off")
        changed?.invoke()
    }

    fun release() {
        main.removeCallbacks(look)
    }

    private fun reset() {
        main.removeCallbacks(look)
        endsAt = 0L
        endOfSong = false
        shortFade = false
        songId = null
        songLeft = null
        if (player.pauseAtEndOfMediaItems) player.pauseAtEndOfMediaItems = false
    }

    private fun finish() {
        reset()
        // Paused first and turned up after, so nothing is heard at full volume on the way out.
        if (UserPlay.wants) pause()
        loud.slow = 1f
        Log.i(TAG, "sleep timer: paused")
        changed?.invoke()
    }

    /** Play was pressed, or the radio went on after a host. */
    fun onPlay() {
        if (SleepRules.stale(endsAt, wantedAt, now())) clear() else check()
    }

    /** The player stopped at the end of the song by itself, or came to the end of the queue. */
    fun onSongEnded() {
        if (endOfSong) finish()
    }

    /** Another song is on. byItself: the last one ended, nobody skipped. */
    fun onSong(byItself: Boolean) {
        if (!endOfSong || shortFade) return
        val id = playingSong() ?: return // a host between two songs
        val last = songLeft
        if (songId != null && id != songId && (byItself || (last != null && last < SleepRules.ENDED_MS))) finish() else check()
    }

    /** The live stream: the listener hears the next song begin. */
    fun onStreamSong() {
        if (!endOfSong || shortFade) return
        shortFade = true
        endsAt = now() + SleepRules.SHORT_FADE_MS
        check()
    }

    private fun playingSong(): String? = player.currentMediaItem?.mediaId?.takeUnless { it.startsWith(HostVoice.HOST_PREFIX) }

    /** Looks at the clock. Cheap, and safe to call at any time. */
    fun check() {
        main.removeCallbacks(look)
        if (!on) return
        val now = now()
        val wanted = UserPlay.wants
        if (wanted) wantedAt = now
        else if (endOfSong && now - wantedAt > SleepRules.FORGET_MS) { clear(); return }
        if (endOfSong && !shortFade) {
            val id = playingSong()
            val left = if (id == null || player.isCurrentMediaItemLive || player.duration <= 0) null else (player.duration - player.currentPosition).coerceAtLeast(0L)
            if (id != null) songId = id
            songLeft = left
            endsAt = if (left != null && wanted) now + left.coerceAtLeast(1L) else 0L
            // The player itself stops exactly at the end, before a note of the next song. Not after a host's line.
            val stopThere = left != null
            if (player.pauseAtEndOfMediaItems != stopThere) player.pauseAtEndOfMediaItems = stopThere
        }
        val left = if (endsAt > 0) endsAt - now else null
        if (left != null && left <= 0 && (!endOfSong || shortFade)) { finish(); return }
        loud.slow = if (left == null || !wanted) 1f else SleepRules.level(left, if (shortFade) SleepRules.SHORT_FADE_MS else SleepRules.FADE_MS)
        val wait = SleepRules.nextLook(left ?: Long.MAX_VALUE)
        // Someone may move in the song, so its end is worked out again every second.
        main.postDelayed(look, if (endOfSong) minOf(wait, 1_000L).coerceAtLeast(200L) else wait)
    }

    companion object {
        private const val TAG = "OnusPlayer"
        /** The timer of the running playback service (main thread only), for the page's plugin and the debug hook. */
        var running: SleepTimer? = null
        /** The page wants to hear when it starts, ends or is turned off. */
        var changed: (() -> Unit)? = null
    }
}
