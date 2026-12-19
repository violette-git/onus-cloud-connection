/**
 * Lyrics box used by the song form and the radio form. It fills itself from the song's public Suno
 * page when the Suno id changes, unless the artist already typed something. The artist can edit it.
 */
import { useEffect, useRef, useState } from "react";
import { RefreshCw } from "lucide-react";
import { LYRICS_MAX, fetchSunoLyrics, forgetSunoInfo } from "../lib/features/lyrics";
import { TextArea } from "./Field";

export function LyricsField({
  clipId,
  value,
  onChange,
  hint,
  autoFill = true,
}: {
  clipId: string | null;
  value: string;
  onChange: (next: string) => void;
  hint?: string;
  /** Off when editing lyrics already saved: nothing is replaced until Fill from Suno is pressed. */
  autoFill?: boolean;
}) {
  const [state, setState] = useState<"idle" | "loading" | "filled" | "none">("idle");
  const edited = useRef(false);
  const lastClip = useRef<string | null>(autoFill ? null : clipId);

  const load = async (id: string, force: boolean, signal?: AbortSignal) => {
    setState("loading");
    if (force) forgetSunoInfo(id);
    const text = await fetchSunoLyrics(id, signal);
    if (signal?.aborted) return;
    if (text === null || text === "") {
      setState("none");
      return;
    }
    if (force || !edited.current) {
      onChange(text);
      edited.current = false;
    }
    setState("filled");
  };

  useEffect(() => {
    if (!clipId || clipId === lastClip.current) return;
    lastClip.current = clipId;
    const ac = new AbortController();
    void load(clipId, false, ac.signal);
    return () => ac.abort();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [clipId]);

  const status =
    state === "loading"
      ? "Reading the lyrics from the Suno page..."
      : state === "filled"
        ? "Filled from the Suno page. Fix anything that is off."
        : state === "none"
          ? "No lyrics on the Suno page. Type them in, or leave this empty for an instrumental."
          : autoFill
            ? "Paste the Suno link first and the lyrics fill in here. Leave empty for an instrumental."
            : "Edit your lyrics. Leave empty for an instrumental.";

  return (
    <div>
      <TextArea
        label="Lyrics"
        rows={14}
        maxLength={LYRICS_MAX}
        showCount
        value={value}
        onChange={(e) => {
          edited.current = true;
          onChange(e.target.value);
        }}
        hint={hint ? `${status} ${hint}` : status}
        aria-busy={state === "loading" || undefined}
      />
      {clipId && state !== "loading" ? (
        <button
          type="button"
          onClick={() => void load(clipId, true)}
          className="mt-2 inline-flex min-h-[32px] items-center gap-1.5 text-sm text-accent-text hover:underline"
        >
          <RefreshCw className="h-3.5 w-3.5" aria-hidden />
          {state === "idle" ? "Fill from Suno" : "Fill again from Suno"}
        </button>
      ) : null}
    </div>
  );
}
