package com.spottventures.onus.player

import kotlin.math.abs
import kotlin.math.max
import kotlin.math.min

/** What the phone knows of the server's clock: the difference, how far off that can be, and when it was worked out. */
data class ClockGuess(val offsetMs: Long, val slackMs: Long, val at: Long)

/**
 * The radio's numbers, apart from the player so they can be tested without a phone. The website keeps the same ones
 * (src/lib/features/radioClock.ts and src/components/radio-player/hostBreak.ts).
 */
object RadioRules {
    /** A song this close to the live second is left alone: a jump is worse than being a little late. */
    const val TOO_FAR_MS = 10_000L
    /** A song that came on this recently is played from its first note. */
    const val FROM_THE_TOP_MS = 3_000L
    /** Tuning in starts the next song at once when it is this close. */
    const val SOON_MS = 16_000L
    /** The next song comes in this long before the host is done, and gets this loud under the last words. */
    const val UNDER_MS = 2_000L
    const val UNDER_LEVEL = 0.3f
    /** Then it goes up to full in this time. */
    const val UP_MS = 900L
    /** The breath between a song and the host. */
    const val BREATH_MS = 400L
    const val BREATH_MAX_MS = 2_500L
    /** A line that came late may put the next song this far behind its time. */
    const val SPILL_MS = 3_000L
    const val MAX_LINE_MS = 24_000L
    /** Someone ahead of the station gets this much back in a break without a host. */
    const val EVEN_MS = 3_000L

    /** One answer: the server read its clock somewhere between sent and back, so the middle is off by half of that at most. */
    fun guess(serverMs: Long, sent: Long, back: Long) = ClockGuess(serverMs - (sent + back) / 2, (back - sent) / 2 + 1, back)

    /**
     * Which guess to go by. A slow answer never moves the clock that a quick one set (it used to, and the song jumped by
     * seconds). Only when the two cannot both be true has the phone's own clock been changed.
     */
    fun settle(had: ClockGuess?, got: ClockGuess): ClockGuess {
        if (had == null) return got
        val slack = had.slackMs + abs(got.at - had.at) / 10_000
        if (abs(got.offsetMs - had.offsetMs) > slack + got.slackMs) return got
        return if (got.slackMs < slack) got else had
    }

    fun startAt(intoMs: Long): Long = if (intoMs < FROM_THE_TOP_MS) 0L else intoMs

    /** The breath before the host: longer for a listener who runs ahead of the station, so both meet again. */
    fun breath(aheadMs: Long, breakMs: Long): Long {
        val most = min(if (aheadMs > 12_000) 5_000L else BREATH_MAX_MS, breakMs * 4 / 10)
        return max(BREATH_MS, min(most, BREATH_MS + aheadMs / 2))
    }

    /** The host starts a line now, with leftMs until the next song is due. How long until that song comes in? Null: too late for this line. */
    fun songIn(leftMs: Long, breakMs: Long, lineMs: Long): Long? {
        if (lineMs <= 300 || lineMs > MAX_LINE_MS || leftMs < 500) return null
        val songIn = max(300L, lineMs - min(UNDER_MS, lineMs * 4 / 10))
        return if (songIn - leftMs > min(SPILL_MS, max(0L, breakMs - 1_200))) null else songIn
    }
}
