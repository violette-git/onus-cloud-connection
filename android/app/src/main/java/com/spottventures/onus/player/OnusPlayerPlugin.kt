package com.spottventures.onus.player

import android.Manifest
import android.content.ComponentName
import android.net.Uri
import android.os.Build
import android.os.Bundle
import android.os.Handler
import android.os.Looper
import androidx.core.content.ContextCompat
import androidx.media3.common.C
import androidx.media3.common.MediaItem
import androidx.media3.common.MediaMetadata
import androidx.media3.common.Player
import androidx.media3.common.Timeline
import androidx.media3.session.MediaController
import androidx.media3.session.SessionToken
import com.getcapacitor.JSArray
import com.getcapacitor.JSObject
import com.getcapacitor.PermissionState
import com.getcapacitor.Plugin
import com.getcapacitor.PluginCall
import com.getcapacitor.PluginMethod
import com.getcapacitor.annotation.CapacitorPlugin
import com.getcapacitor.annotation.Permission
import com.getcapacitor.annotation.PermissionCallback
import com.google.common.util.concurrent.ListenableFuture

/**
 * OnusPlayer: lets the ONUS web pages hand playback to the phone's own media player,
 * so music keeps going with the screen off and shows on the lock screen and in the car.
 * The web side calls play({ queue, index }), pause(), resume(), next(), previous(), stop()
 * and listens for "state" events. Song queue: replaceQueue({ queue, index }), jump({ index }),
 * seek({ position }), setRepeat({ mode }). Radio channels: startRadio({ channel? }), setRadioChannel,
 * getRadioChannel, getRadioLineup (contract: onus-radio-channels/ANDROID-BRIDGE.md).
 * Sleep timer: setSleep({ minutes }) or setSleep({ endOfSong: true }), clearSleep(). Listening list: setHistory({ on }), takeHeard().
 */
@CapacitorPlugin(
    name = "OnusPlayer",
    permissions = [Permission(alias = "notifications", strings = [Manifest.permission.POST_NOTIFICATIONS])]
)
class OnusPlayerPlugin : Plugin() {

    private var controllerFuture: ListenableFuture<MediaController>? = null
    private var controller: MediaController? = null
    private val waiting = mutableListOf<(MediaController) -> Unit>()
    private val main = Handler(Looper.getMainLooper())
    private val sleepChanged: () -> Unit = { sendState() }

    private val ticker = object : Runnable {
        override fun run() {
            sendState()
            if (controller?.isPlaying == true) main.postDelayed(this, 1000)
        }
    }

    private val listener = object : Player.Listener {
        override fun onEvents(player: Player, events: Player.Events) {
            sendState()
            main.removeCallbacks(ticker)
            if (player.isPlaying) main.postDelayed(ticker, 1000)
        }
    }

    override fun load() {
        SessionStore.webAlive = true
        SleepTimer.changed = sleepChanged
        val token = SessionToken(context, ComponentName(context, PlaybackService::class.java))
        val future = MediaController.Builder(context, token).buildAsync()
        controllerFuture = future
        future.addListener({
            val c = try { future.get() } catch (e: Exception) { null } ?: return@addListener
            controller = c
            c.addListener(listener)
            val todo = waiting.toList()
            waiting.clear()
            todo.forEach { it(c) }
        }, ContextCompat.getMainExecutor(context))
    }

    override fun handleOnDestroy() {
        SessionStore.webAlive = false
        if (SleepTimer.changed === sleepChanged) SleepTimer.changed = null
        main.removeCallbacks(ticker)
        controller?.removeListener(listener)
        controllerFuture?.let { MediaController.releaseFuture(it) }
        controller = null
        controllerFuture = null
    }

    private fun withController(block: (MediaController) -> Unit) {
        main.post {
            val c = controller
            if (c != null) block(c) else waiting.add(block)
        }
    }

    @PluginMethod
    fun play(call: PluginCall) {
        if (Build.VERSION.SDK_INT >= 33 && getPermissionState("notifications") != PermissionState.GRANTED) {
            // Ask once so the playing song can show in the notification shade and on the lock screen.
            // Music plays either way.
            requestPermissionForAlias("notifications", call, "afterNotificationAsk")
            return
        }
        startQueue(call)
    }

    @PermissionCallback
    private fun afterNotificationAsk(call: PluginCall) {
        startQueue(call)
    }

    private fun startQueue(call: PluginCall) {
        val queue = call.getArray("queue")
        if (queue == null || queue.length() == 0) {
            call.reject("queue is empty")
            return
        }
        val items = queueItems(queue, 0, queue.length())
        if (items.isEmpty()) {
            call.reject("no playable songs in queue")
            return
        }
        val index = (call.getInt("index") ?: 0).coerceIn(0, items.size - 1)
        withController { c ->
            c.setMediaItems(items, index, 0L)
            c.prepare()
            c.play()
            call.resolve()
        }
    }

    /** The playable songs of the page's queue from one spot up to (not including) another. Songs without an id or audio are left out. */
    private fun queueItems(queue: JSArray, from: Int, end: Int): List<MediaItem> {
        val items = ArrayList<MediaItem>()
        for (i in from until end) {
            val o = queue.optJSONObject(i) ?: continue
            val id = o.optString("id")
            val audio = o.optString("audioUrl")
            if (id.isEmpty() || audio.isEmpty()) continue
            items.add(pageSong(id, o.optString("title"), o.optString("artist"), o.optString("artUrl"), audio, o.optBoolean("explicit", false)))
        }
        return items
    }

    /**
     * Tunes in to ONUS Radio (the service picks the stream or the shared clock). With
     * { channel: "heavy" } it saves that channel first; without, it plays the saved one.
     */
    @PluginMethod
    fun startRadio(call: PluginCall) {
        val ch = call.getString("channel")
        if (ch != null && !RadioChannelStore.select(context, ch)) {
            call.reject("unknown channel id")
            return
        }
        if (Build.VERSION.SDK_INT >= 33 && getPermissionState("notifications") != PermissionState.GRANTED) {
            requestPermissionForAlias("notifications", call, "afterRadioAsk")
            return
        }
        tuneIn(call)
    }

    @PermissionCallback
    private fun afterRadioAsk(call: PluginCall) {
        tuneIn(call)
    }

    private fun tuneIn(call: PluginCall) {
        withController { c ->
            c.setMediaItem(MediaItem.Builder().setMediaId(BrowseTree.RADIO).build())
            c.prepare()
            c.play()
            call.resolve()
        }
    }

    /**
     * The page's channel picker: saves { channel } as the selected channel. If the phone is playing
     * the radio now it switches to that channel at once (pass { tune: false } to only save it).
     * Resolves with the same object as getRadioChannel.
     */
    @PluginMethod
    fun setRadioChannel(call: PluginCall) {
        val ch = call.getString("channel") ?: call.getString("id")
        if (ch == null || !RadioChannelStore.select(context, ch)) {
            call.reject("unknown channel id")
            return
        }
        val tune = call.getBoolean("tune", true) ?: true
        withController { c ->
            val id = c.currentMediaItem?.mediaId ?: ""
            val onRadio = id.startsWith("radio:") || id.startsWith(HostVoice.HOST_PREFIX)
            if (tune && onRadio && RadioOnAir.requested != ch) {
                // The session saves nothing new here; it tunes in to the saved channel.
                c.setMediaItem(MediaItem.Builder().setMediaId(BrowseTree.CHANNEL_PREFIX + ch).build())
                c.prepare()
                if (c.playWhenReady) c.play()
            }
            call.resolve(channelState(c))
        }
    }

    /** The selected channel and what is on air: { channel, name, live, onAir, block, playing }. */
    @PluginMethod
    fun getRadioChannel(call: PluginCall) {
        withController { c -> call.resolve(channelState(c)) }
    }

    /**
     * The lineup as the phone sees it (radio_lineup, cached 10 minutes, offline copy, else the one
     * flagship station): { station, tz, fromServer, selected, channels: [{ id, name, tagline, live,
     * genres, block: { id, name, startsMs, endsMs } | null }] }. Pass { refresh: true } to skip the cache.
     */
    @PluginMethod
    fun getRadioLineup(call: PluginCall) {
        val refresh = call.getBoolean("refresh", false) ?: false
        Thread {
            val l = RadioChannelStore.lineup(context, if (refresh) 0L else RadioChannelStore.LINEUP_MAX_AGE_MS)
            val now = System.currentTimeMillis()
            val out = JSObject()
            out.put("station", l.station)
            out.put("tz", l.tz)
            out.put("fromServer", l.fromServer)
            out.put("selected", RadioChannelStore.selected(context))
            val arr = com.getcapacitor.JSArray()
            for (ch in l.channels) {
                val o = JSObject()
                o.put("id", ch.id)
                o.put("name", ch.name)
                o.put("tagline", ch.tagline)
                o.put("live", ch.live)
                o.put("genres", com.getcapacitor.JSArray(ch.genres))
                val b = l.blockAt(ch.id, now)
                if (b != null) {
                    val bo = JSObject()
                    bo.put("id", b.id); bo.put("name", b.name); bo.put("startsMs", b.startsMs); bo.put("endsMs", b.endsMs)
                    o.put("block", bo)
                } else o.put("block", org.json.JSONObject.NULL)
                arr.put(o)
            }
            out.put("channels", arr)
            call.resolve(out)
        }.start()
    }

    private fun channelState(c: Player): JSObject {
        val sel = RadioChannelStore.selected(context)
        val id = c.currentMediaItem?.mediaId ?: ""
        val onRadio = id.startsWith("radio:") || id.startsWith(HostVoice.HOST_PREFIX)
        val o = JSObject()
        o.put("channel", sel)
        o.put("name", RadioChannelStore.nameOf(sel))
        o.put("live", sel == RadioChannelStore.liveId())
        // What the player has on air (can lag the pick by a moment while it tunes).
        o.put("onAir", (if (onRadio) RadioOnAir.channelId else null) ?: org.json.JSONObject.NULL)
        o.put("block", (if (onRadio) RadioOnAir.blockName else null) ?: org.json.JSONObject.NULL)
        o.put("playing", onRadio && c.isPlaying)
        return o
    }

    @PluginMethod
    fun stopRadio(call: PluginCall) = control(call) {
        it.stop()
        it.clearMediaItems()
    }

    @PluginMethod
    fun pause(call: PluginCall) = control(call) { it.pause() }

    @PluginMethod
    fun resume(call: PluginCall) = control(call) { it.play() }

    @PluginMethod
    fun next(call: PluginCall) = control(call) { it.seekToNextMediaItem() }

    @PluginMethod
    fun previous(call: PluginCall) = control(call) { it.seekToPreviousMediaItem() }

    /**
     * Swaps the songs around the one playing without touching it (a reorder, an add, a remove).
     * queue is the whole new queue and index is where the current song sits in it. The two sides are
     * built apart, so a skipped song (no id or audio) never shifts the current one's place.
     */
    @PluginMethod
    fun replaceQueue(call: PluginCall) {
        val queue = call.getArray("queue")
        if (queue == null || queue.length() == 0) {
            call.reject("queue is empty")
            return
        }
        val index = call.getInt("index") ?: -1
        val id = queue.optJSONObject(index)?.optString("id") ?: ""
        val before: List<MediaItem> = if (id.isEmpty()) emptyList() else queueItems(queue, 0, index)
        val after: List<MediaItem> = if (id.isEmpty()) emptyList() else queueItems(queue, index + 1, queue.length())
        withController { c ->
            if (id.isEmpty() || radioLoaded(c) || c.currentMediaItem?.mediaId != id) {
                call.reject("not the current song")
                return@withController
            }
            val at = c.currentMediaItemIndex
            if (at + 1 < c.mediaItemCount) c.removeMediaItems(at + 1, c.mediaItemCount)
            if (at > 0) c.removeMediaItems(0, at)
            if (before.isNotEmpty()) c.addMediaItems(0, before)
            if (after.isNotEmpty()) c.addMediaItems(after)
            call.resolve()
        }
    }

    /** Plays the song at { index } in the queue from its start. Not on the radio, which is live. */
    @PluginMethod
    fun jump(call: PluginCall) {
        val index = call.getInt("index") ?: -1
        withController { c ->
            if (radioLoaded(c)) {
                call.reject("the radio is on")
                return@withController
            }
            if (index < 0 || index >= c.mediaItemCount) {
                call.reject("no song at that index")
                return@withController
            }
            // For a moment after the radio the seek commands are still off, and a seek would be dropped in silence.
            if (!c.isCommandAvailable(Player.COMMAND_SEEK_TO_MEDIA_ITEM)) {
                call.reject("player is not ready")
                return@withController
            }
            c.seekTo(index, 0L)
            // A stopped player, or one that gave up on a song, has to load again first.
            if (c.playbackState == Player.STATE_IDLE) c.prepare()
            c.play()
            call.resolve()
        }
    }

    /** Moves to { position } (ms) in the current song. Does nothing on the radio, which is live. */
    @PluginMethod
    fun seek(call: PluginCall) {
        val position = call.getDouble("position")
        if (position == null) {
            call.reject("position is missing")
            return
        }
        withController { c ->
            if (radioLoaded(c)) {
                call.resolve()
                return@withController
            }
            // Off while nothing is loaded and until a new song has opened.
            if (!c.isCommandAvailable(Player.COMMAND_SEEK_IN_CURRENT_MEDIA_ITEM)) {
                call.reject("player is not ready")
                return@withController
            }
            c.seekTo(position.toLong().coerceAtLeast(0L))
            call.resolve()
        }
    }

    /** Repeat { mode }: "off", "one" or "all". Does nothing on the radio; tuning in turns repeat off (PlaybackService). */
    @PluginMethod
    fun setRepeat(call: PluginCall) {
        val mode = when (call.getString("mode")) {
            "off" -> Player.REPEAT_MODE_OFF
            "one" -> Player.REPEAT_MODE_ONE
            "all" -> Player.REPEAT_MODE_ALL
            else -> {
                call.reject("unknown repeat mode")
                return
            }
        }
        withController { c ->
            if (!radioLoaded(c)) c.repeatMode = mode
            call.resolve()
        }
    }

    /** True for a radio song, stream or host line, and for the row that is still tuning in. */
    private fun radioLoaded(c: Player): Boolean {
        val id = c.currentMediaItem?.mediaId ?: return false
        return id.startsWith("radio:") || id.startsWith(HostVoice.HOST_PREFIX) ||
            id == BrowseTree.RADIO || id.startsWith(BrowseTree.CHANNEL_PREFIX)
    }

    @PluginMethod
    fun stop(call: PluginCall) = control(call) {
        it.stop()
        it.clearMediaItems()
    }

    @PluginMethod
    fun getState(call: PluginCall) = control(call, resolveWith = true) { }

    /**
     * The page hands over the Supabase session on sign in, token refresh and sign out, so the car
     * lists (Liked, Playlists, the heart) work while the app is closed. Stored encrypted on the phone.
     */
    @PluginMethod
    fun setSession(call: PluginCall) {
        val access = call.getString("access_token")
        val refresh = call.getString("refresh_token")
        val expires = (call.getDouble("expires_at") ?: 0.0).toLong()
        // Signed out: the listening list is about the person who left.
        if (access.isNullOrEmpty() || refresh.isNullOrEmpty()) HeardLog.later(context) { it.set(false) }
        Thread { SessionStore.save(context, access, refresh, expires) }.start()
        call.resolve()
    }

    /**
     * The sleep timer: { minutes } from now (a part of a minute is fine), or { endOfSong: true }. A new one takes the place
     * of the old one. State events carry sleepAt (clock time in ms, null while not known) and sleepEndOfSong.
     */
    @PluginMethod
    fun setSleep(call: PluginCall) {
        val minutes = call.getDouble("minutes")
        val endOfSong = call.getBoolean("endOfSong", false) ?: false
        if (!endOfSong && (minutes == null || minutes <= 0.0)) {
            call.reject("minutes is missing")
            return
        }
        withController {
            val timer = SleepTimer.running
            if (timer == null) {
                call.reject("player is not ready")
                return@withController
            }
            if (endOfSong) timer.setEndOfSong() else timer.set(minutes ?: 0.0)
            call.resolve()
        }
    }

    @PluginMethod
    fun clearSleep(call: PluginCall) = withController {
        SleepTimer.running?.clear()
        call.resolve()
    }

    /** Keeps a list of the songs heard with the page asleep, or stops and empties it. Off until this is called. */
    @PluginMethod
    fun setHistory(call: PluginCall) {
        val on = call.getBoolean("on", false) ?: false
        HeardLog.later(context) {
            try { it.set(on) } catch (e: Exception) { call.reject("could not keep the list"); return@later }
            main.post { playbackService?.noteHeard() }
            call.resolve()
        }
    }

    /** { songs: [{ songId, channel, seconds, at }] }, oldest first, each heard for 10 seconds or more. They are handed over once. */
    @PluginMethod
    fun takeHeard(call: PluginCall) = HeardLog.later(context) { list ->
        val songs = JSArray()
        val taken = try { list.take() } catch (e: Exception) { call.reject("could not read the list"); return@later }
        for (s in taken) {
            val o = JSObject()
            o.put("songId", s.songId)
            o.put("channel", s.channel ?: org.json.JSONObject.NULL)
            o.put("seconds", s.seconds)
            o.put("at", s.at)
            songs.put(o)
        }
        val out = JSObject()
        out.put("songs", songs)
        call.resolve(out)
    }

    /** Car settings: autoplay = start the radio when Android Auto connects. */
    @PluginMethod
    fun getCarSettings(call: PluginCall) {
        val out = JSObject()
        out.put("autoplay", carAutoplay(context))
        out.put("autoplayDefault", CAR_AUTOPLAY_DEFAULT)
        call.resolve(out)
    }

    @PluginMethod
    fun setCarSettings(call: PluginCall) {
        val on = call.getBoolean("autoplay")
        if (on != null) setCarAutoplay(context, on)
        val out = JSObject()
        out.put("autoplay", carAutoplay(context))
        call.resolve(out)
    }

    /** Smooth blends between the songs of a queue: { on }. */
    @PluginMethod
    fun setBlends(call: PluginCall) {
        Blend.set(context, call.getBoolean("on", true) ?: true)
        call.resolve()
    }

    /** Radio host settings. No "voices" here: that is how the page knows this is not the old phone voice. */
    @PluginMethod
    fun getVoiceSettings(call: PluginCall) {
        val s = HostVoice.get(context).settings()
        val out = JSObject()
        out.put("enabled", s.enabled)
        out.put("fadeOutMs", s.fadeOutMs)
        out.put("fadeInMs", s.fadeInMs)
        out.put("available", true)
        call.resolve(out)
    }

    @PluginMethod
    fun setVoiceSettings(call: PluginCall) {
        val v = HostVoice.get(context)
        val old = v.settings()
        v.save(
            VoiceSettings(
                enabled = call.getBoolean("enabled", old.enabled) ?: old.enabled,
                fadeOutMs = (call.getDouble("fadeOutMs") ?: old.fadeOutMs.toDouble()).toLong(),
                fadeInMs = (call.getDouble("fadeInMs") ?: old.fadeInMs.toDouble()).toLong()
            )
        )
        call.resolve()
    }

    private fun control(call: PluginCall, resolveWith: Boolean = false, block: (MediaController) -> Unit) {
        withController { c ->
            block(c)
            if (resolveWith) call.resolve(stateOf(c)) else call.resolve()
        }
    }

    private fun stateOf(c: Player): JSObject {
        val s = JSObject()
        s.put("playing", c.isPlaying)
        s.put("position", c.currentPosition)
        s.put("duration", if (c.duration > 0) c.duration else 0L)
        // On the live stream: the clock time of the sound being heard, from the playlist's program time.
        val window = if (c.currentTimeline.isEmpty) null else c.currentTimeline.getWindow(c.currentMediaItemIndex, Timeline.Window())
        val heard = if (window != null && window.isLive() && window.windowStartTimeMs != C.TIME_UNSET) window.windowStartTimeMs + c.currentPosition else null
        s.put("programTime", heard ?: JSObject.NULL)
        s.put("currentId", c.currentMediaItem?.mediaId)
        // The ONUS song id, also for songs the car started (their media id is the file's, not the song's).
        s.put("songId", c.currentMediaItem?.mediaMetadata?.extras?.getString("song_id"))
        s.put("index", c.currentMediaItemIndex)
        s.put("count", c.mediaItemCount)
        s.put("repeat", when (c.repeatMode) {
            Player.REPEAT_MODE_ONE -> "one"
            Player.REPEAT_MODE_ALL -> "all"
            else -> "off"
        })
        s.put("title", c.mediaMetadata.title?.toString())
        // Radio items carry "@handle · ONUS Radio, Late Night" as the artist for the car and the
        // lock screen; the page gets the plain artist and the channel fields on their own.
        val ex = c.currentMediaItem?.mediaMetadata?.extras
        s.put("artist", ex?.getString(RadioClock.EXTRA_ARTIST_PLAIN) ?: c.mediaMetadata.artist?.toString())
        val id = c.currentMediaItem?.mediaId ?: ""
        val onRadio = id.startsWith("radio:") || id.startsWith(HostVoice.HOST_PREFIX)
        s.put("radio", onRadio)
        s.put("channel", if (onRadio) RadioOnAir.channelId else null)
        s.put("channelName", if (onRadio) RadioOnAir.channelName else null)
        s.put("block", if (onRadio) RadioOnAir.blockName else null)
        val sleep = SleepTimer.running
        s.put("sleepAt", sleep?.at() ?: org.json.JSONObject.NULL)
        s.put("sleepEndOfSong", sleep?.endOfSong == true)
        return s
    }

    private fun sendState() {
        val c = controller ?: return
        notifyListeners("state", stateOf(c))
    }
}

/** A song the page picked, as the player, the lock screen and the car know it. */
fun pageSong(id: String, title: String, artist: String, art: String, audio: String, explicit: Boolean): MediaItem {
    val extras = Bundle()
    // The page's id is the ONUS song id: the heart and the thumbs down (lock screen, car) read it here.
    extras.putString("song_id", id)
    // Android Auto shows an explicit badge for this key.
    if (explicit) extras.putLong("android.media.IS_EXPLICIT", 1L)
    val meta = MediaMetadata.Builder()
        .setTitle(title.ifEmpty { "Untitled" })
        .setArtist(artist)
        .setIsBrowsable(false)
        .setIsPlayable(true)
        .setMediaType(MediaMetadata.MEDIA_TYPE_MUSIC)
        .setExtras(extras)
    if (art.startsWith("https://")) meta.setArtworkUri(SongArt.uri(art, id, true))
    val uri = Uri.parse(audio)
    return MediaItem.Builder()
        .setMediaId(id)
        .setUri(uri)
        .setRequestMetadata(MediaItem.RequestMetadata.Builder().setMediaUri(uri).build())
        .setMediaMetadata(meta.build())
        .build()
}
