/**
 * "Finish these": songs that went up without a genre, with the genres to press right there, one song open at a time.
 * Each press is saved at once. Shown when a batch is done, and at the top of the "Add songs" box while any are left.
 */
import { useRef, useState } from "react";
import { Link } from "react-router-dom";
import { useQueryClient } from "@tanstack/react-query";
import { Check, ChevronDown } from "lucide-react";
import { bulkFileKeys, type MySongForFiles } from "../../lib/features/songFile";
import { GENRE_PRESETS, LIMITS } from "../../lib/constants";
import { supabase } from "../../lib/supabase";
import { friendlyError } from "../../lib/errors";
import { useToast } from "../Toast";
import { Button, Chip, cx } from "../ui";

export type FinishSong = Pick<MySongForFiles, "id" | "title" | "genres">;
const FIRST = 10;

export const lacksGenre = (s: FinishSong): boolean => !s.genres?.length;

export function FinishSongs({ uid, songs }: { uid: string; songs: FinishSong[] }) {
  const qc = useQueryClient();
  const toast = useToast();
  // The list stays as it was when it opened: a song that just got its genre must not vanish mid-press.
  const [list] = useState(songs);
  const [picked, setPicked] = useState<Record<string, string[]>>({});
  const [openId, setOpenId] = useState<string | null>(list[0]?.id ?? null);
  const [shown, setShown] = useState(FIRST);
  const queue = useRef(new Map<string, Promise<unknown>>());
  const boxes = useRef(new Map<string, HTMLElement>());

  /** Saves one song's genres, after any save of the same song that is still on its way. */
  const save = (ids: string[], genres: string[]) => {
    const before = Object.fromEntries(ids.map((id) => [id, of(id)]));
    setPicked((p) => ({ ...p, ...Object.fromEntries(ids.map((id) => [id, genres])) }));
    for (const id of ids) {
      const run = (queue.current.get(id) ?? Promise.resolve()).then(async () => {
        const { error } = await supabase.from("songs").update({ genres }).eq("id", id);
        if (error) {
          toast.error(friendlyError(error, "ONUS could not save that genre just now. Press it again."));
          setPicked((p) => ({ ...p, [id]: before[id]! }));
        } else qc.setQueryData<MySongForFiles[]>(bulkFileKeys.songs(uid), (all) => all?.map((s) => (s.id === id ? { ...s, genres } : s)));
      });
      queue.current.set(id, run);
    }
  };
  const of = (id: string) => picked[id] ?? list.find((s) => s.id === id)?.genres ?? [];
  const toggle = (id: string, genre: string) => {
    const now = of(id);
    if (!now.includes(genre) && now.length >= LIMITS.songGenres) return toast.show(`A song can have up to ${LIMITS.songGenres} genres.`, "info");
    save([id], now.includes(genre) ? now.filter((g) => g !== genre) : [...now, genre]);
  };
  const go = (id: string | null) => {
    setOpenId(id);
    if (id) requestAnimationFrame(() => boxes.current.get(id)?.focus());
  };

  return (
    <ul className="border-t border-ink-600">
      {list.slice(0, shown).map((s, n) => {
        const genres = of(s.id);
        const open = openId === s.id;
        const without = list.filter((x) => x.id !== s.id && !of(x.id).length);
        const next = list.slice(n + 1).find((x) => !of(x.id).length) ?? without[0];
        return (
          <li key={s.id} className="border-b border-ink-600">
            <button
              type="button"
              ref={(el) => void (el ? boxes.current.set(s.id, el) : boxes.current.delete(s.id))}
              aria-expanded={open}
              onClick={() => setOpenId(open ? null : s.id)}
              className="flex min-h-14 w-full items-center gap-3 py-2 text-left"
            >
              <span className="min-w-0 flex-1">
                <span className="block truncate font-semibold text-fg">{s.title}</span>
                <span className="mt-0.5 flex items-center gap-1.5 text-sm text-fg-muted">
                  {genres.length ? <Check className="h-3.5 w-3.5 shrink-0 text-accent-text" aria-hidden /> : null}
                  <span className="truncate">{genres.length ? genres.join(", ") : "Pick a genre"}</span>
                </span>
              </span>
              <ChevronDown className={cx("h-5 w-5 shrink-0 text-fg-muted transition-transform", open && "rotate-180")} aria-hidden />
            </button>
            {open ? (
              <div className="pb-5">
                <div className="flex flex-wrap gap-2" role="group" aria-label={`Genres for ${s.title}`}>
                  {GENRE_PRESETS.map((g) => (
                    <Chip key={g} className="max-[1023px]:min-h-11" selected={genres.includes(g)} onClick={() => toggle(s.id, g)}>
                      {g}
                    </Chip>
                  ))}
                </div>
                <div className="mt-4 flex flex-wrap items-center gap-3">
                  {genres.length > 0 && next ? (
                    <Button size="sm" className="h-11" onClick={() => go(next.id)}>
                      Next song
                    </Button>
                  ) : null}
                  {genres.length > 0 && without.length > 1 ? (
                    <Button variant="secondary" size="sm" className="h-11 whitespace-normal" onClick={() => save(without.map((x) => x.id), genres)}>
                      Same for the other {without.length}
                    </Button>
                  ) : null}
                  <Link to={`/songs/${s.id}#edit`} className="link inline-flex min-h-11 items-center text-sm font-semibold">
                    Add its story and credits
                  </Link>
                </div>
              </div>
            ) : null}
          </li>
        );
      })}
      {list.length > shown ? (
        <li>
          <button type="button" onClick={() => setShown((x) => x + 20)} className="link inline-flex min-h-11 items-center text-sm font-semibold">
            Show {Math.min(20, list.length - shown)} more
          </button>
        </li>
      ) : null}
    </ul>
  );
}
