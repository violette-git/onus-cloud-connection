/** The moods as big keys. The website and the app each bring their own player. */
import { useState } from "react";
import { blendsOn, setBlends } from "../lib/blend/feels";
import { MOODS, moodQueue, useMoodSongs, type Mood } from "../lib/features/mood";
import type { Song } from "../lib/types";
import { nativePlayer } from "../native/onusPlayer";
import { friendlyError } from "../lib/errors";
import { Toggle } from "./Field";
import { cx } from "./ui";

export function MoodPicker({ on, onPick }: { on: string | null; onPick: (mood: Mood, songs: Song[]) => void }) {
  const q = useMoodSongs();
  const [none, setNone] = useState<string | null>(null);
  const press = (m: Mood) => {
    if (!q.data) return;
    const songs = moodQueue(m, q.data.songs, q.data.feels);
    setNone(songs.length ? null : m.label);
    if (songs.length) onPick(m, songs);
  };
  return (
    <>
      <ul className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3" aria-busy={q.isLoading}>
        {MOODS.map((m) => (
          <li key={m.key}>
            <button
              type="button"
              disabled={!q.data}
              aria-pressed={on === m.key}
              onClick={() => press(m)}
              className={cx(
                "flex min-h-24 w-full flex-col justify-center rounded border-[1.5px] px-5 py-4 text-left transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent-ring disabled:opacity-60",
                on === m.key ? "border-accent bg-accent text-accent-fg" : "border-line hover:border-fg",
              )}
            >
              <span className="font-display text-2xl font-[800] leading-tight">{m.label}</span>
              <span className={cx("mt-1 text-sm", on === m.key ? "" : "text-fg-muted")}>{m.note}</span>
            </button>
          </li>
        ))}
      </ul>
      {q.isError && <p className="mt-4 text-sm text-warn">{friendlyError(q.error)}</p>}
      {(none || (q.data && !q.data.songs.length)) && (
        <p role="status" className="mt-4 text-sm text-warn">
          {none ? `No song fits "${none}" yet. Try another one.` : "The songs can't be reached right now. Try again in a minute."}
        </p>
      )}
    </>
  );
}

/** Kept on this device. */
export function BlendSwitch() {
  const [on, setOn] = useState(blendsOn);
  return (
    <Toggle
      checked={on}
      onChange={(v) => {
        setBlends(v);
        void nativePlayer.setBlends(v);
        setOn(v);
      }}
      label="Smooth blends"
      description="When songs play one after another, each one runs into the next, on the beat where the two keep the same time."
    />
  );
}
