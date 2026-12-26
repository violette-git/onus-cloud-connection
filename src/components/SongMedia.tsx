import { MusicLinkPlayer, OpenOnSite } from "./MusicLinkPlayer";
import { parseMusicLink } from "../lib/musicLinks";
import { useRef } from "react";
import { useQuery } from "@tanstack/react-query";
import { Music2, Pause, Play } from "lucide-react";
import { supabase } from "../lib/supabase";
import { SONG_SELECT } from "../lib/selects";
import { audioUrl } from "../lib/features/radio";
import { toolInfo } from "../lib/tools";
import { track } from "../lib/track";
import type { Song } from "../lib/types";
import type { OnAirSong } from "../lib/onAir";
import { SunoMedia } from "./SunoEmbed";
import { pressSongOn, songOn, useSongPlayer } from "../app/context";
import { Button, cx } from "./ui";

type MediaSong = Pick<Song, "id" | "title" | "suno_url" | "suno_song_id"> & Partial<Pick<Song, "made_with" | "source_url" | "ai_level">>;

interface PlayableFile {
  r2_key: string;
  car_r2_key: string | null;
  content_type: string;
  paid_download_confirmed_at: string | null;
  radio_grace_until: string | null;
  stream_license_at: string | null;
  stream_license_grace_until: string | null;
}

/** Same rule as radio_track_cleared(): confirmed by its owner (or still in its grace period) before it streams on ONUS. */
export function fileCleared(f: PlayableFile, now = Date.now()): boolean {
  const live = (at: string | null) => !!at && Date.parse(at) > now;
  return (!!f.paid_download_confirmed_at || live(f.radio_grace_until)) && (!!f.stream_license_at || live(f.stream_license_grace_until));
}

async function fetchPlayable(songId: string): Promise<PlayableFile | null> {
  const res = await supabase
    .from("radio_tracks")
    .select("r2_key, car_r2_key, content_type, paid_download_confirmed_at, radio_grace_until, stream_license_at, stream_license_grace_until")
    .eq("song_id", songId)
    .eq("status", "active")
    .order("created_at", { ascending: false })
    .limit(1);
  if (res.error) throw res.error;
  return ((res.data ?? [])[0] as PlayableFile | undefined) ?? null;
}

/**
 * The player for any song on ONUS. Suno songs use Suno's official embed. Songs from other tools play
 * the artist's own uploaded file (once confirmed), and link to the song on the tool's own site.
 * Udio songs are links only.
 */
export function SongMedia({ song, onAir, className }: { song: MediaSong; onAir?: OnAirSong; className?: string }) {
  const tool = toolInfo(song.made_with);
  const isSuno = (song.made_with ?? "suno") === "suno" && !!song.suno_url;
  const app = useSongPlayer();
  const file = useQuery({
    queryKey: ["song-media", song.id],
    queryFn: () => fetchPlayable(song.id),
    // The app plays a Suno song's own file when it has one, so it also plays with the screen off.
    enabled: (!isSuno || Boolean(app)) && !tool.linkOnly,
    staleTime: 60_000,
  });
  // One play counted per player on the page (the first time it starts), not every resume.
  const counted = useRef(false);
  if (app && file.data && fileCleared(file.data)) return <AppSongButton id={song.id} title={song.title} className={className} />;
  if (isSuno) return <SunoMedia url={song.suno_url as string} songId={song.suno_song_id} title={song.title} onAir={onAir} playCountId={song.id} />;

  const f = file.data;
  const playable = f && fileCleared(f) ? audioUrl(f.content_type === "audio/wav" && f.car_r2_key ? f.car_r2_key : f.r2_key) : null;
  // No file yet: a link to YouTube, SoundCloud, Spotify and the like plays in that site's own player.
  const linkPlayer = !playable && !tool.linkOnly && Boolean(parseMusicLink(song.source_url)?.embed);
  const tag = song.made_with === "other" && song.ai_level === "no_ai" ? "Made by people" : `Made with ${tool.label}`;
  return (
    <div className={cx("overflow-hidden rounded-card border border-ink-600 bg-ink-900", className)}>
      {playable ? (
        <div className="bg-ink-850 px-4 py-4">
          <audio
            controls
            preload="none"
            src={playable}
            className="w-full"
            aria-label={`Play ${song.title}`}
            onPlay={() => {
              if (counted.current) return;
              counted.current = true;
              track("song_play", { song_id: song.id, props: { player: "file" } });
            }}
          />
        </div>
      ) : linkPlayer && song.source_url ? (
        <MusicLinkPlayer url={song.source_url} title={song.title} songId={song.id} />
      ) : (
        <div className="flex items-center gap-3 bg-ink-850 px-4 py-4 text-sm text-fg-subtle">
          <Music2 className="h-4 w-4 shrink-0" aria-hidden />
          <span>
            {tool.linkOnly
              ? `${tool.label} songs open on ${tool.label}'s site.`
              : file.isLoading
                ? "Loading the player..."
                : "The artist hasn't added a confirmed song file yet."}
          </span>
        </div>
      )}
      <div className="flex items-center justify-between gap-3 border-t border-ink-600 px-4 py-2.5">
        <span className="truncate text-xs text-fg-subtle">{tag}</span>
        {song.source_url && <OpenOnSite url={song.source_url} fallback={tool.id === "other" ? "its site" : tool.label} />}
      </div>
    </div>
  );
}

/** The phone app: one button that hands the song to the app's player. */
function AppSongButton({ id, title, className }: { id: string; title: string; className?: string }) {
  const app = useSongPlayer()!;
  const now = songOn(app);
  const here = now.id === id;
  const on = here && now.state === "playing";
  const press = async () => {
    if (here) return pressSongOn(app);
    const { data } = await supabase.from("songs").select(SONG_SELECT).eq("id", id).maybeSingle();
    if (data) await app.playSongs([data as Song], id, "One song");
  };
  return (
    <div className={className}>
      <Button size="lg" className="w-full" onClick={() => void press()} aria-label={`${on ? "Pause" : "Play"} ${title}`}>
        {on ? <Pause className="h-5 w-5 fill-current" aria-hidden /> : <Play className="h-5 w-5 fill-current" aria-hidden />} {on ? "Pause" : "Play"}
      </Button>
    </div>
  );
}
