/** Chip-In Requests (idea 7): a group pot of song tokens on a request. ONUS only records the numbers. */
import { useState, type FormEvent } from "react";
import { Link, useLocation } from "react-router-dom";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { HandHeart, Heart, Pencil, Users, XCircle } from "lucide-react";
import { useAuth } from "../auth/AuthProvider";
import { useDraft } from "../hooks/useDraft";
import { supabase } from "../lib/supabase";
import {
  PLEDGE_NOTE,
  chipInKeys,
  closePot,
  deletePot,
  getMyPledge,
  getPotProgress,
  listContributors,
  listPledges,
  openPot,
  savePledge,
  updatePot,
  withdrawPledge,
} from "../lib/features/chipIn";
import type { Pledge, PotProgress, RequestContributor, SongRequest } from "../lib/types";
import { LIMITS } from "../lib/constants";
import { displayName, formatDate, formatTokens, parseTokens, timeAgo, tokensInput } from "../lib/format";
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

/** "120 of 200 song tokens pledged by 6 people" */
export function progressText(p: Pick<PotProgress, "pledged_tokens" | "goal_tokens" | "pledge_count">): string {
  const pledged = Number(p.pledged_tokens).toLocaleString("en-US");
  if (!p.pledge_count) return `${pledged} of ${formatTokens(p.goal_tokens)} pledged so far`;
  return `${pledged} of ${formatTokens(p.goal_tokens)} pledged by ${p.pledge_count} ${p.pledge_count === 1 ? "person" : "people"}`;
}

export function PotBar({ pot, className }: { pot: PotProgress; className?: string }) {
  const pct = Math.max(0, Math.min(100, Number(pot.percent_of_goal) || 0));
  return (
    <div className={className}>
      <p className="text-sm font-medium text-fg">{progressText(pot)}</p>
      <div className="mt-2 h-3 w-full overflow-hidden rounded-full border border-ink-500 bg-ink-800" aria-hidden>
        <div className="h-full rounded-full bg-accent" style={{ width: `${pct}%` }} />
      </div>
      <p className="mt-1.5 text-xs text-fg-subtle">
        {Number(pot.percent_of_goal) >= 100 ? "Goal reached. " : ""}
        {pot.is_open
          ? pot.deadline
            ? `Taking pledges until the end of ${formatDate(pot.deadline)}.`
            : "Taking pledges until the requester closes it."
          : "Closed to new pledges."}
      </p>
    </div>
  );
}

/* ---------- requester: turn on or edit ---------- */

function PotForm({ requestId, pot, onDone, onCancel }: { requestId: string; pot: PotProgress | null; onDone: (msg: string) => void; onCancel: () => void }) {
  const [v, setV, draft] = useDraft(pot ? `chip-in-edit:${requestId}` : `chip-in:${requestId}`, { goal: tokensInput(pot?.goal_tokens), deadline: toDateInput(pot?.deadline ?? null) });
  const [errors, setErrors] = useState<{ goal?: string; deadline?: string }>({});
  const [serverError, setServerError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  const submit = async (e: FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    const formEl = e.currentTarget;
    const next: typeof errors = {};
    const goal = parseTokens(v.goal);
    if (goal === undefined || goal < 1) next.goal = "Enter a whole number of song tokens, like 200.";
    else if (goal > LIMITS.songTokens) next.goal = `The most a goal can be is ${LIMITS.songTokens.toLocaleString("en-US")} song tokens.`;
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
      if (pot) await updatePot(requestId, { goalTokens: goal!, deadline });
      else await openPot(requestId, { goalTokens: goal!, deadline });
      draft.clear();
      onDone(pot ? "Chip-In updated." : "Chip-In is on. Share the request so friends can pledge.");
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
        label="Goal in song tokens"
        inputMode="numeric"
        value={v.goal}
        onChange={(e) => setV((p) => ({ ...p, goal: e.target.value }))}
        placeholder="200"
        hint="How many song tokens the group hopes to put toward the song, as a whole number."
        error={errors.goal}
      />
      <TextField
        label="Last day to pledge"
        type="date"
        optional
        value={v.deadline}
        onChange={(e) => setV((p) => ({ ...p, deadline: e.target.value }))}
        hint="Pledges stop at the end of this day. Leave it empty to close it yourself."
        error={errors.deadline}
      />
      <FormError message={serverError} />
      <div className="flex flex-wrap gap-2">
        <Button type="submit" loading={busy}>
          {pot ? "Save changes" : "Turn on Chip-In"}
        </Button>
        <Button variant="ghost" onClick={onCancel}>
          Cancel
        </Button>
      </div>
    </form>
  );
}

/* ---------- anyone signed in: pledge ---------- */

function PledgeForm({ requestId, userId, mine, onDone, onCancel }: { requestId: string; userId: string; mine: Pledge | null; onDone: (msg: string) => void; onCancel?: () => void }) {
  const [v, setV, draft] = useDraft(mine ? `pledge-edit:${requestId}` : `pledge:${requestId}`, { tokens: tokensInput(mine?.tokens), memory: mine?.memory ?? "" });
  const [errors, setErrors] = useState<{ tokens?: string; memory?: string }>({});
  const [serverError, setServerError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  const submit = async (e: FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    const formEl = e.currentTarget;
    const next: typeof errors = {};
    const tokens = parseTokens(v.tokens);
    if (tokens === undefined || tokens < 1) next.tokens = "Enter a whole number of song tokens, 1 or more.";
    else if (tokens > LIMITS.songTokens) next.tokens = `The most you can pledge is ${LIMITS.songTokens.toLocaleString("en-US")} song tokens.`;
    if (v.memory.trim().length > MEMORY_MAX) next.memory = `Keep it under ${MEMORY_MAX} characters.`;
    setErrors(next);
    if (Object.keys(next).length) {
      focusFirstInvalid(formEl);
      return;
    }
    setBusy(true);
    setServerError(null);
    try {
      await savePledge(userId, requestId, tokens!, v.memory);
      draft.clear();
      onDone(mine ? "Your pledge was updated." : "Thank you. Your pledge and memory were added.");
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
      <TextField
        label="Song tokens you pledge"
        inputMode="numeric"
        value={v.tokens}
        onChange={(e) => setV((p) => ({ ...p, tokens: e.target.value }))}
        placeholder="20"
        hint="A whole number, like 20."
        error={errors.tokens}
      />
      <TextArea
        label="A memory or line for the song"
        optional
        rows={3}
        value={v.memory}
        onChange={(e) => setV((p) => ({ ...p, memory: e.target.value }))}
        maxLength={MEMORY_MAX}
        showCount
        placeholder="The summer we drove to the coast with the windows down."
        hint="Only the requester and the creator see it. The creator may use it in the song."
        error={errors.memory}
      />
      <FormError message={serverError} />
      <div className="flex flex-wrap gap-2">
        <Button type="submit" loading={busy}>
          <HandHeart className="h-4 w-4" aria-hidden /> {mine ? "Save my pledge" : "Pledge song tokens"}
        </Button>
        {onCancel && (
          <Button variant="ghost" onClick={onCancel}>
            Cancel
          </Button>
        )}
      </div>
      <p className="text-xs text-fg-subtle">What happens next: the requester sees your pledge. You can change or take it back while Chip-In is open.</p>
    </form>
  );
}

/* ---------- lists ---------- */

function Memories({ requestId, forCreator }: { requestId: string; forCreator: boolean }) {
  const q = useQuery({ queryKey: chipInKeys.pledges(requestId), queryFn: () => listPledges(requestId) });
  const list = q.data ?? [];
  return (
    <div className="mt-6 border-t border-ink-600 pt-5">
      <h3 className="text-sm font-semibold">Memories for the song</h3>
      <p className="mt-1 text-sm text-fg-muted">
        {forCreator ? "Use these as source material. Each person shared one memory or line." : "What each person shared. The creator sees these too."}
      </p>
      {q.isLoading ? (
        <div className="skeleton mt-3 h-16 w-full" />
      ) : q.isError ? (
        <ErrorState compact className="mt-3" error={q.error} onRetry={() => q.refetch()} />
      ) : list.length === 0 ? (
        <p className="mt-3 text-sm text-fg-muted">No pledges yet. Share the request link with the people this song is from.</p>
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
                  {formatTokens(p.tokens)} · {timeAgo(p.created_at)}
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

/** "Made with" credits: everyone who pledged, shown once the song is delivered. */
export function MadeWithList({ people, className }: { people: RequestContributor[]; className?: string }) {
  if (!people.length) return null;
  return (
    <section aria-labelledby="made-with-h" className={cx("card p-5 sm:p-6", className)}>
      <h2 id="made-with-h" className="flex items-center gap-2 text-base font-semibold">
        <Heart className="h-4 w-4 text-accent-text" aria-hidden /> Made with
      </h2>
      <p className="mt-1 text-sm text-fg-muted">Everyone who chipped in song tokens and a memory for this song.</p>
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

/** On a song page: credits from the Chip-In request this song was delivered for, if any. */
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

/** Request ids on a page of the board that have a Chip-In pot, for the small badge. */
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
        return { msg: "Chip-In is closed. Nobody can pledge now." };
      }
      if (c === "remove") {
        await deletePot(request.id);
        return { msg: "Chip-In is off for this request." };
      }
      const before = mine;
      await withdrawPledge(user!.id, request.id);
      return { msg: "Your pledge was taken back.", undo: before };
    },
    onSuccess: async ({ msg, undo }: { msg: string; undo?: Pledge | null }) => {
      setConfirm(null);
      setConfirmError(null);
      if (undo && user) {
        toast.success(msg, {
          label: "Undo",
          onClick: () =>
            void savePledge(user.id, request.id, undo.tokens, undo.memory)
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

  // No pot yet: only the requester sees the offer to turn it on.
  if (!pot) {
    if (!isRequester || !active) return null;
    return (
      <section aria-labelledby="chipin-h" className="card p-5 sm:p-6">
        <h2 id="chipin-h" className="flex items-center gap-2 text-lg font-semibold">
          <Users className="h-5 w-5 text-accent-text" aria-hidden /> Make it a group song
        </h2>
        <p className="mt-2 text-sm text-fg-muted">
          Turn on Chip-In to let friends pledge song tokens toward this song and add a memory or line for it. The creator gets the memories, and everyone who pledged is credited when the song is delivered.
        </p>
        <p className="mt-2 text-sm text-fg-muted">ONUS only writes down how many song tokens people pledge. The tokens themselves stay on Suno.</p>
        <div className="mt-5">
          {mode === "pot" ? (
            <PotForm requestId={request.id} pot={null} onDone={(m) => void refresh(m)} onCancel={() => setMode("view")} />
          ) : (
            <Button variant="secondary" onClick={() => setMode("pot")}>
              Turn on Chip-In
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
        <h2 id="chipin-h" className="flex items-center gap-2 text-lg font-semibold">
          <Users className="h-5 w-5 text-accent-text" aria-hidden /> Chip-In
        </h2>
        <Badge tone={pot.is_open ? "accent" : "neutral"}>{pot.is_open ? "Open" : "Closed"}</Badge>
      </div>
      <p className="mt-2 text-sm text-fg-muted">A group song: people pledge song tokens toward it and share a memory or line the creator can use.</p>
      <PotBar pot={pot} className="mt-5" />

      {editable &&
        (mode === "pot" ? (
          <div className="mt-6 border-t border-ink-600 pt-5">
            <h3 className="mb-4 text-sm font-semibold">Edit Chip-In</h3>
            <PotForm requestId={request.id} pot={pot} onDone={(m) => void refresh(m)} onCancel={() => setMode("view")} />
          </div>
        ) : (
          <div className="mt-5 flex flex-wrap gap-2">
            <Button variant="secondary" size="sm" onClick={() => setMode("pot")}>
              <Pencil className="h-4 w-4" aria-hidden /> Edit goal or last day
            </Button>
            <Button variant="ghost" size="sm" onClick={() => setConfirm("close")}>
              <XCircle className="h-4 w-4" aria-hidden /> Close Chip-In
            </Button>
            {pot.pledge_count === 0 && (
              <Button variant="ghost" size="sm" className="text-danger hover:bg-danger/10 hover:text-danger" onClick={() => setConfirm("remove")}>
                Turn off Chip-In
              </Button>
            )}
          </div>
        ))}

      {/* Pledging */}
      {user && mine && mode !== "pledge" && (
        <div className="mt-6 border-t border-ink-600 pt-5">
          <h3 className="text-sm font-semibold">Your pledge</h3>
          <p className="mt-1 text-sm text-fg-soft">{formatTokens(mine.tokens)}</p>
          {mine.memory && <p className="mt-2 whitespace-pre-line break-words text-sm text-fg-muted">{mine.memory}</p>}
          {pot.is_open && (
            <div className="mt-4 flex flex-wrap gap-2">
              <Button variant="secondary" size="sm" onClick={() => setMode("pledge")}>
                <Pencil className="h-4 w-4" aria-hidden /> Change my pledge
              </Button>
              <Button variant="ghost" size="sm" onClick={() => setConfirm("withdraw")}>
                Take back my pledge
              </Button>
            </div>
          )}
        </div>
      )}
      {user && canPledge && (mode === "pledge" || (!mine && !myQ.isLoading && mode === "view")) && (
        <div className="mt-6 border-t border-ink-600 pt-5">
          <h3 className="mb-4 text-sm font-semibold">{mine ? "Change your pledge" : "Pledge to this song"}</h3>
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
            Sign in to pledge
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
        title={confirm === "close" ? "Close Chip-In?" : confirm === "remove" ? "Turn off Chip-In?" : "Take your pledge back?"}
        description={
          confirm === "close"
            ? "Nobody can pledge or change a pledge after this, and it cannot be opened again. The pledges and memories stay."
            : confirm === "remove"
              ? "Nobody has pledged yet, so nothing is lost. You can turn it on again later."
              : "Your song tokens and memory come off this request. You can pledge again while Chip-In is open."
        }
        confirmLabel={confirm === "close" ? "Close Chip-In" : confirm === "remove" ? "Turn off Chip-In" : "Take back my pledge"}
        cancelLabel={confirm === "close" ? "No, keep it open" : confirm === "withdraw" ? "No, keep my pledge" : undefined}
        danger
        loading={act.isPending}
        error={confirmError}
      />
    </section>
  );
}
