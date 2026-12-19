/**
 * Style box used by the song form, the song page and the radio form: the song's Suno style prompt
 * (comma separated style words). It fills itself from the song's public Suno page when the Suno id
 * changes, unless the artist already typed something, and tells the parent through onFilled so the
 * form can pre-select genres. The artist can edit it.
 */
import { useEffect, useRef, useState } from "react";
import { RefreshCw } from "lucide-react";
import { STYLE_MAX, fetchSunoStyle, forgetSunoInfo } from "../lib/features/lyrics";
import { TextArea } from "./Field";

export function StyleField({
  clipId,
  value,
  onChange,
  onFilled,
  autoFill = true,
}: {
  clipId: string | null;
  value: string;
  onChange: (next: string) => void;
  /** Called with the style text each time it is filled from Suno (not when the artist types). */
  onFilled?: (style: string) => void;
  /** Off when editing a saved style: nothing is replaced until Refill from Suno is pressed. */
  autoFill?: boolean;
}) {
  const [state, setState] = useState<"idle" | "loading" | "filled" | "none">("idle");
  // Something already saved, typed or kept in a draft counts as the artist's own: not replaced unasked.
  const edited = useRef(Boolean(value.trim()));
  const lastClip = useRef<string | null>(autoFill ? null : clipId);
  const alive = useRef(true);
  useEffect(() => {
    alive.current = true;
    return () => {
      alive.current = false;
    };
  }, []);

  const load = async (id: string, force: boolean) => {
    setState("loading");
    if (force) forgetSunoInfo(id);
    const text = await fetchSunoStyle(id);
    if (!alive.current || lastClip.current !== id) return;
    if (!text) {
      setState("none");
      return;
    }
    if (force || !edited.current) {
      onChange(text);
      edited.current = false;
      onFilled?.(text);
    }
    setState("filled");
  };

  useEffect(() => {
    if (!clipId || clipId === lastClip.current) return;
    lastClip.current = clipId;
    if (edited.current) return;
    void load(clipId, false);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [clipId]);

  const status =
    state === "loading"
      ? "Reading the style from the Suno page..."
      : state === "filled"
        ? "Filled from the Suno page. Change anything that is off."
        : state === "none"
          ? "No style on the Suno page. Type the style words in, or leave this empty."
          : autoFill
            ? "Paste the Suno link first and the style words fill in here."
            : "The style words you used on Suno, separated by commas.";

  return (
    <div>
      <TextArea
        label="Style (from Suno)"
        optional
        rows={3}
        maxLength={STYLE_MAX}
        showCount
        value={value}
        onChange={(e) => {
          edited.current = true;
          onChange(e.target.value);
        }}
        placeholder="dark synthwave, female vocals, slow build"
        hint={status}
        aria-busy={state === "loading" || undefined}
      />
      {clipId && state !== "loading" ? (
        <button
          type="button"
          onClick={() => {
            lastClip.current = clipId;
            void load(clipId, true);
          }}
          className="mt-2 inline-flex min-h-[32px] items-center gap-1.5 text-sm text-accent-text hover:underline"
        >
          <RefreshCw className="h-3.5 w-3.5" aria-hidden />
          Refill from Suno
        </button>
      ) : null}
    </div>
  );
}
