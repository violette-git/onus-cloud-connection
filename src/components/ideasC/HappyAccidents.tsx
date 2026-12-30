/** 4. Happy Accident Vault: the "Happy accidents" section on a song page. */
import { useState, type FormEvent } from "react";
import { Link } from "react-router-dom";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { AlertCircle, Sparkles, Trash2 } from "lucide-react";
import { useAuth } from "../../auth/AuthProvider";
import { useDraft } from "../../hooks/useDraft";
import { supabase } from "../../lib/supabase";
import {
  ACCIDENT_KINDS,
  accidentKeys,
  deleteAccident,
  fetchMyMeToos,
  formatSeconds,
  listSongAccidents,
  markAccident,
  meToo,
  parseTimestamp,
  setAccidentVerdict,
  undoMeToo,
} from "../../lib/features/accidents";
import type { Accident, AccidentKind, AccidentVerdict } from "../../lib/types";
import { displayName } from "../../lib/format";
import { useMomentPlayer } from "../../lib/momentPlayer";
import { friendlyError } from "../../lib/errors";
import { Avatar } from "../Avatar";
import { ConfirmDialog } from "../Dialog";
import { DraftNote, FormError, TextArea, TextField, focusFirstInvalid } from "../Field";
import { MomentChip } from "../MomentChip";
import { ErrorState } from "../States";
import { useToast } from "../Toast";
import { Badge, Button, ButtonLink, Chip, Spinner } from "../ui";
import { ACCIDENT_LABEL, IDEAS_C_LIMITS as L, isDuplicate } from "./common";

const VERDICT_LABEL: Record<AccidentVerdict, string> = { on_purpose: "On purpose", pure_accident: "Pure accident" };

/** "Me too" counts per accident on one song, from the vault view. */
async function fetchSongCounts(songId: string): Promise<Map<string, number>> {
  const { data, error } = await supabase.from("accident_vault").select("id, metoo_count").eq("song_id", songId);
  if (error) throw error;
  return new Map(((data ?? []) as Array<{ id: string; metoo_count: number }>).map((r) => [r.id, r.metoo_count]));
}

/** Toggle for "I heard it too". Shared by the song page and the vault. */
export function MeTooButton({ accidentId, markedBy, count, mine, onChanged }: { accidentId: string; markedBy: string; count: number; mine: boolean; onChanged: () => void }) {
  const { user } = useAuth();
  const toast = useToast();
  const [busy, setBusy] = useState(false);
  const label = `Me too · ${count}`;
  if (!user || user.id === markedBy) {
    return (
      <span className="inline-flex min-h-[28px] items-center text-sm text-fg-muted" title={user ? "You marked this one" : undefined}>
        {count} {count === 1 ? "person heard it too" : "people heard it too"}
      </span>
    );
  }
  const toggle = async () => {
    setBusy(true);
    try {
      if (mine) await undoMeToo(user.id, accidentId);
      else await meToo(user.id, accidentId);
      onChanged();
    } catch (err) {
      toast.error(isDuplicate(err) ? "You already said me too." : friendlyError(err));
    } finally {
      setBusy(false);
    }
  };
  return (
    <Chip selected={mine} onClick={() => void toggle()} className={busy ? "opacity-60" : undefined}>
      <span>{label}</span>
      <span className="sr-only">{mine ? ", you said you heard it too. Press to undo." : ", press if you heard it too."}</span>
    </Chip>
  );
}

function VerdictEditor({ accident, onSaved }: { accident: Accident; onSaved: () => void }) {
  const toast = useToast();
  const [verdict, setVerdict] = useState<AccidentVerdict | null>(accident.creator_verdict);
  const [note, setNote] = useState(accident.creator_prompt_note ?? "");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const changed = verdict !== accident.creator_verdict || note.trim() !== (accident.creator_prompt_note ?? "");
  const save = async () => {
    setBusy(true);
    setError(null);
    try {
      await setAccidentVerdict(accident.id, verdict, verdict ? note : null);
      toast.success(verdict ? `Saved as ${VERDICT_LABEL[verdict].toLowerCase()}.` : "Your answer was cleared.");
      onSaved();
    } catch (err) {
      setError(friendlyError(err));
    } finally {
      setBusy(false);
    }
  };
  return (
    <div className="mt-3 space-y-3 rounded-lg border border-ink-600 bg-ink-900 p-3">
      <fieldset>
        <legend className="field-label">Your song. Was this on purpose?</legend>
        <div className="flex flex-wrap gap-2">
          {(Object.keys(VERDICT_LABEL) as AccidentVerdict[]).map((k) => (
            <Chip key={k} selected={verdict === k} onClick={() => setVerdict(verdict === k ? null : k)}>
              {VERDICT_LABEL[k]}
            </Chip>
          ))}
        </div>
      </fieldset>
      {verdict && (
        <TextArea
          label="What prompt led to it?"
          optional
          rows={2}
          value={note}
          onChange={(e) => setNote(e.target.value)}
          maxLength={L.promptNote.max}
          showCount
          hint="Share the part of your prompt that caused it, so others can learn from it."
        />
      )}
      <FormError message={error} />
      <Button size="sm" variant="secondary" onClick={() => void save()} loading={busy} disabled={!changed}>
        Save answer
      </Button>
    </div>
  );
}

function AccidentRow({
  accident,
  count,
  mine,
  isSongOwner,
  onChanged,
}: {
  accident: Accident;
  count: number;
  mine: boolean;
  isSongOwner: boolean;
  onChanged: () => void;
}) {
  const { user } = useAuth();
  const toast = useToast();
  const [confirm, setConfirm] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const canDelete = user && (user.id === accident.marked_by || isSongOwner);
  const remove = async () => {
    setBusy(true);
    setError(null);
    try {
      await deleteAccident(accident.id);
      setConfirm(false);
      toast.success("Moment removed.");
      onChanged();
    } catch (err) {
      setError(friendlyError(err));
    } finally {
      setBusy(false);
    }
  };
  const k = ACCIDENT_LABEL[accident.kind];
  return (
    <li id={`accident-${accident.id}`} className="scroll-mt-24 rounded-card border border-ink-600 bg-ink-900 p-4">
      <div className="flex flex-wrap items-center gap-2">
        <MomentChip songId={accident.song_id} seconds={accident.at_seconds} className="-my-2" />
        <Badge>{k.label}</Badge>
        {accident.creator_verdict && <Badge tone={accident.creator_verdict === "pure_accident" ? "success" : "neutral"}>Creator says: {VERDICT_LABEL[accident.creator_verdict]}</Badge>}
      </div>
      {accident.note && <p className="mt-2 break-words text-base text-fg-soft">{accident.note}</p>}
      {accident.creator_prompt_note && (
        <p className="mt-2 break-words rounded-lg border border-ink-600 bg-ink-850 px-3 py-2 text-sm text-fg-soft">
          <span className="font-medium text-fg">The prompt behind it: </span>
          {accident.creator_prompt_note}
        </p>
      )}
      <div className="mt-3 flex flex-wrap items-center gap-x-4 gap-y-2 text-sm">
        <MeTooButton accidentId={accident.id} markedBy={accident.marked_by} count={count} mine={mine} onChanged={onChanged} />
        <span className="flex items-center gap-1.5 text-fg-subtle">
          <Avatar profile={accident.marker} size="xs" /> Marked by {displayName(accident.marker)}
        </span>
        {canDelete && (
          <button type="button" className="btn-quiet btn-quiet-danger ml-auto" onClick={() => setConfirm(true)}>
            <Trash2 className="h-4 w-4" aria-hidden /> Remove<span className="sr-only"> the moment at {formatSeconds(accident.at_seconds)}</span>
          </button>
        )}
      </div>
      {isSongOwner && <VerdictEditor accident={accident} onSaved={onChanged} />}
      <ConfirmDialog
        open={confirm}
        onClose={() => setConfirm(false)}
        onConfirm={() => void remove()}
        title="Remove this moment?"
        description="It leaves this song and the vault, with its me too votes."
        confirmLabel="Remove moment"
        danger
        loading={busy}
        error={error}
      />
    </li>
  );
}

function MarkForm({ songId, onSaved, onCancel }: { songId: string; onSaved: () => void; onCancel: () => void }) {
  const { user } = useAuth();
  const toast = useToast();
  const [v, setV, draft] = useDraft(`accident-${songId}`, { time: "", kind: "" as AccidentKind | "", note: "" });
  const [errors, setErrors] = useState<{ time?: string; kind?: string }>({});
  const [serverError, setServerError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  const submit = async (e: FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    const formEl = e.currentTarget;
    const next: typeof errors = {};
    const secs = parseTimestamp(v.time);
    if (!v.time.trim()) next.time = "Type when it happens, like 1:23.";
    else if (secs === null) next.time = "Use minutes and seconds with a colon, like 1:23.";
    else if (secs > L.maxSeconds) next.time = "That is past one hour. Check the time.";
    if (!v.kind) next.kind = "Pick what kind of surprise it is.";
    setErrors(next);
    if (Object.keys(next).length) {
      focusFirstInvalid(formEl);
      if (next.kind && !next.time) formEl.querySelector<HTMLElement>("[data-kind-first] button")?.focus();
      return;
    }
    setBusy(true);
    setServerError(null);
    try {
      await markAccident(user!.id, { songId, atSeconds: secs!, kind: v.kind as AccidentKind, note: v.note });
      draft.clear();
      toast.success(`Moment at ${formatSeconds(secs!)} added to the vault.`);
      onSaved();
    } catch (err) {
      setServerError(isDuplicate(err) ? "You already marked a moment at that time on this song." : friendlyError(err));
    } finally {
      setBusy(false);
    }
  };

  return (
    <form onSubmit={submit} noValidate className="space-y-4 rounded-card border border-ink-600 p-4 sm:p-5">
      <h3 className="font-semibold">Mark a moment</h3>
      <DraftNote draft={draft} />
      <TextField
        label="When it happens"
        value={v.time}
        onChange={(e) => setV((p) => ({ ...p, time: e.target.value }))}
        inputMode="numeric"
        placeholder="1:23"
        className="max-w-[10rem]"
        hint="Minutes and seconds, from the start of the song. Look at the player's clock."
        error={errors.time}
      />
      <fieldset>
        <legend className="field-label">What kind of surprise?</legend>
        <div className="flex flex-wrap gap-2">
          {ACCIDENT_KINDS.map((k, i) => (
            <span key={k} data-kind-first={i === 0 ? true : undefined} className="contents">
              <Chip selected={v.kind === k} onClick={() => setV((p) => ({ ...p, kind: k }))}>
                {ACCIDENT_LABEL[k].label}
              </Chip>
            </span>
          ))}
        </div>
        <p className="field-hint">{v.kind ? ACCIDENT_LABEL[v.kind].blurb : "Pick the one that fits best. Something else is fine too."}</p>
        {errors.kind && (
          <p className="field-error flex items-start gap-1.5" role="alert">
            <AlertCircle className="mt-px h-3.5 w-3.5 shrink-0" aria-hidden />
            <span>{errors.kind}</span>
          </p>
        )}
      </fieldset>
      <TextArea
        label="A short note"
        optional
        rows={2}
        value={v.note}
        onChange={(e) => setV((p) => ({ ...p, note: e.target.value }))}
        maxLength={L.accidentNote.max}
        showCount
        hint="What you heard, in a few words."
      />
      <FormError message={serverError} />
      <div className="flex flex-col-reverse gap-2 sm:flex-row sm:justify-end">
        <Button variant="ghost" onClick={onCancel}>
          Cancel
        </Button>
        <Button type="submit" loading={busy}>
          <Sparkles className="h-4 w-4" aria-hidden /> Add to the vault
        </Button>
      </div>
    </form>
  );
}

export function HappyAccidents({ songId, ownerId }: { songId: string; ownerId: string }) {
  const { user } = useAuth();
  const qc = useQueryClient();
  const [open, setOpen] = useState(false);
  const list = useQuery({ queryKey: accidentKeys.song(songId), queryFn: () => listSongAccidents(songId) });
  const counts = useQuery({ queryKey: [...accidentKeys.song(songId), "counts"], queryFn: () => fetchSongCounts(songId) });
  const ids = (list.data ?? []).map((a) => a.id);
  const mine = useQuery({ queryKey: accidentKeys.myMeToos(user?.id, ids), enabled: Boolean(user) && ids.length > 0, queryFn: () => fetchMyMeToos(user!.id, ids) });
  const refresh = () => void qc.invalidateQueries({ queryKey: accidentKeys.all });
  const isOwner = user?.id === ownerId;
  const { canPlay } = useMomentPlayer(songId);

  return (
    <section id="happy-accidents" aria-labelledby="accidents-h" className="scroll-mt-24 space-y-4">
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <h2 id="accidents-h" className="text-xl font-[750]">
            Happy accidents
          </h2>
          <p className="mt-1 max-w-xl text-sm text-fg-muted">
            Moments where the AI did something nobody asked for, like a surprise key change or a stray ad lib. Mark one by its time. They also show in the{" "}
            <Link to="/vault" className="link">
              Happy Accident Vault
            </Link>
            .
          </p>
        </div>
        {user && !open && (
          <Button variant="secondary" size="sm" onClick={() => setOpen(true)}>
            <Sparkles className="h-4 w-4" aria-hidden /> Mark a moment
          </Button>
        )}
      </div>
      {user && open && (
        <MarkForm
          songId={songId}
          onSaved={() => {
            setOpen(false);
            refresh();
          }}
          onCancel={() => setOpen(false)}
        />
      )}
      {list.isLoading ? (
        <Spinner />
      ) : list.isError ? (
        <ErrorState compact error={list.error} onRetry={() => list.refetch()} />
      ) : (list.data ?? []).length === 0 ? (
        <div className="rounded-card border border-dashed border-ink-500 px-4 py-6 text-sm text-fg-muted">
          No moments marked yet. Heard something surprising? {user ? "Press Mark a moment and type when it happens." : null}
          {!user && (
            <ButtonLink to={`/auth?next=${encodeURIComponent(`/songs/${songId}`)}`} size="sm" variant="secondary" className="mt-3 flex w-max">
              Sign in to mark one
            </ButtonLink>
          )}
        </div>
      ) : (
        <ul className="space-y-3">
          {list.data!.map((a) => (
            <AccidentRow key={a.id} accident={a} count={counts.data?.get(a.id) ?? 0} mine={Boolean(mine.data?.has(a.id))} isSongOwner={isOwner} onChanged={refresh} />
          ))}
        </ul>
      )}
      {(list.data ?? []).length > 0 && !canPlay && <p className="text-xs text-fg-subtle">Play the song and watch its clock to find each moment.</p>}
    </section>
  );
}
