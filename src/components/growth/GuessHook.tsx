/**
 * ONUS Guess on a song page.
 *   GuessHookPanel: the artist picks the clip players hear (start and length, 10 to 30 seconds),
 *                   hears it, and can keep the song out of the game.
 *   SongFoolRate:   for everyone, how often players guessed the song wrong, once 5 people have.
 */
import { useEffect, useRef, useState } from "react";
import { Link } from "react-router-dom";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { Ear, Pause, Play } from "lucide-react";
import { useToast } from "../Toast";
import { Button, cx } from "../ui";
import { friendlyError } from "../../lib/errors";
import { audioUrl } from "../../lib/features/radio";
import { fetchSongGameStatus, fetchSongGuessStats, guessKeys, saveSongGame } from "../../lib/features/guessGame";
import { clock, defaultHook, foolRateLine } from "../../lib/features/guessLogic";
import { usePlaySource } from "../../lib/usePlayLock";

const LENGTHS = [10_000, 20_000, 30_000];

export function GuessHookPanel({ songId, previewKey }: { songId: string; previewKey: string | null }) {
  const qc = useQueryClient();
  const toast = useToast();
  const q = useQuery({ queryKey: guessKeys.songStatus(songId), queryFn: () => fetchSongGameStatus(songId), staleTime: 30_000, retry: false });
  const st = q.data;
  const dur = st?.duration_ms ?? 0;
  const [start, setStart] = useState<number | null>(null);
  const [len, setLen] = useState(30_000);
  const [optOut, setOptOut] = useState(false);
  const [saving, setSaving] = useState(false);
  const [playing, setPlaying] = useState(false);
  const audio = useRef<HTMLAudioElement | null>(null);
  const { claim, release } = usePlaySource("guess-hook", () => audio.current?.pause());

  useEffect(() => {
    if (!st) return;
    const d = defaultHook(st.duration_ms ?? 0, st.hook_len_ms ?? 30_000);
    setStart(st.hook_start_ms ?? d.start);
    setLen(st.hook_len_ms ?? 30_000);
    setOptOut(st.opt_out);
  }, [st]);

  if (q.isError || !st) return null; // the game is optional; a missing function hides the panel
  const maxStart = Math.max(0, dur - len);
  const s = Math.min(start ?? 0, maxStart);

  const preview = async () => {
    const a = audio.current;
    if (!a) return;
    if (!a.paused) {
      a.pause();
      return;
    }
    a.currentTime = s / 1000;
    claim();
    try {
      await a.play();
    } catch {
      toast.error("The preview would not play just now.");
    }
  };

  const save = async () => {
    setSaving(true);
    try {
      const out = await saveSongGame(songId, s, len, optOut);
      toast.success(optOut ? "This song is out of ONUS Guess." : out.in_game ? "Saved. Players will hear this clip." : "Saved. The song joins the game once it's ready.");
      await qc.invalidateQueries({ queryKey: guessKeys.songStatus(songId) });
    } catch (err) {
      toast.error(friendlyError(err, "ONUS could not save the clip just now. Try again."));
    } finally {
      setSaving(false);
    }
  };

  const missing = [!st.has_file && "a confirmed song file", !st.has_label && "an AI label (Human counts)"].filter(Boolean) as string[];

  return (
    <section className="card space-y-4 p-5 sm:p-6" aria-labelledby="guess-hook-h">
      <div className="flex items-start gap-3">
        <Ear className="mt-1 h-5 w-5 shrink-0 text-accent-text" aria-hidden />
        <div>
          <h2 id="guess-hook-h" className="text-lg font-[750]">
            Your clip in{" "}
            <Link to="/guess" className="link">
              ONUS Guess
            </Link>
          </h2>
          <p className="mt-1 text-sm text-fg-muted">
            Listeners hear a short part of your song and guess its label: AI, AI+Human, Human+AI or Human. Pick the part that best shows how you made it. Only you see this panel.
          </p>
          <p className={cx("mt-2 text-sm", st.in_game ? "text-success" : "text-fg-soft")}>
            {st.opt_out
              ? "This song is out of the game."
              : st.in_game
                ? "This song is in the game."
                : `To join the game, this song needs ${missing.join(" and ") || "a moment to update"}.`}
          </p>
        </div>
      </div>

      {dur > 0 ? (
        <>
          {previewKey ? (
            <audio
              ref={audio}
              src={audioUrl(previewKey)}
              preload="none"
              data-onus-radio="" /* it claims the play lock itself, so the site-wide lock leaves it alone */
              onPlay={() => setPlaying(true)}
              onPause={() => {
                setPlaying(false);
                release();
              }}
              onTimeUpdate={(e) => {
                if (e.currentTarget.currentTime * 1000 >= s + len) e.currentTarget.pause();
              }}
            />
          ) : null}
          <div>
            <label htmlFor={`hook-${songId}`} className="label">
              Clip starts at {clock(s)} and ends at {clock(s + len)}
            </label>
            <input
              id={`hook-${songId}`}
              type="range"
              min={0}
              max={maxStart}
              step={500}
              value={s}
              onChange={(e) => setStart(Number(e.target.value))}
              className="mt-2 w-full accent-[#D7FF3F]"
            />
            <div className="mt-1 flex justify-between font-mono text-xs text-fg-subtle">
              <span>0:00</span>
              <span>{clock(dur)}</span>
            </div>
          </div>
          <div className="flex flex-wrap items-center gap-2" role="radiogroup" aria-label="Clip length">
            {LENGTHS.map((l) => (
              <button
                key={l}
                type="button"
                role="radio"
                aria-checked={len === l}
                onClick={() => setLen(l)}
                disabled={l > dur}
                className={cx("min-h-[36px] rounded border-[1.5px] px-3 text-sm font-semibold", len === l ? "border-accent bg-accent-soft" : "border-line text-fg-soft hover:border-fg")}
              >
                {l / 1000} seconds
              </button>
            ))}
            {previewKey ? (
              <Button variant="secondary" size="sm" onClick={preview} className="ml-auto">
                {playing ? <Pause className="h-4 w-4" aria-hidden /> : <Play className="h-4 w-4" aria-hidden />} {playing ? "Stop" : "Hear the clip"}
              </Button>
            ) : null}
          </div>
        </>
      ) : null}

      <label className="flex items-start gap-2 text-sm text-fg-soft">
        <input type="checkbox" checked={optOut} onChange={(e) => setOptOut(e.target.checked)} className="mt-1" />
        Keep this song out of ONUS Guess
      </label>
      <Button onClick={save} loading={saving}>
        Save clip
      </Button>
    </section>
  );
}

export function SongFoolRate({ songId }: { songId: string }) {
  const q = useQuery({ queryKey: guessKeys.songStats(songId), queryFn: () => fetchSongGuessStats(songId), staleTime: 60_000, retry: false });
  const line = foolRateLine(q.data);
  if (!line) return null;
  return (
    <p className="inline-flex items-center gap-1.5 font-mono text-xs text-fg-soft">
      <Ear className="h-4 w-4 shrink-0 text-accent-text" aria-hidden />
      <Link to="/guess" className="link">
        {line}
      </Link>
    </p>
  );
}
