/** /releases: plans that count back from a release day. Only their owner sees them. */
import { useState, type FormEvent } from "react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { CalendarDays, Check, Plus, Trash2 } from "lucide-react";
import { useAuth } from "../auth/AuthProvider";
import { PageHeader } from "../components/Cards";
import { ConfirmDialog } from "../components/Dialog";
import { FormError } from "../components/Field";
import { EmptyState, ErrorState, SkeletonCards } from "../components/States";
import { useToast } from "../components/Toast";
import { Button, ButtonLink, cx } from "../components/ui";
import { friendlyError } from "../lib/errors";
import { addStep, awayText, createPlan, dayOf, daysUntil, dropPlan, dropStep, fetchPlans, isoDay, movePlan, planSteps, plansKey, setPlanSong, stepLink, tickStep, type ReleasePlan } from "../lib/features/radioHours";
import { supabase } from "../lib/supabase";

const input = "h-12 w-full rounded border-[1.5px] border-line bg-ink-900 px-3 text-base font-normal focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent-ring";
const dayText = (iso: string) => dayOf(iso).toLocaleDateString(undefined, { weekday: "short", month: "short", day: "numeric" });

export default function ReleasesPage() {
  const { user, profile } = useAuth();
  const uid = user?.id ?? "";
  const q = useQuery({ queryKey: plansKey(uid), queryFn: fetchPlans, enabled: Boolean(uid), staleTime: 60_000 });
  const songs = useQuery({
    queryKey: ["release-songs", uid],
    enabled: Boolean(uid),
    staleTime: 60_000,
    queryFn: async () => {
      const { data, error } = await supabase.from("songs").select("id, title").eq("owner_id", uid).order("created_at", { ascending: false }).limit(200);
      if (error) throw error;
      return (data ?? []) as Array<{ id: string; title: string }>;
    },
  });
  const [making, setMaking] = useState(false);
  const plans = q.data ?? [];
  return (
    <div className="container-onus py-12 sm:py-16">
      <PageHeader
        eyebrow="For artists"
        title="Release planner"
        description="Pick the day your song comes out. You get the steps up to it, each with its own day. Only you can see your plans."
        actions={
          plans.length > 0 && !making ? (
            <Button onClick={() => setMaking(true)}>
              <Plus className="h-4 w-4" aria-hidden /> New plan
            </Button>
          ) : undefined
        }
      />
      <div className="mt-10 max-w-3xl space-y-8">
        {q.isLoading ? (
          <SkeletonCards count={2} />
        ) : q.isError ? (
          <ErrorState error={q.error} onRetry={() => q.refetch()} />
        ) : (
          <>
            {(making || plans.length === 0) && <NewPlan songs={songs.data ?? []} onDone={() => setMaking(false)} first={plans.length === 0} />}
            {plans.map((p) => (
              <Plan key={p.id} plan={p} songs={songs.data ?? []} handle={profile?.handle ?? ""} />
            ))}
            {plans.length === 0 && <EmptyState icon={<CalendarDays className="h-5 w-5" aria-hidden />} title="No plans yet" body="Your first one shows up here." />}
          </>
        )}
      </div>
    </div>
  );
}

function NewPlan({ songs, onDone, first }: { songs: Array<{ id: string; title: string }>; onDone: () => void; first: boolean }) {
  const qc = useQueryClient();
  const [title, setTitle] = useState("");
  const [on, setOn] = useState(() => isoDay(new Date(Date.now() + 21 * 86_400_000)));
  const [song, setSong] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const submit = async (e: FormEvent) => {
    e.preventDefault();
    if (!title.trim()) return setError("Give it a name. The song's title will do.");
    if (!on) return setError("Pick a day.");
    setBusy(true);
    setError(null);
    try {
      await createPlan(title.trim(), on, song || null, planSteps(on, Date.now()));
      await qc.invalidateQueries({ queryKey: ["release-plans"] });
      onDone();
    } catch (err) {
      setError(friendlyError(err));
    } finally {
      setBusy(false);
    }
  };
  return (
    <form onSubmit={submit} noValidate className="card space-y-4 p-5">
      <h2 className="text-xl font-[750]">New plan</h2>
      <label className="block text-sm font-semibold">
        Song or album name
        <input value={title} maxLength={120} onChange={(e) => setTitle(e.target.value)} className={cx(input, "mt-1")} />
      </label>
      <div className="grid gap-4 sm:grid-cols-2">
        <label className="block text-sm font-semibold">
          Release day
          <input type="date" value={on} min={isoDay(new Date())} onChange={(e) => setOn(e.target.value)} className={cx(input, "mt-1")} />
        </label>
        <SongField songs={songs} value={song} onChange={setSong} />
      </div>
      <FormError message={error} />
      <div className="flex flex-wrap gap-3">
        <Button type="submit" loading={busy}>
          Make the plan
        </Button>
        {!first && (
          <Button variant="ghost" onClick={onDone}>
            Close
          </Button>
        )}
      </div>
    </form>
  );
}

const SongField = ({ songs, value, onChange }: { songs: Array<{ id: string; title: string }>; value: string; onChange: (v: string) => void }) => (
  <label className="block text-sm font-semibold">
    Song on ONUS
    <select value={value} onChange={(e) => onChange(e.target.value)} className={cx(input, "mt-1")}>
      <option value="">Not on ONUS yet</option>
      {songs.map((s) => (
        <option key={s.id} value={s.id}>
          {s.title}
        </option>
      ))}
    </select>
  </label>
);

function Plan({ plan, songs, handle }: { plan: ReleasePlan; songs: Array<{ id: string; title: string }>; handle: string }) {
  const qc = useQueryClient();
  const toast = useToast();
  const [label, setLabel] = useState("");
  const [on, setOn] = useState(plan.release_on);
  const [deleting, setDeleting] = useState(false);
  const now = Date.now();
  const run = async (fn: () => Promise<unknown>) => {
    try {
      await fn();
    } catch (err) {
      toast.show(friendlyError(err));
    }
    await qc.invalidateQueries({ queryKey: ["release-plans"] });
  };
  const steps = [...plan.steps].sort((a, b) => a.due_on.localeCompare(b.due_on) || order(a.key) - order(b.key));
  const left = steps.filter((s) => !s.done_at);
  return (
    <section className="card p-5" aria-label={plan.title} data-testid="plan">
      <div className="flex items-start justify-between gap-3">
        <div className="min-w-0">
          <h2 className="break-words text-xl font-[750]">{plan.title}</h2>
          <p className="mt-1 text-fg-soft">
            {dayText(plan.release_on)}, {awayText(plan.release_on, now)}. {left.length === 0 ? "Everything is done." : `${left.length} ${left.length === 1 ? "step" : "steps"} left.`}
          </p>
        </div>
        <button type="button" className="inline-flex h-11 w-11 shrink-0 items-center justify-center rounded hover:bg-ink-800 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent-ring" aria-label={`Delete the plan for ${plan.title}`} onClick={() => setDeleting(true)}>
          <Trash2 className="h-5 w-5" aria-hidden />
        </button>
      </div>
      <ol className="mt-4 divide-y divide-ink-600 border-y border-ink-600">
        {steps.map((s) => {
          const link = s.done_at ? null : stepLink(s.key, plan.song_id, handle);
          const due = daysUntil(s.due_on, now);
          return (
            <li key={s.id} className="flex items-start gap-3 py-3">
              <button
                type="button"
                role="checkbox"
                aria-checked={Boolean(s.done_at)}
                aria-label={s.label}
                onClick={() => void run(() => tickStep(s.id, !s.done_at))}
                className="-m-2 inline-flex h-11 w-11 shrink-0 items-center justify-center rounded focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent-ring"
              >
                <span className={cx("inline-flex h-6 w-6 items-center justify-center rounded border-[1.5px]", s.done_at ? "border-accent bg-accent text-accent-fg" : "border-line")}>{s.done_at && <Check className="h-4 w-4" aria-hidden />}</span>
              </button>
              <div className="min-w-0 flex-1">
                <p className={cx("break-words", s.done_at ? "text-fg-muted line-through" : "font-semibold")}>{s.label}</p>
                <p className="text-sm text-fg-muted">{due <= 0 && !s.done_at ? (due === 0 ? "Today" : `Was for ${dayText(s.due_on)}`) : dayText(s.due_on)}</p>
              </div>
              {link && (
                <ButtonLink to={link.to} variant="secondary" size="sm" className="shrink-0">
                  {link.cta}
                </ButtonLink>
              )}
              {!s.key && (
                <button type="button" aria-label={`Delete the step ${s.label}`} onClick={() => void run(() => dropStep(s.id))} className="inline-flex h-9 w-9 shrink-0 items-center justify-center rounded hover:bg-ink-800">
                  <Trash2 className="h-4 w-4" aria-hidden />
                </button>
              )}
            </li>
          );
        })}
      </ol>
      <form
        className="mt-4 flex flex-wrap items-end gap-3"
        onSubmit={(e) => {
          e.preventDefault();
          if (label.trim()) void run(() => addStep(plan.id, label.trim(), on || plan.release_on)).then(() => setLabel(""));
        }}
      >
        <label className="min-w-0 flex-1 basis-48 text-sm font-semibold">
          A step of your own
          <input value={label} maxLength={140} onChange={(e) => setLabel(e.target.value)} className={cx(input, "mt-1")} />
        </label>
        <label className="basis-40 text-sm font-semibold">
          Day
          <input type="date" value={on} onChange={(e) => setOn(e.target.value)} className={cx(input, "mt-1")} />
        </label>
        <Button type="submit" variant="secondary">
          Add
        </Button>
      </form>
      <div className="mt-5 grid gap-4 border-t border-ink-600 pt-5 sm:grid-cols-2">
        <label className="block text-sm font-semibold">
          Move the release day
          <input type="date" key={plan.release_on} defaultValue={plan.release_on} min={isoDay(new Date())} onBlur={(e) => e.target.value && e.target.value !== plan.release_on && void run(() => movePlan(plan.id, e.target.value))} className={cx(input, "mt-1")} />
        </label>
        <SongField songs={songs} value={plan.song_id ?? ""} onChange={(v) => void run(() => setPlanSong(plan.id, v || null))} />
      </div>
      <ConfirmDialog open={deleting} onClose={() => setDeleting(false)} onConfirm={() => void run(() => dropPlan(plan.id)).then(() => setDeleting(false))} title={`Delete the plan for ${plan.title}?`} description="The song itself stays where it is." confirmLabel="Delete the plan" danger />
    </section>
  );
}
const ORDER = ["finish", "versions", "press", "add", "first_play", "clip", "share", "reply", "swap", "numbers"];
const order = (key: string | null) => (key ? ORDER.indexOf(key) : 99);
