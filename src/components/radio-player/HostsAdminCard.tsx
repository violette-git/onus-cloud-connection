/**
 * The Hosts card on /admin/radio: hosts on or off, each host's name and voice with a play button, and who
 * talks on which channel. Saved with admin_hosts_set() in the database; what is on air and how much of a
 * new voice is recorded come from GET /radio/status (src/radio/hosts.ts).
 */
import { useEffect, useRef, useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { Play, Square } from "lucide-react";
import { friendlyError } from "../../lib/errors";
import { fetchHostCast, saveHostCast, type HostCast } from "../../lib/features/hostVoices";
import { fetchLineup, fetchRadioStatus, radioKeys } from "../../lib/features/radio";
import { ENGINES, VOICES, isLive, voiceById, type VoiceEngine } from "../../radio/voices";
import { Toggle } from "../Field";
import { Button } from "../ui";

const CAST_KEY = ["admin", "host-cast"] as const;
const NOBODY = "";

function VoiceOptions() {
  return (Object.keys(ENGINES) as VoiceEngine[]).map((e) => (
    <optgroup key={e} label={`${ENGINES[e].label} (${ENGINES[e].cost.toLowerCase()})`}>
      {VOICES.filter((x) => x.engine === e).map((x) => (
        <option key={x.id} value={x.id}>
          {`${x.name}, ${x.sex === "F" ? "woman" : "man"}: ${x.about}`}
        </option>
      ))}
    </optgroup>
  ));
}

export function HostsAdminCard() {
  const qc = useQueryClient();
  const status = useQuery({ queryKey: radioKeys.status, queryFn: fetchRadioStatus, staleTime: 30_000 });
  const saved = useQuery({ queryKey: CAST_KEY, queryFn: fetchHostCast });
  const lineup = useQuery({ queryKey: radioKeys.lineup, queryFn: fetchLineup, staleTime: 60_000 });
  const [draft, setDraft] = useState<HostCast | null>(null);
  const [playing, setPlaying] = useState<string | null>(null);
  const [note, setNote] = useState<string | null>(null);
  const audio = useRef<HTMLAudioElement | null>(null);
  useEffect(() => () => audio.current?.pause(), []);
  const save = useMutation({
    mutationFn: saveHostCast,
    onSuccess: (row) => {
      qc.setQueryData(CAST_KEY, row);
      setDraft(null);
      setNote("Saved. Breaks that are already planned keep their host, so give it about 20 minutes.");
      void qc.invalidateQueries({ queryKey: radioKeys.status });
    },
    onError: (err) => setNote(friendlyError(err)),
  });

  const h = status.data?.hosts;
  const now = draft ?? saved.data ?? null;
  const edit = (patch: Partial<HostCast>) => {
    if (!now) return;
    setNote(null);
    setDraft({ ...now, ...patch });
  };
  const editHost = (id: string, patch: { name?: string; voice?: string }) => now && edit({ hosts: now.hosts.map((x) => (x.id === id ? { ...x, ...patch } : x)) });
  /** The channel's own row, or the station's usual two. */
  const rowOf = (channel: string) => now?.cast.find((c) => c.channel === channel) ?? { channel, host: now?.host ?? "", second: now?.second ?? null, swap_genres: [], swap_host: null };
  const editChannel = (channel: string, patch: { host?: string; second?: string | null }) => {
    if (!now) return;
    const row = { ...rowOf(channel), ...patch };
    if (row.second === row.host) row.second = null;
    edit({ cast: [...now.cast.filter((c) => c.channel !== channel), row] });
  };
  const hear = (id: string, voice: string) => {
    const el = audio.current;
    if (!el) return;
    if (playing === id) {
      el.pause();
      setPlaying(null);
      return;
    }
    setNote(null);
    setPlaying(id);
    el.src = `/radio/host-sample?voice=${encodeURIComponent(voice)}`;
    el.play().catch(() => {
      setPlaying(null);
      setNote("There is no sample of that voice right now.");
    });
  };
  const nameOf = (id: string | null) => now?.hosts.find((x) => x.id === id)?.name ?? null;

  /** One line on whether the voice picked for a host can be heard. */
  const hint = (id: string, voice: string): string => {
    const v = voiceById(voice);
    const s = h?.hosts.find((x) => x.id === id);
    if (!v) return "Pick a voice.";
    if (s?.on_air === voice) return "On air now.";
    if (isLive(v)) return h?.live_voices ? "Speaks any line right away." : "Needs the AI connection on Cloudflare, which is not switched on.";
    if (saved.data?.hosts.find((x) => x.id === id)?.voice !== voice) return "Its lines are recorded first, which takes up to a few hours. The voice you have now stays on until then.";
    return s?.recorded && s.recorded.total > 0 ? `${s.recorded.done.toLocaleString()} of ${s.recorded.total.toLocaleString()} lines recorded so far.` : "Waiting for its first recording.";
  };
  const channels = lineup.data ? [...lineup.data.channels, ...(lineup.data.opening ?? [])] : [];
  const usesLive = saved.data?.hosts.some((x) => {
    const v = voiceById(x.voice);
    return v ? isLive(v) : false;
  });

  return (
    <section className="card mt-8 space-y-4 p-6 sm:p-8" aria-labelledby="hosts-h">
      <h2 id="hosts-h" className="text-lg font-[750]">
        Hosts
      </h2>
      <p className="text-sm" data-testid="admin-hosts">
        {status.isLoading ? "Checking..." : h?.enabled ? "The hosts are on the air." : "The hosts are quiet right now. Listeners still see their lines on the page."}
      </p>
      {saved.isError ? (
        <p role="alert" className="text-sm text-warn">
          The host settings did not load. {friendlyError(saved.error)}
        </p>
      ) : !now ? (
        <div className="skeleton h-24 w-full" aria-busy="true" />
      ) : (
        <form
          className="space-y-6"
          onSubmit={(e) => {
            e.preventDefault();
            if (draft) save.mutate(draft);
          }}
        >
          <Toggle checked={now.enabled} onChange={(on) => edit({ enabled: on })} label="Hosts on the radio" description="Off keeps every host quiet on every channel." />
          <Toggle checked={now.second_host} onChange={(on) => edit({ second_host: on })} label="A second host joins in" description="A few words over the start of about 2 songs in 5." />
          {now.hosts.map((x) => (
            <fieldset key={x.id} className="space-y-2 border-t border-line pt-4">
              <legend className="sr-only">{x.name}</legend>
              <div className="grid gap-2 sm:grid-cols-[10rem_minmax(0,1fr)_auto] sm:items-end">
                <div>
                  <label htmlFor={`host-name-${x.id}`} className="field-label">
                    Name
                  </label>
                  <input id={`host-name-${x.id}`} className="input mt-1" value={x.name} maxLength={24} required pattern="[A-Za-z][A-Za-z '\-]*" onChange={(e) => editHost(x.id, { name: e.target.value })} />
                </div>
                <div className="min-w-0">
                  <label htmlFor={`host-voice-${x.id}`} className="field-label">
                    Voice
                  </label>
                  <select id={`host-voice-${x.id}`} className="input mt-1 w-full" value={x.voice} onChange={(e) => editHost(x.id, { voice: e.target.value })}>
                    <VoiceOptions />
                  </select>
                </div>
                <Button type="button" variant="secondary" onClick={() => hear(x.id, x.voice)} aria-label={playing === x.id ? `Stop ${x.name}` : `Hear ${x.name}`}>
                  {playing === x.id ? <Square className="h-4 w-4" aria-hidden /> : <Play className="h-4 w-4" aria-hidden />}
                  {playing === x.id ? "Stop" : "Hear"}
                </Button>
              </div>
              <p className="field-hint">{hint(x.id, x.voice)}</p>
            </fieldset>
          ))}
          {channels.length > 0 && (
            <fieldset className="border-t border-line pt-4">
              <legend className="field-label float-left mb-2 w-full">Who talks where</legend>
              <ul className="clear-both space-y-3">
                {channels.map((c) => {
                  const row = rowOf(c.id);
                  return (
                    <li key={c.id} className="grid grid-cols-2 gap-2 sm:grid-cols-[minmax(0,1fr)_10rem_10rem] sm:items-center">
                      <span className="col-span-2 text-sm font-medium sm:col-span-1">
                        {c.name}
                        {row.swap_host && row.swap_genres.length > 0 && (
                          <span className="block text-xs font-normal text-fg-muted">{`${nameOf(row.swap_host)} introduces ${row.swap_genres.join(" and ")} songs`}</span>
                        )}
                      </span>
                      <select className="input" aria-label={`Host on ${c.name}`} value={row.host} onChange={(e) => editChannel(c.id, { host: e.target.value })}>
                        {now.hosts.map((x) => (
                          <option key={x.id} value={x.id}>
                            {x.name}
                          </option>
                        ))}
                      </select>
                      <select className="input" aria-label={`Second host on ${c.name}`} value={row.second ?? NOBODY} onChange={(e) => editChannel(c.id, { second: e.target.value || null })}>
                        <option value={NOBODY}>Nobody else</option>
                        {now.hosts
                          .filter((x) => x.id !== row.host)
                          .map((x) => (
                            <option key={x.id} value={x.id}>
                              {`with ${x.name}`}
                            </option>
                          ))}
                      </select>
                    </li>
                  );
                })}
              </ul>
            </fieldset>
          )}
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
