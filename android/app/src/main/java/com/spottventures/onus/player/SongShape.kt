package com.spottventures.onus.player

import kotlin.math.max
import kotlin.math.pow
import kotlin.math.sqrt

/**
 * A whole song as a small grid of dots: left to right is start to end, the bottom row is the bass, the top row
 * the highs, and a bigger dot is a louder stretch. It reads the file the "Measure song levels" job makes
 * (src/lib/levels/measure.mjs): 20 moments a second, 12 bands, half a byte each.
 */
object SongShape {
    private const val BANDS = 12
    private const val BYTES = BANDS / 2
    private const val FPS = 20
    /** Dots smaller than this share of their cell are left out. */
    private const val FAINT = 0.09f

    private fun at(d: ByteArray, band: Int, moment: Int): Double {
        val v = d[moment * BYTES + (band shr 1)].toInt() and 0xff
        return (if (band and 1 == 1) v shr 4 else v and 15) / 15.0
    }

    /** Dot sizes as [column][row], 0 to 0.47 of a cell (row 0 is the bass). Null when there is nothing to draw. */
    fun dots(levels: ByteArray, cols: Int, rows: Int): Array<FloatArray>? {
        val n = levels.size / BYTES
        if (n < max(FPS, cols)) return null
        val v = Array(cols) { i ->
            val from = (i.toLong() * n / cols).toInt()
            val to = ((i + 1L) * n / cols).toInt()
            val step = max(1, (to - from) / 60)
            DoubleArray(rows) { r ->
                val band = Math.round(r * (BANDS - 1) / (rows - 1).toDouble()).toInt()
                var sum = 0.0
                var count = 0
                for (m in from until to step step) { val x = at(levels, band, m); sum += x * x; count++ }
                sqrt(sum / count)
            }
        }
        // Each row goes by its own loudest and quietest stretch, so soft highs show as well as a heavy bass.
        // The first and last columns are left out of "quietest": most songs fade there.
        val top = DoubleArray(rows) { r -> v.maxOf { it[r] } }
        val low = DoubleArray(rows) { r -> v.slice(1 until cols - 1).minOf { it[r] } }
        var any = false
        val out = Array(cols) { i ->
            FloatArray(rows) { r ->
                if (top[r] <= 0.0) return@FloatArray 0f
                val lift = max(0.0, (v[i][r] - low[r]) / (top[r] - low[r] + 1e-6))
                val size = (0.55 * (v[i][r] / top[r]).pow(2.2) + 0.45 * lift) * (0.50 - r * 0.10 / rows)
                val dot = size.coerceAtMost(0.47).toFloat()
                if (dot < FAINT) 0f else dot.also { any = true }
            }
        }
        return if (any) out else null
    }
}
