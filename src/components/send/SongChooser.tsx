import { useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { Search } from "lucide-react";
import { useDebounced } from "../../hooks/useDebounced";
import { useMySongs } from "../../hooks/useSocial";
import { friendlyError } from "../../lib/errors";
import { findSongsByTitle } from "../../lib/features/sendSong";
import type { Song } from "../../lib/types";
import { SongCoverPlate } from "../CoverPlate";
import { Modal } from "../Dialog";

/** Pick any song on ONUS for a message. Your own songs are there before you type. */
export function SongChooser({ onPick, onClose }: { onPick: (s: Song) => void; onClose: () => void }) {
  const [text, setText] = useState("");
  const want = useDebounced(text.trim(), 250);
  const mine = useMySongs();
  const found = useQuery({ queryKey: ["songs-by-title", want.toLowerCase()], queryFn: () => findSongsByTitle(want), enabled: want.length > 0, staleTime: 60_000, placeholderData: (was) => was });
  const q = want ? found : mine;
  const list = (q.data ?? []).slice(0, 30);
  return (
    <Modal open onClose={onClose} title="Add a song">
      <label htmlFor="song-chooser" className="field-label">
        Any song on ONUS
      </label>
      <div className="relative">
        <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-fg-muted" aria-hidden />
        <input id="song-chooser" type="search" value={text} onChange={(e) => setText(e.target.value)} placeholder="Song title" className="input pl-9" autoComplete="off" />
      </div>
      {!want && list.length > 0 && <p className="mt-4 text-xs text-fg-muted">Your songs</p>}
      <ul className="-mx-2 mt-2 max-h-[min(20rem,45dvh)] overflow-y-auto overscroll-contain" data-testid="song-chooser" aria-busy={q.isLoading}>
        {list.map((s) => (
          <li key={s.id}>
            <button type="button" onClick={() => onPick(s)} className="flex min-h-[56px] w-full items-center gap-3 rounded-md px-2 py-1.5 text-left hover:bg-ink-800 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-accent-ring">
              <SongCoverPlate song={s} title={s.title} tags={false} className="w-11" />
              <span className="min-w-0">
                <span className="block truncate font-semibold text-fg">{s.title}</span>
                {s.owner && <span className="block truncate text-sm text-fg-muted">@{s.owner.handle}</span>}
              </span>
            </button>
          </li>
        ))}
        {q.isLoading && <li className="skeleton h-14 w-full" />}
        {q.isError && <li className="px-2 py-3 text-sm text-warn">{friendlyError(q.error)}</li>}
        {q.data && !list.length && <li className="px-2 py-3 text-sm text-fg-muted">{want ? "No song by that title." : "Type the title of a song."}</li>}
      </ul>
    </Modal>
  );
}
