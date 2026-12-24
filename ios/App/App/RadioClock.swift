import Foundation
import os
import UIKit

/// Keeps this phone on the same radio as everyone else. The live channel plays the server's stream. Every other channel,
/// and the live one when the stream is down, plays the songs themselves on the shared clock: the schedule says which
/// song is on and since when, and the server's time says how far this phone's clock is off.
/// The rules are the Android app's (RadioClock.kt).
@MainActor
final class RadioClock {
    struct OnAir {
        var id = Station.flagship
        var name = Station.flagshipName
        var block: Block?
    }

    /// One song on the schedule.
    private struct Slot {
        var track: Track
        var startsMs: Double
        var endsMs: Double
        var air: OnAir
    }

    private let log = Logger(subsystem: "com.spottventures.onus", category: "radio")
    private unowned let engine: PlayerEngine

    private(set) var onAir = OnAir()
    /// The channel last asked for (what is on air can differ when a channel falls back to the flagship).
    private(set) var channel = Station.flagship

    private var slots: [Slot] = []
    /// Songs whose audio is missing or broken: skipped until they leave the schedule.
    private var bad = Set<String>()
    private var offsetMs = 0.0
    private var streamKey = ""
    private var streamFails = 0
    private var streamIsBack = false

    /// Every wait and check of the station that is on. Tuning in or stopping cancels them all.
    private var work: Task<Void, Never>?
    private var checking: Task<Void, Never>?
    private var hold: Task<Void, Never>?
    private var holding: String?
    private var background = UIBackgroundTaskIdentifier.invalid

    init(engine: PlayerEngine) { self.engine = engine }

    private var nowMs: Double { Date().timeIntervalSince1970 * 1000 + offsetMs }

    // MARK: On and off

    /// Plays the channel the listener picked. With play false it is made ready and stays paused.
    func tuneIn(play: Bool = true) {
        stop()
        channel = Station.selected
        onAir = OnAir(id: channel, name: Station.name(of: channel))
        engine.tuning()
        if !play { engine.pause() }
        start(tryStream: true)
    }

    func stop() {
        work?.cancel()
        checking?.cancel()
        cancelHold()
        work = nil
        checking = nil
        slots = []
        bad = []
        streamIsBack = false
        streamFails = 0
    }

    /// Play after a pause goes to the live spot, never to where it stopped.
    func resumeLive() {
        switch engine.source {
        case .stream: restartStream()
        case .clock: check()
        default: start(tryStream: true)
        }
    }

    func networkBack() {
        if engine.source == .stream { if engine.wants && !engine.isPlaying { restartStream() } } else { resumeLive() }
    }

    private func start(tryStream: Bool) {
        work?.cancel()
        let ch = channel
        work = Task { [weak self] in
            if Station.cached == nil { _ = await Station.lineup() } else { Task { _ = await Station.lineup() } }
            guard let self, !Task.isCancelled else { return }
            if tryStream, self.streamAllowed, let on = try? await Station.onStream(), on.fresh, !Task.isCancelled {
                self.playStream(on)
                return
            }
            // No schedule yet (no connection, or the station is off air): keep trying, a little slower each time.
            for wait in [0.0, 2, 5, 15] + Array(repeating: 30.0, count: 240) {
                if wait > 0 { try? await Task.sleep(nanoseconds: UInt64(wait * 1e9)) }
                if Task.isCancelled { return }
                if let got = try? await self.schedule(ch), !Task.isCancelled, self.apply(got) {
                    self.log.notice("radio mode: clock, channel \(ch, privacy: .public)")
                    await self.tick()
                    return
                }
            }
        }
    }

    // MARK: The stream

    private var streamAllowed: Bool { Station.streamConfigured && channel == Station.liveId }

    private func playStream(_ on: Station.OnStream) {
        cancelHold()
        slots = []
        streamIsBack = false
        streamFails = 0
        streamKey = on.key
        let t = streamTrack(on)
        engine.playRadio(t, source: .stream)
        log.notice("radio mode: stream, \(on.title, privacy: .public)")
        work?.cancel()
        work = Task { [weak self] in await self?.watchStream() }
    }

    /// A stream that was paused is old by now: opening it again starts at the live edge.
    private func restartStream() {
        guard let t = engine.track else { start(tryStream: true); return }
        engine.playRadio(t, source: .stream)
        work?.cancel()
        work = Task { [weak self] in await self?.watchStream() }
    }

    private func streamTrack(_ on: Station.OnStream) -> Track {
        let live = Station.cached?.live
        let id = live?.id ?? Station.flagship
        // The stream's own block wins (it may be ahead of the clock), else the lineup's.
        let own = on.block.flatMap { $0.endsMs == 0 || $0.endsMs > nowMs ? $0 : nil }
        onAir = OnAir(id: id, name: live?.name ?? Station.flagshipName, block: own ?? Station.cached?.block(on: id, at: nowMs))
        let label = Station.label(onAir.name, onAir.block?.name)
        let who = on.handle.map { "@\($0)" } ?? on.artist
        return Track(
            id: "radio:stream", songId: on.songId, title: on.title, artist: who.map { "\($0) \u{00B7} \(label)" } ?? label,
            plainArtist: who ?? onAir.name, album: label, artUrl: on.cover, url: Station.streamURL
        )
    }

    /// Every 15 s: what is on, and is the stream still alive.
    private func watchStream() async {
        while !Task.isCancelled {
            try? await Task.sleep(nanoseconds: 15_000_000_000)
            guard !Task.isCancelled, engine.source == .stream else { return }
            if engine.wants, let since = engine.bufferingSince, Date().timeIntervalSince(since) > 15 { leaveStream("it stalled"); return }
            guard let on = try? await Station.onStream() else {
                if Task.isCancelled { return }
                streamFails += 1
                if streamFails >= 2 { leaveStream("it does not answer"); return }
                continue
            }
            guard !Task.isCancelled else { return }
            if !on.fresh { leaveStream("it is not fresh"); return }
            streamFails = 0
            guard on.key != streamKey else { continue }
            streamKey = on.key
            // The phone plays behind the server: show the new song when it reaches the ear.
            let wait = on.startsMs > 0 ? min(max(on.startsMs + engine.behindLiveMs - Date().timeIntervalSince1970 * 1000, 0), 60_000) : 0
            Task { [weak self] in
                try? await Task.sleep(nanoseconds: UInt64(wait * 1_000_000))
                guard let self, self.engine.source == .stream, self.streamKey == on.key else { return }
                self.engine.relabel(self.streamTrack(on))
            }
        }
    }

    /// The same schedule goes on from the shared clock, without the listener doing anything.
    private func leaveStream(_ why: String) {
        log.warning("leaving the stream: \(why, privacy: .public)")
        start(tryStream: false)
    }

    // MARK: The shared clock

    /// Every minute: is the phone still in step, and is the stream back.
    private func tick() async {
        while !Task.isCancelled {
            try? await Task.sleep(nanoseconds: 60_000_000_000)
            guard !Task.isCancelled, engine.source == .clock else { return }
            check()
            if streamAllowed, !streamIsBack, let on = try? await Station.onStream(), on.fresh { streamIsBack = true }
        }
    }

    /// Reads the schedule again and puts the phone on the live spot. The song keeps playing while it asks.
    private func check() {
        checking?.cancel()
        let ch = channel
        checking = Task { [weak self] in
            for wait in [0.0, 2, 5, 15, 30] {
                if wait > 0 { try? await Task.sleep(nanoseconds: UInt64(wait * 1e9)) }
                guard let self, !Task.isCancelled else { return }
                if let got = try? await self.schedule(ch) {
                    if !Task.isCancelled { _ = self.apply(got) }
                    return
                }
            }
        }
    }

    /// Puts the player on the song that is on now. False when nothing is on.
    @discardableResult
    private func apply(_ got: [Slot]) -> Bool {
        let now = nowMs
        slots = got.filter { $0.endsMs > now }
        bad.formIntersection(got.map(\.track.id))
        guard let slot = slots.first(where: { !bad.contains($0.track.id) }) else { return false }
        let mine = engine.source == .clock ? engine.track?.id : nil
        if mine != nil, !engine.wants {
            // Paused by the listener: keep the schedule, touch nothing. Play goes to the live spot.
            return true
        }
        let want = now - slot.startsMs
        if mine == slot.track.id {
            if want >= 0, holding == nil, engine.isReady, engine.isPlaying, abs(engine.positionMs - want) > 1500 {
                log.notice("drift \(Int(self.engine.positionMs - want)) ms, moving")
                engine.correct(to: want)
            } else if want >= 0, holding == nil, !engine.isPlaying {
                if engine.isReady, abs(engine.positionMs - want) > 1500 { engine.correct(to: want) }
                engine.release()
            }
        } else if let mine, let i = slots.firstIndex(where: { $0.track.id == mine }), slots[i].startsMs > now, slots[i].startsMs - now < 30_000 {
            // The song before ended a little early and the next one waits for its time.
        } else {
            onAir = slot.air
            let starts = slot.startsMs
            engine.playRadio(slot.track, source: .clock, startAt: { [weak self] in max(0, (self?.nowMs ?? starts) - starts) })
            if want < -300 { wait(for: slot) }
        }
        lineUpNext()
        return true
    }

    private func lineUpNext() {
        guard let mine = engine.track?.id, let i = slots.firstIndex(where: { $0.track.id == mine }) else { return }
        engine.setNext(slots[(i + 1)...].first { !bad.contains($0.track.id) }?.track)
    }

    /// The player went on to the next song by itself.
    func movedOn(to track: Track) {
        guard engine.source == .clock else { return }
        if streamIsBack {
            // A song's end and the stream is healthy: go back to it.
            streamIsBack = false
            start(tryStream: true)
            return
        }
        guard let slot = slots.first(where: { $0.track.id == track.id }) else { check(); return }
        onAir = slot.air
        if slot.startsMs - nowMs > 300 { wait(for: slot) }
        lineUpNext()
        check()
    }

    func ranOut() { if engine.source == .stream { leaveStream("it ended") } else { check() } }

    func couldNotPlay(id: String, gone: Bool) {
        if engine.source == .stream { leaveStream("it would not play"); return }
        if gone || bad.count < 5 { bad.insert(id) }
        if !apply(slots) { check() }
    }

    /// Holds a song until its scheduled start (a host break is on). The phone may sleep when nothing plays, so iOS is
    /// asked for a little more time.
    private func wait(for slot: Slot) {
        cancelHold()
        holding = slot.track.id
        engine.holdAtStart()
        background = UIApplication.shared.beginBackgroundTask { [weak self] in
            MainActor.assumeIsolated { self?.endBackground() }
        }
        hold = Task { [weak self] in
            let ms = max(0, slot.startsMs - (self?.nowMs ?? slot.startsMs))
            try? await Task.sleep(nanoseconds: UInt64(ms * 1_000_000))
            guard let self, !Task.isCancelled else { return }
            self.holding = nil
            self.engine.release()
            self.check()
            try? await Task.sleep(nanoseconds: 2_000_000_000)
            if !Task.isCancelled { self.endBackground() }
        }
    }

    func cancelHold() {
        hold?.cancel()
        hold = nil
        holding = nil
        endBackground()
    }

    private func endBackground() {
        guard background != .invalid else { return }
        UIApplication.shared.endBackgroundTask(background)
        background = .invalid
    }

    // MARK: Reading the schedule

    /// The channel's songs. When the server does not know the channel, the flagship's. A lost connection is thrown, so a
    /// blip never moves anyone to another channel.
    private func schedule(_ ch: String) async throws -> [Slot] {
        var asked = ch
        let o: [String: Any]
        do {
            o = try await timed("radio_channel_now", ["p_channel": ch])
        } catch let e as RpcError where (400...499).contains(e.code) || ch == Station.flagship {
            asked = Station.flagship
            o = try await timed("radio_now", [:])
        }
        let c = o["channel"] as? [String: Any]
        let id = Json.text(c?["id"]).flatMap { Station.valid($0) ? $0 : nil } ?? asked
        let name = Json.text(c?["name"]) ?? Station.name(of: id)
        let blocks = [Json.block(o["block"]), Json.block(o["next_block"])].compactMap { $0 }
        return (o["items"] as? [Any] ?? []).compactMap { row in
            guard let i = row as? [String: Any], i["kind"] as? String == "song", let t = i["track"] as? [String: Any],
                  let play = (i["id"] as? String) ?? (i["id"] as? NSNumber)?.stringValue,
                  let key = Json.text(t["car_audio_key"], max: 400) ?? Json.text(t["audio_key"], max: 400),
                  let starts = Json.number(i["starts_ms"]), let ends = Json.number(i["ends_ms"]) else { return nil }
            let path = (key.hasPrefix("radio/") ? String(key.dropFirst(6)) : key).split(separator: "/").map { $0.addingPercentEncoding(withAllowedCharacters: .alphanumerics.union(CharacterSet(charactersIn: "-_.~"))) ?? "" }.joined(separator: "/")
            guard let url = URL(string: OnusSettings.radioAudio + path) else { return nil }
            let block = blocks.first { $0.contains(starts) } ?? Station.cached?.block(on: id, at: starts)
            let label = Station.label(name, block?.name)
            let who = Json.text(t["handle"]).map { "@\($0)" }
            let track = Track(
                id: "radio:\(play)", songId: Json.text(t["song_id"]), title: Json.text(t["title"]) ?? "Untitled",
                artist: who.map { "\($0) \u{00B7} \(label)" } ?? label, plainArtist: who ?? name, album: label,
                artUrl: Station.cover(t["cover_url"]) ?? Station.ownArt(t["art_path"]), url: url, explicit: t["explicit"] as? Bool ?? false
            )
            return Slot(track: track, startsMs: starts, endsMs: ends, air: OnAir(id: id, name: name, block: block))
        }
    }

    /// One call, and how far the phone's clock is from the server's (half the round trip counts as travel).
    private func timed(_ fn: String, _ body: [String: Any]) async throws -> [String: Any] {
        let sent = Date().timeIntervalSince1970 * 1000
        let data = try await Station.rpcData(fn, body)
        let back = Date().timeIntervalSince1970 * 1000
        guard let o = try JSONSerialization.jsonObject(with: data) as? [String: Any] else { throw RpcError(code: 400) }
        if let server = Json.number(o["server_now_ms"]), server > 0 { offsetMs = server - (sent + (back - sent) / 2) }
        return o
    }

    #if DEBUG
    /// For the check that runs on the simulator: the songs on the schedule as a plain queue.
    func debugSongs() async -> [Track] {
        ((try? await schedule(Station.flagship)) ?? []).map {
            var t = $0.track
            t.id = t.songId ?? t.id
            t.artist = t.plainArtist
            t.album = nil
            return t
        }
    }
    #endif
}

#if DEBUG
/// onus://debug/<what>, in test builds only: lets the simulator check play things without a finger on the screen.
@MainActor
enum OnusDebug {
    /// "-onusSteps onus://open/radio;8;onus://debug/pause" on launch: opens each link in turn and waits that many seconds.
    static func runLaunchSteps() {
        guard let steps = UserDefaults.standard.string(forKey: "onusSteps") else { return }
        Task {
            for step in steps.split(separator: ";") {
                if let seconds = Double(step) {
                    try? await Task.sleep(nanoseconds: UInt64(seconds * 1e9))
                } else if let url = URL(string: String(step)) {
                    OnusLinks.shared.open(url)
                }
            }
        }
    }

    static func run(_ url: URL) {
        let engine = PlayerEngine.shared
        let q = URLComponents(url: url, resolvingAgainstBaseURL: false)?.queryItems
        switch url.path {
        case "/radio":
            if let ch = q?.first(where: { $0.name == "channel" })?.value { _ = Station.select(ch) }
            engine.radio.tuneIn()
        case "/songs":
            Task {
                let songs = await engine.radio.debugSongs()
                if !songs.isEmpty { engine.play(songs, at: 0) }
            }
        case "/pause": engine.pause()
        case "/resume": engine.resume()
        case "/next": engine.next()
        case "/seek": engine.seek(to: Double(q?.first { $0.name == "ms" }?.value ?? "") ?? 0)
        case "/stop": engine.stop()
        case "/page": OnusLinks.shared.debugPage()
        default: break
        }
        Task {
            try? await Task.sleep(nanoseconds: 100_000_000)
            var s = engine.state()
            s["wants"] = engine.wants
            let line = s.sorted { $0.key < $1.key }.map { "\($0.key)=\($0.value)" }.joined(separator: " ")
            PlayerEngine.log.notice("state after \(url.path, privacy: .public): \(line, privacy: .public)")
        }
    }
}
#endif
