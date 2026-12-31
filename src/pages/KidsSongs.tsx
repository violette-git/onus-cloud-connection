/** /kids-songs: an artist offers songs for ONUS Kids, takes them off, and answers artists who want to make a kids' version of theirs. */
import { useState, type FormEvent } from "react";
import { Link } from "react-router-dom";
import { useMutation, useQueryClient } from "@tanstack/react-query";
import { PageHeader } from "../components/Cards";
import { CoverPlate } from "../components/CoverPlate";
import { FieldShell, FormError, TextArea, TextField, Toggle } from "../components/Field";
import { EmptyState, ErrorState, SkeletonCards } from "../components/States";
import { useToast } from "../components/Toast";
import { Button, ButtonLink, Chip } from "../components/ui";
import { friendlyError } from "../lib/errors";
import {
  KIDS_AGES, KIDS_TOPICS, KIDS_UP, TOPIC_KEYS, kidsAnswer, kidsOffer, kidsSecondLook, kidsTakeOff, myKidsKey, songAt, useMyKids, type KidsState, type KidsTopic, type MyKidsSong,
} from "../lib/features/kids";

const STATE: Record<KidsState, string> = {
  asking: "Waiting for the first artist", waiting: "Waiting to be checked", on: "Playing in Kids", passed: "Not for Kids", reported: "Off while we check a report", changed: "Changed, so it's off until we check it again",
};

export default function KidsSongsPage() {
  const q = useMyKids(true);
  const qc = useQueryClient();
  const toast = useToast();
  const [open, setOpen] = useState<string | null>(null);
  const again = () => void qc.invalidateQueries({ queryKey: myKidsKey });
  const fail = (e: unknown) => toast.error(friendlyError(e));
  const off = useMutation({ mutationFn: kidsTakeOff, onSuccess: () => (toast.success("It's off the kids' side now."), again()), onError: fail });
  const second = useMutation({ mutationFn: kidsSecondLook, onSuccess: () => (toast.success("Someone will take one more look."), again()), onError: fail });
  const answer = useMutation({ mutationFn: kidsAnswer, onSuccess: (_d, v) => (toast.success(v.yes ? "They can put it in Kids now, once ONUS has checked it." : "It won't play in Kids."), again()), onError: fail });
  const d = q.data;
  return (
    <div className="container-onus max-w-4xl py-12 sm:py-16">
      <PageHeader title="Your songs, for kids" description="ONUS Kids is a player for children with no account and no messages. Offer the songs you want kids to hear. A person at ONUS checks each one before it plays." />
      {q.isLoading ? (
        <SkeletonCards className="mt-10" />
      ) : q.isError || !d ? (
        <ErrorState className="mt-10" error={q.error} onRetry={() => void q.refetch()} />
      ) : (
        <>
          {d.asks.length > 0 && (
            <section className="mt-10 space-y-4" aria-label="Artists asking you">
              {d.asks.map((a) => (
                <div key={a.id} className="card p-5 sm:p-6">
                  <h2 className="text-lg font-semibold">{a.yes ? `You said yes to ${a.name}` : `${a.name} is asking`}</h2>
                  <p className="mt-2 text-fg-soft">
                    <Link to={`/songs/${a.id}`} className="link">
                      {a.title}
                    </Link>{" "}
                    is a kids' version of your song {a.from_title}.{!a.yes && " It can't go in Kids without your yes."}
                  </p>
                  <div className="mt-4 flex flex-wrap gap-3">
                    {!a.yes && (
                      <Button loading={answer.isPending} onClick={() => answer.mutate({ song: a.id, yes: true })}>
                        Yes, they can
                      </Button>
                    )}
                    <Button variant="secondary" disabled={answer.isPending} onClick={() => answer.mutate({ song: a.id, yes: false })}>
                      {a.yes ? "Take my yes back" : "No"}
                    </Button>
                  </div>
                </div>
              ))}
            </section>
          )}
          {d.songs.length === 0 ? (
            <EmptyState className="mt-10" title="No song files yet" body="A song needs its own audio file on ONUS before it can go in Kids." action={<ButtonLink to="/songs/new">Add songs</ButtonLink>} />
          ) : (
            <>
              <p className="mt-10 text-fg-muted">
                Made a kids' version of a song?{" "}
                <Link to="/songs/new" className="link">
                  Add it like any other song
                </Link>
                , then offer it here.
              </p>
              <ul className="mt-5 divide-y divide-ink-600 border-y border-ink-600">
                {d.songs.map((s) => (
                  <Row
                    key={s.id}
                    s={s}
                    mine={d.songs}
                    open={open === s.id}
                    busy={off.isPending || second.isPending}
                    onOpen={(v) => setOpen(v ? s.id : null)}
                    onOff={() => off.mutate(s.id)}
                    onSecond={() => second.mutate(s.id)}
                    onSent={(state) => {
                      setOpen(null);
                      toast.success(state === "asking" ? "We asked the first artist. It can be checked once they say yes." : "Sent to be checked.");
                      again();
                    }}
                  />
                ))}
              </ul>
            </>
          )}
        </>
      )}
    </div>
  );
}

function Row({ s, mine, open, busy, onOpen, onOff, onSecond, onSent }: { s: MyKidsSong; mine: MyKidsSong[]; open: boolean; busy: boolean; onOpen: (v: boolean) => void; onOff: () => void; onSecond: () => void; onSent: (state: string) => void }) {
  const older = s.status === "on" && s.age != null && s.said_age != null && s.age > s.said_age;
  const can = s.file && !s.explicit;
  return (
    <li className="py-4">
      <div className="flex flex-wrap items-center gap-x-4 gap-y-3">
        <CoverPlate seed={s.id} title={s.title} coverUrl={s.cover_url} className="h-14 w-14 shrink-0" />
        <div className="min-w-0 flex-1 basis-48">
          <Link to={`/songs/${s.id}`} className="block truncate font-semibold hover:underline">
            {s.title}
          </Link>
          <p className="text-sm text-fg-muted">
            {s.status ? (
              <>
                <span className={s.status === "on" ? "text-accent-text" : "text-fg-soft"}>{STATE[s.status]}</span>
                {s.status === "on" && s.age != null && `, for ${KIDS_UP[s.age]}`}
              </>
            ) : s.explicit ? (
              "Marked explicit, so it can't go in Kids"
            ) : s.file ? (
              "Not offered"
            ) : (
              "Its audio file still needs your confirmation on the song's page"
            )}
          </p>
          {s.from_title && <p className="text-sm text-fg-muted">Kids' version of {s.from_title}{s.from_handle ? ` by @${s.from_handle}` : ""}</p>}
          {older && <p className="text-sm text-fg-muted">You said {KIDS_AGES[s.said_age!]}. ONUS set it higher because of what's in it.</p>}
          {s.status === "passed" && s.why && <p className="text-sm text-fg-muted">{s.why}</p>}
        </div>
        <div className="flex flex-wrap gap-2">
          {(older || s.status === "passed") && !s.second_used && s.why !== "The first artist said no" && (
            <Button size="sm" variant="ghost" disabled={busy} onClick={onSecond}>
              Ask for a second look
            </Button>
          )}
          {s.status ? (
            <Button size="sm" variant="secondary" disabled={busy} onClick={onOff}>
              Take it off
            </Button>
          ) : (
            can && (
              <Button size="sm" variant={open ? "ghost" : "secondary"} aria-expanded={open} onClick={() => onOpen(!open)}>
                {open ? "Close" : "Offer it for kids"}
              </Button>
            )
          )}
        </div>
      </div>
      {open && !s.status && <OfferForm s={s} mine={mine} onSent={onSent} />}
    </li>
  );
}

function OfferForm({ s, mine, onSent }: { s: MyKidsSong; mine: MyKidsSong[]; onSent: (state: string) => void }) {
  const [age, setAge] = useState<number | null>(null);
  const [topics, setTopics] = useState<KidsTopic[]>([]);
  const [words, setWords] = useState(s.lyrics);
  const [noWords, setNoWords] = useState(false);
  const [from, setFrom] = useState<"none" | "mine" | "other">("none");
  const [mineId, setMineId] = useState("");
  const [link, setLink] = useState("");
  const [isMine, setIsMine] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const others = mine.filter((x) => x.id !== s.id);
  const send = useMutation({
    mutationFn: async () => {
      let first: string | null = null;
      if (from === "mine") first = mineId || null;
      if (from === "other") first = (await songAt(link))?.id ?? null;
      if (from !== "none" && !first) throw new Error(from === "mine" ? "Pick the song you made it from." : "Paste the ONUS link of the first song. If it isn't on ONUS, we can't ask its artist, so this version can't go in Kids.");
      return kidsOffer({ song: s.id, age: age!, topics, words, noWords, mine: isMine, from: first });
    },
    onSuccess: onSent,
    onError: (e) => setError(friendlyError(e)),
  });
  const submit = (e: FormEvent) => {
    e.preventDefault();
    const bad = age == null ? "Pick the youngest age it suits." : !noWords && words.trim().length < 10 ? "Add all the words, or say there are none." : !isMine ? "Only the artist can offer a song, so tick that it's yours." : null;
    setError(bad);
    if (!bad) send.mutate();
  };
  return (
    <form onSubmit={submit} className="card mt-5 space-y-6 p-5 sm:p-6" aria-label={`Offer ${s.title} for kids`}>
      <FieldShell id="kids-age" label="Youngest age it suits">
        <div className="flex flex-wrap gap-2" role="group" aria-label="Youngest age it suits">
          {KIDS_AGES.map((a, i) => (
            <Chip key={a} selected={age === i} onClick={() => setAge(i)}>
              {a}
            </Chip>
          ))}
        </div>
      </FieldShell>
      <FieldShell id="kids-in" label="What's in it, if anything">
        <div className="flex flex-wrap gap-2" role="group" aria-label="What's in it">
          {TOPIC_KEYS.map((t) => (
            <Chip key={t} selected={topics.includes(t)} onClick={() => setTopics((x) => (x.includes(t) ? x.filter((y) => y !== t) : [...x, t]))}>
              {KIDS_TOPICS[t].name}
            </Chip>
          ))}
        </div>
      </FieldShell>
      {!noWords && <TextArea label="All the words" hint="ONUS checks them, and kids can read along in the player." rows={7} maxLength={12000} value={words} onChange={(e) => setWords(e.target.value)} />}
      <Toggle label="There are no words in this song" checked={noWords} onChange={setNoWords} />
      <FieldShell id="kids-from" label="Is it a kids' version of another song?">
        <div className="flex flex-wrap gap-2" role="group" aria-label="Is it a kids' version of another song?">
          {([["none", "No"], ["mine", "Yes, of one of mine"], ["other", "Yes, of another artist's"]] as const).map(([k, t]) => (
            <Chip key={k} selected={from === k} onClick={() => setFrom(k)}>
              {t}
            </Chip>
          ))}
        </div>
      </FieldShell>
      {from === "mine" && (
        <label className="block text-sm font-medium">
          Which one
          <select className="input mt-2" value={mineId} onChange={(e) => setMineId(e.target.value)}>
            <option value="">Pick a song</option>
            {others.map((x) => (
              <option key={x.id} value={x.id}>
                {x.title}
              </option>
            ))}
          </select>
        </label>
      )}
      {from === "other" && <TextField label="The first song's link on ONUS" hint="We ask that artist first. It can't be checked or played until they say yes." value={link} onChange={(e) => setLink(e.target.value)} placeholder="https://onus.social/songs/..." />}
      <label className="flex cursor-pointer items-start gap-3 text-sm">
        <input type="checkbox" className="mt-0.5 h-5 w-5 shrink-0 accent-[#D7FF3F]" checked={isMine} onChange={(e) => setIsMine(e.target.checked)} />
        <span>This is my song, and ONUS may play it and show its words in ONUS Kids until I take it off.</span>
      </label>
      <FormError message={error} />
      <Button type="submit" loading={send.isPending}>
        Send to be checked
      </Button>
    </form>
  );
}
