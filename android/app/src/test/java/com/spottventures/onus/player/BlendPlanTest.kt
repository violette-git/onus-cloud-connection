package com.spottventures.onus.player

import org.junit.Assert.assertEquals
import org.junit.Assert.assertNull
import org.junit.Assert.assertTrue
import org.junit.Test

/** The same cases as src/lib/features/new/blend.test.mjs. */
class BlendPlanTest {
    private val a = Feel(120.0, 80, 0, 500, 180_000, 179_500)
    private val b = Feel(122.4, 80, 300, 800, 200_000, 199_000)

    @Test
    fun startsOnABeatOfBoth() {
        val p = BlendPlan.of(a, b, 185_000)!!
        assertEquals(8000, p.lengthMs)
        assertEquals(780, p.inMs)
        assertEquals(1.02, p.rate, 1e-9)
        assertEquals(0, (179_500 - p.outMs) % 500)
        assertTrue(p.outMs + p.lengthMs <= 180_900)
    }

    @Test
    fun shortAndPlainWithoutABeat() {
        val p = BlendPlan.of(a.copy(sure = 10, endMs = 170_000), b, 185_000)!!
        assertEquals(listOf(166_900L, 250L, 3500L), listOf(p.outMs, p.inMs, p.lengthMs))
        assertEquals(0, p.behindMs(1, 2))
        assertNull(BlendPlan.of(a, b, 20_000))
        assertEquals(1.0, BlendPlan.bend(87.0, 174.0)!!, 1e-9)
        assertNull(BlendPlan.bend(120.0, 90.0))
    }

    @Test
    fun knowsHowFarOffTheBeatItIs() {
        val p = BlendPlan(0, 0, 8000, 1.0, Feel(120.0, 80, 0, 0, 0, 0), Feel(120.0, 80, 0, 0, 0, 0))
        assertEquals(100, p.behindMs(10_100, 3000))
        assertEquals(-100, p.behindMs(10_000, 3100))
    }
}
