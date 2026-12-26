/**
 * The Hosts card on /admin/radio: hosts on or off, a voice for Vesper and one for Rook, and a play
 * button for each. The choice is saved with admin_host_voice_set() in the database; what is on air and
 * how much of a new voice is recorded come from GET /radio/status (src/radio/hosts.ts).
 */
import { useEffect, useRef, useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { Play, Square } from "lucide-react";
import { friendlyError } from "../../lib/errors";
import { fetchHostChoice, saveHostChoice, type HostChoice } from "../../lib/features/hostVoices";
import { fetchRadioStatus, radioKeys } from "../../lib/features/radio";
import { ENGINES, VOICES, isLive, voiceById, type VoiceEngine } from "../../radio/voices";
import { Toggle } from "../Field";
import { Button } from "../ui";

const CHOICE_KEY = ["admin", "host-voice"] as const;

function VoiceRow({ label, value, onAir, playing, onPick, onPlay }: { label: string; value: string; onAir: boolean; playing: boolean; onPick: (id: string) => void; onPlay: () => void }) {
  const id = `host-voice-${label.toLowerCase()}`;
  const v = voiceById(value);
  return (
    <div>
      <label htmlFor={id} className="field-label">
        {label}
      </label>
      <div className="mt-1 flex flex-col gap-2 sm:flex-row">
        <select id={id} className="input min-w-0 sm:flex-1" value={value} onChange={(e) => onPick(e.target.value)}>
          {(Object.keys(ENGINES) as VoiceEngine[]).map((e) => (
            <optgroup key={e} label={`${ENGINES[e].label} (${ENGINES[e].cost.toLowerCase()})`}>
              {VOICES.filter((x) => x.engine === e).map((x) => (
                <option key={x.id} value={x.id}>
                  {`${x.name}, ${x.sex === "F" ? "woman" : "man"}: ${x.about}`}
                </option>
              ))}
            </optgroup>
          ))}
        </select>
        <Button type="button" variant="secondary" onClick={onPlay} aria-label={playing ? `Stop ${v?.name ?? label}` : `Hear ${v?.name ?? label}`}>
          {playing ? <Square className="h-4 w-4" aria-hidden /> : <Play className="h-4 w-4" aria-hidden />}
          {playing ? "Stop" : "Hear"}
        </Button>
      </div>
      {v && <p className="field-hint">{onAir ? "On air now." : isLive(v) ? "Speaks any line right away." : "Its lines are recorded first, which takes up to a few hours. The voice you have now stays on until then."}</p>}
    </div>
  );
}

const nameOf = (id: string | null | undefined): string | null => {
  const v = voiceById(id);
  return v ? `${v.name} (${ENGINES[v.engine].label})` : null;
};

export function HostsAdminCard() {
  const qc = useQueryClient();
  const status = useQuery({ queryKey: radioKeys.status, queryFn: fetchRadioStatus, staleTime: 30_000 });
  const saved = useQuery({ queryKey: CHOICE_KEY, queryFn: fetchHostChoice });
  const [draft, setDraft] = useState<HostChoice | null>(null);
  const [playing, setPlaying] = useState<"a" | "b" | null>(null);
  const [note, setNote] = useState<string | null>(null);
  const audio = useRef<HTMLAudioElement | null>(null);
  useEffect(() => () => audio.current?.pause(), []);
  const save = useMutation({
    mutationFn: saveHostChoice,
    onSuccess: (row) => {
      qc.setQueryData(CHOICE_KEY, row);
      setDraft(null);
      setNote("Saved. Listeners get it within about a minute.");
      void qc.invalidateQueries({ queryKey: radioKeys.status });
    },
    onError: (err) => setNote(friendlyError(err)),
  });

  const h = status.data?.hosts;
  const now = draft ?? saved.data ?? null;
  const edit = (patch: Partial<HostChoice>) => {
    if (!now) return;
    setNote(null);
    setDraft({ ...now, ...patch });
  };
  const hear = (who: "a" | "b", id: string) => {
    const el = audio.current;
    if (!el) return;
    if (playing === who) {
      el.pause();
      setPlaying(null);
      return;
    }
    setNote(null);
    setPlaying(who);
    el.src = `/radio/host-sample?voice=${encodeURIComponent(id)}`;
    el.play().catch(() => {
      setPlaying(null);
      setNote("There is no sample of that voice right now.");
    });
  };

  const waiting = (id: string | undefined, onAir: string | null | undefined, rec: { done: number; total: number } | null | undefined): string | null => {
    const v = voiceById(id);
    if (!v || id === onAir) return null;
    if (isLive(v)) return h?.live_voices ? null : `${v.name} needs the AI connection on Cloudflare, which is not switched on.`;
    return rec && rec.total > 0 ? `${v.name}: ${rec.done.toLocaleString()} of ${rec.total.toLocaleString()} lines recorded so far.` : `${v.name} is waiting for its first recording.`;
  };
  const waits = saved.data ? [waiting(saved.data.voice_a, h?.on_air.a, h?.recorded.a), waiting(saved.data.voice_b, h?.on_air.b, h?.recorded.b)].filter((x): x is string => x !== null) : [];
  const usesLive = [saved.data?.voice_a, saved.data?.voice_b].some((x) => {
    const v = voiceById(x);
    return v ? isLive(v) : false;
  });

  return (
    <section className="card mt-8 space-y-4 p-6 sm:p-8" aria-labelledby="hosts-h">
      <h2 id="hosts-h" className="text-lg font-[750]">
        Hosts
      </h2>
      <p className="text-sm" data-testid="admin-hosts">
        {status.isLoading
          ? "Checking..."
          : h?.enabled
            ? `On air: ${nameOf(h.on_air.a)}${h.second_host && h.on_air.b ? ` and ${nameOf(h.on_air.b)}` : ""}.`
            : "The hosts are quiet right now. Listeners still see their lines on the page."}
      </p>
      {waits.map((w) => (
        <p key={w} className="text-sm text-warn">
          {w}
        </p>
      ))}
      {saved.isError ? (
        <p role="alert" className="text-sm text-warn">
          The host settings did not load. {friendlyError(saved.error)}
        </p>
      ) : !now ? (
        <div className="skeleton h-24 w-full" aria-busy="true" />
      ) : (
        <form
          className="space-y-4"
          onSubmit={(e) => {
            e.preventDefault();
            if (draft) save.mutate(draft);
          }}
        >
          <Toggle checked={now.enabled} onChange={(on) => edit({ enabled: on })} label="Hosts on the radio" description="Off keeps both hosts quiet on every channel." />
          <VoiceRow label="Vesper" value={now.voice_a} onAir={h?.on_air.a === now.voice_a} playing={playing === "a"} onPick={(id) => edit({ voice_a: id })} onPlay={() => hear("a", now.voice_a)} />
          <Toggle checked={now.second_host} onChange={(on) => edit({ second_host: on })} label="Rook joins in" description="A few words over the start of about 2 songs in 5." />
          <VoiceRow label="Rook" value={now.voice_b} onAir={h?.on_air.b === now.voice_b} playing={playing === "b"} onPick={(id) => edit({ voice_b: id })} onPlay={() => hear("b", now.voice_b)} />
          <Button type="submit" disabled={!draft || save.isPending}>
            {save.isPending ? "Saving..." : "Save hosts"}
          </Button>
        </form>
      )}
      <audio ref={audio} preload="none" onEnded={() => setPlaying(null)} />
      <p role="status" className="min-h-5 text-sm text-fg-muted">
        {note}
      </p>
      {usesLive && h && (
        <p className="text-sm text-fg-muted">
          New lines today: {h.chars_today.toLocaleString()} of {h.max_chars_per_day.toLocaleString()} characters. Past that, only lines spoken before are heard until the count starts over at midnight UTC.
        </p>
      )}
    </section>
  );
}
