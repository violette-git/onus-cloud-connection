package com.spottventures.onus.player

import org.junit.Assert.assertEquals
import org.junit.Assert.assertFalse
import org.junit.Assert.assertNull
import org.junit.Assert.assertTrue
import org.junit.Test

/** Plain JVM test: covers come from Suno's image host or are pictures uploaded to ONUS, the same rule as src/lib/cover.ts. */
class CoverArtTest {

    private val ours = "https://onus.social/api/picture/0123456789abcdef0123456789abcdef.jpg"
    private val suno = "https://cdn2.suno.ai/image_large_0f0e0d0c-0b0a-4908-8706-000000000001.jpeg"

    @Test
    fun bothKindsOfCoverAreTaken() {
        for (u in listOf(ours, suno, "https://cdn1.suno.ai/a.jpeg?width=360")) {
            assertEquals(u, CoverArt.songCover(u))
            assertTrue(CoverArt.allowed(u))
        }
    }

    @Test
    fun nothingElseIs() {
        val no = listOf(
            null, "", "null", "https://example.com/a.jpg", "http://onus.social/api/picture/0123456789abcdef0123456789abcdef.jpg",
            "$ours?x=1", "$ours#x", "$ours\n", ours.replace("onus.social", "onus.social.example.com"), ours.replace("onus.social", "onusxsocial"),
            ours.replace("onus.social", "a@onus.social"), ours.replace(".jpg", ".png"), ours.replace("0123", "012"), ours.replace("abcdef", "ABCDEF"),
            ours.replace("picture/", "picture/../"), "https://onus.social/api/account"
        )
        for (u in no) {
            assertNull(u, CoverArt.songCover(u))
            assertFalse("$u", CoverArt.allowed(u))
        }
        // The app may fetch ONUS's drawn cards, but a song's own cover is never one.
        assertNull(CoverArt.songCover("https://app.onus.social/og/song/0f0e0d0c-0b0a-4908-8706-000000000001.png"))
    }
}
