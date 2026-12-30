/** Find a song that may play on ONUS Radio, by its name or its artist. */
import { useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { Search } from "lucide-react";
import { friendlyError } from "../lib/errors";
import { findSongs, type HourSong } from "../lib/features/radioHours";
import { SongCoverPlate } from "./CoverPlate";
import { Button, cx } from "./ui";

const input = "mt-1 h-12 w-full rounded border-[1.5px] border-line bg-ink-900 px-3 text-base font-normal focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent-ring";

/** One song, with a way to change it. */
export function SongPick({ value, onChange }: { value: HourSong | null; onChange: (s: HourSong | null) => void }) {
  if (!value) return <SongFinder label="Which song?" onPick={onChange} />;
  return (
    <div className="flex items-center gap-3 rounded border-[1.5px] border-fg p-3">
      <SongCoverPlate song={value} title={value.title} tags={false} className="w-12 shrink-0" />
      <span className="min-w-0 flex-1">
        <span className="block truncate font-semibold">{value.title}</span>
        <span className="block truncate text-sm text-fg-muted">@{value.handle}</span>
      </span>
      <Button variant="ghost" size="sm" onClick={() => onChange(null)}>
        Change
      </Button>
    </div>
  );
}

/** The box and the list under it. `skip` leaves out songs that are picked already. */
export function SongFinder({ label, skip, onPick }: { label: string; skip?: string[]; onPick: (s: HourSong) => void }) {
  const [text, setText] = useState("");
  const q = useQuery({ queryKey: ["radio-hours", "find", text.trim()], queryFn: () => findSongs(text.trim()), staleTime: 60_000, placeholderData: (was) => was });
  const list = (q.data ?? []).filter((s) => !skip?.includes(s.id));
  return (
    <div className="min-w-0">
      <label htmlFor="song-find" className="text-sm font-semibold">
        {label}
      </label>
      <div className="relative">
        <Search className="pointer-events-none absolute left-3 top-1/2 mt-0.5 h-5 w-5 -translate-y-1/2 text-fg-muted" aria-hidden />
        <input id="song-find" type="search" value={text} onChange={(e) => setText(e.target.value)} placeholder="Song or artist" className={cx(input, "pl-11")} />
      </div>
      <ul className="mt-2 max-h-64 divide-y divide-ink-600 overflow-y-auto border-y border-ink-600" data-testid="song-find">
        {list.map((s) => (
          <li key={s.id}>
            <button type="button" onClick={() => onPick(s)} className="flex w-full items-center gap-3 py-2 text-left hover:bg-ink-800 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-accent-ring">
              <SongCoverPlate song={s} title={s.title} tags={false} className="w-11 shrink-0" />
              <span className="min-w-0">
                <span className="block truncate font-semibold">{s.title}</span>
                <span className="block truncate text-sm text-fg-muted">@{s.handle}</span>
              </span>
            </button>
          </li>
        ))}
        {q.data && list.length === 0 && <li className="py-4 text-sm text-fg-muted">No song by that name on the radio.</li>}
        {q.isError && <li className="py-4 text-sm text-warn">{friendlyError(q.error)}</li>}
      </ul>
    </div>
  );
}
