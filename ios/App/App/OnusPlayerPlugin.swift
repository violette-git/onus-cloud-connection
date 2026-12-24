import Capacitor
import Foundation

/// OnusPlayer: the page hands playback to the iPhone's own player (contract: src/native/onusPlayer.ts, the same as on
/// Android). Sends "state" on every change.
@objc(OnusPlayerPlugin)
final class OnusPlayerPlugin: CAPPlugin, CAPBridgedPlugin {
    let identifier = "OnusPlayerPlugin"
    let jsName = "OnusPlayer"
    let pluginMethods: [CAPPluginMethod] = [
        "play", "pause", "resume", "next", "previous", "stop", "replaceQueue", "jump", "seek", "setRepeat",
        "startRadio", "stopRadio", "setRadioChannel", "getRadioChannel", "getRadioLineup", "getState",
        "getVoiceSettings", "setVoiceSettings", "previewVoice", "getCarSettings", "setCarSettings", "setSession"
    ].map { CAPPluginMethod(name: $0, returnType: CAPPluginReturnPromise) }

    override func load() {
        onMain { [weak self] engine in
            engine.onChange = { [weak self] in self?.notifyListeners("state", data: engine.state()) }
        }
    }

    private func onMain(_ run: @escaping @MainActor (PlayerEngine) -> Void) {
        DispatchQueue.main.async { MainActor.assumeIsolated { run(PlayerEngine.shared) } }
    }

    private func tracks(_ call: CAPPluginCall) -> [Track?] {
        (call.getArray("queue") ?? []).map { ($0 as? [String: Any]).flatMap(Track.init(page:)) }
    }

    // MARK: Songs

    @objc func play(_ call: CAPPluginCall) {
        let queue = tracks(call).compactMap { $0 }
        guard !queue.isEmpty else { call.reject("no playable songs in queue"); return }
        let index = min(max(call.getInt("index") ?? 0, 0), queue.count - 1)
        onMain { $0.play(queue, at: index); call.resolve() }
    }

    @objc func pause(_ call: CAPPluginCall) { onMain { $0.pause(); call.resolve() } }
    @objc func resume(_ call: CAPPluginCall) { onMain { $0.resume(); call.resolve() } }
    @objc func next(_ call: CAPPluginCall) { onMain { $0.next(); call.resolve() } }
    @objc func previous(_ call: CAPPluginCall) { onMain { $0.previous(); call.resolve() } }
    @objc func stop(_ call: CAPPluginCall) { onMain { $0.stop(); call.resolve() } }

    /// Songs without an id or audio are left out, and the current song's place is counted without them.
    @objc func replaceQueue(_ call: CAPPluginCall) {
        let all = tracks(call)
        let index = call.getInt("index") ?? -1
        guard all.indices.contains(index), all[index] != nil else { call.reject("not the current song"); return }
        let place = all[..<index].compactMap { $0 }.count
        onMain { engine in
            if engine.replaceQueue(all.compactMap { $0 }, index: place) { call.resolve() } else { call.reject("not the current song") }
        }
    }

    @objc func jump(_ call: CAPPluginCall) {
        let index = call.getInt("index") ?? -1
        onMain { engine in
            if engine.isRadio { call.reject("the radio is on"); return }
            guard engine.queue.indices.contains(index) else { call.reject("no song at that index"); return }
            engine.jump(to: index)
            call.resolve()
        }
    }

    @objc func seek(_ call: CAPPluginCall) {
        guard let ms = call.getDouble("position") else { call.reject("position is missing"); return }
        onMain { engine in
            if engine.source == .none { call.reject("player is not ready"); return }
            engine.seek(to: max(0, ms))
            call.resolve()
        }
    }

    @objc func setRepeat(_ call: CAPPluginCall) {
        guard let mode = RepeatMode(rawValue: call.getString("mode") ?? "") else { call.reject("unknown repeat mode"); return }
        onMain { $0.setRepeat(mode); call.resolve() }
    }

    @objc func getState(_ call: CAPPluginCall) { onMain { call.resolve($0.state()) } }

    // MARK: Radio

    @objc func startRadio(_ call: CAPPluginCall) {
        let channel = call.getString("channel")
        if let channel, !Station.select(channel) { call.reject("unknown channel id"); return }
        onMain { $0.radio.tuneIn(); call.resolve() }
    }

    @objc func stopRadio(_ call: CAPPluginCall) { stop(call) }

    @objc func setRadioChannel(_ call: CAPPluginCall) {
        guard let channel = call.getString("channel"), Station.select(channel) else { call.reject("unknown channel id"); return }
        let tune = call.getBool("tune") ?? true
        onMain { engine in
            if tune, engine.isRadio, engine.radio.channel != channel { engine.radio.tuneIn(play: engine.wants) }
            call.resolve(Self.channelState(engine))
        }
    }

    @objc func getRadioChannel(_ call: CAPPluginCall) { onMain { call.resolve(Self.channelState($0)) } }

    @objc func getRadioLineup(_ call: CAPPluginCall) {
        let refresh = call.getBool("refresh") ?? false
        Task { @MainActor in
            let lineup = await Station.lineup(maxAge: refresh ? 0 : Station.lineupMaxAge)
            call.resolve(lineup.json(selected: Station.selected, now: Date().timeIntervalSince1970 * 1000))
        }
    }

    @MainActor private static func channelState(_ engine: PlayerEngine) -> [String: Any] {
        let id = Station.selected
        let air = engine.radio.onAir
        return [
            "channel": id,
            "name": Station.name(of: id),
            "live": id == Station.liveId,
            "onAir": orNull(engine.onAir ? air.id : nil),
            "block": orNull(engine.onAir ? air.block?.name : nil),
            "playing": engine.onAir && engine.isPlaying
        ]
    }

    // MARK: Not on iPhone yet

    /// Vesper, the host's voice, is not on iPhone yet: "available" is false and the breaks stay quiet.
    @objc func getVoiceSettings(_ call: CAPPluginCall) {
        call.resolve([
            "enabled": false, "voiceName": "", "speed": 1.0, "pitch": 1.0, "fadeOutMs": 0, "fadeInMs": 0, "duckLevel": 1.0,
            "available": false, "voices": [String]()
        ])
    }

    @objc func setVoiceSettings(_ call: CAPPluginCall) { call.resolve() }
    @objc func previewVoice(_ call: CAPPluginCall) { call.resolve(["spoken": false]) }

    /// CarPlay needs Apple's permission first, so there is nothing to set.
    @objc func getCarSettings(_ call: CAPPluginCall) { call.resolve(["autoplay": false, "autoplayDefault": false]) }
    @objc func setCarSettings(_ call: CAPPluginCall) { call.resolve(["autoplay": false]) }

    // MARK: Session

    @objc func setSession(_ call: CAPPluginCall) {
        SessionVault.save(access: call.getString("access_token"), refresh: call.getString("refresh_token"), expiresAt: call.getDouble("expires_at") ?? 0)
        call.resolve()
    }
}
