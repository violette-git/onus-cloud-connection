import Foundation

/// One thing the player can play: a song from the page's queue, a radio song or the live stream.
struct Track: Equatable {
    var id: String
    /// The ONUS song id. Nil for host breaks and the live mic.
    var songId: String?
    var title: String
    /// What the lock screen shows ("@handle · ONUS Radio, Late Night" on the radio).
    var artist: String
    /// What the page shows.
    var plainArtist: String
    var album: String?
    var artUrl: URL?
    var url: URL
    var explicit = false

    /// A song of the page's queue, or nil without an id or an address to play.
    init?(page o: [String: Any]) {
        guard let id = o["id"] as? String, !id.isEmpty,
              let audio = o["audioUrl"] as? String, let url = URL(string: audio), url.scheme == "https" || url.scheme == "http" else { return nil }
        self.id = id
        self.url = url
        songId = id
        let name = o["title"] as? String ?? ""
        title = name.isEmpty ? "Untitled" : name
        artist = o["artist"] as? String ?? ""
        plainArtist = artist
        if let art = o["artUrl"] as? String, art.hasPrefix("https://") { artUrl = URL(string: art) }
        explicit = o["explicit"] as? Bool ?? false
    }

    init(id: String, songId: String?, title: String, artist: String, plainArtist: String, album: String?, artUrl: URL?, url: URL, explicit: Bool = false) {
        self.id = id
        self.songId = songId
        self.title = title
        self.artist = artist
        self.plainArtist = plainArtist
        self.album = album
        self.artUrl = artUrl
        self.url = url
        self.explicit = explicit
    }
}

enum RepeatMode: String { case off, one, all }

/// The public settings the build copied from the web app's .env.production (see "ONUS settings" in the project).
enum OnusSettings {
    private static let values: [String: String] = {
        guard let url = Bundle.main.url(forResource: "onus", withExtension: "env"), let text = try? String(contentsOf: url, encoding: .utf8) else { return [:] }
        var out: [String: String] = [:]
        for line in text.split(separator: "\n") {
            guard let eq = line.firstIndex(of: "=") else { continue }
            out[String(line[..<eq]).trimmingCharacters(in: .whitespaces)] = String(line[line.index(after: eq)...]).trimmingCharacters(in: CharacterSet(charactersIn: " \"'\r"))
        }
        return out
    }()

    static let supabase = values["VITE_SUPABASE_URL"] ?? ""
    static let key = values["VITE_SUPABASE_PUBLISHABLE_KEY"] ?? ""
    /// The live stream (HLS). An empty value turns it off: the radio then plays from the shared clock only.
    static let stream = values["VITE_RADIO_STREAM_URL"] ?? "https://radio.onus.social"
    static let radioAudio = "https://onus-2rv.pages.dev/radio/audio/"
    static let site = "https://onus-2rv.pages.dev"
}

/// Nothing, in the words the page understands (null).
func orNull(_ value: Any?) -> Any { value ?? NSNull() }
