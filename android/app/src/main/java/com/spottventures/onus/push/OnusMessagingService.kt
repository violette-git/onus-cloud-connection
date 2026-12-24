package com.spottventures.onus.push

import android.app.NotificationChannel
import android.app.NotificationManager
import android.app.PendingIntent
import android.content.Context
import android.content.Intent
import android.net.Uri
import androidx.core.app.NotificationCompat
import com.google.firebase.messaging.FirebaseMessagingService
import com.google.firebase.messaging.RemoteMessage
import com.spottventures.onus.MainActivity
import com.spottventures.onus.R

/**
 * Receives pushes from supabase/functions/send-push. They carry data only ({ title, body, path, channel, tag }),
 * so the app always draws the notification itself and a tap goes through the onus://open/<path> deep link.
 */
class OnusMessagingService : FirebaseMessagingService() {

    override fun onRegistered(installationId: String) {
        PushState.tokenChanged(this, installationId)
    }

    override fun onMessageReceived(message: RemoteMessage) {
        // Off, or signed out while the server could not be reached: show nothing.
        if (!PushState.read(this).on) return
        val data = message.data
        val title = data["title"]
        if (title.isNullOrEmpty()) return

        createChannels(this)
        val open = Intent(Intent.ACTION_VIEW, Uri.parse("onus://open" + safePushPath(data["path"])), this, MainActivity::class.java)
            .addFlags(Intent.FLAG_ACTIVITY_NEW_TASK)
        val tap = PendingIntent.getActivity(this, 0, open, PendingIntent.FLAG_UPDATE_CURRENT or PendingIntent.FLAG_IMMUTABLE)
        val body = data["body"] ?: ""
        val note = NotificationCompat.Builder(this, if (data["channel"] == "music") CHANNEL_MUSIC else CHANNEL_MESSAGES)
            .setSmallIcon(R.drawable.ic_push)
            .setContentTitle(title)
            .setContentText(body)
            .setStyle(NotificationCompat.BigTextStyle().bigText(body))
            .setContentIntent(tap)
            .setAutoCancel(true)
            .build()
        // The tag is the ONUS notification's id, so the same one sent twice shows once.
        getSystemService(NotificationManager::class.java).notify(data["tag"], 1, note)
    }

    companion object {
        private const val CHANNEL_MESSAGES = "onus_messages"
        private const val CHANNEL_MUSIC = "onus_new_music"

        /** The two kinds a person can switch off one by one in the phone's own settings. Safe to call again. */
        fun createChannels(context: Context) {
            context.getSystemService(NotificationManager::class.java).createNotificationChannels(
                listOf(
                    NotificationChannel(CHANNEL_MESSAGES, context.getString(R.string.push_channel_messages), NotificationManager.IMPORTANCE_DEFAULT),
                    NotificationChannel(CHANNEL_MUSIC, context.getString(R.string.push_channel_music), NotificationManager.IMPORTANCE_DEFAULT)
                )
            )
        }
    }
}
