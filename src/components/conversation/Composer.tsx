import { useEffect, useRef, useState, type FormEvent, type KeyboardEvent } from "react";
import { useAuth } from "../../auth/AuthProvider";
import { useDraft } from "../../hooks/useDraft";
import { supabase } from "../../lib/supabase";
import { COMMENT_SELECT } from "../../lib/selects";
import type { Comment } from "../../lib/types";
import { LIMITS } from "../../lib/constants";
import { friendlyError } from "../../lib/errors";
import { conversationErrorText, isMissingFeature } from "../../lib/conversation";
import { momentText, momentTrouble, parseMoment } from "../../lib/features/new/moments";
import { useMomentPlayer, type MomentPlayer } from "../../lib/momentPlayer";
import { Button, cx } from "../ui";
import { MomentField } from "./MomentField";
import { TagBox } from "./TagBox";

/** Write a comment or a reply on a song. Keeps a draft on this device until it posts. */
export function ConversationComposer({
  songId,
  parentId,
  replyingTo,
  onPosted,
  onCancel,
  autoFocus,
  compact,
  moments = false,
}: {
  songId: string;
  parentId?: string;
  /** Name of the person being answered, for the label. */
  replyingTo?: string;
  onPosted: (comment: Comment | null) => void;
  onCancel?: () => void;
  autoFocus?: boolean;
  compact?: boolean;
  /** The comment may point at a moment of the song. "radio": only at the second the station is at. */
  moments?: boolean | "radio";
}) {
  const { user } = useAuth();
  const [body, setBody, draft] = useDraft(`comment:song:${songId}:${parentId ?? "top"}`, "");
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const id = `convo-${parentId ?? "root"}-${songId}`;
  const timed = Boolean(moments) && !parentId;
  const playing = useMomentPlayer(songId);
  /** The time the comment got by itself, whether the writer took it off, and the song's length once known (the radio moves on, the comment stays). */
  const own = useRef<{ songId: string; time: string | null; off: boolean; length: number | null }>({ songId, time: null, off: false, length: null });
  if (own.current.songId !== songId) own.current = { songId, time: null, off: false, length: null };
  own.current.length = playing.length() ?? own.current.length;
  const player: MomentPlayer = { ...playing, length: () => own.current.length };
  const [time, setTime, timeDraft] = useDraft<string | null>(timed ? `comment:song:${songId}:top:time` : null, null);
  const [timeWrong, setTimeWrong] = useState(false);
  /** Where the song was at the first letter. */
  const [typedAt, setTypedAt] = useState<number | null>(null);
  useEffect(() => setTypedAt(null), [songId]);
  const label = parentId ? `Reply to ${replyingTo ?? "this comment"}` : "Add a comment";

  const submit = async (e?: FormEvent) => {
    e?.preventDefault();
    if (busy || !user) return;
    const b = body.trim();
    if (b.length < LIMITS.commentBody.min) {
      setError("Write something first.");
      return;
    }
    // An empty box is no time at all.
    const typed = timed ? (time?.trim() ?? "") : "";
    const trouble = typed ? momentTrouble(typed, player.length()) : null;
    setTimeWrong(Boolean(trouble));
    if (trouble) {
      setError(trouble);
      document.getElementById(`${id}-time`)?.focus();
      return;
    }
    const at = typed ? parseMoment(typed) : null;
    setBusy(true);
    setError(null);
    const row = { author_id: user.id, body: b, parent_id: parentId ?? null, song_id: songId, post_id: null };
    const send = (r: Record<string, unknown>) => supabase.from("comments").insert(r).select(COMMENT_SELECT).maybeSingle();
    let { data, error: err } = await send(at === null ? row : { ...row, at_ms: at * 1000 });
    // A database without moments still takes the words.
    if (err && at !== null && isMissingFeature(err)) ({ data, error: err } = await send(row));
    setBusy(false);
    if (err) {
      setError(conversationErrorText(err) ?? friendlyError(err));
      return;
    }
    draft.clear();
    timeDraft.clear();
    setTypedAt(null);
    own.current = { ...own.current, time: null, off: false };
    const c = data as Comment | null;
    onPosted(c && typeof c.body === "string" && c.id ? c : null);
  };

  const onKeyDown = (e: KeyboardEvent<HTMLTextAreaElement>) => {
    // Ctrl or Cmd + Enter posts; Escape closes a reply box.
    if (e.key === "Enter" && (e.metaKey || e.ctrlKey)) {
      e.preventDefault();
      void submit();
    } else if (e.key === "Escape" && onCancel) {
      e.preventDefault();
      onCancel();
    }
  };

  const near = body.length > LIMITS.commentBody.max * 0.9;
  return (
    <form onSubmit={submit} noValidate className="flex flex-col gap-2">
      <label className="sr-only" htmlFor={id}>
        {label}
      </label>
      <TagBox
        id={id}
        on={{ kind: "song", id: songId }}
        className={cx("input resize-y leading-relaxed", compact || parentId ? "min-h-[64px]" : "min-h-[84px]")}
        rows={parentId ? 2 : 3}
        value={body}
        maxLength={LIMITS.commentBody.max}
        onText={(text) => {
          if (timed && !text) {
            setTypedAt(null);
            if (time !== null && time === own.current.time) setTime(null);
            own.current.time = null;
          } else if (timed && !body) {
            // The first letter fixes the second, and the comment keeps it unless the writer takes it off.
            setTypedAt(player.now());
            const at = player.own();
            if (at !== null && time === null && !own.current.off) {
              own.current.time = momentText(at);
              setTime(own.current.time);
            }
          }
          setBody(text);
        }}
        onKeyDown={onKeyDown}
        placeholder={parentId ? `Reply to ${replyingTo ?? "this comment"}` : "What do you hear? Say something kind and useful"}
        autoFocus={autoFocus}
        aria-invalid={error && !timeWrong ? true : undefined}
        aria-describedby={error ? `${id}-err` : undefined}
      />
      {error && (
        <p id={`${id}-err`} role="alert" className="text-xs text-danger">
          {error}
        </p>
      )}
      <div className="flex flex-wrap items-center justify-end gap-2">
        {timed && (
          <MomentField
            id={`${id}-time`}
            player={player}
            value={time}
            typedAt={typedAt}
            byHand={moments !== "radio"}
            wrong={timeWrong}
            onChange={(v) => {
              if (v === null) own.current.off = true;
              setTime(v);
              if (timeWrong) setError(null);
              setTimeWrong(false);
            }}
          />
        )}
        <span className={cx("mr-auto text-xs tabular-nums", near ? "text-warn" : "text-fg-subtle")}>
          {body.length}/{LIMITS.commentBody.max}
        </span>
        {onCancel && (
          <Button variant="ghost" size="sm" onClick={onCancel}>
            Cancel
          </Button>
        )}
        <Button type="submit" size="sm" loading={busy}>
          {parentId ? "Reply" : "Comment"}
        </Button>
      </div>
    </form>
  );
}
