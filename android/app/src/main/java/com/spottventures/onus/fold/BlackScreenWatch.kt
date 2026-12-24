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
        main.removeCallbacksAndMessages(null)
        tries = 0
        for (wait in LOOKS) main.postDelayed({ look(wait) }, wait)
    }

    fun stop() = main.removeCallbacksAndMessages(null)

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
