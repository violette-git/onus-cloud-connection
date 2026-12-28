package com.spottventures.onus.links

import android.content.ActivityNotFoundException
import android.content.Intent
import android.net.Uri
import android.util.Log
import com.getcapacitor.JSObject
import com.getcapacitor.Plugin
import com.getcapacitor.annotation.CapacitorPlugin

/**
 * OnusLinks: an onus.social link tapped somewhere on the phone while ONUS is open (src/native/onusLinks.ts). The open
 * page goes there by itself, so a song that plays in the page plays on and nothing loads twice.
 */
@CapacitorPlugin(name = "OnusLinks")
class OnusLinksPlugin : Plugin() {

    /** False when no page listens (it is still loading, or older): then the page has to be loaded instead. */
    fun tellPage(path: String): Boolean {
        if (!hasListeners(EVENT)) return false
        notifyListeners(EVENT, JSObject().put("path", path))
        return true
    }

    /** Opens an address in the phone's browser and nowhere else, also when ONUS itself opens such links. */
    fun toBrowser(address: Uri): Boolean {
        val open = Intent(Intent.ACTION_VIEW, address).addCategory(Intent.CATEGORY_BROWSABLE).addFlags(Intent.FLAG_ACTIVITY_NEW_TASK)
        // Only a browser answers to an address without a site.
        open.selector = Intent(Intent.ACTION_VIEW, Uri.fromParts("https", "", null)).addCategory(Intent.CATEGORY_BROWSABLE)
        return try {
            context.startActivity(open)
            // Never the address itself: it can hold a sign-in.
            Log.i("OnusLinks", "a link went to the browser")
            true
        } catch (e: ActivityNotFoundException) {
            false
        }
    }

    private companion object {
        const val EVENT = "open"
    }
}
