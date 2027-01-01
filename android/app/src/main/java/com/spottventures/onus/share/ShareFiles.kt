package com.spottventures.onus.share

import java.io.File

/** The parts of file sharing that need no phone: names, kinds and old files. Checked by ShareFilesTest. */
object ShareFiles {
    const val MAX_BYTES = 300L * 1024 * 1024
    const val KEEP_MS = 24L * 60 * 60 * 1000

    /** A name every phone's storage takes, and one that can never point outside its folder. */
    fun safeName(name: String?): String {
        val plain = (name ?: "").substringAfterLast('/').substringAfterLast('\\')
            .replace(Regex("[\\u0000-\\u001f\\u007f\"*:<>?|]"), "").trim().trimStart('.')
        if (plain.isEmpty()) return "onus-file"
        if (plain.length <= 100) return plain
        val ending = plain.substringAfterLast('.', "").take(10)
        return if (ending.isEmpty()) plain.take(100) else plain.take(99 - ending.length) + "." + ending
    }

    private val MIME = Regex("[a-z0-9][a-z0-9.+-]*/[a-z0-9][a-z0-9.+-]*")

    fun safeMime(mime: String?): String {
        val plain = (mime ?: "").substringBefore(';').trim().lowercase()
        return if (MIME.matches(plain)) plain else "application/octet-stream"
    }

    /** A picture goes to Pictures, where the gallery finds it. Everything else goes to Downloads. */
    fun isPicture(mime: String): Boolean = mime.startsWith("image/") && mime != "image/svg+xml"

    /** Clears files left from earlier days. The newest stay: another app may still be reading a shared one. */
    fun clearOld(folder: File, now: Long) {
        folder.listFiles()?.forEach { if (now - it.lastModified() > KEEP_MS) it.deleteRecursively() }
    }
}
