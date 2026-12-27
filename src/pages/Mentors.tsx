/** /mentors: artists who help newer ones, by topic. They say yes first, then the two write to each other. */
import { useEffect, useState, type FormEvent } from "react";
import { Link } from "react-router-dom";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { LifeBuoy } from "lucide-react";
import { useAuth } from "../auth/AuthProvider";
import { PageHeader } from "../components/Cards";
import { Modal } from "../components/Dialog";
import { FormError, TextArea } from "../components/Field";
import { ReportButton } from "../components/ReportButton";
import { EmptyState, ErrorState, SkeletonCards } from "../components/States";
import { PersonRow, SignInCard, TogetherNav, useRun } from "../components/Together";
import { useToast } from "../components/Toast";
import { Button, ButtonLink, Chip, Tag } from "../components/ui";
import { TOPICS, answerMentor, askMentor, doneMentor, fetchMentorMine, fetchMentors, offerMentor, reportTogether, togetherKeys, topicLabel, type Mentor, type MentorMine } from "../lib/features/together";
import { displayName } from "../lib/format";
import { field } from "./Parties";

export default function MentorsPage() {
  const { user } = useAuth();
  const [topic, setTopic] = useState<string | null>(null);
  const [asking, setAsking] = useState<Mentor | null>(null);
  const q = useQuery({ queryKey: [...togetherKeys.mentors, "list", topic, user?.id ?? ""], queryFn: () => fetchMentors(topic), staleTime: 30_000 });
  const mine = useQuery({ queryKey: [...togetherKeys.mentors, "mine", user?.id ?? ""], queryFn: fetchMentorMine, enabled: Boolean(user), staleTime: 30_000 });
  return (
    <div className="container-onus py-12 sm:py-16">
      <PageHeader eyebrow="Together" title="Mentors" description="Artists who have done it a while help the ones who just started. Ask about one thing. When they say yes, you two write to each other." />
      <TogetherNav />
      <div className="mt-10 grid gap-12 lg:grid-cols-[minmax(0,1.5fr)_minmax(0,1fr)]">
        <div className="min-w-0">
          <div className="flex flex-wrap gap-2" role="group" aria-label="What about">
            <Chip selected={topic === null} onClick={() => setTopic(null)}>
              Anything
            </Chip>
            {TOPICS.map(([k, label]) => (
              <Chip key={k} selected={topic === k} onClick={() => setTopic(k)}>
                {label}
              </Chip>
            ))}
          </div>
          <div className="mt-6">
            {q.isLoading ? (
              <SkeletonCards count={2} />
            ) : q.isError ? (
              <ErrorState error={q.error} onRetry={() => q.refetch()} />
            ) : !q.data?.length ? (
              <EmptyState icon={<LifeBuoy className="h-5 w-5" aria-hidden />} title="Nobody here for that yet" body="Three songs on ONUS are enough to be a mentor." />
            ) : (
              <ul className="space-y-4">
                {q.data.map((m) => (
                  <li key={m.id} className="card min-w-0 p-5" data-testid="mentor">
                    <PersonRow person={m} note={m.room ? `room for ${m.room}` : "no room now"} />
                    {m.line && <p className="mt-3 [overflow-wrap:anywhere]">{m.line}</p>}
                    <div className="mt-3 flex flex-wrap gap-2">
                      {m.topics.map((t) => (
                        <Tag key={t}>{topicLabel(t)}</Tag>
                      ))}
                    </div>
                    {m.song && (
                      <p className="mt-3 truncate text-sm text-fg-muted">
                        Hear{" "}
                        <Link to={`/songs/${m.song.id}`} className="link">
                          {m.song.title}
                        </Link>
                      </p>
                    )}
                    {m.id !== user?.id && (
                      <div className="mt-4 flex flex-wrap items-center gap-3">
                        {m.asked === "on" ? (
                          <ButtonLink to={`/inbox/${m.handle}`} size="sm">
                            Write to them
                          </ButtonLink>
                        ) : m.asked === "asked" ? (
                          <span className="text-sm font-semibold">You asked. Their answer comes as a notification.</span>
                        ) : user ? (
                          <Button size="sm" disabled={m.room === 0} onClick={() => setAsking(m)}>
                            Ask {displayName(m)}
                          </Button>
                        ) : (
                          <ButtonLink to="/auth?next=%2Fmentors" size="sm" variant="secondary">
                            Sign in to ask
                          </ButtonLink>
                        )}
                        <ReportButton onSend={(reason) => reportTogether("mentor", m.id, reason).then(() => undefined)} />
                      </div>
                    )}
                  </li>
                ))}
              </ul>
            )}
          </div>
        </div>
        <div className="min-w-0 space-y-10">
          {mine.data && mine.data.asks.length > 0 && <Asks asks={mine.data.asks} />}
          <section aria-labelledby="help-h">
            <h2 id="help-h" className="text-xl font-[750]">
              Help someone
            </h2>
            {!user ? (
              <SignInCard text="You say what you know and how many people you have time for." cta="Sign in to help" />
            ) : mine.data ? (
              mine.data.may ? (
                <Offer was={mine.data.offer} />
              ) : (
                <p className="mt-3 text-sm text-fg-muted">Mentors have at least three songs on ONUS. Come back when you do.</p>
              )
            ) : (
              <p className="mt-3 text-sm text-fg-muted">One moment.</p>
            )}
          </section>
        </div>
      </div>
      {asking && <Ask m={asking} first={topic} onClose={() => setAsking(null)} />}
    </div>
  );
}

function Ask({ m, first, onClose }: { m: Mentor; first: string | null; onClose: () => void }) {
  const qc = useQueryClient();
  const toast = useToast();
  const [topic, setTopic] = useState(first && m.topics.includes(first) ? first : m.topics[0]!);
  const [note, setNote] = useState("");
  const { busy, error, setError, run } = useRun();
  const send = async () => {
    if (!note.trim()) return setError("Say what you want help with.");
    if (await run("ask", () => askMentor(m.id, topic, note.trim()))) {
      toast.show("Sent. Their answer comes as a notification.");
      onClose();
      await qc.invalidateQueries({ queryKey: togetherKeys.mentors });
    }
  };
  return (
    <Modal
      open
      onClose={onClose}
      title={`Ask ${displayName(m)}`}
      footer={
        <Button loading={busy === "ask"} onClick={() => void send()}>
          Send
        </Button>
      }
    >
      <div className="flex flex-wrap gap-2" role="group" aria-label="About">
        {m.topics.map((t) => (
          <Chip key={t} selected={topic === t} onClick={() => setTopic(t)}>
            {topicLabel(t)}
          </Chip>
        ))}
      </div>
      <div className="mt-5">
        <TextArea label="What do you want help with?" value={note} maxLength={300} showCount rows={4} onChange={(e) => setNote(e.target.value)} />
      </div>
      <FormError message={error} />
    </Modal>
  );
}

function Asks({ asks }: { asks: MentorMine["asks"] }) {
  const qc = useQueryClient();
  const { busy, error, run } = useRun(() => qc.invalidateQueries({ queryKey: togetherKeys.mentors }));
  return (
    <section aria-labelledby="asks-h">
      <h2 id="asks-h" className="text-xl font-[750]">
        Your questions
      </h2>
      <FormError message={error} />
      <ul className="mt-4 space-y-4">
        {asks.map((a) => (
          <li key={a.id} className="card min-w-0 p-4" data-testid="mentor-ask">
            <PersonRow person={a.who} note={topicLabel(a.topic)} />
            <p className="mt-3 text-sm [overflow-wrap:anywhere]">{a.note}</p>
            <div className="mt-3 flex flex-wrap items-center gap-2">
              {a.state === "on" ? (
                <>
                  <ButtonLink to={`/inbox/${a.who.handle}`} size="sm">
                    Write
                  </ButtonLink>
                  <Button size="sm" variant="ghost" loading={busy === a.id} onClick={() => void run(a.id, () => doneMentor(a.id))}>
                    We're done
                  </Button>
                </>
              ) : a.to_me ? (
                <>
                  <Button size="sm" loading={busy === a.id} onClick={() => void run(a.id, () => answerMentor(a.id, true))}>
                    Yes, I'll help
                  </Button>
                  <Button size="sm" variant="ghost" disabled={busy !== null} onClick={() => void run(`${a.id}-no`, () => answerMentor(a.id, false))}>
                    Not now
                  </Button>
                </>
              ) : (
                <>
                  <span className="text-sm font-semibold">Waiting for an answer</span>
                  <Button size="sm" variant="ghost" loading={busy === a.id} onClick={() => void run(a.id, () => doneMentor(a.id))}>
                    Take it back
                  </Button>
                </>
              )}
            </div>
          </li>
        ))}
      </ul>
    </section>
  );
}

function Offer({ was }: { was: MentorMine["offer"] }) {
  const qc = useQueryClient();
  const toast = useToast();
  const [topics, setTopics] = useState<string[]>([]);
  const [line, setLine] = useState("");
  const [room, setRoom] = useState(2);
  const { busy, error, setError, run } = useRun(() => qc.invalidateQueries({ queryKey: togetherKeys.mentors }));
  useEffect(() => {
    setTopics(was?.topics ?? []);
    setLine(was?.line ?? "");
    setRoom(was?.room ?? 2);
  }, [was]);
  const save = async (open: boolean) => {
    if (!topics.length) return setError("Pick what you can help with.");
    if (await run(open ? "save" : "stop", () => offerMentor({ topics, line: line.trim(), room, open }))) toast.show(open ? "You're on the list." : "You're off the list.");
  };
  return (
    <form
      noValidate
      className="mt-4 space-y-5"
      onSubmit={(e: FormEvent) => {
        e.preventDefault();
        void save(true);
      }}
    >
      <fieldset>
        <legend className="text-sm font-semibold">What you can help with</legend>
        <div className="mt-2 flex flex-wrap gap-2">
          {TOPICS.map(([k, label]) => (
            <Chip key={k} selected={topics.includes(k)} onClick={() => setTopics(topics.includes(k) ? topics.filter((t) => t !== k) : [...topics, k].slice(-5))}>
              {label}
            </Chip>
          ))}
        </div>
      </fieldset>
      <TextArea label="A line about you" optional value={line} maxLength={200} rows={2} onChange={(e) => setLine(e.target.value)} />
      <label className="block text-sm font-semibold">
        People at a time
        <select value={room} onChange={(e) => setRoom(Number(e.target.value))} className={`${field} max-w-[8rem]`}>
          {[1, 2, 3, 4, 5].map((n) => (
            <option key={n}>{n}</option>
          ))}
        </select>
      </label>
      <FormError message={error} />
      <div className="flex flex-wrap gap-3">
        <Button type="submit" loading={busy === "save"}>
          {was?.open ? "Save" : "Put me on the list"}
        </Button>
        {was?.open && (
          <Button variant="ghost" loading={busy === "stop"} onClick={() => void save(false)}>
            Take me off
          </Button>
        )}
      </div>
    </form>
  );
}
