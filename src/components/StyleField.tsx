/**
 * Style box used by the song form, the song page and the radio form: the song's Suno style prompt
 * (comma separated style words). Artists type or paste it themselves: ONUS doesn't read it from Suno.
 */
import { STYLE_MAX } from "../lib/features/lyrics";
import { TextArea } from "./Field";

export function StyleField({
  value,
  onChange,
  hint,
}: {
  value: string;
  onChange: (next: string) => void;
  hint?: string;
}) {
  const status = "The style words you used on Suno, separated by commas. Paste them in yourself, ONUS doesn't read them from Suno.";
  return (
    <TextArea
      label="Style (from Suno)"
      optional
      rows={3}
      maxLength={STYLE_MAX}
      showCount
      value={value}
      onChange={(e) => onChange(e.target.value)}
      placeholder="dark synthwave, female vocals, slow build"
      hint={hint ? `${status} ${hint}` : status}
    />
  );
}
