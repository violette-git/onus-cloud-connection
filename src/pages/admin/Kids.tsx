/**
 * /admin/kids: the songs that wait for an owner's OK before a child can hear them (migration 20261231070000_onus_kids.sql).
 * One song at a time: listen, read the words, say what is in it and the youngest age, pick its cover, OK or pass.
 */
import { useEffect, useRef, useState, type ReactNode } from "react";
import { useQuery } from "@tanstack/react-query";
import { Pause, Play } from "lucide-react";
import { useToast } from "../../components/Toast";
import { Toggle } from "../../components/Field";
import { Button, Chip, cx } from "../../components/ui";
import { friendlyError } from "../../lib/errors";
import { useFlagSet } from "../../lib/features/admin";
import {
  KIDS_AGES, KIDS_SETS, KIDS_TOPICS, KIDS_UP, REPORT_WORDS, TOPIC_KEYS, adminKidsKey, fetchAdminKids, kidsFloor, ownPicture, topicsIn, useKidsArt, useKidsOff, useKidsOk, useKidsPass,
  type AdminKids, type KidsItem, type KidsSet, type KidsTopic,
} from "../../lib/features/kids";
import { aiLevelInfo } from "../../lib/tools";
import { AdminHeader, CapGate, EmptyLine, Loadable, Panel, Pill, PillTabs, RowButton, SongLink, UserLink, ago, useTab } from "./kit";
import "./kids.css";

const REASONS = ["Too grown-up for kids", "Sexual content", "Strong swearing", "Hate", "Self-harm", "The title or cover isn't right", "The words don't match the song"];
const TABS = ["waiting", "on", "passed"] as const;

export default function AdminKidsPage() {
  // Only ONUS owners decide these, and the database asks for the same.
  return (
    <CapGate cap="roles">
      <Body />
    </CapGate>
  );
}

function Body() {
  const q = useQuery({ queryKey: adminKidsKey, queryFn: fetchAdminKids });
  const tab = useTab("show", TABS, "waiting");
  return (
    <>
      <AdminHeader kicker="Admin" title="Kids" line="No child hears a song until you press OK. If its name, audio file or cover changes later, it goes off and comes back here." />
      <Loadable q={q} rows={5}>
        {(d) => (
          <div className="space-y-6">
            <Door d={d} />
            <PillTabs
              param="show"
              label="Songs to show"
              value={tab}
              options={[
                { value: "waiting", label: "Waiting", count: d.waiting.length },
                { value: "on", label: "Playing", count: d.on.length },
                { value: "passed", label: "Passed on", count: d.passed.length },
              ]}
            />
            {tab === "waiting" ? <Queue d={d} /> : <Decided items={tab === "on" ? d.on : d.passed} on={tab === "on"} />}
          </div>
        )}
      </Loadable>
    </>
  );
}

function Door({ d }: { d: AdminKids }) {
  const set = useFlagSet();
  const toast = useToast();
  return (
    <Panel title="ONUS Kids" id="kids-door" meta={<a className="link text-sm" href="/kids/">Open Kids</a>}>
      <Toggle
        label="Kids is open"
        checked={d.open}
        disabled={set.isPending}
        onChange={(enabled) => set.mutate({ key: "kids", enabled }, { onError: (e) => toast.error(friendlyError(e)) })}
        description={
          !d.open
            ? "Closed. Nothing plays there, and ONUS doesn't link to it."
            : d.on.length
              ? "Families can find it in the menu and at onus.social/kids."
              : "It has no songs yet, so ONUS doesn't link to it. The first song you OK opens it to every family. Have the lawyer look at the privacy page before that."
        }
      />
    </Panel>
  );
}

function Queue({ d }: { d: AdminKids }) {
  const [skipped, setSkipped] = useState<string[]>([]);
  const line = [...d.waiting].sort((a, b) => skipped.indexOf(a.id) - skipped.indexOf(b.id));
  const item = line[0];
  if (!item)
    return (
      <Panel title="All caught up" id="kids-empty">
        <EmptyLine>Songs show up here when an artist offers one, changes one, or a parent reports one.{d.asking > 0 && ` ${d.asking} more wait for the first artist's yes.`}</EmptyLine>
      </Panel>
    );
  // A new id or a new version of the song starts the check from the top.
  return <Check key={`${item.id}${item.track}${item.title}${item.words.length}`} item={item} more={line.length > 1} onSkip={() => setSkipped((x) => [...x.filter((y) => y !== item.id), item.id])} />;
}

function Art({ item, art, className }: { item: KidsItem; art: string; className?: string }) {
  const kit = useKidsArt();
  // The drawing is made from ONUS's own shapes; the title only gives a pattern one escaped letter.
  return <span className={cx("kids-art", className)} aria-hidden dangerouslySetInnerHTML={{ __html: kit ? kit.art({ id: item.id, title: item.title, art, cover: item.cover_url }) : "" }} />;
}

function Check({ item, more, onSkip }: { item: KidsItem; more: boolean; onSkip: () => void }) {
  const kit = useKidsArt();
  const toast = useToast();
  const ok = useKidsOk();
  const pass = useKidsPass();
  const found = topicsIn(item.words);
  const missed = found.filter((t) => !item.said_topics.includes(t));
  const [topics, setTopics] = useState<KidsTopic[]>(() => (item.age != null ? item.topics : [...new Set([...item.said_topics, ...found])]));
  const [picked, setPicked] = useState<number>(item.age ?? 0);
  const [sets, setSets] = useState<KidsSet[]>(item.sets);
  const [art, setArt] = useState(item.art);
  const [why, setWhy] = useState(REASONS[0]!);
  const [heard, setHeard] = useState(0);
  const floor = kidsFloor(item.said_age, topics);
  const age = Math.max(floor, picked);
  const highest = topics.find((t) => KIDS_TOPICS[t].floor === floor);
  const busy = ok.isPending || pass.isPending;
  const flip = <T,>(list: T[], x: T) => (list.includes(x) ? list.filter((y) => y !== x) : [...list, x]);
  const covers = [...(ownPicture(item.cover_url) ? [["cover", "The song's cover"]] : []), ["auto", "A pattern"], ...Object.entries(kit?.names ?? {})] as Array<[string, string]>;
  return (
    <div className="kids-check">
      <div className="kids-side">
        <Listen item={item} art={art} onHeard={setHeard} />
        <div>
          <SongLink id={item.id} title={item.title} className="text-2xl font-bold" />
          <p className="mt-1 flex flex-wrap items-center gap-2 text-fg-soft">
            <UserLink handle={item.handle}>{item.artist}</UserLink>
            {item.level && <Pill>{aiLevelInfo(item.level)?.label}</Pill>}
          </p>
        </div>
        <dl className="kids-facts">
          <dt>Artist says</dt>
          <dd>{KIDS_AGES[item.said_age]}</dd>
          <dt>In it</dt>
          <dd>{item.said_topics.length ? item.said_topics.map((t) => KIDS_TOPICS[t].name).join(", ") : "Nothing to mention"}</dd>
          {item.from_title && (
            <>
              <dt>Made from</dt>
              <dd>
                {item.from_title}, {item.from_handle ? `@${item.from_handle} said yes` : "their own song"}
              </dd>
            </>
          )}
          <dt>You heard</dt>
          <dd>{heard > 0.97 ? "All of it" : `${Math.round(heard * 100)}%`}</dd>
          <dt>Offered</dt>
          <dd>{ago(item.at)}</dd>
        </dl>
      </div>
      <div className="space-y-6">
        {item.report_reason && (
          <Note>
            <b>A parent reported this: {REPORT_WORDS[item.report_reason] ?? "something else"}.</b> {item.state === "reported" ? "It's off for every family until you decide." : "You already looked at it lately, so it still plays."}
          </Note>
        )}
        {item.state === "changed" && (
          <Note>
            <b>This song changed after you said OK, so it's off.</b> {item.was && item.was !== item.title ? `It was called "${item.was}".` : item.track ? "Its audio file or cover is new." : "Its audio file can't play right now."}
          </Note>
        )}
        {item.second_look && <Note><b>The artist asks for one more look.</b> {item.why ? `Last time: ${item.why}.` : ""}</Note>}
        <Panel title="The words" id="kids-words">
          <p className="kids-words">{item.words ? <Marked words={item.words} /> : "The artist says there are no words in this one."}</p>
          {missed.length > 0 && (
            <Note className="mt-4">
              <b>The artist didn't mention {missed.map((t) => KIDS_TOPICS[t].name.toLowerCase()).join(" or ")}.</b> Check whether the marked words mean that.
            </Note>
          )}
        </Panel>
        <Panel title="What's in it" id="kids-topics">
          <div className="flex flex-wrap gap-2" role="group" aria-label="What's in it">
            {TOPIC_KEYS.map((t) => (
              <Chip key={t} className="kids-chip" selected={topics.includes(t)} onClick={() => setTopics((x) => flip(x, t))}>
                {KIDS_TOPICS[t].name}
              </Chip>
            ))}
          </div>
        </Panel>
        <Panel title="Youngest age" id="kids-ages">
          <div className="kids-ages" role="group" aria-label="Youngest age">
            {KIDS_AGES.map((a, i) => (
              <button key={a} type="button" aria-pressed={age === i} disabled={i < floor} onClick={() => setPicked(i)}>
                {a}
              </button>
            ))}
          </div>
          {floor > 0 && (
            <p className="mt-3 text-sm text-fg-muted">{floor > item.said_age && highest ? `${KIDS_TOPICS[highest].name} starts at ${KIDS_AGES[floor]}.` : `The artist said ${KIDS_AGES[item.said_age]}, so it can't go younger.`}</p>
          )}
        </Panel>
        <Panel title="Where it goes" id="kids-sets">
          <div className="flex flex-wrap gap-2" role="group" aria-label="Where it goes">
            {KIDS_SETS.map(([k, name]) => (
              <Chip key={k} className="kids-chip" selected={sets.includes(k)} onClick={() => setSets((x) => flip(x, k))}>
                {name}
              </Chip>
            ))}
          </div>
        </Panel>
        <Panel title="Its cover in Kids" id="kids-cover">
          <div className="kids-covers" role="group" aria-label="Its cover in Kids">
            {covers.map(([k, name]) => (
              <button key={k} type="button" aria-pressed={art === k} aria-label={name} title={name} onClick={() => setArt(k)}>
                <Art item={item} art={k} />
              </button>
            ))}
          </div>
          {item.cover_url && !ownPicture(item.cover_url) && <p className="mt-3 text-sm text-fg-muted">The song's own cover is kept by another website, so Kids doesn't show it. That way no other company hears from a child's phone.</p>}
        </Panel>
        <div>
          <div className="flex flex-wrap items-center gap-4">
            <Button
              size="lg"
              loading={ok.isPending}
              disabled={busy || !sets.length || !item.track}
              onClick={() => ok.mutate({ item, age, topics, sets, art }, { onSuccess: () => toast.success(`"${item.title}" now plays for ${KIDS_UP[age]}.`), onError: (e) => toast.error(friendlyError(e)) })}
            >
              OK for {KIDS_UP[age]}
            </Button>
            {more && (
              <Button variant="ghost" disabled={busy} onClick={onSkip}>
                Decide later
              </Button>
            )}
          </div>
          {!sets.length && <p className="mt-3 text-sm text-fg-muted">Pick where it goes first.</p>}
          {!item.track && <p className="mt-3 text-sm text-fg-muted">Its audio file can't play right now: it was taken off, marked explicit, or waits for the artist.</p>}
        </div>
        <Panel title="Not for kids?" id="kids-pass">
          <div className="flex gap-3">
            <select className="input min-w-0 flex-1" aria-label="Reason to pass" value={why} onChange={(e) => setWhy(e.target.value)}>
              {REASONS.map((r) => (
                <option key={r}>{r}</option>
              ))}
            </select>
            <Button variant="secondary" loading={pass.isPending} disabled={busy} onClick={() => pass.mutate({ id: item.id, why }, { onSuccess: () => toast.show(`Passed on "${item.title}".`), onError: (e) => toast.error(friendlyError(e)) })}>
              Pass
            </Button>
          </div>
        </Panel>
      </div>
    </div>
  );
}

const Note = ({ children, className }: { children: ReactNode; className?: string }) => <p className={cx("kids-note", className)}>{children}</p>;

/** The song's words, with the ones that hint at a topic marked. */
function Marked({ words }: { words: string }) {
  const any = new RegExp(`(${TOPIC_KEYS.map((t) => KIDS_TOPICS[t].look.source).join("|")})`, "gi");
  const out: ReactNode[] = [];
  let at = 0;
  for (const m of words.matchAll(any)) {
    out.push(words.slice(at, m.index), <mark key={m.index}>{m[0]}</mark>);
    at = m.index! + m[0].length;
  }
  return <>{[...out, words.slice(at)]}</>;
}

function Listen({ item, art, onHeard }: { item: KidsItem; art: string; onHeard: (part: number) => void }) {
  const el = useRef<HTMLAudioElement>(null);
  const [on, setOn] = useState(false);
  const [at, setAt] = useState(0);
  const heard = useRef<Set<number>>(new Set());
  useEffect(() => () => el.current?.pause(), []);
  const src = item.audio && /^radio\/[0-9a-z._-]+$/i.test(item.audio) ? `/radio/audio/${item.audio.slice(6)}` : undefined;
  const long = item.ms ? item.ms / 1000 : 0;
  return (
    <div>
      <button type="button" className="kids-listen" disabled={!src} aria-label={`${on ? "Pause" : "Play"} ${item.title}`} onClick={() => (on ? el.current?.pause() : void el.current?.play().catch(() => undefined))}>
        <Art item={item} art={art} />
        <b>{on ? <Pause aria-hidden /> : <Play aria-hidden />}</b>
      </button>
      <input
        type="range" className="kids-seek" min={0} max={1000} value={long ? Math.round((at / long) * 1000) : 0} aria-label="Place in the song" disabled={!src || !long}
        onChange={(e) => el.current && (el.current.currentTime = (Number(e.target.value) / 1000) * long)}
      />
      <audio
        ref={el} src={src} preload="none" onPlay={() => setOn(true)} onPause={() => setOn(false)}
        onTimeUpdate={(e) => {
          const t = e.currentTarget.currentTime;
          setAt(t);
          if (long) {
            heard.current.add(Math.floor((t / long) * 100));
            onHeard(Math.min(1, heard.current.size / 100));
          }
        }}
      />
    </div>
  );
}

function Decided({ items, on }: { items: KidsItem[]; on: boolean }) {
  const off = useKidsOff();
  const toast = useToast();
  if (!items.length)
    return (
      <Panel title={on ? "Playing" : "Passed on"} id="kids-none">
        <EmptyLine>None yet.</EmptyLine>
      </Panel>
    );
  return (
    <ul className="kids-rows">
      {items.map((x) => (
        <li key={x.id}>
          <Art item={x} art={x.art} />
          <div className="min-w-0">
            <SongLink id={x.id} title={x.title} className="font-semibold" />
            <p className="text-sm text-fg-muted">
              {x.artist}. {on ? `For ${KIDS_UP[x.age ?? 0]}${x.topics.length ? `, has ${x.topics.map((t) => KIDS_TOPICS[t].name.toLowerCase()).join(", ")}` : ""}` : x.why}
            </p>
          </div>
          {!(x.why === "The first artist said no") && (
            <RowButton disabled={off.isPending} onClick={() => off.mutate(x.id, { onSuccess: () => toast.show(on ? "It's off, and back in the waiting list." : "It's back in the waiting list."), onError: (e) => toast.error(friendlyError(e)) })}>
              {on ? "Take off" : "Check again"}
            </RowButton>
          )}
        </li>
      ))}
    </ul>
  );
}
