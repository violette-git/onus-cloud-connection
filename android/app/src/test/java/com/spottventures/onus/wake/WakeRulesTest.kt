package com.spottventures.onus.wake

import java.time.LocalDateTime
import java.time.ZoneId
import org.junit.Assert.assertEquals
import org.junit.Assert.assertFalse
import org.junit.Assert.assertNull
import org.junit.Assert.assertTrue
import org.junit.Test

/** Plain JVM test: when a wake-up song rings. */
class WakeRulesTest {
    private val zone = ZoneId.of("America/Chicago")
    private fun at(text: String) = LocalDateTime.parse(text).atZone(zone).toInstant().toEpochMilli()
    private fun plan(days: Set<Int> = emptySet(), date: String? = null, on: Boolean = true) = WakePlan(on, 7, 30, days, date, "station", "", "ONUS Radio")

    @Test
    fun onceIsTheNextTimeTheClockSaysSo() {
        assertEquals("2026-12-27", WakeRules.dateFor(7, 30, at("2026-12-26T23:00:00"), zone))
        assertEquals("2026-12-27", WakeRules.dateFor(7, 30, at("2026-12-27T06:00:00"), zone))
        assertEquals("2026-12-28", WakeRules.dateFor(7, 30, at("2026-12-27T07:30:00"), zone))
        val p = plan(date = "2026-12-27")
        assertEquals(at("2026-12-27T07:30:00"), WakeRules.next(p, at("2026-12-26T23:00:00"), zone))
        assertNull(WakeRules.next(p, at("2026-12-27T07:30:00"), zone))
        assertFalse(WakeRules.afterRing(p, at("2026-12-27T07:30:00"), zone).on)
    }

    @Test
    fun daysOfTheWeek() {
        // Sunday, December 27 2026.
        val work = plan(days = setOf(1, 2, 3, 4, 5))
        assertEquals(at("2026-12-28T07:30:00"), WakeRules.next(work, at("2026-12-27T07:00:00"), zone))
        assertEquals(at("2027-01-04T07:30:00"), WakeRules.next(work, at("2027-01-01T08:00:00"), zone))
        // One day a week, just rung: the same day next week.
        assertEquals(at("2027-01-03T07:30:00"), WakeRules.next(plan(days = setOf(7)), at("2026-12-27T07:30:00"), zone))
        assertTrue(WakeRules.afterRing(work, at("2026-12-28T07:30:00"), zone).on)
        assertNull(WakeRules.next(plan(days = setOf(7), on = false), at("2026-12-26T07:30:00"), zone))
    }

    @Test
    fun keepsTheClockTimeWhenTheClocksChange() {
        val daily = plan(days = (1..7).toSet())
        assertEquals(at("2027-03-14T07:30:00"), WakeRules.next(daily, at("2027-03-13T08:00:00"), zone))
    }

    @Test
    fun aSnoozeComesFirst() {
        val now = at("2026-12-28T07:31:00")
        val snooze = now + WakeRules.SNOOZE_MS
        assertEquals(snooze, WakeRules.due(plan(days = setOf(1, 2)), snooze, now, zone))
        assertEquals(at("2026-12-29T07:30:00"), WakeRules.due(plan(days = setOf(1, 2)), now - 1, now, zone))
    }

    @Test
    fun startsQuietAndEndsFull() {
        assertTrue(WakeRules.level(0) < 0.05f)
        assertTrue(WakeRules.level(30_000) in 0.2f..0.4f)
        assertEquals(1f, WakeRules.level(90_000), 0.001f)
    }
}
