package com.spottventures.onus.share

import java.io.File
import java.io.IOException
import java.io.InputStream
import org.json.JSONArray
import org.json.JSONObject

/**
 * What another app hands to ONUS through the phone's Share menu, read without trusting any of it: only words and
 * content:// streams, only real songs and ZIPs (told by their first bytes, never by their name or type), only so many
 * and only so big. Waits in the app's private cache until the page takes it, a day at most.
 * The parts that need no phone, checked by ShareInTest. The phone's side is OnusShareInPlugin.
 */
object ShareIn {
    const val MAX_FILES = 20
    /** The box says no to bigger songs in its own words (64 MB for a wav); far bigger ones are not even copied. */
    const val MAX_SONG = 80L * 1024 * 1024
    const val MAX_ZIP = 600L * 1024 * 1024
    const val MAX_ALL = 1024L * 1024 * 1024
    const val MAX_TEXT = 8000
    /** Shares that wait at once. The oldest makes room. */
    const val MAX_WAITING = 10
    private const val NOTE = "share.json"

    /** One share, before its files are copied. `lost` counts what was turned down already. */
    data class Wanted(val text: String, val title: String, val streams: List<String>, val lost: Int)

    /** One share as the page gets it. */
    data class Song(val file: File, val name: String, val mime: String)
    data class Waiting(val id: String, val text: String, val title: String, val songs: List<Song>, val lost: Int)

    enum class Kind(val mime: String, val endings: List<String>, val max: Long) {
        MP3("audio/mpeg", listOf("mp3"), MAX_SONG),
        M4A("audio/mp4", listOf("m4a"), MAX_SONG),
        WAV("audio/wav", listOf("wav", "wave"), MAX_SONG),
        ZIP("application/zip", listOf("zip"), MAX_ZIP),
    }

    /** Null when the intent is no share, or an empty one. */
    fun read(action: String?, text: CharSequence?, subject: CharSequence?, title: CharSequence?, streams: List<String?>, own: String): Wanted? {
        if (action != "android.intent.action.SEND" && action != "android.intent.action.SEND_MULTIPLE") return null
        val given = streams.filterNotNull().distinct()
        val good = given.filter { fromAnotherApp(it, own) }.take(MAX_FILES)
        val words = text?.take(MAX_TEXT)?.toString()?.trim() ?: ""
        val name = listOf(subject, title).firstNotNullOfOrNull { t -> t?.take(300)?.toString()?.trim()?.ifEmpty { null } } ?: ""
        if (words.isEmpty() && name.isEmpty() && given.isEmpty()) return null
        return Wanted(words, name, good, given.size - good.size)
    }

    /** content:// from some other app. Never a file path, and never ONUS's own files, which another app could point at. */
    fun fromAnotherApp(uri: String, own: String): Boolean {
        // Only a plain address: one that reads one way here and another way for the phone could lead back to ONUS.
        // "content://0@app.files/..." is the same place as "content://app.files/...", for the phone's user 0.
        val host = PLAIN.find(uri)?.groupValues?.get(1)?.lowercase() ?: return false
        return host != own && !host.startsWith("$own.")
    }
    private val PLAIN = Regex("^content://(?:[0-9]+@)?([A-Za-z0-9._-]+)/")

    /** What the file really is, by its first bytes. Null: nothing the box can use. */
    fun kindOf(head: ByteArray, size: Int = head.size): Kind? {
        fun at(i: Int) = if (i < size) head[i].toInt() and 0xff else -1
        fun says(i: Int, word: String) = word.indices.all { at(i + it) == word[it].code }
        return when {
            says(0, "ID3") -> Kind.MP3
            says(0, "RIFF") && says(8, "WAVE") -> Kind.WAV
            says(4, "ftyp") -> Kind.M4A
            at(0) == 0x50 && at(1) == 0x4b && ((at(2) == 3 && at(3) == 4) || (at(2) == 5 && at(3) == 6)) -> Kind.ZIP
            // An MPEG frame, layer III.
            at(0) == 0xff && (at(1) and 0xe0) == 0xe0 && (at(1) and 0x06) == 0x02 -> Kind.MP3
            else -> null
        }
    }

    /** The other app's name for the file, made safe, with the ending that fits what it is. */
    fun nameFor(given: String?, kind: Kind): String {
        val safe = ShareFiles.safeName(given).let { if (it == "onus-file") "Shared song" else it }
        return if (safe.substringAfterLast('.', "").lowercase() in kind.endings) safe else "$safe.${kind.endings[0]}"
    }

    /** Copies one stream, and stops the moment it is no song or grows past its limit. Null: nothing was kept. */
    fun copy(from: InputStream, to: File, left: Long): Kind? {
        var kept: Kind? = null
        try {
            val buf = ByteArray(256 * 1024)
            var have = 0
            while (have < 12) {
                val n = from.read(buf, have, buf.size - have)
                if (n < 0) break
                have += n
            }
            val kind = kindOf(buf, have) ?: return null
            var total = 0L
            to.outputStream().use { out ->
                var n = have
                while (n >= 0) {
                    total += n
                    if (total > kind.max || total > left) return null
                    out.write(buf, 0, n)
                    n = from.read(buf)
                }
            }
            kept = kind
            return kind
        } finally {
            if (kept == null) to.delete()
        }
    }

    /* ---------- the shelf: one folder for each share, with a note that is written last ---------- */

    private val ID = Regex("[0-9]{13}-[0-9a-f]{8}")

    fun newId(now: Long, random: String): String = "%013d-%s".format(now, random.replace("-", "").take(8).lowercase())

    /** Puts a share on the shelf. `open` answers the stream and the other app's name for it, or throws. */
    fun keep(shelf: File, id: String, w: Wanted, open: (String) -> Pair<InputStream, String?>): Waiting {
        require(ID.matches(id))
        val place = File(shelf, id)
        if (!place.mkdirs()) throw IOException("no room")
        var left = MAX_ALL
        var lost = w.lost
        val songs = mutableListOf<Song>()
        for ((i, uri) in w.streams.withIndex()) {
            val file = File(place, "$i")
            try {
                val (stream, name) = open(uri)
                val kind = stream.use { copy(it, file, left) }
                if (kind == null) { lost++; continue }
                left -= file.length()
                songs += Song(file, nameFor(name, kind), kind.mime)
            } catch (e: Exception) {
                // The other app took it back, or the phone is full.
                file.delete()
                lost++
            }
        }
        val note = JSONObject().put("text", w.text).put("title", w.title).put("lost", lost)
            .put("songs", JSONArray(songs.map { JSONObject().put("file", it.file.name).put("name", it.name).put("mime", it.mime) }))
        val part = File(place, "$NOTE.part")
        part.writeText(note.toString())
        if (!part.renameTo(File(place, NOTE))) throw IOException("no room")
        all(shelf).dropLast(MAX_WAITING).forEach { it.deleteRecursively() }
        return Waiting(id, w.text, w.title, songs, lost)
    }

    private fun all(shelf: File): List<File> = shelf.listFiles()?.filter { ID.matches(it.name) && File(it, NOTE).isFile }?.sortedBy { it.name } ?: emptyList()

    fun count(shelf: File): Int = all(shelf).size

    /** The oldest share on the shelf. It stays there until drop(), so a page that stops halfway can ask again. */
    fun next(shelf: File): Waiting? {
        for (place in all(shelf)) {
            try {
                val note = JSONObject(File(place, NOTE).readText())
                val list = note.getJSONArray("songs")
                val songs = (0 until list.length()).map { list.getJSONObject(it) }.map { Song(File(place, it.getInt("file").toString()), it.getString("name"), it.getString("mime")) }.filter { it.file.isFile }
                return Waiting(place.name, note.getString("text"), note.getString("title"), songs, note.getInt("lost") + list.length() - songs.size)
            } catch (e: Exception) {
                place.deleteRecursively()
            }
        }
        return null
    }

    fun drop(shelf: File, id: String?) {
        if (id != null && ID.matches(id)) File(shelf, id).deleteRecursively()
    }
}
