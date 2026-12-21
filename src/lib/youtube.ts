const ID = /^[A-Za-z0-9_-]{11}$/;

/** Pull the 11 character video id out of a youtube.com/watch, youtu.be or youtube.com/shorts link. */
export function parseYouTubeId(input: string): string | null {
  const raw = input.trim();
  if (ID.test(raw)) return null; // a bare id is not a link; ask for the full link
  let url: URL;
  try {
    url = new URL(raw);
  } catch {
    return null;
  }
  if (url.protocol !== "https:" && url.protocol !== "http:") return null;
  const host = url.hostname.replace(/^(www\.|m\.|music\.)/, "").toLowerCase();
  let id: string | null = null;
  if (host === "youtu.be") id = url.pathname.split("/")[1] ?? null;
  else if (host === "youtube.com" || host === "youtube-nocookie.com") {
    if (url.pathname === "/watch") id = url.searchParams.get("v");
    else {
      const m = /^\/(shorts|embed|live)\/([^/?#]+)/.exec(url.pathname);
      id = m?.[2] ?? null;
    }
  }
  return id && ID.test(id) ? id : null;
}

export function youTubeEmbedUrl(id: string): string {
  return `https://www.youtube-nocookie.com/embed/${id}`;
}

/**
 * The embed with YouTube's player API on (enablejsapi=1), so ONUS can hear when it plays and pause it
 * when another player starts. origin is this site's own origin, which the player checks.
 */
export function youTubePlayerUrl(id: string, origin?: string | null): string {
  const q = new URLSearchParams({ enablejsapi: "1" });
  if (origin && /^https?:\/\/[^/]+$/.test(origin)) q.set("origin", origin);
  return `${youTubeEmbedUrl(id)}?${q.toString()}`;
}

export function youTubeWatchUrl(id: string): string {
  return `https://www.youtube.com/watch?v=${id}`;
}
