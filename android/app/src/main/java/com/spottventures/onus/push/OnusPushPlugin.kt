package com.spottventures.onus.push

import android.Manifest
import android.os.Build
import androidx.core.app.NotificationManagerCompat
import com.getcapacitor.JSObject
import com.getcapacitor.PermissionState
import com.getcapacitor.Plugin
import com.getcapacitor.PluginCall
import com.getcapacitor.PluginMethod
import com.getcapacitor.annotation.CapacitorPlugin
import com.getcapacitor.annotation.Permission
import com.getcapacitor.annotation.PermissionCallback
import com.google.firebase.installations.FirebaseInstallations
import com.google.firebase.messaging.FirebaseMessaging

/**
 * OnusPush: push notifications for the Settings switch. status(), turnOn() and turnOff() all answer
 * { available, permission: "granted" | "denied" | "prompt", on, token }. "token" events carry { token, previous }.
 * The token is the phone's Firebase installation id, which replaced the older registration tokens.
 * The permission question only ever comes from turnOn. The page saves the token on the server and removes it there.
 */
@CapacitorPlugin(
    name = "OnusPush",
    permissions = [Permission(alias = "notifications", strings = [Manifest.permission.POST_NOTIFICATIONS])]
)
class OnusPushPlugin : Plugin() {

    private val tokenListener: (String, String?) -> Unit = { token, previous ->
        val event = JSObject()
        event.put("token", token)
        event.put("previous", previous)
        notifyListeners("token", event, true)
    }

    override fun load() {
        if (!PushState.available(context)) return
        PushState.onTokenChange = tokenListener
        // Turned off while offline: Firebase still has this phone, so tell it now.
        val saved = PushState.read(context)
        if (!saved.on && saved.token != null) unregister { }
    }

    override fun handleOnDestroy() {
        if (PushState.onTokenChange === tokenListener) PushState.onTokenChange = null
    }

    @PluginMethod
    fun status(call: PluginCall) = call.resolve(statusNow())

    @PluginMethod
    fun turnOn(call: PluginCall) {
        if (!PushState.available(context)) {
            call.reject("push is not set up in this build")
            return
        }
        if (Build.VERSION.SDK_INT >= 33 && getPermissionState("notifications") != PermissionState.GRANTED) {
            requestPermissionForAlias("notifications", call, "afterNotificationAsk")
            return
        }
        register(call)
    }

    @PermissionCallback
    private fun afterNotificationAsk(call: PluginCall) {
        register(call)
    }

    private fun register(call: PluginCall) {
        // The person said no, or notifications are off for ONUS in the phone's settings. The page reads that from the status.
        if (!allowed()) {
            call.resolve(statusNow())
            return
        }
        OnusMessagingService.createChannels(context)
        val messaging = FirebaseMessaging.getInstance()
        // Lets Firebase keep the registration fresh from now on. It is off until here (AndroidManifest.xml).
        messaging.isAutoInitEnabled = true
        messaging.register().addOnCompleteListener { registered ->
            if (!registered.isSuccessful) {
                messaging.isAutoInitEnabled = false
                call.reject("could not register for push")
                return@addOnCompleteListener
            }
            FirebaseInstallations.getInstance().id.addOnCompleteListener { found ->
                val token = if (found.isSuccessful) found.result else null
                if (token.isNullOrEmpty()) {
                    messaging.isAutoInitEnabled = false
                    call.reject("could not read the push id")
                } else {
                    PushState.write(context, true, token)
                    call.resolve(statusNow())
                }
            }
        }
    }

    /** Off on this phone at once, even with no connection: a push that still arrives is not shown. */
    @PluginMethod
    fun turnOff(call: PluginCall) {
        val saved = PushState.read(context)
        if (!PushState.available(context) || (!saved.on && saved.token == null)) {
            call.resolve(statusNow())
            return
        }
        PushState.write(context, false, saved.token)
        unregister { call.resolve(statusNow()) }
    }

    /** Ends the registration. The id stays saved until Firebase confirms, so load() can try again. */
    private fun unregister(done: () -> Unit) {
        val messaging = FirebaseMessaging.getInstance()
        messaging.isAutoInitEnabled = false
        messaging.unregister().addOnCompleteListener { ended ->
            if (ended.isSuccessful && !PushState.read(context).on) PushState.write(context, false, null)
            done()
        }
    }

    private fun allowed(): Boolean = NotificationManagerCompat.from(context).areNotificationsEnabled()

    private fun statusNow(): JSObject {
        val saved = PushState.read(context)
        val allowed = allowed()
        val canAsk = Build.VERSION.SDK_INT >= 33 &&
            getPermissionState("notifications").let { it != PermissionState.GRANTED && it != PermissionState.DENIED }
        val out = JSObject()
        out.put("available", PushState.available(context))
        out.put("permission", if (allowed) "granted" else if (canAsk) "prompt" else "denied")
        out.put("on", saved.on && allowed)
        out.put("token", saved.token)
        return out
    }
}
