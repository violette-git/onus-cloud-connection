package com.spottventures.onus.fold

import android.app.Activity
import android.graphics.Bitmap
import android.os.Handler
import android.os.Looper
import android.util.Log
import android.view.PixelCopy
import android.view.View

/**
 * On Android 14, opening a fold while the phone is still turning can leave the app's window plain black until the next
 * turn, though the page and the music go on (5 of 30 openings on the emulator, December 2026; never in Android's own
 * apps, which start their screen over). After each fold and turn this looks at what the window really shows. Plain black
 * everywhere is never a page of ONUS (its night is #0E0D0B), so then Android is asked for a fresh surface to draw on.
 */
class BlackScreenWatch(private val activity: Activity) {

    private val main = Handler(Looper.getMainLooper())
    private var tries = 0

    /** Call it on every change of the window. Only the last one counts. */
    fun changed() {
        val d = activity.windowManager.defaultDisplay
        val b = activity.resources.configuration
        Log.i("OnusFold", "changed: display state ${d.state}, rotation ${d.rotation}, ${b.screenWidthDp}x${b.screenHeightDp}")
        main.removeCallbacksAndMessages(null)
        tries = 0
        for (wait in LOOKS) main.postDelayed({ look(wait) }, wait)
    }

    fun stop() = main.removeCallbacksAndMessages(null)

    // EXPERIMENT (branch fold-black only): the test asks for one way after another to get a black window back.
    private val lab = Handler(Looper.getMainLooper())
    fun experiments() {
        val cr = activity.contentResolver
        fun global(k: String) = android.provider.Settings.Global.getString(cr, k)
        if (global("onus_jump") == "1") activity.window.attributes = activity.window.attributes.apply { rotationAnimation = android.view.WindowManager.LayoutParams.ROTATION_ANIMATION_JUMPCUT }
        val dm = activity.getSystemService(android.hardware.display.DisplayManager::class.java)
        dm.registerDisplayListener(object : android.hardware.display.DisplayManager.DisplayListener {
            override fun onDisplayAdded(id: Int) = Unit
            override fun onDisplayRemoved(id: Int) = Unit
            override fun onDisplayChanged(id: Int) {
                val d = dm.getDisplay(id) ?: return
                Log.i("OnusFold", "display $id: state ${d.state}, rotation ${d.rotation}")
            }
        }, lab)
        var done = global("onus_cure")
        lab.postDelayed(object : Runnable {
            override fun run() {
                val now = global("onus_cure")
                if (now != done) { done = now; now?.substringBefore(':')?.let { cure(it) } }
                lab.postDelayed(this, 400)
            }
        }, 400)
    }

    private fun cure(which: String) {
        Log.i("OnusFold", "cure $which")
        val w = activity.window; val decor = w.decorView
        when (which) {
            "turn", "reverse" -> {
                val wide = decor.width > decor.height
                val i = android.content.pm.ActivityInfo.SCREEN_ORIENTATION_UNSPECIFIED
                activity.requestedOrientation = when {
                    which == "turn" && wide -> android.content.pm.ActivityInfo.SCREEN_ORIENTATION_PORTRAIT
                    which == "turn" -> android.content.pm.ActivityInfo.SCREEN_ORIENTATION_LANDSCAPE
                    wide -> android.content.pm.ActivityInfo.SCREEN_ORIENTATION_REVERSE_LANDSCAPE
                    else -> android.content.pm.ActivityInfo.SCREEN_ORIENTATION_REVERSE_PORTRAIT
                }
                lab.postDelayed({ activity.requestedOrientation = i }, 1200)
            }
            "activity" -> activity.startActivity(android.content.Intent(activity, NudgeActivity::class.java))
            "back" -> {
                activity.moveTaskToBack(true)
                lab.postDelayed({
                    activity.getSystemService(android.app.ActivityManager::class.java).appTasks.firstOrNull()?.moveToFront()
                }, 700)
            }
            "recreate" -> activity.recreate()
            "hide" -> { decor.visibility = View.INVISIBLE; lab.postDelayed({ decor.visibility = View.VISIBLE }, 60) }
            "format" -> { w.setFormat(android.graphics.PixelFormat.TRANSLUCENT); lab.postDelayed({ w.setFormat(android.graphics.PixelFormat.OPAQUE) }, 400) }
            "size" -> { w.setLayout(-1, decor.height - 2); lab.postDelayed({ w.setLayout(-1, -1) }, 400) }
            "translucent" -> if (android.os.Build.VERSION.SDK_INT >= 30) { activity.setTranslucent(true); lab.postDelayed({ activity.setTranslucent(false) }, 400) }
            "orientation" -> { activity.requestedOrientation = android.content.pm.ActivityInfo.SCREEN_ORIENTATION_LOCKED; lab.postDelayed({ activity.requestedOrientation = android.content.pm.ActivityInfo.SCREEN_ORIENTATION_UNSPECIFIED }, 400) }
        }
    }

    private fun look(after: Long) {
        if (activity.isFinishing) return
        val decor = activity.window?.peekDecorView() ?: return
        if (!decor.isAttachedToWindow || decor.width == 0) return
        val small = Bitmap.createBitmap(SIDE, SIDE, Bitmap.Config.ARGB_8888)
        try {
            PixelCopy.request(activity.window, small, { result ->
                val black = result == PixelCopy.SUCCESS && isPlainBlack(small)
                Log.i("OnusFold", "looked after $after ms: result $result, black $black, middle ${Integer.toHexString(small.getPixel(SIDE / 2, SIDE / 2))}")
                small.recycle()
                if (black) freshSurface(decor)
            }, main)
        } catch (e: IllegalArgumentException) {
            // The window has no surface right now, so there is nothing to look at.
            Log.i("OnusFold", "looked after $after ms: no surface")
        }
    }

    /** Gone for one frame and back: Android then makes a new surface, and everything is drawn again. */
    private fun freshSurface(decor: View) {
        if (tries++ >= MAX_TRIES) return
        Log.w("OnusFold", "the window is black, asking for a fresh surface (try $tries)")
        decor.visibility = View.INVISIBLE
        decor.post { decor.visibility = View.VISIBLE }
    }

    private companion object {
        val LOOKS = longArrayOf(800, 2000, 4000)
        const val SIDE = 24
        const val MAX_TRIES = 2
    }
}

/** Every pixel #000000 (whatever its alpha). */
internal fun isPlainBlack(picture: Bitmap): Boolean {
    val px = IntArray(picture.width * picture.height)
    picture.getPixels(px, 0, picture.width, 0, 0, picture.width, picture.height)
    return px.all { (it and 0xFFFFFF) == 0 }
}

class NudgeActivity : Activity() {
    override fun onResume() {
        super.onResume()
        Handler(Looper.getMainLooper()).postDelayed({ finish() }, 300)
    }
}
