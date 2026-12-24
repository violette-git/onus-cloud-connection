/**
 * Song links for music sites (mostly for human-made songs and tools with no ONUS player): the site's own
 * official embed player, built from the link alone. ONUS stores only the link; it never downloads, copies
 * or reads anything from these sites. A link-only song plays on its song page, but the radio and ONUS
 * Guess need an uploaded file.
 *
 * Players: YouTube (youtube-nocookie embed), SoundCloud (w.soundcloud.com player), Spotify
 * (open.spotify.com/embed), Apple Music (embed.music.apple.com), Audiomack (audiomack.com/embed),
 * Tidal (embed.tidal.com), Deezer (widget.deezer.com), Instagram (the post's /embed page).
 * Bandcamp is link only: its player needs the number from Bandcamp's own Share, Embed box.
 *
 * Pure: no runtime imports, so musicLinks.test.mjs loads this file directly.
 */

export type MusicSite = "youtube" | "soundcloud" | "spotify" | "apple_music" | "audiomack" | "tidal" | "deezer" | "instagram" | "bandcamp";

export interface MusicLink {
  site: MusicSite;
  label: string;
  /** The official embed address, or null when the site gives no player for this kind of link. */
  embed: string | null;
  /** Fixed player height in pixels, or "video" for a 16:9 box, or "square" for a post. */
  height: number | "video" | "square";
}

export const MUSIC_SITE_LABEL: Record<MusicSite, string> = {
  youtube: "YouTube",
  soundcloud: "SoundCloud",
  spotify: "Spotify",
  apple_music: "Apple Music",
  audiomack: "Audiomack",
  tidal: "Tidal",
  deezer: "Deezer",
  instagram: "Instagram",
  bandcamp: "Bandcamp",
};

const SLUG = /^[A-Za-z0-9._~%-]{1,200}$/;
const YT_ID = /^[A-Za-z0-9_-]{11}$/;

function toUrl(input: string | null | undefined): URL | null {
  const raw = (input ?? "").trim();
  if (!raw || /\s/.test(raw) || raw.length > 400 || raw.includes("..")) return null;
  try {
    const url = new URL(raw);
    return url.protocol === "https:" ? url : null;
  } catch {
    return null;
  }
}

function parts(url: URL): string[] {
  return url.pathname.split("/").filter(Boolean);
}

export function parseMusicLink(input: string | null | undefined): MusicLink | null {
  const url = toUrl(input);
  if (!url) return null;
  const host = url.hostname.toLowerCase();
  const bare = host.replace(/^(www\.|m\.)/, "");
  const p = parts(url);
  const make = (site: MusicSite, embed: string | null, height: MusicLink["height"]): MusicLink => ({ site, label: MUSIC_SITE_LABEL[site], embed, height });

  // YouTube and YouTube Music
  if (bare === "youtu.be" || bare === "youtube.com" || bare === "music.youtube.com") {
    let id: string | null = null;
    if (bare === "youtu.be") id = p[0] ?? null;
    else if (url.pathname === "/watch") id = url.searchParams.get("v");
    else if ((p[0] === "shorts" || p[0] === "live" || p[0] === "embed") && p[1]) id = p[1];
    return id && YT_ID.test(id) ? make("youtube", `https://www.youtube-nocookie.com/embed/${id}`, "video") : null;
  }

  // SoundCloud: soundcloud.com/<artist>/<track> or /<artist>/sets/<set>
  if (bare === "soundcloud.com" && p.length >= 2 && p.every((x) => SLUG.test(x))) {
    const isSet = p[1] === "sets" && p.length >= 3;
    const page = `https://soundcloud.com/${p.slice(0, isSet ? 3 : 2).join("/")}`;
    const q = new URLSearchParams({ url: page, color: "#d7ff3f", auto_play: "false", hide_related: "true", show_comments: "false", visual: "false" });
    return make("soundcloud", `https://w.soundcloud.com/player/?${q.toString()}`, isSet ? 450 : 166);
  }

  // Spotify: open.spotify.com/(intl-xx/)<type>/<id>
  if (host === "open.spotify.com") {
    const q = p[0]?.startsWith("intl-") ? p.slice(1) : p;
    const [type, id] = q;
    if (type && id && ["track", "album", "playlist", "episode", "artist"].includes(type) && /^[A-Za-z0-9]{22}$/.test(id)) {
      return make("spotify", `https://open.spotify.com/embed/${type}/${id}`, type === "track" || type === "episode" ? 152 : 352);
    }
    return null;
  }

  // Apple Music: music.apple.com/<country>/(album|song|playlist)/<name>/<id>[?i=<song id>]
  if (host === "music.apple.com" && p.length >= 3 && /^[a-z]{2}$/.test(p[0]!) && ["album", "song", "playlist"].includes(p[1]!) && p.every((x) => SLUG.test(x))) {
    const i = url.searchParams.get("i");
    const query = i && /^[0-9]{1,15}$/.test(i) ? `?i=${i}` : "";
    const single = p[1] === "song" || Boolean(query);
    return make("apple_music", `https://embed.music.apple.com/${p.join("/")}${query}`, single ? 175 : 450);
  }

  // Audiomack: audiomack.com/<artist>/(song|album|playlist)/<slug>
  if (bare === "audiomack.com" && p.length === 3 && ["song", "album", "playlist"].includes(p[1]!) && p.every((x) => SLUG.test(x))) {
    return make("audiomack", `https://audiomack.com/embed/${p.join("/")}`, p[1] === "song" ? 252 : 400);
  }

  // Tidal: tidal.com/(browse/)?(track|album|playlist)/<id>, listen.tidal.com too
  if (bare === "tidal.com" || host === "listen.tidal.com") {
    const q = p[0] === "browse" ? p.slice(1) : p;
    const [type, id] = q;
    if (type && id && ["track", "album", "playlist"].includes(type) && /^[0-9A-Za-z-]{1,40}$/.test(id)) {
      return make("tidal", `https://embed.tidal.com/${type}s/${id}`, type === "track" ? 120 : 400);
    }
    return null;
  }

  // Deezer: deezer.com/(<lang>/)?(track|album|playlist)/<id>
  if (bare === "deezer.com") {
    const q = p[0] && /^[a-z]{2}$/.test(p[0]) ? p.slice(1) : p;
    const [type, id] = q;
    if (type && id && ["track", "album", "playlist"].includes(type) && /^[0-9]{1,15}$/.test(id)) {
      return make("deezer", `https://widget.deezer.com/widget/dark/${type}/${id}`, type === "track" ? 150 : 300);
    }
    return null;
  }

  // Instagram: instagram.com/(p|reel|tv)/<code>
  if (bare === "instagram.com" && p.length >= 2 && ["p", "reel", "tv"].includes(p[0]!) && /^[A-Za-z0-9_-]{5,40}$/.test(p[1]!)) {
    return make("instagram", `https://www.instagram.com/${p[0]}/${p[1]}/embed`, "square");
  }

  // Bandcamp: <artist>.bandcamp.com/(track|album)/<slug>, link only
  if (/^[a-z0-9-]{1,63}\.bandcamp\.com$/.test(host) && (p[0] === "track" || p[0] === "album")) {
    return make("bandcamp", null, 0);
  }
  return null;
}

/** Words for the song form: which links show a player. */
export const MUSIC_LINK_HINT =
  "Paste the song's page on YouTube, SoundCloud, Spotify, Apple Music, Audiomack, Tidal, Deezer or Instagram, and its player shows on your song page. Bandcamp shows as a link.";
export const LINK_ONLY_NOTE = "A link plays on the song page only. To be on ONUS Radio and in ONUS Guess, add the song's audio file after you post it.";
