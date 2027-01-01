package com.spottventures.onus.player

import android.content.Context
import android.net.Uri
import android.os.Handler
import android.os.Looper
import android.os.SystemClock
import android.util.Log
import androidx.media3.common.MediaItem
import androidx.media3.common.MediaMetadata
import androidx.media3.common.PlaybackException
import androidx.media3.common.Player
import androidx.media3.exoplayer.ExoPlayer
import com.spottventures.onus.BuildConfig
import java.io.File
import java.net.HttpURLConnection
import java.net.URL
import java.util.concurrent.Executors
import kotlin.math.abs

/** Radio host settings kept on this phone. */
data class VoiceSettings(
    val enabled: Boolean = true,
    val fadeOutMs: Long = 1500,
    val fadeInMs: Long = 800
)

/**
 * The ONUS radio hosts. The line for each break is an mp3 from the ONUS site
 * (/radio/host-break, the same file the website plays), fetched while the song before it plays. It is said
 * by a small player of its own, so the next song can come in under the last words. The same file is also in
 * the song queue, silent, so the notification and Android Auto show the host's name while they talk. The phone's own text to speech is not used: with no file, the break is quiet.
 */
class HostVoice private constructor(private val ctx: Context) {

    private val main = Handler(Looper.getMainLooper())
    private val net = Executors.newSingleThreadExecutor()
    // A new file name: the old one held the phone voice's settings, and "off" there was about that voice.
    private val prefs = ctx.getSharedPreferences("onus_radio_hosts", Context.MODE_PRIVATE)
    private val dir = File(ctx.cacheDir, "hosts")
    /** Lines being fetched now, by file name, with who is waiting (main thread only). */
    private val pending = HashMap<String, MutableList<(File?) -> Unit>>()
    private var lastKey: String? = null

    init {
        // Rendered lines of the old phone voice.
        net.execute { File(ctx.cacheDir, "vesper").deleteRecursively() }
    }

    fun settings(): VoiceSettings = VoiceSettings(
        enabled = prefs.getBoolean("enabled", true),
        fadeOutMs = prefs.getLong("fadeOutMs", 1500),
        fadeInMs = prefs.getLong("fadeInMs", 800)
    )

    fun save(s: VoiceSettings) {
        prefs.edit()
            .putBoolean("enabled", s.enabled)
            .putLong("fadeOutMs", s.fadeOutMs.coerceIn(0, 10_000))
            .putLong("fadeInMs", s.fadeInMs.coerceIn(0, 10_000))
            .apply()
    }

    private fun keyOf(s: RadioSlot) = "${s.channelId}-${s.trackId}-${s.startsMs}".replace(Regex("[^A-Za-z0-9-]"), "_")

    /** Fetches the line before a song (or reuses the file), then calls done on the main thread. */
    fun fetch(slot: RadioSlot, done: (File?) -> Unit) {
        val track = slot.trackId
        if (track == null || slot.hostLine == null || !settings().enabled) { done(null); return }
        val key = keyOf(slot)
        val file = File(dir, "$key.mp3")
        if (file.length() > 0) { done(file); return }
        pending[key]?.let { it.add(done); return }
        pending[key] = mutableListOf(done)
        net.execute {
            val ok = try {
                download(hostLineUrl(BuildConfig.RADIO_AUDIO_BASE, slot.channelId, track, slot.startsMs), file)
            } catch (e: Exception) {
                Log.w(TAG, "host line failed: ${e.message}")
                false
            }
            main.post { pending.remove(key)?.forEach { it(if (ok) file else null) } }
        }
    }

    private fun download(url: String, file: File): Boolean {
        dir.mkdirs()
        // Lines are for one break: yesterday's are of no use.
        val old = System.currentTimeMillis() - 24 * 3600_000L
        dir.listFiles()?.forEach { if (it.lastModified() < old) it.delete() }
        val c = URL(url).openConnection() as HttpURLConnection
        try {
            c.connectTimeout = 8000
            c.readTimeout = 10_000
            if (c.responseCode != 200 || c.contentType?.startsWith("audio/") != true) return false
            val part = File(dir, file.name + ".part")
            c.inputStream.use { from -> part.outputStream().use { from.copyTo(it) } }
            return part.length() in 500L..1_000_000L && part.renameTo(file)
        } finally {
            c.disconnect()
        }
    }

    /** Fetches the next line ahead of time while a song plays. */
    fun prefetch(slot: RadioSlot) = fetch(slot) { f -> if (f != null) Log.i(TAG, "host line ready ahead") }

    /** The player that says the line, from the start of the break to the last word. */
    private var mouth: ExoPlayer? = null

    /** The host is being heard. */
    val talking: Boolean get() = mouth?.let { it.playWhenReady && it.playbackState == Player.STATE_READY } == true

    /** Stop talking, or do not start. */
    fun hush() {
        mouth?.release()
        mouth = null
    }

    /** Called all through the radio: as loud as the sleep timer says, and quiet once the music is paused. */
    fun follow(loud: Float, wanted: Boolean) {
        val m = mouth ?: return
        if (!wanted || m.playbackState == Player.STATE_ENDED || m.playerError != null) { hush(); return }
        if (abs(m.volume - loud) > 0.01f) m.volume = loud
    }

    /**
     * A host break is due before the song at the current queue spot. The host speaks after a breath if the
     * file is here in time, otherwise the break stays quiet and the clock carries on.
     */
    fun onBreak(player: ExoPlayer, slot: RadioSlot, clock: RadioClock) {
        val key = keyOf(slot)
        if (key == lastKey) return
        lastKey = key
        val asked = SystemClock.elapsedRealtime()
        val breath = clock.breathFor(slot)
        fun quiet(why: String) {
            Log.i(TAG, "host break quiet ($why)")
            hush()
            clock.quietBreak(slot)
        }
        fetch(slot) { file ->
            if (file == null) return@fetch quiet("no line")
            if (!UserPlay.wants) return@fetch quiet("paused")
            if (player.currentMediaItem?.mediaId != slot.playId) return@fetch quiet("line came late")
            hush()
            val m = ExoPlayer.Builder(ctx).setAudioAttributes(player.audioAttributes, false).build()
            mouth = m
            m.setMediaItem(MediaItem.fromUri(Uri.fromFile(file)))
            val speak = Runnable {
                if (mouth !== m) return@Runnable
                if (!UserPlay.wants || player.currentMediaItem?.mediaId != slot.playId || !clock.hostSpeaks(slot, m.duration)) return@Runnable quiet("too late")
                show(player, slot, file)
                m.play()
                Log.i(TAG, "host item played: ${m.duration} ms")
            }
            var ready = false
            m.addListener(object : Player.Listener {
                override fun onPlaybackStateChanged(state: Int) {
                    if (state != Player.STATE_READY || ready) return
                    ready = true
                    main.postDelayed(speak, (breath - (SystemClock.elapsedRealtime() - asked)).coerceAtLeast(0))
                }
                override fun onPlayerError(error: PlaybackException) { if (mouth === m) quiet(error.errorCodeName) }
            })
            m.prepare()
        }
    }

    /** The host's item in the song queue: its name on every screen, and no sound (RadioClock keeps it silent). */
    private fun show(player: ExoPlayer, slot: RadioSlot, file: File) {
        val idx = player.currentMediaItemIndex
        val item = MediaItem.Builder()
            .setMediaId(HOST_PREFIX + file.nameWithoutExtension)
            .setUri(Uri.fromFile(file))
            .setMediaMetadata(
                MediaMetadata.Builder()
                    .setTitle(slot.hostName ?: "ONUS host")
                    .setArtist(RadioOnAir.label())
                    .setStation(RadioOnAir.channelName)
                    .setIsPlayable(true)
                    .setIsBrowsable(false)
                    .setMediaType(MediaMetadata.MEDIA_TYPE_RADIO_STATION)
                    .build()
            )
            .build()
        player.addMediaItem(idx, item)
        player.seekTo(idx, 0)
        player.play()
    }

    companion object {
        private const val TAG = "OnusVesper"
        const val HOST_PREFIX = "host:"
        @Volatile private var one: HostVoice? = null
        fun get(ctx: Context): HostVoice =
            one ?: synchronized(this) { one ?: HostVoice(ctx.applicationContext).also { one = it } }

        /** Where the site keeps the line before a song ("https://site/radio/audio/" is the audio base). */
        fun hostLineUrl(audioBase: String, channel: String, track: String, startsMs: Long): String =
            audioBase.trimEnd('/').removeSuffix("/audio") + "/host-break?ch=$channel&item=$track&at=$startsMs&part=line"
    }
}
