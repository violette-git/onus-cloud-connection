package com.spottventures.onus.share

import android.app.Activity
import android.app.PendingIntent
import android.content.BroadcastReceiver
import android.content.ClipData
import android.content.ContentValues
import android.content.Context
import android.content.Intent
import android.content.IntentFilter
import android.net.Uri
import android.os.Build
import android.os.Environment
import android.provider.MediaStore
import android.util.Base64
import android.util.Log
import androidx.activity.result.ActivityResult
import androidx.core.content.ContextCompat
import androidx.core.content.FileProvider
import com.getcapacitor.JSObject
import com.getcapacitor.Plugin
import com.getcapacitor.PluginCall
import com.getcapacitor.PluginMethod
import com.getcapacitor.annotation.ActivityCallback
import com.getcapacitor.annotation.CapacitorPlugin
import java.io.File
import java.io.FileOutputStream
import java.io.IOException
import java.util.UUID
import java.util.concurrent.ConcurrentHashMap
import java.util.concurrent.Executors

/**
 * OnusShare: files made in the page (a flyer, a video clip) out of the app, see src/native/onusShare.ts. The page
 * hands a file over in pieces, then asks for the phone's share sheet or for a place in the phone's own folders.
 * No permission is needed: new files in Pictures and Downloads are free from Android 10 on, and older phones ask
 * the person where to put the file.
 */
@CapacitorPlugin(name = "OnusShare")
class OnusSharePlugin : Plugin() {

    private class Piece(val file: File, val name: String, val mime: String)

    private val files = ConcurrentHashMap<String, Piece>()
    private val disk = Executors.newSingleThreadExecutor()
    private var picked = false
    private var receiver: BroadcastReceiver? = null

    private val folder get() = File(context.cacheDir, "shared")

    override fun load() {
        disk.execute { ShareFiles.clearOld(folder, System.currentTimeMillis()) }
    }

    override fun handleOnDestroy() {
        receiver?.let { runCatching { context.unregisterReceiver(it) } }
        receiver = null
        disk.shutdown()
    }

    @PluginMethod
    fun begin(call: PluginCall) = onDisk(call) {
        val id = UUID.randomUUID().toString()
        val name = ShareFiles.safeName(call.getString("name"))
        // Each file gets its own folder, so it keeps its real name in the app it is shared to.
        val place = File(folder, id)
        if (!place.mkdirs()) throw IOException("no room")
        files[id] = Piece(File(place, name).also { it.createNewFile() }, name, ShareFiles.safeMime(call.getString("mime")))
        call.resolve(JSObject().put("id", id))
    }

    @PluginMethod
    fun append(call: PluginCall) = onDisk(call) {
        val piece = find(call)
        val bytes = Base64.decode(call.getString("data") ?: "", Base64.DEFAULT)
        if (piece.file.length() + bytes.size > ShareFiles.MAX_BYTES) throw IOException("too big")
        FileOutputStream(piece.file, true).use { it.write(bytes) }
        call.resolve()
    }

    @PluginMethod
    fun drop(call: PluginCall) = onDisk(call) {
        files.remove(call.getString("id"))?.file?.parentFile?.deleteRecursively()
        call.resolve()
    }

    @PluginMethod
    fun shareFile(call: PluginCall) = onDisk(call) {
        val piece = find(call)
        val uri = FileProvider.getUriForFile(context, "${context.packageName}.fileprovider", piece.file)
        val send = Intent(Intent.ACTION_SEND).apply {
            type = piece.mime
            putExtra(Intent.EXTRA_STREAM, uri)
            call.getString("title")?.let { putExtra(Intent.EXTRA_SUBJECT, it) }
            call.getString("text")?.let { putExtra(Intent.EXTRA_TEXT, it) }
            clipData = ClipData.newUri(context.contentResolver, piece.name, uri)
            addFlags(Intent.FLAG_GRANT_READ_URI_PERMISSION)
        }
        activity.runOnUiThread {
            try {
                picked = false
                startActivityForResult(call, Intent.createChooser(send, call.getString("title"), chosen().intentSender), "shareClosed")
            } catch (e: RuntimeException) {
                Log.w(TAG, "share sheet did not open", e)
                call.reject("The share sheet did not open.")
            }
        }
    }

    /** The share sheet always answers "cancelled", so the app that was picked is heard here instead. */
    private fun chosen(): PendingIntent {
        val action = "${context.packageName}.SHARE_PICKED"
        if (receiver == null) {
            receiver = object : BroadcastReceiver() {
                override fun onReceive(c: Context, i: Intent) {
                    picked = true
                }
            }
            ContextCompat.registerReceiver(context, receiver, IntentFilter(action), ContextCompat.RECEIVER_NOT_EXPORTED)
        }
        // The phone adds which app was picked, so this one has to stay changeable. It only ever reaches this app.
        val flags = PendingIntent.FLAG_UPDATE_CURRENT or if (Build.VERSION.SDK_INT >= 31) PendingIntent.FLAG_MUTABLE else 0
        return PendingIntent.getBroadcast(context, 0, Intent(action).setPackage(context.packageName), flags)
    }

    @ActivityCallback
    private fun shareClosed(call: PluginCall?, @Suppress("UNUSED_PARAMETER") result: ActivityResult) {
        call ?: return
        // The pick can arrive a moment after the sheet closes. The file stays for a day: the other app may still read it.
        bridge.webView.postDelayed({ call.resolve(JSObject().put("result", if (picked) "shared" else "cancelled")) }, 300)
    }

    @PluginMethod
    fun saveFile(call: PluginCall) = onDisk(call) {
        val piece = find(call)
        if (Build.VERSION.SDK_INT < Build.VERSION_CODES.Q) {
            val ask = Intent(Intent.ACTION_CREATE_DOCUMENT).addCategory(Intent.CATEGORY_OPENABLE).setType(piece.mime).putExtra(Intent.EXTRA_TITLE, piece.name)
            activity.runOnUiThread {
                try {
                    startActivityForResult(call, ask, "placeChosen")
                } catch (e: RuntimeException) {
                    Log.w(TAG, "no place to save", e)
                    call.reject("The file could not be saved.")
                }
            }
            return@onDisk
        }
        val picture = ShareFiles.isPicture(piece.mime)
        val shelf = if (picture) MediaStore.Images.Media.EXTERNAL_CONTENT_URI else MediaStore.Downloads.EXTERNAL_CONTENT_URI
        val about = ContentValues().apply {
            put(MediaStore.MediaColumns.DISPLAY_NAME, piece.name)
            put(MediaStore.MediaColumns.MIME_TYPE, piece.mime)
            put(MediaStore.MediaColumns.RELATIVE_PATH, (if (picture) Environment.DIRECTORY_PICTURES else Environment.DIRECTORY_DOWNLOADS) + "/ONUS")
            put(MediaStore.MediaColumns.IS_PENDING, 1)
        }
        val uri = context.contentResolver.insert(shelf, about) ?: throw IOException("no entry")
        try {
            copy(piece.file, uri)
            context.contentResolver.update(uri, ContentValues().apply { put(MediaStore.MediaColumns.IS_PENDING, 0) }, null, null)
        } catch (e: Exception) {
            runCatching { context.contentResolver.delete(uri, null, null) }
            throw e
        }
        done(call, if (picture) "pictures" else "downloads")
    }

    @ActivityCallback
    private fun placeChosen(call: PluginCall?, result: ActivityResult) {
        call ?: return
        val uri = result.data?.data
        if (result.resultCode != Activity.RESULT_OK || uri == null) {
            call.reject("Nothing was saved.", "CANCELLED")
            return
        }
        onDisk(call) {
            copy(find(call).file, uri)
            done(call, "chosen")
        }
    }

    private fun copy(from: File, to: Uri) {
        val out = context.contentResolver.openOutputStream(to) ?: throw IOException("no stream")
        out.use { o -> from.inputStream().use { it.copyTo(o) } }
    }

    private fun done(call: PluginCall, place: String) {
        files.remove(call.getString("id"))?.file?.parentFile?.deleteRecursively()
        call.resolve(JSObject().put("place", place))
    }

    private fun find(call: PluginCall): Piece = files[call.getString("id") ?: ""] ?: throw IOException("no such file")

    private fun onDisk(call: PluginCall, work: () -> Unit) {
        disk.execute {
            try {
                work()
            } catch (e: Exception) {
                Log.w(TAG, call.methodName, e)
                call.reject("The file could not be saved or shared.")
            }
        }
    }

    private companion object {
        const val TAG = "OnusShare"
    }
}
