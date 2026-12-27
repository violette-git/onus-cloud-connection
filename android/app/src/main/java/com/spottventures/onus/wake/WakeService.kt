package com.spottventures.onus.wake

import android.app.Notification
import android.app.NotificationChannel
import android.app.NotificationManager
import android.app.PendingIntent
import android.app.Service
import android.content.ComponentName
import android.content.Context
import android.content.Intent
import android.content.pm.ServiceInfo
import android.media.AudioAttributes
import android.media.AudioFocusRequest
import android.media.AudioManager
import android.net.ConnectivityManager
import android.os.Handler
import android.os.IBinder
import android.os.Looper
import android.os.PowerManager
import android.os.SystemClock
import android.os.UserManager
import android.util.Log
import androidx.core.app.NotificationCompat
import androidx.core.app.ServiceCompat
import androidx.core.content.ContextCompat
import androidx.media3.common.MediaItem
import androidx.media3.common.Player
import androidx.media3.session.MediaController
import androidx.media3.session.SessionToken
import com.google.common.util.concurrent.ListenableFuture
import com.spottventures.onus.MainActivity
import com.spottventures.onus.R
import com.spottventures.onus.player.BrowseTree
import com.spottventures.onus.player.CarLibrary
import com.spottventures.onus.player.PlaybackService
import com.spottventures.onus.player.UserPlay
import com.spottventures.onus.player.pageSong
import com.spottventures.onus.player.playbackService

/**
 * The wake-up song while it rings: keeps the phone awake, shows Stop and Snooze, starts the music in the player and watches
 * it. When nothing has sounded for 20 seconds it plays the soft tone instead, and the music takes over if it still comes.
 * Everything here runs on the main thread, except reading a playlist.
 */
class WakeService : Service() {

    private val main = Handler(Looper.getMainLooper())
    private val tone = WakeTone()
    private var lock: PowerManager.WakeLock? = null
    private var focus: AudioFocusRequest? = null
    private var future: ListenableFuture<MediaController>? = null
    private var controller: MediaController? = null
    private var startedAt = 0L
    private var quietSince = 0L
    private var toneSince = 0L
    private var toneRise = 0L
    /** The music was heard at least once. */
    private var heard = false
    /** A phone call: silent until it is over. */
    private var hushed = false

    override fun onBind(intent: Intent?): IBinder? = null

    override fun onStartCommand(intent: Intent?, flags: Int, startId: Int): Int {
        when (intent?.action) {
            STOP -> end(pause = true)
            SNOOZE -> {
                WakeAlarm.snooze(this)
                end(pause = true)
            }
            else -> ring()
        }
        return START_NOT_STICKY
    }

    private fun ring() {
        val plan = WakeAlarm.plan(this)
        makeChannel()
        ServiceCompat.startForeground(this, NOTE, note(plan, false), if (android.os.Build.VERSION.SDK_INT >= 29) ServiceInfo.FOREGROUND_SERVICE_TYPE_MEDIA_PLAYBACK else 0)
        Log.i(TAG, "wake: ringing")
        letGo()
        val now = SystemClock.elapsedRealtime()
        startedAt = now
        quietSince = now
        heard = false
        hushed = false
        ringing = true
        lock = getSystemService(PowerManager::class.java).newWakeLock(PowerManager.PARTIAL_WAKE_LOCK, "onus:wake").apply { acquire(LONGEST_MS + 60_000L) }
        askFocus()
        // Right after a restart, before the code is typed, there is no sign-in, no player and no list to read.
        if (plan == null || !getSystemService(UserManager::class.java).isUserUnlocked) startTone("the phone is locked since it started")
        else {
            if (getSystemService(ConnectivityManager::class.java).activeNetwork == null) startTone("no connection")
            startMusic(plan)
        }
        main.post(tick)
        changed?.invoke()
    }

    /** Forgets the ring before this one. */
    private fun letGo() {
        main.removeCallbacks(tick)
        stopTone()
        lock?.let { if (it.isHeld) it.release() }
        lock = null
        focus?.let { getSystemService(AudioManager::class.java).abandonAudioFocusRequest(it) }
        focus = null
        val old = future
        future = null
        controller = null
        // The last command (pause) has to reach the player before its remote goes.
        if (old != null) Handler(Looper.getMainLooper()).postDelayed({ MediaController.releaseFuture(old) }, 1_500)
    }

    private fun askFocus() {
        val request = AudioFocusRequest.Builder(AudioManager.AUDIOFOCUS_GAIN)
            .setAudioAttributes(AudioAttributes.Builder().setUsage(AudioAttributes.USAGE_ALARM).setContentType(AudioAttributes.CONTENT_TYPE_MUSIC).build())
            .setOnAudioFocusChangeListener({ change ->
                when (change) {
                    AudioManager.AUDIOFOCUS_GAIN -> hush(false)
                    AudioManager.AUDIOFOCUS_LOSS_TRANSIENT -> hush(true)
                    // Another app plays now, so someone is up.
                    AudioManager.AUDIOFOCUS_LOSS -> end(pause = true)
                }
            }, main)
            .build()
        focus = request
        getSystemService(AudioManager::class.java).requestAudioFocus(request)
    }

    private fun hush(on: Boolean) {
        hushed = on
        playbackService?.wakeHush(on)
    }

    private fun startMusic(plan: WakePlan) {
        val mine = MediaController.Builder(this, SessionToken(this, ComponentName(this, PlaybackService::class.java))).buildAsync()
        future = mine
        mine.addListener({
            val c = try { mine.get() } catch (e: Exception) { null }
            if (c == null || future !== mine) return@addListener
            controller = c
            playbackService?.wakeBegin()
            val station = MediaItem.Builder().setMediaId(if (plan.kind == "station" && plan.id.isNotEmpty()) BrowseTree.CHANNEL_PREFIX + plan.id else BrowseTree.RADIO).build()
            when (plan.kind) {
                "song" -> play(c, listOf(pageSong(plan.id, plan.name, plan.artist, plan.art, plan.audio, false)))
                "liked", "playlist" -> Thread {
                    val songs = try {
                        CarLibrary.songs(this, plan.kind, plan.id.takeIf { plan.kind == "playlist" })
                    } catch (e: Exception) {
                        Log.w(TAG, "wake: the list did not load: ${e.message}")
                        emptyList()
                    }
                    // Signed out, an empty list, or none that can play: the radio is always on.
                    main.post { if (future === mine) play(c, songs.shuffled().ifEmpty { listOf(station) }) }
                }.start()
                else -> play(c, listOf(station))
            }
        }, ContextCompat.getMainExecutor(this))
    }

    private fun play(c: MediaController, items: List<MediaItem>) {
        c.setMediaItems(items, 0, 0L)
        // One song goes round until someone is up. The radio takes no repeat.
        if (items.size > 1 || items[0].mediaId.startsWith(CarLibrary.SONG_PREFIX) || items[0].localConfiguration != null) c.repeatMode = Player.REPEAT_MODE_ALL
        c.prepare()
        c.play()
        Log.i(TAG, "wake: asked for ${items.size} ${if (items.size == 1) "item" else "items"}")
    }

    private val tick: Runnable = object : Runnable {
        override fun run() {
            val now = SystemClock.elapsedRealtime()
            if (controller?.isPlaying == true) {
                if (!heard) Log.i(TAG, "wake: music plays")
                heard = true
                quietSince = 0L
                if (tone.on) stopTone()
            } else {
                if (quietSince == 0L) quietSince = now
                // Paused on the lock screen, in the car or with a headset: they are up.
                if (heard && !UserPlay.wants) { end(pause = false); return }
                if (now - quietSince > WakeRules.QUIET_MS) startTone("nothing played for 20 seconds")
            }
            if (tone.on) {
                tone.volume(if (hushed) 0f else WakeRules.level(now - toneRise))
                if (now - toneSince > TONE_MS) { end(pause = true); return }
            }
            // The music just goes on after this; only the alarm around it ends.
            if (now - startedAt > LONGEST_MS) { end(pause = false); return }
            main.postDelayed(this, 500)
        }
    }

    private fun startTone(why: String) {
        if (tone.on) return
        Log.i(TAG, "wake: tone, $why")
        toneSince = SystemClock.elapsedRealtime()
        // A tone in the middle of a morning goes on from the loudness the music had.
        toneRise = if (startedAt > 0) startedAt else toneSince
        tone.start(if (hushed) 0f else WakeRules.level(toneSince - toneRise))
        tell(true)
    }

    private fun stopTone() {
        if (!tone.on) return
        tone.stop()
        tell(false)
    }

    private fun end(pause: Boolean) {
        Log.i(TAG, "wake: over")
        if (pause) controller?.pause()
        ringing = false
        letGo()
        ServiceCompat.stopForeground(this, ServiceCompat.STOP_FOREGROUND_REMOVE)
        stopSelf()
        changed?.invoke()
    }

    override fun onDestroy() {
        if (ringing) {
            ringing = false
            letGo()
            changed?.invoke()
        }
        super.onDestroy()
    }

    /* ---- the notification ---- */

    private fun makeChannel() {
        val channel = NotificationChannel(CHANNEL, getString(R.string.wake_channel), NotificationManager.IMPORTANCE_HIGH)
        // The music is the sound.
        channel.setSound(null, null)
        channel.enableVibration(false)
        channel.lockscreenVisibility = Notification.VISIBILITY_PUBLIC
        getSystemService(NotificationManager::class.java).createNotificationChannel(channel)
    }

    private fun tell(toneOn: Boolean) {
        if (ringing) getSystemService(NotificationManager::class.java).notify(NOTE, note(WakeAlarm.plan(this), toneOn))
    }

    private fun note(plan: WakePlan?, toneOn: Boolean): Notification {
        val name = plan?.name?.takeIf { it.isNotEmpty() } ?: getString(R.string.wake_radio)
        val open = PendingIntent.getActivity(this, 0, Intent(this, MainActivity::class.java), PendingIntent.FLAG_UPDATE_CURRENT or PendingIntent.FLAG_IMMUTABLE)
        return NotificationCompat.Builder(this, CHANNEL)
            .setSmallIcon(R.drawable.ic_push)
            .setContentTitle(getString(R.string.wake_title))
            .setContentText(if (toneOn) getString(R.string.wake_tone, name) else name)
            .setCategory(NotificationCompat.CATEGORY_ALARM)
            .setPriority(NotificationCompat.PRIORITY_MAX)
            .setVisibility(NotificationCompat.VISIBILITY_PUBLIC)
            .setForegroundServiceBehavior(NotificationCompat.FOREGROUND_SERVICE_IMMEDIATE)
            .setOngoing(true)
            .setContentIntent(open)
            // Newer phones let this be swiped away. That must not leave an alarm nobody can stop, nor end it for good.
            .setDeleteIntent(command(SNOOZE))
            .addAction(0, getString(R.string.wake_stop), command(STOP))
            .addAction(0, getString(R.string.wake_snooze), command(SNOOZE))
            .build()
    }

    private fun command(action: String): PendingIntent =
        PendingIntent.getService(this, 0, intent(this, action), PendingIntent.FLAG_UPDATE_CURRENT or PendingIntent.FLAG_IMMUTABLE)

    companion object {
        private const val TAG = "OnusWake"
        private const val CHANNEL = "onus_wake"
        private const val NOTE = 7001
        const val STOP = "com.spottventures.onus.WAKE_STOP"
        const val SNOOZE = "com.spottventures.onus.WAKE_SNOOZE"
        /** The tone gives up after this long, like a clock app. */
        private const val TONE_MS = 10 * 60_000L
        /** After this long the music is just music. */
        private const val LONGEST_MS = 30 * 60_000L

        /** It rings now (main thread only). */
        var ringing = false
            private set
        /** The page wants to hear when it starts and ends. */
        var changed: (() -> Unit)? = null

        fun intent(ctx: Context, action: String): Intent = Intent(ctx, WakeService::class.java).setAction(action)
    }
}
