package com.spottventures.onus.player

import android.content.BroadcastReceiver
import android.content.ComponentName
import android.content.Context
import android.content.Intent
import android.os.Handler
import android.os.Looper
import android.util.Log
import androidx.core.content.ContextCompat
import androidx.media3.common.MediaItem
import androidx.media3.common.MediaMetadata
import androidx.media3.session.MediaController
import androidx.media3.session.SessionToken

/**
 * Debug builds only (this file lives in src/debug). Lets CI start playback without tapping:
 *   adb shell am broadcast -a com.spottventures.onus.DEBUG_PLAY \
 *     -n com.spottventures.onus/.player.DebugPlayReceiver --es url <https audio> --es title "Test"
 * It connects to PlaybackService like the app does, so the real notification shows.
 */
class DebugPlayReceiver : BroadcastReceiver() {

    override fun onReceive(context: Context, intent: Intent) {
        if (intent.action == ACTION_CAR) {
            pretendCar(context)
            return
        }
        if (intent.action == ACTION_BLEND) {
            blend(context, intent)
            return
        }
        if (intent.action == ACTION_RADIO) {
            // --es cmd pause|play|boundary|ears: the user's pause and play (through the session, like
            // the car), or a forced song boundary that must not start playback while paused.
            when (intent.getStringExtra("cmd")) {
                "pause" -> { control(context, false); return }
                "play" -> { control(context, true); return }
                "ears" -> { ears(context.applicationContext); return }
                "boundary" -> {
                    Handler(Looper.getMainLooper()).post {
                        val clock = RadioClock.debugInstance
                        if (clock == null) Log.i(TAG, "debug boundary: no radio clock") else clock.debugBoundary()
                    }
                    return
                }
            }
            // --es channel heavy: pick that channel first (saved, like the page's picker).
            intent.getStringExtra("channel")?.let {
                val ok = RadioChannelStore.select(context, it)
                Log.i(TAG, if (ok) "debug radio channel: $it" else "debug radio channel refused: $it")
            }
            // --es mode clock|stream|auto: force the radio mode for CI ("auto" clears it).
            intent.getStringExtra("mode")?.let {
                RadioClock.forceMode = if (it == "auto") null else it
                Log.i(TAG, "radio mode forced: $it")
            }
            startRadio(context)
            return
        }
        val url = intent.getStringExtra("url") ?: return
        if (!url.startsWith("https://")) {
            Log.w(TAG, "ignored: url must be https")
            return
        }
        val title = intent.getStringExtra("title") ?: "Test"
        val app = context.applicationContext
        val pending = goAsync()
        val token = SessionToken(app, ComponentName(app, PlaybackService::class.java))
        val future = MediaController.Builder(app, token).buildAsync()
        future.addListener({
            try {
                val controller = future.get()
                val item = MediaItem.Builder()
                    .setMediaId("debug-test")
                    .setUri(url)
                    .setMediaMetadata(
                        MediaMetadata.Builder()
                            .setTitle(title)
                            .setArtist("ONUS test")
                            .setIsPlayable(true)
                            .setIsBrowsable(false)
                            .build()
                    )
                    .setRequestMetadata(
                        MediaItem.RequestMetadata.Builder().setMediaUri(android.net.Uri.parse(url)).build()
                    )
                    .build()
                controller.setMediaItem(item)
                controller.prepare()
                controller.play()
                Log.i(TAG, "debug play started: $title")
                releaseSoon(future, pending)
            } catch (e: Exception) {
                Log.e(TAG, "debug play failed", e)
                MediaController.releaseFuture(future)
                pending.finish()
            }
        }, ContextCompat.getMainExecutor(app))
    }

    /**
     * Two songs in a row, from a moment before the first one ends (.github/scripts/android-blend.sh):
     *   -a com.spottventures.onus.DEBUG_BLEND --es one <id> --es two <id> --es urls "<https audio> <https audio>" --ei from <ms>
     */
    private fun blend(context: Context, intent: Intent) {
        val ids = listOf(intent.getStringExtra("one") ?: return, intent.getStringExtra("two") ?: return)
        val urls = (intent.getStringExtra("urls") ?: return).split(" ")
        if (urls.size != 2 || urls.any { !it.startsWith("https://") }) return
        val app = context.applicationContext
        val pending = goAsync()
        val future = MediaController.Builder(app, SessionToken(app, ComponentName(app, PlaybackService::class.java))).buildAsync()
        future.addListener({
            try {
                val c = future.get()
                c.setMediaItems(ids.mapIndexed { i, id -> pageSong(id, "Test ${i + 1}", "ONUS test", "", urls[i], false) }, 0, intent.getIntExtra("from", 0).toLong())
                c.prepare()
                c.play()
                Log.i(TAG, "debug blend started")
                releaseSoon(future, pending)
            } catch (e: Exception) {
                Log.e(TAG, "debug blend failed", e)
                MediaController.releaseFuture(future)
                pending.finish()
            }
        }, ContextCompat.getMainExecutor(app))
    }

    /** adb shell am broadcast -a com.spottventures.onus.DEBUG_RADIO -n com.spottventures.onus/.player.DebugPlayReceiver [--es mode clock|stream|auto] [--es channel <id>] */
    private fun startRadio(context: Context) {
        val app = context.applicationContext
        val pending = goAsync()
        val future = MediaController.Builder(app, SessionToken(app, ComponentName(app, PlaybackService::class.java))).buildAsync()
        future.addListener({
            try {
                val c = future.get()
                c.setMediaItem(MediaItem.Builder().setMediaId(BrowseTree.RADIO).build())
                c.prepare()
                c.play()
                Log.i(TAG, "debug radio started")
                releaseSoon(future, pending)
            } catch (e: Exception) {
                Log.e(TAG, "debug radio failed", e)
                MediaController.releaseFuture(future)
                pending.finish()
            }
        }, ContextCompat.getMainExecutor(app))
    }

    /** Writes what is heard five times a second, for .github/scripts/android-radio.py. */
    private fun ears(app: Context) {
        val main = Handler(Looper.getMainLooper())
        val listen = object : Runnable {
            override fun run() {
                val talk = if (HostVoice.get(app).talking) 1 else 0
                Log.i("OnusEar", "${System.currentTimeMillis()} ${RadioClock.debugInstance?.debugHear() ?: "none 0 0 0"} $talk")
                main.postDelayed(this, 200)
            }
        }
        main.post(listen)
    }

    /** Play or pause through a session controller, the same path as the car or the notification. */
    private fun control(context: Context, play: Boolean) {
        val app = context.applicationContext
        val pending = goAsync()
        val future = MediaController.Builder(app, SessionToken(app, ComponentName(app, PlaybackService::class.java))).buildAsync()
        future.addListener({
            try {
                val c = future.get()
                if (play) c.play() else c.pause()
                Log.i(TAG, if (play) "debug play pressed" else "debug pause pressed")
                releaseSoon(future, pending)
            } catch (e: Exception) {
                Log.e(TAG, "debug control failed", e)
                MediaController.releaseFuture(future)
                pending.finish()
            }
        }, ContextCompat.getMainExecutor(app))
    }

    /**
     * Stand-in for Android Auto connecting (the car's package cannot be faked from adb):
     *   adb shell am broadcast -a com.spottventures.onus.DEBUG_CAR -n com.spottventures.onus/.player.DebugPlayReceiver
     * Connects with the debug car hint and sends nothing; the service decides to start the radio.
     */
    private fun pretendCar(context: Context) {
        val app = context.applicationContext
        val pending = goAsync()
        val hints = android.os.Bundle().apply { putBoolean(DEBUG_CAR_HINT, true) }
        val future = MediaController.Builder(app, SessionToken(app, ComponentName(app, PlaybackService::class.java)))
            .setConnectionHints(hints).buildAsync()
        future.addListener({
            try {
                future.get()
                Log.i(TAG, "debug car connected")
                releaseSoon(future, pending)
            } catch (e: Exception) {
                Log.e(TAG, "debug car failed", e)
                MediaController.releaseFuture(future)
                pending.finish()
            }
        }, ContextCompat.getMainExecutor(app))
    }

    /**
     * The hook's controller is only a remote: once the commands are sent, let it go so it is not
     * left connected to the one ONUS session (the service keeps playing in the foreground).
     */
    private fun releaseSoon(future: com.google.common.util.concurrent.ListenableFuture<MediaController>, pending: PendingResult) {
        Handler(Looper.getMainLooper()).postDelayed({
            MediaController.releaseFuture(future)
            Log.i(TAG, "debug controller released")
            pending.finish()
        }, 1500)
    }

    companion object {
        private const val ACTION_BLEND = "com.spottventures.onus.DEBUG_BLEND"
        private const val ACTION_RADIO = "com.spottventures.onus.DEBUG_RADIO"
        private const val ACTION_CAR = "com.spottventures.onus.DEBUG_CAR"
        private const val TAG = "OnusDebugPlay"
    }
}
