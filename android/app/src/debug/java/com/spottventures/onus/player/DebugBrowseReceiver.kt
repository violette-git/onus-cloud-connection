package com.spottventures.onus.player

import android.content.BroadcastReceiver
import android.content.ComponentName
import android.content.Context
import android.content.Intent
import android.os.Handler
import android.os.Looper
import android.util.Log
import androidx.core.content.ContextCompat
import androidx.media3.session.MediaBrowser
import androidx.media3.session.SessionToken

/**
 * Debug builds only (src/debug). Stands in for the car until a real Android Auto check:
 *   adb shell am broadcast -a com.spottventures.onus.DEBUG_BROWSE \
 *     -n com.spottventures.onus/.player.DebugBrowseReceiver
 * It connects to PlaybackService as a media browser (the way Android Auto does), lists the
 * top level and the New folder, logs them under the tag OnusDebugBrowse, then disconnects.
 * With --es voice "Road trip" it instead taps "New playlist, say a name" and then voice searches
 * those words, logging "voice result: ..." (signed out, the service shows the sign-in message).
 * With --es play "<words>" it sends a play-from-search request (what "Hey Google, play <words>
 * on ONUS" sends), plays it, and logs "play result: ..." after 7 s; the service logs its choice
 * as "play from search: ...".
 */
class DebugBrowseReceiver : BroadcastReceiver() {

    override fun onReceive(context: Context, intent: Intent) {
        val app = context.applicationContext
        val pending = goAsync()
        val main = ContextCompat.getMainExecutor(app)
        val future = MediaBrowser.Builder(app, SessionToken(app, ComponentName(app, PlaybackService::class.java))).buildAsync()
        val timeout = Runnable {
            Log.w(TAG, "browse timed out")
            MediaBrowser.releaseFuture(future)
            pending.finish()
        }
        val handler = Handler(Looper.getMainLooper())
        handler.postDelayed(timeout, if (intent.hasExtra("play")) 15000L else 9000L)
        fun done() {
            handler.removeCallbacks(timeout)
            MediaBrowser.releaseFuture(future)
            Log.i(TAG, "browse controller released")
            pending.finish()
        }
        future.addListener({
            val b = try { future.get() } catch (e: Exception) {
                Log.e(TAG, "browse connect failed", e); done(); return@addListener
            }
            val play = intent.getStringExtra("play")
            if (play != null) {
                // Play-from-search stand-in: what Google Assistant sends for "play <words> on ONUS".
                val req = androidx.media3.common.MediaItem.RequestMetadata.Builder().setSearchQuery(play).build()
                b.setMediaItem(androidx.media3.common.MediaItem.Builder().setMediaId("").setRequestMetadata(req).build())
                b.prepare()
                b.play()
                handler.postDelayed({
                    val title = b.currentMediaItem?.mediaMetadata?.title ?: "none"
                    Log.i(TAG, "play result: '$play' -> playing=${b.isPlaying} state=${b.playbackState} items=${b.mediaItemCount} now=$title")
                    b.stop()
                    done()
                }, 7000)
                return@addListener
            }
            val voice = intent.getStringExtra("voice")
            if (voice != null) {
                // Voice playlist naming stand-in: tap "New playlist, say a name", then say the words.
                // The tap goes through setMediaItem like the car; the service answers it without touching playback.
                b.setMediaItem(CarLibrary.action(CarLibrary.ADD_VOICE, "New playlist, say a name"))
                handler.postDelayed({
                    val sF = b.search(voice, null)
                    sF.addListener({
                        handler.postDelayed({
                            val rF = b.getSearchResult(voice, 0, 20, null)
                            rF.addListener({
                                val items = try { rF.get().value } catch (e: Exception) { null }
                                Log.i(TAG, "voice result: ${items?.firstOrNull()?.mediaMetadata?.title ?: "none"} (${items?.size ?: -1} rows)")
                                done()
                            }, main)
                        }, 2500)
                    }, main)
                }, 2500)
                return@addListener
            }
            val rootF = b.getLibraryRoot(null)
            rootF.addListener({
                val rootId = try { rootF.get().value?.mediaId } catch (e: Exception) { null } ?: BrowseTree.ROOT
                val kidsF = b.getChildren(rootId, 0, 50, null)
                kidsF.addListener({
                    val kids = try { kidsF.get().value } catch (e: Exception) { null }
                    val names = kids?.joinToString(", ") { (it.mediaMetadata.title ?: it.mediaId).toString() } ?: "error"
                    Log.i(TAG, "browse root: $names")
                    val allBrowsable = kids != null && kids.isNotEmpty() && kids.all { it.mediaMetadata.isBrowsable == true }
                    Log.i(TAG, "browse tabs browsable: $allBrowsable")
                    val radF = b.getChildren(BrowseTree.RADIO_TAB, 0, 20, null)
                    radF.addListener({
                        val rows = try { radF.get().value } catch (e: Exception) { null }
                        val r = rows?.firstOrNull()
                        Log.i(TAG, "browse radio first: ${r?.mediaMetadata?.title ?: "error"} playable=${r?.mediaMetadata?.isPlayable == true}")
                        val chans = rows?.filter { it.mediaId.startsWith(BrowseTree.CHANNEL_PREFIX) }
                        Log.i(TAG, "browse radio channels: ${chans?.size ?: -1} (" + (chans?.joinToString(" | ") { "${it.mediaMetadata.title}: ${it.mediaMetadata.subtitle ?: ""}" } ?: "error") + ")")
                    }, main)
                    val newF = b.getChildren(BrowseTree.NEW, 0, 100, null)
                    newF.addListener({
                        val res = try { newF.get() } catch (e: Exception) { null }
                        val items = res?.value
                        if (items == null) {
                            Log.i(TAG, "browse new: error (code ${res?.resultCode})")
                        } else {
                            val first = items.firstOrNull()?.mediaMetadata?.title ?: "none"
                            Log.i(TAG, "browse new: ${items.size} items (first: $first)")
                        }
                        val plF = b.getChildren(BrowseTree.PLAYLISTS, 0, 50, null)
                        plF.addListener({
                            val pl = try { plF.get().value } catch (e: Exception) { null }
                            val firstPl = pl?.firstOrNull()?.mediaMetadata?.title ?: "error"
                            Log.i(TAG, "browse playlists first: $firstPl")
                            done()
                        }, main)
                    }, main)
                }, main)
            }, main)
        }, main)
    }

    companion object {
        private const val TAG = "OnusDebugBrowse"
    }
}
