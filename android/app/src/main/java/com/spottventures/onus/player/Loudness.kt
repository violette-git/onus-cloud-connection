package com.spottventures.onus.player

import androidx.media3.common.Player
import kotlin.math.abs

/**
 * The player's volume is two things at once: the radio's quick fades between songs, and one slow change at a time for
 * going to sleep or waking up. Whoever changes one of them never undoes the other.
 */
class Loudness(private val player: Player) {
    /** The radio's fades around a song (RadioClock). */
    var song = 1f
        set(value) { field = value; apply() }

    /** The sleep timer's way down, or the wake-up song's way up. */
    var slow = 1f
        set(value) { field = value; apply() }

    private fun apply() {
        val v = (song * slow).coerceIn(0f, 1f)
        val now = player.volume
        // Small steps are not worth a message to the player, but fully up and fully down are always reached.
        if (abs(now - v) > 0.01f || (now != v && (v == 0f || v == 1f))) player.volume = v
    }
}
