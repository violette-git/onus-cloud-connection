/**
 * A gentle card for the owner only: their songs with no AI label yet, each with a one-tap picker.
 * Shown on Settings. Hiding it is remembered on this device; it never nags and nobody else sees it.
 */
import { useState } from "react";
import { Link } from "react-router-dom";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { Tags, X } from "lucide-react";
import { setSongAiLevel, songsWithoutAiLevel } from "../lib/features/songTools";
import { AI_LEVELS, toolInfo, type AiLevel } from "../lib/tools";
import { friendlyError } from "../lib/errors";
import { useToast } from "./Toast";
import { Chip } from "./ui";

const SHOWN = 5;
const hideKey = (uid: string) => `onus:ai-label-prompt-hidden:${uid}`;

function readHidden(uid: string): boolean {
  try {
    return typeof window !== "undefined" && window.localStorage.getItem(hideKey(uid)) === "1";
  } catch {
    return false;
  }
}

export function AiLabelPrompt({ uid }: { uid: string }) {
  const qc = useQueryClient();
  const toast = useToast();
  const [hidden, setHidden] = useState(() => readHidden(uid));
  const [saving, setSaving] = useState<string | null>(null);
  const key = ["songs-without-ai-label", uid];
  const q = useQuery({ queryKey: key, queryFn: () => songsWithoutAiLevel(uid, 50), enabled: !hidden, staleTime: 60_000, retry: false });
  const list = q.data ?? [];
  if (hidden || q.isError || list.length === 0) return null;

  const hide = () => {
    try {
      window.localStorage.setItem(hideKey(uid), "1");
    } catch {
      /* private mode: hidden for this visit only */
    }
    setHidden(true);
  };

  const pick = async (songId: string, title: string, level: AiLevel) => {
    setSaving(songId);
    try {
      await setSongAiLevel(songId, level);
      qc.setQueryData<typeof list>(key, (old) => (old ?? []).filter((s) => s.id !== songId));
      toast.success(`Labeled ${title}.`);
      await Promise.all([qc.invalidateQueries({ queryKey: ["song", songId] }), qc.invalidateQueries({ queryKey: ["my-songs"] })]);
    } catch (err) {
      toast.error(friendlyError(err, "ONUS could not save the label just now. Try again."));
    } finally {
      setSaving(null);
    }
  };

  const n = list.length;
  return (
    <section className="card mt-8 p-6 sm:p-8" aria-labelledby="ai-label-h">
      <div className="flex items-start justify-between gap-3">
        <div className="flex items-start gap-3">
          <Tags className="mt-1 h-5 w-5 shrink-0 text-accent-text" aria-hidden />
          <div>
            <h2 id="ai-label-h" className="text-lg font-[750]">
              Add an AI label to {n === 50 ? "50 or more" : n} of your {n === 1 ? "song" : "songs"}
            </h2>
            <p className="mt-1 text-sm text-fg-muted">
              The label tells listeners how much of a song AI made. It's optional, and only you see this card.
            </p>
            <dl className="mt-3 grid gap-1 text-xs text-fg-muted sm:grid-cols-2">
              {AI_LEVELS.map((l) => (
                <div key={l.id}>
                  <dt className="inline font-semibold text-fg-soft">{l.label}: </dt>
                  <dd className="inline">{l.help}</dd>
                </div>
              ))}
            </dl>
          </div>
        </div>
        <button
          type="button"
          onClick={hide}
          className="inline-flex h-9 w-9 shrink-0 items-center justify-center rounded-md text-fg-muted hover:bg-ink-800 hover:text-fg"
          aria-label="Hide this card"
          title="Hide this card"
        >
          <X className="h-4 w-4" aria-hidden />
        </button>
      </div>
      <ul className="mt-5 space-y-4">
        {list.slice(0, SHOWN).map((s) => (
          <li key={s.id} className="border-t border-ink-600 pt-4 first:border-t-0 first:pt-0">
            <p className="text-sm">
              <Link to={`/songs/${s.id}`} className="font-medium text-fg hover:text-accent-text">
                {s.title}
              </Link>
              <span className="ml-2 text-xs text-fg-subtle">Made with {toolInfo(s.made_with).label}</span>
            </p>
            <div className="mt-2 flex flex-wrap gap-2" role="group" aria-label={`AI label for ${s.title}`}>
              {AI_LEVELS.map((l) => (
                <span key={l.id} title={l.help}>
                  <Chip check={false} onClick={() => (saving ? undefined : void pick(s.id, s.title, l.id))}>
                    {l.label}
                    <span className="sr-only">: {l.help}</span>
                  </Chip>
                </span>
              ))}
            </div>
          </li>
        ))}
      </ul>
      {n > SHOWN ? <p className="mt-4 text-sm text-fg-muted">Label these and the next ones show up here.</p> : null}
    </section>
  );
}
