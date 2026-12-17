import { useId } from "react";
import { Link } from "react-router-dom";
import { useMySongs } from "../hooks/useSocial";

/** Native select of the signed-in person's own songs. Value is a song id or "". */
export function SongPicker({ value, onChange, label = "Attach one of my songs" }: { value: string; onChange: (id: string) => void; label?: string }) {
  const id = useId();
  const songs = useMySongs();
  const list = songs.data ?? [];
  return (
    <div>
      <label htmlFor={id} className="field-label">
        {label}
        <span className="ml-1.5 font-normal text-fg-subtle">(optional)</span>
      </label>
      <select
        id={id}
        className="input h-10 py-0"
        value={value}
        onChange={(e) => onChange(e.target.value)}
        disabled={songs.isLoading || songs.isError}
        aria-describedby={`${id}-hint`}
      >
        <option value="">{songs.isLoading ? "Loading your songs..." : "No song"}</option>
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
    </div>
  );
}
