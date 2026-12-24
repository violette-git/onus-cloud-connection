package com.spottventures.onus.push

private val ONUS_PATH = Regex("/(?:[^/\\\\\\s][^\\\\\\s]*)?")

/** Where a push may take the person: a page on ONUS, so it starts with a single "/". Anything else opens the notifications page. */
fun safePushPath(path: String?): String =
    if (path != null && path.length <= 300 && ONUS_PATH.matches(path)) path else "/notifications"
