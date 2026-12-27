/** The words that come with a song on the air, a player for a voice message, and the list for the people who run the radio. */
import { useEffect, useRef, useState } from "react";
import { Link } from "react-router-dom";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { Flag, Heart, Mic, Pause, Play } from "lucide-react";
import { useAuth } from "../../auth/AuthProvider";
import { friendlyError } from "../../lib/errors";
import type { RadioItem } from "../../lib/features/radio";
import { callFile, decideShout, fetchWaitingShouts, reportShout, shoutKeys, shoutLine, type Shout } from "../../lib/features/shoutouts";
import { timeAgo } from "../../lib/format";
import { usePlaySource } from "../../lib/usePlayLock";
import { useToast } from "../Toast";
import { Button, cx } from "../ui";

export function ShoutNote({ shout, className }: { shout: RadioItem["shout"]; className?: string }) {
  const { user, profile } = useAuth();
  const toast = useToast();
  const [gone, setGone] = useState<string | null>(null);
  if (!shout || gone === shout.id) return null;
  const Icon = shout.kind === "call" ? Mic : Heart;
  const report = async () => {
    try {
      await reportShout(shout.id);
      setGone(shout.id);
      toast.show("Thanks. It is off the screen, and someone will look at it.");
    } catch (err) {
      toast.show(friendlyError(err));
    }
  };
  return (
    <div className={cx("flex items-start gap-3 rounded border-l-4 border-accent bg-ink-800 px-3 py-2", className)} data-testid="shout">
      <Icon className="mt-0.5 h-4 w-4 shrink-0 text-accent-text" aria-hidden />
      <div className="min-w-0 flex-1">
        <p className="break-words text-sm font-semibold">{shoutLine(shout)}</p>
        {shout.note && <p className="break-words text-sm text-fg-soft">{shout.note}</p>}
      </div>
      {user && profile?.handle !== shout.from && (
        <button type="button" onClick={() => void report()} aria-label="Report these words" className="-my-1 inline-flex h-9 w-9 shrink-0 items-center justify-center rounded text-fg-muted hover:text-fg">
          <Flag className="h-4 w-4" aria-hidden />
        </button>
      )}
    </div>
  );
}

/** Plays a recording: one on this device, or one in storage that this person may hear. */
export function VoiceKey({ blob, file, label = "Hear it" }: { blob?: Blob; file?: string; label?: string }) {
  const audio = useRef<HTMLAudioElement | null>(null);
  const address = useRef<string | null>(null);
  const [on, setOn] = useState(false);
  const toast = useToast();
  const { claim, release } = usePlaySource("voice", () => audio.current?.pause());
  useEffect(
    () => () => {
      audio.current?.pause();
      if (address.current) URL.revokeObjectURL(address.current);
      address.current = null;
    },
    [blob, file],
  );
  const press = async () => {
    const a = audio.current;
    if (!a) return;
    if (!a.paused) return a.pause();
    try {
      if (!address.current) {
        address.current = URL.createObjectURL(blob ?? (await callFile(file!)));
        a.src = address.current;
      }
      claim();
      await a.play();
    } catch (err) {
      toast.show(friendlyError(err));
    }
  };
  return (
    <>
      <audio ref={audio} data-onus-radio="" onPlay={() => setOn(true)} onPause={() => (setOn(false), release())} onEnded={() => setOn(false)} />
      <Button variant="secondary" size="sm" onClick={() => void press()}>
        {on ? <Pause className="h-4 w-4" aria-hidden /> : <Play className="h-4 w-4" aria-hidden />} {on ? "Stop" : label}
      </Button>
    </>
  );
}

/** /admin/radio: say yes or no before anyone hears it. */
export function ShoutsAdmin() {
  const qc = useQueryClient();
  const q = useQuery({ queryKey: shoutKeys.waiting, queryFn: fetchWaitingShouts, staleTime: 15_000, retry: false });
  const [busy, setBusy] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const decide = async (s: Shout, yes: boolean) => {
    setBusy(s.id);
    setError(null);
    try {
      await decideShout(s.id, yes);
    } catch (err) {
      setError(friendlyError(err));
    } finally {
      await qc.invalidateQueries({ queryKey: shoutKeys.waiting });
      setBusy(null);
    }
  };
  if (q.isLoading) return <div className="skeleton h-16 w-full" aria-busy="true" />;
  if (q.isError) return <p className="text-sm text-warn">{friendlyError(q.error)}</p>;
  const list = q.data ?? [];
  if (!list.length) return <p className="text-sm text-fg-muted">Nothing waiting.</p>;
  return (
    <>
      {error && <p className="mb-3 text-sm text-warn">{error}</p>}
      <ul className="divide-y divide-ink-600" data-testid="shouts-admin">
        {list.map((s) => (
          <li key={s.id} className="py-3 first:pt-0 last:pb-0">
            <p className="break-words text-sm font-semibold">
              {shoutLine({ kind: s.kind, from: s.from ?? null, to: s.to })} <span className="font-normal text-fg-muted">{timeAgo(s.created_at)}</span>
            </p>
            {s.note && <p className="mt-0.5 break-words">{s.note}</p>}
            {s.song && (
              <p className="mt-0.5 text-sm text-fg-muted">
                With{" "}
                <Link to={`/songs/${s.song.id}`} className="link">
                  {s.song.title}
                </Link>
              </p>
            )}
            <div className="mt-2 flex flex-wrap items-center gap-2">
              {s.audio && <VoiceKey file={s.audio} />}
              {s.status === "waiting" ? (
                <>
                  <Button size="sm" loading={busy === s.id} onClick={() => void decide(s, true)}>
                    Yes, play it
                  </Button>
                  <Button size="sm" variant="ghost" disabled={busy === s.id} onClick={() => void decide(s, false)}>
                    No
                  </Button>
                </>
              ) : (
                <>
                  <span className="text-sm text-fg-soft">{s.status === "approved" ? "You said yes" : "You said no"}</span>
                  {s.status === "approved" && (
                    <button type="button" className="btn-quiet" onClick={() => void decide(s, false)}>
                      Take it off
                    </button>
                  )}
                </>
              )}
            </div>
          </li>
        ))}
      </ul>
    </>
  );
}
