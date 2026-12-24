package com.spottventures.onus.fold

/** A box in screen pixels, measured from the window's top left corner. */
data class PxBox(val left: Int, val top: Int, val right: Int, val bottom: Int)

/** The same fields as FoldInfo in src/native/onusFold.ts, in the page's own (CSS) pixels. */
data class FoldPlace(
    val posture: String,
    val crease: String?,
    val left: Double,
    val top: Double,
    val width: Double,
    val height: Double
) {
    companion object {
        val NONE = FoldPlace("none", null, 0.0, 0.0, 0.0, 0.0)
    }
}

/**
 * Where the crease is on the page. [crease] and [page] are both in window pixels; [density] is how many screen
 * pixels one page pixel takes on the screen the page is on now (a fold's two screens can differ).
 * A crease that does not touch the page is no fold for the page.
 */
fun foldOnPage(crease: PxBox, page: PxBox, density: Float, vertical: Boolean, half: Boolean): FoldPlace {
    if (density <= 0f || page.right <= page.left || page.bottom <= page.top) return FoldPlace.NONE
    val left = maxOf(crease.left, page.left)
    val top = maxOf(crease.top, page.top)
    val right = minOf(crease.right, page.right)
    val bottom = minOf(crease.bottom, page.bottom)
    if (right < left || bottom < top) return FoldPlace.NONE
    fun css(px: Int): Double = Math.round(px / density * 100.0) / 100.0
    return FoldPlace(
        posture = if (half) "half" else "flat",
        crease = if (vertical) "vertical" else "horizontal",
        left = css(left - page.left),
        top = css(top - page.top),
        width = css(right - left),
        height = css(bottom - top)
    )
}
