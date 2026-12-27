package com.spottventures.onus.share

import android.content.ContentResolver
import android.content.Intent
import android.net.Uri
import android.os.Build
import android.os.Parcelable
import android.provider.OpenableColumns
import android.util.Log
import com.getcapacitor.JSArray
import com.getcapacitor.JSObject
import com.getcapacitor.Plugin
import com.getcapacitor.PluginCall
import com.getcapacitor.PluginMethod
import com.getcapacitor.annotation.CapacitorPlugin
import java.io.File
import java.io.FileNotFoundException
import java.io.InputStream
import java.util.UUID
import java.util.concurrent.Executors
import org.json.JSONObject

/**
 * OnusShareIn: a song shared to ONUS from another app (Share in the Suno app, then ONUS), see src/native/shareIn.ts.
 * MainActivity hands the intent to receive(). The page asks with take(), reads each file from the app's own address for
 * local files (never through the bridge, a wav can be 64 MB), and says done(), which deletes the copies.
 * "shared" is said when something arrives while a page that listens is open. Nothing is added to ONUS from here.
 */
@CapacitorPlugin(name = "OnusShareIn")
class OnusShareInPlugin : Plugin() {

    private val shelf get() = File(context.cacheDir, "incoming")

    override fun load() {
        val old = shelf
        disk.execute { ShareFiles.clearOld(old, System.currentTimeMillis()) }
    }

    /** Takes a share out of an intent. False when there is none in it. */
    fun receive(intent: Intent): Boolean {
        val wanted = try {
            ShareIn.read(
                intent.action,
                intent.getCharSequenceExtra(Intent.EXTRA_TEXT),
                intent.getCharSequenceExtra(Intent.EXTRA_SUBJECT),
                intent.getCharSequenceExtra(Intent.EXTRA_TITLE),
                streams(intent).map { it?.toString() },
                context.packageName
            )
        } catch (e: RuntimeException) {
            // Another app can put anything in an intent, also what this phone cannot unpack.
            Log.w(TAG, "a share that could not be read", e)
            null
        } ?: return false
        val shelf = shelf
        val from = context.applicationContext.contentResolver
        // In line on one thread: take() waits its turn behind the copying.
        disk.execute {
            try {
                val kept = ShareIn.keep(shelf, ShareIn.newId(System.currentTimeMillis(), UUID.randomUUID().toString()), wanted) { open(from, Uri.parse(it)) }
                Log.i(TAG, "a share came in: ${kept.text.length} letters, ${kept.songs.size} files, ${kept.lost} lost")
            } catch (e: Exception) {
                Log.w(TAG, "a share could not be kept", e)
            }
        }
        return true
    }

    /** Tells the open page, when it listens. False: the page has to be opened at the box instead. */
    fun tellPage(): Boolean {
        if (!hasListeners(EVENT)) return false
        notifyListeners(EVENT, JSObject())
        return true
    }

    @Suppress("DEPRECATION")
    private fun streams(intent: Intent): List<Uri?> {
        val many = intent.action == Intent.ACTION_SEND_MULTIPLE
        val sent: List<Parcelable?> = when {
            many && Build.VERSION.SDK_INT >= 34 -> intent.getParcelableArrayListExtra(Intent.EXTRA_STREAM, Uri::class.java)
            many -> intent.getParcelableArrayListExtra<Parcelable>(Intent.EXTRA_STREAM)
            Build.VERSION.SDK_INT >= 34 -> listOf(intent.getParcelableExtra(Intent.EXTRA_STREAM, Uri::class.java))
            else -> listOf(intent.getParcelableExtra<Parcelable>(Intent.EXTRA_STREAM))
        } ?: emptyList()
        return sent.map { it as? Uri }
    }

    private fun open(from: ContentResolver, uri: Uri): Pair<InputStream, String?> {
        val name = runCatching {
            from.query(uri, arrayOf(OpenableColumns.DISPLAY_NAME), null, null, null)?.use { if (it.moveToFirst()) it.getString(0) else null }
        }.getOrNull()
        return (from.openInputStream(uri) ?: throw FileNotFoundException()) to name
    }

    /** The oldest share that waits: { id, text, title, lost, more, files: [{ path, name, mime, size }] }, or { id: null }. */
    @PluginMethod
    fun take(call: PluginCall) {
        val shelf = shelf
        disk.execute {
            val w = ShareIn.next(shelf)
            val out = JSObject()
            out.put("id", w?.id ?: JSONObject.NULL)
            if (w != null) {
                out.put("text", w.text)
                out.put("title", w.title)
                out.put("lost", w.lost)
                out.put("more", ShareIn.count(shelf) > 1)
                val files = JSArray()
                for (s in w.songs) files.put(JSObject().put("path", s.file.absolutePath).put("name", s.name).put("mime", s.mime).put("size", s.file.length()))
                out.put("files", files)
            }
            call.resolve(out)
        }
    }

    /** The page has it: the copies go. */
    @PluginMethod
    fun done(call: PluginCall) {
        val shelf = shelf
        disk.execute {
            ShareIn.drop(shelf, call.getString("id"))
            call.resolve()
        }
    }

    private companion object {
        const val TAG = "OnusShareIn"
        const val EVENT = "shared"
        /** One for the whole app, so a screen that is made again waits for a copy the last one started. */
        val disk = Executors.newSingleThreadExecutor()
    }
}
