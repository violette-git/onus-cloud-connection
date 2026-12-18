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
 * and listens for "state" events.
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

    /** Tunes in to ONUS Radio on the shared clock (the service fetches the schedule). */
    @PluginMethod
    fun startRadio(call: PluginCall) {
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
        val line = call.getString("line") ?: "This is Vesper on ONUS Late Night Radio. Stay up with me."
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
        s.put("artist", c.mediaMetadata.artist?.toString())
        val id = c.currentMediaItem?.mediaId ?: ""
        s.put("radio", id.startsWith("radio:") || id.startsWith(HostVoice.HOST_PREFIX))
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
