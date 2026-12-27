/** The wake-up song: when it rings, what plays, and Stop while it rings. The phone keeps it (native/onusWake.ts). */
import { useCallback, useEffect, useState } from "react";
import { AlarmClock } from "lucide-react";
import { useAuth } from "../auth/AuthProvider";
import { useMyPlaylists } from "../components/Playlists";
import { PageLoading } from "../components/States";
import { useToast } from "../components/Toast";
import { Button, cx } from "../components/ui";
import { useRadioPlayer } from "../components/radio-player/RadioPlayerProvider";
import { DAY_NAMES, daysText, readTime, timeValue, whenText, type WakeKind, type WakePlan } from "../lib/features/new/wake";
import { canWake, onusWake, type WakeStatus } from "../native/onusWake";
import { Lead } from "./parts";
import { Sheet, useSheet } from "./sheets";
import { lockArt } from "./songs";
import { useSongs } from "./SongPlayer";

export function useWake() {
  const [status, setStatus] = useState<WakeStatus | null>(null);
  const ask = useCallback(() => void onusWake.get().then(setStatus).catch(() => undefined), []);
  useEffect(() => {
    if (!canWake()) return;
    ask();
    let gone = false;
    let off: (() => void) | undefined;
    void onusWake.addListener("changed", ask).then((h) => {
      if (gone) void h.remove();
      else off = () => void h.remove();
    });
    return () => {
      gone = true;
      off?.();
    };
  }, [ask]);
  return { status, setStatus };
}

/** The row that opens it, with the next time it rings. Nothing in a build or browser that cannot ring. */
export function WakeLead() {
  const sheet = useSheet();
  const { status } = useWake();
  if (!canWake()) return null;
  const note = !status ? undefined : status.ringing ? "It is on now" : status.next ? whenText(status.next, Date.now()) : "Wake up to your music";
  return <Lead icon={<AlarmClock aria-hidden />} title="Wake-up song" note={note} onClick={() => sheet.show("wake")} />;
}

const FIELD = "mt-1 h-12 w-full rounded border-[1.5px] border-line bg-ink-900 px-3 text-base text-fg focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent-ring";

export function WakeSheet({ onClose }: { onClose: () => void }) {
  const { status, setStatus } = useWake();
  return (
    <Sheet title="Wake-up song" note={status?.next ? whenText(status.next, Date.now()) : undefined} onClose={onClose} tall>
      {status ? <WakeForm key={status.plan ? "plan" : "new"} status={status} setStatus={setStatus} /> : <PageLoading />}
    </Sheet>
  );
}

function WakeForm({ status, setStatus }: { status: WakeStatus; setStatus: (s: WakeStatus) => void }) {
  const toast = useToast();
  const { user } = useAuth();
  const radio = useRadioPlayer();
  const lists = useMyPlaylists();
  const { song } = useSongs();
  const old = status.plan;
  const [time, setTime] = useState(timeValue(old?.hour ?? 7, old?.minute ?? 0));
  const [days, setDays] = useState<number[]>(old?.days ?? []);
  // A choice is "kind:id", as one value for the list.
  const [pick, setPick] = useState(old ? `${old.kind}:${old.id}` : `station:${radio.channelId}`);
  const [busy, setBusy] = useState(false);

  const stations = radio.channels.length ? radio.channels.map((c) => ({ id: c.id, name: c.name })) : [{ id: radio.channelId, name: radio.channelName }];
  const mine = user ? (lists.data ?? []) : [];
  const values = new Set([...stations.map((c) => `station:${c.id}`), ...(user ? ["liked:"] : []), ...mine.map((p) => `playlist:${p.id}`), ...(song ? [`song:${song.id}`] : [])]);

  const act = async (work: () => Promise<WakeStatus>, done?: (s: WakeStatus) => void) => {
    setBusy(true);
    try {
      const s = await work();
      setStatus(s);
      done?.(s);
    } catch {
      toast.error("That did not work. Try again.");
    } finally {
      setBusy(false);
    }
  };
  const make = (): Omit<WakePlan, "on"> | null => {
    const t = readTime(time);
    if (!t) return null;
    const cut = pick.indexOf(":");
    const kind = pick.slice(0, cut) as WakeKind;
    const id = pick.slice(cut + 1);
    const base = { ...t, days: [...days].sort((a, b) => a - b), kind, id };
    // What it was set to before, when that is no longer in the list.
    if (!values.has(pick) && old) return { ...base, name: old.name, artist: old.artist, art: old.art, audio: old.audio };
    if (kind === "song" && song) return { ...base, name: song.title, artist: song.handle ? `@${song.handle}` : "", art: lockArt(song), audio: song.audio };
    if (kind === "liked") return { ...base, name: "Liked songs" };
    if (kind === "playlist") return { ...base, name: mine.find((p) => p.id === id)?.title ?? "Your playlist" };
    return { ...base, name: stations.find((c) => c.id === id)?.name ?? "ONUS Radio" };
  };
  const save = () => {
    const plan = make();
    if (!plan) return toast.error("Pick a time first.");
    void act(() => onusWake.set(plan), (s) => s.allowed && s.next && toast.success(`Set. ${whenText(s.next, Date.now())}.`));
  };

  if (status.ringing)
    return (
      <div className="px-4 pb-6 pt-2">
        <p className="text-lg font-semibold">Good morning. {old?.name ?? "ONUS Radio"} is on.</p>
        <div className="mt-4 grid grid-cols-2 gap-3">
          <Button disabled={busy} onClick={() => void act(() => onusWake.stop())}>
            Stop
          </Button>
          <Button variant="secondary" disabled={busy} onClick={() => void act(() => onusWake.snooze())}>
            Snooze 9 min
          </Button>
        </div>
      </div>
    );

  return (
    <div className="px-4 pb-6">
      {!status.allowed && (
        <div className="mb-4 rounded border-[1.5px] border-accent p-3">
          <p className="text-sm">Your phone has to let ONUS set alarms. Turn it on, then come back here.</p>
          <Button className="mt-3" onClick={() => void onusWake.openSettings().catch(() => toast.error("Open your phone's settings, then ONUS, then Alarms and reminders."))}>
            Open the setting
          </Button>
        </div>
      )}
      {status.allowed && status.next !== null && !status.notes && (
        <div className="mb-4 rounded border-[1.5px] border-line p-3">
          <p className="text-sm">Notifications are off, so Stop and Snooze only show here in the app.</p>
          <Button variant="secondary" className="mt-3" onClick={() => void onusWake.openSettings().catch(() => undefined)}>
            Turn them on
          </Button>
        </div>
      )}
      <label className="block text-sm font-semibold" htmlFor="wake-time">
        Time
      </label>
      <input id="wake-time" type="time" value={time} onChange={(e) => setTime(e.target.value)} className={cx(FIELD, "font-mono text-2xl [color-scheme:dark]")} />
      <fieldset className="mt-5">
        <legend className="text-sm font-semibold">
          Repeat <span className="font-normal text-fg-soft">{daysText(days)}</span>
        </legend>
        <div className="mt-2 grid grid-cols-7 gap-1.5">
          {DAY_NAMES.map((name, i) => {
            const on = days.includes(i + 1);
            return (
              <button
                key={name}
                type="button"
                aria-label={name}
                aria-pressed={on}
                onClick={() => setDays(on ? days.filter((d) => d !== i + 1) : [...days, i + 1])}
                className={cx(
                  "h-12 min-w-0 rounded border-[1.5px] text-base font-semibold focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent-ring",
                  on ? "border-accent bg-accent-soft text-accent-text" : "border-line text-fg",
                )}
              >
                {name[0]}
              </button>
            );
          })}
        </div>
      </fieldset>
      <label className="mt-5 block text-sm font-semibold" htmlFor="wake-what">
        What plays
      </label>
      <select id="wake-what" value={pick} onChange={(e) => setPick(e.target.value)} className={FIELD}>
        {old && !values.has(`${old.kind}:${old.id}`) && <option value={`${old.kind}:${old.id}`}>{old.name}</option>}
        <optgroup label="Radio">
          {stations.map((c) => (
            <option key={c.id} value={`station:${c.id}`}>
              {c.name}
            </option>
          ))}
        </optgroup>
        {song && (
          <optgroup label="The song in your player">
            <option value={`song:${song.id}`}>{song.title}</option>
          </optgroup>
        )}
        {user && (
          <optgroup label="Yours, shuffled">
            <option value="liked:">Liked songs</option>
            {mine.map((p) => (
              <option key={p.id} value={`playlist:${p.id}`}>
                {p.title}
              </option>
            ))}
          </optgroup>
        )}
      </select>
      <p className="mt-3 text-sm text-fg-soft">It starts quietly and gets louder over a minute, at your alarm volume. With no connection a soft tone plays instead.</p>
      <div className="mt-5 flex flex-wrap gap-3">
        <Button onClick={save} loading={busy}>
          {old?.on ? "Save" : "Turn on"}
        </Button>
        {old?.on && (
          <Button variant="secondary" disabled={busy} onClick={() => void act(() => onusWake.clear(), () => toast.success("Wake-up song off."))}>
            Turn off
          </Button>
        )}
      </div>
    </div>
  );
}
