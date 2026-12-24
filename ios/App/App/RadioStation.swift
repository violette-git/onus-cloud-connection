import Foundation
import os

/// ONUS Radio's channels and time blocks, and the calls that read them. The rules are the Android app's
/// (RadioLineup.kt, RadioChannelStore.kt, StreamRadio.kt), so both phones say the same thing is on.

struct Block: Equatable {
    var id: String
    var name: String
    var startsMs: Double
    var endsMs: Double
    func contains(_ ms: Double) -> Bool { ms >= startsMs && ms < endsMs }
}

/// A block as a channel defines it: minutes after midnight in the station's time zone.
struct BlockRule {
    var id: String
    var name: String
    var startMin: Int
    var endMin: Int
    /// ISO days, 1 = Monday. Nil = every day.
    var days: Set<Int>?
}

struct Channel {
    var id: String
    var name: String
    var tagline: String?
    var genres: [String]
    var live: Bool
    var sort: Int
    var rules: [BlockRule]
    var now: Block?
    var next: Block?
}

struct Lineup {
    var station: String
    var tz: String
    var channels: [Channel]
    /// False for the built-in single station, used when the lineup could not be read.
    var fromServer = true

    func channel(_ id: String) -> Channel? { channels.first { $0.id == id } }
    var live: Channel? { channels.first(where: \.live) ?? channel(Station.flagship) ?? channels.first }

    /// The server's own block while it is current, else worked out from the channel's rules, so a saved lineup stays right.
    func block(on id: String, at ms: Double) -> Block? {
        guard let c = channel(id) else { return nil }
        if let b = c.now, b.contains(ms) { return b }
        if let b = c.next, b.contains(ms) { return b }
        return Self.block(c.rules, zone: TimeZone(identifier: tz) ?? TimeZone(identifier: Station.zone)!, at: ms)
    }

    /// The rule covering this moment. When two overlap, the later start wins.
    static func block(_ rules: [BlockRule], zone: TimeZone, at ms: Double) -> Block? {
        var cal = Calendar(identifier: .gregorian)
        cal.timeZone = zone
        let date = Date(timeIntervalSince1970: ms / 1000)
        let p = cal.dateComponents([.hour, .minute, .weekday], from: date)
        let minute = (p.hour ?? 0) * 60 + (p.minute ?? 0)
        let day = ((p.weekday ?? 1) + 5) % 7 + 1
        guard let hit = rules.filter({ ($0.days?.contains(day) ?? true) && minute >= $0.startMin && minute < $0.endMin }).max(by: { $0.startMin < $1.startMin }) else { return nil }
        let midnight = cal.startOfDay(for: date)
        // Wall-clock times on that date, so a daylight saving day still ends a block at 6 AM.
        func at(_ min: Int) -> Double {
            let d = min >= 1440 ? cal.date(byAdding: .day, value: 1, to: midnight) : cal.date(bySettingHour: min / 60, minute: min % 60, second: 0, of: midnight)
            return (d ?? midnight).timeIntervalSince1970 * 1000
        }
        return Block(id: hit.id, name: hit.name, startsMs: at(hit.startMin), endsMs: at(hit.endMin))
    }

    func json(selected: String, now: Double) -> [String: Any] {
        [
            "station": station, "tz": tz, "fromServer": fromServer, "selected": selected,
            "channels": channels.map { c -> [String: Any] in
                let b = block(on: c.id, at: now)
                var o: [String: Any] = ["id": c.id, "name": c.name, "live": c.live, "genres": c.genres]
                if let t = c.tagline { o["tagline"] = t }
                o["block"] = orNull(b.map { ["id": $0.id, "name": $0.name, "startsMs": $0.startsMs, "endsMs": $0.endsMs] as [String: Any] })
                return o
            }
        ]
    }
}

struct RpcError: Error { var code: Int }

/// Reads JSON the forgiving way: a missing, null or odd value is nil, never a crash.
enum Json {
    static func text(_ v: Any?, max: Int = 200) -> String? {
        guard let s = (v as? String)?.trimmingCharacters(in: .whitespacesAndNewlines), !s.isEmpty, s != "null" else { return nil }
        return String(s.prefix(max))
    }
    static func number(_ v: Any?) -> Double? { (v as? NSNumber)?.doubleValue }
    static func block(_ v: Any?) -> Block? {
        guard let o = v as? [String: Any], let id = text(o["id"]) else { return nil }
        return Block(id: id, name: text(o["name"], max: 60) ?? id, startsMs: number(o["starts_ms"]) ?? 0, endsMs: number(o["ends_ms"]) ?? 0)
    }
    static func matches(_ s: String, _ pattern: String) -> Bool { s.range(of: "^(?:\(pattern))$", options: .regularExpression) != nil }
}

@MainActor
enum Station {
    nonisolated static let flagship = "onus"
    nonisolated static let flagshipName = "ONUS Radio"
    nonisolated static let zone = "America/Chicago"
    nonisolated static let lineupMaxAge: TimeInterval = 600
    private static let log = Logger(subsystem: "com.spottventures.onus", category: "radio")

    private static let lineupKey = "onus_radio_lineup"
    private static var known: Lineup?
    private static var knownAt = Date.distantPast

    // MARK: The listener's pick

    private nonisolated static let pickKey = "onus_radio_channel"
    nonisolated static func valid(_ id: String) -> Bool { Json.matches(id, "[a-z0-9_-]{1,40}") }

    nonisolated static var selected: String {
        let id = UserDefaults.standard.string(forKey: pickKey) ?? flagship
        return valid(id) ? id : flagship
    }

    /// Saves the pick. False, and nothing saved, for something that is not a channel id.
    nonisolated static func select(_ id: String) -> Bool {
        guard valid(id) else { return false }
        UserDefaults.standard.set(id, forKey: pickKey)
        return true
    }

    // MARK: The lineup

    static var cached: Lineup? { known }
    static var liveId: String { known?.live?.id ?? flagship }
    static func name(of id: String) -> String { known?.channel(id)?.name ?? (id == flagship ? flagshipName : id) }

    /// Fresh from memory, else from the server, else the copy saved on the phone, else the one flagship station.
    static func lineup(maxAge: TimeInterval = lineupMaxAge) async -> Lineup {
        if let known, known.fromServer, Date().timeIntervalSince(knownAt) < maxAge { return known }
        if let data = try? await rpcData("radio_lineup", [:]), let l = parse(data) {
            known = l
            knownAt = Date()
            UserDefaults.standard.set(data, forKey: lineupKey)
            return l
        }
        if let known { return known }
        if let data = UserDefaults.standard.data(forKey: lineupKey), let l = parse(data) {
            known = l
            return l
        }
        let one = Channel(id: flagship, name: flagshipName, tagline: nil, genres: [], live: true, sort: 0, rules: [], now: nil, next: nil)
        let l = Lineup(station: flagshipName, tz: zone, channels: [one], fromServer: false)
        known = l
        return l
    }

    private static func parse(_ data: Data) -> Lineup? {
        guard let o = try? JSONSerialization.jsonObject(with: data) as? [String: Any], let rows = o["channels"] as? [Any] else { return nil }
        var seen = Set<String>()
        let channels = rows.compactMap { row -> Channel? in
            guard let c = row as? [String: Any], let id = Json.text(c["id"]), valid(id), seen.insert(id).inserted else { return nil }
            return Channel(
                id: id,
                name: Json.text(c["name"]) ?? (id == flagship ? flagshipName : id),
                tagline: Json.text(c["tagline"]),
                genres: (c["genres"] as? [Any] ?? []).compactMap { Json.text($0) },
                live: c["live"] as? Bool ?? false,
                sort: Int(Json.number(c["sort"]) ?? 0),
                rules: (c["blocks"] as? [Any] ?? []).compactMap(rule),
                now: Json.block(c["block_now"]),
                next: Json.block(c["block_next"])
            )
        }.sorted { ($0.sort, $0.name.lowercased()) < ($1.sort, $1.name.lowercased()) }
        guard !channels.isEmpty else { return nil }
        return Lineup(station: Json.text(o["station"]) ?? flagshipName, tz: Json.text(o["tz"]) ?? zone, channels: channels)
    }

    private static func rule(_ v: Any) -> BlockRule? {
        guard let o = v as? [String: Any], let id = Json.text(o["id"]), let a = Json.number(o["start_min"]), let b = Json.number(o["end_min"]), a >= 0, b <= 1440, b > a else { return nil }
        let days = Set((o["days"] as? [Any] ?? []).compactMap { Json.number($0).map(Int.init) }.filter { (1...7).contains($0) })
        return BlockRule(id: id, name: Json.text(o["name"]) ?? id, startMin: Int(a), endMin: Int(b), days: days.isEmpty ? nil : days)
    }

    // MARK: Calls

    static func rpcData(_ fn: String, _ body: [String: Any]) async throws -> Data {
        guard let url = URL(string: "\(OnusSettings.supabase)/rest/v1/rpc/\(fn)") else { throw URLError(.badURL) }
        var r = URLRequest(url: url, cachePolicy: .reloadIgnoringLocalCacheData, timeoutInterval: 8)
        r.httpMethod = "POST"
        r.setValue(OnusSettings.key, forHTTPHeaderField: "apikey")
        r.setValue("Bearer \(OnusSettings.key)", forHTTPHeaderField: "Authorization")
        r.setValue("application/json", forHTTPHeaderField: "Content-Type")
        r.httpBody = try JSONSerialization.data(withJSONObject: body)
        let (data, res) = try await URLSession.shared.data(for: r)
        let code = (res as? HTTPURLResponse)?.statusCode ?? 0
        guard (200...299).contains(code) else { throw RpcError(code: code) }
        return data
    }

    /// A song's cover on Suno's image host, or nil.
    static func cover(_ v: Any?) -> URL? {
        guard let s = Json.text(v, max: 400), !s.contains(".."), Json.matches(s, "https://cdn[0-9]?\\.suno\\.ai/[A-Za-z0-9._~/-]{1,200}(\\?[A-Za-z0-9._~=&%-]{0,180})?") else { return nil }
        return URL(string: s)
    }

    /// ONUS's own picture of the song, by its path.
    static func ownArt(_ v: Any?) -> URL? {
        guard let s = Json.text(v, max: 400) else { return nil }
        return URL(string: s.hasPrefix("https://") ? s : OnusSettings.site + (s.hasPrefix("/") ? "" : "/") + s)
    }

    /// "ONUS Radio, Late Night" or "ONUS Heavy".
    static func label(_ channel: String, _ block: String?) -> String { block.map { "\(channel), \($0)" } ?? channel }

    // MARK: The live stream

    static var streamConfigured: Bool { OnusSettings.stream.hasPrefix("https://") }
    private static var streamBase: String { OnusSettings.stream.hasSuffix("/") ? String(OnusSettings.stream.dropLast()) : OnusSettings.stream }
    static var streamURL: URL { URL(string: streamBase + "/hls/master.m3u8")! }

    struct OnStream {
        var fresh: Bool
        var songId: String?
        var title: String
        var handle: String?
        var artist: String?
        var startsMs: Double
        var cover: URL?
        var block: Block?
        /// Changes whenever what is on changes, also between two host breaks.
        var key: String
    }

    /// What the stream says is on now.
    static func onStream() async throws -> OnStream {
        guard let url = URL(string: streamBase + "/now") else { throw URLError(.badURL) }
        let (data, res) = try await URLSession.shared.data(for: URLRequest(url: url, cachePolicy: .reloadIgnoringLocalCacheData, timeoutInterval: 5))
        guard (res as? HTTPURLResponse)?.statusCode == 200, let o = try JSONSerialization.jsonObject(with: data) as? [String: Any] else { throw URLError(.badServerResponse) }
        let kind: String = ["voice", "live"].first { $0 == o["kind"] as? String } ?? "song"
        let title = Json.text(o["title"])
        let handle = kind == "song" ? Json.text(o["handle"]).map { $0.hasPrefix("@") ? String($0.dropFirst()) : $0 } : nil
        // The stream may send its own library id. Only an ONUS song id counts, like on the website.
        var songId = kind == "song" ? Json.text(o["song_id"]).flatMap { UUID(uuidString: $0) == nil ? nil : $0 } : nil
        if songId == nil, let title, let handle { songId = await findSong(title, handle) }
        let starts = Json.number(o["starts_ms"]) ?? 0
        return OnStream(
            fresh: o["fresh"] as? Bool ?? false,
            songId: songId,
            title: title ?? (kind == "voice" ? "ONUS Radio hosts" : kind == "live" ? "Live on the mic" : flagshipName),
            handle: handle,
            artist: Json.text(o["artist"]),
            startsMs: starts,
            cover: cover(o["cover_url"]),
            block: Json.block(o["block"]),
            key: "\(kind)|\(songId ?? "")|\(title ?? "")|\(starts)"
        )
    }

    private static var found: [String: String?] = [:]

    /// The one ONUS song with this exact title by this @handle. Two matches count as none, so a wrong song is never liked.
    private static func findSong(_ title: String, _ handle: String) async -> String? {
        let k = title.lowercased() + "\n" + handle.lowercased()
        if let hit = found[k] { return hit }
        let exact = title.replacingOccurrences(of: "([\\\\%_])", with: "\\\\$1", options: .regularExpression)
        var c = URLComponents(string: OnusSettings.supabase + "/rest/v1/songs")
        c?.queryItems = [
            .init(name: "select", value: "id,owner:profiles!songs_owner_id_fkey!inner(handle)"),
            .init(name: "title", value: "ilike.\(exact)"),
            .init(name: "owner.handle", value: "eq.\(handle)"),
            .init(name: "limit", value: "2")
        ]
        let query = c?.percentEncodedQuery?.replacingOccurrences(of: "+", with: "%2B")
        c?.percentEncodedQuery = query
        guard let url = c?.url else { return nil }
        var r = URLRequest(url: url, timeoutInterval: 3)
        r.setValue(OnusSettings.key, forHTTPHeaderField: "apikey")
        r.setValue("Bearer \(OnusSettings.key)", forHTTPHeaderField: "Authorization")
        guard let (data, res) = try? await URLSession.shared.data(for: r), (res as? HTTPURLResponse)?.statusCode == 200,
              let rows = try? JSONSerialization.jsonObject(with: data) as? [[String: Any]] else { return nil }
        let id = rows.count == 1 ? rows[0]["id"] as? String : nil
        found[k] = .some(id)
        return id
    }
}
