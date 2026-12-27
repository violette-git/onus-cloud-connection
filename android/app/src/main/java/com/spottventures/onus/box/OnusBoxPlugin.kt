package com.spottventures.onus.box

import android.os.Handler
import android.os.Looper
import com.getcapacitor.JSObject
import com.getcapacitor.Plugin
import com.getcapacitor.PluginCall
import com.getcapacitor.PluginMethod
import com.getcapacitor.annotation.CapacitorPlugin

/**
 * OnusBox: the page says when the small Suno player opens and closes (src/native/onusBox.ts), so it can play on with ONUS
 * off the screen. A "stop" event asks the page to close it.
 */
@CapacitorPlugin(name = "OnusBox")
class OnusBoxPlugin : Plugin() {

    private val main = Handler(Looper.getMainLooper())
    private val ask: () -> Unit = {
        val which = BoxPlay.openedAt
        notifyListeners("stop", JSObject())
        // A page that doesn't answer: take the player out of it, so that Stop always stops.
        main.postDelayed({
            if (BoxPlay.state != BoxSound.State.CLOSED && BoxPlay.openedAt == which) bridge.webView.evaluateJavascript("document.querySelectorAll('.oa-dock iframe').forEach((f) => f.remove())") { BoxPlay.closed() }
        }, 1_500)
    }

    override fun load() {
        BoxPlay.close = ask
    }

    @PluginMethod
    fun open(call: PluginCall) {
        val title = call.getString("title")?.take(200) ?: ""
        val song = call.getString("songId")
        val art = call.getString("art")
        main.post {
            BoxPlay.open(context, title, song, art)
            call.resolve()
        }
    }

    @PluginMethod
    fun close(call: PluginCall) {
        main.post {
            BoxPlay.closed()
            call.resolve()
        }
    }

    override fun handleOnResume() {
        super.handleOnResume()
        BoxPlay.inHand = true
    }

    /** Still on the screen: the last moment at which Android always lets a service start. */
    override fun handleOnPause() {
        super.handleOnPause()
        BoxPlay.inHand = false
    }

    override fun handleOnStart() {
        super.handleOnStart()
        BoxPlay.visible = true
    }

    override fun handleOnStop() {
        super.handleOnStop()
        BoxPlay.visible = false
    }

    /** The screen is gone, and the page with it. */
    override fun handleOnDestroy() {
        if (BoxPlay.close === ask) {
            BoxPlay.close = null
            BoxPlay.gone()
        }
        super.handleOnDestroy()
    }
}
