package com.spottventures.onus.player

import android.app.PendingIntent
import android.content.Intent
import android.net.Uri
import android.os.Bundle
import androidx.media3.common.AudioAttributes
import androidx.media3.common.C
import androidx.media3.common.MediaItem
import androidx.media3.common.MediaMetadata
import androidx.media3.exoplayer.DefaultLoadControl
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
import android.os.SystemClock
import android.util.Log
import androidx.media3.common.PlaybackException
import androidx.media3.common.Player
import androidx.media3.exoplayer.source.DefaultMediaSourceFactory
import androidx.media3.exoplayer.upstream.DefaultLoadErrorHandlingPolicy
import java.util.concurrent.Executors
import com.spottventures.onus.MainActivity
import com.spottventures.onus.BuildConfig
import com.spottventures.onus.wake.WakeRules
import androidx.media3.session.MediaConstants

/**
 * Plays ONUS audio in the background as a media playback service.
 * Media3 shows the notification (play, pause, next, previous), the lock screen controls,
 * and handles audio focus. Android Auto connects to this same service to browse and play.
 */
class PlaybackService : MediaLibraryService() {

    private var session: MediaLibrarySession? = null
    private var radio: RadioClock? = null

    /** The raw player, for starting the radio when the car connects. */
    private var exo: ExoPlayer? = null

    private var loud: Loudness? = null
    private var sleep: SleepTimer? = null
    private var blend: Blend? = null
    private val heard = HeardMeter()

    override fun onCreate() {
        super.onCreate()
        BrowseTree.pkg = packageName
        CoverArt.appContext = applicationContext
        val player = ExoPlayer.Builder(this)
            .setAudioAttributes(MEDIA_SOUND, /* handleAudioFocus = */ true)
            .setHandleAudioBecomingNoisy(true)
            // Keeps the CPU and Wi-Fi awake while streaming with the screen off.
            .setWakeMode(C.WAKE_MODE_NETWORK)
            // Starts with one second in hand, and then keeps up to three minutes, so a weak signal on the road is not heard.
            .setLoadControl(DefaultLoadControl.Builder().setBufferDurationsMs(90_000, 180_000, 1_000, 2_000).build())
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

        exo = player
        val volume = Loudness(player)
        loud = volume
        val clock = RadioClock(player, volume)
        radio = clock
        // The channel the listener picked (page, car or voice) and the lineup, shared with the page.
        val appCtx = applicationContext
        clock.channelSource = { RadioChannelStore.selected(appCtx) }
        clock.lineupSource = {
            if (RadioChannelStore.cached() == null) RadioChannelStore.lineup(appCtx)
            else try { work.execute { RadioChannelStore.lineup(appCtx) } } catch (e: java.util.concurrent.RejectedExecutionException) { }
        }
        // The radio hosts: their lines are files from the ONUS site, played in this queue.
        val hosts = HostVoice.get(this)
        clock.voice = hosts
        clock.onHostBreak = { slot -> hosts.onBreak(player, slot, clock) }
        clock.onUpcomingHost = { slot -> hosts.prefetch(slot) }
        // The session sees a guarded player: while the radio plays, no seeking, no skipping.
        val guarded = RadioGuardPlayer(player, { clock.active }, { clock.resumeLive() })
        session = MediaLibrarySession.Builder(this, guarded, LibraryCallback(this, clock))
            .setSessionActivity(openApp)
            .setMediaButtonPreferences(ImmutableList.of(likeButton(false), dislikeButton(false)))
            .build()
        // Pausing through the guarded player makes it the listener's own pause: nothing automatic starts it again.
        val timer = SleepTimer(player, volume) { guarded.pause() }
        sleep = timer
        SleepTimer.running = timer
        val blends = Blend(this, player, volume, MEDIA_SOUND, work) { !clock.active && !player.pauseAtEndOfMediaItems }
        blend = blends
        clock.onStreamSong = { timer.onStreamSong() }
        playbackService = this
        HeardLog.later(this) { it.adopt() }
        player.addListener(object : Player.Listener {
            override fun onMediaItemTransition(mediaItem: MediaItem?, reason: Int) {
                waitingForNetwork = false
                currentSongId = mediaItem?.mediaMetadata?.extras?.getString("song_id")
                currentTitle = mediaItem?.mediaMetadata?.title?.toString()
                refreshLike()
                applyRadioCommands()
                checkStations(null) // moves the "Tuned in" mark to the station now playing
                timer.onSong(reason == Player.MEDIA_ITEM_TRANSITION_REASON_AUTO || blends.moving)
                // The same song from the top is a new listen.
                if (reason == Player.MEDIA_ITEM_TRANSITION_REASON_REPEAT) heard.end(SystemClock.elapsedRealtime())?.let { done -> HeardLog.later(this@PlaybackService) { it.add(done) } }
            }

            override fun onPlaybackStateChanged(playbackState: Int) {
                if (playbackState == Player.STATE_ENDED) timer.onSongEnded()
            }

            override fun onPositionDiscontinuity(oldPosition: Player.PositionInfo, newPosition: Player.PositionInfo, reason: Int) {
                // Someone moved in the song. A jump to another song is told to the timer above, which needs to know the old one.
                if (oldPosition.mediaItemIndex == newPosition.mediaItemIndex) timer.check()
            }

            override fun onEvents(player: Player, events: Player.Events) {
                if (events.containsAny(Player.EVENT_IS_PLAYING_CHANGED, Player.EVENT_MEDIA_ITEM_TRANSITION, Player.EVENT_TIMELINE_CHANGED, Player.EVENT_MEDIA_METADATA_CHANGED)) noteHeard()
            }

            override fun onTimelineChanged(timeline: androidx.media3.common.Timeline, reason: Int) {
                if (reason == Player.TIMELINE_CHANGE_REASON_PLAYLIST_CHANGED) skippedInARow = 0
                applyRadioCommands()
            }

            override fun onMediaMetadataChanged(mediaMetadata: androidx.media3.common.MediaMetadata) {
                // The server stream keeps one item and swaps its title per song: follow it for the heart.
                val id = player.currentMediaItem?.mediaMetadata?.extras?.getString("song_id")
                if (id != currentSongId) {
                    currentSongId = id
                    currentTitle = player.currentMediaItem?.mediaMetadata?.title?.toString()
                    refreshLike()
                }
            }

            override fun onIsPlayingChanged(isPlaying: Boolean) {
                if (isPlaying) skippedInARow = 0
                applyRadioCommands()
            }

            override fun onPlayWhenReadyChanged(playWhenReady: Boolean, reason: Int) {
                // Headphones pulled or another app took audio for good: that is a stop by the user.
                if (!playWhenReady && (reason == Player.PLAY_WHEN_READY_CHANGE_REASON_AUDIO_BECOMING_NOISY ||
                        reason == Player.PLAY_WHEN_READY_CHANGE_REASON_AUDIO_FOCUS_LOSS)) {
                    UserPlay.set(false, "audio became noisy or focus lost")
                }
                if (playWhenReady) timer.onPlay()
                else if (reason == Player.PLAY_WHEN_READY_CHANGE_REASON_END_OF_MEDIA_ITEM) timer.onSongEnded()
                // The radio pauses the player by itself between songs; only the listener's own pause ends a wake-up.
                if (!playWhenReady && !UserPlay.wants) wakeOver()
            }

            override fun onPlayerError(error: PlaybackException) {
                try { recover(player, clock, error) } catch (e: Exception) { Log.e(TAG, "error recovery failed", e) }
            }
        })
        watchNetwork()
        debugService = this
        main.postDelayed(stationWatch, STATION_CHECK_MS)
        Log.i(TAG, "car autoplay setting: default=${if (CAR_AUTOPLAY_DEFAULT) "on" else "off"} now=${if (carAutoplay(this)) "on" else "off"}")
    }

    private val main = Handler(Looper.getMainLooper())

    /** Tells the listening list what sounds now. Does nothing while the list is off. */
    fun noteHeard() {
        val p = exo ?: return
        if (!HeardLog.file(this).on()) { heard.drop(); return }
        val extras = p.currentMediaItem?.mediaMetadata?.extras
        val done = heard.update(
            extras?.getString("song_id")?.takeIf { it.isNotEmpty() },
            extras?.getString(RadioClock.EXTRA_CHANNEL_ID),
            p.isPlaying,
            SystemClock.elapsedRealtime(),
            System.currentTimeMillis()
        )
        val paused = if (p.isPlaying) null else heard.open()
        if (done == null && paused == null) return
        HeardLog.later(this) { list ->
            done?.let { list.add(it) }
            paused?.let { list.hold(it) }
        }
    }

    /** A wake-up song is on: it sounds as an alarm does (alarm volume, also in Do not disturb) and starts quietly. */
    private var waking = false
    private var riseFrom = 0L
    private var hushed = false

    /** WakeService calls this right before it starts the music. */
    fun wakeBegin() {
        val p = exo ?: return
        sleep?.clear()
        waking = true
        riseFrom = 0L
        hushed = false
        // The player only handles audio focus for media sound, so WakeService holds the focus for an alarm.
        p.setAudioAttributes(ALARM_SOUND, /* handleAudioFocus = */ false)
        main.removeCallbacks(rise)
        rise.run()
    }

    /** Quiet during a phone call. The music goes on underneath. */
    fun wakeHush(on: Boolean) {
        if (!waking) return
        hushed = on
        main.removeCallbacks(rise)
        rise.run()
    }

    private val rise: Runnable = object : Runnable {
        override fun run() {
            val p = exo ?: return
            if (!waking || sleep?.on == true) return
            val now = SystemClock.elapsedRealtime()
            if (riseFrom == 0L && p.isPlaying) riseFrom = now
            val since = if (riseFrom == 0L) 0L else now - riseFrom
            loud?.slow = if (hushed) 0f else WakeRules.level(since)
            if (since < WakeRules.RISE_MS) main.postDelayed(this, 250)
        }
    }

    private fun wakeOver() {
        if (!waking) return
        waking = false
        main.removeCallbacks(rise)
        loud?.slow = 1f
        exo?.repeatMode = Player.REPEAT_MODE_OFF
        exo?.setAudioAttributes(MEDIA_SOUND, /* handleAudioFocus = */ true)
    }

    /**
     * Android Auto connected: if nothing is playing, start the radio so the car opens on it,
     * playing. Never runs for the phone app alone (only the car's package or the debug hint).
     * Setting PREF_CAR_AUTOPLAY turns it on or off (default: on in debug test builds, off in release).
     */
    private fun autoStartRadioForCar(from: String) {
        val p = exo ?: return
        val clock = radio ?: return
        val on = carAutoplay(this)
        if (!on) { Log.i(TAG, "car connect: autoplay off ($from)"); return }
        if (p.isPlaying || p.playWhenReady && p.playbackState == Player.STATE_BUFFERING) {
            Log.i(TAG, "car connect: already playing, left alone ($from)")
            return
        }
        if (autoStarting) return
        autoStarting = true
        Log.i(TAG, "car connect: starting radio ($from)")
        val f = clock.load()
        f.addListener({
            autoStarting = false
            try {
                val r = f.get()
                if (p.isPlaying) return@addListener // the driver picked something meanwhile
                p.setMediaItems(r.mediaItems, r.startIndex, r.startPositionMs)
                p.prepare()
                UserPlay.set(true, "car autoplay")
                p.play()
                Log.i(TAG, "car connect: radio started")
            } catch (e: Exception) {
                Log.w(TAG, "car connect: radio did not start: ${e.message}")
            }
        }, { main.post(it) })
    }

    @Volatile private var autoStarting = false

    /** What the Radio tab showed when it was last opened (StationList.signature). Null: never opened. */
    @Volatile private var servedStations: String? = null

    /**
     * A car keeps a list it has loaded until the app says the list changed. So while a car is
     * connected and has opened the Radio tab, look for new or closed channels every few minutes.
     */
    private val stationWatch: Runnable = object : Runnable {
        override fun run() {
            if (servedStations != null && carConnected()) checkStations(STATION_CHECK_MS / 2)
            main.postDelayed(this, STATION_CHECK_MS)
        }
    }

    private fun carConnected(): Boolean =
        session?.connectedControllers?.any { it.packageName == GEARHEAD || isCarScreen(it) || BuildConfig.DEBUG } == true

    /** Our own car screens (CarScreens.kt) browse and play through this service like a car does. */
    private fun isCarScreen(c: MediaSession.ControllerInfo): Boolean =
        c.packageName == packageName && c.connectionHints.getBoolean(CAR_SCREEN_HINT, false)

    /** What Android Auto needs to draw the player for our own car screens. Main thread. */
    fun carToken(): android.media.session.MediaSession.Token? = session?.platformToken

    /**
     * Compares the stations now with the list the car has, and asks the car to load the Radio tab
     * again when they differ. maxAgeMs null: use the lineup already on the phone, no network.
     */
    fun checkStations(maxAgeMs: Long?) {
        val clock = radio ?: return
        val now = clock.nowMs()
        val tuned = clock.active
        try {
            work.execute {
                val lineup = if (maxAgeMs == null) RadioChannelStore.cached() ?: return@execute else RadioChannelStore.lineup(this, maxAgeMs)
                val before = servedStations ?: return@execute
                if (StationList.signature(lineup, now, RadioChannelStore.selected(this), tuned) == before) return@execute
                Log.i(TAG, "car stations changed, asking the car to reload: ${lineup.channels.size}")
                main.post {
                    try { session?.notifyChildrenChanged(BrowseTree.RADIO_TAB, lineup.channels.size, null) } catch (e: Exception) { Log.w(TAG, "station refresh failed: ${e.message}") }
                }
            }
        } catch (e: java.util.concurrent.RejectedExecutionException) {
            // The service is closing.
        }
    }

    /** A queue song stopped on a lost connection: start it again when the network is back. */
    private var waitingForNetwork = false

    /** Songs skipped in a row because they would not play: with repeat all on, a queue of broken files must not go round forever. */
    private var skippedInARow = 0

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
        if (player.hasNextMediaItem() && skippedInARow < player.mediaItemCount) {
            skippedInARow++
            player.seekToNextMediaItem()
            player.prepare()
            if (UserPlay.wants) player.play()
        } else {
            skippedInARow = 0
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
            if (UserPlay.wants) p.play() else Log.i(TAG, "network is back, staying paused (user paused)")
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
        if (debugService === this) debugService = null
        if (playbackService === this) playbackService = null
        if (SleepTimer.running === sleep) SleepTimer.running = null
        blend?.release()
        blend = null
        sleep?.release()
        sleep = null
        heard.end(SystemClock.elapsedRealtime())?.let { done -> HeardLog.later(this) { it.add(done) } }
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

    /** The ONUS song now playing (null for host breaks), kept here so worker threads can read it. */
    @Volatile private var currentSongId: String? = null
    @Volatile private var currentTitle: String? = null

    /** Updates the heart button to match the song now playing. Host breaks get no heart. */
    private fun refreshLike() {
        val s = session ?: return
        val id = s.player.currentMediaItem?.mediaMetadata?.extras?.getString("song_id")
        if (id == null) {
            s.setMediaButtonPreferences(ImmutableList.of())
            return
        }
        if (!CarLibrary.likedLoaded && !CarLibrary.liked.containsKey(id) && SessionStore.signedIn(this)) {
            CarLibrary.likedLoaded = true // one try per service run
            work.execute {
                CarLibrary.loadLiked(this)
                main.post { refreshLike() }
            }
        }
        if (!CarLibrary.dislikeKnown(id) && SessionStore.signedIn(this)) {
            work.execute {
                CarLibrary.loadDislike(this, id)
                main.post { refreshLike() }
            }
        }
        val on = CarLibrary.liked[id] == true
        val down = CarLibrary.disliked[id] == true
        s.setMediaButtonPreferences(ImmutableList.of(likeButton(on), dislikeButton(down)))
    }

    private var radioCommandsOn: Boolean? = null

    /**
     * Radio on: every connected controller (the car, the notification, the lock screen, the app)
     * gets play and pause only, no seek bar, no next or previous. Radio off: normal controls.
     * Repeat left on from a song queue is turned off, however the radio was started.
     */
    private fun applyRadioCommands() {
        val s = session ?: return
        val on = radio?.active == true
        val p = exo
        if (on && p != null && p.repeatMode != Player.REPEAT_MODE_OFF) p.repeatMode = Player.REPEAT_MODE_OFF
        if (radioCommandsOn == on) return
        radioCommandsOn = on
        for (c in s.connectedControllers) {
            try { s.setAvailableCommands(c, sessionCommands(), playerCommands(on)) } catch (e: Exception) { Log.w(TAG, "could not update controls: ${e.message}") }
        }
        Log.i(TAG, if (on) "radio controls: play and pause only" else "library controls: full")
    }

    /** Adds the playing song to a playlist, or makes "Car mix, <Mon D>" with it. Playback is untouched. */
    private fun addToPlaylist(target: String) {
        val songId = currentSongId
        val ctx = this
        work.execute {
            val msg: String = when {
                songId == null -> "Nothing to add right now"
                !SessionStore.signedIn(ctx) -> "Sign in on your phone to use playlists"
                target == CarLibrary.ADD_NEW -> {
                    // A phone media app cannot read whether the car is moving, so this is always allowed.
                    val name = "Car mix, " + java.text.SimpleDateFormat("MMM d", java.util.Locale.US).format(java.util.Date())
                    if (CarLibrary.playlistCreate(ctx, name, songId) != null) "Made $name" else "Could not make a playlist"
                }
                else -> {
                    val id = target.removePrefix(CarLibrary.ADD_PREFIX)
                    val title = CarLibrary.playlistTitles[id] ?: "your playlist"
                    when (CarLibrary.playlistAdd(ctx, id, songId)) {
                        true -> "Added to $title"
                        false -> "Already in $title"
                        null -> "Could not add to $title"
                    }
                }
            }
            Log.i(TAG, "add to playlist: $msg")
            main.post {
                val s = session ?: return@post
                try {
                    s.notifyChildrenChanged(BrowseTree.PLAYLISTS, 1, null)
                    s.notifyChildrenChanged(CarLibrary.ADD_TO, 1, null)
                } catch (e: Exception) { Log.w(TAG, "playlist refresh failed: ${e.message}") }
                // Non-fatal message: Android Auto and the notification show it briefly.
                try { s.sendError(androidx.media3.session.SessionError(androidx.media3.session.SessionError.INFO_CANCELLED, msg)) } catch (e: Exception) { Log.w(TAG, "could not show message: ${e.message}") }
            }
        }
    }

    /**
     * "New playlist, say a name": the car has no keyboard, so tapping that row opens a short
     * naming window (60 s) and remembers the song. The next voice query in that window (the
     * search mic in ONUS, or "Hey Google, play <name> on ONUS") becomes the playlist name instead
     * of a search. Outside the window voice search works as before. Playback is never touched.
     */
    private val naming = NamingWindow()

    private fun armNaming() {
        val songId = currentSongId
        val ctx = this
        work.execute {
            val msg = when {
                songId == null -> "Nothing to add right now"
                !SessionStore.signedIn(ctx) -> "Sign in on your phone to use playlists"
                else -> {
                    naming.arm(songId, currentTitle)
                    "Say the name now: tap search, or say Hey Google, play <name> on ONUS"
                }
            }
            Log.i(TAG, "naming window: $msg")
            main.post { showInfo(msg) }
        }
    }

    /**
     * If a naming window is open, makes the playlist from this voice query and returns the
     * message to show. Returns null when no window is open (the query is a normal search).
     * Runs on the worker thread.
     */
    private fun nameFromVoice(rawQuery: String?): String? {
        val q = rawQuery?.trim().orEmpty()
        if (q.isEmpty()) return null
        naming.recentResult(q)?.let { return it } // the same words again (prepare then play): no second playlist
        val pick = naming.take() ?: return null
        val name = q.take(100)
        val msg = if (!SessionStore.signedIn(this)) "Sign in on your phone to use playlists"
            else if (CarLibrary.playlistCreate(this, name, pick.songId) != null) "Made $name" else "Could not make a playlist"
        naming.remember(q, msg)
        Log.i(TAG, "voice playlist name: $msg")
        main.post {
            val s = session ?: return@post
            try {
                s.notifyChildrenChanged(BrowseTree.PLAYLISTS, 1, null)
                s.notifyChildrenChanged(CarLibrary.ADD_TO, 1, null)
            } catch (e: Exception) { Log.w(TAG, "playlist refresh failed: ${e.message}") }
            showInfo(msg)
        }
        return msg
    }

    /** Non-fatal message: Android Auto and the notification show it briefly. */
    private fun showInfo(msg: String) {
        val s = session ?: return
        try { s.sendError(androidx.media3.session.SessionError(androidx.media3.session.SessionError.INFO_CANCELLED, msg)) } catch (e: Exception) { Log.w(TAG, "could not show message: ${e.message}") }
    }

    /** Add to playlist rows are actions, not songs: handle them and leave the player as it is. */
    private fun handledAddTo(items: List<MediaItem>): Boolean {
        val hit = items.firstOrNull { it.mediaId.startsWith(CarLibrary.ADD_PREFIX) } ?: return false
        if (hit.mediaId == CarLibrary.ADD_VOICE) armNaming() else addToPlaylist(hit.mediaId)
        return true
    }

    /** A voice "play <words> on ONUS" while a naming window is open names the playlist instead. */
    private fun voiceNameFuture(items: List<MediaItem>): ListenableFuture<Unit>? {
        val q = items.singleOrNull()?.requestMetadata?.searchQuery ?: return null
        if (q.isBlank() || !naming.isOpen() && naming.recentResult(q.trim()) == null) return null
        return work.submit<Unit> { nameFromVoice(q); Unit }
    }

    /** What a "play <words> on ONUS" query resolved to. items null means the radio. */
    private class SearchPick(val items: List<MediaItem>?, val info: String?, val chose: String, val channel: String? = null)

    /** A channel the words name: "onus heavy", "heavy", "heavy radio", "the beats channel". Worker thread. */
    private fun channelNamed(q: String): RadioChannel? {
        if (q.isEmpty()) return null
        val lineup = RadioChannelStore.lineup(this)
        if (lineup.channels.size < 2) return null
        var w = q.removePrefix("the ").trim()
        for (tail in listOf(" channel", " station", " radio")) if (w.endsWith(tail)) w = w.removeSuffix(tail).trim()
        return lineup.channels.firstOrNull { c ->
            val n = c.name.lowercase(java.util.Locale.US).trim()
            w == n || w == c.id || w == n.removePrefix("onus ").trim() || "onus $w" == n
        }
    }

    private val radioWords = setOf("", "radio", "onus radio", "the radio", "onus", "the onus radio", "late night radio", "onus late night radio")
    private val likedWords = setOf("liked", "likes", "my likes", "liked songs", "my liked songs", "my liked", "songs i liked", "my favorites", "favorites")

    /** Lowercase, drop "play", "on onus", "playlist" wrappers and end punctuation. */
    private fun cleanQuery(raw: String): String {
        var q = raw.trim().lowercase(java.util.Locale.US).trimEnd('.', '!', '?', ',').trim()
        q = q.removePrefix("play ").trim()
        for (tail in listOf(" on onus radio", " on onus", " from onus", " in onus")) if (q.endsWith(tail)) q = q.removeSuffix(tail).trim()
        return q
    }

    /** Closest playlist title (case-insensitive): exact, then contains, then near spelling. */
    private fun closestPlaylist(q: String, titles: Map<String, String>): String? {
        if (q.isEmpty() || titles.isEmpty()) return null
        val norm = titles.mapValues { it.value.lowercase(java.util.Locale.US).trim() }
        norm.entries.firstOrNull { it.value == q }?.let { return it.key }
        norm.entries.filter { q.length >= 3 && (it.value.contains(q) || q.contains(it.value)) }
            .minByOrNull { kotlin.math.abs(it.value.length - q.length) }?.let { return it.key }
        val best = norm.entries.map { it.key to similarity(q, it.value) }.maxByOrNull { it.second } ?: return null
        return if (best.second >= 0.75) best.first else null
    }

    private fun similarity(a: String, b: String): Double {
        val m = a.length; val n = b.length
        if (m == 0 || n == 0) return 0.0
        var prev = IntArray(n + 1) { it }
        for (i in 1..m) {
            val cur = IntArray(n + 1); cur[0] = i
            for (j in 1..n) cur[j] = minOf(prev[j] + 1, cur[j - 1] + 1, prev[j - 1] + if (a[i - 1] == b[j - 1]) 0 else 1)
            prev = cur
        }
        return 1.0 - prev[n].toDouble() / maxOf(m, n)
    }

    /**
     * Play from search (Hey Google, play <words> on ONUS). Runs on the worker thread.
     * Radio words or nothing: the radio. Liked words: Liked songs. A playlist name: that playlist.
     * Anything else: search results as a queue, best match first. No match: the radio with a note.
     */
    private fun resolveSearch(raw: String): SearchPick {
        val shown = raw.trim().removeSuffix(" on ONUS").removeSuffix(" on onus").trim().take(60)
        val q = cleanQuery(raw)
        val signedIn = SessionStore.signedIn(this)
        val signIn = "Sign in on your phone to use your likes and playlists. Here's the radio"
        if (q in radioWords) return SearchPick(null, null, "radio")
        channelNamed(q)?.let { return SearchPick(null, null, "channel ${it.id}", it.id) }
        if (q in likedWords) {
            if (!signedIn) return SearchPick(null, signIn, "radio (signed out, asked for liked)")
            val liked = try { CarLibrary.songs(this, "liked", null) } catch (e: Exception) { null }
            return when {
                liked == null -> SearchPick(null, "No connection for your likes. Here's the radio", "radio (liked failed)")
                liked.isEmpty() -> SearchPick(null, "No liked songs yet. Here's the radio", "radio (no liked songs)")
                else -> SearchPick(liked, null, "liked songs (${liked.size})")
            }
        }
        val plWord = q.startsWith("playlist ") || q.endsWith(" playlist") || q.startsWith("my playlist ")
        val plQuery = q.removePrefix("my playlist ").removePrefix("playlist ").removeSuffix(" playlist").removePrefix("my ").trim()
        if (signedIn) {
            try { CarLibrary.playlists(this) } catch (e: Exception) { Log.w(TAG, "play from search: playlists failed: ${e.message}") }
            val id = closestPlaylist(plQuery, CarLibrary.playlistTitles) ?: if (plQuery != q) null else closestPlaylist(q, CarLibrary.playlistTitles)
            if (id != null) {
                val title = CarLibrary.playlistTitles[id] ?: "playlist"
                val songs = try { CarLibrary.songs(this, "playlist", id) } catch (e: Exception) { null }
                if (!songs.isNullOrEmpty()) return SearchPick(songs, null, "playlist $title (${songs.size})")
                return SearchPick(null, "$title has nothing to play yet. Here's the radio", "radio (playlist $title empty)")
            }
        } else if (plWord) {
            return SearchPick(null, signIn, "radio (signed out, asked for a playlist)")
        }
        val found = try { CarLibrary.songs(this, "search", q) } catch (e: Exception) { null }
        if (found.isNullOrEmpty()) return SearchPick(null, "Couldn't find $shown, here's the radio", "radio (no match for '$q')")
        return SearchPick(found, null, "search '$q' (${found.size} results, first: ${found[0].mediaMetadata.title})")
    }

    /** The single item a play-from-search request carries: empty mediaId and a searchQuery. */
    private fun searchQueryOf(items: List<MediaItem>): String? {
        val item = items.singleOrNull() ?: return null
        if (item.mediaId.isNotEmpty() && item.mediaId != MediaItem.DEFAULT_MEDIA_ID) return null
        return item.requestMetadata.searchQuery?.toString() ?: ""
    }

    private fun playFromSearch(raw: String): ListenableFuture<MediaSession.MediaItemsWithStartPosition> {
        val r = radio ?: return Futures.immediateFailedFuture(IllegalStateException("no radio"))
        val picked = work.submit<SearchPick> { resolveSearch(raw) }
        return Futures.transformAsync<SearchPick, MediaSession.MediaItemsWithStartPosition>(picked, { p ->
            Log.i(TAG, "play from search: '${raw.trim()}' -> ${p!!.chose}")
            p.info?.let { showInfo(it) }
            p.channel?.let { RadioChannelStore.select(this, it) }
            val items = p.items
            if (items == null) r.load()
            else {
                r.stop()
                Futures.immediateFuture(MediaSession.MediaItemsWithStartPosition(items.map { SongArt.playing(it) }, 0, 0L))
            }
        }, java.util.concurrent.Executor { main.post(it) })
    }

    private inner class LibraryCallback(private val ctx: Context, private val radio: RadioClock) : MediaLibrarySession.Callback {

        override fun onConnect(session: MediaSession, controller: MediaSession.ControllerInfo): MediaSession.ConnectionResult {
            val debugCar = BuildConfig.DEBUG && controller.connectionHints.getBoolean(DEBUG_CAR_HINT, false)
            if (controller.packageName == GEARHEAD || debugCar || isCarScreen(controller)) main.post {
                autoStartRadioForCar(controller.packageName)
                checkStations(0L) // a new drive: read the channel list fresh
            }
            return MediaSession.ConnectionResult.AcceptedResultBuilder(session)
                .setAvailableSessionCommands(sessionCommands())
                .setAvailablePlayerCommands(playerCommands(radio.active))
                .build()
        }

        /**
         * Resume from the car or the system media controls with nothing loaded: the radio is the
         * thing to resume (it is live, so there is no old spot to return to).
         */
        override fun onPlaybackResumption(
            mediaSession: MediaSession,
            controller: MediaSession.ControllerInfo
        ): ListenableFuture<MediaSession.MediaItemsWithStartPosition> {
            Log.i(TAG, "playback resumption from ${controller.packageName}: radio")
            return radio.load()
        }

        /**
         * The heart and the thumbs down in the player: the same like and dislike as the website's
         * vote bar, for the song now playing (signed in only). Pressing a lit one takes the vote back.
         */
        override fun onCustomCommand(
            session: MediaSession,
            controller: MediaSession.ControllerInfo,
            customCommand: SessionCommand,
            args: Bundle
        ): ListenableFuture<SessionResult> {
            val isLike = customCommand.customAction == LIKE.customAction
            val isDislike = customCommand.customAction == DISLIKE.customAction
            if (!isLike && !isDislike) return super.onCustomCommand(session, controller, customCommand, args)
            val id = session.player.currentMediaItem?.mediaMetadata?.extras?.getString("song_id")
                ?: return Futures.immediateFuture(SessionResult(SessionResult.RESULT_ERROR_BAD_VALUE))
            val value = if (isLike) { if (CarLibrary.liked[id] == true) 0 else 1 } else { if (CarLibrary.disliked[id] == true) 0 else -1 }
            val done = work.submit<SessionResult> {
                if (!SessionStore.signedIn(ctx)) return@submit SessionResult(SessionResult.RESULT_ERROR_SESSION_AUTHENTICATION_EXPIRED)
                val now = CarLibrary.vote(ctx, id, value) ?: return@submit SessionResult(SessionResult.RESULT_ERROR_UNKNOWN)
                android.os.Handler(android.os.Looper.getMainLooper()).post { refreshLike() }
                SessionResult(SessionResult.RESULT_SUCCESS, Bundle().apply {
                    putBoolean("liked", now == 1)
                    putBoolean("disliked", now == -1)
                })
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
                if (nameFromVoice(query) != null) {
                    android.os.Handler(android.os.Looper.getMainLooper()).post { session.notifySearchResultChanged(browser, query, 1, params) }
                    return@execute
                }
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
            naming.recentResult(query.trim())?.let { msg ->
                return@submit LibraryResult.ofItemList(ImmutableList.of(CarLibrary.infoItem(msg)), params)
            }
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
            if (handledAddTo(mediaItems)) return Futures.immediateFailedFuture(UnsupportedOperationException("add to playlist handled, player unchanged"))
            if (voiceNameFuture(mediaItems) != null) return Futures.immediateFailedFuture(UnsupportedOperationException("voice playlist name handled, player unchanged"))
            if (mediaItems.size == 1 && mediaItems[0].mediaId == BrowseTree.RADIO) return radio.load()
            // A channel row (the car's Radio tab, or the page): save the pick, then tune in to it.
            BrowseTree.channelOf(mediaItems.singleOrNull()?.mediaId)?.let { id ->
                RadioChannelStore.select(ctx, id)
                return radio.load()
            }
            searchQueryOf(mediaItems)?.let { return playFromSearch(it) }
            radio.stop()
            // A song tapped in one of the car's lists: the rest of that list plays after it.
            val tapped = mediaItems.singleOrNull()?.takeIf { it.localConfiguration == null && it.requestMetadata.mediaUri == null }?.mediaId
            if (tapped != null && CarLibrary.listOf(tapped) != null) {
                val at = if (startPositionMs == C.TIME_UNSET) 0L else startPositionMs
                CarLibrary.listWith(tapped)?.let { (list, i) ->
                    return Futures.immediateFuture(MediaSession.MediaItemsWithStartPosition(list, i, at))
                }
                if (CarLibrary.known[tapped] == null) return work.submit<MediaSession.MediaItemsWithStartPosition> {
                    val (list, i) = CarLibrary.readListWith(ctx, tapped) ?: throw UnsupportedOperationException("that song is not in its list any more")
                    MediaSession.MediaItemsWithStartPosition(list, i, at)
                }
            }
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
                        .setExtras(Bundle().apply {
                            putBoolean("android.media.browse.SEARCH_SUPPORTED", true)
                            putBoolean("android.media.browse.CONTENT_STYLE_SUPPORTED", true)
                            putInt(MediaConstants.EXTRAS_KEY_CONTENT_STYLE_BROWSABLE, MediaConstants.EXTRAS_VALUE_CONTENT_STYLE_GRID_ITEM)
                            putInt(MediaConstants.EXTRAS_KEY_CONTENT_STYLE_PLAYABLE, MediaConstants.EXTRAS_VALUE_CONTENT_STYLE_LIST_ITEM)
                        })
                        .build()
                )
            )

        override fun onGetItem(
            session: MediaLibrarySession,
            browser: MediaSession.ControllerInfo,
            mediaId: String
        ): ListenableFuture<LibraryResult<MediaItem>> {
            val item = BrowseTree.find(mediaId) ?: BrowseTree.channelOf(mediaId)?.let { id ->
                val lineup = RadioChannelStore.cached() ?: RadioLineupJson.single()
                lineup.channel(id)?.let { BrowseTree.channelRow(it, lineup, radio.nowMs(), RadioChannelStore.selected(ctx), radio.active) }
            }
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
            if (parentId == BrowseTree.RADIO_TAB) {
                val tuned = radio.active
                val now = radio.nowMs()
                // One tile per channel (radio_lineup, at most a minute old, offline copy, else one station).
                return work.submit<LibraryResult<ImmutableList<MediaItem>>> {
                    val lineup = RadioChannelStore.lineup(ctx, 60_000L)
                    val selected = RadioChannelStore.selected(ctx)
                    servedStations = StationList.signature(lineup, now, selected, tuned)
                    val rows = BrowseTree.radioTab(lineup, now, selected, tuned)
                    Log.i(TAG, "car stations sent: ${rows.size}")
                    LibraryResult.ofItemList(ImmutableList.copyOf(rows), params)
                }
            }
            return work.submit<LibraryResult<ImmutableList<MediaItem>>> {
                val signedIn = SessionStore.signedIn(ctx)
                val list: List<MediaItem> = withRetry(parentId) {
                    when {
                        parentId == BrowseTree.NEW -> CarLibrary.songs(ctx, "new", null)
                        parentId == BrowseTree.LIKED -> if (signedIn) CarLibrary.songs(ctx, "liked", null) else listOf(CarLibrary.signInItem())
                        parentId == BrowseTree.PLAYLISTS -> if (!signedIn) listOf(CarLibrary.signInItem()) else {
                            val lists = CarLibrary.playlists(ctx)
                            val top = ArrayList<MediaItem>()
                            top.add(BrowseTree.likedSongs())
                            val playing = currentSongId
                            if (playing != null) top.add(CarLibrary.folderItem(CarLibrary.ADD_TO, "Add this song to a playlist", currentTitle, MediaMetadata.MEDIA_TYPE_FOLDER_PLAYLISTS))
                            top + lists
                        }
                        parentId == CarLibrary.ADD_TO -> if (!signedIn) listOf(CarLibrary.signInItem()) else {
                            CarLibrary.playlists(ctx) // refreshes the titles
                            val name = "Car mix, " + java.text.SimpleDateFormat("MMM d", java.util.Locale.US).format(java.util.Date())
                            listOf(
                                CarLibrary.action(CarLibrary.ADD_NEW, "New playlist", name),
                                CarLibrary.action(CarLibrary.ADD_VOICE, "New playlist, say a name", "Tap, then say the name")
                            ) +
                                CarLibrary.playlistTitles.entries.sortedBy { it.value.lowercase() }.map { CarLibrary.action(CarLibrary.ADD_PREFIX + it.key, it.value) }
                        }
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
            if (handledAddTo(mediaItems)) return Futures.immediateFailedFuture(UnsupportedOperationException("add to playlist handled, player unchanged"))
            if (voiceNameFuture(mediaItems) != null) return Futures.immediateFailedFuture(UnsupportedOperationException("voice playlist name handled, player unchanged"))
            searchQueryOf(mediaItems)?.let { q ->
                // Adding (not replacing) from a search: queue the songs it finds; radio words add nothing.
                return Futures.transform<SearchPick, MutableList<MediaItem>>(work.submit<SearchPick> { resolveSearch(q) }, { p ->
                    Log.i(TAG, "add from search: '${q.trim()}' -> ${p!!.chose}")
                    p.info?.let { msg -> main.post { showInfo(msg) } }
                    (p.items ?: emptyList()).map { SongArt.playing(it) }.toMutableList()
                }, MoreExecutors.directExecutor())
            }
            val resolved = mediaItems.map { item ->
                val uri: Uri? = item.requestMetadata.mediaUri
                when {
                    item.localConfiguration != null -> item
                    uri != null -> item.buildUpon().setUri(uri).build()
                    else -> CarLibrary.known[item.mediaId]?.let { SongArt.playing(it) } ?: item
                }
            }.toMutableList()
            return Futures.immediateFuture(resolved)
        }
    }
}

private const val TAG = "OnusPlayer"

/** The running service (main thread only), for what a media controller can't ask for: wake-up songs and the listening list. */
var playbackService: PlaybackService? = null

private val MEDIA_SOUND: AudioAttributes = AudioAttributes.Builder().setUsage(C.USAGE_MEDIA).setContentType(C.AUDIO_CONTENT_TYPE_MUSIC).build()
private val ALARM_SOUND: AudioAttributes = AudioAttributes.Builder().setUsage(C.USAGE_ALARM).setContentType(C.AUDIO_CONTENT_TYPE_MUSIC).build()

/** How often a connected car's station list is compared with the server. */
private const val STATION_CHECK_MS = 3 * 60_000L
/** The running service, for the debug hooks only. */
@Volatile internal var debugService: PlaybackService? = null
/** Android Auto's own package: its media browser connects with this name. */
private const val GEARHEAD = "com.google.android.projection.gearhead"
/** Debug builds only: a MediaController with this connection hint is treated as the car. */
const val DEBUG_CAR_HINT = "onus.debug_car"
/** Setting: start the radio when Android Auto connects and nothing is playing. */
const val PREF_CAR_AUTOPLAY = "car_autoplay"
const val CAR_PREFS = "onus_car"
/** Default when the owner never touched the switch: on for debug test builds, off for the Play Store build. */
val CAR_AUTOPLAY_DEFAULT: Boolean = BuildConfig.DEBUG

fun carAutoplay(ctx: Context): Boolean =
    ctx.getSharedPreferences(CAR_PREFS, Context.MODE_PRIVATE).getBoolean(PREF_CAR_AUTOPLAY, CAR_AUTOPLAY_DEFAULT)

fun setCarAutoplay(ctx: Context, on: Boolean) {
    ctx.getSharedPreferences(CAR_PREFS, Context.MODE_PRIVATE).edit().putBoolean(PREF_CAR_AUTOPLAY, on).apply()
}
private val LIST_BACKOFF_MS = longArrayOf(5_000, 15_000, 30_000)

private val LIKE = SessionCommand("onus.LIKE", Bundle.EMPTY)
private val DISLIKE = SessionCommand("onus.DISLIKE", Bundle.EMPTY)

private fun sessionCommands() = MediaSession.ConnectionResult.DEFAULT_SESSION_AND_LIBRARY_COMMANDS.buildUpon().add(LIKE).add(DISLIKE).build()

/** Seek, skip and scrub commands, all removed while the radio plays (it is live, like a real station). */
val RADIO_BLOCKED = intArrayOf(
    Player.COMMAND_SEEK_IN_CURRENT_MEDIA_ITEM,
    Player.COMMAND_SEEK_TO_PREVIOUS_MEDIA_ITEM,
    Player.COMMAND_SEEK_TO_PREVIOUS,
    Player.COMMAND_SEEK_TO_NEXT_MEDIA_ITEM,
    Player.COMMAND_SEEK_TO_NEXT,
    Player.COMMAND_SEEK_TO_MEDIA_ITEM,
    Player.COMMAND_SEEK_TO_DEFAULT_POSITION,
    Player.COMMAND_SEEK_BACK,
    Player.COMMAND_SEEK_FORWARD
)

private fun playerCommands(radioOn: Boolean): Player.Commands =
    if (!radioOn) MediaSession.ConnectionResult.DEFAULT_PLAYER_COMMANDS
    else MediaSession.ConnectionResult.DEFAULT_PLAYER_COMMANDS.buildUpon().removeAll(*RADIO_BLOCKED).build()

/**
 * What the session (car, notification, lock screen, app) sees. While the radio plays it hides
 * every seek and skip command and ignores them if one still arrives, and Play after a pause goes
 * back to the live spot. The radio clock itself drives the real player underneath.
 */
class RadioGuardPlayer(
    player: Player,
    private val radioOn: () -> Boolean,
    private val resumeLive: () -> Unit
) : androidx.media3.common.ForwardingPlayer(player) {

    override fun getAvailableCommands(): Player.Commands =
        if (radioOn()) super.getAvailableCommands().buildUpon().removeAll(*RADIO_BLOCKED).build() else super.getAvailableCommands()

    override fun isCommandAvailable(command: Int): Boolean =
        if (radioOn() && RADIO_BLOCKED.contains(command)) false else super.isCommandAvailable(command)

    override fun play() {
        UserPlay.set(true, "play")
        val resume = radioOn() && !playWhenReady
        super.play()
        if (resume) resumeLive()
    }

    override fun pause() {
        UserPlay.set(false, "pause")
        super.pause()
    }

    override fun setPlayWhenReady(playWhenReady: Boolean) {
        if (playWhenReady) play() else pause()
    }

    override fun stop() {
        UserPlay.set(false, "stop")
        super.stop()
    }

    /** The radio moves on by its schedule: repeat can only be turned off while it plays. */
    override fun setRepeatMode(repeatMode: Int) { if (!radioOn() || repeatMode == Player.REPEAT_MODE_OFF) super.setRepeatMode(repeatMode) }

    override fun seekTo(positionMs: Long) { if (!radioOn()) super.seekTo(positionMs) }
    override fun seekTo(mediaItemIndex: Int, positionMs: Long) { if (!radioOn()) super.seekTo(mediaItemIndex, positionMs) }
    override fun seekToDefaultPosition() { if (!radioOn()) super.seekToDefaultPosition() }
    override fun seekToDefaultPosition(mediaItemIndex: Int) { if (!radioOn()) super.seekToDefaultPosition(mediaItemIndex) }
    override fun seekToNext() { if (!radioOn()) super.seekToNext() }
    override fun seekToPrevious() { if (!radioOn()) super.seekToPrevious() }
    override fun seekToNextMediaItem() { if (!radioOn()) super.seekToNextMediaItem() }
    override fun seekToPreviousMediaItem() { if (!radioOn()) super.seekToPreviousMediaItem() }
    override fun seekForward() { if (!radioOn()) super.seekForward() }
    override fun seekBack() { if (!radioOn()) super.seekBack() }
}

private fun likeButton(on: Boolean): CommandButton =
    CommandButton.Builder(if (on) CommandButton.ICON_HEART_FILLED else CommandButton.ICON_HEART_UNFILLED)
        .setDisplayName(if (on) "Unlike" else "Like")
        .setSessionCommand(LIKE)
        .build()

private fun dislikeButton(on: Boolean): CommandButton =
    CommandButton.Builder(if (on) CommandButton.ICON_THUMB_DOWN_FILLED else CommandButton.ICON_THUMB_DOWN_UNFILLED)
        .setDisplayName(if (on) "Take back dislike" else "Dislike")
        .setSessionCommand(DISLIKE)
        .build()

/**
 * The tree Android Auto sees. Android Auto turns browsable root children into tabs (up to 4),
 * so the root is exactly three folders, in this order: Radio, New, Playlists. The Radio tab
 * opens on one playable tile per channel ("ONUS Radio, live" first), each starting that channel.
 * Tiles, not rows: a car screen fits about four rows, and drivers should see every station.
 */
object BrowseTree {
    const val ROOT = "root"
    /** The Radio tab (a folder). */
    const val RADIO_TAB = "radio_tab"
    /** The playable station row inside the Radio tab. Also what the app and play-from-search use. */
    const val RADIO = "radio"
    const val LIKED = "liked"
    const val PLAYLISTS = "playlists"
    const val NEW = "new"

    /** Set from the service, so debug and release builds point at their own resources. */
    @Volatile var pkg: String = "com.spottventures.onus"

    /** A drawable in this app as a URI Android Auto and the session bitmap loader can open. */
    fun art(name: String): Uri = Uri.parse("android.resource://$pkg/drawable/$name")

    fun root(): MediaItem = folder(ROOT, "ONUS", null, Bundle())

    private val top: List<MediaItem>
        get() = listOf(
            folder(RADIO_TAB, "Radio", "ic_tab_radio", style(browsable = MediaConstants.EXTRAS_VALUE_CONTENT_STYLE_GRID_ITEM, playable = MediaConstants.EXTRAS_VALUE_CONTENT_STYLE_GRID_ITEM)),
            folder(NEW, "New", "ic_tab_new", style(browsable = MediaConstants.EXTRAS_VALUE_CONTENT_STYLE_GRID_ITEM, playable = MediaConstants.EXTRAS_VALUE_CONTENT_STYLE_GRID_ITEM)),
            folder(PLAYLISTS, "Playlists", "ic_tab_playlists", style(browsable = MediaConstants.EXTRAS_VALUE_CONTENT_STYLE_GRID_ITEM, playable = MediaConstants.EXTRAS_VALUE_CONTENT_STYLE_LIST_ITEM))
        )

    fun children(parentId: String): ImmutableList<MediaItem> =
        if (parentId == ROOT) ImmutableList.copyOf(top) else ImmutableList.of()

    /** Rows that tune in to one channel: "channel:<id>". */
    const val CHANNEL_PREFIX = ChannelRows.PREFIX

    /** The channel id of a "channel:<id>" row, or null. */
    fun channelOf(mediaId: String?): String? = ChannelRows.channelOf(mediaId)

    /**
     * One playable tile per channel, with its own picture (StationTile). The live channel reads
     * "ONUS Radio, live"; the subtitle says
     * what is on ("Late Night until 6 AM"), else the channel's tagline or genres.
     */
    fun channelRow(c: RadioChannel, lineup: RadioLineup, nowMs: Long, selected: String, tunedIn: Boolean): MediaItem {
        val block = lineup.blockAt(c.id, nowMs)
        val zone = java.time.ZoneId.systemDefault()
        val what = block?.let { RadioBlocks.untilLabel(it, zone) }
            ?: c.tagline
            ?: c.genres.take(3).joinToString(", ").ifEmpty { "Every song on the radio" }
        val subtitle = if (tunedIn && c.id == selected) "Tuned in \u00b7 $what" else what
        val extras = Bundle().apply {
            putString(RadioClock.EXTRA_CHANNEL_ID, c.id)
            block?.let { putString(RadioClock.EXTRA_BLOCK_NAME, it.name) }
        }
        return MediaItem.Builder()
            .setMediaId(CHANNEL_PREFIX + c.id)
            .setMediaMetadata(
                MediaMetadata.Builder()
                    .setTitle(StationList.title(c))
                    .setSubtitle(subtitle)
                    .setStation(c.name)
                    .setIsBrowsable(false)
                    .setIsPlayable(true)
                    .setArtworkUri(StationTile.uri(c))
                    .setMediaType(MediaMetadata.MEDIA_TYPE_RADIO_STATION)
                    .setExtras(extras)
                    .build()
            )
            .build()
    }

    /** The Radio tab: every channel the server has open, the live one first. Nothing is left out or capped. */
    fun radioTab(lineup: RadioLineup, nowMs: Long, selected: String, tunedIn: Boolean): List<MediaItem> =
        StationList.ordered(lineup).map { channelRow(it, lineup, nowMs, selected, tunedIn) }.ifEmpty { listOf(station()) }

    fun find(id: String): MediaItem? = when (id) {
        ROOT -> root()
        LIKED -> likedSongs()
        RADIO -> station()
        else -> top.firstOrNull { it.mediaId == id }
    }

    /** Always the first row of Playlists: the songs the user hearted. */
    fun likedSongs(): MediaItem =
        MediaItem.Builder()
            .setMediaId(LIKED)
            .setMediaMetadata(
                MediaMetadata.Builder()
                    .setTitle("Liked songs")
                    .setIsBrowsable(true)
                    .setIsPlayable(false)
                    .setArtworkUri(art("tile_liked"))
                    .setMediaType(MediaMetadata.MEDIA_TYPE_PLAYLIST)
                    .setExtras(style(browsable = MediaConstants.EXTRAS_VALUE_CONTENT_STYLE_LIST_ITEM, playable = MediaConstants.EXTRAS_VALUE_CONTENT_STYLE_LIST_ITEM))
                    .build()
            )
            .build()

    /** Tunes in to the selected channel (the one the listener last picked) where everyone else is. */
    fun station(): MediaItem =
        MediaItem.Builder()
            .setMediaId(RADIO)
            .setMediaMetadata(
                MediaMetadata.Builder()
                    .setTitle("ONUS Radio, live")
                    .setSubtitle("In step with everyone listening")
                    .setIsBrowsable(false)
                    .setIsPlayable(true)
                    .setArtworkUri(art("tile_radio"))
                    .setMediaType(MediaMetadata.MEDIA_TYPE_RADIO_STATION)
                    .build()
            )
            .build()

    private fun style(browsable: Int, playable: Int): Bundle = Bundle().apply {
        putInt(MediaConstants.EXTRAS_KEY_CONTENT_STYLE_BROWSABLE, browsable)
        putInt(MediaConstants.EXTRAS_KEY_CONTENT_STYLE_PLAYABLE, playable)
    }

    private fun folder(id: String, title: String, icon: String?, extras: Bundle): MediaItem {
        val meta = MediaMetadata.Builder()
            .setTitle(title)
            .setIsBrowsable(true)
            .setIsPlayable(false)
            .setMediaType(MediaMetadata.MEDIA_TYPE_FOLDER_MIXED)
            .setExtras(extras)
        if (icon != null) meta.setArtworkUri(art(icon))
        return MediaItem.Builder().setMediaId(id).setMediaMetadata(meta.build()).build()
    }
}

/** The 60 second naming window for "New playlist, say a name". Thread safe. */
class NamingWindow(private val openMs: Long = 60_000, private val dedupeMs: Long = 15_000) {
    data class Pick(val songId: String, val title: String?)

    private var pick: Pick? = null
    private var until = 0L
    private var lastQuery: String? = null
    private var lastMsg: String? = null
    private var lastAt = 0L

    @Synchronized fun arm(songId: String, title: String?) { pick = Pick(songId, title); until = System.currentTimeMillis() + openMs }
    @Synchronized fun isOpen(): Boolean = pick != null && System.currentTimeMillis() < until
    /** Closes the window and hands back the remembered song, or null if the window is shut. */
    @Synchronized fun take(): Pick? { val p = if (isOpen()) pick else null; pick = null; until = 0; return p }
    @Synchronized fun remember(query: String, msg: String) { lastQuery = query.lowercase(); lastMsg = msg; lastAt = System.currentTimeMillis() }
    /** The message for the same words said again just now (Assistant can send prepare and then play). */
    @Synchronized fun recentResult(query: String): String? =
        if (lastQuery == query.lowercase() && System.currentTimeMillis() - lastAt < dedupeMs) lastMsg else null
}
