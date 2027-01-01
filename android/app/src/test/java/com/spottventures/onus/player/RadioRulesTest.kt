package com.spottventures.onus.player

import org.junit.Assert.assertEquals
import org.junit.Assert.assertNull
import org.junit.Assert.assertTrue
import org.junit.Test
import kotlin.math.abs
import kotlin.random.Random

class RadioRulesTest {
    /** One answer: the server's clock is skew ahead, the way there takes up, the work work and the way back down. */
    private fun ask(at: Long, skew: Long, up: Long, work: Long, down: Long) = RadioRules.guess(at + up + work + skew, at, at + up + work + down)

    @Test
    fun aSlowAnswerDoesNotMoveTheClock() {
        assertTrue("alone it is seconds off", ask(0, 500, 40, 4_400, 40).offsetMs - 500 > 2_000)
        var g = RadioRules.settle(null, ask(0, 500, 40, 60, 40))
        for (i in 1L..120L) g = RadioRules.settle(g, ask(i * 60_000, 500, 40, if (i % 5 == 0L) 4_400 else 300, 40 + (i % 7) * 200))
        assertTrue("off by ${g.offsetMs - 500}", abs(g.offsetMs - 500) < 250)
    }

    @Test
    fun aChangedPhoneClockIsNoticed() {
        var g = RadioRules.settle(null, ask(0, 500, 40, 60, 40))
        g = RadioRules.settle(g, ask(60_000, 3_600_500, 40, 60, 40))
        assertTrue(abs(g.offsetMs - 3_600_500) < 60)
    }

    @Test
    fun theSongComesInUnderTheLastWords() {
        assertEquals(3_000L, RadioRules.songIn(8_000, 8_000, 5_000))
        assertEquals(6_500L, RadioRules.songIn(5_000, 6_000, 8_500))
        assertNull("joined late", RadioRules.songIn(2_000, 8_000, 9_000))
        assertNull("the break is over", RadioRules.songIn(200, 8_000, 1_000))
        assertNull(RadioRules.songIn(8_000, 8_000, 0))
    }

    @Test
    fun aPhoneStaysNearTheStation() {
        val rnd = Random(7)
        var ahead = 14_000L
        for (i in 0 until 400) {
            val line = rnd.nextLong(2_500, 11_500)
            val plan = maxOf(2_500L, (line * rnd.nextDouble(0.85, 1.15)).toLong() - 500)
            val left = plan - RadioRules.breath(ahead, plan)
            val songIn = RadioRules.songIn(left, plan, line)
            assertTrue("every line is said", songIn != null)
            ahead += left - songIn!!
            if (i > 15) assertTrue("$ahead ms off", abs(ahead) < 8_000)
        }
    }

    @Test
    fun aSongThatJustCameOnPlaysFromItsFirstNote() {
        assertEquals(0L, RadioRules.startAt(2_900))
        assertEquals(61_000L, RadioRules.startAt(61_000))
    }
}
