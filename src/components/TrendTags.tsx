/** The small tags trending puts on a song: a host's pick, "Back on the rise" and "Split the room". */
import { useQuery } from "@tanstack/react-query";
import { Radio, Scale, TrendingUp } from "lucide-react";
import { supabase } from "../lib/supabase";
import { tagWords } from "../lib/trending";
import { cx } from "./ui";

const ICON = { host: Radio, back: TrendingUp, split: Scale } as const;

export function TrendTags({ tags, host, className }: { tags?: string[] | null; host?: string | null; className?: string }) {
  const list = tagWords(tags, host);
  if (!list.length) return null;
  return (
    <span className={cx("flex flex-wrap items-center gap-1.5", className)} data-trend-tags>
      {list.map((t) => {
        const Icon = ICON[t.key as keyof typeof ICON];
        return (
          <span key={t.key} title={t.title} className={cx("inline-flex min-h-[1.375rem] items-center gap-1 rounded-sm border px-1.5 text-xs font-semibold leading-tight", t.key === "host" ? "border-accent/60 bg-accent-soft text-accent-text" : "border-line bg-ink-800 text-fg-soft")}>
            <Icon className="h-3 w-3 shrink-0" aria-hidden />
            {t.label}
          </span>
        );
      })}
    </span>
  );
}

/** The same tags on a song's own page. Nothing shows while they load or when there are none. */
export function SongMarks({ songId, className }: { songId: string; className?: string }) {
  const q = useQuery({
    queryKey: ["song-marks", songId],
    staleTime: 5 * 60_000,
    retry: false,
    queryFn: async () => {
      const { data, error } = await supabase.rpc("song_marks", { p_song: songId });
      if (error) throw error;
      return (data ?? null) as { tags?: string[]; host?: string | null } | null;
    },
  });
  return q.data ? <TrendTags tags={q.data.tags} host={q.data.host} className={className} /> : null;
}
