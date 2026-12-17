import { useId, useState, type FormEvent, type ReactNode } from "react";
import { useNavigate } from "react-router-dom";
import { useQueryClient } from "@tanstack/react-query";
import { ArrowDown, ArrowUp, Plus, X } from "lucide-react";
import { useAuth } from "../auth/AuthProvider";
import { useDraft } from "../hooks/useDraft";
import type { RelayPieceKind } from "../lib/types";
import { friendlyError } from "../lib/errors";
import { createRelay, relayKeys } from "../lib/features/relay";
import { RELAY_KINDS, RELAY_KIND_HINT, RELAY_KIND_LABEL } from "../lib/features/familyRecipeRelayWords";
import { Breadcrumbs } from "../components/Breadcrumbs";
import { PageHeader } from "../components/Cards";
import { DraftNote, FormError, RequiredNote, TextField, focusFirstInvalid } from "../components/Field";
import { Button } from "../components/ui";

const START: RelayPieceKind[] = ["style_tag", "style_tag", "section_tag", "lyric_line", "lyric_line", "lyric_line"];
const MIN = 4;
const MAX = 8;

function IconButton({ label, onClick, disabled, children }: { label: string; onClick: () => void; disabled?: boolean; children: ReactNode }) {
  return (
    <button
      type="button"
      onClick={onClick}
      disabled={disabled}
      aria-label={label}
      data-tip={label}
      className="inline-flex h-9 w-9 items-center justify-center rounded-md border border-ink-500 bg-ink-800 text-fg-soft hover:bg-ink-700 hover:text-fg focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent-ring disabled:opacity-40"
    >
      {children}
    </button>
  );
}

export default function RelayNew() {
  const { user } = useAuth();
  const navigate = useNavigate();
  const qc = useQueryClient();
  const baseId = useId();
  const [v, setV, draft] = useDraft("relay", { title: "", kinds: START });
  const [errors, setErrors] = useState<{ title?: string }>({});
  const [serverError, setServerError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const kinds = v.kinds;

  const setKinds = (next: RelayPieceKind[]) => setV((p) => ({ ...p, kinds: next }));
  const move = (i: number, by: number) => {
    const next = [...kinds];
    const j = i + by;
    if (j < 0 || j >= next.length) return;
    [next[i], next[j]] = [next[j]!, next[i]!];
    setKinds(next);
  };

  const submit = async (e: FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    const form = e.currentTarget;
    const next: typeof errors = {};
    const t = v.title.trim();
    if (t.length < 3) next.title = "Give the relay a name of at least 3 characters.";
    setErrors(next);
    if (Object.keys(next).length) {
      focusFirstInvalid(form);
      return;
    }
    setBusy(true);
    setServerError(null);
    try {
      const relay = await createRelay(user!.id, { title: t, pieceKinds: kinds });
      draft.clear();
      await qc.invalidateQueries({ queryKey: relayKeys.all });
      navigate(`/relays/${relay.id}`);
    } catch (err) {
      setServerError(friendlyError(err));
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="container-onus py-12 sm:py-16">
      <Breadcrumbs trail={[{ to: "/make", label: "Make" }, { to: "/relays", label: "Prompt relays" }]} current="Start a relay" />
      <div className="mx-auto mt-6 max-w-2xl">
        <PageHeader
          eyebrow="New relay"
          title="Start a prompt relay"
          description="Pick a name and the order of pieces. Each piece is one player's turn, so the number of pieces is the number of players. You add the first piece."
        />
        <form onSubmit={submit} noValidate className="card mt-10 space-y-7 p-6 sm:p-8">
          <div className="space-y-3">
            <RequiredNote />
            <DraftNote draft={draft} />
          </div>
          <TextField
            label="Relay name"
            value={v.title}
            onChange={(e) => setV((p) => ({ ...p, title: e.target.value }))}
            maxLength={90}
            showCount
            placeholder="Midnight diner song"
            hint="Everyone sees this name. Keep the theme loose so players can surprise each other."
            error={errors.title}
          />
          <fieldset>
            <legend className="field-label flex w-full items-baseline justify-between gap-3">
              <span>Order of pieces</span>
              <span className="text-xs font-normal tabular-nums text-fg-subtle">
                {kinds.length} pieces, so {kinds.length} players
              </span>
            </legend>
            <dl className="mb-4 space-y-1 rounded-lg border border-ink-600 bg-ink-900 px-3.5 py-3 text-sm">
              {RELAY_KINDS.map((k) => (
                <div key={k} className="sm:flex sm:gap-2">
                  <dt className="font-medium text-fg">{RELAY_KIND_LABEL[k]}:</dt>
                  <dd className="text-fg-muted">{RELAY_KIND_HINT[k]}</dd>
                </div>
              ))}
            </dl>
            <ol className="space-y-2">
              {kinds.map((k, i) => {
                const selId = `${baseId}-kind-${i}`;
                return (
                  <li key={i} className="flex flex-wrap items-center gap-2 rounded-lg border border-ink-600 bg-ink-900 px-3 py-2">
                    <label htmlFor={selId} className="w-20 shrink-0 text-sm font-medium text-fg-soft">
                      Piece {i + 1}
                      {i === 0 && <span className="block text-xs font-normal text-fg-subtle">(yours)</span>}
                    </label>
                    <select
                      id={selId}
                      className="input h-9 min-w-0 flex-1 py-0"
                      value={k}
                      onChange={(e) => setKinds(kinds.map((x, j) => (j === i ? (e.target.value as RelayPieceKind) : x)))}
                    >
                      {RELAY_KINDS.map((opt) => (
                        <option key={opt} value={opt}>
                          {RELAY_KIND_LABEL[opt]}
                        </option>
                      ))}
                    </select>
                    <span className="flex gap-1">
                      <IconButton label={`Move piece ${i + 1} up`} onClick={() => move(i, -1)} disabled={i === 0}>
                        <ArrowUp className="h-4 w-4" aria-hidden />
                      </IconButton>
                      <IconButton label={`Move piece ${i + 1} down`} onClick={() => move(i, 1)} disabled={i === kinds.length - 1}>
                        <ArrowDown className="h-4 w-4" aria-hidden />
                      </IconButton>
                      <IconButton label={`Remove piece ${i + 1}`} onClick={() => setKinds(kinds.filter((_, j) => j !== i))} disabled={kinds.length <= MIN}>
                        <X className="h-4 w-4" aria-hidden />
                      </IconButton>
                    </span>
                  </li>
                );
              })}
            </ol>
            <div className="mt-3 flex flex-wrap items-center gap-3">
              <Button variant="secondary" size="sm" onClick={() => setKinds([...kinds, "lyric_line"])} disabled={kinds.length >= MAX}>
                <Plus className="h-4 w-4" aria-hidden /> Add a piece
              </Button>
              <p className="text-xs text-fg-subtle">A relay has {MIN} to {MAX} pieces.</p>
            </div>
          </fieldset>
          <FormError message={serverError} />
          <div className="flex flex-col-reverse gap-2 border-t border-ink-600 pt-6 sm:flex-row sm:justify-end">
            <Button variant="ghost" onClick={() => navigate(-1)}>
              Cancel
            </Button>
            <Button type="submit" size="lg" loading={busy}>
              Start relay
            </Button>
          </div>
        </form>
      </div>
    </div>
  );
}
