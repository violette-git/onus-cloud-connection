package com.spottventures.onus.player

import android.content.Context
import android.graphics.Bitmap
import android.graphics.Canvas
import android.graphics.Color
import android.graphics.LinearGradient
import android.graphics.Paint
import android.graphics.RectF
import android.graphics.Shader
import android.graphics.Typeface
import android.net.Uri
import android.text.TextPaint
import java.io.File
import java.io.FileNotFoundException

/**
 * The picture on a station's tile in the car: the station's name on its own ONUS color. It is drawn
 * on the phone from the name the server sends, so a channel added later gets its tile with no new
 * app build. Handed out like song covers: content://<app>.coverart/station?id=heavy&n=Heavy&v=1.
 */
object StationTile {
    const val PATH = "station"
    private const val VERSION = "1"
    private const val SIZE = 512

    private val ACID = Color.parseColor("#D7FF3F")
    private val FLARE = Color.parseColor("#FF5AA8")
    private val SKY = Color.parseColor("#7CC8FF")
    private val TANGERINE = Color.parseColor("#FF8A3D")
    private val LILAC = Color.parseColor("#C9A7FF")
    private val MINT = Color.parseColor("#5FE3B4")
    private val AMBER = Color.parseColor("#FFC04D")
    private val CORAL = Color.parseColor("#FF7466")
    private val COBALT = Color.parseColor("#6E8BFF")
    private val PAPER = Color.parseColor("#F3EEE2")
    private val INK = Color.parseColor("#0E0D0B")

    /** Today's stations, each with a color of its own. Others take one from the list by their id. */
    private val COLORS = mapOf(
        "onus" to FLARE, "experimental" to ACID, "heavy" to CORAL, "beats" to TANGERINE,
        "drift" to SKY, "indie" to LILAC, "country" to AMBER, "human" to MINT,
        "rush" to COBALT, "featured" to PAPER
    )
    private val SPARE = intArrayOf(MINT, SKY, LILAC, AMBER, TANGERINE, ACID, CORAL)

    fun color(id: String): Int = COLORS[id] ?: SPARE[(id.hashCode() and 0x7fffffff) % SPARE.size]

    /** The name drawn on the tile: "Heavy", and "ONUS Radio" for the main station. */
    private fun label(c: RadioChannel): String =
        (if (c.live) c.name else c.name.removePrefix("ONUS ")).trim().ifEmpty { c.id }.take(40)

    fun uri(c: RadioChannel): Uri {
        val ctx = CoverArt.appContext ?: return BrowseTree.art("tile_radio")
        val u = Uri.Builder().scheme("content").authority(ctx.packageName + ".coverart").appendPath(PATH)
            .appendQueryParameter("id", c.id)
            .appendQueryParameter("n", label(c))
            .appendQueryParameter("v", VERSION)
            .build()
        CoverArt.grant(ctx, u)
        return u
    }

    /** The tile's PNG, drawn once and kept in the app cache. */
    @Synchronized
    fun file(ctx: Context, uri: Uri): File {
        val id = uri.getQueryParameter("id")
        if (!RadioLineupJson.validId(id)) throw FileNotFoundException("not a station")
        val name = uri.getQueryParameter("n")?.trim()?.take(40)?.ifEmpty { null } ?: id!!
        val dir = File(ctx.cacheDir, "stationart").apply { mkdirs() }
        val f = File(dir, "$id-${Integer.toHexString(name.hashCode())}-v$VERSION.png")
        if (f.exists() && f.length() > 0) return f
        val tmp = File(dir, f.name + ".part")
        val bmp = draw(name, color(id!!))
        try {
            tmp.outputStream().use { bmp.compress(Bitmap.CompressFormat.PNG, 100, it) }
        } finally {
            bmp.recycle()
        }
        if (!tmp.renameTo(f)) throw FileNotFoundException("station tile not saved")
        return f
    }

    /** Color fading to ink, radio waves above, the name below in the largest size that fits. */
    private fun draw(name: String, tint: Int): Bitmap {
        val bmp = Bitmap.createBitmap(SIZE, SIZE, Bitmap.Config.ARGB_8888)
        val c = Canvas(bmp)
        val s = SIZE.toFloat()
        c.drawColor(INK)
        c.drawRect(0f, 0f, s, s, Paint().apply {
            shader = LinearGradient(0f, 0f, 0f, s, intArrayOf(tint, tint, INK), floatArrayOf(0f, 0.38f, 0.74f), Shader.TileMode.CLAMP)
        })
        val wave = Paint(Paint.ANTI_ALIAS_FLAG).apply {
            style = Paint.Style.STROKE; strokeWidth = 20f; strokeCap = Paint.Cap.ROUND; this.color = INK
        }
        val cx = s / 2; val cy = 218f
        for (r in floatArrayOf(58f, 104f, 150f)) c.drawArc(RectF(cx - r, cy - r, cx + r, cy + r), 218f, 104f, false, wave)
        c.drawCircle(cx, cy - 12f, 17f, Paint(Paint.ANTI_ALIAS_FLAG).apply { this.color = INK })
        val text = TextPaint(Paint.ANTI_ALIAS_FLAG).apply {
            this.color = Color.WHITE
            typeface = Typeface.create("sans-serif-condensed", Typeface.BOLD)
            textAlign = Paint.Align.CENTER
            textSize = 132f
        }
        val room = s - 56f
        while (text.textSize > 44f && text.measureText(name) > room) text.textSize -= 2f
        var shown = name
        while (shown.length > 1 && text.measureText(shown) > room) shown = shown.dropLast(2).trimEnd() + "\u2026"
        c.drawText(shown, cx, 424f - (text.ascent() + text.descent()) / 2, text)
        return bmp
    }
}
