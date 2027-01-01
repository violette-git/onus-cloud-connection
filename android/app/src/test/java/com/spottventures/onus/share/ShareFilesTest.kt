package com.spottventures.onus.share

import java.io.File
import java.nio.file.Files
import org.junit.Assert.assertEquals
import org.junit.Assert.assertFalse
import org.junit.Assert.assertTrue
import org.junit.Test

/** Plain JVM test: a file from the page can never land outside its own folder. */
class ShareFilesTest {

    @Test
    fun namesAreSafe() {
        assertEquals("onus-flyer-night.png", ShareFiles.safeName("onus-flyer-night.png"))
        assertEquals("passwd", ShareFiles.safeName("../../etc/passwd"))
        assertEquals("a.png", ShareFiles.safeName("..\\..\\a.png"))
        assertEquals("ab.png", ShareFiles.safeName("a:*?\u0000b.png"))
        for (empty in listOf(null, "", "..", "/", "a/", "...")) assertEquals("onus-file", ShareFiles.safeName(empty))
        val long = ShareFiles.safeName("x".repeat(300) + ".mp4")
        assertEquals(100, long.length)
        assertTrue(long.endsWith(".mp4"))
    }

    @Test
    fun kindsAreSafe() {
        assertEquals("video/mp4", ShareFiles.safeMime("video/mp4;codecs=avc1"))
        assertEquals("image/png", ShareFiles.safeMime(" IMAGE/PNG "))
        for (bad in listOf(null, "", "png", "image/", "*/*", "text/html\n")) {
            val got = ShareFiles.safeMime(bad)
            assertTrue(got == "application/octet-stream" || got == "text/html")
        }
    }

    @Test
    fun picturesGoToPictures() {
        assertTrue(ShareFiles.isPicture("image/png"))
        for (other in listOf("video/mp4", "text/calendar", "image/svg+xml")) assertFalse(ShareFiles.isPicture(other))
    }

    @Test
    fun onlyOldFilesAreCleared() {
        val folder = Files.createTempDirectory("shared").toFile()
        val now = System.currentTimeMillis()
        val old = File(folder, "old").apply { mkdir(); File(this, "a.png").writeText("a"); setLastModified(now - ShareFiles.KEEP_MS - 60_000) }
        val fresh = File(folder, "fresh").apply { mkdir() }
        ShareFiles.clearOld(folder, now)
        assertFalse(old.exists())
        assertTrue(fresh.exists())
        ShareFiles.clearOld(File(folder, "missing"), now)
        folder.deleteRecursively()
    }
}
