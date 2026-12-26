package com.spottventures.onus.player

import android.content.Context
import android.util.Log
import com.spottventures.onus.BuildConfig
import java.net.HttpURLConnection
import java.net.URL

/**
 * The radio channel the listener picked (kept in SharedPreferences, shared by the page, the car
 * and the service) and the channel lineup from radio_lineup(), cached in memory and on disk so the
 * car's Radio tab and the stream check work offline. Network calls run off the main thread only.
 */
object RadioChannelStore {
    private const val TAG = "OnusRadio"
    private const val PREFS = "onus_radio"
    private const val KEY_CHANNEL = "channel"
    private const val KEY_LINEUP = "lineup_json"
    private const val KEY_LINEUP_AT = "lineup_at"
    /** Same refresh as Tape Deck: every 10 minutes. */
    const val LINEUP_MAX_AGE_MS = 10 * 60_000L

    @Volatile private var mem: RadioLineup? = null
    @Volatile private var memAt = 0L

    /** The selected channel id ("onus" until the listener picks another). */
    fun selected(ctx: Context): String {
        val id = ctx.getSharedPreferences(PREFS, Context.MODE_PRIVATE).getString(KEY_CHANNEL, null)
        return if (RadioLineupJson.validId(id)) id!! else FLAGSHIP_CHANNEL
    }

    /** Saves the pick. Returns false (nothing saved) for an id that is not a channel slug. */
    fun select(ctx: Context, id: String): Boolean {
        if (!RadioLineupJson.validId(id)) return false
        val old = selected(ctx)
        ctx.getSharedPreferences(PREFS, Context.MODE_PRIVATE).edit().putString(KEY_CHANNEL, id).apply()
        if (old != id) Log.i(TAG, "radio channel selected: $id (was $old)")
        return true
    }

    /** The last lineup in memory, without any network (null before the first read). */
    fun cached(): RadioLineup? = mem

    /** The live channel id from the last lineup, else the flagship. No network. */
    fun liveId(): String = mem?.liveChannel()?.id ?: FLAGSHIP_CHANNEL

    /** The channel's display name from the last lineup, else a sensible default. No network. */
    fun nameOf(id: String): String = mem?.channel(id)?.name ?: if (id == FLAGSHIP_CHANNEL) FLAGSHIP_NAME else id

    /**
     * The lineup: memory if fresh, else radio_lineup() (saved to disk), else the disk copy, else
     * the single flagship station. Never throws. Off the main thread only.
     */
    fun lineup(ctx: Context, maxAgeMs: Long = LINEUP_MAX_AGE_MS): RadioLineup {
        val m = mem
        if (m != null && m.fromServer && System.currentTimeMillis() - memAt < maxAgeMs) return m
        try {
            val body = rpc("radio_lineup", "{}")
            val l = RadioLineupJson.lineup(body)
            mem = l; memAt = System.currentTimeMillis()
            ctx.getSharedPreferences(PREFS, Context.MODE_PRIVATE).edit()
                .putString(KEY_LINEUP, body).putLong(KEY_LINEUP_AT, memAt).apply()
            Log.i(TAG, "radio lineup: ${l.channels.joinToString(", ") { it.id }}")
            return l
        } catch (e: Exception) {
            Log.w(TAG, "radio lineup failed: ${e.message}")
        }
        if (m != null) return m
        val disk = ctx.getSharedPreferences(PREFS, Context.MODE_PRIVATE).getString(KEY_LINEUP, null)
        if (disk != null) {
            try {
                val l = RadioLineupJson.lineup(disk)
                mem = l; memAt = 0L // stale on purpose: the next call tries the network again
                Log.i(TAG, "radio lineup: offline copy (${l.channels.size} channels)")
                return l
            } catch (e: Exception) { Log.w(TAG, "radio lineup offline copy unreadable: ${e.message}") }
        }
        Log.i(TAG, "radio lineup: single station")
        return RadioLineupJson.single().also { mem = it; memAt = 0L }
    }

    /**
     * Debug builds only: pretends the phone last saw just the first n channels, so a test can check
     * that the car's list grows by itself when the server has more.
     */
    fun debugTrim(n: Int) {
        if (!BuildConfig.DEBUG) return
        val m = mem ?: return
        mem = m.copy(channels = m.channels.take(n)); memAt = System.currentTimeMillis()
        Log.i(TAG, "radio lineup trimmed for a test: ${mem?.channels?.joinToString(", ") { it.id }}")
    }

    /** POST /rest/v1/rpc/<fn> with the publishable key. Returns the body; throws RpcError on a non-2xx answer. */
    fun rpc(fn: String, body: String, timeoutMs: Int = 8000): String {
        val url = URL(BuildConfig.SUPABASE_URL.trimEnd('/') + "/rest/v1/rpc/" + fn)
        val key = BuildConfig.SUPABASE_PUBLISHABLE_KEY
        val conn = url.openConnection() as HttpURLConnection
        try {
            conn.requestMethod = "POST"
            conn.connectTimeout = timeoutMs
            conn.readTimeout = timeoutMs
            conn.doOutput = true
            conn.setRequestProperty("apikey", key)
            conn.setRequestProperty("Authorization", "Bearer $key")
            conn.setRequestProperty("Content-Type", "application/json")
            conn.outputStream.use { it.write(body.toByteArray()) }
            val code = conn.responseCode
            val text = (if (code in 200..299) conn.inputStream else conn.errorStream)?.bufferedReader()?.use { it.readText() } ?: ""
            if (code !in 200..299) throw RpcError(fn, code, text.take(200))
            return text
        } finally {
            conn.disconnect()
        }
    }
}

/** A Supabase RPC answered with an HTTP error (404 = the function is not there yet). */
class RpcError(val fn: String, val code: Int, val detail: String) : Exception("$fn returned $code")

/**
 * What the radio has on air, for the parts that only show it (the host's queue item, the page's state
 * event). Written by RadioClock on the main thread.
 */
object RadioOnAir {
    /** The channel the radio clock was last asked to play (channelId can differ on a fallback). */
    @Volatile var requested: String = FLAGSHIP_CHANNEL
    @Volatile var channelId: String = FLAGSHIP_CHANNEL
    @Volatile var channelName: String = FLAGSHIP_NAME
    @Volatile var blockId: String? = null
    @Volatile var blockName: String? = null
    @Volatile var blockEndsMs: Long = 0L

    fun label(): String = stationLabel(channelName, blockName)

    fun set(channelId: String, channelName: String, block: BlockWindow?) {
        this.channelId = channelId
        this.channelName = channelName
        blockId = block?.id
        blockName = block?.name
        blockEndsMs = block?.endsMs ?: 0L
    }
}
