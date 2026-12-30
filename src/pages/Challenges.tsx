/**
 * /challenges: weekly challenges. Current (open, judging, starting soon) and Past (winners picked).
 * Radio admins (the same people as /admin/radio) also see drafts, "Draft from top request", a small
 * form to write one by hand, and "Open it". Free to enter; the prize is exposure only.
 */
import { useState, type FormEvent } from "react";
import { Link, useNavigate } from "react-router-dom";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { Sparkles, Trophy } from "lucide-react";
import { useAuth } from "../auth/AuthProvider";
import { PageHeader } from "../components/Cards";
import { FormError, TextArea, TextField } from "../components/Field";
import { EmptyState, ErrorState, SkeletonCards } from "../components/States";
import { Tabs } from "../components/Tabs";
import { useToast } from "../components/Toast";
import { Button } from "../components/ui";
import { ChallengeCard } from "../components/growth/ChallengeCards";
import { friendlyError } from "../lib/errors";
import {
  CHALLENGE_PRIZE_LINE,
  centralParts,
  centralRangeText,
  centralToIso,
  challengeKeys,
  draftFromTopRequest,
  fetchChallenges,
  fetchEntryCounts,
  nextCentralWeek,
  saveChallenge,
  setChallengeStatus,
} from "../lib/features/challenges";
import { fetchIsRadioAdmin, streamKeys } from "../lib/features/radioStream";
import type { Challenge } from "../lib/types";

type TabKey = "current" | "past";

function useIsAdmin() {
  const { user } = useAuth();
  return useQuery({ queryKey: streamKeys.admin(user?.id ?? ""), queryFn: fetchIsRadioAdmin, enabled: Boolean(user), staleTime: 300_000 });
}

function ChallengeGrid({ scope }: { scope: TabKey }) {
  const q = useQuery({ queryKey: challengeKeys.list(scope), queryFn: () => fetchChallenges(scope) });
  const ids = (q.data ?? []).map((c) => c.id);
  const counts = useQuery({ queryKey: [...challengeKeys.list(scope), "counts", ids.join(",")], queryFn: () => fetchEntryCounts(ids), enabled: ids.length > 0, retry: false });
  if (q.isLoading) return <SkeletonCards count={3} />;
  if (q.isError) return <ErrorState error={q.error} onRetry={() => void q.refetch()} />;
  if (!q.data?.length) {
    return (
      <EmptyState
        variant="flyer"
        kicker={scope === "current" ? "Dead air" : "No winners yet"}
        title={scope === "current" ? "No challenge this week yet" : "No past challenges yet"}
        body={
          scope === "current"
            ? "Each week the most backed open request becomes a challenge. Back a request you want to hear and it could be next."
            : "Finished challenges and their winners show up here."
        }
        tabs={[{ label: "Back a request", to: "/requests" }]}
      />
    );
  }
  return (
    <ul className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
      {q.data.map((c) => (
        <ChallengeCard key={c.id} challenge={c} entries={counts.data?.get(c.id)} />
      ))}
    </ul>
  );
}

function DraftForm({ onDone }: { onDone: (c: Challenge) => void }) {
  const toast = useToast();
  const qc = useQueryClient();
  const week = nextCentralWeek();
  const s0 = centralParts(week.startsAt);
  const e0 = centralParts(week.endsAt);
  const [title, setTitle] = useState("");
  const [brief, setBrief] = useState("");
  const [startDate, setStartDate] = useState(s0.date);
  const [startTime, setStartTime] = useState(s0.time);
  const [endDate, setEndDate] = useState(e0.date);
  const [endTime, setEndTime] = useState(e0.time);
  const [error, setError] = useState<string | null>(null);
  const save = useMutation({
    mutationFn: saveChallenge,
    onSuccess: async (c) => {
      toast.success("Draft saved. Open it when you're ready.");
      await qc.invalidateQueries({ queryKey: challengeKeys.all });
      onDone(c);
    },
    onError: (err) => setError(friendlyError(err)),
  });
  const submit = (e: FormEvent) => {
    e.preventDefault();
    const startsAt = centralToIso(startDate, startTime);
    const endsAt = centralToIso(endDate, endTime);
    if (title.trim().length < 3) return setError("Give it a title of at least 3 characters.");
    if (!brief.trim()) return setError("Write a short brief: what should entries sound like?");
    if (!startsAt || !endsAt) return setError("Check the start and end dates and times.");
    if (Date.parse(endsAt) <= Date.parse(startsAt)) return setError("The end has to come after the start.");
    if (Date.parse(endsAt) - Date.parse(startsAt) > 31 * 86_400_000) return setError("A challenge can run for up to 31 days.");
    setError(null);
    save.mutate({ title: title.trim(), brief: brief.trim(), startsAt, endsAt });
  };
  return (
    <form onSubmit={submit} noValidate className="space-y-4">
      <TextField label="Title" value={title} onChange={(e) => setTitle(e.target.value)} maxLength={100} showCount />
      <TextArea label="Brief" value={brief} onChange={(e) => setBrief(e.target.value)} maxLength={2000} showCount rows={4} hint="What entries should sound like, in a few plain sentences." />
      <div className="grid gap-4 sm:grid-cols-2">
        <TextField label="Starts (date, Central time)" type="date" value={startDate} onChange={(e) => setStartDate(e.target.value)} />
        <TextField label="Starts (time)" type="time" value={startTime} onChange={(e) => setStartTime(e.target.value)} />
        <TextField label="Ends (date, Central time)" type="date" value={endDate} onChange={(e) => setEndDate(e.target.value)} />
        <TextField label="Ends (time)" type="time" value={endTime} onChange={(e) => setEndTime(e.target.value)} />
      </div>
      <FormError message={error} />
      <Button type="submit" loading={save.isPending}>
        Save draft
      </Button>
    </form>
  );
}

function AdminTools() {
  const toast = useToast();
  const qc = useQueryClient();
  const navigate = useNavigate();
  const [writing, setWriting] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const drafts = useQuery({
    queryKey: challengeKeys.list("all"),
    queryFn: () => fetchChallenges("all", 60),
    select: (list) => list.filter((c) => c.status === "draft"),
  });
  const fromTop = useMutation({
    mutationFn: draftFromTopRequest,
    onSuccess: async (c) => {
      setError(null);
      toast.success("Drafted from the most backed request.");
      await qc.invalidateQueries({ queryKey: challengeKeys.all });
      navigate(`/challenges/${c.id}`);
    },
    onError: (err) => setError(friendlyError(err)),
  });
  const open = useMutation({
    mutationFn: (id: string) => setChallengeStatus(id, "open"),
    onSuccess: async () => {
      setError(null);
      toast.success("Challenge opened.");
      await qc.invalidateQueries({ queryKey: challengeKeys.all });
    },
    onError: (err) => setError(friendlyError(err)),
  });
  return (
    <section aria-labelledby="admin-h" className="card space-y-4 p-5 sm:p-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <h2 id="admin-h" className="text-lg font-[750]">
          Admin: drafts
        </h2>
        <div className="flex flex-wrap gap-2">
          <Button size="sm" onClick={() => fromTop.mutate()} loading={fromTop.isPending}>
            <Sparkles className="h-4 w-4" aria-hidden /> Draft from top request
          </Button>
          <Button size="sm" variant="secondary" onClick={() => setWriting((w) => !w)} aria-expanded={writing}>
            {writing ? "Close the form" : "Write one"}
          </Button>
        </div>
      </div>
      <p className="text-sm text-fg-muted">
        Draft from top request uses the open request with the most backers and sets next Monday 12 AM Central for 7 days. Each request is used once. Its requester judges.
      </p>
      {writing && <DraftForm onDone={() => setWriting(false)} />}
      <FormError message={error} />
      {drafts.isLoading ? null : drafts.isError ? (
        <ErrorState compact error={drafts.error} onRetry={() => void drafts.refetch()} />
      ) : !drafts.data?.length ? (
        <p className="text-sm text-fg-subtle">No drafts.</p>
      ) : (
        <ul className="divide-y divide-ink-600 rounded-card border border-ink-600">
          {drafts.data.map((c) => (
            <li key={c.id} className="flex flex-col gap-2 p-3 sm:flex-row sm:items-center sm:justify-between">
              <div className="min-w-0">
                <Link to={`/challenges/${c.id}`} className="block truncate font-medium hover:text-accent-text">
                  {c.title}
                </Link>
                <p className="text-xs text-fg-muted">{centralRangeText(c.starts_at, c.ends_at)}</p>
              </div>
              <Button size="sm" variant="secondary" onClick={() => open.mutate(c.id)} loading={open.isPending && open.variables === c.id}>
                Open it
              </Button>
            </li>
          ))}
        </ul>
      )}
    </section>
  );
}

export default function ChallengesPage() {
  const [tab, setTab] = useState<TabKey>("current");
  const admin = useIsAdmin();
  return (
    <div className="container-onus py-12 sm:py-16">
      <PageHeader
        eyebrow="Challenges"
        title="One theme, your song"
        description="Each challenge has a theme and an end date. Enter with one of your own songs. Some themes come from the request board, and then the person who asked picks the winners."
      />
      <p className="mt-4 flex max-w-2xl items-start gap-2 text-sm text-fg-soft">
        <Trophy className="mt-0.5 h-4 w-4 shrink-0 text-accent-text" aria-hidden />
        <span>{CHALLENGE_PRIZE_LINE}</span>
      </p>
      {admin.data === true && (
        <div className="mt-8">
          <AdminTools />
        </div>
      )}
      <div className="mt-8">
        <Tabs<TabKey>
          label="Challenges"
          panelId="challenges-panel"
          value={tab}
          onChange={setTab}
          tabs={[
            { key: "current", label: "Current" },
            { key: "past", label: "Past" },
          ]}
        />
        <div id="challenges-panel" role="tabpanel" aria-labelledby={`challenges-panel-tab-${tab}`} className="mt-6">
          <ChallengeGrid scope={tab} />
        </div>
      </div>
    </div>
  );
}
