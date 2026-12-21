package com.spottventures.onus.player

import android.Manifest
import android.content.ComponentName
import android.net.Uri
import android.os.Build
import android.os.Bundle
import android.os.Handler
import android.os.Looper
import androidx.core.content.ContextCompat
import androidx.media3.common.MediaItem
import androidx.media3.common.MediaMetadata
import androidx.media3.common.Player
import androidx.media3.session.MediaController
import androidx.media3.session.SessionToken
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
 * and listens for "state" events. Radio channels: startRadio({ channel? }), setRadioChannel,
 * getRadioChannel, getRadioLineup (contract: onus-radio-channels/ANDROID-BRIDGE.md).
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
        val items = ArrayList<MediaItem>()
        for (i in 0 until queue.length()) {
            val o = queue.optJSONObject(i) ?: continue
            val id = o.optString("id")
            val audio = o.optString("audioUrl")
            if (id.isEmpty() || audio.isEmpty()) continue
            items.add(toMediaItem(id, o.optString("title"), o.optString("artist"), o.optString("artUrl"), audio, o.optBoolean("explicit", false)))
        }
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
        Thread { SessionStore.save(context, access, refresh, expires) }.start()
        call.resolve()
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

    /** Radio voice settings and the voices installed on this phone. */
    @PluginMethod
    fun getVoiceSettings(call: PluginCall) {
        val v = HostVoice.get(context)
        val s = v.settings()
        val out = JSObject()
        out.put("enabled", s.enabled)
        out.put("voiceName", s.voiceName)
        out.put("speed", s.speed.toDouble())
        out.put("pitch", s.pitch.toDouble())
        out.put("fadeOutMs", s.fadeOutMs)
        out.put("fadeInMs", s.fadeInMs)
        out.put("duckLevel", s.duckLevel.toDouble())
        out.put("available", v.available())
        out.put("voices", com.getcapacitor.JSArray(v.voices()))
        call.resolve(out)
    }

    @PluginMethod
    fun setVoiceSettings(call: PluginCall) {
        val v = HostVoice.get(context)
        val old = v.settings()
        v.save(
            VoiceSettings(
                enabled = call.getBoolean("enabled", old.enabled) ?: old.enabled,
                voiceName = call.getString("voiceName", old.voiceName) ?: old.voiceName,
                speed = (call.getDouble("speed") ?: old.speed.toDouble()).toFloat(),
                pitch = (call.getDouble("pitch") ?: old.pitch.toDouble()).toFloat(),
                fadeOutMs = (call.getDouble("fadeOutMs") ?: old.fadeOutMs.toDouble()).toLong(),
                fadeInMs = (call.getDouble("fadeInMs") ?: old.fadeInMs.toDouble()).toLong(),
                duckLevel = (call.getDouble("duckLevel") ?: old.duckLevel.toDouble()).toFloat()
            )
        )
        call.resolve()
    }

    /** Speaks a sample line with the current settings (music is lowered while it talks). */
    @PluginMethod
    fun previewVoice(call: PluginCall) {
        val line = call.getString("line") ?: "This is Vesper on ONUS Radio. Stay up with me."
        val ok = HostVoice.get(context).preview(line)
        val out = JSObject()
        out.put("spoken", ok)
        call.resolve(out)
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
        s.put("currentId", c.currentMediaItem?.mediaId)
        s.put("index", c.currentMediaItemIndex)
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
        return s
    }

    private fun sendState() {
        val c = controller ?: return
        notifyListeners("state", stateOf(c))
    }

    private fun toMediaItem(id: String, title: String, artist: String, art: String, audio: String, explicit: Boolean): MediaItem {
        val extras = Bundle()
        // Android Auto shows an explicit badge for this key.
        if (explicit) extras.putLong("android.media.IS_EXPLICIT", 1L)
        val meta = MediaMetadata.Builder()
            .setTitle(title.ifEmpty { "Untitled" })
            .setArtist(artist)
            .setIsBrowsable(false)
            .setIsPlayable(true)
            .setMediaType(MediaMetadata.MEDIA_TYPE_MUSIC)
            .setExtras(extras)
        if (art.startsWith("https://")) meta.setArtworkUri(CoverArt.uri(art))
        val uri = Uri.parse(audio)
        return MediaItem.Builder()
            .setMediaId(id)
            .setUri(uri)
            .setRequestMetadata(MediaItem.RequestMetadata.Builder().setMediaUri(uri).build())
            .setMediaMetadata(meta.build())
            .build()
    }
}
