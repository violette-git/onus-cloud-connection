package com.spottventures.onus.links

/**
 * What to do with an https link to onus.social. The phone only hands over the addresses listed in AndroidManifest.xml,
 * but another app can send any address by name, so nothing here trusts that list. Plain Kotlin, checked by OnusLinkTest.
 */
object OnusLink {
    /** Shared links use the first. The app's own address (app.onus.social) is not here: signing in ends there, in the browser. */
    val HOSTS = setOf("onus.social", "www.onus.social")

    /**
     * First parts of the addresses that are pages of the app, the same ones as in AndroidManifest.xml. Anything else goes
     * to the browser, because the website may answer it with a redirect: short links like /222 in posts do.
     */
    val PAGES = setOf(
        "songs", "u", "playlists", "explore", "posts", "feed", "forum", "chat", "find", "guess", "play", "battles", "challenges",
        "curators", "swap", "mood", "parties", "crews", "scenes", "mentors", "rooms", "lineups", "vault", "detective", "versions",
        "requests", "collabs", "recipes", "relays", "make", "invite", "join", "sealed", "seals", "inbox", "notifications", "shoutouts",
        "radio-hours", "releases", "stats", "year", "help"
    )

    /** Pages of the website that stay in the browser on purpose: signing in, files, tools for other sites, papers. */
    val BROWSER = setOf(
        "auth", "reset", "settings", "admin", "api", "developers", "embed", "og", "discord", "collab", "assets", "brand",
        "icons", "launch", "terms", "privacy", "copyright", "child-safety", "me"
    )

    /** An answer from signing in or from a mail that confirms an account. The browser that asked for it has to get it. */
    private val SIGN_IN = setOf(
        "access_token", "refresh_token", "provider_token", "id_token", "token_hash", "token", "code", "sb_flow_id", "error", "error_code", "error_description"
    )

    sealed interface To
    /** A page of the app: its path, with what came after it. */
    data class Page(val path: String) : To
    /** The same address in the phone's browser. */
    data object Browser : To

    /** Null when this is no web link to ONUS at all. Everything is taken still encoded. */
    fun read(scheme: String?, host: String?, path: String?, query: String?, fragment: String?): To? {
        if (scheme?.lowercase() !in setOf("https", "http") || host?.lowercase() !in HOSTS) return null
        val at = if (path.isNullOrEmpty()) "/" else path
        if (!at.startsWith("/") || at.startsWith("//") || at.contains('\\') || at.contains("/../") || at.endsWith("/..")) return Page("/")
        val parts = at.split('/').filter { it.isNotEmpty() }
        val first = parts.firstOrNull()?.lowercase() ?: ""
        // Below /radio are sound files, not pages.
        val page = parts.isEmpty() || first in PAGES || (first == "radio" && (parts.size == 1 || parts[1] == "station"))
        if (!page) return Browser
        if (signIn(query) || signIn(fragment)) return Browser
        // Making a clip on a phone that can't do it inside the app (clipPage in src/lib/features/new/clip.ts).
        if (fragment == "clip") return Browser
        return Page(at + (if (query.isNullOrEmpty()) "" else "?$query") + (if (fragment.isNullOrEmpty()) "" else "#$fragment"))
    }

    private fun signIn(words: String?): Boolean = words?.split('&')?.any { it.substringBefore('=').lowercase() in SIGN_IN } ?: false
}
