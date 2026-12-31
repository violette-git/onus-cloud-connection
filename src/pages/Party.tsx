/** /parties/:id: the music everyone hears together, who is here, and the chat. */
import { useCallback, useEffect, useRef, useState, type FormEvent } from "react";
import { Link, useNavigate, useParams } from "react-router-dom";
import { Check, Flag, Pause, Play, Send, Trash2 } from "lucide-react";
import { useAuth } from "../auth/AuthProvider";
import { Avatar } from "../components/Avatar";
import { SongCoverPlate } from "../components/CoverPlate";
import { ConfirmDialog } from "../components/Dialog";
import { FormError } from "../components/Field";
import { MadeTags } from "../components/MadeTags";
import { ReportButton } from "../components/ReportButton";
import { ShareButton } from "../components/ShareButton";
import { EmptyState, ErrorState, PageLoading } from "../components/States";
import { MessageMenus } from "../components/talk/MessageMenu";
import { Marks, MessageRow, MoreButton, Quote, TalkBar, TalkHint } from "../components/talk/MessageRow";
import { TalkProvider, useTalk, type TalkItem } from "../components/talk/useTalk";
import { SignInCard, useRun } from "../components/Together";
import { useToast } from "../components/Toast";
import { Button, ButtonLink, cx } from "../components/ui";
import { friendlyError } from "../lib/errors";
import { clock } from "../lib/features/guessLogic";
import { answerMessage } from "../lib/features/messageActions";
import { audioUrl } from "../lib/features/radioClock";
import { whenText } from "../lib/features/radioHours";
import { addSaid, clockGap, comeParty, endParty, lookParty, offBeat, partySpot, reportTogether, sayParty, soonText, type PartyLook, type PartyMessage } from "../lib/features/together";
import { displayName } from "../lib/format";
import { usePlaySource } from "../lib/usePlayLock";
import { field } from "./Parties";

export default function PartyPage() {
  const { id = "" } = useParams();
  const { user } = useAuth();
  const [look, setLook] = useState<PartyLook | null>(null);
  const [said, setSaid] = useState<PartyMessage[]>([]);
  const [error, setError] = useState<unknown>(null);
  const [gap, setGap] = useState(0);
  const last = useRef(0);
  const uid = user?.id ?? "";

  const refresh = useCallback(async () => {
    const asked = Date.now();
    try {
      const p = await lookParty(id, last.current);
      setGap(clockGap(p.now_ms, asked, Date.now()));
      setLook(p);
      setSaid((have) => {
        const all = addSaid(have, p.chat, p.gone);
        last.current = Math.max(last.current, ...p.chat.map((m) => m.id));
        return all;
      });
      setError(null);
    } catch (err) {
      setError(err);
    }
  }, [id]);
  useEffect(() => {
    last.current = 0;
    setSaid([]);
    setLook(null);
    void refresh();
  }, [refresh, uid]);
  // Often while the chat is open and the page is in front, seldom otherwise.
  const quick = Boolean(look?.chat_open);
  useEffect(() => {
    const t = window.setInterval(() => document.visibilityState === "visible" && void refresh(), quick ? 4000 : 20_000);
    // A look brings what changed in the last minute. Away for longer: read the whole chat again.
    let left = 0;
    const back = () => {
      if (document.visibilityState !== "visible") left = Date.now();
      else if (left && Date.now() - left > 40_000) {
        last.current = 0;
        void refresh();
      }
    };
    document.addEventListener("visibilitychange", back);
    return () => {
      window.clearInterval(t);
      document.removeEventListener("visibilitychange", back);
    };
  }, [refresh, quick]);

  if (!look)
    return error ? (
      <div className="container-onus py-16">
        {/over or was called off/.test(friendlyError(error)) ? (
          <EmptyState title="This party is over" body="It ended or was called off." action={<ButtonLink to="/parties">See other parties</ButtonLink>} />
        ) : (
          <ErrorState error={error} onRetry={() => void refresh()} />
        )}
      </div>
    ) : (
      <PageLoading />
    );
  return (
    <div className="container-onus py-10 sm:py-14">
      <Link to="/parties" className="font-mono text-xs font-semibold uppercase text-fg-muted hover:text-fg">
        Listening parties
      </Link>
      <div className="mt-6 grid gap-10 lg:grid-cols-[minmax(0,1.2fr)_minmax(0,1fr)]">
        <Room look={look} gap={gap} onChange={refresh} />
        <ChatBox look={look} said={said} onChange={refresh} hide={(key) => setSaid((x) => x.filter((m) => m.key !== key))} />
      </div>
    </div>
  );
}

function Room({ look, gap, onChange }: { look: PartyLook; gap: number; onChange: () => Promise<void> }) {
  const { user } = useAuth();
  const navigate = useNavigate();
  const audio = useRef<HTMLAudioElement>(null);
  const [on, setOn] = useState(false);
  const [now, setNow] = useState(() => Date.now());
  const [failed, setFailed] = useState<string | null>(null);
  const [ending, setEnding] = useState(false);
  const { busy, error, run } = useRun(onChange);
  const stop = useCallback(() => {
    audio.current?.pause();
    setOn(false);
  }, []);
  const { claim, release } = usePlaySource("party", stop);
  useEffect(() => () => release(), [release]);
  useEffect(() => {
    const t = window.setInterval(() => setNow(Date.now()), 500);
    return () => window.clearInterval(t);
  }, []);
  const spot = partySpot(look.list, look.start_ms, now + gap);
  const song = look.list[spot.index];
  const src = song?.audio_key ? audioUrl(song.audio_key) : null;

  // Keeps this device on the party's second. The clock decides, never the player.
  useEffect(() => {
    const a = audio.current;
    if (!a || !on) return;
    if (spot.state === "over") return stop();
    if (spot.state !== "on" || !src) return;
    if (a.dataset.src !== src) {
      a.dataset.src = src;
      a.src = src;
    }
    if (spot.offset < 0) return a.paused ? undefined : a.pause();
    if (a.readyState >= 1 && offBeat(a.currentTime, spot.offset)) a.currentTime = spot.offset;
    if (a.paused && !a.ended)
      a.play().then(
        () => setFailed(null),
        (err: Error) => err.name === "NotAllowedError" && (setOn(false), setFailed("Press once more to start the sound.")),
      );
  });
  const press = () => {
    if (on) return stop();
    setFailed(null);
    claim();
    // Inside the press, so a phone lets the later songs start by themselves too.
    const a = audio.current;
    if (a && src) {
      a.dataset.src = src;
      a.src = src;
      void a.play().catch(() => undefined);
      if (spot.state === "before") a.pause();
    }
    setOn(true);
  };
  return (
    <section aria-label={look.title} className="min-w-0">
      <audio ref={audio} data-onus-radio="" preload="auto" />
      <p className="font-mono text-xs font-semibold uppercase text-fg-muted" data-testid="party-state">
        {spot.state === "before" ? `Starts ${soonText(look.start_ms - now - gap)}` : spot.state === "on" ? "On now" : "It's over"}
      </p>
      <h1 className="mt-2 text-3xl font-[800] leading-tight [overflow-wrap:anywhere] sm:text-4xl">{look.title}</h1>
      <p className="mt-2 text-fg-muted">
        With{" "}
        <Link to={`/u/${look.host.handle}`} className="link">
          {displayName(look.host)}
        </Link>
        {spot.state === "before" && <>, {whenText(look.starts_at, now)}</>}
      </p>
      {song && spot.state !== "over" && (
        <div className="card mt-6 p-4 sm:p-5">
          <div className="flex items-center gap-4">
            <SongCoverPlate song={song} title={song.title} tags={false} className="w-20 shrink-0 sm:w-28" />
            <div className="min-w-0 flex-1">
              <p className="font-mono text-xs text-fg-muted">
                {spot.state === "before" ? "First up" : `Song ${spot.index + 1} of ${look.list.length}`}
              </p>
              <Link to={`/songs/${song.id}`} className="line-clamp-2 text-lg font-[750] leading-snug [overflow-wrap:anywhere] hover:underline">
                {song.title}
              </Link>
              <Link to={`/u/${song.handle}`} className="block truncate font-mono text-sm text-fg-muted hover:underline">
                @{song.handle}
              </Link>
              <MadeTags id={song.id} song={song} />
            </div>
          </div>
          {spot.state === "on" && (
            <div className="mt-4 flex items-center gap-3 font-mono text-xs tabular-nums text-fg-muted">
              <span>{clock(Math.max(0, spot.offset) * 1000)}</span>
              <span className="h-1.5 flex-1 overflow-hidden rounded-full bg-ink-600" aria-hidden>
                <span className="block h-full bg-accent" style={{ width: `${Math.max(0, Math.min(100, (spot.offset / (song.duration_ms / 1000)) * 100))}%` }} />
              </span>
              <span>{clock(song.duration_ms)}</span>
            </div>
          )}
          <Button className="mt-4 w-full" onClick={press} aria-pressed={on}>
            {on ? <Pause className="h-5 w-5" aria-hidden /> : <Play className="h-5 w-5" aria-hidden />} {on ? "Leave the music" : spot.state === "before" ? "Be ready when it starts" : "Listen together"}
          </Button>
          {failed && <p className="mt-3 text-sm text-warn">{failed}</p>}
        </div>
      )}
      <div className="mt-6 flex flex-wrap items-center gap-3">
        <span className="flex -space-x-2">
          {look.people.slice(0, 8).map((p) => (
            <Avatar key={p.id} profile={p} size="sm" />
          ))}
        </span>
        <span className="text-sm text-fg-muted">
          {look.here} {look.here === 1 ? "person" : "people"} here
        </span>
      </div>
      <div className="mt-5 flex flex-wrap items-center gap-3">
        <ShareButton path={`/parties/${look.id}`} label="Copy the link" />
        {spot.state === "before" && user && !look.mine && (
          <Button size="sm" variant={look.coming ? "primary" : "secondary"} aria-pressed={look.coming} loading={busy === "come"} onClick={() => void run("come", () => comeParty(look.id, !look.coming))}>
            {look.coming ? "You're coming" : "I'm coming"}
          </Button>
        )}
        {look.mine ? (
          <Button size="sm" variant="ghost" onClick={() => setEnding(true)}>
            Call it off
          </Button>
        ) : (
          <ReportButton onSend={(reason) => reportTogether("party", look.id, reason).then(() => undefined)} />
        )}
      </div>
      <FormError message={error} />
      <h2 className="mt-8 text-lg font-[750]">The songs</h2>
      <ol className="mt-3 divide-y divide-ink-600 border-y border-ink-600">
        {look.list.map((s, i) => (
          <li key={s.id} className={cx("flex items-center gap-3 py-2", spot.state === "on" && i === spot.index ? "font-semibold" : "text-fg-soft")} aria-current={spot.state === "on" && i === spot.index ? "true" : undefined}>
            <span className="w-6 shrink-0 text-center font-mono text-sm tabular-nums text-fg-muted">{i + 1}</span>
            <span className="min-w-0 flex-1 truncate">{s.title}</span>
            <span className="font-mono text-xs tabular-nums text-fg-muted">{clock(s.duration_ms)}</span>
          </li>
        ))}
      </ol>
      <ConfirmDialog
        open={ending}
        onClose={() => setEnding(false)}
        onConfirm={() => void run("end", async () => { await endParty(look.id); navigate("/parties"); })}
        title="Call this party off?"
        description="The party and its chat go away for everyone."
        confirmLabel="Call it off"
        danger
        loading={busy === "end"}
        error={error}
      />
    </section>
  );
}

function ChatBox({ look, said, onChange, hide }: { look: PartyLook; said: PartyMessage[]; onChange: () => Promise<void>; hide: (key: string) => void }) {
  const { user } = useAuth();
  const toast = useToast();
  const [text, setText] = useState("");
  const [trouble, setTrouble] = useState<string | null>(null);
  const box = useRef<HTMLOListElement>(null);
  const { busy, error, run } = useRun(onChange);
  const newest = said[said.length - 1]?.id;
  // Follows the newest message, unless the reader scrolled up.
  useEffect(() => {
    const b = box.current;
    if (b && b.scrollHeight - b.scrollTop - b.clientHeight < 240) b.scrollTop = b.scrollHeight;
  }, [newest]);
  const flag = async (key: string) => {
    try {
      await reportTogether("party_message", key, "Reported from a listening party");
      hide(key);
      toast.show("Reported. You won't see it anymore.");
    } catch (err) {
      toast.show(friendlyError(err));
    }
  };
  const talk = useTalk("party", Boolean(user) && look.chat_open, onChange, (item) =>
    item.mine
      ? []
      : look.mine
        ? [{ label: "Take it off", icon: <Trash2 className="h-[1.15rem] w-[1.15rem]" aria-hidden />, run: () => talk.ask(item), danger: true }]
        : [{ label: "Report", icon: <Flag className="h-[1.15rem] w-[1.15rem]" aria-hidden />, run: () => void flag(item.id), danger: true }],
  );
  const editing = talk.editing;
  const items = new Map(said.map((m): [string, TalkItem] => [m.key, { id: m.key, body: m.body, mine: m.who.id === user?.id, name: displayName(m.who), marks: m.marks ?? [] }]));
  const send = async (e: FormEvent) => {
    e.preventDefault();
    if (editing) return setTrouble(await talk.save());
    const words = text.trim();
    const to = talk.replyTo;
    if (!words || !(await run("say", () => (to ? answerMessage("party", look.id, words, null, to.id) : sayParty(look.id, words))))) return;
    setText("");
    talk.clear();
  };
  return (
    <TalkProvider value={talk}>
    <section aria-labelledby="chat-h" className="flex min-w-0 flex-col">
      <h2 id="chat-h" className="text-xl font-[750]">
        Chat
      </h2>
      {!user ? (
        <SignInCard text="The music is for everyone. Sign in to read along and say something." cta="Sign in to chat" />
      ) : (
        <>
          <ol ref={box} className="mt-4 max-h-[60vh] min-h-40 flex-1 space-y-3 overflow-y-auto overflow-x-hidden border-y border-ink-600 py-4" aria-live="polite" data-testid="party-chat">
            {said.length === 0 && <li className="text-sm text-fg-muted">{look.chat_open ? "Say the first word." : "The chat opens 15 minutes before the party."}</li>}
            {said.map((m) => {
              const item = items.get(m.key)!;
              return (
                <li key={m.id}>
                  <MessageRow item={item}>
                  <div className="flex w-full items-start gap-3">
                  <Avatar profile={m.who} size="sm" />
                  <div className="min-w-0 flex-1">
                    <Link to={`/u/${m.who.handle}`} className="font-mono text-xs font-semibold text-fg-muted hover:underline">
                      @{m.who.handle}
                    </Link>
                    {m.reply && <Quote parent={items.get(m.reply)} />}
                    <p className="[overflow-wrap:anywhere]">
                      {m.body}
                      {m.edited && <span className="ml-1.5 text-xs text-fg-muted">(edited)</span>}
                    </p>
                    <Marks item={item} className="mt-1.5" />
                  </div>
                  <MoreButton item={item} />
                  </div>
                  </MessageRow>
                </li>
              );
            })}
          </ol>
          {look.chat_open && (
            <form onSubmit={send} className="mt-3">
              <TalkBar />
              <div className="flex items-end gap-2">
              <label className="min-w-0 flex-1 text-sm font-semibold">
                <span className="sr-only">Your message</span>
                <input ref={talk.box} value={editing ? editing.text : text} maxLength={280} onChange={(e) => (editing ? talk.setText(e.target.value) : setText(e.target.value))} onKeyDown={(e) => e.key === "Escape" && talk.clear()} placeholder="Say something" autoComplete="off" className={field} />
              </label>
              <Button type="submit" loading={busy === "say"} disabled={!(editing ? editing.text : text).trim()} aria-label={editing ? "Save" : "Send"} className="h-12 w-12 !px-0">
                {editing ? <Check className="h-5 w-5" aria-hidden /> : <Send className="h-5 w-5" aria-hidden />}
              </Button>
              </div>
            </form>
          )}
          <TalkHint show={said.length > 0} />
          <FormError message={trouble ?? error} />
          <MessageMenus />
        </>
      )}
    </section>
    </TalkProvider>
  );
}
