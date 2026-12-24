package com.spottventures.onus.player

import org.json.JSONObject
import org.junit.Assert.assertEquals
import org.junit.Assert.assertFalse
import org.junit.Assert.assertNotNull
import org.junit.Assert.assertNull
import org.junit.Assert.assertTrue
import org.junit.Test
import java.time.ZoneId
import java.time.ZonedDateTime

/** Plain JVM tests for the channel lineup parsing and the time block maths (format v1). */
class RadioLineupTest {

    private val central = ZoneId.of("America/Chicago")

    private fun ms(y: Int, mo: Int, d: Int, h: Int, mi: Int = 0, zone: ZoneId = central): Long =
        ZonedDateTime.of(y, mo, d, h, mi, 0, 0, zone).toInstant().toEpochMilli()

    /** The seeded defaults from FORMAT.md, as radio_lineup() would send them. */
    private val lineupJson = """
        {"version":1,"station":"ONUS Radio","tz":"America/Chicago","host":"Vesper",
         "channels":[
          {"id":"drift","name":"ONUS Drift","tagline":"Slow and wide","genres":["Electronic","Lo-fi"],"live":false,"sort":4,"track_count":12,"blocks":[],"block_now":null,"block_next":null},
          {"id":"onus","name":"ONUS Radio","tagline":"Everything, all day","genres":[],"live":true,"sort":1,"track_count":80,
           "blocks":[
            {"id":"late_night","name":"Late Night","tagline":"Stay up with me","start_min":0,"end_min":360,"days":null,"genres":["Ambient","Lo-fi"],"lean":0.7},
            {"id":"first_light","name":"First Light","tagline":null,"start_min":360,"end_min":600,"days":null,"genres":["Lo-fi"],"lean":0.7},
            {"id":"daytime","name":"Daytime","start_min":600,"end_min":900,"days":null,"genres":[],"lean":0},
            {"id":"drive","name":"Drive Time","start_min":900,"end_min":1140,"days":null,"genres":["Hip hop"],"lean":0.7},
            {"id":"prime","name":"Prime Time","start_min":1140,"end_min":1440,"days":null,"genres":["Metal"],"lean":0.7}
           ],
           "block_now":{"id":"late_night","name":"Late Night","tagline":"From the server","starts_ms":1797832800000,"ends_ms":1797854400000},
           "block_next":{"id":"first_light","name":"First Light","tagline":null,"starts_ms":1797854400000,"ends_ms":1797868800000}},
          {"id":"heavy","name":"ONUS Heavy","genres":["Metal","Rock"],"live":false,"sort":2,"track_count":20,"blocks":[]},
          {"id":"BAD ID","name":"Nope","live":false,"sort":3},
          {"id":"beats","name":"ONUS Beats","genres":["Hip hop"],"live":false,"sort":3,"track_count":25}
         ]}
    """.trimIndent()

    @Test fun parsesAndSortsTheLineup() {
        val l = RadioLineupJson.lineup(lineupJson)
        assertEquals("ONUS Radio", l.station)
        assertEquals("America/Chicago", l.tz)
        assertEquals(listOf("onus", "heavy", "beats", "drift"), l.channels.map { it.id })
        assertTrue(l.fromServer)
        val onus = l.channel("onus")!!
        assertTrue(onus.live)
        assertEquals(5, onus.blocks.size)
        assertEquals(0.7, onus.blocks[0].lean, 1e-9)
        assertNull(onus.blocks[0].days)
        assertEquals("Late Night", onus.blockNow!!.name)
        assertEquals("onus", l.liveChannel()!!.id)
        assertEquals(listOf("Metal", "Rock"), l.channel("heavy")!!.genres)
        assertNull("a bad slug is skipped", l.channel("BAD ID"))
    }

    @Test fun blockFromTheListAtTheEdges() {
        val l = RadioLineupJson.lineup(lineupJson)
        // 3 AM Central: Late Night, until 6 AM.
        val b = l.blockAt("onus", ms(2026, 12, 21, 3))!!
        assertEquals("late_night", b.id)
        assertEquals(ms(2026, 12, 21, 0), b.startsMs)
        assertEquals(ms(2026, 12, 21, 6), b.endsMs)
        // 6:00 exactly: end is exclusive, First Light.
        assertEquals("first_light", l.blockAt("onus", ms(2026, 12, 21, 6))!!.id)
        // 11:59 PM: Prime Time, ending at the next midnight.
        val p = l.blockAt("onus", ms(2026, 12, 21, 23, 59))!!
        assertEquals("prime", p.id)
        assertEquals(ms(2026, 12, 22, 0), p.endsMs)
        // Genre channels have no blocks.
        assertNull(l.blockAt("heavy", ms(2026, 12, 21, 3)))
        assertNull(l.blockAt("nope", ms(2026, 12, 21, 3)))
    }

    @Test fun serverBlockWinsWhileItIsCurrent() {
        val l = RadioLineupJson.lineup(lineupJson)
        val now = l.channel("onus")!!.blockNow!!
        // Inside the server's window: the server's block (with its tagline) is used.
        assertEquals("From the server", l.blockAt("onus", now.startsMs + 1000)!!.tagline)
        // Long after (cached copy): worked out from the block list instead.
        assertEquals("daytime", l.blockAt("onus", ms(2027, 1, 5, 12))!!.id)
        assertEquals("Stay up with me", l.blockAt("onus", ms(2027, 1, 5, 2))!!.tagline)
    }

    @Test fun daysAndOverlaps() {
        val defs = listOf(
            BlockDef("all", "All day", null, 0, 1440, null, emptyList(), 0.0),
            BlockDef("mon_eve", "Monday Night", null, 1080, 1320, setOf(1), emptyList(), 0.5)
        )
        // Mon Dec 21 2026, 7 PM: the later start wins.
        assertEquals("mon_eve", RadioBlocks.at(defs, central, ms(2026, 12, 21, 19))!!.id)
        // Tue Dec 22, 7 PM: Monday Night does not run.
        assertEquals("all", RadioBlocks.at(defs, central, ms(2026, 12, 22, 19))!!.id)
        // A gap gives no block.
        assertNull(RadioBlocks.at(listOf(defs[1]), central, ms(2026, 12, 21, 9)))
    }

    @Test fun daylightSavingDayStillEndsAtWallClock() {
        val defs = listOf(BlockDef("late_night", "Late Night", null, 0, 360, null, emptyList(), 0.7))
        // Mar 8 2026: clocks jump 2 AM to 3 AM in Chicago.
        val b = RadioBlocks.at(defs, central, ms(2026, 3, 8, 4))!!
        assertEquals(ms(2026, 3, 8, 6), b.endsMs)
        assertEquals(5 * 3_600_000L, b.endsMs - b.startsMs)
    }

    @Test fun labels() {
        val b = BlockWindow("late_night", "Late Night", null, ms(2026, 12, 21, 0), ms(2026, 12, 21, 6))
        assertEquals("Late Night until 6 AM", RadioBlocks.untilLabel(b, central))
        assertEquals("3:30 PM", RadioBlocks.clock(ms(2026, 12, 21, 15, 30), central))
        assertEquals("ONUS Radio, Late Night", stationLabel("ONUS Radio", "Late Night"))
        assertEquals("ONUS Heavy", stationLabel("ONUS Heavy", null))
    }

    @Test fun channelNowKeys() {
        val o = JSONObject(
            """{"server_now_ms":1,"items":[],"channel":{"id":"heavy","name":"ONUS Heavy","live":false},
               "block":null,"next_block":null}"""
        )
        val i = RadioLineupJson.channelNow(o, "heavy")
        assertEquals("heavy", i.channelId)
        assertEquals("ONUS Heavy", i.channelName)
        assertFalse(i.live)
        assertNull(i.block)

        val f = JSONObject(
            """{"items":[],"channel":{"id":"onus","name":"ONUS Radio","live":true},
               "block":{"id":"late_night","name":"Late Night","starts_ms":100,"ends_ms":200},
               "next_block":{"id":"first_light","name":"First Light","starts_ms":200,"ends_ms":300}}"""
        )
        val j = RadioLineupJson.channelNow(f, "onus")
        assertTrue(j.live)
        assertEquals("late_night", j.blockFor(150)!!.id)
        assertEquals("first_light", j.blockFor(200)!!.id)
        assertNull(j.blockFor(300))
    }

    @Test fun oldRadioNowIsTheFlagship() {
        val i = RadioLineupJson.channelNow(JSONObject("""{"server_now_ms":1,"items":[]}"""), FLAGSHIP_CHANNEL)
        assertEquals(FLAGSHIP_CHANNEL, i.channelId)
        assertEquals(FLAGSHIP_NAME, i.channelName)
        assertTrue(i.live)
        assertNull(i.block)
    }

    @Test fun badLineupsAndTheSingleStation() {
        assertThrows { RadioLineupJson.lineup("""{"channels":[]}""") }
        assertThrows { RadioLineupJson.lineup("""{"station":"x"}""") }
        assertThrows { RadioLineupJson.lineup("not json") }
        val s = RadioLineupJson.single()
        assertFalse(s.fromServer)
        assertEquals(listOf(FLAGSHIP_CHANNEL), s.channels.map { it.id })
        assertNotNull(s.liveChannel())
        // A block with a broken window is dropped, the channel stays.
        val l = RadioLineupJson.lineup(
            """{"channels":[{"id":"onus","live":true,"blocks":[{"id":"x","start_min":600,"end_min":300},{"id":"y","start_min":0,"end_min":1500}]}]}"""
        )
        assertEquals(0, l.channel("onus")!!.blocks.size)
        assertEquals(FLAGSHIP_NAME, l.channel("onus")!!.name)
    }

    @Test fun channelIds() {
        assertTrue(RadioLineupJson.validId("onus"))
        assertTrue(RadioLineupJson.validId("late-night_2"))
        assertFalse(RadioLineupJson.validId(null))
        assertFalse(RadioLineupJson.validId(""))
        assertFalse(RadioLineupJson.validId("Heavy"))
        assertFalse(RadioLineupJson.validId("../x"))
        assertEquals("heavy", ChannelRows.channelOf("channel:heavy"))
        assertNull(ChannelRows.channelOf("channel:BAD"))
        assertNull(ChannelRows.channelOf("radio"))
    }

    /** Seven stations as radio_lineup() sent them on Dec 24 2026, plus n made-up ones. */
    private fun stations(extra: Int = 0, first: Int = 7): RadioLineup {
        val ids = listOf("onus" to "ONUS Radio", "experimental" to "ONUS Experimental", "heavy" to "ONUS Heavy", "beats" to "ONUS Beats",
            "drift" to "ONUS Drift", "indie" to "ONUS Indie", "country" to "ONUS Backroads").take(first) + (1..extra).map { "new$it" to "ONUS New $it" }
        val rows = ids.mapIndexed { i, (id, name) -> """{"id":"$id","name":"$name","tagline":"t","live":${id == "onus"},"sort":${i * 10}}""" }
        return RadioLineupJson.lineup("""{"tz":"America/Chicago","channels":[${rows.joinToString(",")}]}""")
    }

    @Test fun theCarGetsEveryStation() {
        val l = StationList.ordered(stations())
        assertEquals(listOf("onus", "experimental", "heavy", "beats", "drift", "indie", "country"), l.map { it.id })
        assertEquals(listOf("ONUS Radio, live", "Experimental", "Heavy", "Beats", "Drift", "Indie", "Backroads"), l.map { StationList.title(it) })
        // No cap: a station added on the server later is in the list with no new app build.
        assertEquals(27, StationList.ordered(stations(extra = 20)).size)
    }

    @Test fun theCarIsToldWhenTheStationsChange() {
        val now = ms(2026, 12, 24, 19)
        val four = StationList.signature(stations(first = 4), now, "onus", false)
        val seven = StationList.signature(stations(), now, "onus", false)
        assertFalse("new stations", four == seven)
        assertEquals("nothing changed", seven, StationList.signature(stations(), now + 60_000, "onus", false))
        assertFalse("one opened", seven == StationList.signature(stations(extra = 1), now, "onus", false))
        assertFalse("tuned in", seven == StationList.signature(stations(), now, "onus", true))
        assertFalse("another tuned in", StationList.signature(stations(), now, "heavy", true) == StationList.signature(stations(), now, "onus", true))
    }

    private fun assertThrows(block: () -> Unit) {
        try { block() } catch (e: Exception) { return }
        throw AssertionError("expected an exception")
    }
}
