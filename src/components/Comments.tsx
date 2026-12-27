import { useState, type FormEvent } from "react";
import { Link } from "react-router-dom";
import { TagBox } from "./conversation/TagBox";
import { TagText, UntagButton } from "./conversation/TagText";
import { useCommentInAddress } from "./conversation/useCommentInAddress";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { CornerDownRight, MessageCircle, Trash2 } from "lucide-react";
import { useAuth } from "../auth/AuthProvider";
import { useDraft } from "../hooks/useDraft";
import { supabase } from "../lib/supabase";
import { COMMENT_SELECT } from "../lib/selects";
import type { Comment } from "../lib/types";
import { LIMITS } from "../lib/constants";
import { displayName, timeAgo } from "../lib/format";
import { friendlyError } from "../lib/errors";
import { useSignInRedirect } from "../hooks/useSocial";
import { Avatar } from "./Avatar";
import { ConfirmDialog } from "./Dialog";
import { ReportButton } from "./ReportButton";
import { EmptyState, ErrorState } from "./States";
import { useToast } from "./Toast";
import { Button } from "./ui";

type Target = { kind: "song" | "post"; id: string; ownerId: string };

function Composer({
  target,
  parentId,
  onDone,
  onCancel,
  autoFocus,
}: {
  target: Target;
  parentId?: string;
  onDone: () => void;
  onCancel?: () => void;
  autoFocus?: boolean;
}) {
  const { user } = useAuth();
  const [body, setBody, draft] = useDraft(`comment:${target.kind}:${target.id}:${parentId ?? "top"}`, "");
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const label = parentId ? "Write a reply" : "Add a comment";

  const submit = async (e: FormEvent) => {
    e.preventDefault();
    const b = body.trim();
    if (b.length < LIMITS.commentBody.min) {
      setError("Write something first.");
      return;
    }
    setBusy(true);
    setError(null);
    const row = {
      author_id: user!.id,
      body: b,
      parent_id: parentId ?? null,
      song_id: target.kind === "song" ? target.id : null,
      post_id: target.kind === "post" ? target.id : null,
    };
    const { error: err } = await supabase.from("comments").insert(row);
    setBusy(false);
    if (err) setError(friendlyError(err));
    else {
      draft.clear();
      onDone();
    }
  };

  return (
    <form onSubmit={submit} noValidate className="flex flex-col gap-2">
      <label className="sr-only" htmlFor={`c-${parentId ?? "root"}-${target.id}`}>
        {label}
      </label>
      <TagBox
        on={target}
        id={`c-${parentId ?? "root"}-${target.id}`}
        className="input min-h-[72px] resize-y leading-relaxed"
        rows={parentId ? 2 : 3}
        value={body}
        maxLength={LIMITS.commentBody.max}
        onText={setBody}
        placeholder={parentId ? "Reply to this comment" : "Say something kind and useful"}
        autoFocus={autoFocus}
        aria-invalid={error ? true : undefined}
      />
      {error && (
        <p role="alert" className="text-xs text-danger">
          {error}
        </p>
      )}
      <div className="flex items-center justify-end gap-2">
        <span className="mr-auto text-xs tabular-nums text-fg-subtle">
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

function CommentItem({
  comment,
  canDelete,
  onDelete,
  onReply,
  isReply,
}: {
  comment: Comment;
  canDelete: boolean;
  onDelete: () => void;
  onReply?: () => void;
  isReply?: boolean;
}) {
  const { user } = useAuth();
  return (
    <div id={`comment-${comment.id}`} className="flex scroll-mt-24 gap-3 rounded-md">
      <Link to={comment.author ? `/u/${comment.author.handle}` : "#"} className="shrink-0" aria-label={displayName(comment.author)}>
        <Avatar profile={comment.author} size={isReply ? "xs" : "sm"} />
      </Link>
      <div className="min-w-0 flex-1">
        <div className="flex flex-wrap items-baseline gap-x-2 text-sm">
          {comment.author ? (
            <Link to={`/u/${comment.author.handle}`} className="font-medium text-fg hover:text-accent-text">
              {displayName(comment.author)}
            </Link>
          ) : (
            <span className="font-medium text-fg-soft">Unknown</span>
          )}
          <span className="text-xs text-fg-subtle">{timeAgo(comment.created_at)}</span>
        </div>
        <p className="mt-1 whitespace-pre-line break-words text-sm text-fg-soft">
          <TagText comment={comment} />
        </p>
        <div className="-ml-2 mt-1 flex flex-wrap items-center gap-1">
          {onReply && user && (
            <button type="button" onClick={onReply} className="btn-quiet">
              <CornerDownRight className="h-3.5 w-3.5" aria-hidden /> Reply
            </button>
          )}
          {canDelete && (
            <button type="button" onClick={onDelete} className="btn-quiet btn-quiet-danger">
              <Trash2 className="h-3.5 w-3.5" aria-hidden /> Delete
            </button>
          )}
          <UntagButton comment={comment} />
          {user?.id !== comment.author_id && <ReportButton targetType="comment" targetId={comment.id} />}
        </div>
      </div>
    </div>
  );
}

/** Comments on a song or post: top-level comments plus one level of replies. */
export function Comments({ target }: { target: Target }) {
  const { user } = useAuth();
  const qc = useQueryClient();
  const toast = useToast();
  const toSignIn = useSignInRedirect();
  const [replyTo, setReplyTo] = useState<string | null>(null);
  const [deleting, setDeleting] = useState<Comment | null>(null);
  const [busy, setBusy] = useState(false);
  const [deleteError, setDeleteError] = useState<string | null>(null);
  const key = ["comments", target.kind, target.id];

  const q = useQuery({
    queryKey: key,
    queryFn: async () => {
      const col = target.kind === "song" ? "song_id" : "post_id";
      const { data, error } = await supabase.from("comments").select(COMMENT_SELECT).eq(col, target.id).order("created_at", { ascending: true }).limit(500);
      if (error) throw error;
      return (data ?? []) as Comment[];
    },
  });

  const refresh = () => Promise.all([qc.invalidateQueries({ queryKey: key }), qc.invalidateQueries({ queryKey: ["stats", target.kind] })]);

  const all = q.data ?? [];
  useCommentInAddress(q.data);
  const top = all.filter((c) => !c.parent_id);
  const replies = (id: string) => all.filter((c) => c.parent_id === id);
  const canDelete = (c: Comment) => Boolean(user) && (c.author_id === user!.id || target.ownerId === user!.id);

  const confirmDelete = async () => {
    if (!deleting) return;
    setBusy(true);
    setDeleteError(null);
    const { error } = await supabase.from("comments").delete().eq("id", deleting.id);
    setBusy(false);
    if (error) {
      setDeleteError(friendlyError(error));
      return;
    }
    setDeleting(null);
    toast.success("Comment deleted.");
    await refresh();
  };

  return (
    <section id="comments" aria-labelledby="comments-heading" className="scroll-mt-24">
      <div className="flex items-baseline justify-between gap-3">
        <h2 id="comments-heading" className="text-lg font-[750]">
          Comments
        </h2>
        {all.length > 0 && <span className="text-sm text-fg-subtle">{all.length}</span>}
      </div>

      <div className="card mt-4 p-4 sm:p-5">
        {user ? (
          <Composer target={target} onDone={() => void refresh()} />
        ) : (
          <div className="flex flex-col items-start gap-3 sm:flex-row sm:items-center sm:justify-between">
            <p className="text-sm text-fg-muted">Sign in to join the conversation.</p>
            <Button size="sm" onClick={toSignIn}>
              Sign in to comment
            </Button>
          </div>
        )}
      </div>

      <div className="mt-6">
        {q.isLoading ? (
          <div className="space-y-4" aria-busy="true" aria-label="Loading comments">
            <div className="skeleton h-14 w-full" />
            <div className="skeleton h-14 w-4/5" />
          </div>
        ) : q.isError ? (
          <ErrorState compact error={q.error} onRetry={() => q.refetch()} />
        ) : top.length === 0 ? (
          <EmptyState icon={<MessageCircle className="h-5 w-5" aria-hidden />} title="No comments yet" body="Start the conversation." />
        ) : (
          <ul className="space-y-6">
            {top.map((c) => {
              const kids = replies(c.id);
              return (
                <li key={c.id}>
                  <CommentItem comment={c} canDelete={canDelete(c)} onDelete={() => setDeleting(c)} onReply={() => setReplyTo(replyTo === c.id ? null : c.id)} />
                  {(kids.length > 0 || replyTo === c.id) && (
                    <div className="ml-4 mt-4 space-y-4 border-l border-ink-600 pl-4 sm:ml-11">
                      {kids.map((r) => (
                        <CommentItem key={r.id} comment={r} canDelete={canDelete(r)} onDelete={() => setDeleting(r)} isReply />
                      ))}
                      {replyTo === c.id && user && (
                        <Composer
                          target={target}
                          parentId={c.id}
                          autoFocus
                          onCancel={() => setReplyTo(null)}
                          onDone={() => {
                            setReplyTo(null);
                            void refresh();
                          }}
                        />
                      )}
                    </div>
                  )}
                </li>
              );
            })}
          </ul>
        )}
      </div>

      <ConfirmDialog
        open={Boolean(deleting)}
        onClose={() => {
          setDeleting(null);
          setDeleteError(null);
        }}
        onConfirm={() => void confirmDelete()}
        title="Delete this comment?"
        description="This cannot be undone."
        confirmLabel="Delete comment"
        danger
        loading={busy}
        error={deleteError}
      />
    </section>
  );
}
