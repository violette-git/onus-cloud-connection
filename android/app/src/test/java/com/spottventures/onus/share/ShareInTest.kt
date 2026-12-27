package com.spottventures.onus.share

import java.io.File
import java.io.IOException
import java.io.InputStream
import java.nio.file.Files
import org.junit.After
import org.junit.Assert.assertArrayEquals
import org.junit.Assert.assertEquals
import org.junit.Assert.assertFalse
import org.junit.Assert.assertNull
import org.junit.Assert.assertTrue
import org.junit.Test

/** Plain JVM test: what another app shares is read, kept and handed over once, and nothing in it is believed. */
class ShareInTest {

    private val own = "com.spottventures.onus"
    private val send = "android.intent.action.SEND"
    private val many = "android.intent.action.SEND_MULTIPLE"
    private val shelf = Files.createTempDirectory("incoming").toFile()

    @After
    fun clean() { shelf.deleteRecursively() }

    private fun head(vararg parts: Any): ByteArray =
        parts.flatMap { p -> if (p is String) p.toByteArray().toList() else listOf((p as Int).toByte()) }.toByteArray() + ByteArray(5000) { 7 }

    private val mp3 = head("ID3", 3, 0, 0, 0, 0, 0, 10)
    private val wav = head("RIFF", 0, 0, 0, 0, "WAVE")
    private val zip = head("PK", 3, 4)
    private fun id(n: Int) = ShareIn.newId(1_800_000_000_000L + n, "abcdef01-2345")

    @Test
    fun readsWordsAndName() {
        val w = ShareIn.read(send, " https://suno.com/s/DemoShort1 ", "Demo song", "Other", listOf(null), own)!!
        assertEquals("https://suno.com/s/DemoShort1", w.text)
        assertEquals("Demo song", w.title)
        assertEquals("Other", ShareIn.read(send, "x", " ", "Other", emptyList(), own)!!.title)
        assertTrue(ShareIn.read(send, "x".repeat(90_000), "y".repeat(9000), null, emptyList(), own)!!.let { it.text.length == ShareIn.MAX_TEXT && it.title.length == 300 })
    }

    @Test
    fun otherIntentsAreNoShare() {
        for (action in listOf(null, "android.intent.action.MAIN", "android.intent.action.VIEW")) assertNull(ShareIn.read(action, "x", null, null, emptyList(), own))
        assertNull(ShareIn.read(send, null, null, null, listOf(null), own))
        assertNull(ShareIn.read(send, " ", "", null, emptyList(), own))
    }

    @Test
    fun onlyStreamsFromOtherApps() {
        val good = listOf("content://media/external/audio/1", "content://0@com.demo.files/a", "content://com.spottventures.onusual/a")
        val bad = listOf(
            "file:///data/data/com.spottventures.onus/files/x", "/sdcard/x.mp3", "https://example.com/x.mp3", "CONTENT://media/1", "content:///x", "content:media/1",
            "content://$own.fileprovider/my_cache_images/x", "content://0@$own.coverart/img", "content://$own/x", "content://a@b@$own.fileprovider/x",
            "content://com%2Espottventures%2Eonus.fileprovider/x", "content://$own.fileprovider?x=/a", "content://$own.fileprovider#/a", "content://demo\\@$own.fileprovider\\x/a",
            "content://$own.fileprovider\\x@com.demo.files/a", "content://$own.fileprovider:1/a", "content://${own.uppercase()}.fileprovider/a"
        )
        for (g in good) assertTrue(g, ShareIn.fromAnotherApp(g, own))
        for (b in bad) assertFalse(b, ShareIn.fromAnotherApp(b, own))
        val w = ShareIn.read(many, null, null, null, good + bad + listOf(null), own)!!
        assertEquals(good, w.streams)
        assertEquals(bad.size, w.lost)
        val lots = ShareIn.read(many, null, null, null, (1..50).map { "content://media/$it" }, own)!!
        assertEquals(ShareIn.MAX_FILES, lots.streams.size)
        assertEquals(30, lots.lost)
    }

    @Test
    fun kindsComeFromTheBytes() {
        assertEquals(ShareIn.Kind.MP3, ShareIn.kindOf(mp3))
        assertEquals(ShareIn.Kind.MP3, ShareIn.kindOf(head(0xff, 0xfb, 0x90, 0)))
        assertEquals(ShareIn.Kind.WAV, ShareIn.kindOf(wav))
        assertEquals(ShareIn.Kind.M4A, ShareIn.kindOf(head(0, 0, 0, 32, "ftypM4A ")))
        assertEquals(ShareIn.Kind.ZIP, ShareIn.kindOf(zip))
        for (no in listOf(head("<html>"), head("RIFF", 0, 0, 0, 0, "AVI "), head(0xff, 0xf1, 0x50, 0x80), head("PK", 1, 2), ByteArray(0), ByteArray(3) { 0x49 })) assertNull(ShareIn.kindOf(no))
    }

    @Test
    fun namesFitWhatTheFileIs() {
        assertEquals("Demo.mp3", ShareIn.nameFor("Demo.mp3", ShareIn.Kind.MP3))
        assertEquals("Demo.MP3", ShareIn.nameFor("Demo.MP3", ShareIn.Kind.MP3))
        assertEquals("Demo.mp3.wav", ShareIn.nameFor("Demo.mp3", ShareIn.Kind.WAV))
        assertEquals("passwd.zip", ShareIn.nameFor("../../etc/passwd", ShareIn.Kind.ZIP))
        assertEquals("Shared song.mp3", ShareIn.nameFor(null, ShareIn.Kind.MP3))
    }

    @Test
    fun aShareWaitsAndIsHandedOverOnce() {
        val files = mapOf("content://a/1" to mp3, "content://a/2" to wav, "content://a/3" to head("<html>"))
        val w = ShareIn.Wanted("words", "Demo", files.keys.toList() + "content://a/gone", 1)
        ShareIn.keep(shelf, id(1), w) { u -> (files[u] ?: throw SecurityException("gone")).inputStream() to "../$u.mp3" }
        ShareIn.keep(shelf, id(2), ShareIn.Wanted("second", "", emptyList(), 0)) { throw IOException() }
        assertEquals(2, ShareIn.count(shelf))
        val got = ShareIn.next(shelf)!!
        assertEquals(listOf("words", "Demo", 3), listOf(got.text, got.title, got.lost))
        assertEquals(listOf("audio/mpeg", "audio/wav"), got.songs.map { it.mime })
        assertEquals(listOf("1.mp3", "2.mp3.wav"), got.songs.map { it.name })
        assertArrayEquals(mp3, got.songs[0].file.readBytes())
        assertArrayEquals(wav, got.songs[1].file.readBytes())
        // Still there until the page says it has it, for a page that stopped halfway.
        assertEquals(id(1), ShareIn.next(shelf)!!.id)
        ShareIn.drop(shelf, "../${shelf.name}")
        ShareIn.drop(shelf, null)
        assertEquals(2, ShareIn.count(shelf))
        ShareIn.drop(shelf, id(1))
        assertFalse(File(shelf, id(1)).exists())
        assertEquals("second", ShareIn.next(shelf)!!.text)
        ShareIn.drop(shelf, id(2))
        assertNull(ShareIn.next(shelf))
    }

    @Test
    fun aStreamThatNeverEndsIsCutOff() {
        class Endless(val head: ByteArray) : InputStream() {
            var at = 0L
            override fun read(): Int = if (at < head.size) head[at++.toInt()].toInt() and 0xff else 0.also { at++ }
            override fun read(b: ByteArray, off: Int, len: Int): Int { for (i in 0 until minOf(len, 12)) b[off + i] = read().toByte(); at += (len - 12).coerceAtLeast(0); return len }
        }
        val to = File(shelf, "x")
        assertNull(ShareIn.copy(Endless(head("RIFF", 0, 0, 0, 0, "WAVE").copyOf(12)), to, 3L * 1024 * 1024))
        assertFalse(to.exists())
        assertNull(ShareIn.copy(ByteArray(0).inputStream(), to, 100))
        assertNull(ShareIn.copy(head("<html>").inputStream(), to, 1_000_000))
        assertFalse(to.exists())
    }

    @Test
    fun onlySoManyWaitAndBrokenNotesGo() {
        for (n in 1..14) ShareIn.keep(shelf, id(n), ShareIn.Wanted("$n", "", emptyList(), 0)) { throw IOException() }
        assertEquals(ShareIn.MAX_WAITING, ShareIn.count(shelf))
        assertEquals("5", ShareIn.next(shelf)!!.text)
        File(File(shelf, id(5)), "share.json").writeText("{")
        assertEquals("6", ShareIn.next(shelf)!!.text)
        assertFalse(File(shelf, id(5)).exists())
        // A copy that is still going on has no note yet, so it is not handed over.
        File(shelf, id(0)).mkdirs()
        assertEquals("6", ShareIn.next(shelf)!!.text)
    }
}
