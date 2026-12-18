package com.spottventures.onus.player

import android.app.PendingIntent
import android.content.Intent
import android.net.Uri
import android.os.Bundle
import androidx.media3.common.AudioAttributes
import androidx.media3.common.C
import androidx.media3.common.MediaItem
import androidx.media3.common.MediaMetadata
import androidx.media3.exoplayer.ExoPlayer
import androidx.media3.session.LibraryResult
import androidx.media3.session.MediaLibraryService
import androidx.media3.session.MediaLibraryService.LibraryParams
import androidx.media3.session.MediaLibraryService.MediaLibrarySession
import androidx.media3.session.MediaSession
import com.google.common.collect.ImmutableList
import com.google.common.util.concurrent.Futures
import com.google.common.util.concurrent.ListenableFuture
import com.spottventures.onus.MainActivity

/**
 * Plays ONUS audio in the background as a media playback service.
 * Media3 shows the notification (play, pause, next, previous), the lock screen controls,
 * and handles audio focus. Android Auto connects to this same service to browse and play.
 */
class PlaybackService : MediaLibraryService() {

    private var session: MediaLibrarySession? = null
    private var radio: RadioClock? = null

    override fun onCreate() {
        super.onCreate()
        val player = ExoPlayer.Builder(this)
            .setAudioAttributes(
                AudioAttributes.Builder()
                    .setUsage(C.USAGE_MEDIA)
                    .setContentType(C.AUDIO_CONTENT_TYPE_MUSIC)
                    .build(),
                /* handleAudioFocus = */ true
            )
            .setHandleAudioBecomingNoisy(true)
            .setWakeMode(C.WAKE_MODE_NETWORK)
            .build()

        val openApp = PendingIntent.getActivity(
            this,
            0,
            Intent(this, MainActivity::class.java),
            PendingIntent.FLAG_IMMUTABLE or PendingIntent.FLAG_UPDATE_CURRENT
        )

        val clock = RadioClock(player)
        radio = clock
        // Vesper: the phone's own text to speech, rendered to a file and played in this queue.
        val vesper = HostVoice.get(this)
        clock.voice = vesper
        clock.onHostBreak = { line, ms -> vesper.onBreak(player, line, ms) }
        clock.onUpcomingHost = { line -> vesper.prerender(line) }
        session = MediaLibrarySession.Builder(this, player, LibraryCallback(clock))
            .setSessionActivity(openApp)
            .build()
    }

    override fun onGetSession(controllerInfo: MediaSession.ControllerInfo): MediaLibrarySession? = session

    override fun onTaskRemoved(rootIntent: Intent?) {
        val player = session?.player
        if (player == null || !player.playWhenReady || player.mediaItemCount == 0) {
            stopSelf()
        }
    }

    override fun onDestroy() {
        radio?.release()
        radio = null
        session?.run {
            player.release()
            release()
        }
        session = null
        super.onDestroy()
    }

    private class LibraryCallback(private val radio: RadioClock) : MediaLibrarySession.Callback {

        /** Picking "Radio" (from the app, the car or the debug hook) tunes in to the shared clock. */
        override fun onSetMediaItems(
            mediaSession: MediaSession,
            controller: MediaSession.ControllerInfo,
            mediaItems: MutableList<MediaItem>,
            startIndex: Int,
            startPositionMs: Long
        ): ListenableFuture<MediaSession.MediaItemsWithStartPosition> {
            if (mediaItems.size == 1 && mediaItems[0].mediaId == BrowseTree.RADIO) return radio.load()
            radio.stop()
            return super.onSetMediaItems(mediaSession, controller, mediaItems, startIndex, startPositionMs)
        }

        override fun onGetLibraryRoot(
            session: MediaLibrarySession,
            browser: MediaSession.ControllerInfo,
            params: LibraryParams?
        ): ListenableFuture<LibraryResult<MediaItem>> =
            Futures.immediateFuture(LibraryResult.ofItem(BrowseTree.root(), params))

        override fun onGetItem(
            session: MediaLibrarySession,
            browser: MediaSession.ControllerInfo,
            mediaId: String
        ): ListenableFuture<LibraryResult<MediaItem>> {
            val item = BrowseTree.find(mediaId)
            return Futures.immediateFuture(
                if (item != null) LibraryResult.ofItem(item, null)
                else LibraryResult.ofError(LibraryResult.RESULT_ERROR_BAD_VALUE)
            )
        }

        override fun onGetChildren(
            session: MediaLibrarySession,
            browser: MediaSession.ControllerInfo,
            parentId: String,
            page: Int,
            pageSize: Int,
            params: LibraryParams?
        ): ListenableFuture<LibraryResult<ImmutableList<MediaItem>>> =
            Futures.immediateFuture(LibraryResult.ofItemList(BrowseTree.children(parentId), params))

        /**
         * A MediaController sends items without their audio address, so the page puts it in
         * requestMetadata.mediaUri and it is put back here before the player gets the item.
         */
        override fun onAddMediaItems(
            mediaSession: MediaSession,
            controller: MediaSession.ControllerInfo,
            mediaItems: MutableList<MediaItem>
        ): ListenableFuture<MutableList<MediaItem>> {
            val resolved = mediaItems.map { item ->
                val uri: Uri? = item.requestMetadata.mediaUri
                if (item.localConfiguration == null && uri != null) item.buildUpon().setUri(uri).build() else item
            }.toMutableList()
            return Futures.immediateFuture(resolved)
        }
    }
}

/** The tree Android Auto sees. Radio, Liked and Playlists are empty until the next build fills them. */
object BrowseTree {
    const val ROOT = "root"
    const val RADIO = "radio"
    const val LIKED = "liked"
    const val PLAYLISTS = "playlists"

    fun root(): MediaItem = folder(ROOT, "ONUS")

    private val top: List<MediaItem> by lazy {
        listOf(
            station(RADIO, "Radio"),
            folder(LIKED, "Liked"),
            folder(PLAYLISTS, "Playlists")
        )
    }

    fun children(parentId: String): ImmutableList<MediaItem> =
        if (parentId == ROOT) ImmutableList.copyOf(top) else ImmutableList.of()

    fun find(id: String): MediaItem? = if (id == ROOT) root() else top.firstOrNull { it.mediaId == id }

    /** The radio is one playable item: selecting it starts the station where everyone else is. */
    private fun station(id: String, title: String): MediaItem =
        MediaItem.Builder()
            .setMediaId(id)
            .setMediaMetadata(
                MediaMetadata.Builder()
                    .setTitle(title)
                    .setSubtitle("Live, in step with everyone listening")
                    .setIsBrowsable(false)
                    .setIsPlayable(true)
                    .setMediaType(MediaMetadata.MEDIA_TYPE_RADIO_STATION)
                    .build()
            )
            .build()

    private fun folder(id: String, title: String): MediaItem =
        MediaItem.Builder()
            .setMediaId(id)
            .setMediaMetadata(
                MediaMetadata.Builder()
                    .setTitle(title)
                    .setIsBrowsable(true)
                    .setIsPlayable(false)
                    .setMediaType(MediaMetadata.MEDIA_TYPE_FOLDER_MIXED)
                    .setExtras(Bundle())
                    .build()
            )
            .build()
}
