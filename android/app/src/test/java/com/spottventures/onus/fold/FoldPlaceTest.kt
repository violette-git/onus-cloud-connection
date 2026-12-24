package com.spottventures.onus.fold

import org.junit.Assert.assertEquals
import org.junit.Test

/** Plain JVM test: the crease in screen pixels lands on the right spot of the page. */
class FoldPlaceTest {

    @Test
    fun bookFoldHalfOpen() {
        val place = foldOnPage(PxBox(1104, 0, 1104, 1840), PxBox(0, 0, 2208, 1840), 2.625f, vertical = true, half = true)
        assertEquals(FoldPlace("half", "vertical", 420.57, 0.0, 0.0, 700.95), place)
    }

    @Test
    fun flipFoldFlat() {
        val place = foldOnPage(PxBox(0, 1260, 1080, 1260), PxBox(0, 0, 1080, 2520), 3f, vertical = false, half = false)
        assertEquals(FoldPlace("flat", "horizontal", 0.0, 420.0, 360.0, 0.0), place)
    }

    @Test
    fun countsFromThePageAndNotFromTheWindow() {
        // An older web view leaves room for the clock (90 px) and the gesture bar (60 px).
        val place = foldOnPage(PxBox(0, 1200, 1080, 1230), PxBox(0, 90, 1080, 2340), 3f, vertical = false, half = true)
        assertEquals(FoldPlace("half", "horizontal", 0.0, 370.0, 360.0, 10.0), place)
        val tall = foldOnPage(PxBox(1000, 0, 1000, 2400), PxBox(0, 90, 2000, 2340), 2f, vertical = true, half = true)
        assertEquals(FoldPlace("half", "vertical", 500.0, 0.0, 0.0, 1125.0), tall)
    }

    @Test
    fun noFoldWhereThePageDoesNotReach() {
        val page = PxBox(0, 0, 1000, 2000)
        assertEquals(FoldPlace.NONE, foldOnPage(PxBox(1104, 0, 1104, 2000), page, 2f, vertical = true, half = true))
        assertEquals(FoldPlace.NONE, foldOnPage(PxBox(500, 0, 500, 2000), PxBox(0, 0, 0, 0), 2f, vertical = true, half = true))
        assertEquals(FoldPlace.NONE, foldOnPage(PxBox(500, 0, 500, 2000), page, 0f, vertical = true, half = true))
    }
}
