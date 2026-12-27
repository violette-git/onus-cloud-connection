/** /shoutouts: dedicate a song on the radio to someone, or leave the station a voice message. */
import { useEffect, useRef, useState, type FormEvent } from "react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { Mic, Search, Square } from "lucide-react";
import { useAuth } from "../auth/AuthProvider";
import { PageHeader } from "../components/Cards";
import { SongCoverPlate } from "../components/CoverPlate";
import { FormError } from "../components/Field";
import { VoiceKey } from "../components/radio-player/Shoutout";
import { useToast } from "../components/Toast";
import { Button, Chip, cx } from "../components/ui";
import { friendlyError } from "../lib/errors";
import { findSongs, whenText, type HourSong } from "../lib/features/radioHours";
import { CALL_MAX_S, NOTE_MAX, STATE_WORD, TO_MAX, dedicate, dropShout, fetchMyShouts, sendCall, shoutKeys, type Shout } from "../lib/features/shoutouts";
import { canRecord, startRecording, type Recording } from "../lib/voice/record";

const input = "mt-1 h-12 w-full rounded border-[1.5px] border-line bg-ink-900 px-3 text-base font-normal focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent-ring";

export default function ShoutoutsPage() {
  const { user } = useAuth();
  const mine = useQuery({ queryKey: shoutKeys.mine(user?.id ?? ""), queryFn: fetchMyShouts, enabled: Boolean(user), staleTime: 30_000 });
  return (
    <div className="container-onus py-12 sm:py-16">
      <PageHeader eyebrow="ONUS Radio" title="Call the station" description="Send a song to someone on the air, or say it yourself. The people who run the radio listen first, then it gets its turn." />
      <div className="mt-10 grid gap-12 lg:grid-cols-[minmax(0,1.5fr)_minmax(0,1fr)]">
        <SendForm />
        <section aria-labelledby="yours-h">
          <h2 id="yours-h" className="text-xl font-[750]">
            Yours
          </h2>
          {mine.data?.length ? (
            <ul className="mt-4 space-y-3">
              {mine.data.map((s) => (
                <Mine key={s.id} s={s} />
              ))}
            </ul>
          ) : (
            <p className="mt-3 text-sm text-fg-muted">{mine.isError ? friendlyError(mine.error) : "Nothing sent yet. You get a notification a few minutes before yours is on."}</p>
          )}
        </section>
      </div>
    </div>
  );
}

function SendForm() {
  const qc = useQueryClient();
  const toast = useToast();
  const [kind, setKind] = useState<"dedication" | "call">("dedication");
  const [song, setSong] = useState<HourSong | null>(null);
  const [to, setTo] = useState("");
  const [note, setNote] = useState("");
  const [voice, setVoice] = useState<{ blob: Blob; seconds: number } | null>(null);
  const [own, setOwn] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const submit = async (e: FormEvent) => {
    e.preventDefault();
    if (!song) return setError("Pick a song.");
    if (kind === "dedication" && !to.trim() && !note.trim()) return setError("Say who it is for.");
    if (kind === "call" && !voice) return setError("Record your message first.");
    if (kind === "call" && !own) return setError("Tick the box about your voice.");
    setBusy(true);
    setError(null);
    try {
      if (kind === "call") await sendCall(song.id, to.trim(), note.trim(), voice!.blob);
      else await dedicate(song.id, to.trim(), note.trim());
      setSong(null);
      setTo("");
      setNote("");
      setVoice(null);
      setOwn(false);
      toast.show("Sent. It waits for a yes now.");
      await qc.invalidateQueries({ queryKey: ["shoutouts"] });
    } catch (err) {
      setError(friendlyError(err));
    } finally {
      setBusy(false);
    }
  };
  return (
    <form onSubmit={submit} noValidate className="min-w-0 space-y-6">
      <div className="flex flex-wrap gap-2" role="group" aria-label="What to send">
        <Chip selected={kind === "dedication"} onClick={() => setKind("dedication")}>
          A dedication
        </Chip>
        <Chip selected={kind === "call"} onClick={() => setKind("call")}>
          A voice message
        </Chip>
      </div>
      <SongPick value={song} onChange={setSong} />
      <label className="block text-sm font-semibold">
        Who is it for?
        <input value={to} maxLength={TO_MAX} onChange={(e) => setTo(e.target.value)} placeholder="A first name is enough" className={input} />
      </label>
      {kind === "dedication" ? (
        <label className="block text-sm font-semibold">
          Your words, on everyone's screen while it plays
          <textarea value={note} maxLength={NOTE_MAX} rows={3} onChange={(e) => setNote(e.target.value)} className={cx(input, "h-auto py-2")} />
          <span className="mt-1 block text-right text-xs font-normal text-fg-muted">
            {note.length}/{NOTE_MAX}
          </span>
        </label>
      ) : (
        <>
          <Recorder voice={voice} onVoice={setVoice} />
          <label className="flex cursor-pointer items-start gap-3">
            <input type="checkbox" checked={own} onChange={(e) => { setOwn(e.target.checked); setError(null); }} className="mt-0.5 h-5 w-5 shrink-0 accent-current" />
            <span className="text-sm">This is my own voice, and ONUS may play it on the radio.</span>
          </label>
        </>
      )}
      <FormError message={error} />
      <Button type="submit" loading={busy}>
        Send it to the station
      </Button>
    </form>
  );
}

function SongPick({ value, onChange }: { value: HourSong | null; onChange: (s: HourSong | null) => void }) {
  const [text, setText] = useState("");
  const q = useQuery({ queryKey: ["radio-hours", "find", text.trim()], queryFn: () => findSongs(text.trim()), staleTime: 60_000, placeholderData: (was) => was, enabled: value === null });
  if (value)
    return (
      <div className="flex items-center gap-3 rounded border-[1.5px] border-fg p-3">
        <SongCoverPlate song={value} title={value.title} tags={false} className="w-12 shrink-0" />
        <span className="min-w-0 flex-1">
          <span className="block truncate font-semibold">{value.title}</span>
          <span className="block truncate text-sm text-fg-muted">@{value.handle}</span>
        </span>
        <Button variant="ghost" size="sm" onClick={() => onChange(null)}>
          Change
        </Button>
      </div>
    );
  return (
    <div>
      <label htmlFor="song-find" className="text-sm font-semibold">
        Which song?
      </label>
      <div className="relative">
        <Search className="pointer-events-none absolute left-3 top-1/2 mt-0.5 h-5 w-5 -translate-y-1/2 text-fg-muted" aria-hidden />
        <input id="song-find" type="search" value={text} onChange={(e) => setText(e.target.value)} placeholder="Song or artist" className={cx(input, "pl-11")} />
      </div>
      <ul className="mt-2 max-h-64 divide-y divide-ink-600 overflow-y-auto border-y border-ink-600" data-testid="song-find">
        {(q.data ?? []).map((s) => (
          <li key={s.id}>
            <button type="button" onClick={() => onChange(s)} className="flex w-full items-center gap-3 py-2 text-left hover:bg-ink-800 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-accent-ring">
              <SongCoverPlate song={s} title={s.title} tags={false} className="w-11 shrink-0" />
              <span className="min-w-0">
                <span className="block truncate font-semibold">{s.title}</span>
                <span className="block truncate text-sm text-fg-muted">@{s.handle}</span>
              </span>
            </button>
          </li>
        ))}
        {q.data?.length === 0 && <li className="py-4 text-sm text-fg-muted">No song by that name on the radio.</li>}
        {q.isError && <li className="py-4 text-sm text-warn">{friendlyError(q.error)}</li>}
      </ul>
    </div>
  );
}

function Recorder({ voice, onVoice }: { voice: { blob: Blob; seconds: number } | null; onVoice: (v: { blob: Blob; seconds: number } | null) => void }) {
  const rec = useRef<Recording | null>(null);
  const bar = useRef<HTMLDivElement>(null);
  const [since, setSince] = useState<number | null>(null);
  const [now, setNow] = useState(0);
  const [said, setSaid] = useState<string | null>(null);
  const finish = async () => {
    const r = rec.current;
    rec.current = null;
    setSince(null);
    if (!r) return;
    const v = await r.stop().catch(() => null);
    if (v) onVoice(v);
    else setSaid("Nothing was heard. Come closer to the microphone and try again.");
  };
  useEffect(() => () => rec.current?.cancel(), []);
  useEffect(() => {
    if (since === null) return;
    const t = window.setInterval(() => {
      setNow(Date.now());
      if (bar.current) bar.current.style.width = `${Math.round((rec.current?.loud() ?? 0) * 100)}%`;
    }, 80);
    return () => window.clearInterval(t);
  }, [since]);
  const start = async () => {
    setSaid(null);
    onVoice(null);
    if (!canRecord()) return setSaid("This browser can't record. Open onus.social in Chrome or Safari for a voice message.");
    try {
      rec.current = await startRecording(() => void finish());
      setNow(Date.now());
      setSince(Date.now());
    } catch {
      setSaid("ONUS can't reach a microphone here. Allow it when your browser asks. In the app, open onus.social in your phone's browser for a voice message.");
    }
  };
  const s = since === null ? 0 : Math.min(CALL_MAX_S, Math.floor((now - since) / 1000));
  return (
    <div className="card p-4">
      <div className="flex flex-wrap items-center gap-3">
        {since === null ? (
          <Button variant={voice ? "secondary" : "primary"} onClick={() => void start()}>
            <Mic className="h-4 w-4" aria-hidden /> {voice ? "Record again" : "Record"}
          </Button>
        ) : (
          <Button onClick={() => void finish()}>
            <Square className="h-4 w-4 fill-current" aria-hidden /> Done
          </Button>
        )}
        {voice && since === null && <VoiceKey blob={voice.blob} label={`Hear it (${Math.round(voice.seconds)} s)`} />}
        <p className="font-mono text-sm tabular-nums text-fg-muted" role="timer">
          {since === null ? `Up to ${CALL_MAX_S} seconds` : `${s} of ${CALL_MAX_S} s`}
        </p>
      </div>
      {since !== null && (
        <div className="mt-3 h-2 w-full overflow-hidden rounded-full bg-ink-700" aria-hidden>
          <div ref={bar} className="h-full w-0 bg-accent" />
        </div>
      )}
      {said && (
        <p role="status" className="mt-3 text-sm text-warn">
          {said}
        </p>
      )}
    </div>
  );
}

function Mine({ s }: { s: Shout }) {
  const qc = useQueryClient();
  const toast = useToast();
  const [busy, setBusy] = useState(false);
  const played = s.at !== null && new Date(s.at).getTime() < Date.now();
  const drop = async () => {
    setBusy(true);
    try {
      await dropShout(s.id);
    } catch (err) {
      toast.show(friendlyError(err));
    } finally {
      await qc.invalidateQueries({ queryKey: ["shoutouts"] });
      setBusy(false);
    }
  };
  return (
    <li className="card p-4">
      <p className="font-mono text-xs font-semibold uppercase text-fg-muted">{played ? "It was on" : s.at ? `On ${whenText(s.at, Date.now())}` : STATE_WORD[s.status]}</p>
      <p className="mt-1 break-words font-semibold">{s.to ? `For ${s.to}` : s.kind === "call" ? "Your message" : "Your dedication"}</p>
      {s.note && <p className="break-words text-sm text-fg-soft">{s.note}</p>}
      {s.song && <p className="mt-1 break-words text-sm text-fg-muted">With {s.song.title}</p>}
      <div className="mt-3 flex flex-wrap items-center gap-3">
        {s.audio && <VoiceKey file={s.audio} />}
        <button type="button" disabled={busy} className="btn-quiet" onClick={() => void drop()}>
          {played ? "Delete" : "Take it back"}
        </button>
      </div>
    </li>
  );
}
