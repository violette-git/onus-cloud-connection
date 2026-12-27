package com.spottventures.onus.player

import android.content.Context
import android.util.Log
import org.json.JSONArray
import org.json.JSONObject
import java.io.File
import java.util.concurrent.Executors

/** One song as it was really heard on this phone. channel: the radio channel, or null for a song the person picked. */
data class HeardSong(val songId: String, val channel: String?, val seconds: Int, val at: Long)

/** Adds up how long the song on now really sounds: pauses don't count, and less than 10 seconds is no listening. */
class HeardMeter(private val leastMs: Long = 10_000L) {
    private var song: String? = null
    private var channel: String? = null
    private var at = 0L
    private var sum = 0L
    private var since: Long? = null

    /** The player as it is now (now: running clock, wall: time of day). Gives back the song that is over, if one is. */
    fun update(songId: String?, channelId: String?, playing: Boolean, now: Long, wall: Long): HeardSong? {
        count(now)
        var done: HeardSong? = null
        if (songId != song || channelId != channel) {
            done = open()
            song = songId
            channel = channelId
            sum = 0L
        }
        if (playing && songId != null) {
            if (sum == 0L) at = wall
            since = now
        }
        return done
    }

    /** The song starts over (repeat), or the player goes away. */
    fun end(now: Long): HeardSong? {
        count(now)
        val done = open()
        drop()
        return done
    }

    /** The song on now, as far as it was heard until the last look. Null under 10 seconds. */
    fun open(): HeardSong? = song?.takeIf { sum >= leastMs }?.let { HeardSong(it, channel, (sum / 1000).toInt(), at) }

    fun drop() {
        song = null
        channel = null
        sum = 0L
        since = null
    }

    private fun count(now: Long) {
        since?.let { sum += (now - it).coerceAtLeast(0L) }
        since = null
    }
}

/** The small file the list waits in until the page takes it. Nothing is written while it is off. */
class HeardFile(private val file: File) {
    private var known: Boolean? = null

    @Synchronized
    fun on(): Boolean = known ?: read().optBoolean("on", false).also { known = it }

    /** Off empties the list. */
    @Synchronized
    fun set(on: Boolean) {
        if (!on) file.delete()
        else if (!on()) write(JSONObject().put("on", true))
        known = on
    }

    @Synchronized
    fun add(song: HeardSong) {
        if (!on()) return
        val o = read()
        val old = o.optJSONArray("rows") ?: JSONArray()
        val rows = JSONArray()
        for (i in maxOf(0, old.length() + 1 - MOST) until old.length()) rows.put(old.get(i))
        rows.put(json(song))
        write(JSONObject().put("on", true).put("rows", rows))
    }

    /** A paused song: kept beside the list, in case the app is closed before it goes on. */
    @Synchronized
    fun hold(song: HeardSong) {
        if (on()) write(read().put("open", json(song)))
    }

    /** The app starts anew: a song that was only paused when it closed is over. */
    @Synchronized
    fun adopt() {
        if (!on()) return
        val open = read().optJSONObject("open") ?: return
        song(open)?.let { add(it) }
    }

    /** Hands over the list and empties it. The song on now is not in it. */
    @Synchronized
    fun take(): List<HeardSong> {
        if (!on()) return emptyList()
        val o = read()
        val rows = o.optJSONArray("rows") ?: return emptyList()
        o.remove("rows")
        write(o)
        return (0 until rows.length()).mapNotNull { i -> rows.optJSONObject(i)?.let { song(it) } }
    }

    private fun json(s: HeardSong) = JSONObject().put("s", s.songId).put("c", s.channel ?: JSONObject.NULL).put("n", s.seconds).put("t", s.at)

    private fun song(o: JSONObject): HeardSong? {
        val id = o.optString("s")
        if (id.isEmpty()) return null
        return HeardSong(id, if (o.isNull("c")) null else o.optString("c"), o.optInt("n"), o.optLong("t"))
    }

    private fun read(): JSONObject = try { JSONObject(file.readText()) } catch (e: Exception) { JSONObject() }

    private fun write(o: JSONObject) {
        // Written beside it and moved over it, so a phone that dies in the middle keeps the old list.
        val part = File(file.path + ".part")
        part.writeText(o.put("on", true).toString())
        part.renameTo(file)
    }

    companion object {
        const val MOST = 500
    }
}

/**
 * The songs heard with the page asleep, for people who keep a listening history. Off until the page turns it on, and
 * signing out turns it off and empties it. It stays on this phone until the page takes it.
 */
object HeardLog {
    private val io = Executors.newSingleThreadExecutor()
    @Volatile private var one: HeardFile? = null

    fun file(ctx: Context): HeardFile = one ?: synchronized(this) { one ?: HeardFile(File(ctx.applicationContext.noBackupFilesDir, "onus-heard")).also { one = it } }

    /** Work on the file, in order and off the player's thread. */
    fun later(ctx: Context, work: (HeardFile) -> Unit) {
        val f = file(ctx)
        io.execute { try { work(f) } catch (e: Exception) { Log.w("OnusHeard", "list not written: ${e.message}") } }
    }
}
