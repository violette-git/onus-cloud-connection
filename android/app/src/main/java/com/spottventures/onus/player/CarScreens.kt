package com.spottventures.onus.player

import android.annotation.SuppressLint
import android.content.ComponentName
import android.content.ContentResolver
import android.content.Intent
import android.net.Uri
import android.os.Bundle
import android.support.v4.media.session.MediaSessionCompat
import android.util.Log
import androidx.car.app.CarAppService
import androidx.car.app.CarContext
import androidx.car.app.CarToast
import androidx.car.app.Screen
import androidx.car.app.ScreenManager
import androidx.car.app.Session
import androidx.car.app.SessionInfo
import androidx.car.app.media.MediaPlaybackManager
import androidx.car.app.media.model.MediaPlaybackTemplate
import androidx.car.app.model.Action
import androidx.car.app.model.CarColor
import androidx.car.app.model.CarIcon
import androidx.car.app.model.GridItem
import androidx.car.app.model.GridSection
import androidx.car.app.model.Header
import androidx.car.app.model.Row
import androidx.car.app.model.RowSection
import androidx.car.app.model.SectionedItemTemplate
import androidx.car.app.model.Tab
import androidx.car.app.model.TabContents
import androidx.car.app.model.TabTemplate
import androidx.car.app.model.Template
import androidx.car.app.validation.HostValidator
import androidx.core.graphics.drawable.IconCompat
import androidx.lifecycle.DefaultLifecycleObserver
import androidx.lifecycle.LifecycleOwner
import androidx.media3.common.MediaItem
import androidx.media3.common.Player
import androidx.media3.session.MediaBrowser
import androidx.media3.session.MediaController
import androidx.media3.session.MediaLibraryService
import androidx.media3.session.SessionError
import androidx.media3.session.SessionToken
import com.google.common.util.concurrent.ListenableFuture
import com.spottventures.onus.R

/**
 * ONUS on the car screen with Google's templates for music apps, to see whether Android Auto gives such an app
 * more of a wide display than a plain media app gets. Google decides that, nothing in here can set a size.
 *
 * Everything shown comes from the same PlaybackService a plain media app's car screen uses (BrowseTree, CarLibrary),
 * and Android Auto still draws the player itself from the media session. Google shows such an app in a real car only
 * when it was installed from Google Play, and takes it on the internal and closed tests only, not in production.
 */
class CarScreensService : CarAppService() {
    @SuppressLint("PrivateResource")
    override fun createHostValidator(): HostValidator =
        HostValidator.Builder(applicationContext).addAllowedHosts(androidx.car.app.R.array.hosts_allowlist_sample).build()

    override fun onCreateSession(sessionInfo: SessionInfo): Session = CarScreensSession()
}

/** The connection hint our own car screens use, so the service treats them as the car. */
const val CAR_SCREEN_HINT = "onus.car_screen"
private const val SHOW_PLAYER = "androidx.car.app.media.action.SHOW_MEDIA_PLAYBACK"
private const val TAG = "OnusCarScreens"

class CarScreensSession : Session(), DefaultLifecycleObserver {
    private var connecting: ListenableFuture<MediaBrowser>? = null
    private var root: TabsScreen? = null

    init { lifecycle.addObserver(this) }

    override fun onCreateScreen(intent: Intent): Screen = TabsScreen(carContext).also { root = it }

    override fun onCreate(owner: LifecycleOwner) {
        val token = SessionToken(carContext, ComponentName(carContext, PlaybackService::class.java))
        val future = MediaBrowser.Builder(carContext, token)
            .setConnectionHints(Bundle().apply { putBoolean(CAR_SCREEN_HINT, true) })
            .setListener(object : MediaBrowser.Listener {
                override fun onChildrenChanged(browser: MediaBrowser, parentId: String, itemCount: Int, params: MediaLibraryService.LibraryParams?) {
                    root?.reload(parentId)
                    for (page in pages()) page.reload(parentId)
                }
                override fun onError(controller: MediaController, sessionError: SessionError) = toast(sessionError.message)
            })
            .buildAsync()
        connecting = future
        future.addListener({
            val browser = try { future.get() } catch (e: Exception) {
                Log.w(TAG, "no connection to the player: ${e.message}")
                return@addListener
            }
            // Same process, so the service is there as soon as the browser is connected.
            playbackService?.carToken()?.let {
                try {
                    carContext.getCarService(MediaPlaybackManager::class.java).registerMediaPlaybackToken(MediaSessionCompat.Token.fromToken(it))
                } catch (e: Exception) { Log.w(TAG, "the car did not take the player: ${e.message}") }
            }
            root?.connected(browser)
            if (browser.isPlaying) showPlayer()
        }, carContext.mainExecutor)
    }

    override fun onNewIntent(intent: Intent) { if (intent.action == SHOW_PLAYER) showPlayer() }

    override fun onDestroy(owner: LifecycleOwner) {
        connecting?.let { MediaBrowser.releaseFuture(it) }
        connecting = null
    }

    private fun pages(): List<ListScreen> =
        carContext.getCarService(ScreenManager::class.java).screenStack.filterIsInstance<ListScreen>()

    private fun showPlayer() { root?.let { r -> r.browser?.let { openPlayer(carContext, it) } } }

    private fun toast(message: String) {
        try { CarToast.makeText(carContext, message, CarToast.LENGTH_LONG).show() } catch (e: Exception) { Log.w(TAG, "no message shown: ${e.message}") }
    }
}

private fun openPlayer(ctx: CarContext, browser: MediaBrowser) {
    val screens = ctx.getCarService(ScreenManager::class.java)
    if (screens.top !is PlayerScreen) screens.push(PlayerScreen(ctx, browser))
}

/** A folder opens as a page, a song or station plays, an "add to playlist" row acts, a message does nothing. */
private fun tap(ctx: CarContext, browser: MediaBrowser, item: MediaItem) {
    val meta = item.mediaMetadata
    when {
        meta.isBrowsable == true -> ctx.getCarService(ScreenManager::class.java).push(ListScreen(ctx, browser, item.mediaId, meta.title ?: "ONUS"))
        meta.isPlayable != true -> return
        else -> {
            // Only the id, as a car sends it: the service then plays the rest of that list too.
            browser.setMediaItem(MediaItem.Builder().setMediaId(item.mediaId).build())
            if (item.mediaId.startsWith(CarLibrary.ADD_PREFIX)) return
            browser.prepare()
            browser.play()
            openPlayer(ctx, browser)
        }
    }
}

/** Reads one folder of the service's tree. */
private fun children(ctx: CarContext, browser: MediaBrowser, parentId: String, done: (List<MediaItem>) -> Unit) {
    val f = browser.getChildren(parentId, 0, 100, null)
    f.addListener({
        done(try { f.get().value } catch (e: Exception) { null } ?: listOf(CarLibrary.offlineItem()))
    }, ctx.mainExecutor)
}

/** Radio, New and Playlists, as tabs. */
class TabsScreen(ctx: CarContext) : Screen(ctx) {
    var browser: MediaBrowser? = null
        private set
    private var active = BrowseTree.RADIO_TAB
    private val lists = HashMap<String, List<MediaItem>>()

    fun connected(b: MediaBrowser) {
        browser = b
        for (id in listOf(BrowseTree.RADIO_TAB, BrowseTree.PLAYLISTS)) b.subscribe(id, null)
        load(active)
    }

    fun reload(parentId: String) { if (parentId == active) load(parentId) }

    private fun load(id: String) {
        val b = browser ?: return
        children(carContext, b, id) { lists[id] = it; invalidate() }
    }

    override fun onGetTemplate(): Template = CarTemplates.tabs(carContext, active, lists[active], { item -> browser?.let { tap(carContext, it, item) } }, { browser?.let { openPlayer(carContext, it) } }) { id ->
        active = id
        invalidate()
        load(id)
    }
}

/** One folder: Liked songs, a playlist, or the playlists a song can go on. */
class ListScreen(ctx: CarContext, private val browser: MediaBrowser, private val parentId: String, private val title: CharSequence) : Screen(ctx) {
    private var items: List<MediaItem>? = null

    init { load() }

    fun reload(id: String) { if (id == parentId) load() }

    private fun load() = children(carContext, browser, parentId) { items = it; invalidate() }

    override fun onGetTemplate(): Template =
        CarTemplates.list(carContext, title, items, { tap(carContext, browser, it) }) { openPlayer(carContext, browser) }
}

/** Android Auto draws the player from the media session: cover, title, time bar, play, next, heart and thumbs down. */
class PlayerScreen(ctx: CarContext, private val browser: MediaBrowser) : Screen(ctx) {
    private val watch = object : Player.Listener {
        override fun onAvailableCommandsChanged(availableCommands: Player.Commands) = invalidate()
    }

    init {
        browser.addListener(watch)
        lifecycle.addObserver(object : DefaultLifecycleObserver {
            override fun onDestroy(owner: LifecycleOwner) { browser.removeListener(watch) }
        })
    }

    override fun onGetTemplate(): Template {
        // The radio is live: there is no queue to jump around in.
        val queue = browser.isCommandAvailable(Player.COMMAND_SEEK_TO_MEDIA_ITEM) && browser.mediaItemCount > 1
        return CarTemplates.player(carContext, if (queue) ({ screenManager.push(QueueScreen(carContext, browser)) }) else null)
    }
}

/** What plays next. Tapping a song goes to it. */
class QueueScreen(ctx: CarContext, private val browser: MediaBrowser) : Screen(ctx) {
    override fun onGetTemplate(): Template {
        val from = browser.currentMediaItemIndex.coerceAtLeast(0)
        val to = minOf(browser.mediaItemCount, from + 100)
        val rows = (from until to).map { browser.getMediaItemAt(it) }
        return CarTemplates.queue(carContext, rows) { at ->
            browser.seekToDefaultPosition(from + at)
            browser.play()
            screenManager.pop()
        }
    }
}

/** The templates themselves, apart from the player, so a plain test can build every one of them. */
object CarTemplates {
    private val TABS = listOf(
        Triple(BrowseTree.RADIO_TAB, "Radio", R.drawable.ic_tab_radio),
        Triple(BrowseTree.NEW, "New", R.drawable.ic_tab_new),
        Triple(BrowseTree.PLAYLISTS, "Playlists", R.drawable.ic_tab_playlists)
    )

    fun tabs(
        ctx: CarContext, active: String, items: List<MediaItem>?,
        onTap: (MediaItem) -> Unit, onPlayer: () -> Unit, onTab: (String) -> Unit
    ): Template {
        val b = TabTemplate.Builder(object : TabTemplate.TabCallback {
            override fun onTabSelected(tabContentId: String) = onTab(tabContentId)
        }).setHeaderAction(Action.APP_ICON)
        for ((id, title, icon) in TABS) b.addTab(Tab.Builder().setContentId(id).setTitle(title).setIcon(res(ctx, icon)).build())
        val content = body(ctx, items, active != BrowseTree.PLAYLISTS, onTap, onPlayer).build()
        return b.setActiveTabContentId(active).setTabContents(TabContents.Builder(content).build()).build()
    }

    fun list(ctx: CarContext, title: CharSequence, items: List<MediaItem>?, onTap: (MediaItem) -> Unit, onPlayer: () -> Unit): Template =
        body(ctx, items, false, onTap, onPlayer).setHeader(back(title).build()).build()

    fun player(ctx: CarContext, onQueue: (() -> Unit)?): Template {
        val header = back("ONUS")
        if (onQueue != null) header.addEndHeaderAction(
            Action.Builder().setTitle("Queue").setIcon(res(ctx, R.drawable.ic_tab_playlists)).setOnClickListener { onQueue() }.build()
        )
        return MediaPlaybackTemplate.Builder().setHeader(header.build()).build()
    }

    fun queue(ctx: CarContext, items: List<MediaItem>, onTap: (Int) -> Unit): Template {
        val section = RowSection.Builder().setNoItemsMessage("Nothing is queued")
        items.forEachIndexed { i, item -> section.addItem(row(ctx, item) { onTap(i) }) }
        return SectionedItemTemplate.Builder().addSection(section.build()).setHeader(back("Queue").build()).build()
    }

    private fun back(title: CharSequence) = Header.Builder().setStartHeaderAction(Action.BACK).setTitle(title)

    private fun body(ctx: CarContext, items: List<MediaItem>?, tiles: Boolean, onTap: (MediaItem) -> Unit, onPlayer: () -> Unit): SectionedItemTemplate.Builder {
        val b = SectionedItemTemplate.Builder()
        if (items == null) return b.setLoading(true)
        // Folders and stations are tiles. Songs in a list, and messages, are rows.
        val messages = items.all { it.mediaMetadata.isBrowsable != true && it.mediaMetadata.isPlayable != true }
        if (!messages && (tiles || items.all { it.mediaMetadata.isBrowsable == true })) {
            val section = GridSection.Builder().setItemSize(GridSection.ITEM_SIZE_LARGE)
            for (item in items) section.addItem(tile(ctx, item) { onTap(item) })
            b.addSection(section.build())
        } else {
            val section = RowSection.Builder().setNoItemsMessage("Nothing here yet")
            for (item in items) section.addItem(row(ctx, item, if (messages) null else ({ onTap(item) })))
            b.addSection(section.build())
        }
        return b.addAction(
            Action.Builder().setIcon(res(ctx, R.drawable.ic_car_player)).setBackgroundColor(CarColor.PRIMARY).setOnClickListener { onPlayer() }.build()
        )
    }

    private fun title(item: MediaItem): CharSequence = item.mediaMetadata.title?.takeIf { it.isNotBlank() } ?: "Untitled"

    private fun line(item: MediaItem): CharSequence? = (item.mediaMetadata.subtitle ?: item.mediaMetadata.artist)?.takeIf { it.isNotBlank() }

    private fun tile(ctx: CarContext, item: MediaItem, onTap: () -> Unit): GridItem {
        val b = GridItem.Builder().setTitle(title(item)).setImage(art(ctx, item.mediaMetadata.artworkUri), GridItem.IMAGE_TYPE_LARGE).setOnClickListener { onTap() }
        line(item)?.let { b.setText(it) }
        return b.build()
    }

    private fun row(ctx: CarContext, item: MediaItem, onTap: (() -> Unit)?): Row {
        val b = Row.Builder().setTitle(title(item))
        line(item)?.let { b.addText(it) }
        if (onTap != null) {
            b.setImage(art(ctx, item.mediaMetadata.artworkUri), Row.IMAGE_TYPE_LARGE).setOnClickListener { onTap() }
            if (item.mediaMetadata.isBrowsable == true) b.setBrowsable(true)
        }
        return b.build()
    }

    private fun res(ctx: CarContext, id: Int): CarIcon = CarIcon.Builder(IconCompat.createWithResource(ctx, id)).build()

    /** Android Auto may open our own content addresses (CoverArt grants it) and our drawables, nothing else. */
    private fun art(ctx: CarContext, uri: Uri?): CarIcon {
        if (uri?.scheme == ContentResolver.SCHEME_CONTENT) return CarIcon.Builder(IconCompat.createWithContentUri(uri)).build()
        val id = when (uri?.lastPathSegment) {
            "tile_radio" -> R.drawable.tile_radio
            "tile_liked" -> R.drawable.tile_liked
            "tile_playlist" -> R.drawable.tile_playlist
            "tile_new" -> R.drawable.tile_new
            else -> R.drawable.tile_song
        }
        return res(ctx, id)
    }
}
