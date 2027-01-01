package com.spottventures.onus.player

import android.content.ComponentName
import android.content.Context
import android.graphics.Bitmap
import android.graphics.BitmapFactory
import android.graphics.Color
import android.net.Uri
import android.os.SystemClock
import android.support.v4.media.MediaBrowserCompat
import android.support.v4.media.MediaMetadataCompat
import android.support.v4.media.session.MediaControllerCompat
import android.support.v4.media.session.PlaybackStateCompat
import android.util.Log
import androidx.test.ext.junit.runners.AndroidJUnit4
import androidx.test.platform.app.InstrumentationRegistry
import org.junit.Assert.assertEquals
import org.junit.Assert.assertFalse
import org.junit.Assert.assertNotNull
import org.junit.Assert.assertTrue
import org.junit.Test
import org.junit.runner.RunWith
import java.io.File
import java.util.concurrent.CountDownLatch
import java.util.concurrent.TimeUnit

/**
 * On a phone, against the live site: the pictures the car, the lock screen and the notification get. Run by
 * .github/workflows/car-picture-check.yml, which saves every picture made here.
 */
@RunWith(AndroidJUnit4::class)
class SongArtTest {
    private val inst = InstrumentationRegistry.getInstrumentation()
    private val ctx: Context = inst.targetContext.applicationContext
    private val out = File(ctx.getExternalFilesDir(null), "art").apply { mkdirs() }

    private fun suno(id: String) = "https://cdn2.suno.ai/image_large_$id.jpeg"

    private fun note(line: String) { Log.i("SongArtTest", line); File(out, "notes.txt").appendText(line + "\n") }

    /** How long the last picture took to come, without the time this test spends saving a copy. */
    private var took = 0L

    private fun open(uri: Uri, name: String): Bitmap {
        val t = SystemClock.elapsedRealtime()
        val bytes = ctx.contentResolver.openInputStream(uri)!!.use { it.readBytes() }
        val ms = (SystemClock.elapsedRealtime() - t).also { took = it }
        val b = BitmapFactory.decodeByteArray(bytes, 0, bytes.size)
        note("$name: ${b.width}x${b.height}, ${bytes.size / 1024} KB, $ms ms")
        return keep(b, name)
    }

    private fun keep(b: Bitmap, name: String): Bitmap {
        File(out, "$name.png").outputStream().use { b.compress(Bitmap.CompressFormat.PNG, 100, it) }
        return b
    }

    /** The share of the bottom strip that is ONUS green, and whether its edges are ink. */
    private fun dots(b: Bitmap): Float {
        var green = 0; var ink = 0; var all = 0
        val from = b.height * 75 / 100
        for (y in from until b.height step 3) for (x in 0 until b.width step 3) {
            val p = b.getPixel(x, y); all++
            if (Color.red(p) > 190 && Color.green(p) > 225 && Color.blue(p) < 120) green++
            if (Color.red(p) < 34 && Color.green(p) < 34 && Color.blue(p) < 34) ink++
        }
        return if (green + ink > all * 0.85f) green.toFloat() / all else 0f
    }

    @Test fun pictures() {
        CoverArt.appContext = ctx
        val rose = "2c2d32a1-369f-4006-b9db-ec9a0e75fd7e"
        val pale = "3ce0501e-4822-49bc-80cc-a62119b30c1d"
        val bare = "1a048d00-b68c-41eb-9ee7-5b49dcb44d97"
        for ((id, cover, name) in listOf(
            Triple(rose, suno("591ec631-fdd3-49d2-b672-11bbb6e99060"), "dark-cover"),
            Triple(pale, suno("476ef8e3-607e-4811-85d0-68d59c52fbaf"), "pale-cover"),
            Triple(bare, SongArt.card(bare)!!, "no-cover"),
        )) {
            val u = SongArt.uri(cover, id, true)
            assertEquals("content", u.scheme)
            val b = open(u, name)
            assertEquals(900, b.width); assertEquals(900, b.height)
            assertTrue("$name has dots: ${dots(b)}", dots(b) in 0.05f..0.75f)
            open(u, "$name-again")
            assertTrue("kept on the phone, took $took ms", took < 300)
        }
        // In a list: the square design, no dots.
        val list = open(SongArt.uri(SongArt.card(bare)!!, bare, false), "no-cover-in-a-list")
        assertEquals(list.width, list.height)
        assertEquals(0f, dots(list), 0f)
        // A song nobody measured: its cover, exactly as it is.
        val plain = open(SongArt.uri(suno("476ef8e3-607e-4811-85d0-68d59c52fbaf"), "00000000-0000-4000-8000-000000000001", true), "not-measured")
        assertEquals(1024, plain.width)
        assertEquals(0f, dots(plain), 0f)
        // The cover can't be had: the radio picture that comes with the app.
        val none = open(SongArt.uri(suno("00000000-0000-4000-8000-000000000002"), pale, true), "cover-missing")
        assertEquals(512, none.width)
        // An address that isn't ONUS's or Suno's is never fetched.
        assertFalse(SongArt.uri("https://example.com/a.png", pale, true).toString().startsWith("content"))
    }

    /** Connects the way Android Auto does and reads what the car is given. */
    @Test fun car() {
        lateinit var browser: MediaBrowserCompat
        val up = CountDownLatch(1)
        inst.runOnMainSync {
            browser = MediaBrowserCompat(ctx, ComponentName(ctx, PlaybackService::class.java), object : MediaBrowserCompat.ConnectionCallback() {
                override fun onConnected() = up.countDown()
            }, null)
            browser.connect()
        }
        assertTrue("connected", up.await(20, TimeUnit.SECONDS))
        val c = MediaControllerCompat(ctx, browser.sessionToken)

        c.transportControls.playFromMediaId(BrowseTree.RADIO, null)
        val radio = picture(c, "radio") { it.getString(MediaMetadataCompat.METADATA_KEY_ALBUM).orEmpty().startsWith("ONUS") }
        check(radio, "car-radio", c)

        val rows = ArrayList<MediaBrowserCompat.MediaItem>()
        val got = CountDownLatch(1)
        inst.runOnMainSync {
            browser.subscribe(BrowseTree.NEW, object : MediaBrowserCompat.SubscriptionCallback() {
                override fun onChildrenLoaded(id: String, kids: MutableList<MediaBrowserCompat.MediaItem>) { rows.addAll(kids); got.countDown() }
            })
        }
        assertTrue("list came", got.await(25, TimeUnit.SECONDS))
        val pick = rows[1]
        note("list: ${rows.size} rows, picked ${pick.description.title}, its small picture ${pick.description.iconUri?.getQueryParameter("d") ?: pick.description.iconUri}")
        pick.description.iconUri?.let { open(it, "list-row") }
        c.transportControls.playFromMediaId(pick.mediaId, null)
        val song = picture(c, "song") { it.getString(MediaMetadataCompat.METADATA_KEY_TITLE) == pick.description.title.toString() }
        check(song, "car-song", c)

        // The rest of the list plays after it, and the car gets a next button until the last song.
        fun title(i: Int) = rows[i].description.title.toString()
        fun next() = (c.playbackState.actions and PlaybackStateCompat.ACTION_SKIP_TO_NEXT) != 0L
        assertEquals("the whole list is queued", rows.size, c.queue?.size)
        assertTrue("next button", next())
        c.transportControls.skipToNext()
        waitFor(c, "next gives ${title(2)}") { it.at(2) }
        c.transportControls.skipToPrevious()
        waitFor(c, "previous goes back to ${title(1)}") { it.at(1) }
        waitFor(c, "the length is known") { c.metadata.getLong(MediaMetadataCompat.METADATA_KEY_DURATION) > 10_000 && c.playbackState.state == PlaybackStateCompat.STATE_PLAYING }
        c.transportControls.seekTo(c.metadata.getLong(MediaMetadataCompat.METADATA_KEY_DURATION) - 3_000)
        waitFor(c, "the next song starts by itself") { it.at(2) && c.playbackState.state == PlaybackStateCompat.STATE_PLAYING }
        c.transportControls.skipToQueueItem(c.queue.last().queueId)
        waitFor(c, "the last song") { it.at(rows.size - 1) }
        waitFor(c, "no next button at the end of the list") { !next() }
        c.transportControls.stop()
        inst.runOnMainSync { browser.disconnect() }
    }

    /** The place of the song on now in the queue. */
    private fun MediaControllerCompat.at(i: Int): Boolean =
        queue?.getOrNull(i)?.queueId == playbackState.activeQueueItemId &&
            queue?.getOrNull(i)?.description?.title?.toString() == metadata?.getString(MediaMetadataCompat.METADATA_KEY_TITLE)

    private fun waitFor(c: MediaControllerCompat, what: String, right: (MediaControllerCompat) -> Boolean) {
        val end = SystemClock.elapsedRealtime() + 25_000
        while (SystemClock.elapsedRealtime() < end) {
            if (right(c)) { note("ok: $what"); return }
            Thread.sleep(250)
        }
        throw AssertionError("$what. On now: ${c.metadata?.getString(MediaMetadataCompat.METADATA_KEY_TITLE)}, item ${c.playbackState?.activeQueueItemId}, state ${c.playbackState?.state}")
    }

    private fun check(m: MediaMetadataCompat, name: String, c: MediaControllerCompat) {
        val art = m.getBitmap(MediaMetadataCompat.METADATA_KEY_ALBUM_ART) ?: m.getBitmap(MediaMetadataCompat.METADATA_KEY_ART)
        assertNotNull("$name picture", art)
        keep(art!!, name)
        val next = (c.playbackState.actions and PlaybackStateCompat.ACTION_SKIP_TO_NEXT) != 0L
        val prev = (c.playbackState.actions and PlaybackStateCompat.ACTION_SKIP_TO_PREVIOUS) != 0L
        note("$name: ${m.getString(MediaMetadataCompat.METADATA_KEY_TITLE)}, ${art.width}x${art.height}, dots ${dots(art)}, next $next, previous $prev, queue ${c.queue?.size ?: 0}")
        val uri = Uri.parse(m.getString(MediaMetadataCompat.METADATA_KEY_ALBUM_ART_URI) ?: m.getString(MediaMetadataCompat.METADATA_KEY_ART_URI))
        assertEquals("$name address", SongArt.PATH, uri.pathSegments.firstOrNull())
        assertEquals("1", uri.getQueryParameter("d"))
        // Every radio song is measured. A song from the list may not be, and then it has no dots.
        val full = dots(open(uri, "$name-full"))
        if (name == "car-radio") assertTrue("the radio's picture has dots", full > 0f)
    }

    private fun picture(c: MediaControllerCompat, what: String, right: (MediaMetadataCompat) -> Boolean): MediaMetadataCompat {
        val end = SystemClock.elapsedRealtime() + 45_000
        while (SystemClock.elapsedRealtime() < end) {
            val m = c.metadata
            if (m != null && right(m) && (m.getBitmap(MediaMetadataCompat.METADATA_KEY_ALBUM_ART) ?: m.getBitmap(MediaMetadataCompat.METADATA_KEY_ART)) != null) return m
            Thread.sleep(500)
        }
        throw AssertionError("no picture for the $what, last: ${c.metadata?.getString(MediaMetadataCompat.METADATA_KEY_TITLE)}")
    }
}
