package com.spottventures.onus.player

import org.junit.Assert.assertEquals
import org.junit.Assert.assertNotNull
import org.junit.Assert.assertNull
import org.junit.Assert.assertTrue
import org.junit.Test

/** Plain JVM tests for the dots under a song's cover (Android Auto, lock screen, notification). */
class SongShapeTest {

    /** A levels file the way measure.mjs packs it: two bands to a byte, the even one in the low half. */
    private fun file(moments: Int, level: (band: Int, moment: Int) -> Int) = ByteArray(moments * 6) { i ->
        val m = i / 6
        val b = i % 6 * 2
        (level(b, m) or (level(b + 1, m) shl 4)).toByte()
    }

    @Test fun sameDotsAsTheMockUps() {
        val d = SongShape.dots(file(4000) { b, m -> (b * 3 + m / 40) % 16 }, 18, 4)!!
        assertEquals(18, d.size)
        assertEquals(4, d[0].size)
        assertEquals(0f, d[0][0], 0f)
        assertEquals(0.306f, d[5][1], 0.0005f)
        assertEquals(0.2609f, d[9][2], 0.0005f)
        assertEquals(0f, d[17][3], 0f)
    }

    @Test fun nothingIsMadeUp() {
        assertNull("no file", SongShape.dots(ByteArray(0), 18, 4))
        assertNull("half a second", SongShape.dots(file(10) { _, _ -> 9 }, 18, 4))
        assertNull("silence", SongShape.dots(file(4000) { _, _ -> 0 }, 18, 4))
        assertNotNull(SongShape.dots(file(20) { _, _ -> 9 }, 18, 4))
    }

    @Test fun loudPartsAreBigger() {
        // Quiet first half, loud second half.
        val d = SongShape.dots(file(4000) { _, m -> if (m < 2000) 3 else 14 }, 18, 4)!!
        for (row in 0..3) assertTrue("row $row", d[14][row] > d[3][row] + 0.2f)
    }

    @Test fun dotsStayInTheirCells() {
        val d = SongShape.dots(file(9000) { b, m -> (m * 7 + b) % 16 }, 18, 4)!!
        for (col in d) for (r in col) assertTrue(r == 0f || r in 0.09f..0.47f)
    }
}
