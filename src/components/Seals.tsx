/** Sealed Song (idea 6): the shared form, dates and the reactions shown on a profile. */
import { useState, type FormEvent, type ReactNode } from "react";
import { useQuery } from "@tanstack/react-query";
import { EyeOff, Gift, Info } from "lucide-react";
import { useDraft } from "../hooks/useDraft";
import { listSealReactions, sealKeys } from "../lib/features/seals";
import { SUNO_SONG_LINK_ERROR, SUNO_SONG_LINK_HINT, SUNO_SONG_URL } from "../lib/features/shared";
import { settleSunoLink } from "../lib/features/sunoLink";
import type { Seal, SealReaction } from "../lib/types";
import { DraftNote, FormError, RequiredNote, TextArea, TextField, focusFirstInvalid } from "./Field";
import { SunoLinkField } from "./SunoLinkField";
import { isSunoSongUrl } from "../lib/suno";
import { Button } from "./ui";

export const SEAL_LIMITS = {
  recipient: 80,
  title: 120,
  lyricLine: 300,
  message: 2000,
  note: 30,
  fromName: 60,
} as const;

/** The emoji a recipient can send back, each with a plain name for screen readers and tooltips. */
export const SEAL_EMOJI: Array<{ emoji: string; name: string }> = [
  { emoji: "\u2764\uFE0F", name: "Love it" },
  { emoji: "\u{1F979}", name: "Moved" },
  { emoji: "\u{1F62D}", name: "Happy tears" },
  { emoji: "\u{1F64C}", name: "So good" },
  { emoji: "\u{1F602}", name: "Made me laugh" },
  { emoji: "\u{1F92F}", name: "Blown away" },
];

/** "2030-12-01" (from a date box) to the start of that day in the reader's time zone, as ISO. */
export function dateInputToIso(value: string): string | null {
  const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(value);
  if (!m) return null;
  const d = new Date(Number(m[1]), Number(m[2]) - 1, Number(m[3]));
  return Number.isNaN(d.getTime()) ? null : d.toISOString();
}

export function isoToDateInput(iso: string | null | undefined): string {
  if (!iso) return "";
  const d = new Date(iso);
  const pad = (n: number) => String(n).padStart(2, "0");
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
}

/** A date in full words, like "Sunday, December 1, 2030". */
export function longDate(iso: string): string {
  return new Date(iso).toLocaleDateString("en-US", { weekday: "long", month: "long", day: "numeric", year: "numeric" });
}

export function isLocked(seal: Pick<Seal, "unlock_at">, now = Date.now()): boolean {
  return Boolean(seal.unlock_at && new Date(seal.unlock_at).getTime() > now);
}

/** The Suno song link to start a seal with, from a stored link and, when known, the song id. The form looks up a short one. */
export function sealSongUrl(url: string | null | undefined, songId?: string | null): string | null {
  if (songId) return `https://suno.com/song/${songId}`;
  return url && isSunoSongUrl(url) ? url.trim() : null;
}

/** Plain reminder for the creator, shown on the form and the list. */
export function KeepUnlistedNote({ className }: { className?: string }) {
  return (
    <div className={`flex items-start gap-2.5 rounded-card border border-warn/30 bg-warn/10 px-4 py-3 text-sm text-fg-soft ${className ?? ""}`}>
      <Info className="mt-0.5 h-4 w-4 shrink-0 text-warn" aria-hidden />
      <p>
        Keep the song unlisted on Suno until the unlock date. ONUS keeps the page sealed, but anyone who finds the song on Suno could hear it early.
      </p>
    </div>
  );
}

export interface SealFormValues {
  recipientName: string;
  title: string;
  sunoUrl: string;
  lyricLine: string;
  message: string;
  unlockDate: string;
}

export const EMPTY_SEAL: SealFormValues = { recipientName: "", title: "", sunoUrl: "", lyricLine: "", message: "", unlockDate: "" };

interface Errors {
  recipientName?: string;
  title?: string;
  sunoUrl?: string;
  unlockDate?: string;
}

/**
 * The form for a new or edited sealed song. Pass a draftName to keep what people type on this
 * device (new seals); pass null when editing an existing one.
 */
export function SealForm({
  initial,
  draftName,
  submitLabel,
  onSubmit,
  onCancel,
  sourceNote,
}: {
  initial: SealFormValues;
  draftName: string | null;
  submitLabel: string;
  /** Returns an error sentence to show, or null when it worked. */
  onSubmit: (values: SealFormValues, clearDraft: () => void) => Promise<string | null>;
  onCancel: () => void;
  sourceNote?: string | null;
}) {
  const [v, setV, draft] = useDraft<SealFormValues>(draftName, initial);
  const [errors, setErrors] = useState<Errors>({});
  const [serverError, setServerError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const set = (patch: Partial<SealFormValues>) => setV((p) => ({ ...p, ...patch }));

  const submit = async (e: FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    const formEl = e.currentTarget;
    const next: Errors = {};
    if (!v.recipientName.trim()) next.recipientName = "Write who the song is for, like their first name.";
    if (!v.title.trim()) next.title = "Give the song a title.";
    const { url, error } = await settleSunoLink(v.sunoUrl, setBusy);
    if (!url) next.sunoUrl = "Paste the Suno song link.";
    else if (error) next.sunoUrl = error;
    else if (!SUNO_SONG_URL.test(url)) next.sunoUrl = SUNO_SONG_LINK_ERROR;
    if (v.unlockDate) {
      const iso = dateInputToIso(v.unlockDate);
      if (!iso) next.unlockDate = "Pick a date from the calendar, or leave it empty.";
      // An unchanged date that has already passed is fine when editing.
      else if (v.unlockDate !== initial.unlockDate && new Date(iso).getTime() <= Date.now()) next.unlockDate = "Pick a date after today, or leave it empty so they can open it right away.";
    }
    setErrors(next);
    if (Object.keys(next).length) {
      focusFirstInvalid(formEl);
      return;
    }
    setBusy(true);
    setServerError(null);
    const err = await onSubmit({ ...v, sunoUrl: url }, () => draft.clear());
    setBusy(false);
    setServerError(err);
  };

  return (
    <form onSubmit={submit} noValidate className="space-y-8">
      <div className="space-y-3">
        <RequiredNote />
        {draftName && <DraftNote draft={draft} />}
        {sourceNote && <p className="text-sm text-fg-muted">{sourceNote}</p>}
      </div>
      <section className="card space-y-6 p-6 sm:p-8" aria-labelledby="seal-who-h">
        <h2 id="seal-who-h" className="text-lg font-[750]">
          Who it is for
        </h2>
        <TextField
          label="Their name"
          value={v.recipientName}
          onChange={(e) => set({ recipientName: e.target.value })}
          maxLength={SEAL_LIMITS.recipient}
          placeholder="June"
          hint="Shown on their page, like: A song for June."
          error={errors.recipientName}
        />
        <TextArea
          label="A message from you"
          optional
          rows={4}
          value={v.message}
          onChange={(e) => set({ message: e.target.value })}
          maxLength={SEAL_LIMITS.message}
          showCount
          hint="They read this first, with the title, before they hear anything."
        />
      </section>

      <section className="card space-y-6 p-6 sm:p-8" aria-labelledby="seal-song-h">
        <h2 id="seal-song-h" className="text-lg font-[750]">
          The song
        </h2>
        <TextField
          label="Song title"
          value={v.title}
          onChange={(e) => set({ title: e.target.value })}
          maxLength={SEAL_LIMITS.title}
          showCount
          error={errors.title}
        />
        <SunoLinkField
          label="Suno song link"
          value={v.sunoUrl}
          onChange={(sunoUrl) => {
            set({ sunoUrl });
            setErrors((x) => ({ ...x, sunoUrl: undefined }));
          }}
          hint={`${SUNO_SONG_LINK_HINT} It plays inside the page at the last step.`}
          error={errors.sunoUrl}
        />
        <TextField
          label="One line from the lyrics"
          optional
          value={v.lyricLine}
          onChange={(e) => set({ lyricLine: e.target.value })}
          maxLength={SEAL_LIMITS.lyricLine}
          showCount
          hint="Shown on its own as the second step, so pick a line that means something to them."
        />
      </section>

      <section className="card space-y-6 p-6 sm:p-8" aria-labelledby="seal-when-h">
        <h2 id="seal-when-h" className="text-lg font-[750]">
          When it opens
        </h2>
        <TextField
          label="Unlock date"
          type="date"
          optional
          value={v.unlockDate}
          onChange={(e) => set({ unlockDate: e.target.value })}
          hint="Until this day their page only shows the date and a countdown. Leave it empty to let them open it right away."
          error={errors.unlockDate}
        />
        <KeepUnlistedNote />
      </section>

      <FormError message={serverError} />
      <div className="flex flex-col-reverse gap-3 sm:flex-row sm:justify-end">
        <Button variant="ghost" size="lg" onClick={onCancel}>
          Cancel
        </Button>
        <Button type="submit" size="lg" loading={busy}>
          <Gift className="h-4 w-4" aria-hidden /> {submitLabel}
        </Button>
      </div>
    </form>
  );
}

/** Reactions the recipients said the creator may show, for a profile page. Renders nothing when there are none. */
export function ProfileSealReactions({ profileId }: { profileId: string }) {
  const q = useQuery({
    queryKey: sealKeys.reactions(profileId),
    queryFn: () => listSealReactions(profileId),
  });
  // The creator can read all their reactions; a profile shows only the ones the recipient allowed.
  const shown = (q.data ?? []).filter((r) => r.show_on_profile).slice(0, 6);
  if (!shown.length) return null;
  return (
    <section aria-labelledby="seal-reactions-h" className="card p-5 sm:p-6">
      <h2 id="seal-reactions-h" className="text-base font-[750]">
        From people who got a sealed song
      </h2>
      <p className="mt-1 text-sm text-fg-muted">Each person chose to let these show here.</p>
      <ul className="mt-4 grid gap-3 sm:grid-cols-2">
        {shown.map((r) => (
          <ReactionCard key={r.seal_id} reaction={r} />
        ))}
      </ul>
    </section>
  );
}

export function ReactionCard({ reaction, children }: { reaction: SealReaction; children?: ReactNode }) {
  return (
    <li className="rounded-card border border-ink-600 bg-ink-900 px-4 py-3">
      <p className="break-words text-base text-fg">{reaction.reaction}</p>
      <p className="mt-1 text-xs text-fg-subtle">
        {reaction.from_name ? `From ${reaction.from_name}` : "From the person it was for"}
        {reaction.song_title ? ` · for "${reaction.song_title}"` : ""}
      </p>
      {children}
    </li>
  );
}

export function HiddenLabel() {
  return (
    <span className="inline-flex items-center gap-1 text-xs text-fg-subtle">
      <EyeOff className="h-3.5 w-3.5" aria-hidden /> Not on your profile
    </span>
  );
}
