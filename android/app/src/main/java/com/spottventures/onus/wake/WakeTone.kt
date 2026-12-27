package com.spottventures.onus.wake

import android.media.AudioAttributes
import android.media.AudioFormat
import android.media.AudioTrack
import android.util.Log
import kotlin.math.PI
import kotlin.math.exp
import kotlin.math.min
import kotlin.math.sin

/** The soft tone for a morning without a connection: four round notes, then a rest, made here so no file can be missing. */
object WakeSound {
    const val RATE = 22_050
    private const val SECONDS = 5
    /** Frequency (Hz) and start (s) of each note. */
    private val NOTES = listOf(392.00 to 0.0, 493.88 to 0.45, 587.33 to 0.9, 783.99 to 1.35)

    fun samples(): ShortArray {
        val out = ShortArray(RATE * SECONDS)
        for (i in out.indices) {
            val t = i.toDouble() / RATE
            var v = 0.0
            for ((hz, start) in NOTES) {
                val s = t - start
                if (s < 0) continue
                // A soft beginning, so there is no click, and a long way out like a struck bell.
                v += min(1.0, s / 0.03) * exp(-1.7 * s) * (sin(2 * PI * hz * s) + 0.22 * sin(4 * PI * hz * s) * exp(-2 * s))
            }
            // Silent at the seam, where the loop begins again.
            val end = min(1.0, (SECONDS - t) / 0.25)
            out[i] = (v * end * 0.26 * Short.MAX_VALUE).toInt().coerceIn(-32_767, 32_767).toShort()
        }
        return out
    }
}

/** Plays WakeSound round and round at alarm volume. */
class WakeTone {
    private var track: AudioTrack? = null

    val on: Boolean get() = track != null

    fun start(level: Float) {
        if (track != null) return
        val sound = WakeSound.samples()
        try {
            val t = AudioTrack.Builder()
                .setAudioAttributes(AudioAttributes.Builder().setUsage(AudioAttributes.USAGE_ALARM).setContentType(AudioAttributes.CONTENT_TYPE_SONIFICATION).build())
                .setAudioFormat(AudioFormat.Builder().setEncoding(AudioFormat.ENCODING_PCM_16BIT).setSampleRate(WakeSound.RATE).setChannelMask(AudioFormat.CHANNEL_OUT_MONO).build())
                .setTransferMode(AudioTrack.MODE_STATIC)
                .setBufferSizeInBytes(sound.size * 2)
                .build()
            track = t
            t.write(sound, 0, sound.size)
            t.setLoopPoints(0, sound.size, -1)
            t.setVolume(level)
            t.play()
        } catch (e: Exception) {
            Log.e("OnusWake", "the tone did not start", e)
            stop()
        }
    }

    fun volume(level: Float) {
        track?.setVolume(level)
    }

    fun stop() {
        val t = track ?: return
        track = null
        try { t.pause() } catch (e: IllegalStateException) { Log.w("OnusWake", "tone: ${e.message}") }
        t.release()
    }
}
