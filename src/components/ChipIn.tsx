/** Backing a request (idea 7, was Chip-In): fans back a request by promising to stream or share it. No tokens, no money. */
import { useState, type FormEvent } from "react";
import { Link, useLocation } from "react-router-dom";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { Award, HandHeart, Heart, Pencil, Users, XCircle } from "lucide-react";
import { useAuth } from "../auth/AuthProvider";
import { useDraft } from "../hooks/useDraft";
import { supabase } from "../lib/supabase";
import {
  GOAL_BACKERS_MAX,
  PLEDGE_NOTE,
  POINTS_NOTE,
  chipInKeys,
  closePot,
  deletePot,
  getMyPledge,
  getPotProgress,
  getProfilePoints,
  listContributors,
  listPledges,
  listRequestPoints,
  openPot,
  savePledge,
  updatePot,
  withdrawPledge,
} from "../lib/features/chipIn";
import type { Pledge, PotProgress, RequestContributor, SongRequest } from "../lib/types";
import { displayName, formatDate, timeAgo } from "../lib/format";
import { friendlyError } from "../lib/errors";
import { Avatar } from "./Avatar";
import { ConfirmDialog } from "./Dialog";
import { DraftNote, FormError, TextArea, TextField, focusFirstInvalid } from "./Field";
import { ErrorState } from "./States";
import { useToast } from "./Toast";
import { Badge, Button, ButtonLink, cx } from "./ui";

const MEMORY_MAX = 500;

/** "2026-12-30" from a date box to the end of that day in the reader's time zone. */
function endOfDayIso(value: string): string | null {
  const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(value);
  if (!m) return null;
  const d = new Date(Number(m[1]), Number(m[2]) - 1, Number(m[3]), 23, 59, 59);
  return Number.isNaN(d.getTime()) ? null : d.toISOString();
}

function toDateInput(iso: string | null): string {
  if (!iso) return "";
  const d = new Date(iso);
  const pad = (n: number) => String(n).padStart(2, "0");
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
}

/** "1,000" or "1000" to 1000. Undefined when it is not a whole number. */
function parseWhole(value: string): number | undefined {
  const t = value.trim().replace(/,/g, "");
  return /^\d+$/.test(t) ? Number(t) : undefined;
}

const people = (n: number) => `${n.toLocaleString("en-US")} ${n === 1 ? "backer" : "backers"}`;

/** "6 of 20 backers" or "6 backers so far" */
export function progressText(p: Pick<PotProgress, "backer_count" | "goal_backers">): string {
  const count = Number(p.backer_count) || 0;
  if (p.goal_backers) return `${count.toLocaleString("en-US")} of ${people(p.goal_backers)}`;
  return count ? `${people(count)} so far` : "No backers yet";
}

/** "4 will stream it · 3 will share it" */
export function promiseText(p: Pick<PotProgress, "stream_count" | "share_count">): string {
  return `${Number(p.stream_count) || 0} will stream it · ${Number(p.share_count) || 0} will share it`;
}

export function PotBar({ pot, className }: { pot: PotProgress; className?: string }) {
  const hasGoal = pot.goal_backers !== null && pot.percent_of_goal !== null;
  const pct = Math.max(0, Math.min(100, Number(pot.percent_of_goal) || 0));
  return (
    <div className={className}>
      <p className="text-sm font-medium text-fg">{progressText(pot)}</p>
      {hasGoal && (
        <div className="mt-2 h-3 w-full overflow-hidden rounded-full border border-ink-500 bg-ink-800" aria-hidden>
          <div className="h-full rounded-full bg-accent" style={{ width: `${pct}%` }} />
        </div>
      )}
      <p className="mt-1.5 text-xs text-fg-subtle">{promiseText(pot)}</p>
      <p className="mt-1 text-xs text-fg-subtle">
        {hasGoal && Number(pot.percent_of_goal) >= 100 ? "Goal reached. " : ""}
        {pot.is_open
          ? pot.deadline
            ? `Open to backers until the end of ${formatDate(pot.deadline)}.`
            : "Open to backers until the requester closes it."
          : "Closed to new backers."}
      </p>
    </div>
  );
}

/* ---------- requester: turn on or edit ---------- */

function PotForm({ requestId, pot, onDone, onCancel }: { requestId: string; pot: PotProgress | null; onDone: (msg: string) => void; onCancel: () => void }) {
  const [v, setV, draft] = useDraft(pot ? `backing-edit:${requestId}` : `backing:${requestId}`, {
    goal: pot?.goal_backers ? String(pot.goal_backers) : "",
    deadline: toDateInput(pot?.deadline ?? null),
  });
  const [errors, setErrors] = useState<{ goal?: string; deadline?: string }>({});
  const [serverError, setServerError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  const submit = async (e: FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    const formEl = e.currentTarget;
    const next: typeof errors = {};
    let goal: number | null = null;
    if (v.goal.trim()) {
      const n = parseWhole(v.goal);
      if (n === undefined || n < 1) next.goal = "Enter a whole number of backers, like 20, or leave it empty.";
      else if (n > GOAL_BACKERS_MAX) next.goal = `The biggest goal is ${GOAL_BACKERS_MAX.toLocaleString("en-US")} backers.`;
      else goal = n;
    }
    let deadline: string | null = null;
    if (v.deadline) {
      deadline = endOfDayIso(v.deadline);
      if (!deadline || new Date(deadline).getTime() <= Date.now()) next.deadline = "Pick today or a later day, or leave it empty.";
    }
    setErrors(next);
    if (Object.keys(next).length) {
      focusFirstInvalid(formEl);
      return;
    }
    setBusy(true);
    setServerError(null);
    try {
      if (pot) await updatePot(requestId, { goalBackers: goal, deadline });
      else await openPot(requestId, { goalBackers: goal, deadline });
      draft.clear();
      onDone(pot ? "Backing updated." : "Backing is open. Share the request so friends can back it.");
    } catch (err) {
      setServerError(friendlyError(err));
    } finally {
      setBusy(false);
    }
  };

  return (
    <form onSubmit={submit} noValidate className="space-y-5">
      <DraftNote draft={draft} />
      <TextField
        label="Backers goal"
        optional
        inputMode="numeric"
        value={v.goal}
        onChange={(e) => setV((p) => ({ ...p, goal: e.target.value }))}
        placeholder="20"
        hint="How many people you hope will back it, as a whole number. Leave it empty for no goal."
        error={errors.goal}
      />
      <TextField
        label="Last day to back it"
        type="date"
        optional
        value={v.deadline}
        onChange={(e) => setV((p) => ({ ...p, deadline: e.target.value }))}
        hint="Backing stops at the end of this day. Leave it empty to close it yourself."
        error={errors.deadline}
      />
      <FormError message={serverError} />
      <div className="flex flex-wrap gap-2">
        <Button type="submit" loading={busy}>
          {pot ? "Save changes" : "Open backing"}
        </Button>
        <Button variant="ghost" onClick={onCancel}>
          Cancel
        </Button>
      </div>
    </form>
  );
}

/* ---------- anyone signed in: pledge ---------- */

function PromiseBox({ checked, onChange, label, hint }: { checked: boolean; onChange: (next: boolean) => void; label: string; hint: string }) {
  return (
    <label className="flex min-h-[28px] cursor-pointer items-start gap-3 text-sm text-fg-soft">
      <input type="checkbox" checked={checked} onChange={(e) => onChange(e.target.checked)} className="mt-0.5 h-5 w-5 shrink-0 accent-[#D7FF3F]" />
      <span>
        {label}
        <span className="block text-xs text-fg-subtle">{hint}</span>
      </span>
    </label>
  );
}

function PledgeForm({ requestId, userId, mine, onDone, onCancel }: { requestId: string; userId: string; mine: Pledge | null; onDone: (msg: string) => void; onCancel?: () => void }) {
  const [v, setV, draft] = useDraft(mine ? `backer-edit:${requestId}` : `backer:${requestId}`, {
    willStream: mine ? mine.will_stream : true,
    willShare: mine ? mine.will_share : false,
    memory: mine?.memory ?? "",
  });
  const [errors, setErrors] = useState<{ memory?: string }>({});
  const [serverError, setServerError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  const submit = async (e: FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    const formEl = e.currentTarget;
    const next: typeof errors = {};
    if (v.memory.trim().length > MEMORY_MAX) next.memory = `Keep it under ${MEMORY_MAX} characters.`;
    setErrors(next);
    if (Object.keys(next).length) {
      focusFirstInvalid(formEl);
      return;
    }
    setBusy(true);
    setServerError(null);
    try {
      await savePledge(userId, requestId, { willStream: v.willStream, willShare: v.willShare, memory: v.memory });
      draft.clear();
      onDone(mine ? "Your backing was updated." : "Thank you for backing this request.");
    } catch (err) {
      setServerError(friendlyError(err));
    } finally {
      setBusy(false);
    }
  };

  return (
    <form onSubmit={submit} noValidate className="space-y-5">
      <p className="rounded-card border border-ink-600 bg-ink-900 px-4 py-3 text-sm text-fg-soft">{PLEDGE_NOTE}</p>
      <DraftNote draft={draft} />
      <fieldset className="space-y-3">
        <legend className="mb-2 text-sm font-medium text-fg">What you will do</legend>
        <PromiseBox checked={v.willStream} onChange={(x) => setV((p) => ({ ...p, willStream: x }))} label="I'll stream it when it's out" hint="Give it a listen once the artist delivers it." />
        <PromiseBox checked={v.willShare} onChange={(x) => setV((p) => ({ ...p, willShare: x }))} label="I'll share it" hint="Pass it on to friends or post the link." />
      </fieldset>
      <TextArea
        label="A memory or line for the song"
        optional
        rows={3}
        value={v.memory}
        onChange={(e) => setV((p) => ({ ...p, memory: e.target.value }))}
        maxLength={MEMORY_MAX}
        showCount
        placeholder="The summer we drove to the coast with the windows down."
        hint="Only the requester and the artist see it. The artist may use it in the song."
        error={errors.memory}
      />
      <FormError message={serverError} />
      <div className="flex flex-wrap gap-2">
        <Button type="submit" loading={busy}>
          <HandHeart className="h-4 w-4" aria-hidden /> {mine ? "Save my backing" : "Back this request"}
        </Button>
        {onCancel && (
          <Button variant="ghost" onClick={onCancel}>
            Cancel
          </Button>
        )}
      </div>
      <p className="text-xs text-fg-subtle">What happens next: the requester sees you backed it. You can change it or stop backing while backing is open.</p>
    </form>
  );
}

/** "Will stream it and share it" */
function promiseLine(p: Pick<Pledge, "will_stream" | "will_share">): string {
  if (p.will_stream && p.will_share) return "Will stream it and share it";
  if (p.will_stream) return "Will stream it";
  if (p.will_share) return "Will share it";
  return "Backing it";
}

/* ---------- lists ---------- */

function Memories({ requestId, forCreator }: { requestId: string; forCreator: boolean }) {
  const q = useQuery({ queryKey: chipInKeys.pledges(requestId), queryFn: () => listPledges(requestId) });
  const list = q.data ?? [];
  return (
    <div className="mt-6 border-t border-ink-600 pt-5">
      <h3 className="text-sm font-semibold">Memories for the song</h3>
      <p className="mt-1 text-sm text-fg-muted">
        {forCreator ? "Use these as source material. Each backer could share one memory or line." : "What each backer shared. The artist sees these too."}
      </p>
      {q.isLoading ? (
        <div className="skeleton mt-3 h-16 w-full" />
      ) : q.isError ? (
        <ErrorState compact className="mt-3" error={q.error} onRetry={() => q.refetch()} />
      ) : list.length === 0 ? (
        <p className="mt-3 text-sm text-fg-muted">No backers yet. Share the request link with the people this song is for.</p>
      ) : (
        <ul className="mt-3 space-y-2">
          {list.map((p) => (
            <li key={p.id} className="rounded-card border border-ink-600 bg-ink-900 px-4 py-3">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <span className="flex min-w-0 items-center gap-2 text-sm">
                  <Avatar profile={p.user} size="xs" />
                  <span className="truncate font-medium text-fg-soft">{displayName(p.user)}</span>
                </span>
                <span className="text-xs text-fg-subtle">
                  {promiseLine(p)} · {timeAgo(p.created_at)}
                </span>
              </div>
              {p.memory ? (
                <p className="mt-2 whitespace-pre-line break-words text-sm text-fg-soft">{p.memory}</p>
              ) : (
                <p className="mt-2 text-sm italic text-fg-subtle">No memory added.</p>
              )}
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}

/** "Made with" credits: everyone who backed the request, shown once the song is delivered. */
export function MadeWithList({ people, className }: { people: RequestContributor[]; className?: string }) {
  if (!people.length) return null;
  return (
    <section aria-labelledby="made-with-h" className={cx("card p-5 sm:p-6", className)}>
      <h2 id="made-with-h" className="flex items-center gap-2 text-base font-[750]">
        <Heart className="h-4 w-4 text-accent-text" aria-hidden /> Made with
      </h2>
      <p className="mt-1 text-sm text-fg-muted">Everyone who backed this request.</p>
      <ul className="mt-4 flex flex-wrap gap-2">
        {people.map((c) => (
          <li key={c.user_id}>
            <Link to={`/u/${c.handle}`} className="flex min-h-[32px] items-center gap-2 rounded-full border border-ink-600 bg-ink-900 py-1 pl-1 pr-3 text-sm hover:border-ink-500">
              <Avatar profile={{ id: c.user_id, handle: c.handle, display_name: c.display_name, avatar_url: c.avatar_url }} size="xs" />
              <span className="font-medium text-fg-soft">{displayName(c)}</span>
            </Link>
          </li>
        ))}
      </ul>
    </section>
  );
}

export function RequestMadeWith({ requestId }: { requestId: string }) {
  const q = useQuery({ queryKey: chipInKeys.contributors(requestId), queryFn: () => listContributors(requestId) });
  if (q.isError) return null;
  return <MadeWithList people={q.data ?? []} />;
}

/** On a song page: credits from the backed request this song was delivered for, if any. */
export function SongMadeWith({ sunoSongId }: { sunoSongId: string | null }) {
  const q = useQuery({
    queryKey: ["chip-in", "song-credits", sunoSongId],
    enabled: Boolean(sunoSongId),
    queryFn: async () => {
      const { data, error } = await supabase.from("deliveries").select("request_id").eq("suno_song_id", sunoSongId!);
      if (error) throw error;
      const ids = [...new Set(((data ?? []) as Array<{ request_id: string }>).map((d) => d.request_id))];
      if (!ids.length) return [] as RequestContributor[];
      const { data: credits, error: cErr } = await supabase.from("request_contributors").select("*").in("request_id", ids).order("created_at");
      if (cErr) throw cErr;
      const seen = new Set<string>();
      return ((credits ?? []) as RequestContributor[]).filter((c) => (seen.has(c.user_id) ? false : (seen.add(c.user_id), true)));
    },
  });
  if (q.isError) return null;
  return <MadeWithList people={q.data ?? []} />;
}

/** Request ids on a page of the board that are open to backers, for the small badge. */
export function useChipInIds(requestIds: string[]) {
  const ids = [...new Set(requestIds)].sort();
  return useQuery({
    queryKey: ["chip-in", "board", ids.join(",")],
    enabled: ids.length > 0,
    queryFn: async () => {
      const { data, error } = await supabase.from("request_pots").select("request_id").in("request_id", ids);
      if (error) throw error;
      return new Set(((data ?? []) as Array<{ request_id: string }>).map((r) => r.request_id));
    },
  });
}

/* ---------- the section on a request page ---------- */

type Confirm = "close" | "remove" | "withdraw" | null;

export function ChipInSection({ request }: { request: SongRequest }) {
  const { user } = useAuth();
  const location = useLocation();
  const qc = useQueryClient();
  const toast = useToast();
  const [mode, setMode] = useState<"view" | "pot" | "pledge">("view");
  const [confirm, setConfirm] = useState<Confirm>(null);
  const [confirmError, setConfirmError] = useState<string | null>(null);
  const isRequester = user?.id === request.requester_id;
  const isCreator = Boolean(user) && user?.id === request.creator_id;
  const active = request.status === "open" || request.status === "in_progress";

  const potQ = useQuery({ queryKey: chipInKeys.progress(request.id), queryFn: () => getPotProgress(request.id) });
  const pot = potQ.data ?? null;
  const myQ = useQuery({
    queryKey: chipInKeys.myPledge(request.id, user?.id),
    enabled: Boolean(user && pot),
    queryFn: () => getMyPledge(request.id, user!.id),
  });
  const mine = myQ.data ?? null;

  const refresh = async (msg?: string) => {
    setMode("view");
    if (msg) toast.success(msg);
    await qc.invalidateQueries({ queryKey: chipInKeys.all });
  };

  const act = useMutation({
    mutationFn: async (c: NonNullable<Confirm>) => {
      if (c === "close") {
        await closePot(request.id);
        return { msg: "Backing is closed. Nobody new can back it now." };
      }
      if (c === "remove") {
        await deletePot(request.id);
        return { msg: "Backing is off for this request." };
      }
      const before = mine;
      await withdrawPledge(user!.id, request.id);
      return { msg: "You stopped backing this request.", undo: before };
    },
    onSuccess: async ({ msg, undo }: { msg: string; undo?: Pledge | null }) => {
      setConfirm(null);
      setConfirmError(null);
      if (undo && user) {
        toast.success(msg, {
          label: "Undo",
          onClick: () =>
            void savePledge(user.id, request.id, { willStream: undo.will_stream, willShare: undo.will_share, memory: undo.memory })
              .then(() => qc.invalidateQueries({ queryKey: chipInKeys.all }))
              .catch((err) => toast.error(friendlyError(err))),
        });
      } else toast.success(msg);
      await qc.invalidateQueries({ queryKey: chipInKeys.all });
    },
    onError: (err) => setConfirmError(friendlyError(err)),
  });

  if (potQ.isLoading) return <div className="skeleton h-24 w-full" aria-busy="true" />;
  if (potQ.isError) return <ErrorState compact error={potQ.error} onRetry={() => potQ.refetch()} />;

  // No backing yet: only the requester sees the offer to open it.
  if (!pot) {
    if (!isRequester || !active) return null;
    return (
      <section aria-labelledby="chipin-h" className="card p-5 sm:p-6">
        <h2 id="chipin-h" className="flex items-center gap-2 text-lg font-[750]">
          <Users className="h-5 w-5 text-accent-text" aria-hidden /> Let people back this request
        </h2>
        <p className="mt-2 text-sm text-fg-muted">
          Open backing so friends and fans can show they want this song. Backers can say they will stream it, share it, and add a memory or line for the artist. Everyone who backs it is credited when the song is delivered.
        </p>
        <p className="mt-2 text-sm text-fg-muted">Backing is free. Nobody pays anything and no Suno credits change hands.</p>
        <div className="mt-5">
          {mode === "pot" ? (
            <PotForm requestId={request.id} pot={null} onDone={(m) => void refresh(m)} onCancel={() => setMode("view")} />
          ) : (
            <Button variant="secondary" onClick={() => setMode("pot")}>
              Open backing
            </Button>
          )}
        </div>
      </section>
    );
  }

  const canPledge = pot.is_open && !isCreator;
  const editable = isRequester && !pot.closed_at && active;

  return (
    <section aria-labelledby="chipin-h" className="card p-5 sm:p-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <h2 id="chipin-h" className="flex items-center gap-2 text-lg font-[750]">
          <Users className="h-5 w-5 text-accent-text" aria-hidden /> Backers
        </h2>
        <Badge tone={pot.is_open ? "accent" : "neutral"}>{pot.is_open ? "Open" : "Closed"}</Badge>
      </div>
      <p className="mt-2 text-sm text-fg-muted">People who want this song made. Backers promise to stream or share it, and can leave a memory or line the artist can use.</p>
      <PotBar pot={pot} className="mt-5" />

      {editable &&
        (mode === "pot" ? (
          <div className="mt-6 border-t border-ink-600 pt-5">
            <h3 className="mb-4 text-sm font-semibold">Edit backing</h3>
            <PotForm requestId={request.id} pot={pot} onDone={(m) => void refresh(m)} onCancel={() => setMode("view")} />
          </div>
        ) : (
          <div className="mt-5 flex flex-wrap gap-2">
            <Button variant="secondary" size="sm" onClick={() => setMode("pot")}>
              <Pencil className="h-4 w-4" aria-hidden /> Edit goal or last day
            </Button>
            <Button variant="ghost" size="sm" onClick={() => setConfirm("close")}>
              <XCircle className="h-4 w-4" aria-hidden /> Close backing
            </Button>
            {pot.backer_count === 0 && (
              <Button variant="ghost" size="sm" className="text-danger hover:bg-danger/10 hover:text-danger" onClick={() => setConfirm("remove")}>
                Turn off backing
              </Button>
            )}
          </div>
        ))}

      {/* Backing */}
      {user && mine && mode !== "pledge" && (
        <div className="mt-6 border-t border-ink-600 pt-5">
          <h3 className="text-sm font-semibold">You back this request</h3>
          <p className="mt-1 text-sm text-fg-soft">{promiseLine(mine)}</p>
          {mine.memory && <p className="mt-2 whitespace-pre-line break-words text-sm text-fg-muted">{mine.memory}</p>}
          {pot.is_open && (
            <div className="mt-4 flex flex-wrap gap-2">
              <Button variant="secondary" size="sm" onClick={() => setMode("pledge")}>
                <Pencil className="h-4 w-4" aria-hidden /> Change my backing
              </Button>
              <Button variant="ghost" size="sm" onClick={() => setConfirm("withdraw")}>
                Stop backing
              </Button>
            </div>
          )}
        </div>
      )}
      {user && canPledge && (mode === "pledge" || (!mine && !myQ.isLoading && mode === "view")) && (
        <div className="mt-6 border-t border-ink-600 pt-5">
          <h3 className="mb-4 text-sm font-semibold">{mine ? "Change your backing" : "Back this request"}</h3>
          {myQ.isError ? (
            <ErrorState compact error={myQ.error} onRetry={() => myQ.refetch()} />
          ) : (
            <PledgeForm
              key={mine?.id ?? "new"}
              requestId={request.id}
              userId={user.id}
              mine={mine}
              onDone={(m) => void refresh(m)}
              onCancel={mine ? () => setMode("view") : undefined}
            />
          )}
        </div>
      )}
      {!user && pot.is_open && (
        <div className="mt-6 border-t border-ink-600 pt-5">
          <p className="text-sm text-fg-muted">{PLEDGE_NOTE}</p>
          <ButtonLink to={`/auth?next=${encodeURIComponent(location.pathname)}`} variant="secondary" className="mt-4">
            Sign in to back it
          </ButtonLink>
        </div>
      )}

      {(isRequester || isCreator) && <Memories requestId={request.id} forCreator={isCreator} />}

      <ConfirmDialog
        open={confirm !== null}
        onClose={() => {
          setConfirm(null);
          setConfirmError(null);
        }}
        onConfirm={() => confirm && act.mutate(confirm)}
        title={confirm === "close" ? "Close backing?" : confirm === "remove" ? "Turn off backing?" : "Stop backing this request?"}
        description={
          confirm === "close"
            ? "Nobody can back it or change their backing after this, and it cannot be opened again. The backers and memories stay."
            : confirm === "remove"
              ? "Nobody has backed it yet, so nothing is lost. You can open it again later."
              : "Your backing and memory come off this request. You can back it again while backing is open."
        }
        confirmLabel={confirm === "close" ? "Close backing" : confirm === "remove" ? "Turn off backing" : "Stop backing"}
        cancelLabel={confirm === "close" ? "No, keep it open" : confirm === "withdraw" ? "No, keep backing" : undefined}
        danger
        loading={act.isPending}
        error={confirmError}
      />
    </section>
  );
}

/* ---------- reputation points ---------- */

/** On a delivered request: "@artist earned N points for filling this request". */
export function RequestPointsNote({ request }: { request: SongRequest }) {
  const delivered = request.status === "delivered" || request.status === "completed";
  const q = useQuery({ queryKey: chipInKeys.requestPoints(request.id), enabled: delivered, queryFn: () => listRequestPoints(request.id) });
  if (!delivered || q.isError || !q.data?.length) return null;
  const artistRows = request.creator_id ? q.data.filter((r) => r.user_id === request.creator_id) : q.data;
  const total = artistRows.reduce((n, r) => n + (Number(r.points) || 0), 0);
  if (!total) return null;
  const who = request.creator ? (
    <Link to={`/u/${request.creator.handle}`} className="font-medium text-fg hover:text-accent-text">
      @{request.creator.handle}
    </Link>
  ) : (
    "The artist"
  );
  return (
    <section aria-label="Points for this request" className="card flex items-start gap-3 p-5 sm:p-6">
      <Award className="mt-0.5 h-5 w-5 shrink-0 text-accent-text" aria-hidden />
      <div className="min-w-0">
        <p className="text-sm text-fg-soft">
          {who} earned {total.toLocaleString("en-US")} {total === 1 ? "point" : "points"} for filling this request.
        </p>
        <p className="mt-1 text-xs text-fg-subtle">
          {POINTS_NOTE}{" "}
          <Link to="/help/fill-a-request#points" className="underline underline-offset-2 hover:text-fg">
            How points work
          </Link>
        </p>
      </div>
    </section>
  );
}

/** On a profile: "120 points · 4 requests filled". Shows nothing until they have filled a request. */
export function ProfilePointsLine({ userId, className }: { userId: string; className?: string }) {
  const q = useQuery({ queryKey: chipInKeys.profilePoints(userId), queryFn: () => getProfilePoints(userId) });
  const p = q.data;
  if (q.isError || !p || (!p.points && !p.requests_filled)) return null;
  const pts = Number(p.points) || 0;
  const filled = Number(p.requests_filled) || 0;
  return (
    <p className={cx("flex items-center gap-1.5 text-sm text-fg-muted", className)} title={POINTS_NOTE}>
      <Award className="h-4 w-4 shrink-0 text-accent-text" aria-hidden />
      <span>
        {pts.toLocaleString("en-US")} {pts === 1 ? "point" : "points"} · {filled.toLocaleString("en-US")} {filled === 1 ? "request" : "requests"} filled
      </span>
    </p>
  );
}
