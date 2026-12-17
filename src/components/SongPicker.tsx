import { useId } from "react";
import { Link } from "react-router-dom";
import { AlertCircle } from "lucide-react";
import { useMySongs } from "../hooks/useSocial";

/** Native select of the signed-in person's own songs. Value is a song id or "". */
export function SongPicker({
  value,
  onChange,
  label = "Attach one of my songs",
  required = false,
  error,
}: {
  value: string;
  onChange: (id: string) => void;
  label?: string;
  /** Required pickers drop the "(optional)" mark and say "Pick a song" instead of "No song". */
  required?: boolean;
  /** Shown under the picker, next to the hint, like the other fields. */
  error?: string | null;
}) {
  const id = useId();
  const songs = useMySongs();
  const list = songs.data ?? [];
  return (
    <div>
      <label htmlFor={id} className="field-label">
        {label}
        {!required && <span className="ml-1.5 font-normal text-fg-subtle">(optional)</span>}
      </label>
      <select
        id={id}
        className="input h-10 py-0"
        value={value}
        onChange={(e) => onChange(e.target.value)}
        disabled={songs.isLoading || songs.isError}
        aria-describedby={error ? `${id}-error ${id}-hint` : `${id}-hint`}
        aria-invalid={error ? true : undefined}
        aria-required={required || undefined}
      >
        <option value="">{songs.isLoading ? "Loading your songs..." : required ? "Pick a song" : "No song"}</option>
        {list.map((s) => (
          <option key={s.id} value={s.id}>
            {s.title}
          </option>
        ))}
      </select>
      <p id={`${id}-hint`} className="field-hint">
        {songs.isError ? (
          "Your songs could not be loaded right now."
        ) : list.length === 0 && !songs.isLoading ? (
          <>
            You have not added any songs yet.{" "}
            <Link to="/songs/new" className="link">
              Add a Suno song
            </Link>
            .
          </>
        ) : (
          "Only songs you added to ONUS can be attached."
        )}
      </p>
      {error ? (
        <p id={`${id}-error`} className="field-error flex items-start gap-1.5" role="alert">
          <AlertCircle className="mt-px h-3.5 w-3.5 shrink-0" aria-hidden />
          <span>{error}</span>
        </p>
      ) : null}
    </div>
  );
}
