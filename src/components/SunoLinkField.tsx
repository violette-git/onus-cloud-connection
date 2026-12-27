import type { InputHTMLAttributes, ReactNode } from "react";
import { Check, Loader2 } from "lucide-react";
import { useSunoLink } from "../hooks/useSunoLink";
import { FINDING_SONG, FOUND_SONG, SUNO_LINK_WORDS, type BoxNote } from "../lib/features/new/sunoLink";
import { SUNO_SONG_LINK_HINT } from "../lib/features/shared";
import { TextField } from "./Field";

/** The line under a Suno link box: its hint, or how the lookup of a short link is going. Read out when it changes. */
export function SunoLinkLine({ note, hint, failures }: { note: BoxNote | null; hint: ReactNode; failures: boolean }) {
  return (
    <span role="status">
      {note?.kind === "finding" ? (
        <span className="inline-flex items-center gap-1.5">
          <Loader2 className="h-3.5 w-3.5 shrink-0 moving:animate-spin" aria-hidden /> {FINDING_SONG}
        </span>
      ) : note?.kind === "found" ? (
        <span className="inline-flex items-center gap-1.5 text-fg-soft">
          <Check className="h-3.5 w-3.5 shrink-0 text-accent-text" aria-hidden /> {FOUND_SONG}
        </span>
      ) : note?.kind === "failed" && failures ? (
        SUNO_LINK_WORDS[note.problem]
      ) : (
        hint
      )}
    </span>
  );
}

interface Props extends Omit<InputHTMLAttributes<HTMLInputElement>, "value" | "onChange" | "onBlur" | "onKeyDown" | "type" | "prefix"> {
  label: string;
  value: string;
  onChange: (text: string) => void;
  hint?: ReactNode;
  error?: string | null;
  optional?: boolean;
  /** Any suno.com link may be saved here, so a short link ONUS can't look up is a note and not a mistake. */
  anyLink?: boolean;
}

/** The box for a Suno song link. A short link (suno.com/s/...) is swapped for the full one while you watch. */
export function SunoLinkField({ value, onChange, hint = SUNO_SONG_LINK_HINT, error, anyLink = false, ...rest }: Props) {
  const { note, change, blur, keyDown } = useSunoLink(value, onChange);
  const failed = note?.kind === "failed" && !anyLink ? SUNO_LINK_WORDS[note.problem] : null;
  return (
    <TextField
      inputMode="url"
      autoComplete="off"
      autoCapitalize="none"
      spellCheck={false}
      placeholder="https://suno.com/song/..."
      {...rest}
      type="url"
      value={value}
      onChange={(e) => change(e.target.value)}
      onBlur={blur}
      onKeyDown={keyDown}
      error={error || failed}
      hint={<SunoLinkLine note={note} hint={hint} failures={anyLink} />}
    />
  );
}
