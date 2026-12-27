package com.spottventures.onus.box

import android.app.Notification
import android.app.NotificationChannel
import android.app.NotificationManager
import android.app.PendingIntent
import android.app.Service
import android.content.Context
import android.content.Intent
import android.content.pm.ServiceInfo
import android.graphics.drawable.Icon
import android.os.Build
import android.os.IBinder
import android.util.Log
import androidx.core.app.ServiceCompat
import androidx.core.content.ContextCompat
import com.spottventures.onus.R
import com.spottventures.onus.box.BoxSound.State

/** The media service and notification for the small Suno player, see BoxPlay. It holds nothing: BoxPlay says what is so. */
class BoxService : Service() {

    override fun onBind(intent: Intent?): IBinder? = null

    override fun onStartCommand(intent: Intent?, flags: Int, startId: Int): Int {
        running = this
        when (intent?.action) {
            PAUSE -> BoxPlay.pause()
            PLAY -> BoxPlay.play()
            STOP -> BoxPlay.stop()
        }
        // Android wants the notification even when the box closed again before the service was up.
        front()
        if (!BoxPlay.awake) leave()
        return START_NOT_STICKY
    }

    private fun front() {
        try {
            ServiceCompat.startForeground(this, NOTE, note(), if (Build.VERSION.SDK_INT >= 29) ServiceInfo.FOREGROUND_SERVICE_TYPE_MEDIA_PLAYBACK else 0)
        } catch (e: IllegalStateException) {
            Log.w(TAG, "not allowed to stay on now: ${e.message}")
        }
    }

    private fun leave() {
        running = null
        ServiceCompat.stopForeground(this, ServiceCompat.STOP_FOREGROUND_REMOVE)
        stopSelf()
    }

    /** Swiped away: the page goes, and Suno's player with it. */
    override fun onTaskRemoved(rootIntent: Intent?) {
        BoxPlay.gone()
        leave()
    }

    override fun onDestroy() {
        if (running === this) running = null
        super.onDestroy()
    }

    private fun note(): Notification {
        getSystemService(NotificationManager::class.java).createNotificationChannel(
            NotificationChannel(CHANNEL, getString(R.string.box_channel), NotificationManager.IMPORTANCE_LOW).apply { lockscreenVisibility = Notification.VISIBILITY_PUBLIC }
        )
        val b = Notification.Builder(this, CHANNEL)
            .setSmallIcon(R.drawable.ic_tab_radio)
            .setVisibility(Notification.VISIBILITY_PUBLIC)
            .setCategory(Notification.CATEGORY_TRANSPORT)
            .setShowWhen(false)
            .setOngoing(true)
            .setContentIntent(BoxPlay.openApp(this))
            .setDeleteIntent(command(STOP))
        val data = BoxPlay.session?.controller?.metadata
        b.setContentTitle(data?.getString(android.media.MediaMetadata.METADATA_KEY_TITLE) ?: getString(R.string.app_name))
        b.setContentText(getString(R.string.box_from))
        data?.getBitmap(android.media.MediaMetadata.METADATA_KEY_ALBUM_ART)?.let { b.setLargeIcon(it) }
        // Newer phones draw their buttons from the session instead (BoxPlay.tell).
        when (BoxPlay.state) {
            State.ON, State.OPENING -> b.addAction(button(androidx.media3.session.R.drawable.media3_icon_pause, R.string.box_pause, PAUSE))
            State.HELD -> b.addAction(button(androidx.media3.session.R.drawable.media3_icon_play, R.string.box_play, PLAY))
            else -> Unit
        }
        b.addAction(button(androidx.media3.session.R.drawable.media3_icon_stop, R.string.box_stop, STOP))
        val style = Notification.MediaStyle().setShowActionsInCompactView(0)
        BoxPlay.session?.let { style.setMediaSession(it.sessionToken) }
        b.setStyle(style)
        if (Build.VERSION.SDK_INT >= 31) b.setForegroundServiceBehavior(Notification.FOREGROUND_SERVICE_IMMEDIATE)
        return b.build()
    }

    private fun button(icon: Int, words: Int, action: String) = Notification.Action.Builder(Icon.createWithResource(this, icon), getString(words), command(action)).build()

    private fun command(action: String): PendingIntent =
        PendingIntent.getService(this, 0, Intent(this, BoxService::class.java).setAction(action), PendingIntent.FLAG_UPDATE_CURRENT or PendingIntent.FLAG_IMMUTABLE)

    companion object {
        private const val TAG = "OnusBox"
        private const val CHANNEL = "onus_box"
        private const val NOTE = 7101
        private const val PAUSE = "com.spottventures.onus.BOX_PAUSE"
        private const val PLAY = "com.spottventures.onus.BOX_PLAY"
        private const val STOP = "com.spottventures.onus.BOX_STOP"
        private var running: BoxService? = null

        val up get() = running != null

        /** Always asked for while ONUS is on the screen, or while the service runs already. */
        fun start(ctx: Context) {
            running?.let { it.front(); return }
            try {
                ContextCompat.startForegroundService(ctx, Intent(ctx, BoxService::class.java))
            } catch (e: IllegalStateException) {
                Log.w(TAG, "not allowed to start now: ${e.message}")
            }
        }

        fun refresh() {
            running?.front()
        }

        fun end() {
            running?.leave()
        }
    }
}
