/** /crews and /crews/:id: small groups of artists with a chart of their own. */
import { useState, type FormEvent } from "react";
import { Link, useNavigate, useParams } from "react-router-dom";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { Users } from "lucide-react";
import { useAuth } from "../auth/AuthProvider";
import { Avatar } from "../components/Avatar";
import { PageHeader } from "../components/Cards";
import { ConfirmDialog } from "../components/Dialog";
import { FormError } from "../components/Field";
import { ReportButton } from "../components/ReportButton";
import { ShareButton } from "../components/ShareButton";
import { EmptyState, ErrorState, PageLoading, SkeletonCards } from "../components/States";
import { PersonRow, SignInCard, SongRows, TogetherNav, useRun } from "../components/Together";
import { Button, ButtonLink, cx } from "../components/ui";
import { answerCrew, askCrew, fetchCrew, fetchCrews, leaveCrew, makeCrew, reportTogether, togetherKeys, type Crew } from "../lib/features/together";
import { field } from "./Parties";

export default function CrewsPage() {
  const { user } = useAuth();
  const q = useQuery({ queryKey: [...togetherKeys.crews, user?.id ?? ""], queryFn: fetchCrews, staleTime: 30_000 });
  return (
    <div className="container-onus py-12 sm:py-16">
      <PageHeader eyebrow="Together" title="Crews" description="Up to 12 artists under one name, with a chart of only their songs." />
      <TogetherNav />
      <div className="mt-10 grid gap-12 lg:grid-cols-[minmax(0,1.5fr)_minmax(0,1fr)]">
        <div className="min-w-0">
          {q.isLoading ? (
            <SkeletonCards count={2} />
          ) : q.isError ? (
            <ErrorState error={q.error} onRetry={() => q.refetch()} />
          ) : !q.data?.length ? (
            <EmptyState icon={<Users className="h-5 w-5" aria-hidden />} title="No crews yet" body="Start one and ask the people you make music with." />
          ) : (
            <ul className="grid gap-4 sm:grid-cols-2">
              {q.data.map((c) => (
                <li key={c.id} className="card flex min-w-0 flex-col p-5" data-testid="crew">
                  <Link to={`/crews/${c.id}`} className="text-lg font-[750] leading-snug [overflow-wrap:anywhere] hover:underline">
                    {c.name}
                  </Link>
                  {c.about && <p className="mt-1 text-sm text-fg-soft [overflow-wrap:anywhere]">{c.about}</p>}
                  <span className="mt-3 flex -space-x-2">
                    {c.people.filter((p) => p.state === "in").slice(0, 8).map((p) => (
                      <Avatar key={p.id} profile={p} size="sm" />
                    ))}
                  </span>
                  {c.chart[0] && <p className="mt-3 truncate text-sm text-fg-muted">On top: {c.chart[0].title}</p>}
                  {c.state === "asked" && <p className="mt-3 text-sm font-semibold">You're invited</p>}
                </li>
              ))}
            </ul>
          )}
        </div>
        <section aria-labelledby="start-h" className="min-w-0">
          <h2 id="start-h" className="text-xl font-[750]">
            Start a crew
          </h2>
          {user ? <Start /> : <SignInCard text="You can be in three crews." cta="Sign in to start one" />}
        </section>
      </div>
    </div>
  );
}

function Start() {
  const navigate = useNavigate();
  const qc = useQueryClient();
  const [name, setName] = useState("");
  const [about, setAbout] = useState("");
  const { busy, error, setError, run } = useRun(() => qc.invalidateQueries({ queryKey: togetherKeys.crews }));
  const submit = async (e: FormEvent) => {
    e.preventDefault();
    if (name.trim().length < 2) return setError("Give your crew a name.");
    await run("make", async () => navigate(`/crews/${await makeCrew(name.trim(), about.trim())}`));
  };
  return (
    <form onSubmit={submit} noValidate className="mt-4 space-y-5">
      <label className="block text-sm font-semibold">
        Name
        <input value={name} maxLength={30} onChange={(e) => setName(e.target.value)} className={field} />
      </label>
      <label className="block text-sm font-semibold">
        What you are about
        <input value={about} maxLength={140} onChange={(e) => setAbout(e.target.value)} className={field} />
      </label>
      <FormError message={error} />
      <Button type="submit" loading={busy === "make"}>
        Start it
      </Button>
    </form>
  );
}

export function CrewPage() {
  const { id = "" } = useParams();
  const { user } = useAuth();
  const qc = useQueryClient();
  const key = [...togetherKeys.crews, user?.id ?? "", id];
  const q = useQuery({ queryKey: key, queryFn: () => fetchCrew(id), staleTime: 30_000 });
  if (q.isLoading) return <PageLoading />;
  if (q.isError)
    return (
      <div className="container-onus py-16">
        <ErrorState error={q.error} onRetry={() => q.refetch()} />
      </div>
    );
  if (!q.data)
    return (
      <div className="container-onus py-16">
        <EmptyState title="This crew is gone" body="It broke up, or the link is wrong." action={<ButtonLink to="/crews">See other crews</ButtonLink>} />
      </div>
    );
  return <OneCrew c={q.data} onChange={() => qc.invalidateQueries({ queryKey: togetherKeys.crews })} />;
}

function OneCrew({ c, onChange }: { c: Crew; onChange: () => Promise<unknown> }) {
  const { user } = useAuth();
  const navigate = useNavigate();
  const { busy, error, setError, run } = useRun(onChange);
  const [who, setWho] = useState("");
  const [leaving, setLeaving] = useState(false);
  const ask = async (e: FormEvent) => {
    e.preventDefault();
    if (!who.trim()) return setError("Type their handle.");
    if (await run("ask", () => askCrew(c.id, who.trim()))) setWho("");
  };
  const alone = c.people.filter((p) => p.state === "in").length === 1;
  return (
    <div className="container-onus py-12 sm:py-16">
      <PageHeader eyebrow="Crew" title={c.name} description={c.about ?? undefined} />
      {c.state === "asked" && (
        <div className="card mt-8 flex flex-wrap items-center gap-3 p-5" data-testid="crew-invite">
          <p className="min-w-0 flex-1 basis-48 font-semibold">{c.name} wants you in.</p>
          <Button size="sm" loading={busy === "yes"} onClick={() => void run("yes", () => answerCrew(c.id, true))}>
            Join
          </Button>
          <Button size="sm" variant="ghost" disabled={busy !== null} onClick={() => void run("no", () => answerCrew(c.id, false))}>
            No thanks
          </Button>
        </div>
      )}
      <FormError message={error} />
      <div className="mt-10 grid gap-12 lg:grid-cols-[minmax(0,1.5fr)_minmax(0,1fr)]">
        <section aria-labelledby="chart-h" className="min-w-0">
          <h2 id="chart-h" className="mb-4 text-xl font-[750]">
            The crew's chart
          </h2>
          {c.chart.length ? <SongRows songs={c.chart} /> : <p className="text-sm text-fg-muted">No songs yet.</p>}
        </section>
        <section aria-labelledby="who-h" className="min-w-0">
          <h2 id="who-h" className="text-xl font-[750]">
            Who's in
          </h2>
          <ul className="mt-4 space-y-4">
            {c.people.map((p) => (
              <li key={p.id} className={cx(p.state === "asked" && "opacity-70")}>
                <PersonRow person={p} note={p.state === "asked" ? "asked" : p.starter ? "runs the crew" : undefined}>
                  {c.mine && p.id !== user?.id && (
                    <button type="button" className="btn-quiet" disabled={busy !== null} onClick={() => void run(p.id, () => leaveCrew(c.id, p.id))}>
                      {p.state === "asked" ? "Take back" : "Take out"}
                    </button>
                  )}
                </PersonRow>
              </li>
            ))}
          </ul>
          {c.mine && c.people.length < 12 && (
            <form onSubmit={ask} noValidate className="mt-6 flex items-end gap-2">
              <label className="min-w-0 flex-1 text-sm font-semibold">
                Ask someone in
                <input value={who} onChange={(e) => setWho(e.target.value)} placeholder="@handle" autoCapitalize="none" autoComplete="off" className={field} />
              </label>
              <Button type="submit" loading={busy === "ask"} className="h-12">
                Ask
              </Button>
            </form>
          )}
          <div className="mt-6 flex flex-wrap items-center gap-3">
            <ShareButton path={`/crews/${c.id}`} label="Copy the link" />
            {c.state === "in" ? (
              <Button size="sm" variant="ghost" onClick={() => setLeaving(true)}>
                Leave
              </Button>
            ) : (
              <ReportButton onSend={(reason) => reportTogether("crew", c.id, reason).then(() => undefined)} />
            )}
          </div>
        </section>
      </div>
      <ConfirmDialog
        open={leaving}
        onClose={() => setLeaving(false)}
        onConfirm={() => void run("leave", async () => { await leaveCrew(c.id); navigate("/crews"); })}
        title={`Leave ${c.name}?`}
        description={alone ? "You are the only one in it, so the crew goes away." : c.mine ? "The person who has been in longest runs it from then on." : "Your songs leave its chart."}
        confirmLabel="Leave"
        danger
        loading={busy === "leave"}
        error={error}
      />
    </div>
  );
}
