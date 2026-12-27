package com.spottventures.onus.wake

import android.content.BroadcastReceiver
import android.content.Context
import android.content.Intent
import android.util.Log
import androidx.core.content.ContextCompat

/** The alarm itself, and everything after which Android has forgotten it or its time has moved. */
class WakeReceiver : BroadcastReceiver() {

    override fun onReceive(context: Context, intent: Intent) {
        Log.i("OnusWake", "received ${intent.action}")
        if (intent.action != RING) {
            WakeAlarm.schedule(context)
            return
        }
        WakeAlarm.rang(context)
        try {
            // An alarm the person set may start this from the background.
            ContextCompat.startForegroundService(context, Intent(context, WakeService::class.java).setAction(RING))
        } catch (e: Exception) {
            Log.e("OnusWake", "the wake-up song could not start", e)
        }
    }

    companion object {
        const val RING = "com.spottventures.onus.WAKE_RING"
    }
}
