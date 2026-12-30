/** /mood: pick a feeling, not a genre. The songs play in the bar at the bottom, one into the next. */
import { useState } from "react";
import { PageHeader } from "../components/Cards";
import { BlendSwitch, MoodPicker } from "../components/MoodPicker";
import { useToast } from "../components/Toast";
import { useEmbedPlayer, type FilePlay } from "../lib/embedPlayer";
import type { Mood } from "../lib/features/mood";
import { loadSongFile } from "../lib/songFiles";
import type { Song } from "../lib/types";

export default function MoodPage() {
  const player = useEmbedPlayer();
  const toast = useToast();
  const [mood, setMood] = useState<{ key: string; label: string; songs: Song[] } | null>(null);
  const pick = async (m: Mood, songs: Song[]) => {
    const audio = await Promise.all(songs.map((s) => loadSongFile(s.id).catch(() => null)));
    const files: FilePlay[] = songs.flatMap((s, i) => (audio[i] ? [{ songId: s.id, title: s.title, audio: audio[i]!, handle: s.owner?.handle, cover_url: s.cover_url }] : []));
    if (!player || !files.length) return toast.show("These songs can't play right now. Try again in a minute.");
    player.playAll(files);
    setMood({ key: m.key, label: m.label, songs: songs.filter((_, i) => audio[i]) });
  };
  const on = mood && mood.songs.some((s) => s.id === player?.file?.songId) ? mood : null;
  return (
    <div className="container-onus py-12 sm:py-16">
      <PageHeader eyebrow="ONUS Radio" title="Mood radio" description="Pick a feeling. ONUS listened to every song and plays the ones that sound like it." />
      <div className="mt-10">
        <MoodPicker on={on?.key ?? null} onPick={(m, songs) => void pick(m, songs)} />
      </div>
      <p role="status" className="mt-6 min-h-6 text-fg-soft">
        {on && `${on.label}: ${on.songs.length} songs. Press it again for a new order.`}
      </p>
      <div className="mt-8 max-w-xl">
        <BlendSwitch />
      </div>
    </div>
  );
}
