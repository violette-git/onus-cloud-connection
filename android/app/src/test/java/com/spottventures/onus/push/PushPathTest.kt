package com.spottventures.onus.push

import org.junit.Assert.assertEquals
import org.junit.Test

/** Plain JVM test: a push can only open a page on ONUS. */
class PushPathTest {

    @Test
    fun keepsOnusPages() {
        for (path in listOf("/", "/notifications", "/songs/1b2c", "/explore?tab=musicians")) assertEquals(path, safePushPath(path))
    }

    @Test
    fun everythingElseOpensNotifications() {
        val bad = listOf(null, "", "songs/1", "//evil.example", "/\\evil.example", "https://evil.example", "/a b", "/a\nb", "/" + "a".repeat(400))
        for (path in bad) assertEquals("/notifications", safePushPath(path))
    }
}
