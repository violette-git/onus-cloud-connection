package com.spottventures.onus.box

import com.spottventures.onus.box.BoxSound.State
import org.junit.Assert.assertEquals
import org.junit.Assert.assertFalse
import org.junit.Assert.assertTrue
import org.junit.Test

/** Plain JVM test: which sound on the phone is the small Suno player's, and when ONUS may go to sleep. */
class BoxSoundTest {
    private val s = BoxSound<String>()
    private fun look(now: Long, vararg active: String, visible: Boolean = false, call: Boolean = false): State {
        s.look(active.toSet(), visible, call, now)
        return s.state
    }

    @Test
    fun playsOnWithTheAppAway() {
        s.open(setOf("radio"), 0)
        assertEquals(State.OPENING, look(100, "radio", visible = true))
        assertEquals(State.ON, look(2_000, "suno", visible = true))
        assertEquals(State.ON, look(3_600_000, "suno"))
        s.close()
        assertFalse(s.awake)
        assertEquals(State.CLOSED, look(3_600_100, "suno"))
    }

    @Test
    fun startsAfterTheScreenWentOff() {
        s.open(emptySet(), 0)
        assertEquals(State.ON, look(5_000, "suno"))
    }

    @Test
    fun nothingEverPlays() {
        s.open(emptySet(), 0)
        assertEquals(State.QUIET, look(BoxSound.OPEN_MS + 1))
        assertEquals(State.IDLE, look(BoxSound.OPEN_MS + 1 + BoxSound.QUIET_MS + 1))
        assertFalse(s.awake)
        assertEquals(State.IDLE, look(900_000, "another app"))
        assertEquals(State.ON, look(900_001, "another app", "suno", visible = true))
    }

    @Test
    fun aHoldLastsTenMinutesOffScreen() {
        s.open(emptySet(), 0); look(1, "suno")
        s.hold(1_000)
        assertEquals(State.HELD, look(12_000))
        assertEquals(State.HELD, look(1_000 + BoxSound.HELD_MS, "podcast"))
        assertEquals(State.HELD, look(9_000_000, visible = true))
        assertEquals(State.IDLE, look(9_000_001))
    }

    @Test
    fun goesOnAfterAHold() {
        s.open(emptySet(), 0); look(1, "suno")
        s.hold(1_000); look(2_000, "suno"); s.release(3_000)
        assertEquals(State.ON, s.state)
        s.hold(4_000); look(20_000); s.release(21_000)
        assertEquals(State.OPENING, s.state)
        assertEquals(State.ON, look(21_500, "suno again"))
    }

    @Test
    fun anotherAppTakesOver() {
        s.open(emptySet(), 0); look(1, "suno")
        assertEquals(State.ON, look(10_000, "suno", "podcast"))
        assertEquals(State.QUIET, look(20_000, "podcast"))
        assertEquals(State.IDLE, look(20_001 + BoxSound.OTHER_MS, "podcast"))
        assertEquals(State.IDLE, look(200_000, "podcast 2"))
    }

    @Test
    fun aVoiceMessage() {
        s.open(emptySet(), 0); look(1, "suno")
        look(10_000, "suno", "message")
        assertEquals(State.QUIET, look(20_000, "message"))
        assertEquals(State.QUIET, look(60_000))
        assertEquals(State.ON, look(60_500, "suno again"))
    }

    @Test
    fun aLongCall() {
        s.open(emptySet(), 0); look(1, "suno")
        assertEquals(State.QUIET, look(12_000, call = true))
        assertEquals(State.QUIET, look(3_000_000, call = true))
        assertEquals(State.QUIET, look(3_010_000))
        assertEquals(State.ON, look(3_011_000, "suno again"))
        assertTrue(s.awake)
    }

    @Test
    fun aPauseInTheBox() {
        s.open(emptySet(), 0); look(1, "suno", visible = true)
        assertEquals(State.QUIET, look(10_000, visible = true))
        assertEquals(State.IDLE, look(10_001 + BoxSound.QUIET_MS, visible = true))
        assertEquals(State.ON, look(900_000, "suno again", visible = true))
    }
}
