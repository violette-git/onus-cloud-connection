package com.spottventures.onus.player

import android.content.Context
import android.net.Uri
import android.os.Bundle
import android.os.Handler
import android.os.Looper
import android.speech.tts.TextToSpeech
import android.speech.tts.UtteranceProgressListener
import android.util.Log
import androidx.media3.common.MediaItem
import androidx.media3.common.MediaMetadata
import androidx.media3.common.Player
import java.io.File
import java.security.MessageDigest
import java.util.Locale

/** Saved radio voice settings. Defaults match the web host voice. */
data class VoiceSettings(
    val enabled: Boolean = true,
    val voiceName: String = "",
    val speed: Float = 0.96f,
    val pitch: Float = 0.88f,
    val fadeOutMs: Long = 1500,
    val fadeInMs: Long = 800,
    val duckLevel: Float = 0.3f
)

/**
 * Vesper, the ONUS radio host, spoken by the phone's own text to speech engine.
 * Nothing goes to any outside voice service: lines are rendered to a file in the app cache
 * and played in the same player queue as the songs, so the notification and Android Auto
 * show "Vesper" while the host talks.
 */
class HostVoice private constructor(private val ctx: Context) {

    private val main = Handler(Looper.getMainLooper())
    private val prefs = ctx.getSharedPreferences("onus_radio_voice", Context.MODE_PRIVATE)
    private var tts: TextToSpeech? = null
    @Volatile private var ready = false
    @Volatile private var failed = false
    private val rendered = HashMap<String, File>()
    private val pending = HashMap<String, MutableList<(File?) -> Unit>>()
    private var lastLine: String? = null
    /** True while a preview line is being spoken over the music (the music is lowered). */
    @Volatile var previewing = false
        private set
    private var lastAt = 0L

    /** For the CI log: when a host line was last rendered and played. */
    var lastRenderedAt = 0L
        private set

    init {
        tts = TextToSpeech(ctx.applicationContext) { status ->
            if (status == TextToSpeech.SUCCESS) {
                ready = true
                applySettings()
                Log.i(TAG, "tts ready, ${tts?.voices?.size ?: 0} voices")
            } else {
                failed = true
                Log.w(TAG, "tts not available (status $status), host breaks stay silent")
            }
        }
        tts?.setOnUtteranceProgressListener(object : UtteranceProgressListener() {
            override fun onStart(utteranceId: String?) {
                if (utteranceId?.startsWith("preview") == true) previewing = true
            }
            override fun onDone(utteranceId: String?) = finish(utteranceId, true)
            @Deprecated("old api") override fun onError(utteranceId: String?) = finish(utteranceId, false)
            override fun onError(utteranceId: String?, errorCode: Int) = finish(utteranceId, false)
        })
    }

    fun settings(): VoiceSettings = VoiceSettings(
        enabled = prefs.getBoolean("enabled", true),
        voiceName = prefs.getString("voice", "") ?: "",
        speed = prefs.getFloat("speed", 0.96f),
        pitch = prefs.getFloat("pitch", 0.88f),
        fadeOutMs = prefs.getLong("fadeOutMs", 1500),
        fadeInMs = prefs.getLong("fadeInMs", 800),
        duckLevel = prefs.getFloat("duck", 0.3f)
    )

    fun save(s: VoiceSettings) {
        prefs.edit()
            .putBoolean("enabled", s.enabled)
            .putString("voice", s.voiceName)
            .putFloat("speed", s.speed.coerceIn(0.5f, 2f))
            .putFloat("pitch", s.pitch.coerceIn(0.5f, 2f))
            .putLong("fadeOutMs", s.fadeOutMs.coerceIn(0, 10_000))
            .putLong("fadeInMs", s.fadeInMs.coerceIn(0, 10_000))
            .putFloat("duck", s.duckLevel.coerceIn(0f, 1f))
            .apply()
        main.post { applySettings() }
    }

    /** Installed voices for the phone's language (all voices if none match). */
    fun voices(): List<String> {
        val all = tts?.voices?.filter { !it.isNetworkConnectionRequired } ?: return emptyList()
        val lang = Locale.getDefault().language
        val mine = all.filter { it.locale.language == lang }
        return (mine.ifEmpty { all }).map { it.name }.sorted()
    }

    fun available(): Boolean = ready && !failed

    private fun applySettings() {
        val t = tts ?: return
        if (!ready) return
        val s = settings()
        t.setSpeechRate(s.speed)
        t.setPitch(s.pitch)
        // Only voices on the phone: a voice that needs the internet would leave the device.
        val pick = t.voices?.firstOrNull { it.name == s.voiceName && !it.isNetworkConnectionRequired }
        if (pick != null) t.voice = pick else t.language = Locale.getDefault()
    }

    private fun keyOf(text: String): String {
        val s = settings()
        val raw = "$text|${s.voiceName}|${s.speed}|${s.pitch}"
        return MessageDigest.getInstance("SHA-1").digest(raw.toByteArray())
            .joinToString("") { "%02x".format(it) }
    }

    /** Renders a line to a file in the cache (or reuses it), then calls done on the main thread. */
    fun render(line: String, done: (File?) -> Unit) {
        val t = tts
        if (t == null || !ready || failed || !settings().enabled) { done(null); return }
        val text = spoken(line)
        val key = keyOf(text)
        rendered[key]?.takeIf { it.exists() && it.length() > 0 }?.let { done(it); return }
        pending[key]?.let { it.add(done); return }
        pending[key] = mutableListOf(done)
        applySettings()
        val dir = File(ctx.cacheDir, "vesper").apply { mkdirs() }
        val file = File(dir, "$key.wav")
        val res = t.synthesizeToFile(text, Bundle(), file, key)
        if (res != TextToSpeech.SUCCESS) finish(key, false)
    }

    private fun finish(id: String?, ok: Boolean) {
        if (id == null) return
        if (id.startsWith("preview")) { previewing = false; return }
        main.post {
            val file = File(File(ctx.cacheDir, "vesper"), "$id.wav")
            val good = ok && file.exists() && file.length() > 0
            if (good) rendered[id] = file else Log.w(TAG, "host line render failed")
            if (good) lastRenderedAt = System.currentTimeMillis()
            pending.remove(id)?.forEach { it(if (good) file else null) }
        }
    }

    /** Renders the next line ahead of time while a song plays. */
    fun prerender(line: String) = render(line) { f -> if (f != null) Log.i(TAG, "host line ready ahead") }

    /**
     * A host break is due before the song at the current queue spot. Plays Vesper there if the
     * line renders in time, otherwise the break stays silent and the clock carries on.
     */
    fun onBreak(player: Player, line: String, durationMs: Long) {
        val now = System.currentTimeMillis()
        if (line == lastLine && now - lastAt < 120_000) return
        lastLine = line
        lastAt = now
        if (durationMs < 1500) return
        render(line) { file ->
            if (file == null) { Log.i(TAG, "host break silent (no voice)"); return@render }
            if (!UserPlay.wants) { Log.i(TAG, "host break skipped (user paused)"); return@render }
            val idx = player.currentMediaItemIndex
            val item = MediaItem.Builder()
                .setMediaId(HOST_PREFIX + file.nameWithoutExtension)
                .setUri(Uri.fromFile(file))
                .setMediaMetadata(
                    MediaMetadata.Builder()
                        .setTitle("Vesper")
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
            if (UserPlay.wants) player.play()
            Log.i(TAG, "host item played: ${durationMs} ms break")
        }
    }

    /** Speaks a sample line straight away, for the settings panel. */
    fun preview(line: String): Boolean {
        val t = tts ?: return false
        if (!ready || failed) return false
        applySettings()
        t.speak(spoken(line), TextToSpeech.QUEUE_FLUSH, Bundle(), "preview-" + System.nanoTime())
        return true
    }

    companion object {
        private const val TAG = "OnusVesper"
        const val HOST_PREFIX = "host:"
        @Volatile private var one: HostVoice? = null
        fun get(ctx: Context): HostVoice =
            one ?: synchronized(this) { one ?: HostVoice(ctx.applicationContext).also { one = it } }

        /** Same as the web: handles are read as names ("@night_owl" says "night owl"). */
        fun spoken(line: String): String =
            Regex("@([A-Za-z0-9_]+)").replace(line) { m -> m.groupValues[1].replace(Regex("_+"), " ") }
    }
}
