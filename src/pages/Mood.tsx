/** /mood: pick a feeling, not a genre. In the app the songs go into the app's own queue. */
import { useState } from "react";
import { useSongPlayer } from "../app/context";
import { PageHeader } from "../components/Cards";
import { BlendSwitch, MoodPicker } from "../components/MoodPicker";
import { useToast } from "../components/Toast";
import type { Mood } from "../lib/features/mood";
import type { Song } from "../lib/types";

export default function MoodPage() {
  const player = useSongPlayer();
  const toast = useToast();
  const [mood, setMood] = useState<{ key: string; label: string } | null>(null);
  const pick = async (m: Mood, songs: Song[]) => {
    if (await player?.playSongs(songs, null, `Mood: ${m.label}`)) setMood({ key: m.key, label: m.label });
    else toast.show("These songs can't play right now. Try again in a minute.");
  };
  const on = mood && player?.source === "song" && player.queue.from === `Mood: ${mood.label}` ? mood : null;
  return (
    <div className="container-onus py-12 sm:py-16">
      <PageHeader eyebrow="ONUS Radio" title="Mood radio" description="Pick a feeling. ONUS listened to every song and plays the ones that sound like it." />
      <div className="mt-10">
        <MoodPicker on={on?.key ?? null} onPick={(m, songs) => void pick(m, songs)} />
      </div>
      <p role="status" className="mt-6 min-h-6 text-fg-soft">
        {on && `${on.label}: ${player!.queue.list.length} songs. Press it again for a new order.`}
      </p>
      <div className="mt-8 max-w-xl">
        <BlendSwitch />
      </div>
    </div>
  );
}
