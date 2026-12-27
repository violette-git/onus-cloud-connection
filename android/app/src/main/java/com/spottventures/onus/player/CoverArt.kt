package com.spottventures.onus.player

import android.content.ContentProvider
import android.content.ContentValues
import android.content.Context
import android.content.Intent
import android.database.Cursor
import android.net.Uri
import android.os.ParcelFileDescriptor
import android.util.Log
import java.io.File
import java.io.FileNotFoundException
import java.net.HttpURLConnection
import java.net.URL
import java.security.MessageDigest

/**
 * Song cover art for the lock screen, the media notification and Android Auto.
 *
 * Covers come from songs.cover_url (Suno's image host, or a picture uploaded to ONUS) or ONUS's own
 * card image (/og/song/<id>.png). Android Auto cannot open https addresses for list tiles, so each
 * one is handed out as content://<app>.coverart/img?u=<https address>; CoverArtProvider downloads it
 * once into the app cache and serves the file. Only the hosts below are ever fetched.
 */
object CoverArt {
    private const val TAG = "OnusCoverArt"
    @Volatile var appContext: Context? = null

    /** Suno's image host and ONUS's own site (and its preview addresses). */
    private val ALLOWED = Regex(
        "^https://(cdn[0-9]?\\.suno\\.ai|app\\.onus\\.social|onus-2rv\\.pages\\.dev|[a-z0-9-]{1,63}\\.onus-2rv\\.pages\\.dev)/[A-Za-z0-9._~/%-]{1,200}(\\?[A-Za-z0-9._~=&%-]{0,180})?$"
    )
    /** A cover uploaded to ONUS: exactly this address and nothing else on the site (src/lib/cover.ts has the same rule). */
    private val OUR_COVER = Regex("^https://onus\\.social/api/picture/[0-9a-f]{32}\\.jpg$")
    private val SUNO_COVER = Regex("^https://cdn[0-9]?\\.suno\\.ai/[A-Za-z0-9._~/-]{1,200}(\\?[A-Za-z0-9._~=&%-]{0,180})?$")

    /** Apps that show media art from other apps: Android Auto, car screens and the phone's system UI. */
    private val READERS = listOf(
        "com.google.android.projection.gearhead",
        "com.android.car.media",
        "com.android.systemui"
    )

    fun allowed(url: String?): Boolean = url != null && url.length <= 400 && !url.contains("..") && (ALLOWED.matches(url) || OUR_COVER.matches(url))

    /** A song's cover from a JSON field, or null when it is missing or neither on Suno's image host nor uploaded to ONUS. */
    fun songCover(url: String?): String? =
        url?.takeIf { it.length <= 400 && !it.contains("..") && (SUNO_COVER.matches(it) || OUR_COVER.matches(it)) }

    /** Lets the car and the system read this one content address. */
    fun grant(ctx: Context, u: Uri) {
        for (p in READERS) {
            try {
                ctx.grantUriPermission(p, u, Intent.FLAG_GRANT_READ_URI_PERMISSION)
            } catch (e: Exception) {
                // That app is not on this phone: nothing to grant.
            }
        }
    }

    /** The artwork URI to put on a media item: content:// through the provider, or the https address as is. */
    fun uri(https: String): Uri {
        val ctx = appContext ?: return Uri.parse(https)
        if (!allowed(https)) return Uri.parse(https)
        val u = Uri.Builder()
            .scheme("content")
            .authority(ctx.packageName + ".coverart")
            .appendPath("img")
            .appendQueryParameter("u", https)
            .build()
        grant(ctx, u)
        return u
    }

    private fun name(url: String): String =
        MessageDigest.getInstance("SHA-256").digest(url.toByteArray()).joinToString("") { "%02x".format(it) }

    /** The cached file for this address, downloading it once (max 3 MB, short timeouts). Off the main thread. */
    @Synchronized
    fun file(ctx: Context, url: String): File {
        if (!allowed(url)) throw FileNotFoundException("not an ONUS cover address")
        val dir = File(ctx.cacheDir, "coverart").apply { mkdirs() }
        val f = File(dir, name(url))
        if (f.exists() && f.length() > 0) return f
        val tmp = File(dir, f.name + ".part")
        val conn = URL(url).openConnection() as HttpURLConnection
        conn.instanceFollowRedirects = false
        conn.connectTimeout = 5000
        conn.readTimeout = 5000
        conn.setRequestProperty("Accept", "image/*")
        try {
            if (conn.responseCode !in 200..299) throw FileNotFoundException("cover returned ${conn.responseCode}")
            val type = conn.contentType ?: ""
            if (!type.startsWith("image/")) throw FileNotFoundException("not an image")
            var total = 0L
            conn.inputStream.use { input ->
                tmp.outputStream().use { out ->
                    val buf = ByteArray(16 * 1024)
                    while (true) {
                        val n = input.read(buf)
                        if (n < 0) break
                        total += n
                        if (total > 3L * 1024 * 1024) throw FileNotFoundException("cover too large")
                        out.write(buf, 0, n)
                    }
                }
            }
            if (total == 0L || !tmp.renameTo(f)) throw FileNotFoundException("cover not saved")
            trim(dir)
            return f
        } catch (e: Exception) {
            tmp.delete()
            Log.w(TAG, "cover art: ${e.message}")
            throw if (e is FileNotFoundException) e else FileNotFoundException(e.message)
        } finally {
            conn.disconnect()
        }
    }

    /** Keeps the cache to about 300 covers, dropping the oldest. */
    private fun trim(dir: File) {
        val files = dir.listFiles()?.filter { !it.name.endsWith(".part") } ?: return
        if (files.size <= 300) return
        files.sortedBy { it.lastModified() }.take(files.size - 300).forEach { it.delete() }
    }
}

/** Serves cached cover art to Android Auto and the system (read only, granted per address). */
class CoverArtProvider : ContentProvider() {
    override fun onCreate(): Boolean {
        context?.applicationContext?.let { if (CoverArt.appContext == null) CoverArt.appContext = it }
        return true
    }

    override fun openFile(uri: Uri, mode: String): ParcelFileDescriptor? {
        if (mode != "r") throw SecurityException("read only")
        val ctx = context ?: throw FileNotFoundException()
        if (uri.pathSegments.firstOrNull() == StationTile.PATH) {
            return ParcelFileDescriptor.open(StationTile.file(ctx, uri), ParcelFileDescriptor.MODE_READ_ONLY)
        }
        if (uri.pathSegments.firstOrNull() == SongArt.PATH) {
            return ParcelFileDescriptor.open(SongArt.file(ctx, uri), ParcelFileDescriptor.MODE_READ_ONLY)
        }
        val url = uri.getQueryParameter("u") ?: throw FileNotFoundException()
        return ParcelFileDescriptor.open(CoverArt.file(ctx, url), ParcelFileDescriptor.MODE_READ_ONLY)
    }

    override fun getType(uri: Uri): String = "image/*"
    override fun query(uri: Uri, projection: Array<out String>?, selection: String?, selectionArgs: Array<out String>?, sortOrder: String?): Cursor? = null
    override fun insert(uri: Uri, values: ContentValues?): Uri? = null
    override fun delete(uri: Uri, selection: String?, selectionArgs: Array<out String>?): Int = 0
    override fun update(uri: Uri, values: ContentValues?, selection: String?, selectionArgs: Array<out String>?): Int = 0
}
