package com.spottventures.onus.box

import android.app.PendingIntent
import android.content.BroadcastReceiver
import android.content.Context
import android.content.Intent
import android.content.IntentFilter
import android.graphics.Bitmap
import android.graphics.BitmapFactory
import android.media.AudioAttributes
import android.media.AudioFocusRequest
import android.media.AudioManager
import android.media.AudioPlaybackConfiguration
import android.media.MediaMetadata
import android.media.session.MediaSession
import android.media.session.PlaybackState
import android.os.Handler
import android.os.Looper
import android.os.PowerManager
import android.os.SystemClock
import android.util.Log
import androidx.core.content.ContextCompat
import com.spottventures.onus.MainActivity
import com.spottventures.onus.R
import com.spottventures.onus.box.BoxSound.State
import com.spottventures.onus.player.CoverArt
import com.spottventures.onus.player.SongArt
import java.util.concurrent.Executors

/**
 * Keeps the small Suno player going when ONUS is not on the screen (src/app/EmbedDock.tsx, src/native/onusBox.ts).
 * It is Suno's own player, in the page, with its own sound: nothing here reads, records or changes that. What was missing is
 * what Android asks of any app that plays on in the background: a media service with a notification (BoxService). Without one
 * Android freezes ONUS moments after it leaves the screen, and the song with it.
 *
 * That player takes no orders, so pause and play go the way a phone call does it: ONUS asks for the phone's sound, which
 * makes the web view pause, and gives it back. Everything here runs on the main thread.
 */
object BoxPlay {
    private const val TAG = "OnusBox"
    private const val LOOK_MS = 5_000L
    private const val STOP = "stop"

    private val main = Handler(Looper.getMainLooper())
    private val art = Executors.newSingleThreadExecutor()
    private val sound = BoxSound<AudioPlaybackConfiguration>()
    private var app: Context? = null
    private var title = ""
    private var cover: Bitmap? = null
    private var turn = 0
    private var held = false
    private var watching = false
    private var lock: PowerManager.WakeLock? = null
    private var shown: State? = null

    var session: MediaSession? = null
        private set

    /** ONUS is on the screen. */
    var visible = false
        set(v) {
            field = v
            look()
        }

    /** The page has to close the box (OnusBoxPlugin). */
    var close: (() -> Unit)? = null

    val awake get() = sound.awake
    val state get() = sound.state

    private val audio get() = app!!.getSystemService(AudioManager::class.java)
    private val now get() = SystemClock.elapsedRealtime()

    /* ---- the page ---- */

    fun open(ctx: Context, name: String, songId: String?, picture: String?) {
        app = ctx.applicationContext
        CoverArt.appContext = app
        giveBack()
        title = name
        cover = null
        sound.open(active(), now)
        watch(true)
        if (session == null) session = makeSession()
        loadCover(songId, picture)
        shown = null
        show()
        Log.i(TAG, "open")
    }

    fun closed() {
        if (app == null || sound.state == State.CLOSED) return
        sound.close()
        turn++
        show()
        watch(false)
        // Not at once: the page may still be taking the box away, and with the sound back it would start again.
        if (held) main.postDelayed({ if (sound.state == State.CLOSED) giveBack() }, 700)
        session?.release()
        session = null
        Log.i(TAG, "closed")
    }

    /* ---- the listener: notification, lock screen, headset ---- */

    fun pause() {
        if (held || !sound.awake || sound.state == State.QUIET) return
        held = audio.requestAudioFocus(ask) == AudioManager.AUDIOFOCUS_REQUEST_GRANTED
        Log.i(TAG, "pause, held=$held")
        if (held) sound.hold(now)
        show()
    }

    fun play() {
        if (!held) return
        Log.i(TAG, "play")
        // Given back twice in one breath. When a chirp from another app came just before the pause, the web view takes the
        // first time only as the end of that chirp and stays paused. Otherwise the second one is not heard.
        audio.abandonAudioFocusRequest(ask)
        audio.requestAudioFocus(ask)
        giveBack()
        sound.release(now)
        show()
    }

    fun stop() {
        Log.i(TAG, "stop")
        // The page takes the box away and then says so (closed). The sound is held meanwhile, so it stops at once.
        pause()
        close?.invoke() ?: closed()
    }

    private val ask by lazy {
        AudioFocusRequest.Builder(AudioManager.AUDIOFOCUS_GAIN_TRANSIENT)
            .setAudioAttributes(AudioAttributes.Builder().setUsage(AudioAttributes.USAGE_MEDIA).setContentType(AudioAttributes.CONTENT_TYPE_MUSIC).build())
            .setOnAudioFocusChangeListener({ change ->
                // Lost for good: on the screen it is a press on play in the box itself, elsewhere another app's music.
                if (change == AudioManager.AUDIOFOCUS_LOSS && held) {
                    giveBack()
                    if (visible) sound.release(now) else sound.lost(now)
                    look()
                }
            }, main)
            .build()
    }

    private fun giveBack() {
        if (held) audio.abandonAudioFocusRequest(ask)
        held = false
    }

    /* ---- what sounds ---- */

    private fun music(all: List<AudioPlaybackConfiguration>) = all.filter {
        it.audioAttributes.usage == AudioAttributes.USAGE_MEDIA || it.audioAttributes.usage == AudioAttributes.USAGE_UNKNOWN
    }.toSet()

    private fun active() = music(audio.activePlaybackConfigurations)

    private val players = object : AudioManager.AudioPlaybackCallback() {
        override fun onPlaybackConfigChanged(configs: MutableList<AudioPlaybackConfiguration>) = look(music(configs))
    }

    private val again = object : Runnable {
        override fun run() {
            look()
            if (watching) main.postDelayed(this, LOOK_MS)
        }
    }

    /** Headphones pulled out: the web view would go on through the speaker. */
    private val noisy = object : BroadcastReceiver() {
        override fun onReceive(context: Context?, intent: Intent?) = pause()
    }

    private fun watch(on: Boolean) {
        if (on == watching) return
        watching = on
        main.removeCallbacks(again)
        if (on) {
            audio.registerAudioPlaybackCallback(players, main)
            ContextCompat.registerReceiver(app!!, noisy, IntentFilter(AudioManager.ACTION_AUDIO_BECOMING_NOISY), ContextCompat.RECEIVER_NOT_EXPORTED)
            main.postDelayed(again, LOOK_MS)
        } else {
            audio.unregisterAudioPlaybackCallback(players)
            app!!.unregisterReceiver(noisy)
        }
    }

    private fun look(playing: Set<AudioPlaybackConfiguration>? = null) {
        if (app == null || sound.state == State.CLOSED) return
        val mode = audio.mode
        sound.look(playing ?: active(), visible, mode == AudioManager.MODE_IN_CALL || mode == AudioManager.MODE_IN_COMMUNICATION || mode == AudioManager.MODE_RINGTONE, now)
        show()
    }

    /* ---- what the phone shows ---- */

    private fun makeSession() = MediaSession(app!!, "ONUS box").apply {
        setCallback(object : MediaSession.Callback() {
            override fun onPlay() = this@BoxPlay.play()
            override fun onPause() = this@BoxPlay.pause()
            override fun onStop() = this@BoxPlay.stop()
            override fun onCustomAction(action: String, extras: android.os.Bundle?) { if (action == STOP) this@BoxPlay.stop() }
        }, main)
        setSessionActivity(openApp(app!!))
    }

    fun openApp(ctx: Context): PendingIntent =
        PendingIntent.getActivity(ctx, 0, Intent(ctx, MainActivity::class.java), PendingIntent.FLAG_IMMUTABLE or PendingIntent.FLAG_UPDATE_CURRENT)

    private fun loadCover(songId: String?, picture: String?) {
        val mine = ++turn
        val from = picture?.takeIf { CoverArt.allowed(it) } ?: SongArt.card(songId) ?: return
        val ctx = app!!
        art.execute {
            val map = try { BitmapFactory.decodeFile(SongArt.file(ctx, SongArt.uri(from, songId, false)).path, BitmapFactory.Options().apply { inSampleSize = 2 }) } catch (e: Exception) { null }
            main.post { if (map != null && mine == turn) { cover = map; tell(); BoxService.refresh() } }
        }
    }

    private fun tell() {
        val s = session ?: return
        val mode = sound.state
        s.setMetadata(
            MediaMetadata.Builder()
                .putString(MediaMetadata.METADATA_KEY_TITLE, title)
                .putString(MediaMetadata.METADATA_KEY_ARTIST, app!!.getString(R.string.box_from))
                .apply { cover?.let { putBitmap(MediaMetadata.METADATA_KEY_ALBUM_ART, it) } }
                .build()
        )
        // Play shows only where ONUS can really start it again. No place in the song: Suno's player doesn't tell.
        val can = PlaybackState.ACTION_STOP or when (mode) {
            State.ON, State.OPENING -> PlaybackState.ACTION_PAUSE or PlaybackState.ACTION_PLAY_PAUSE
            State.HELD -> PlaybackState.ACTION_PLAY or PlaybackState.ACTION_PLAY_PAUSE
            else -> 0L
        }
        s.setPlaybackState(
            PlaybackState.Builder()
                .setActions(can)
                .addCustomAction(STOP, app!!.getString(R.string.box_stop), androidx.media3.session.R.drawable.media3_icon_stop)
                .setState(if (mode == State.ON || mode == State.OPENING) PlaybackState.STATE_PLAYING else PlaybackState.STATE_PAUSED, PlaybackState.PLAYBACK_POSITION_UNKNOWN, 1f)
                .build()
        )
        s.isActive = sound.awake
    }

    /** The service, its notification and the phone's own idea of what plays, all in line with the state. */
    private fun show() {
        if (sound.state == shown) return
        Log.i(TAG, "state $shown -> ${sound.state}, visible=$visible")
        shown = sound.state
        tell()
        keepCpu(sound.state == State.ON || sound.state == State.OPENING || sound.state == State.QUIET)
        if (sound.awake) BoxService.start(app!!) else BoxService.end()
    }

    private fun keepCpu(on: Boolean) {
        if (on && lock == null) lock = app!!.getSystemService(PowerManager::class.java).newWakeLock(PowerManager.PARTIAL_WAKE_LOCK, "onus:box").apply { acquire() }
        if (!on) {
            lock?.let { if (it.isHeld) it.release() }
            lock = null
        }
    }
}
