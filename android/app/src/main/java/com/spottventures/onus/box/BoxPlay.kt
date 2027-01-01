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
    private const val TIDY_MS = 700L
    /** A "stop" this soon after a song opened is the phone tidying up, not a person. Its Stop button comes another way. */
    private const val SETTLE_MS = 3_000L
    private const val SILENT_MS = 4_000L
    /** The web view shuts its sound about ten seconds after a pause. Silence later than this has another reason. */
    private const val FORGET_MS = 14_000L

    private val main = Handler(Looper.getMainLooper())
    private val art = Executors.newSingleThreadExecutor()
    private val sound = BoxSound<AudioPlaybackConfiguration>()
    private var app: Context? = null
    var title = ""
        private set
    private var cover: Bitmap? = null
    private var picked: (() -> Unit)? = null
    /** Only a bare notification so far. */
    private var plain = false
    private var turn = 0
    private var held = false
    /** When the listener pressed play outside the app, until the song is heard or was asked a second time. 0 is not waiting. */
    private var released = 0L
    private var watching = false
    private var lock: PowerManager.WakeLock? = null
    private var shown: State? = null
    /** When the box now open was opened. Tells one from the next. */
    var openedAt = 0L
        private set

    var session: MediaSession? = null
        private set

    /** ONUS is on the screen. */
    var visible = false
        set(v) {
            field = v
            if (!v && plain) shown = null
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
        released = 0L
        openedAt = now
        sound.open(active(), now)
        watch(true)
        picked = { loadCover(songId, picture) }
        shown = null
        show()
        Log.i(TAG, "open")
    }

    /**
     * The page took the box away. What the phone shows goes a moment later: mostly the next song opens at once, and the
     * phone's own media panel answers a session that vanishes with "stop", which would land on that next song.
     */
    fun closed() {
        if (app == null || sound.state == State.CLOSED) return
        sound.close()
        turn++
        released = 0L
        main.postDelayed(tidy, TIDY_MS)
        Log.i(TAG, "closed")
    }

    /** Not before the box is really gone from the page: with the sound back it would start again. */
    private val tidy = Runnable {
        if (sound.state != State.CLOSED) return@Runnable
        show()
        watch(false)
        giveBack()
    }

    /** The screen is gone for good, and the page with it. */
    fun gone() {
        closed()
        if (app == null) return
        main.removeCallbacks(tidy)
        tidy.run()
        session?.release()
        session = null
        shown = null
    }

    /* ---- the listener: notification, lock screen, headset ---- */

    fun pause() {
        if (held || !sound.awake || sound.state == State.QUIET) return
        released = 0L
        held = audio.requestAudioFocus(ask) == AudioManager.AUDIOFOCUS_REQUEST_GRANTED
        Log.i(TAG, "pause, held=$held")
        if (held) sound.hold(now)
        show()
    }

    fun play() {
        if (!held) return
        Log.i(TAG, "play")
        giveBack()
        sound.release(now)
        released = now
        show()
    }

    fun stop() {
        if (sound.state == State.CLOSED) return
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

    /**
     * Play was pressed and nothing sounds. That happens when another app's chirp came just before the pause: the web view
     * takes the sound it gets back only as the end of that chirp. Asking and giving back once more starts it.
     */
    private fun askAgain() {
        if (released == 0L || held) return
        val silent = sound.state == State.QUIET || sound.state == State.OPENING && now - released > SILENT_MS
        if (now - released > FORGET_MS) released = 0L
        if (!silent || released == 0L) return
        released = 0L
        Log.i(TAG, "play did not take, once more")
        if (audio.requestAudioFocus(ask) != AudioManager.AUDIOFOCUS_REQUEST_GRANTED) return
        held = true
        sound.hold(now)
        main.postDelayed({
            if (held && sound.state == State.HELD) {
                giveBack()
                sound.release(now)
                show()
            }
        }, 700)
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
        val call = mode == AudioManager.MODE_IN_CALL || mode == AudioManager.MODE_IN_COMMUNICATION || mode == AudioManager.MODE_RINGTONE
        sound.look(playing ?: active(), visible, call, now)
        if (call) released = 0L else askAgain()
        show()
    }

    /* ---- what the phone shows ---- */

    private fun makeSession() = MediaSession(app!!, "ONUS box").apply {
        setCallback(object : MediaSession.Callback() {
            override fun onPlay() = this@BoxPlay.play()
            override fun onPause() = this@BoxPlay.pause()
            override fun onStop() { if (now - openedAt > SETTLE_MS) this@BoxPlay.stop() }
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
                .setState(if (mode == State.ON || mode == State.OPENING) PlaybackState.STATE_PLAYING else if (mode == State.CLOSED) PlaybackState.STATE_NONE else PlaybackState.STATE_PAUSED, PlaybackState.PLAYBACK_POSITION_UNKNOWN, 1f)
                .build()
        )
        s.isActive = sound.awake
    }

    /** The service, its notification and the phone's own idea of what plays, all in line with the state. */
    private fun show() {
        if (sound.state == shown) return
        // The first moments belong to Suno's page: with the cover and the phone's media panel loading beside it, its song
        // sometimes never started by itself. So those two wait for the first sound, or for ONUS to be left. The service does
        // not wait, because Android 17 only lets music go on from one that started with ONUS on the screen.
        plain = sound.state == State.OPENING && session == null && visible
        if (sound.awake && !plain) {
            if (session == null) session = makeSession()
            picked?.invoke()
            picked = null
        }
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
