package com.spottventures.onus.wake

import android.Manifest
import android.content.Intent
import android.net.Uri
import android.os.Build
import android.provider.Settings
import android.util.Log
import androidx.core.app.NotificationManagerCompat
import com.getcapacitor.JSObject
import com.getcapacitor.PermissionState
import com.getcapacitor.Plugin
import com.getcapacitor.PluginCall
import com.getcapacitor.PluginMethod
import com.getcapacitor.annotation.CapacitorPlugin
import com.getcapacitor.annotation.Permission
import com.getcapacitor.annotation.PermissionCallback
import java.time.ZoneId
import org.json.JSONObject

/**
 * OnusWake: the wake-up song for the page, see src/native/onusWake.ts. get(), set(plan), clear(), stop() and snooze() all
 * answer { plan, next, snoozed, allowed, notes, ringing }: next is clock time in ms, allowed says whether Android lets ONUS
 * ring on time, and notes whether the Stop button can show outside the app. "changed" events say to ask again.
 */
@CapacitorPlugin(
    name = "OnusWake",
    permissions = [Permission(alias = "notifications", strings = [Manifest.permission.POST_NOTIFICATIONS])]
)
class OnusWakePlugin : Plugin() {

    private val changed: () -> Unit = { notifyListeners("changed", JSObject()) }

    override fun load() {
        WakeService.changed = changed
    }

    override fun handleOnDestroy() {
        if (WakeService.changed === changed) WakeService.changed = null
    }

    /** Back from the phone's settings: what is allowed may have changed. */
    override fun handleOnResume() {
        super.handleOnResume()
        WakeAlarm.schedule(context)
        changed()
    }

    private fun answer(call: PluginCall) {
        val out = JSObject()
        out.put("plan", WakeAlarm.plan(context)?.let { WakeRules.write(it) } ?: JSONObject.NULL)
        out.put("next", WakeAlarm.next(context) ?: JSONObject.NULL)
        out.put("snoozed", WakeAlarm.snoozeAt(context) > System.currentTimeMillis())
        out.put("allowed", WakeAlarm.allowed(context))
        out.put("notes", NotificationManagerCompat.from(context).areNotificationsEnabled())
        out.put("ringing", WakeService.ringing)
        call.resolve(out)
    }

    @PluginMethod
    fun get(call: PluginCall) = answer(call)

    /** { hour, minute, days, kind, id, name, artist, art, audio }. No days: once, the next time the clock says so. */
    @PluginMethod
    fun set(call: PluginCall) {
        val read = WakeRules.read(call.data)
        if (read == null) {
            call.reject("That wake-up song is not whole.")
            return
        }
        val date = if (read.days.isEmpty()) WakeRules.dateFor(read.hour, read.minute, System.currentTimeMillis(), ZoneId.systemDefault()) else null
        WakeAlarm.save(context, read.copy(on = true, date = date))
        // Without notifications there is no Stop button on the lock screen. The alarm is set either way.
        if (Build.VERSION.SDK_INT >= 33 && getPermissionState("notifications") != PermissionState.GRANTED) {
            requestPermissionForAlias("notifications", call, "afterNotificationAsk")
            return
        }
        answer(call)
    }

    @PermissionCallback
    private fun afterNotificationAsk(call: PluginCall) = answer(call)

    @PluginMethod
    fun clear(call: PluginCall) {
        WakeAlarm.plan(context)?.let { WakeAlarm.save(context, it.copy(on = false)) }
        answer(call)
    }

    @PluginMethod
    fun stop(call: PluginCall) = tell(call, WakeService.STOP)

    @PluginMethod
    fun snooze(call: PluginCall) = tell(call, WakeService.SNOOZE)

    private fun tell(call: PluginCall, action: String) {
        activity.runOnUiThread {
            if (WakeService.ringing) context.startService(WakeService.intent(context, action))
            // The service takes it on the same thread right after this.
            bridge.webView.postDelayed({ answer(call) }, 250)
        }
    }

    /** The phone's own page where the person lets ONUS ring on time. */
    @PluginMethod
    fun openSettings(call: PluginCall) {
        val intent = if (Build.VERSION.SDK_INT >= 31 && !WakeAlarm.allowed(context)) Intent(Settings.ACTION_REQUEST_SCHEDULE_EXACT_ALARM, Uri.parse("package:${context.packageName}"))
        else Intent(Settings.ACTION_APP_NOTIFICATION_SETTINGS).putExtra(Settings.EXTRA_APP_PACKAGE, context.packageName)
        try {
            activity.startActivity(intent)
            call.resolve()
        } catch (e: RuntimeException) {
            Log.w("OnusWake", "settings did not open", e)
            call.reject("The settings did not open.")
        }
    }
}
