/**
 * Lyrics box used by the song form, the song page and the radio form. Artists type or paste their
 * lyrics themselves: ONUS doesn't read them from Suno. Also the opt-in box for the radio hosts.
 */
import { LYRICS_MAX } from "../lib/features/lyrics";
import { TextArea } from "./Field";
import { CheckRow } from "./SongFile";

export const PASTE_HINT = "Paste your lyrics from Suno yourself. ONUS doesn't read them from Suno.";

export function LyricsField({
  value,
  onChange,
  hint,
}: {
  value: string;
  onChange: (next: string) => void;
  hint?: string;
}) {
  const status = `${PASTE_HINT} Leave it empty for an instrumental.`;
  return (
    <TextArea
      label="Lyrics"
      rows={14}
      maxLength={LYRICS_MAX}
      showCount
      value={value}
      onChange={(e) => onChange(e.target.value)}
      hint={hint ? `${status} ${hint}` : status}
    />
  );
}

/** The owner's opt-in for the ONUS Radio AI hosts to read the lyrics. Off by default. */
export function HostsLyricsCheck({ checked, onChange, disabled }: { checked: boolean; onChange: (v: boolean) => void; disabled?: boolean }) {
  return (
    <CheckRow
      checked={checked}
      onChange={onChange}
      disabled={disabled}
      label="I wrote these lyrics myself. The ONUS Radio hosts may read them to talk about the song."
      hint="Hosts are AI voices. Without this, they only use the title, genre and your handle."
    />
  );
}
