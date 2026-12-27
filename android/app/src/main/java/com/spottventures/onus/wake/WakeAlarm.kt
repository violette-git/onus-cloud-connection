package com.spottventures.onus.wake

import android.app.AlarmManager
import android.app.PendingIntent
import android.content.Context
import android.content.Intent
import android.content.SharedPreferences
import android.os.Build
import android.util.Log
import com.spottventures.onus.MainActivity
import org.json.JSONArray
import org.json.JSONObject
import java.time.Instant
import java.time.LocalDate
import java.time.LocalDateTime
import java.time.LocalTime
import java.time.ZoneId

/** A wake-up song as the person set it. days: 1 (Monday) to 7 (Sunday), empty for once, on date. */
data class WakePlan(
    val on: Boolean,
    val hour: Int,
    val minute: Int,
    val days: Set<Int>,
    /** The day of a one-time alarm, like 2026-12-27. */
    val date: String?,
    /** "station", "liked", "playlist" or "song". */
    val kind: String,
    /** The channel, playlist or song. */
    val id: String,
    val name: String,
    val artist: String = "",
    val art: String = "",
    val audio: String = ""
)

/** What does not need a phone: when it rings next, how loud it is, and how it is written down. */
object WakeRules {
    const val SNOOZE_MS = 9 * 60_000L
    /** From quiet to full over this long. */
    const val RISE_MS = 60_000L
    /** Nothing plays after this long: the soft tone starts. */
    const val QUIET_MS = 20_000L

    val KINDS = setOf("station", "liked", "playlist", "song")

    /** Quiet at first, and slower at the start than a straight line, the way ears hear it. */
    fun level(sinceMs: Long): Float {
        val share = (sinceMs.toFloat() / RISE_MS).coerceIn(0f, 1f)
        return 0.04f + 0.96f * share * share
    }

    /** The day a one-time alarm at this time is for: today when that is still to come, else tomorrow. */
    fun dateFor(hour: Int, minute: Int, nowMs: Long, zone: ZoneId): String {
        val now = Instant.ofEpochMilli(nowMs).atZone(zone)
        val today = now.toLocalDate()
        return (if (at(today, hour, minute, zone) > nowMs) today else today.plusDays(1)).toString()
    }

    private fun at(day: LocalDate, hour: Int, minute: Int, zone: ZoneId): Long =
        LocalDateTime.of(day, LocalTime.of(hour, minute)).atZone(zone).toInstant().toEpochMilli()

    /** When the plan rings next, or null: it is off, or its one day is over. */
    fun next(plan: WakePlan, nowMs: Long, zone: ZoneId): Long? {
        if (!plan.on) return null
        if (plan.days.isEmpty()) {
            val day = try { LocalDate.parse(plan.date ?: return null) } catch (e: Exception) { return null }
            return at(day, plan.hour, plan.minute, zone).takeIf { it > nowMs }
        }
        val today = Instant.ofEpochMilli(nowMs).atZone(zone).toLocalDate()
        for (d in 0L..7L) {
            val day = today.plusDays(d)
            if (day.dayOfWeek.value !in plan.days) continue
            val t = at(day, plan.hour, plan.minute, zone)
            if (t > nowMs) return t
        }
        return null
    }

    /** The next ring of all: the plan's own, or a snooze before it. */
    fun due(plan: WakePlan?, snoozeAt: Long, nowMs: Long, zone: ZoneId): Long? =
        listOfNotNull(plan?.let { next(it, nowMs, zone) }, snoozeAt.takeIf { it > nowMs }).minOrNull()

    /** A one-time plan whose time has come is done. It stays written down, so it can be set again. */
    fun afterRing(plan: WakePlan, nowMs: Long, zone: ZoneId): WakePlan =
        if (plan.on && plan.days.isEmpty() && next(plan, nowMs, zone) == null) plan.copy(on = false) else plan

    fun write(p: WakePlan): JSONObject = JSONObject()
        .put("on", p.on).put("hour", p.hour).put("minute", p.minute).put("days", JSONArray(p.days.sorted()))
        .put("date", p.date ?: JSONObject.NULL).put("kind", p.kind).put("id", p.id).put("name", p.name)
        .put("artist", p.artist).put("art", p.art).put("audio", p.audio)

    /** Null for anything that is not a whole plan. */
    fun read(o: JSONObject): WakePlan? {
        val hour = o.optInt("hour", -1)
        val minute = o.optInt("minute", -1)
        val kind = o.optString("kind")
        if (hour !in 0..23 || minute !in 0..59 || kind !in KINDS) return null
        val list = o.optJSONArray("days") ?: JSONArray()
        val days = (0 until list.length()).map { list.optInt(it) }.filter { it in 1..7 }.toSet()
        val id = o.optString("id")
        val audio = o.optString("audio")
        if (kind == "playlist" && id.isEmpty() || kind == "song" && !audio.startsWith("https://")) return null
        return WakePlan(
            on = o.optBoolean("on", true), hour = hour, minute = minute, days = days,
            date = if (o.isNull("date")) null else o.optString("date"),
            kind = kind, id = id, name = o.optString("name").take(200), artist = o.optString("artist").take(200),
            art = o.optString("art"), audio = audio
        )
    }
}

/**
 * The one wake-up alarm of this phone. It is kept in storage that can be read before the phone is unlocked, because phones
 * restart themselves at night for updates, and then nothing else of ONUS can be read until someone types the code.
 */
object WakeAlarm {
    private const val TAG = "OnusWake"

    private fun prefs(ctx: Context): SharedPreferences =
        ctx.applicationContext.createDeviceProtectedStorageContext().getSharedPreferences("onus_wake", Context.MODE_PRIVATE)

    fun plan(ctx: Context): WakePlan? = try {
        prefs(ctx).getString("plan", null)?.let { WakeRules.read(JSONObject(it)) }
    } catch (e: Exception) { null }

    fun snoozeAt(ctx: Context): Long = prefs(ctx).getLong("snooze", 0L)

    /** Saves the plan (null: none) and sets the alarm for it. Any snooze is over. */
    fun save(ctx: Context, plan: WakePlan?): Long? {
        val e = prefs(ctx).edit().remove("snooze")
        if (plan == null) e.remove("plan") else e.putString("plan", WakeRules.write(plan).toString())
        e.commit()
        return schedule(ctx)
    }

    /** Rings again after a while. The plan's own times stay. */
    fun snooze(ctx: Context, ms: Long = WakeRules.SNOOZE_MS): Long? {
        prefs(ctx).edit().putLong("snooze", System.currentTimeMillis() + ms).commit()
        return schedule(ctx)
    }

    /** It rings now: a one-time plan is done, and the next one is set. */
    fun rang(ctx: Context) {
        val now = System.currentTimeMillis()
        val plan = plan(ctx)
        val e = prefs(ctx).edit()
        if (snoozeAt(ctx) <= now) e.remove("snooze")
        if (plan != null) e.putString("plan", WakeRules.write(WakeRules.afterRing(plan, now, ZoneId.systemDefault())).toString())
        e.commit()
        schedule(ctx)
    }

    /** From Android 12 on the person has to allow alarms for an app that is not a clock. */
    fun allowed(ctx: Context): Boolean =
        Build.VERSION.SDK_INT < 31 || ctx.getSystemService(AlarmManager::class.java).canScheduleExactAlarms()

    fun next(ctx: Context): Long? = WakeRules.due(plan(ctx), snoozeAt(ctx), System.currentTimeMillis(), ZoneId.systemDefault())

    /**
     * Hands Android the next ring, or takes it back. Called after every change, and after a restart, an update of the app,
     * a new time or time zone, and when alarms get allowed. Gives the time, or null when nothing is set.
     */
    fun schedule(ctx: Context): Long? {
        val alarms = ctx.getSystemService(AlarmManager::class.java)
        val ring = PendingIntent.getBroadcast(
            ctx, 0, Intent(ctx, WakeReceiver::class.java).setAction(WakeReceiver.RING),
            PendingIntent.FLAG_UPDATE_CURRENT or PendingIntent.FLAG_IMMUTABLE
        )
        alarms.cancel(ring)
        val at = next(ctx) ?: return null
        if (!allowed(ctx)) {
            Log.w(TAG, "alarms are not allowed for ONUS, so nothing is set")
            return null
        }
        val open = PendingIntent.getActivity(ctx, 0, Intent(ctx, MainActivity::class.java), PendingIntent.FLAG_UPDATE_CURRENT or PendingIntent.FLAG_IMMUTABLE)
        return try {
            // The kind a clock app sets: on time in the phone's deepest sleep, and shown beside the time.
            alarms.setAlarmClock(AlarmManager.AlarmClockInfo(at, open), ring)
            Log.i(TAG, "wake-up song set for $at")
            at
        } catch (e: SecurityException) {
            Log.w(TAG, "alarm refused: ${e.message}")
            null
        }
    }
}
