package com.spottventures.onus.player

import android.content.BroadcastReceiver
import android.content.ComponentName
import android.content.Context
import android.content.Intent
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
        if (intent.action == ACTION_RADIO) {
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
            } catch (e: Exception) {
                Log.e(TAG, "debug play failed", e)
            } finally {
                pending.finish()
            }
        }, ContextCompat.getMainExecutor(app))
    }

    /** adb shell am broadcast -a com.spottventures.onus.DEBUG_RADIO -n com.spottventures.onus/.player.DebugPlayReceiver */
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
            } catch (e: Exception) {
                Log.e(TAG, "debug radio failed", e)
            } finally {
                pending.finish()
            }
        }, ContextCompat.getMainExecutor(app))
    }

    companion object {
        private const val ACTION_RADIO = "com.spottventures.onus.DEBUG_RADIO"
        private const val TAG = "OnusDebugPlay"
    }
}
