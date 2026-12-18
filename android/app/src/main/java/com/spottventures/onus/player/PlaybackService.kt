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
import com.google.common.util.concurrent.ListeningExecutorService
import com.google.common.util.concurrent.MoreExecutors
import androidx.media3.session.CommandButton
import androidx.media3.session.SessionCommand
import androidx.media3.session.SessionResult
import android.content.Context
import java.util.concurrent.Executors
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
        session = MediaLibrarySession.Builder(this, player, LibraryCallback(this, clock))
            .setSessionActivity(openApp)
            .setMediaButtonPreferences(ImmutableList.of(likeButton(false)))
            .build()
        player.addListener(object : androidx.media3.common.Player.Listener {
            override fun onMediaItemTransition(mediaItem: MediaItem?, reason: Int) = refreshLike()
        })
    }

    override fun onGetSession(controllerInfo: MediaSession.ControllerInfo): MediaLibrarySession? = session

    override fun onTaskRemoved(rootIntent: Intent?) {
        val player = session?.player
        if (player == null || !player.playWhenReady || player.mediaItemCount == 0) {
            stopSelf()
        }
    }

    override fun onDestroy() {
        work.shutdownNow()
        radio?.release()
        radio = null
        session?.run {
            player.release()
            release()
        }
        session = null
        super.onDestroy()
    }

    private val work: ListeningExecutorService = MoreExecutors.listeningDecorator(Executors.newSingleThreadExecutor())

    /** Updates the heart button to match the song now playing. */
    private fun refreshLike() {
        val s = session ?: return
        val id = s.player.currentMediaItem?.mediaMetadata?.extras?.getString("song_id")
        val on = id != null && CarLibrary.liked[id] == true
        s.setMediaButtonPreferences(ImmutableList.of(likeButton(on)))
    }

    private inner class LibraryCallback(private val ctx: Context, private val radio: RadioClock) : MediaLibrarySession.Callback {

        override fun onConnect(session: MediaSession, controller: MediaSession.ControllerInfo): MediaSession.ConnectionResult {
            val cmds = MediaSession.ConnectionResult.DEFAULT_SESSION_AND_LIBRARY_COMMANDS.buildUpon().add(LIKE).build()
            return MediaSession.ConnectionResult.AcceptedResultBuilder(session).setAvailableSessionCommands(cmds).build()
        }

        /** The heart in the player: likes or unlikes the song now playing (signed in only). */
        override fun onCustomCommand(
            session: MediaSession,
            controller: MediaSession.ControllerInfo,
            customCommand: SessionCommand,
            args: Bundle
        ): ListenableFuture<SessionResult> {
            if (customCommand.customAction != LIKE.customAction) return super.onCustomCommand(session, controller, customCommand, args)
            val id = session.player.currentMediaItem?.mediaMetadata?.extras?.getString("song_id")
                ?: return Futures.immediateFuture(SessionResult(SessionResult.RESULT_ERROR_BAD_VALUE))
            val want = CarLibrary.liked[id] != true
            val done = work.submit<SessionResult> {
                if (!SessionStore.signedIn(ctx)) return@submit SessionResult(SessionResult.RESULT_ERROR_SESSION_AUTHENTICATION_EXPIRED)
                val now = CarLibrary.like(ctx, id, want) ?: return@submit SessionResult(SessionResult.RESULT_ERROR_UNKNOWN)
                android.os.Handler(android.os.Looper.getMainLooper()).post { refreshLike() }
                SessionResult(SessionResult.RESULT_SUCCESS, Bundle().apply { putBoolean("liked", now) })
            }
            return done
        }

        override fun onSearch(
            session: MediaLibrarySession,
            browser: MediaSession.ControllerInfo,
            query: String,
            params: LibraryParams?
        ): ListenableFuture<LibraryResult<Void>> {
            work.execute {
                val n = try { CarLibrary.songs(ctx, "search", query).size } catch (e: Exception) { 0 }
                android.os.Handler(android.os.Looper.getMainLooper()).post {
                    session.notifySearchResultChanged(browser, query, n, params)
                }
            }
            return Futures.immediateFuture(LibraryResult.ofVoid())
        }

        override fun onGetSearchResult(
            session: MediaLibrarySession,
            browser: MediaSession.ControllerInfo,
            query: String,
            page: Int,
            pageSize: Int,
            params: LibraryParams?
        ): ListenableFuture<LibraryResult<ImmutableList<MediaItem>>> = work.submit<LibraryResult<ImmutableList<MediaItem>>> {
            val list = try { CarLibrary.songs(ctx, "search", query) } catch (e: Exception) { emptyList() }
            LibraryResult.ofItemList(ImmutableList.copyOf(list), params)
        }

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
            Futures.immediateFuture(
                LibraryResult.ofItem(
                    BrowseTree.root(),
                    LibraryParams.Builder()
                        .setExtras(Bundle().apply { putBoolean("android.media.browse.SEARCH_SUPPORTED", true) })
                        .build()
                )
            )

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
        ): ListenableFuture<LibraryResult<ImmutableList<MediaItem>>> {
            if (parentId == BrowseTree.ROOT) return Futures.immediateFuture(LibraryResult.ofItemList(BrowseTree.children(parentId), params))
            return work.submit<LibraryResult<ImmutableList<MediaItem>>> {
                val list: List<MediaItem> = try {
                    val signedIn = SessionStore.signedIn(ctx)
                    when {
                        parentId == BrowseTree.NEW -> CarLibrary.songs(ctx, "new", null)
                        parentId == BrowseTree.LIKED -> if (signedIn) CarLibrary.songs(ctx, "liked", null) else listOf(CarLibrary.signInItem())
                        parentId == BrowseTree.PLAYLISTS -> if (signedIn) CarLibrary.playlists(ctx) else listOf(CarLibrary.signInItem())
                        parentId.startsWith(CarLibrary.PL_PREFIX) -> CarLibrary.songs(ctx, "playlist", parentId.removePrefix(CarLibrary.PL_PREFIX))
                        else -> emptyList()
                    }
                } catch (e: Exception) {
                    android.util.Log.w("OnusCar", "list $parentId failed: ${e.message}")
                    emptyList()
                }
                LibraryResult.ofItemList(ImmutableList.copyOf(list), params)
            }
        }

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
                when {
                    item.localConfiguration != null -> item
                    uri != null -> item.buildUpon().setUri(uri).build()
                    else -> CarLibrary.known[item.mediaId] ?: item
                }
            }.toMutableList()
            return Futures.immediateFuture(resolved)
        }
    }
}

private val LIKE = SessionCommand("onus.LIKE", Bundle.EMPTY)

private fun likeButton(on: Boolean): CommandButton =
    CommandButton.Builder(if (on) CommandButton.ICON_HEART_FILLED else CommandButton.ICON_HEART_UNFILLED)
        .setDisplayName(if (on) "Unlike" else "Like")
        .setSessionCommand(LIKE)
        .build()

/** The tree Android Auto sees: Radio (playable), New (works signed out), Liked and Playlists (signed in). */
object BrowseTree {
    const val ROOT = "root"
    const val RADIO = "radio"
    const val LIKED = "liked"
    const val PLAYLISTS = "playlists"
    const val NEW = "new"

    fun root(): MediaItem = folder(ROOT, "ONUS")

    private val top: List<MediaItem> by lazy {
        listOf(
            station(RADIO, "Radio"),
            folder(NEW, "New"),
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
