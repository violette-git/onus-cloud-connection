package com.spottventures.onus.fold

import android.content.Intent
import android.content.res.Configuration
import android.os.Build
import android.os.Bundle
import android.os.Handler
import android.os.Looper
import android.os.SystemClock
import android.util.Log
import android.view.Display
import android.view.Surface
import android.view.WindowManager
import androidx.activity.ComponentActivity
import androidx.lifecycle.Lifecycle

/**
 * Android 14 can lose every app on a fold. When the phone is opened or closed just after it was turned, the display is
 * off for a moment, and Android hides the place all apps are drawn in without showing it again: only the status bar and
 * the taskbar are left on plain black until the next app starts. ONUS goes on drawing and playing, and its own window
 * looks fine from the inside, so it can't be seen from here (found on the emulator in December 2026: about 1 in 5 such
 * openings, never a plain one, never on Android 15, 16 and 17). With this, 30 of 30 hidden screens came back.
 *
 * Starting a screen makes Android show that place again. So after a fold that follows a turn, this opens an empty,
 * see-through screen that takes no touch and no keyboard, and closes it at once.
 */
class HiddenScreenFix(private val activity: ComponentActivity) {

    private val main = Handler(Looper.getMainLooper())
    private var rotation = -1
    private var screen = 0
    private var turnedAt = NEVER
    private var due = false
    private var looks = 0
    private val show = Runnable(::showAgain)

    /** What the window starts with. */
    fun start() {
        if (Build.VERSION.SDK_INT != Build.VERSION_CODES.UPSIDE_DOWN_CAKE) return
        rotation = display()?.rotation ?: Surface.ROTATION_0
        screen = activity.resources.configuration.smallestScreenWidthDp
    }

    /** Call it on every change of the window. */
    fun changed(to: Configuration) {
        if (rotation < 0) return
        val now = SystemClock.uptimeMillis()
        val turned = display()?.rotation ?: rotation
        if (turned != rotation) {
            rotation = turned
            turnedAt = now
        }
        // The two screens of a fold differ by far more than a bar that comes or goes.
        val width = to.smallestScreenWidthDp
        val folded = maxOf(width, screen) > minOf(width, screen) * 1.3
        if (folded) screen = width
        if (folded && now - turnedAt < TURN_COUNTS) due = true
        if (!due) return
        // A fold changes the window in several steps: only the last one counts.
        main.removeCallbacks(show)
        looks = 0
        main.postDelayed(show, SETTLED)
    }

    fun stop() = main.removeCallbacksAndMessages(null)

    private fun showAgain() {
        if (activity.isFinishing) return
        if (activity.lifecycle.currentState != Lifecycle.State.RESUMED || display()?.state != Display.STATE_ON) {
            // The display may only just be coming on. Put away or locked for longer: nothing to do, Android shows the
            // place itself when the app comes back.
            if (++looks < LOOKS) main.postDelayed(show, SETTLED) else due = false
            return
        }
        due = false
        Log.i("OnusFold", "folded just after a turn: asking Android to show the app again")
        activity.startActivity(Intent(activity, EmptyScreen::class.java).addFlags(Intent.FLAG_ACTIVITY_NO_ANIMATION))
    }

    @Suppress("DEPRECATION") // Its successor, activity.display, needs Android 11.
    private fun display(): Display? = activity.windowManager.defaultDisplay

    private companion object {
        const val NEVER = -1_000_000L
        const val TURN_COUNTS = 6_000L
        const val SETTLED = 700L
        const val LOOKS = 5
    }
}

/**
 * Nothing to see and nothing to touch, closed as soon as Android has shown it. See [HiddenScreenFix]. Closed any
 * earlier, a busy phone skips it, and the app stays hidden (1 in 13 on the emulator with a fixed 300 ms).
 */
class EmptyScreen : ComponentActivity() {

    override fun onCreate(savedInstanceState: Bundle?) {
        super.onCreate(savedInstanceState)
        val none = WindowManager.LayoutParams.FLAG_NOT_TOUCHABLE or WindowManager.LayoutParams.FLAG_NOT_FOCUSABLE
        window.setFlags(none, none)
        close(FALLBACK)
    }

    override fun onEnterAnimationComplete() {
        super.onEnterAnimationComplete()
        close(SHOWN)
    }

    private fun close(wait: Long) {
        Handler(Looper.getMainLooper()).postDelayed({ if (!isFinishing) finish() }, wait)
    }

    @Suppress("DEPRECATION") // Its successor needs Android 14 itself, and this one still works there.
    override fun finish() {
        Log.i("OnusFold", "the empty screen closes")
        super.finish()
        overridePendingTransition(0, 0)
    }

    private companion object {
        const val SHOWN = 100L
        const val FALLBACK = 4_000L
    }
}
