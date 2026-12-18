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
import android.net.ConnectivityManager
import android.net.Network
import android.os.Handler
import android.os.Looper
import android.util.Log
import androidx.media3.common.PlaybackException
import androidx.media3.common.Player
import androidx.media3.exoplayer.source.DefaultMediaSourceFactory
import androidx.media3.exoplayer.upstream.DefaultLoadErrorHandlingPolicy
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
            // Keeps the CPU and Wi-Fi awake while streaming with the screen off.
            .setWakeMode(C.WAKE_MODE_NETWORK)
            // Ride out short signal drops (about 40 s of retries) before the player gives up.
            .setMediaSourceFactory(
                DefaultMediaSourceFactory(this).setLoadErrorHandlingPolicy(DefaultLoadErrorHandlingPolicy(10))
            )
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
        player.addListener(object : Player.Listener {
            override fun onMediaItemTransition(mediaItem: MediaItem?, reason: Int) {
                waitingForNetwork = false
                refreshLike()
            }

            override fun onPlayerError(error: PlaybackException) {
                try { recover(player, clock, error) } catch (e: Exception) { Log.e(TAG, "error recovery failed", e) }
            }
        })
        watchNetwork()
    }

    private val main = Handler(Looper.getMainLooper())

    /** A queue song stopped on a lost connection: start it again when the network is back. */
    private var waitingForNetwork = false

    /** Never stay in the error state: radio goes back to the live spot, a queue skips the song. */
    private fun recover(player: ExoPlayer, clock: RadioClock, error: PlaybackException) {
        if (clock.active) { clock.onPlayerError(error); return }
        val id = player.currentMediaItem?.mediaId
        val code = httpCode(error)
        val network = code == 0 && (error.errorCode == PlaybackException.ERROR_CODE_IO_NETWORK_CONNECTION_FAILED ||
            error.errorCode == PlaybackException.ERROR_CODE_IO_NETWORK_CONNECTION_TIMEOUT)
        if (network) {
            Log.w(TAG, "lost the connection on $id, waiting for the network")
            waitingForNetwork = true
            return
        }
        Log.w(TAG, "could not play $id (${error.errorCodeName}, http $code), skipping to the next song")
        if (player.hasNextMediaItem()) {
            player.seekToNextMediaItem()
            player.prepare()
            player.play()
        } else {
            player.stop()
        }
    }

    private var netCallback: ConnectivityManager.NetworkCallback? = null

    /** Retries the radio and any car list that failed as soon as the phone is online again. */
    private fun watchNetwork() {
        val cm = getSystemService(ConnectivityManager::class.java) ?: return
        val cb = object : ConnectivityManager.NetworkCallback() {
            override fun onAvailable(network: Network) {
                main.post { onNetworkBack() }
            }
        }
        try {
            cm.registerDefaultNetworkCallback(cb)
            netCallback = cb
        } catch (e: Exception) {
            Log.w(TAG, "could not watch the network: ${e.message}")
        }
    }

    private fun onNetworkBack() {
        radio?.onNetworkBack()
        val p = session?.player
        if (waitingForNetwork && p != null) {
            waitingForNetwork = false
            Log.i(TAG, "network is back, resuming")
            p.prepare()
            p.play()
        }
        if (failedLists.isNotEmpty()) refreshFailedLists()
    }

    /** Car lists that showed the no connection row, and the backoff for asking the car to reload them. */
    private val failedLists = java.util.concurrent.ConcurrentHashMap.newKeySet<String>()
    private var listFails = 0
    private val listRetry = Runnable { refreshFailedLists() }

    private fun listFailed(parentId: String) {
        if (parentId.startsWith("search:")) return // a search is asked again by the driver, not reloaded
        failedLists.add(parentId)
        main.post {
            val d = LIST_BACKOFF_MS[minOf(listFails, LIST_BACKOFF_MS.size - 1)]
            listFails++
            main.removeCallbacks(listRetry)
            main.postDelayed(listRetry, d)
        }
    }

    private fun listLoaded(parentId: String) {
        if (failedLists.remove(parentId) && failedLists.isEmpty()) {
            main.post { listFails = 0; main.removeCallbacks(listRetry) }
        }
    }

    /** Asks the car to load the failed lists again (it calls onGetChildren). */
    private fun refreshFailedLists() {
        val s = session ?: return
        for (id in failedLists.toList()) {
            try { s.notifyChildrenChanged(id, 1, null) } catch (e: Exception) { Log.w(TAG, "notify $id failed: ${e.message}") }
        }
    }

    /** Loads a car list, trying again after 2 s once before showing the no connection row. */
    private fun <T> withRetry(parentId: String, load: () -> T): T? {
        for (attempt in 0..1) {
            try {
                val got = load()
                listLoaded(parentId)
                return got
            } catch (e: Exception) {
                Log.w("OnusCar", "list $parentId failed (try ${attempt + 1}): ${e.message}")
                if (attempt == 0) Thread.sleep(2_000)
            }
        }
        listFailed(parentId)
        return null
    }

    override fun onGetSession(controllerInfo: MediaSession.ControllerInfo): MediaLibrarySession? = session

    override fun onTaskRemoved(rootIntent: Intent?) {
        val player = session?.player
        if (player == null || !player.playWhenReady || player.mediaItemCount == 0) {
            stopSelf()
        }
    }

    override fun onDestroy() {
        main.removeCallbacksAndMessages(null)
        netCallback?.let { cb ->
            try { getSystemService(ConnectivityManager::class.java)?.unregisterNetworkCallback(cb) } catch (e: Exception) { Log.w(TAG, "unregister network watch failed: ${e.message}") }
        }
        netCallback = null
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
                val n = withRetry("search:$query") { CarLibrary.songs(ctx, "search", query) }?.size ?: 1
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
            val list = withRetry("search:$query") { CarLibrary.songs(ctx, "search", query) } ?: listOf(CarLibrary.offlineItem())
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
                val signedIn = SessionStore.signedIn(ctx)
                val list: List<MediaItem> = withRetry(parentId) {
                    when {
                        parentId == BrowseTree.NEW -> CarLibrary.songs(ctx, "new", null)
                        parentId == BrowseTree.LIKED -> if (signedIn) CarLibrary.songs(ctx, "liked", null) else listOf(CarLibrary.signInItem())
                        parentId == BrowseTree.PLAYLISTS -> if (signedIn) CarLibrary.playlists(ctx) else listOf(CarLibrary.signInItem())
                        parentId.startsWith(CarLibrary.PL_PREFIX) -> CarLibrary.songs(ctx, "playlist", parentId.removePrefix(CarLibrary.PL_PREFIX))
                        else -> emptyList()
                    }
                } ?: listOf(CarLibrary.offlineItem())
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

private const val TAG = "OnusPlayer"
private val LIST_BACKOFF_MS = longArrayOf(5_000, 15_000, 30_000)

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
