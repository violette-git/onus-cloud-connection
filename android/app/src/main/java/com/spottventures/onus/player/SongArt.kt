package com.spottventures.onus.player

import android.content.Context
import android.graphics.Bitmap
import android.graphics.BitmapFactory
import android.graphics.Canvas
import android.graphics.Color
import android.graphics.Paint
import android.graphics.Rect
import android.net.Uri
import android.os.SystemClock
import android.util.Log
import androidx.media3.common.MediaItem
import com.spottventures.onus.R
import java.io.ByteArrayOutputStream
import java.io.File
import java.io.FileNotFoundException
import java.net.HttpURLConnection
import java.net.URL
import java.util.concurrent.ConcurrentHashMap

/**
 * The picture of the song on air for Android Auto, the lock screen and the notification: its cover with a strip
 * of dots under it, drawn on the phone from the song's own measured sound (SongShape). It never moves: cars don't
 * allow a moving picture. A song with no measured sound keeps its cover as it is, and nothing is made up.
 *
 * A song with no cover has only ONUS's link card (/og/song/<id>.png), which is wide. Its left side is the song's
 * own ONUS design, and that square is used in place of the card.
 *
 * Handed out like covers: content://<app>.coverart/song?u=<https address>&s=<song id>&d=<1 with dots, else 0>&v=1.
 */
object SongArt {
    const val PATH = "song"
    private const val TAG = "OnusSongArt"
    private const val VERSION = "1"
    private const val SITE = "https://onus-2rv.pages.dev"

    /** Picture size, and the grid: 18 by 4 still reads on a car screen that shows the picture about an inch wide. */
    private const val SIZE = 900
    private const val COLS = 18
    private const val ROWS = 4
    private const val EDGE = 20

    /** The design on the link card (src/og/card.ts): 534 px square at 48, 48, here without its cut corners. */
    private const val CARD_W = 1200
    private const val CARD_H = 630
    private val CARD_DESIGN = Rect(62, 62, 568, 568)

    private val INK = Color.parseColor("#0E0D0B")
    private val ACID = Color.parseColor("#D7FF3F")
    private val SONG_ID = Regex("^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$")

    /** A finished picture is drawn again after a week, in case the song's sound file was swapped. */
    private const val KEEP_MS = 7 * 24 * 3600_000L
    /** How long a song without dots is left alone: an hour when it has no measured sound, a minute when the ask failed. */
    private const val NONE_MS = 3600_000L
    private const val FAILED_MS = 60_000L
    private const val MAX_LEVELS = 900_000
    private val askAgainAt = ConcurrentHashMap<String, Long>()

    fun validId(id: String?): Boolean = id != null && SONG_ID.matches(id)

    /** The link card of a song, for a song that came without any picture. */
    fun card(songId: String?): String? = if (validId(songId)) "$SITE/og/song/$songId.png" else null

    /** The artwork address for a song: with the dots, or (for the small pictures in lists) only squared. */
    fun uri(https: String, songId: String?, dots: Boolean): Uri {
        val ctx = CoverArt.appContext ?: return Uri.parse(https)
        if (!validId(songId) || !CoverArt.allowed(https)) return CoverArt.uri(https)
        val u = Uri.Builder().scheme("content").authority(ctx.packageName + ".coverart").appendPath(PATH)
            .appendQueryParameter("u", https)
            .appendQueryParameter("s", songId)
            .appendQueryParameter("d", if (dots) "1" else "0")
            .appendQueryParameter("v", VERSION)
            .build()
        CoverArt.grant(ctx, u)
        return u
    }

    /** A song from a list, on its way to the player: the same item with the dots on its picture. */
    fun playing(item: MediaItem): MediaItem {
        val art = item.mediaMetadata.artworkUri ?: return item
        val id = item.mediaMetadata.extras?.getString("song_id")
        if (art.scheme != "content" || !validId(id)) return item
        val https = art.getQueryParameter("u") ?: return item
        return item.buildUpon()
            .setMediaMetadata(item.mediaMetadata.buildUpon().setArtworkUri(uri(https, id, true)).build())
            .build()
    }

    /** The picture behind one address. Off the main thread. Any trouble gives the plain cover, or the radio tile. */
    @Synchronized
    fun file(ctx: Context, uri: Uri): File {
        val url = uri.getQueryParameter("u")
        val id = uri.getQueryParameter("s")
        if (!validId(id) || !CoverArt.allowed(url)) throw FileNotFoundException("not a song")
        val dir = File(ctx.cacheDir, "songart").apply { mkdirs() }
        val name = id + "-" + Integer.toHexString(url.hashCode())
        val withDots = File(dir, "$name-dots-v$VERSION.jpg")
        val dots = uri.getQueryParameter("d") == "1"
        if (dots && fresh(withDots)) return withDots
        val cover = try { CoverArt.file(ctx, url!!) } catch (e: Exception) { return tile(ctx, dir) }
        val levels = if (dots) levels(id!!) else null
        if (dots && levels == null && withDots.length() > 0) return withDots // no answer now: last week's will do
        return try {
            val shape = levels?.let { SongShape.dots(it, COLS, ROWS) }
            if (shape != null) save(dir, withDots) { draw(read(cover), shape) } else plain(dir, name, cover)
        } catch (e: Exception) {
            Log.w(TAG, "song picture: ${e.message}")
            cover
        } catch (e: OutOfMemoryError) {
            Log.w(TAG, "song picture: no memory")
            cover
        }
    }

    private fun fresh(f: File) = f.length() > 0 && System.currentTimeMillis() - f.lastModified() in 0..KEEP_MS

    /** The cover as it is, or the design cut out of the wide link card. */
    private fun plain(dir: File, name: String, cover: File): File {
        val size = BitmapFactory.Options().apply { inJustDecodeBounds = true }
        BitmapFactory.decodeFile(cover.path, size)
        if (!isCard(size.outWidth, size.outHeight)) return cover
        val f = File(dir, "$name-square-v$VERSION.jpg")
        if (fresh(f)) return f
        return save(dir, f) { picture { c -> put(c, read(cover), SIZE) } }
    }

    fun isCard(w: Int, h: Int) = w == CARD_W && h == CARD_H

    private fun read(f: File): Bitmap {
        val o = BitmapFactory.Options().apply { inJustDecodeBounds = true }
        BitmapFactory.decodeFile(f.path, o)
        var sample = 1
        while (minOf(o.outWidth, o.outHeight) / (sample * 2) >= SIZE) sample *= 2
        return BitmapFactory.decodeFile(f.path, BitmapFactory.Options().apply { inSampleSize = sample })
            ?: throw FileNotFoundException("cover not readable")
    }

    private fun picture(paint: (Canvas) -> Unit): Bitmap =
        Bitmap.createBitmap(SIZE, SIZE, Bitmap.Config.ARGB_8888).also { paint(Canvas(it).apply { drawColor(INK) }) }

    /** The picture at full width in the top [height] pixels, trimmed evenly above and below. */
    private fun put(c: Canvas, cover: Bitmap, height: Int) {
        val all = if (isCard(cover.width, cover.height)) CARD_DESIGN else {
            val side = minOf(cover.width, cover.height)
            val x = (cover.width - side) / 2
            val y = (cover.height - side) / 2
            Rect(x, y, x + side, y + side)
        }
        val trim = all.height() * (SIZE - height) / (2 * SIZE)
        c.drawBitmap(cover, Rect(all.left, all.top + trim, all.right, all.bottom - trim), Rect(0, 0, SIZE, height), Paint(Paint.FILTER_BITMAP_FLAG))
        cover.recycle()
    }

    private fun draw(cover: Bitmap, shape: Array<FloatArray>): Bitmap = picture { c ->
        val cell = SIZE / COLS
        put(c, cover, SIZE - ROWS * cell - 2 * EDGE)
        val ink = Paint(Paint.ANTI_ALIAS_FLAG).apply { color = ACID }
        for (col in shape.indices) for (row in shape[col].indices) {
            val r = shape[col][row] * cell
            if (r > 0f) c.drawCircle((col + 0.5f) * cell, SIZE - EDGE - (row + 0.5f) * cell, r, ink)
        }
    }

    private fun save(dir: File, f: File, make: () -> Bitmap): File {
        val tmp = File(dir, f.name + ".part")
        val bmp = make()
        try {
            tmp.outputStream().use { bmp.compress(Bitmap.CompressFormat.JPEG, 95, it) }
        } finally {
            bmp.recycle()
        }
        if (!tmp.renameTo(f)) throw FileNotFoundException("song picture not saved")
        val files = dir.listFiles()?.filter { it.name.endsWith(".jpg") } ?: return f
        if (files.size > 120) files.sortedBy { it.lastModified() }.take(files.size - 120).forEach { it.delete() }
        return f
    }

    /** No cover and no connection: the pink radio tile that comes with the app. */
    private fun tile(ctx: Context, dir: File): File {
        val f = File(dir, "tile-v$VERSION.png")
        if (f.length() > 0) return f
        val tmp = File(dir, f.name + ".part")
        ctx.resources.openRawResource(R.drawable.tile_radio).use { from -> tmp.outputStream().use { from.copyTo(it) } }
        if (!tmp.renameTo(f)) throw FileNotFoundException("tile not saved")
        return f
    }

    /** The song's measured sound, or null when it has none or the site did not answer. A slip gets one more try. */
    private fun levels(id: String): ByteArray? {
        if ((askAgainAt[id] ?: 0L) > SystemClock.elapsedRealtime()) return null
        ask(id)?.let { return it }
        if ((askAgainAt[id] ?: 0L) - SystemClock.elapsedRealtime() > FAILED_MS) return null
        SystemClock.sleep(400)
        return ask(id)
    }

    private fun ask(id: String): ByteArray? {
        fun later(ms: Long): ByteArray? { askAgainAt[id] = SystemClock.elapsedRealtime() + ms; return null }
        return try {
            val conn = URL("$SITE/radio/levels/$id").openConnection() as HttpURLConnection
            conn.instanceFollowRedirects = false
            conn.connectTimeout = 3000
            conn.readTimeout = 3000
            try {
                val code = conn.responseCode
                if (code != 200) Log.w(TAG, "measured sound: the site answered $code")
                if (code == 404) return later(NONE_MS)
                if (code != 200 || conn.contentType?.startsWith("application/octet-stream") != true) return later(FAILED_MS)
                val out = ByteArrayOutputStream()
                conn.inputStream.use { input ->
                    val buf = ByteArray(16 * 1024)
                    while (true) {
                        val n = input.read(buf)
                        if (n < 0) break
                        out.write(buf, 0, n)
                        if (out.size() > MAX_LEVELS) return later(NONE_MS)
                    }
                }
                out.toByteArray()
            } finally {
                conn.disconnect()
            }
        } catch (e: Exception) {
            Log.w(TAG, "measured sound: ${e.message}")
            later(FAILED_MS)
        }
    }
}
