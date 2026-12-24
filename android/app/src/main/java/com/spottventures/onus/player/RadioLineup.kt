package com.spottventures.onus.player

import org.json.JSONArray
import org.json.JSONObject
import java.time.Instant
import java.time.ZoneId
import java.time.ZonedDateTime
import java.time.format.DateTimeFormatter
import java.util.Locale

/*
 * ONUS Radio channels and time blocks (format v1, see onus-radio-channels/FORMAT.md).
 * Pure Kotlin plus org.json, no Android classes, so the parsing and the block maths run in
 * plain JVM unit tests. The Android side (prefs, HTTP) is RadioChannelStore.
 */

/** The flagship channel id: the one radio_now() plays and Tape Deck streams. */
const val FLAGSHIP_CHANNEL = "onus"
const val FLAGSHIP_NAME = "ONUS Radio"
const val STATION_TZ = "America/Chicago"

/** A time block as it is defined on a channel (minutes after midnight in the station time zone). */
data class BlockDef(
    val id: String,
    val name: String,
    val tagline: String?,
    val startMin: Int,
    val endMin: Int,
    /** ISO days 1 = Mon .. 7 = Sun; null = every day. */
    val days: Set<Int>?,
    val genres: List<String>,
    val lean: Double
)

/** A block on the clock: which one and when it starts and ends (epoch ms). */
data class BlockWindow(
    val id: String,
    val name: String,
    val tagline: String?,
    val startsMs: Long,
    val endsMs: Long
) {
    fun contains(ms: Long): Boolean = ms in startsMs until endsMs
}

data class RadioChannel(
    val id: String,
    val name: String,
    val tagline: String?,
    val genres: List<String>,
    val live: Boolean,
    val sort: Int,
    val trackCount: Int,
    val blocks: List<BlockDef>,
    val blockNow: BlockWindow?,
    val blockNext: BlockWindow?
)

data class RadioLineup(
    val version: Int,
    val station: String,
    val tz: String,
    val host: String?,
    val channels: List<RadioChannel>,
    /** False for the built-in single station used when radio_lineup could not be read. */
    val fromServer: Boolean = true
) {
    fun channel(id: String?): RadioChannel? = channels.firstOrNull { it.id == id }

    /** The channel Tape Deck streams (live = true), else the flagship, else the first. */
    fun liveChannel(): RadioChannel? = channels.firstOrNull { it.live } ?: channel(FLAGSHIP_CHANNEL) ?: channels.firstOrNull()

    fun zone(): ZoneId = try { ZoneId.of(tz) } catch (e: Exception) { ZoneId.of(STATION_TZ) }

    /**
     * The block on air on this channel at nowMs. Uses the server's block_now while it is still
     * current, then block_next, then works it out from the channel's block list (so a cached
     * lineup stays right for days).
     */
    fun blockAt(channelId: String, nowMs: Long): BlockWindow? {
        val c = channel(channelId) ?: return null
        c.blockNow?.let { if (it.contains(nowMs)) return it }
        c.blockNext?.let { if (it.contains(nowMs)) return it }
        return RadioBlocks.at(c.blocks, zone(), nowMs)
    }
}

/** The on-air extras that radio_channel_now() (and radio_now(), v1) add to the schedule JSON. */
data class ChannelNowInfo(
    val channelId: String,
    val channelName: String,
    val live: Boolean,
    val block: BlockWindow?,
    val nextBlock: BlockWindow?
) {
    /** The block for a slot starting at ms: the current or the next one when their window holds it. */
    fun blockFor(ms: Long): BlockWindow? = when {
        block?.contains(ms) == true -> block
        nextBlock?.contains(ms) == true -> nextBlock
        else -> null
    }
}

object RadioBlocks {

    /**
     * Which block covers nowMs in zone: [start_min, end_min), on its days; if two overlap the one
     * with the later start_min wins. A gap (no block) gives null.
     */
    fun at(blocks: List<BlockDef>, zone: ZoneId, nowMs: Long): BlockWindow? {
        if (blocks.isEmpty()) return null
        val now = ZonedDateTime.ofInstant(Instant.ofEpochMilli(nowMs), zone)
        val minute = now.hour * 60 + now.minute
        val day = now.dayOfWeek.value
        val hit = blocks
            .filter { (it.days == null || day in it.days) && minute >= it.startMin && minute < it.endMin }
            .maxByOrNull { it.startMin } ?: return null
        val date = now.toLocalDate()
        // Wall-clock times on that date, so a daylight saving day still ends a block at 6 AM.
        fun at(min: Int): Long =
            (if (min >= 1440) date.plusDays(1).atStartOfDay(zone) else date.atTime(min / 60, min % 60).atZone(zone))
                .toInstant().toEpochMilli()
        return BlockWindow(
            id = hit.id,
            name = hit.name,
            tagline = hit.tagline,
            startsMs = at(hit.startMin),
            endsMs = at(hit.endMin)
        )
    }

    /** "6 AM", "3:30 PM": a clock time in the listener's zone, 12-hour like the rest of the app. */
    fun clock(ms: Long, zone: ZoneId): String {
        val t = ZonedDateTime.ofInstant(Instant.ofEpochMilli(ms), zone)
        val pattern = if (t.minute == 0) "h a" else "h:mm a"
        return t.format(DateTimeFormatter.ofPattern(pattern, Locale.US))
    }

    /** "Late Night until 6 AM", or just the name when the end is unknown. */
    fun untilLabel(b: BlockWindow, zone: ZoneId): String =
        if (b.endsMs > b.startsMs) "${b.name} until ${clock(b.endsMs, zone)}" else b.name
}

/** Reads radio_lineup() and radio_channel_now() JSON. Lenient: bad rows are skipped, never thrown. */
object RadioLineupJson {

    private val SLUG = Regex("^[a-z0-9_-]{1,40}$")

    /** A channel id the app accepts from the page or the car: a short lowercase slug. */
    fun validId(id: String?): Boolean = id != null && SLUG.matches(id)

    private fun str(o: JSONObject, k: String): String? =
        if (!o.has(k) || o.isNull(k)) null else o.optString(k).trim().takeIf { it.isNotEmpty() && it != "null" }

    private fun strings(a: JSONArray?): List<String> {
        if (a == null) return emptyList()
        val out = ArrayList<String>()
        for (i in 0 until a.length()) {
            val s = a.optString(i).trim()
            if (s.isNotEmpty() && s != "null") out.add(s)
        }
        return out
    }

    /** {id,name,tagline,starts_ms,ends_ms} or null. */
    fun window(o: JSONObject?): BlockWindow? {
        if (o == null) return null
        val id = str(o, "id") ?: return null
        val starts = o.optLong("starts_ms", 0L)
        val ends = o.optLong("ends_ms", 0L)
        return BlockWindow(id, str(o, "name") ?: id, str(o, "tagline"), starts, ends)
    }

    fun blockDef(o: JSONObject): BlockDef? {
        val id = str(o, "id") ?: return null
        if (!o.has("start_min") || !o.has("end_min")) return null
        val start = o.optInt("start_min", -1)
        val end = o.optInt("end_min", -1)
        if (start < 0 || end > 1440 || end <= start) return null
        val days = if (o.isNull("days") || o.optJSONArray("days") == null) null else {
            val a = o.optJSONArray("days")!!
            (0 until a.length()).map { a.optInt(it, 0) }.filter { it in 1..7 }.toSet().takeIf { it.isNotEmpty() }
        }
        return BlockDef(
            id = id,
            name = str(o, "name") ?: id,
            tagline = str(o, "tagline"),
            startMin = start,
            endMin = end,
            days = days,
            genres = strings(o.optJSONArray("genres")),
            lean = o.optDouble("lean", 0.0).let { if (it.isNaN()) 0.0 else it.coerceIn(0.0, 1.0) }
        )
    }

    fun channel(o: JSONObject): RadioChannel? {
        val id = str(o, "id")?.takeIf { validId(it) } ?: return null
        val blocksJson = o.optJSONArray("blocks")
        val blocks = ArrayList<BlockDef>()
        if (blocksJson != null) for (i in 0 until blocksJson.length()) blocksJson.optJSONObject(i)?.let { blockDef(it) }?.let { blocks.add(it) }
        return RadioChannel(
            id = id,
            name = str(o, "name") ?: if (id == FLAGSHIP_CHANNEL) FLAGSHIP_NAME else id,
            tagline = str(o, "tagline"),
            genres = strings(o.optJSONArray("genres")),
            live = o.optBoolean("live", false),
            sort = o.optInt("sort", 0),
            trackCount = o.optInt("track_count", 0),
            blocks = blocks,
            blockNow = window(o.optJSONObject("block_now")),
            blockNext = window(o.optJSONObject("block_next"))
        )
    }

    /** Parses radio_lineup(). Throws only when the body is not a JSON object with a channels array. */
    fun lineup(body: String): RadioLineup {
        val o = JSONObject(body)
        val arr = o.optJSONArray("channels") ?: throw IllegalArgumentException("radio_lineup has no channels")
        val chans = ArrayList<RadioChannel>()
        val seen = HashSet<String>()
        for (i in 0 until arr.length()) {
            val c = arr.optJSONObject(i)?.let { channel(it) } ?: continue
            if (seen.add(c.id)) chans.add(c)
        }
        if (chans.isEmpty()) throw IllegalArgumentException("radio_lineup has no usable channels")
        chans.sortWith(compareBy<RadioChannel>({ it.sort }, { it.name.lowercase() }))
        return RadioLineup(
            version = o.optInt("version", 1),
            station = str(o, "station") ?: FLAGSHIP_NAME,
            tz = str(o, "tz") ?: STATION_TZ,
            host = str(o, "host"),
            channels = chans
        )
    }

    /** The lineup when radio_lineup() cannot be read and nothing is cached: one station, as before. */
    fun single(): RadioLineup = RadioLineup(
        version = 1,
        station = FLAGSHIP_NAME,
        tz = STATION_TZ,
        host = null,
        channels = listOf(
            RadioChannel(FLAGSHIP_CHANNEL, FLAGSHIP_NAME, null, emptyList(), live = true, sort = 0, trackCount = 0,
                blocks = emptyList(), blockNow = null, blockNext = null)
        ),
        fromServer = false
    )

    /**
     * The channel, block and next_block keys of a radio_channel_now() (or v1 radio_now()) answer.
     * Older radio_now() answers have none: then it is the flagship, block unknown.
     */
    fun channelNow(o: JSONObject, askedFor: String): ChannelNowInfo {
        val ch = o.optJSONObject("channel")
        val id = ch?.let { str(it, "id") }?.takeIf { validId(it) } ?: askedFor
        val name = ch?.let { str(it, "name") } ?: if (id == FLAGSHIP_CHANNEL) FLAGSHIP_NAME else id
        val live = ch?.optBoolean("live", id == FLAGSHIP_CHANNEL) ?: (id == FLAGSHIP_CHANNEL)
        return ChannelNowInfo(id, name, live, window(o.optJSONObject("block")), window(o.optJSONObject("next_block")))
    }
}

/** What the car's Radio tab shows, worked out without Android classes so it can be unit tested. */
object StationList {
    /** Every channel the server sent, the live one first, then the server's own order. */
    fun ordered(lineup: RadioLineup): List<RadioChannel> =
        lineup.channels.sortedWith(compareBy<RadioChannel>({ !it.live }, { it.sort }))

    /** The name under a station tile. "ONUS Backroads" reads "Backroads", so narrow tiles do not cut it off. */
    fun title(c: RadioChannel): String =
        if (c.live) "${c.name}, live" else c.name.removePrefix("ONUS ").trim().ifEmpty { c.name }

    /**
     * Changes when the list the car shows would change: a channel opens, closes, moves or is renamed,
     * another one is tuned in, or its time block changes. The service then asks the car to reload.
     */
    fun signature(lineup: RadioLineup, nowMs: Long, selected: String, tunedIn: Boolean): String =
        ordered(lineup).joinToString("|") { c ->
            listOf(c.id, title(c), c.tagline ?: "", lineup.blockAt(c.id, nowMs)?.id ?: "", if (tunedIn && c.id == selected) "on" else "").joinToString("~")
        }
}

/** Media ids of the rows that tune in to one channel (the car's Radio tab): "channel:<id>". */
object ChannelRows {
    const val PREFIX = "channel:"

    /** The channel id of a "channel:<id>" row, or null. */
    fun channelOf(mediaId: String?): String? =
        mediaId?.takeIf { it.startsWith(PREFIX) }?.removePrefix(PREFIX)?.takeIf { RadioLineupJson.validId(it) }
}

/** "ONUS Radio, Late Night" or "ONUS Heavy": what the player shows as the station line. */
fun stationLabel(channelName: String, blockName: String?): String =
    if (blockName.isNullOrBlank()) channelName else "$channelName, $blockName"
