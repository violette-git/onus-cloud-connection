package com.spottventures.onus.player

import android.app.Application
import android.net.Uri
import androidx.car.app.model.SectionedItemTemplate
import androidx.car.app.model.TabTemplate
import androidx.car.app.testing.TestCarContext
import androidx.media3.common.MediaItem
import androidx.media3.common.MediaMetadata
import org.junit.Assert.assertEquals
import org.junit.Assert.assertTrue
import org.junit.Test
import org.junit.runner.RunWith
import org.robolectric.RobolectricTestRunner
import org.robolectric.RuntimeEnvironment
import org.robolectric.annotation.Config

/** Google's templates refuse a wrong shape only when they are built, so every car screen is built here once. */
@RunWith(RobolectricTestRunner::class)
@Config(sdk = [34], application = Application::class)
class CarTemplatesTest {
    private val ctx = TestCarContext.createCarContext(RuntimeEnvironment.getApplication())

    private fun song(i: Int, art: Uri? = Uri.parse("content://com.spottventures.onus.coverart/img?u=$i")) = MediaItem.Builder().setMediaId("song:$i@new")
        .setMediaMetadata(MediaMetadata.Builder().setTitle("Song $i").setArtist("@funkfuture").setArtworkUri(art).setIsPlayable(true).setIsBrowsable(false).build()).build()

    private fun content(t: Any) = (t as TabTemplate).tabContents!!.template as SectionedItemTemplate

    @Test fun everyTabBuilds() {
        val songs = (1..100).map { song(it) }
        val lists = mapOf(
            BrowseTree.RADIO_TAB to listOf(BrowseTree.station()),
            BrowseTree.NEW to songs,
            BrowseTree.PLAYLISTS to listOf(BrowseTree.likedSongs(), CarLibrary.folderItem("pl:1", "Road trip", "12 songs", MediaMetadata.MEDIA_TYPE_PLAYLIST))
        )
        for ((tab, items) in lists) {
            val t = CarTemplates.tabs(ctx, tab, items, {}, {}, {})
            assertEquals(3, (t as TabTemplate).tabs.size)
            assertEquals(items.size, content(t).sections.single().itemsDelegate.size)
            assertTrue(CarTemplates.tabs(ctx, tab, null, {}, {}, {}) is TabTemplate)
        }
    }

    @Test fun messagesListsPlayerAndQueueBuild() {
        CarTemplates.tabs(ctx, BrowseTree.NEW, listOf(CarLibrary.offlineItem()), {}, {}, {})
        CarTemplates.tabs(ctx, BrowseTree.PLAYLISTS, listOf(CarLibrary.signInItem()), {}, {}, {})
        CarTemplates.tabs(ctx, BrowseTree.NEW, emptyList(), {}, {}, {})
        CarTemplates.list(ctx, "Liked songs", null, {}, {})
        CarTemplates.list(ctx, "Liked songs", emptyList(), {}, {})
        CarTemplates.list(ctx, "Liked songs", listOf(song(1), song(2, null), song(3, Uri.parse("https://app.onus.social/a.png"))), {}, {})
        CarTemplates.list(ctx, "Add this song", listOf(CarLibrary.action(CarLibrary.ADD_NEW, "New playlist", "Car mix")), {}, {})
        CarTemplates.player(ctx, null)
        CarTemplates.player(ctx) {}
        CarTemplates.queue(ctx, listOf(song(1), song(2)), {})
        CarTemplates.queue(ctx, emptyList(), {})
    }
}
