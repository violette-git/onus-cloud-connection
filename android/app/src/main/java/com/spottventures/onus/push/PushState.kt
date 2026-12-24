package com.spottventures.onus.push

import android.content.Context
import com.google.firebase.FirebaseApp
import java.io.File
import java.io.IOException

/**
 * What this phone remembers about push: the switch, and the Firebase id the server sends to (the "token").
 * Kept out of Android's backup, because the id belongs to this phone and must not move to a new one.
 */
object PushState {
    data class Saved(val on: Boolean, val token: String?)

    /** Set while the page is open: hears the new id and the one it replaces. */
    @Volatile var onTokenChange: ((token: String, previous: String?) -> Unit)? = null

    /** False in a build without google-services.json: Firebase never started, so nothing may call it. */
    fun available(context: Context): Boolean = FirebaseApp.getApps(context).isNotEmpty()

    private fun file(context: Context) = File(context.noBackupFilesDir, "onus-push")

    @Synchronized
    fun read(context: Context): Saved {
        val lines = try { file(context).readLines() } catch (e: IOException) { emptyList() }
        return Saved(lines.getOrNull(0) == "on", lines.getOrNull(1)?.takeIf { it.isNotEmpty() })
    }

    @Synchronized
    fun write(context: Context, on: Boolean, token: String?) {
        file(context).writeText((if (on) "on" else "off") + "\n" + (token ?: ""))
    }

    /** Firebase gave this phone an id. Only news when push is on and the id is a different one. */
    @Synchronized
    fun tokenChanged(context: Context, token: String) {
        val saved = read(context)
        if (!saved.on || saved.token == token) return
        write(context, true, token)
        onTokenChange?.invoke(token, saved.token)
    }
}
