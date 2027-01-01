package com.spottventures.onus.player

import android.net.Uri
import android.os.Bundle
import android.os.Handler
import android.os.Looper
import android.util.Log
import androidx.media3.common.C
import androidx.media3.common.MediaItem
import androidx.media3.common.MediaMetadata
import androidx.media3.common.PlaybackException
import androidx.media3.datasource.HttpDataSource
import androidx.media3.common.Player
import androidx.media3.session.MediaSession
import com.google.common.util.concurrent.ListenableFuture
import com.google.common.util.concurrent.SettableFuture
import com.spottventures.onus.BuildConfig
import org.json.JSONObject
import java.util.concurrent.Executors
import java.util.concurrent.FutureTask
import java.util.concurrent.TimeUnit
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
    val hostLine: String?,
    /** Who talks in the break before this song. */
    val hostName: String? = null,
    /** The radio track, which names the host line's file on the site. */
    val trackId: String? = null,
    /** The ONUS song this slot plays, so the heart and Add to playlist work on the radio. */
    val songId: String? = null,
    /** Cover art of the song on air: its cover, else its ONUS design (else the radio tile). */
    val artUrl: String? = null,
    /** The channel this slot is on, and the time block it starts in (null: no block). */
    val channelId: String = FLAGSHIP_CHANNEL,
    val channelName: String = FLAGSHIP_NAME,
    val block: BlockWindow? = null,
    /** How long the host's break before this song is planned. */
    val breakMs: Long = 0L
)

/** One read of a channel's schedule: its songs and what channel and block the server says is on. */
data class ClockFetch(val slots: List<RadioSlot>, val info: ChannelNowInfo)

/**
 * Keeps the phone on the same radio clock as everyone else, on the selected channel.
 * Reads radio_channel_now(p_channel) from Supabase (radio_now() for the flagship when that RPC is
 * missing or refuses), works out how far the phone's clock is from the server's
 * (using half the round trip), starts the current song at the right spot and moves to each next
 * song at its scheduled start. Checks again on every song change and every 60 seconds, and never moves a
 * song for a few seconds (RadioRules). Someone who tunes in during a host's break gets the next song at once, and the next
 * song comes in under a host's last words: both put this phone a few seconds off the station's clock (aheadMs), and the
 * breaks after it even that out.
 */
class RadioClock(private val player: Player, private val loud: Loudness = Loudness(player)) {

    /** Called when the host break before a song is due. */
    var onHostBreak: ((slot: RadioSlot) -> Unit)? = null

    /** Called with the next song while the current one plays, so its host line can be fetched ahead. */
    var onUpcomingHost: ((slot: RadioSlot) -> Unit)? = null

    /** The live stream's next song has reached the ear (its title changes, the item stays). */
    var onStreamSong: (() -> Unit)? = null

    /** Host settings, for the fades (null: no fades). */
    var voice: HostVoice? = null

    /** The channel this clock plays. Read from channelSource at every load (the saved pick). */
    @Volatile var channelId: String = FLAGSHIP_CHANNEL
        private set

    /** Where load() reads the selected channel (the service points it at RadioChannelStore). */
    var channelSource: (() -> String)? = null

    /**
     * Makes sure a channel lineup is known (the live channel decides stream or clock). Called off
     * the main thread at every load; the service reads it at once only the first time and
     * refreshes it in the background after that, so tuning in never waits on it.
     */
    var lineupSource: (() -> Unit)? = null

    /** Bumped by every load(): an older load that finishes late is dropped, not applied. */
    @Volatile private var loadGen = 0

    /** The radio's own loudness: up after a break, held at nothing until a song is due. */
    private var level = 1f
    private var afterHost = false
    private var rampAt = 0L

    /** The song that waits for the host's break before it to end. Null: no break is on. */
    private var waitingFor: String? = null

    /** The song that may be heard. A later word on the server's clock does not take it back. */
    private var entered: String? = null

    /** How far this phone runs ahead of the station (below 0: behind). Part of every time below. */
    @Volatile var aheadMs = 0L
        private set
    @Volatile private var guess: ClockGuess? = null

    var active = false
        private set

    /** Which radio is playing: the server stream, or songs on the shared clock (the fallback). */
    enum class Mode { CLOCK, STREAM }
    var mode = Mode.CLOCK
        private set

    /** Clock mode found the stream healthy again: switch at the next song boundary. */
    private var pendingStream = false
    private var streamSongId: String? = null
    private var streamPollFails = 0

    private val io = Executors.newSingleThreadExecutor()

    /** Set once the service lets go of this clock; nothing may start again after that. */
    @Volatile private var released = false

    /**
     * Runs work off the main thread. After release() the worker thread is gone, so late callbacks
     * (a stream poll, a load that finished after the car disconnected) are dropped, not crashed on.
     */
    private fun bg(work: () -> Unit) {
        if (released || io.isShutdown) return
        try { io.execute(work) } catch (e: java.util.concurrent.RejectedExecutionException) {
            Log.w(TAG, "background work dropped after release")
        }
    }
    private val main = Handler(Looper.getMainLooper())
    private val offsetMs: Long get() = guess?.offsetMs ?: 0L
    private var slots: List<RadioSlot> = emptyList()

    fun nowMs(): Long = System.currentTimeMillis() + offsetMs + aheadMs

    private val tick = object : Runnable {
        override fun run() {
            if (!active || mode != Mode.CLOCK) return
            resync()
            checkStreamBack()
            main.postDelayed(this, 60_000)
        }
    }

    /** The break is over: the song that waited for it comes in. */
    private val startAtSlot = Runnable {
        val id = waitingFor
        waitingFor = null
        if (active && UserPlay.wants) {
            entered = id
            if (player.playerError != null || player.playbackState == Player.STATE_IDLE) player.prepare()
            val i = (0 until player.mediaItemCount).firstOrNull { player.getMediaItemAt(it).mediaId == id }
            // The player may still be on the host's own item.
            if (i != null && i != player.currentMediaItemIndex) player.seekTo(i, 0)
            player.play()
        }
    }

    private fun waitFor(slot: RadioSlot, ms: Long) {
        waitingFor = slot.playId
        main.removeCallbacks(startAtSlot)
        main.postDelayed(startAtSlot, ms)
    }

    /** The host is ready with a line of this length. Sets when the song after it comes in; false: too late, say nothing. */
    fun hostSpeaks(slot: RadioSlot, lineMs: Long): Boolean {
        if (!active || mode != Mode.CLOCK || waitingFor != slot.playId) return false
        val left = slot.startsMs - nowMs()
        val songIn = RadioRules.songIn(left, slot.breakMs, lineMs) ?: return false
        aheadMs += left - songIn
        waitFor(slot, songIn)
        Log.i(TAG, "host: $lineMs ms, song in $songIn ms, ${aheadMs} ms ahead of the station")
        return true
    }

    /** How long the host waits after a song. */
    fun breathFor(slot: RadioSlot): Long = RadioRules.breath(aheadMs, slot.breakMs)

    /** No host in this break: a listener who is ahead gets some of it back. */
    fun quietBreak(slot: RadioSlot) {
        if (aheadMs <= 0 || waitingFor != slot.playId) return
        aheadMs -= minOf(aheadMs, RadioRules.EVEN_MS)
        waitFor(slot, (slot.startsMs - nowMs()).coerceAtLeast(0))
    }

    /** Failed radio_now calls in a row, for the retry backoff (2, 5, 15, 30 s, then every 30 s). */
    private var failCount = 0
    private val retry = Runnable { if (active) resync() }

    /** Radio slots whose audio answered 404 or 410: skipped until the schedule moves on. */
    private val badIds = HashSet<String>()

    private fun scheduleRetry() {
        val d = BACKOFF_MS[minOf(failCount, BACKOFF_MS.size - 1)]
        failCount++
        main.removeCallbacks(retry)
        main.postDelayed(retry, d)
        Log.w(TAG, "no connection to the radio schedule, retry in $d ms (buffered audio keeps playing)")
    }

    /** The phone is back online: check the schedule now and jump to the live spot. */
    fun onNetworkBack() {
        if (!active) return
        if (mode == Mode.STREAM) {
            if (player.playerError != null || player.playbackState == Player.STATE_IDLE) {
                player.prepare(); player.seekToDefaultPosition(); if (UserPlay.wants) player.play()
            }
            return
        }
        failCount = 0
        main.removeCallbacks(retry)
        resync()
    }

    /** The player hit an error on the radio: never stay stuck, resync to the live spot. */
    fun onPlayerError(error: PlaybackException) {
        if (!active) return
        if (mode == Mode.STREAM) {
            if (error.errorCode == PlaybackException.ERROR_CODE_BEHIND_LIVE_WINDOW) {
                Log.w(TAG, "stream fell behind the live window, back to the live edge")
                player.seekToDefaultPosition(); player.prepare(); if (UserPlay.wants) player.play()
            } else {
                switchToClock("stream player error ${error.errorCodeName}")
            }
            return
        }
        val id = player.currentMediaItem?.mediaId
        val code = httpCode(error)
        if (id != null && (code == 404 || code == 410)) {
            badIds.add(id)
            Log.w(TAG, "radio audio answered $code for $id, skipping it")
        } else {
            Log.w(TAG, "radio player error ${error.errorCodeName} on $id, resyncing")
        }
        resync()
    }

    /**
     * Volume ramps, every 100 ms on the main thread: the song fades out over its last moments
     * before the next break, and the next song fades in.
     */
    private val ramp = object : Runnable {
        override fun run() {
            if (!active || mode != Mode.CLOCK) { loud.song = 1f; return }
            val v = voice
            // Paused, or a call came in: the host stops too.
            v?.follow(loud.slow, UserPlay.wants && player.playbackSuppressionReason == Player.PLAYBACK_SUPPRESSION_REASON_NONE)
            val talking = v?.talking == true
            val at = android.os.SystemClock.elapsedRealtime()
            val dt = (at - rampAt).coerceIn(0L, 500L)
            rampAt = at
            val item = player.currentMediaItem
            var vol = 0f
            if (!silent(item)) {
                if (player.isPlaying) {
                    if (talking) { afterHost = true; level = minOf(maxOf(level, RadioRules.UNDER_LEVEL), level + RadioRules.UNDER_LEVEL * dt / RadioRules.UNDER_MS) }
                    else {
                        val up = if (afterHost) RadioRules.UP_MS else v?.settings()?.fadeInMs ?: 0L
                        level = if (up <= 0) 1f else minOf(1f, level + dt.toFloat() / up)
                    }
                }
                vol = level
                val out = v?.settings()?.fadeOutMs ?: 0L
                val left = player.duration - player.currentPosition
                if (player.duration > 0 && out > 0 && left < out) vol = minOf(vol, (left.toFloat() / out).coerceIn(0f, 1f))
            }
            loud.song = vol
            main.postDelayed(this, if (level < 1f || talking) 50 else 100)
        }
    }

    /** Nothing may be heard of this item: a host's item (HostVoice says the line itself), or a song that is not due yet. */
    private fun silent(item: MediaItem?): Boolean {
        val id = item?.mediaId ?: return false
        if (id.startsWith(HostVoice.HOST_PREFIX)) return true
        val slot = slots.firstOrNull { it.playId == id } ?: return false
        return id != entered && slot.startsMs - nowMs() > 300
    }

    private fun upcoming() {
        val i = slots.indexOfFirst { it.playId == player.currentMediaItem?.mediaId }
        val next = if (i >= 0) slots.getOrNull(i + 1) else slots.firstOrNull { it.startsMs > nowMs() }
        next?.takeIf { it.hostLine != null }?.let { onUpcomingHost?.invoke(it) }
    }

    private val listener = object : Player.Listener {
        override fun onIsPlayingChanged(isPlaying: Boolean) {
            if (!isPlaying || !active) return
            val slot = slots.firstOrNull { it.playId == player.currentMediaItem?.mediaId } ?: return
            val wait = slot.startsMs - nowMs()
            if (slot.playId == entered) return
            if (wait > 300) {
                // Too early (a host break is still on): wait for the song's scheduled start.
                loud.song = 0f
                player.pause()
                waitFor(slot, wait)
            } else entered = slot.playId
        }

        override fun onPlaybackStateChanged(state: Int) {
            if (!active || mode != Mode.STREAM) return
            main.removeCallbacks(stallCheck)
            if (state == Player.STATE_BUFFERING) main.postDelayed(stallCheck, STALL_MS)
        }

        override fun onMediaItemTransition(mediaItem: MediaItem?, reason: Int) {
            if (!active || mode != Mode.CLOCK) return
            if (pendingStream && mediaItem?.mediaId?.startsWith("radio:") == true) {
                // Song boundary and the stream is healthy again: move back to it.
                pendingStream = false
                switchToStream()
                return
            }
            val slot = slots.firstOrNull { it.playId == mediaItem?.mediaId } ?: return
            RadioOnAir.set(slot.channelId, slot.channelName, slot.block)
            // A host line that was played before this song leaves the queue.
            main.post {
                for (i in player.currentMediaItemIndex - 1 downTo 0) {
                    if (player.getMediaItemAt(i).mediaId.startsWith(HostVoice.HOST_PREFIX)) player.removeMediaItem(i)
                }
            }
            val wait = slot.startsMs - nowMs()
            if (slot.playId != entered && wait > 300) {
                // Host break between songs: hold the next song until its scheduled start. Silent first: what the phone has
                // already taken in of it would be heard for a moment.
                level = 0f
                afterHost = false
                loud.song = 0f
                player.pause()
                player.seekTo(0)
                waitFor(slot, wait)
                if (slot.hostLine != null) onHostBreak?.invoke(slot) else quietBreak(slot)
            } else entered = slot.playId
            resync()
            upcoming()
        }
    }

    init {
        player.addListener(listener)
        debugInstance = this
    }

    /** Fetches the schedule and returns the queue with the right start song and position. */
    fun load(): ListenableFuture<MediaSession.MediaItemsWithStartPosition> {
        val out = SettableFuture.create<MediaSession.MediaItemsWithStartPosition>()
        val picked = try { channelSource?.invoke() } catch (e: Exception) { null }
        if (picked != null && RadioLineupJson.validId(picked)) channelId = picked
        val gen = ++loadGen
        val ch = channelId
        RadioOnAir.requested = ch
        Log.i(TAG, "radio channel: $ch")
        bg {
            // Everything a start needs is asked for at the same time: one after another took seconds on a slow connection.
            val began = android.os.SystemClock.elapsedRealtime()
            val plan = aside { fetch(ch) }
            val live = if (streamAllowed(ch)) aside { StreamRadio.now() } else null
            // The list of channels is for names and the car: the first sound does not wait for it.
            val lineup = aside { lineupSource?.invoke() }
            if (streamAllowed(ch)) {
                val n = try { (live ?: aside { StreamRadio.now() }).get((began + STREAM_WAIT_MS - android.os.SystemClock.elapsedRealtime()).coerceAtLeast(0), TimeUnit.MILLISECONDS) } catch (e: Exception) {
                    Log.w(TAG, "stream check failed: ${e.message}"); null
                }
                if (n != null && n.fresh) {
                    main.post {
                        if (gen != loadGen || ch != channelId) { out.setException(java.util.concurrent.CancellationException("radio load superseded")); return@post }
                        beginStream(n)
                        out.set(MediaSession.MediaItemsWithStartPosition(listOf(streamItem(n)), 0, C.TIME_UNSET))
                    }
                    return@bg
                }
                if (n != null) Log.i(TAG, "stream not fresh, using the clock")
            }
            try {
                var fetched: ClockFetch? = null
                var last: Exception? = null
                for (d in LOAD_RETRY_MS) {
                    if (d > 0) Thread.sleep(d)
                    if (gen != loadGen) break
                    try { fetched = if (d == 0L) plan.get() else fetch(ch); break } catch (e: Exception) {
                        last = e
                        Log.w(TAG, "radio load try failed: ${e.message}")
                    }
                }
                if (fetched == null) throw (last ?: IllegalStateException("radio load failed"))
                val got = fetched.slots
                try { lineup.get(LINEUP_WAIT_MS, TimeUnit.MILLISECONDS) } catch (e: Exception) { Log.w(TAG, "the channel list is late: ${e.message}") }
                main.post {
                    if (gen != loadGen || ch != channelId) { out.setException(java.util.concurrent.CancellationException("radio load superseded")); return@post }
                    // Leaving the stream (a channel switch): its timers stop here.
                    main.removeCallbacks(streamPoll)
                    main.removeCallbacks(stallCheck)
                    main.removeCallbacks(clockRetry)
                    failCount = 0
                    badIds.clear()
                    slots = got
                    fresh()
                    val idx = got.indexOfFirst { it.endsMs > nowMs() }
                    if (idx < 0) {
                        out.setException(IllegalStateException("radio is off air"))
                        return@post
                    }
                    val s = got[idx]
                    notInABreak(s)
                    val now = nowMs()
                    val pos = RadioRules.startAt((now - s.startsMs).coerceAtLeast(0))
                    active = true
                    mode = Mode.CLOCK
                    pendingStream = false
                    Log.i(TAG, "radio mode: clock")
                    main.removeCallbacks(tick)
                    main.postDelayed(tick, 60_000)
                    main.removeCallbacks(ramp)
                    main.post(ramp)
                    if (now < s.startsMs) waitFor(s, s.startsMs - now)
                    RadioOnAir.set(s.channelId, s.channelName, s.block)
                    Log.i(TAG, "radio start: ${s.title} at ${pos} ms, offset ${offsetMs} ms")
                    Log.i(TAG, "radio on air: ${stationLabel(s.channelName, s.block?.name)}")
                    out.set(MediaSession.MediaItemsWithStartPosition(got.map { toItem(it) }, idx, pos))
                    got.getOrNull(idx + 1)?.takeIf { it.hostLine != null }?.let { onUpcomingHost?.invoke(it) }
                }
            } catch (e: Exception) {
                Log.e(TAG, "radio load failed", e)
                out.setException(e)
            }
        }
        return out
    }

    /** A new start: on the station's clock, at full loudness, with no break on. */
    private fun fresh() {
        main.removeCallbacks(startAtSlot)
        waitingFor = null
        entered = null
        aheadMs = 0L
        level = 1f
        afterHost = false
        voice?.hush()
    }

    /** Tuning in during a host's break: the song after it starts now, instead of silence. */
    private fun notInABreak(next: RadioSlot) {
        val left = next.startsMs - nowMs()
        if (left in 1..RadioRules.SOON_MS) aheadMs += left
    }

    /** Runs work on a thread of its own; get() gives its answer or its error. */
    private fun <T> aside(work: () -> T): FutureTask<T> = FutureTask(work).also { Thread(it, "onus-radio-load").start() }

    fun stop() {
        active = false
        waitingFor = null
        voice?.hush()
        pendingStream = false
        main.removeCallbacks(streamPoll)
        main.removeCallbacks(stallCheck)
        main.removeCallbacks(clockRetry)
        main.removeCallbacks(tick)
        main.removeCallbacks(startAtSlot)
        main.removeCallbacks(ramp)
        main.removeCallbacks(retry)
        loud.song = 1f
    }

    fun release() {
        released = true
        stop()
        player.removeListener(listener)
        io.shutdown()
    }

    /**
     * Compares the player to the clock: drops songs that left the schedule (deleted, hidden or
     * reported), adds new songs to the end, skips audio that answered 404/410, gets the player out
     * of an error, and seeks only if it is far off (RadioRules.TOO_FAR_MS). If radio_now fails, buffered audio keeps
     * playing and the check is retried with backoff (and at once when the network comes back).
     */
    /** Play pressed after a pause: go back to the live spot instead of resuming where it stopped. */
    fun resumeLive() {
        if (!active) return
        if (mode == Mode.STREAM) {
            if (player.playerError != null || player.playbackState == Player.STATE_IDLE) player.prepare()
            player.seekToDefaultPosition()
            return
        }
        main.removeCallbacks(startAtSlot)
        waitingFor = null
        voice?.hush()
        val now = nowMs()
        val next = slots.firstOrNull { it.endsMs > now }
        if (next != null) {
            notInABreak(next)
            level = 1f
            // With the plan already here, so the old second is not heard first.
            try { applySchedule(slots) } catch (e: Exception) { Log.e(TAG, "resume failed", e) }
        }
        resync()
    }

    /**
     * Debug and CI only: act as if a song boundary came while the user is paused. Moves the queue
     * to the next song, fires the scheduled start, the network callback and a resync; in stream
     * mode it also swaps the stream title and switches to the clock. None of it may start playback.
     */
    fun debugBoundary() {
        if (!active) { Log.i(TAG, "debug boundary: radio not active"); return }
        Log.i(TAG, "debug boundary: mode $mode, user wants playing ${UserPlay.wants}")
        if (mode == Mode.CLOCK) {
            val next = player.currentMediaItemIndex + 1
            if (next < player.mediaItemCount) player.seekTo(next, 0)
            startAtSlot.run()
            onNetworkBack()
            resync()
        } else {
            onNetworkBack()
            switchToClock("debug boundary")
        }
        main.postDelayed({ Log.i(TAG, "debug boundary done: playWhenReady ${player.playWhenReady}") }, 5_000)
    }

    /** Debug and CI only: what is heard now, as "item second loudness playing". */
    fun debugHear(): String = "${player.currentMediaItem?.mediaId} ${player.currentPosition} ${(player.volume * 100).toInt()} ${if (player.isPlaying) 1 else 0}"

    // ---- Server stream mode ----

    /** Only the live channel (today the flagship) has the server stream; every other channel is clock only. */
    private fun streamAllowed(ch: String = channelId): Boolean =
        StreamRadio.configured() && forceMode != "clock" && ch == RadioChannelStore.liveId()

    /** The stream as a media item, labelled with the live channel and the block on air. */
    private fun streamItem(n: StreamNow): MediaItem {
        val lineup = RadioChannelStore.cached()
        val live = lineup?.liveChannel()
        val id = live?.id ?: FLAGSHIP_CHANNEL
        val name = live?.name ?: FLAGSHIP_NAME
        val now = nowMs()
        // Tape Deck's own block wins (it may be ahead of the clock), else the lineup's.
        val block = n.blockName?.let { BlockWindow(n.blockId ?: it, it, null, 0L, n.blockEndsMs) }
            ?.takeIf { it.endsMs == 0L || it.endsMs > now }
            ?: lineup?.blockAt(id, now)
        RadioOnAir.set(id, name, block)
        return StreamRadio.item(n, name, block?.name, id)
    }

    /** Stream mode on the main thread: one live item, no clock, no hosts (the stream carries its own). */
    private fun beginStream(n: StreamNow) {
        if (released) return
        main.removeCallbacks(tick)
        main.removeCallbacks(startAtSlot)
        main.removeCallbacks(ramp)
        main.removeCallbacks(retry)
        main.removeCallbacks(clockRetry)
        loud.song = 1f
        active = true
        mode = Mode.STREAM
        pendingStream = false
        slots = emptyList()
        streamSongId = n.key
        streamPollFails = 0
        main.removeCallbacks(streamPoll)
        main.postDelayed(streamPoll, STREAM_POLL_MS)
        Log.i(TAG, "radio mode: stream (${n.title})")
    }

    /** Every 15 s: who is on air. A new song shows when the listener actually hears it. */
    private val streamPoll = object : Runnable {
        override fun run() {
            if (!active || mode != Mode.STREAM) return
            bg {
                val n = try { StreamRadio.now() } catch (e: Exception) { null }
                main.post {
                    if (!active || mode != Mode.STREAM) return@post
                    if (n == null) {
                        streamPollFails++
                        Log.w(TAG, "stream /now failed ($streamPollFails in a row)")
                        if (streamPollFails >= 2) { switchToClock("stream /now failed twice"); return@post }
                    } else if (!n.fresh) {
                        switchToClock("stream not fresh"); return@post
                    } else {
                        streamPollFails = 0
                        if (n.key != streamSongId) scheduleStreamMeta(n)
                    }
                    main.postDelayed(this, STREAM_POLL_MS)
                }
            }
        }
    }

    /** HLS plays behind the live edge: show the new song when it reaches the ear, not when it starts on the server. */
    private fun scheduleStreamMeta(n: StreamNow) {
        streamSongId = n.key
        val behind = player.currentLiveOffset.takeIf { it != C.TIME_UNSET && it > 0 } ?: 0L
        val wait = if (n.startsMs > 0) (n.startsMs + behind - System.currentTimeMillis()).coerceIn(0L, 60_000L) else 0L
        main.postDelayed({
            if (!active || mode != Mode.STREAM) return@postDelayed
            val i = player.currentMediaItemIndex
            if (i >= 0 && i < player.mediaItemCount && player.getMediaItemAt(i).mediaId == StreamRadio.STREAM_ID) {
                // Same address, new title: ExoPlayer keeps playing without a rebuffer.
                player.replaceMediaItem(i, streamItem(n))
                Log.i(TAG, "stream now playing: ${n.title}")
                onStreamSong?.invoke()
            }
        }, wait)
    }

    /** Stalled more than about 15 s while meant to play: fall back to the clock. */
    private val stallCheck = Runnable {
        if (active && mode == Mode.STREAM && player.playWhenReady && player.playbackState == Player.STATE_BUFFERING) {
            switchToClock("stream stalled")
        }
    }

    private val clockRetry = Runnable { if (active && mode == Mode.CLOCK && slots.isEmpty()) startClockNow() }

    /** No user action: leave the stream and play the same schedule from the shared clock. */
    private fun switchToClock(reason: String) {
        if (mode != Mode.STREAM) return
        Log.w(TAG, "leaving the stream: $reason")
        main.removeCallbacks(streamPoll)
        main.removeCallbacks(stallCheck)
        mode = Mode.CLOCK
        slots = emptyList()
        startClockNow()
    }

    private fun startClockNow() {
        val ch = channelId
        bg {
            val got = try { fetch(ch).slots } catch (e: Exception) {
                Log.w(TAG, "clock start failed: ${e.message}, retry in 15 s")
                main.post { main.removeCallbacks(clockRetry); main.postDelayed(clockRetry, 15_000) }
                return@bg
            }
            main.post {
                if (!active || mode != Mode.CLOCK || ch != channelId) return@post
                fresh()
                val idx = got.indexOfFirst { it.endsMs > nowMs() }
                if (idx < 0) { main.postDelayed(clockRetry, 15_000); return@post }
                val s = got[idx]
                notInABreak(s)
                val now = nowMs()
                failCount = 0
                badIds.clear()
                slots = got
                RadioOnAir.set(s.channelId, s.channelName, s.block)
                Log.i(TAG, "radio mode: clock")
                Log.i(TAG, "radio start: ${s.title} at ${(now - s.startsMs).coerceAtLeast(0)} ms, offset ${offsetMs} ms")
                player.setMediaItems(got.map { toItem(it) }, idx, RadioRules.startAt((now - s.startsMs).coerceAtLeast(0)))
                player.prepare()
                // setMediaItems keeps playWhenReady as it was; only play if the user wants it.
                if (!UserPlay.wants) Log.i(TAG, "clock ready, staying paused (user paused)")
                else if (now >= s.startsMs) player.play() else waitFor(s, s.startsMs - now)
                main.removeCallbacks(tick); main.postDelayed(tick, 60_000)
                main.removeCallbacks(ramp); main.post(ramp)
                got.getOrNull(idx + 1)?.takeIf { it.hostLine != null }?.let { onUpcomingHost?.invoke(it) }
            }
        }
    }

    /** Clock mode, every 60 s: is the stream healthy again? If so, switch at the next song boundary. */
    private fun checkStreamBack() {
        if (!streamAllowed() || pendingStream) return
        bg {
            val n = try { StreamRadio.now() } catch (e: Exception) { null }
            if (n != null && n.fresh) main.post {
                if (active && mode == Mode.CLOCK && !pendingStream) {
                    pendingStream = true
                    Log.i(TAG, "stream is back, switching at the next song")
                }
            }
        }
    }

    private fun switchToStream() {
        bg {
            val n = try { StreamRadio.now() } catch (e: Exception) { null }
            main.post {
                if (!active || mode != Mode.CLOCK || n == null || !n.fresh) return@post
                beginStream(n)
                player.setMediaItem(streamItem(n))
                player.prepare()
                if (UserPlay.wants) player.play()
            }
        }
    }

    private fun resync() {
        if (mode != Mode.CLOCK) return
        val ch = channelId
        bg {
            val got = try { fetch(ch).slots } catch (e: Exception) {
                Log.w(TAG, "resync fetch failed: ${e.message}")
                main.post { if (active && ch == channelId) scheduleRetry() }
                return@bg
            }
            main.post {
                if (!active || mode != Mode.CLOCK || ch != channelId) return@post
                failCount = 0
                main.removeCallbacks(retry)
                try { applySchedule(got) } catch (e: Exception) { Log.e(TAG, "resync apply failed", e) }
            }
        }
    }

    private fun applySchedule(got: List<RadioSlot>) {
        val now = nowMs()
        val gotIds = got.map { it.playId }.toSet()
        // Songs taken off the schedule while queued or playing: remove them from the queue.
        if (got.isNotEmpty()) {
            val from = maxOf(player.currentMediaItemIndex, 0)
            for (i in player.mediaItemCount - 1 downTo from) {
                val id = player.getMediaItemAt(i).mediaId
                if (!id.startsWith("radio:") || id in gotIds) continue
                val ends = slots.firstOrNull { it.playId == id }?.endsMs ?: Long.MAX_VALUE
                if (ends > now) {
                    Log.w(TAG, "$id left the schedule, skipping to the live spot")
                    player.removeMediaItem(i)
                }
            }
        }
        val known = slots.map { it.playId }.toSet()
        val fresh = got.filter { it.playId !in known }
        slots = (slots.filter { it.playId in gotIds || it.endsMs <= now } + fresh).filter { it.endsMs > now - 60_000 }
        if (fresh.isNotEmpty()) player.addMediaItems(fresh.map { toItem(it) })
        badIds.retainAll(gotIds)

        // A host's break is on: startAtSlot brings the next song in.
        if (waitingFor != null && UserPlay.wants) return
        // The last seconds of a song that is a little late, or the first of one that is a little early: leave it.
        val playing = slots.firstOrNull { it.playId == player.currentMediaItem?.mediaId }
        if (playing != null && player.isPlaying && playing.playId !in badIds &&
            (now - playing.endsMs in 0 until RadioRules.TOO_FAR_MS || playing.startsMs - now in 1 until RadioRules.TOO_FAR_MS)) return

        val curPos = got.indexOfFirst { it.startsMs <= now && it.endsMs > now }
        if (curPos < 0) return
        var cur = got[curPos]
        var want = now - cur.startsMs
        if (cur.playId in badIds) {
            // This song's audio is missing: go to the next song, which waits for its start time.
            cur = got.drop(curPos + 1).firstOrNull { it.playId !in badIds } ?: return
            want = 0
        }
        val curIndex = (0 until player.mediaItemCount).firstOrNull { player.getMediaItemAt(it).mediaId == cur.playId }
            ?: return
        val stuck = player.playbackState == Player.STATE_IDLE || player.playerError != null
        if (stuck) player.prepare()
        if (!UserPlay.wants) {
            // Paused by the user: keep the queue in step with the schedule, but never seek or play.
            // Play later goes to the live spot (resumeLive).
            Log.i(TAG, "resync while paused: queue updated, staying paused")
            return
        }
        if (cur.startsMs <= now) entered = cur.playId
        if (player.currentMediaItemIndex != curIndex || stuck) {
            player.seekTo(curIndex, RadioRules.startAt(want))
            player.play()
        } else if (abs(player.currentPosition - want) > RadioRules.TOO_FAR_MS) {
            Log.i(TAG, "drift ${player.currentPosition - want} ms, seeking")
            player.seekTo(want)
        }
    }

    /**
     * One RPC with the clock offset worked out from server_now_ms (half the round trip).
     * Runs off the main thread.
     */
    private fun timedRpc(fn: String, body: String): JSONObject {
        val sent = System.currentTimeMillis()
        val text = RadioChannelStore.rpc(fn, body)
        val back = System.currentTimeMillis()
        val json = JSONObject(text)
        val serverNow = json.optLong("server_now_ms", 0L)
        if (serverNow > 0) synchronized(this) { guess = RadioRules.settle(guess, RadioRules.guess(serverNow, sent, back)) }
        return json
    }

    /**
     * Reads the channel's schedule: radio_channel_now(p_channel). Falls back to radio_now() (the
     * flagship) when that RPC is missing or refuses the channel (HTTP 4xx, or no JSON object), and
     * for the flagship also on a server error. A lost connection is thrown, so the caller retries
     * with backoff and the queue never jumps to another channel on a blip. Off the main thread.
     */
    private fun fetch(ch: String = channelId): ClockFetch {
        var askedFor = ch
        val json = try {
            timedRpc("radio_channel_now", JSONObject().put("p_channel", ch).toString())
        } catch (e: Exception) {
            val fallback = when (e) {
                is RpcError -> e.code in 400..499 || ch == FLAGSHIP_CHANNEL
                is org.json.JSONException -> true
                else -> false
            }
            if (!fallback) throw e
            Log.w(TAG, "radio_channel_now($ch) failed (${e.message}), playing radio_now (flagship)")
            askedFor = FLAGSHIP_CHANNEL
            timedRpc("radio_now", "{}")
        }
        val info = RadioLineupJson.channelNow(json, askedFor)
        val lineup = RadioChannelStore.cached()
        val name = info.channelName.ifEmpty { RadioChannelStore.nameOf(info.channelId) }
        val items = json.optJSONArray("items") ?: return ClockFetch(emptyList(), info)
        val out = ArrayList<RadioSlot>()
        var breakMs = 0L
        for (i in 0 until items.length()) {
            val o = items.optJSONObject(i) ?: continue
            if (o.optString("kind") == "host") breakMs = o.optLong("ends_ms") - o.optLong("starts_ms")
            if (o.optString("kind") != "song") continue // host items: their line rides on the next song and the host speaks it
            val t = o.optJSONObject("track") ?: continue
            val car = t.optString("car_audio_key").takeIf { it.isNotEmpty() && it != "null" }
            val key2 = car ?: t.optString("audio_key").takeIf { it.isNotEmpty() && it != "null" } ?: continue
            val starts = o.optLong("starts_ms")
            out.add(
                RadioSlot(
                    playId = "radio:" + o.optString("id"),
                    startsMs = starts,
                    endsMs = o.optLong("ends_ms"),
                    title = t.optString("title").ifEmpty { "Untitled" },
                    handle = t.optString("handle"),
                    audioUrl = BuildConfig.RADIO_AUDIO_BASE + key2.removePrefix("radio/").split('/').joinToString("/") { Uri.encode(it) },
                    explicit = t.optBoolean("explicit", false),
                    hostLine = o.optString("line").takeIf { it.isNotEmpty() && it != "null" },
                    hostName = o.optJSONObject("host")?.optString("name")?.takeIf { it.isNotEmpty() && it != "null" },
                    trackId = t.optString("id").takeIf { it.isNotEmpty() && it != "null" },
                    songId = t.optString("song_id").takeIf { it.isNotEmpty() && it != "null" },
                    artUrl = CoverArt.songCover(t.optString("cover_url")) ?: CarLibrary.abs(t.optString("art_path"))
                        ?: SongArt.card(t.optString("song_id")),
                    channelId = info.channelId,
                    channelName = name,
                    block = info.blockFor(starts) ?: lineup?.blockAt(info.channelId, starts),
                    breakMs = breakMs
                )
            )
            breakMs = 0L
        }
        return ClockFetch(out, info)
    }

    private fun toItem(s: RadioSlot): MediaItem {
        val extras = Bundle()
        if (s.explicit) extras.putLong("android.media.IS_EXPLICIT", 1L)
        // Without this the heart on the radio screen had no song to like (build 16).
        s.songId?.let { extras.putString("song_id", it) }
        val label = stationLabel(s.channelName, s.block?.name)
        val plain = if (s.handle.isNotEmpty()) "@${s.handle}" else s.channelName
        // The page reads the plain artist; the notification, lock screen and car show the
        // channel and block next to it ("@handle · ONUS Radio, Late Night").
        extras.putString(EXTRA_ARTIST_PLAIN, plain)
        extras.putString(EXTRA_CHANNEL_ID, s.channelId)
        s.block?.let { extras.putString(EXTRA_BLOCK_NAME, it.name) }
        val uri = Uri.parse(s.audioUrl)
        return MediaItem.Builder()
            .setMediaId(s.playId)
            .setUri(uri)
            .setRequestMetadata(MediaItem.RequestMetadata.Builder().setMediaUri(uri).build())
            .setMediaMetadata(
                MediaMetadata.Builder()
                    .setTitle(s.title)
                    .setArtist(if (s.handle.isNotEmpty()) "@${s.handle} \u00b7 $label" else label)
                    .setAlbumTitle(label)
                    .setSubtitle(label)
                    .setStation(s.channelName)
                    .setArtworkUri(s.artUrl?.let { SongArt.uri(it, s.songId, true) } ?: BrowseTree.art("tile_radio"))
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
        /** MediaItem extras: the artist without the station line, the channel id and the block name. */
        const val EXTRA_ARTIST_PLAIN = "artist_plain"
        const val EXTRA_CHANNEL_ID = "channel_id"
        const val EXTRA_BLOCK_NAME = "block_name"
        private val BACKOFF_MS = longArrayOf(2_000, 5_000, 15_000, 30_000)
        private val LOAD_RETRY_MS = longArrayOf(0, 2_000, 5_000, 15_000)
        private const val STREAM_POLL_MS = 15_000L
        private const val STALL_MS = 15_000L
        /** A start waits this long for the live stream's word, then plays the clock. */
        private const val STREAM_WAIT_MS = 2_000L
        private const val LINEUP_WAIT_MS = 300L

        /** Debug builds and CI: "clock" skips the stream, "stream" or null tries it first. */
        @Volatile @JvmStatic var forceMode: String? = null
        /** The running clock, for the debug hook only. */
        @Volatile @JvmStatic var debugInstance: RadioClock? = null
    }
}

/** The HTTP status behind a playback error (404, 410, ...), or 0 if it was not an HTTP status. */
fun httpCode(error: Throwable?): Int {
    var e: Throwable? = error
    var depth = 0
    while (e != null && depth < 8) {
        if (e is HttpDataSource.InvalidResponseCodeException) return e.responseCode
        e = e.cause
        depth++
    }
    return 0
}

/**
 * The one "the user wants it playing" flag. Set only by the user's own play and pause (from the
 * app, the car, the notification or the lock screen, all through the session), by Tune in, play
 * from search and the car autoplay on connect. Nothing automatic (a song boundary, a resync, a
 * host break, a retry, the network coming back, a stream title swap or a clock and stream
 * switch) may start playback while it is false.
 */
object UserPlay {
    @Volatile var wants = false
        private set

    fun set(on: Boolean, why: String) {
        if (wants != on) Log.i("OnusUserPlay", "user wants playing: $on ($why)")
        wants = on
    }
}
