import AVFoundation
import MediaPlayer
import Network
import os
import UIKit

/// The iPhone's own player: keeps music going with the screen off, and drives the lock screen, Control Center and headset
/// buttons. It plays a queue of songs, or the radio (RadioClock decides what is on).
/// Runs on the main thread only. The behaviour follows the Android app's PlaybackService.
@MainActor
final class PlayerEngine {
    static let shared = PlayerEngine()
    static let log = Logger(subsystem: "com.spottventures.onus", category: "player")

    enum Source { case none, songs, tuning, stream, clock }

    /// What the player holds: a track, its place in the queue, and the loaded audio.
    private struct Loaded {
        var track: Track
        var index: Int
        let item: AVPlayerItem
    }

    private(set) var source = Source.none
    /// The one "the listener wants it playing" flag. Nothing automatic may start sound while it is false.
    private(set) var wants = false
    private(set) var queue: [Track] = []
    private(set) var repeatMode = RepeatMode.off
    private(set) lazy var radio = RadioClock(engine: self)
    /// Called on every change, and once a second while something plays and the app is on screen.
    var onChange: (() -> Void)?

    private let player = AVQueuePlayer()
    private var current: Loaded?
    private var upNext: Loaded?
    /// Where the current track has to start, asked for when it is ready (the radio's live spot moves on meanwhile).
    private var startAt: (() -> Double)?
    private var ended = false
    private var watching: [NSKeyValueObservation] = []
    private var itemWatch: NSKeyValueObservation?
    private var ticker: Timer?
    private var skippedInARow = 0
    /// A song that stopped on a lost connection, and where it was.
    private var lostAt: Double?
    private var online = true
    private let network = NWPathMonitor()
    private var interrupted = false
    private(set) var bufferingSince: Date?

    private init() {
        player.automaticallyWaitsToMinimizeStalling = true
        watchPlayer()
        watchSystem()
        setUpRemote()
    }

    // MARK: Reading

    var isRadio: Bool { source == .stream || source == .clock || source == .tuning }
    var onAir: Bool { source == .stream || source == .clock }
    var isPlaying: Bool { player.timeControlStatus == .playing }
    var track: Track? { current?.track }
    var isReady: Bool { current?.item.status == .readyToPlay && startAt == nil }

    var positionMs: Double {
        let t = player.currentTime().seconds
        return current != nil && t.isFinite ? max(0, t * 1000) : 0
    }

    var durationMs: Double {
        guard source != .stream, let d = current?.item.duration.seconds, d.isFinite, d > 0 else { return 0 }
        return d * 1000
    }

    /// How far behind the stream's own clock the listener hears it, in ms.
    var behindLiveMs: Double {
        guard source == .stream, let item = current?.item else { return 0 }
        if let heard = item.currentDate() { return max(0, Date().timeIntervalSince(heard) * 1000) }
        guard let edge = item.seekableTimeRanges.last?.timeRangeValue.end.seconds, edge.isFinite else { return 0 }
        return max(0, (edge - item.currentTime().seconds) * 1000)
    }

    func state() -> [String: Any] {
        let t = current?.track
        let tuning = source == .tuning
        let air = radio.onAir
        return [
            "playing": isPlaying,
            "position": positionMs.rounded(),
            "duration": durationMs.rounded(),
            "currentId": tuning ? "radio" : (t?.id ?? NSNull()),
            "songId": t?.songId ?? NSNull(),
            "index": source == .songs ? (current?.index ?? 0) : 0,
            "count": source == .songs ? queue.count : (source == .none ? 0 : 1),
            "repeat": repeatMode.rawValue,
            "title": tuning ? air.name : (t?.title ?? NSNull()),
            "artist": t?.plainArtist ?? NSNull(),
            "radio": onAir,
            "channel": onAir ? air.id : NSNull(),
            "channelName": onAir ? air.name : NSNull(),
            "block": onAir ? (air.block?.name ?? NSNull()) : NSNull()
        ]
    }

    // MARK: Songs

    func play(_ tracks: [Track], at index: Int) {
        radio.stop()
        source = .songs
        queue = tracks
        skippedInARow = 0
        wants = true
        begin(index)
    }

    /// Swaps the songs around the one playing without touching it. False when that song is not the one playing.
    func replaceQueue(_ tracks: [Track], index: Int) -> Bool {
        guard source == .songs, tracks.indices.contains(index), tracks[index].id == current?.track.id else { return false }
        queue = tracks
        current?.index = index
        prepareNext()
        changed()
        return true
    }

    func jump(to index: Int) {
        wants = true
        begin(index)
    }

    func next() {
        guard source == .songs, let i = current?.index, let to = after(i, asked: true) else { return }
        begin(to)
    }

    func previous() {
        guard source == .songs, let i = current?.index else { return }
        if i > 0 { begin(i - 1) } else if repeatMode == .all { begin(queue.count - 1) }
    }

    /// The lock screen's and headset's Previous: back to the start first, like every music app on the phone.
    private func previousButton() {
        if positionMs > 3000 || current?.index == 0 { seek(to: 0) } else { previous() }
    }

    func seek(to ms: Double) {
        guard source == .songs, current != nil else { return }
        ended = false
        if !isReady { startAt = { ms }; return }
        jumpTo(ms)
    }

    func setRepeat(_ mode: RepeatMode) {
        guard !isRadio else { return }
        repeatMode = mode
        prepareNext()
        changed()
    }

    private func after(_ i: Int, asked: Bool) -> Int? {
        if repeatMode == .one && !asked { return i }
        if i + 1 < queue.count { return i + 1 }
        return repeatMode == .all && !queue.isEmpty ? 0 : nil
    }

    private func begin(_ index: Int, at ms: Double = 0) {
        guard queue.indices.contains(index) else { return }
        load(queue[index], index: index, startAt: ms > 0 ? { ms } : nil)
        prepareNext()
    }

    private func prepareNext() {
        guard source == .songs, let i = current?.index else { return }
        guard let to = after(i, asked: false) else { setNext(nil); return }
        setNext(queue[to], index: to)
    }

    // MARK: Play and pause

    func resume() {
        guard source != .none else { return }
        wants = true
        if source != .songs {
            activate()
            radio.resumeLive()
        } else if ended || lostAt != nil || current?.item.status == .failed {
            let at = ended ? 0 : (lostAt ?? 0)
            begin(current?.index ?? 0, at: at)
        } else {
            go()
        }
        changed()
    }

    func pause() {
        wants = false
        radio.cancelHold()
        player.pause()
        changed()
    }

    func stop() {
        wants = false
        radio.stop()
        clear()
        queue = []
        source = .none
        try? AVAudioSession.sharedInstance().setActive(false, options: .notifyOthersOnDeactivation)
        changed()
    }

    /// Starts sound, if the listener wants it and the track is at its place.
    private func go() {
        guard wants, startAt == nil, !interrupted else { return }
        activate()
        player.play()
    }

    private func activate() {
        do {
            let s = AVAudioSession.sharedInstance()
            if s.category != .playback { try s.setCategory(.playback, mode: .default) }
            try s.setActive(true)
        } catch {
            Self.log.error("audio session: \(error.localizedDescription)")
        }
    }

    // MARK: For the radio

    /// Tuning in: nothing plays yet, and the page and the lock screen show the radio.
    func tuning() {
        clear()
        queue = []
        source = .tuning
        repeatMode = .off
        wants = true
        activate()
        changed()
    }

    func playRadio(_ track: Track, source: Source, startAt: (() -> Double)? = nil) {
        self.source = source
        load(track, index: 0, startAt: startAt)
    }

    /// The stream keeps playing and says a new song is on.
    func relabel(_ track: Track) {
        current?.track = track
        changed()
    }

    func setNext(_ track: Track?, index: Int = 0) {
        if let track, let have = upNext, have.track.id == track.id, have.track.url == track.url {
            upNext?.index = index
            return
        }
        if let old = upNext { player.remove(old.item) }
        upNext = nil
        guard let track, current != nil else {
            player.actionAtItemEnd = .pause
            return
        }
        let next = Loaded(track: track, index: index, item: AVPlayerItem(url: track.url))
        guard player.canInsert(next.item, after: nil) else { return }
        player.insert(next.item, after: nil)
        player.actionAtItemEnd = .advance
        upNext = next
    }

    /// Radio only: hold the song at its start until its time comes.
    func holdAtStart() {
        player.pause()
        jumpTo(0)
    }

    func release() { go() }

    func correct(to ms: Double) { if isReady { jumpTo(ms) } }

    // MARK: The player underneath

    private func clear() {
        itemWatch = nil
        startAt = nil
        lostAt = nil
        ended = false
        current = nil
        upNext = nil
        player.pause()
        player.removeAllItems()
    }

    private func load(_ track: Track, index: Int, startAt: (() -> Double)?) {
        clear()
        let item = AVPlayerItem(url: track.url)
        current = Loaded(track: track, index: index, item: item)
        self.startAt = startAt
        player.actionAtItemEnd = .pause
        player.insert(item, after: nil)
        watchItem(item)
        go()
        changed()
    }

    private func jumpTo(_ ms: Double) {
        player.seek(to: CMTime(seconds: ms / 1000, preferredTimescale: 1000), toleranceBefore: .zero, toleranceAfter: CMTime(value: 200, timescale: 1000)) { [weak self] _ in
            Task { @MainActor in self?.changed() }
        }
    }

    private func watchPlayer() {
        watching = [
            player.observe(\.currentItem) { [weak self] _, _ in Task { @MainActor in self?.itemChanged() } },
            player.observe(\.timeControlStatus) { [weak self] _, _ in Task { @MainActor in self?.rateChanged() } }
        ]
    }

    private func watchItem(_ item: AVPlayerItem) {
        itemWatch = item.observe(\.status, options: [.initial, .new]) { [weak self] item, _ in
            Task { @MainActor in self?.statusChanged(item) }
        }
    }

    private func statusChanged(_ item: AVPlayerItem) {
        guard item === current?.item else { return }
        if item.status == .failed { failed(item.error); return }
        guard item.status == .readyToPlay else { return }
        guard let at = startAt else { changed(); return }
        // The track is ready: go to its place first, then make sound.
        let ms = at()
        player.seek(to: CMTime(seconds: ms / 1000, preferredTimescale: 1000), toleranceBefore: .zero, toleranceAfter: CMTime(value: 200, timescale: 1000)) { [weak self] _ in
            Task { @MainActor in
                guard let self, item === self.current?.item else { return }
                self.startAt = nil
                self.go()
                self.changed()
            }
        }
    }

    /// The player moved on by itself to the track that was waiting.
    private func itemChanged() {
        guard let next = upNext, player.currentItem === next.item else { return }
        current = next
        upNext = nil
        startAt = nil
        ended = false
        player.actionAtItemEnd = .pause
        watchItem(next.item)
        if source == .songs { prepareNext() } else { radio.movedOn(to: next.track) }
        changed()
    }

    private func rateChanged() {
        let status = player.timeControlStatus
        bufferingSince = status == .waitingToPlayAtSpecifiedRate ? (bufferingSince ?? Date()) : nil
        if status == .playing {
            skippedInARow = 0
            lostAt = nil
        }
        changed()
    }

    private func finished(_ item: AVPlayerItem) {
        guard item === current?.item, upNext == nil else { return }
        if source == .songs {
            ended = true
            wants = false
            changed()
        } else {
            radio.ranOut()
        }
    }

    /// Never stay stuck: the radio goes back to the live spot, a queue skips the song or waits for the connection.
    private func failed(_ error: Error?) {
        let id = current?.track.id ?? "-"
        Self.log.error("could not play \(id, privacy: .public): \(error?.localizedDescription ?? "?", privacy: .public)")
        if source != .songs {
            radio.couldNotPlay(id: id, gone: Self.isGone(error))
            return
        }
        if !online || Self.isNetwork(error) {
            lostAt = positionMs
            changed()
            return
        }
        guard let i = current?.index, let to = after(i, asked: true), skippedInARow < queue.count else {
            skippedInARow = 0
            wants = false
            player.pause()
            changed()
            return
        }
        skippedInARow += 1
        begin(to)
    }

    private static func chain(_ error: Error?) -> [NSError] {
        var out: [NSError] = []
        var e = error as NSError?
        while let x = e, out.count < 8 {
            out.append(x)
            e = x.userInfo[NSUnderlyingErrorKey] as? NSError
        }
        return out
    }

    private static func isNetwork(_ error: Error?) -> Bool {
        let lost = [NSURLErrorNotConnectedToInternet, NSURLErrorNetworkConnectionLost, NSURLErrorTimedOut, NSURLErrorCannotConnectToHost, NSURLErrorCannotFindHost, NSURLErrorDNSLookupFailed, NSURLErrorDataNotAllowed]
        return chain(error).contains { $0.domain == NSURLErrorDomain && lost.contains($0.code) }
    }

    private static func isGone(_ error: Error?) -> Bool {
        chain(error).contains { $0.domain == NSURLErrorDomain && $0.code == NSURLErrorFileDoesNotExist }
    }

    // MARK: Calls, headphones, network

    private func watchSystem() {
        let nc = NotificationCenter.default
        nc.addObserver(forName: .AVPlayerItemDidPlayToEndTime, object: nil, queue: .main) { [weak self] n in
            guard let item = n.object as? AVPlayerItem else { return }
            Task { @MainActor in self?.finished(item) }
        }
        nc.addObserver(forName: .AVPlayerItemFailedToPlayToEndTime, object: nil, queue: .main) { [weak self] n in
            guard let item = n.object as? AVPlayerItem else { return }
            let error = n.userInfo?[AVPlayerItemFailedToPlayToEndTimeErrorKey] as? Error
            Task { @MainActor in if let self, item === self.current?.item { self.failed(error) } }
        }
        nc.addObserver(forName: AVAudioSession.interruptionNotification, object: nil, queue: .main) { [weak self] n in
            let type = (n.userInfo?[AVAudioSessionInterruptionTypeKey] as? UInt).flatMap(AVAudioSession.InterruptionType.init)
            let options = AVAudioSession.InterruptionOptions(rawValue: n.userInfo?[AVAudioSessionInterruptionOptionKey] as? UInt ?? 0)
            Task { @MainActor in self?.interruption(began: type == .began, resume: options.contains(.shouldResume)) }
        }
        nc.addObserver(forName: AVAudioSession.routeChangeNotification, object: nil, queue: .main) { [weak self] n in
            let why = (n.userInfo?[AVAudioSessionRouteChangeReasonKey] as? UInt).flatMap(AVAudioSession.RouteChangeReason.init)
            // Headphones pulled out or a speaker gone: never blast out of the phone.
            if why == .oldDeviceUnavailable { Task { @MainActor in self?.pause() } }
        }
        nc.addObserver(forName: AVAudioSession.mediaServicesWereResetNotification, object: nil, queue: .main) { [weak self] _ in
            Task { @MainActor in
                guard let self, self.wants else { return }
                if self.source == .songs { self.begin(self.current?.index ?? 0, at: self.positionMs) } else { self.radio.resumeLive() }
            }
        }
        nc.addObserver(forName: UIApplication.didBecomeActiveNotification, object: nil, queue: .main) { [weak self] _ in
            Task { @MainActor in self?.changed() }
        }
        network.pathUpdateHandler = { [weak self] path in
            let up = path.status == .satisfied
            Task { @MainActor in self?.network(up) }
        }
        network.start(queue: .main)
    }

    private func interruption(began: Bool, resume: Bool) {
        if began {
            interrupted = true
            changed()
            return
        }
        interrupted = false
        guard wants else { return }
        // A call that ended hands the sound back. Another app that kept it does not.
        if resume { self.resume() } else { pause() }
    }

    private func network(_ up: Bool) {
        let back = up && !online
        online = up
        guard back else { return }
        if source == .songs, let at = lostAt, let i = current?.index {
            begin(i, at: at)
        } else if isRadio {
            radio.networkBack()
        }
    }

    // MARK: Telling the page and the lock screen

    private func changed() {
        updateRemote()
        updateNowPlaying()
        onChange?()
        let tick = isPlaying && UIApplication.shared.applicationState != .background
        if tick, ticker == nil {
            ticker = Timer.scheduledTimer(withTimeInterval: 1, repeats: true) { [weak self] _ in
                MainActor.assumeIsolated {
                    guard let self else { return }
                    if !self.isPlaying || UIApplication.shared.applicationState == .background {
                        self.ticker?.invalidate()
                        self.ticker = nil
                    }
                    self.onChange?()
                }
            }
        } else if !tick {
            ticker?.invalidate()
            ticker = nil
        }
    }

    private func setUpRemote() {
        let c = MPRemoteCommandCenter.shared()
        func on(_ command: MPRemoteCommand, _ run: @escaping @MainActor (PlayerEngine, MPRemoteCommandEvent) -> Void) {
            command.addTarget { [weak self] event in
                guard let self else { return .commandFailed }
                return MainActor.assumeIsolated {
                    guard self.source != .none else { return .noActionableNowPlayingItem }
                    run(self, event)
                    return .success
                }
            }
        }
        on(c.playCommand) { e, _ in e.resume() }
        on(c.pauseCommand) { e, _ in e.pause() }
        on(c.stopCommand) { e, _ in e.pause() }
        on(c.togglePlayPauseCommand) { e, _ in if e.wants { e.pause() } else { e.resume() } }
        on(c.nextTrackCommand) { e, _ in e.next() }
        on(c.previousTrackCommand) { e, _ in e.previousButton() }
        on(c.changePlaybackPositionCommand) { e, event in
            if let to = (event as? MPChangePlaybackPositionCommandEvent)?.positionTime { e.seek(to: to * 1000) }
        }
        for c in [c.skipForwardCommand, c.skipBackwardCommand, c.seekForwardCommand, c.seekBackwardCommand] { c.isEnabled = false }
    }

    /// The radio is live: play and pause only, no next, no previous, no seek bar.
    private func updateRemote() {
        let c = MPRemoteCommandCenter.shared()
        let songs = source == .songs
        c.nextTrackCommand.isEnabled = songs && current.flatMap { after($0.index, asked: true) } != nil
        c.previousTrackCommand.isEnabled = songs
        c.changePlaybackPositionCommand.isEnabled = songs
    }

    private var art: (url: URL?, image: UIImage)?
    private var artTask: Task<Void, Never>?

    private func updateNowPlaying() {
        let center = MPNowPlayingInfoCenter.default()
        guard source != .none else {
            center.nowPlayingInfo = nil
            return
        }
        let t = current?.track
        var info: [String: Any] = [
            MPMediaItemPropertyTitle: t?.title ?? radio.onAir.name,
            MPMediaItemPropertyArtist: t?.artist ?? "Tuning in",
            MPNowPlayingInfoPropertyMediaType: MPNowPlayingInfoMediaType.audio.rawValue,
            MPNowPlayingInfoPropertyIsLiveStream: isRadio,
            MPNowPlayingInfoPropertyPlaybackRate: isPlaying ? 1.0 : 0.0,
            MPNowPlayingInfoPropertyDefaultPlaybackRate: 1.0
        ]
        if let album = t?.album { info[MPMediaItemPropertyAlbumTitle] = album }
        if t?.explicit == true { info[MPMediaItemPropertyIsExplicit] = true }
        if !isRadio {
            info[MPNowPlayingInfoPropertyElapsedPlaybackTime] = positionMs / 1000
            if durationMs > 0 { info[MPMediaItemPropertyPlaybackDuration] = durationMs / 1000 }
        }
        if let image = picture(t?.artUrl) {
            info[MPMediaItemPropertyArtwork] = MPMediaItemArtwork(boundsSize: image.size) { _ in image }
        }
        center.nowPlayingInfo = info
    }

    /// The song's cover, or the ONUS mark while it loads and when there is none.
    private func picture(_ url: URL?) -> UIImage? {
        if let art, art.url == url { return art.image }
        guard let mark = UIImage(named: "RadioTile") else { return nil }
        art = (url, mark)
        artTask?.cancel()
        guard let url else { return mark }
        artTask = Task { [weak self] in
            guard let (data, _) = try? await URLSession.shared.data(from: url), data.count < 12_000_000, let big = UIImage(data: data) else { return }
            let image = await big.byPreparingThumbnail(ofSize: CGSize(width: 800, height: 800 * big.size.height / max(big.size.width, 1))) ?? big
            guard let self, !Task.isCancelled, self.art?.url == url else { return }
            self.art = (url, image)
            self.updateNowPlaying()
        }
        return mark
    }
}
