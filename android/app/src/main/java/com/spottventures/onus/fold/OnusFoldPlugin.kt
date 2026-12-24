package com.spottventures.onus.fold

import android.util.Log
import android.view.ViewTreeObserver
import androidx.lifecycle.lifecycleScope
import androidx.window.layout.FoldingFeature
import androidx.window.layout.WindowInfoTracker
import com.getcapacitor.JSObject
import com.getcapacitor.Plugin
import com.getcapacitor.PluginCall
import com.getcapacitor.PluginMethod
import com.getcapacitor.annotation.CapacitorPlugin
import kotlinx.coroutines.Job
import kotlinx.coroutines.launch

/**
 * OnusFold: tells the page about the phone's fold (src/native/onusFold.ts). get() answers the fold as it is now,
 * the "fold" event carries each change and nothing else. Every number is measured from the page's top left corner.
 */
@CapacitorPlugin(name = "OnusFold")
class OnusFoldPlugin : Plugin() {

    private var fold: FoldingFeature? = null
    private var sent = FoldPlace.NONE

    // The phone tells about the fold before the page has its new size, so the place is worked out again after
    // every layout. tell() stays quiet when nothing moved.
    private val afterLayout = ViewTreeObserver.OnGlobalLayoutListener { tell() }

    private var watching: Job? = null

    override fun load() {
        activity.runOnUiThread { bridge.webView.viewTreeObserver.addOnGlobalLayoutListener(afterLayout) }
    }

    /** Watches while the app is on the screen, starting with the fold as it is when the app comes back. */
    override fun handleOnStart() {
        val screen = activity
        watching?.cancel()
        watching = screen.lifecycleScope.launch {
            WindowInfoTracker.getOrCreate(screen).windowLayoutInfo(screen).collect { info ->
                val folds = info.displayFeatures.filterIsInstance<FoldingFeature>()
                // A phone that folds twice has two. The page works with one: the one that is bent, else the first.
                fold = folds.firstOrNull { it.state == FoldingFeature.State.HALF_OPENED } ?: folds.firstOrNull()
                tell()
            }
        }
    }

    override fun handleOnStop() {
        watching?.cancel()
        watching = null
    }

    override fun handleOnDestroy() {
        bridge.webView?.viewTreeObserver?.removeOnGlobalLayoutListener(afterLayout)
    }

    @PluginMethod
    fun get(call: PluginCall) {
        activity.runOnUiThread { call.resolve(json(place())) }
    }

    private fun place(): FoldPlace {
        val feature = fold ?: return FoldPlace.NONE
        val web = bridge.webView ?: return FoldPlace.NONE
        val corner = IntArray(2)
        web.getLocationInWindow(corner)
        val crease = feature.bounds
        return foldOnPage(
            crease = PxBox(crease.left, crease.top, crease.right, crease.bottom),
            page = PxBox(corner[0], corner[1], corner[0] + web.width, corner[1] + web.height),
            density = web.resources.displayMetrics.density,
            vertical = feature.orientation == FoldingFeature.Orientation.VERTICAL,
            half = feature.state == FoldingFeature.State.HALF_OPENED
        )
    }

    private fun tell() {
        val now = place()
        if (now == sent) return
        sent = now
        val event = json(now)
        Log.i("OnusFold", "fold $event")
        // Kept until the page listens, so a change while the page is still loading is not lost.
        notifyListeners("fold", event, true)
    }

    private fun json(place: FoldPlace): JSObject {
        val out = JSObject()
        out.put("posture", place.posture)
        out.put("crease", place.crease ?: org.json.JSONObject.NULL)
        out.put("left", place.left)
        out.put("top", place.top)
        out.put("width", place.width)
        out.put("height", place.height)
        return out
    }
}
