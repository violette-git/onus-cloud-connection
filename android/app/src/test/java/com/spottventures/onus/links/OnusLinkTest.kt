package com.spottventures.onus.links

import java.io.File
import java.net.URI
import javax.xml.parsers.DocumentBuilderFactory
import org.junit.Assert.assertEquals
import org.junit.Assert.assertNull
import org.junit.Assert.assertTrue
import org.junit.Test
import org.w3c.dom.Element

/** Plain JVM test: which onus.social links open in the app, and which stay in the browser. */
class OnusLinkTest {

    private fun read(link: String) = URI(link).let { OnusLink.read(it.scheme, it.host, it.rawPath, it.rawQuery, it.rawFragment) }
    private fun page(link: String, path: String) = assertEquals(link, OnusLink.Page(path), read(link))
    private fun browser(link: String) = assertEquals(link, OnusLink.Browser, read(link))

    @Test
    fun pagesOpenInTheApp() {
        page("https://onus.social", "/")
        page("https://onus.social/", "/")
        page("http://onus.social/radio", "/radio")
        page("https://onus.social/radio?ch=onus-rush", "/radio?ch=onus-rush")
        page("https://www.onus.social/u/funkfuture", "/u/funkfuture")
        page("https://ONUS.social/songs/0f0e-1?via=share&fbclid=abc", "/songs/0f0e-1?via=share&fbclid=abc")
        page("https://onus.social/playlists/9", "/playlists/9")
        page("https://onus.social/songs/9#comments", "/songs/9#comments")
        page("https://onus.social/u/a%20b", "/u/a%20b")
    }

    @Test
    fun signingInStaysInTheBrowser() {
        browser("https://onus.social/auth/callback?code=1")
        browser("https://onus.social/auth/app?code=1")
        browser("https://onus.social/reset#access_token=1&type=recovery")
        browser("https://onus.social/settings")
        // A mail that confirms an account comes back to whatever page the person was on.
        browser("https://onus.social/#access_token=1&refresh_token=2&type=signup")
        browser("https://onus.social/songs/9#error=access_denied&error_code=otp_expired")
        browser("https://onus.social/songs/9?code=1")
    }

    @Test
    fun toolsAndFilesStayInTheBrowser() {
        for (p in listOf("developers", "api/v1/songs", "embed/song/9", "og/song/9.png", "admin/flags", "sitemap.xml", "robots.txt", ".well-known/assetlinks.json", "radio/audio/9.mp3", "radio/now", "terms", "songs/9#clip"))
            browser("https://onus.social/$p")
    }

    /** Cloudflare sends short links on before the website sees them, so the app must never show its own page for one. */
    @Test
    fun shortLinksStayInTheBrowserAndTheirPagesOpen() {
        browser("https://onus.social/222")
        browser("https://onus.social/222/")
        browser("https://onus.social/some-new-short-link?utm_source=ig")
        page("https://onus.social/versions/af4c793d-c1fd-4c02-aad0-3d93aa764d29", "/versions/af4c793d-c1fd-4c02-aad0-3d93aa764d29")
    }

    @Test
    fun otherAddressesAreNotOurs() {
        for (l in listOf("https://app.onus.social/auth/app?code=1", "https://onus.social.evil.example/songs/9", "https://evil.example/onus.social", "onus://open/radio", "ftp://onus.social/")) assertNull(l, read(l))
        assertEquals(OnusLink.Page("/"), OnusLink.read("https", "onus.social", "//evil.example", null, null))
        assertEquals(OnusLink.Page("/"), OnusLink.read("https", "onus.social", "/songs/../auth/callback", null, null))
        assertEquals(OnusLink.Page("/"), OnusLink.read("https", "onus.social", "/\\evil.example", null, null))
    }

    /** The phone's list and this one have to agree: nothing the phone hands over may bounce to the browser by its path. */
    @Test
    fun everyAddressInTheManifestIsAPage() {
        val file = listOf("src/main/AndroidManifest.xml", "app/src/main/AndroidManifest.xml").map(::File).first { it.isFile }
        val filters = DocumentBuilderFactory.newInstance().newDocumentBuilder().parse(file).getElementsByTagName("intent-filter")
        val ours = (0 until filters.length).map { filters.item(it) as Element }.single { it.getAttribute("android:autoVerify") == "true" }
        val data = ours.getElementsByTagName("data").let { d -> (0 until d.length).map { d.item(it) as Element } }
        fun all(name: String) = data.filter { it.hasAttribute("android:$name") }.map { it.getAttribute("android:$name") }
        assertEquals(OnusLink.HOSTS, all("host").toSet())
        assertEquals(setOf("https", "http"), all("scheme").toSet())
        val paths = all("path") + all("pathPrefix").map { it + "x" }
        assertTrue("too few: $paths", paths.size > 40)
        assertEquals(OnusLink.PAGES, all("pathPrefix").map { it.trim('/') }.toSet())
        for (p in paths) assertTrue(p, OnusLink.read("https", "onus.social", p, null, null) is OnusLink.Page)
        // A prefix has to end in a slash, or /u would also take /unknown.
        for (p in all("pathPrefix")) assertTrue(p, p.endsWith("/"))
    }
}
