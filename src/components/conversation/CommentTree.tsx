import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { MessagesSquare } from "lucide-react";
import { useAuth } from "../../auth/AuthProvider";
import { supabase } from "../../lib/supabase";
import type { Comment } from "../../lib/types";
import { COMMENT_MAX_DEPTH } from "../../lib/constants";
import { friendlyError } from "../../lib/errors";
import { canSortByMoment } from "../../lib/features/new/moments";
import {
  MOMENT_SORT,
  SORT_MODES,
  ancestorIds,
  applyReactionOverride,
  applyVoteOverride,
  autoCollapsedIds,
  buildTree,
  conversationErrorText,
  countAll,
  initialChildLimit,
  isSortMode,
  nextVote,
  pinToFront,
  REACTION_EMOJIS,
  toggleCollapsed,
  type ReactionEmoji,
  type SortMode,
  type TreeNode,
} from "../../lib/conversation";
import { useSignInRedirect } from "../../hooks/useSocial";
import { ConfirmDialog } from "../Dialog";
import { ErrorState } from "../States";
import { useToast } from "../Toast";
import { Button, cx } from "../ui";
import { ConversationComposer } from "./Composer";
import { CommentNode, TreeContext, type TreeCtx } from "./CommentNode";
import { useCommentInAddress } from "./useCommentInAddress";
import { CONVO_POLL_MS, convoKeys, fetchThread, reactionKey, useConversationLive, type ThreadData } from "./data";

const SORT_KEY = "onus:convo-sort";

function loadSort(): SortMode {
  try {
    const v = typeof window === "undefined" ? null : window.localStorage.getItem(SORT_KEY);
    return isSortMode(v) ? v : "best";
  } catch {
    return "best";
  }
}

/** Best / Top / New, as a small segmented control. With `moments`, also the order of the song. */
export function SortPicker({ value, onChange, moments = false, className }: { value: SortMode; onChange: (m: SortMode) => void; moments?: boolean; className?: string }) {
  return (
    <div role="group" aria-label="Sort comments" className={cx("inline-flex rounded-full border border-ink-600 bg-ink-900 p-0.5", className)}>
      {[...SORT_MODES, ...(moments ? [MOMENT_SORT] : [])].map((m) => (
        <button
          key={m.key}
          type="button"
          onClick={() => onChange(m.key)}
          aria-pressed={value === m.key}
          title={m.hint}
          className={cx(
            "inline-flex h-11 min-w-[44px] items-center justify-center rounded-full px-3 font-mono text-[0.6875rem] font-semibold uppercase tracking-[0.08em] transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent-ring sm:h-8",
            value === m.key ? "bg-paper text-accent-fg" : "text-fg-muted hover:text-fg",
          )}
        >
          {m.label}
        </button>
      ))}
    </div>
  );
}

/**
 * Reddit-style threaded comments for one song: replies nest up to COMMENT_MAX_DEPTH, thread lines
 * fold on click, up and down votes, emoji reactions, Best / Top / New (and By moment), and live updates
 * (realtime when it is there, plus a 5 second poll).
 */
export function CommentTree({
  songId,
  ownerId,
  compact = false,
  moments = false,
  headingLevel = 2,
  heading = "Comments",
  className,
}: {
  songId: string;
  ownerId: string;
  /** Tighter layout for the radio page. */
  compact?: boolean;
  /** Comments may point at a moment of the song. "radio": only at the second the station is at, and no press goes back to one. */
  moments?: boolean | "radio";
  headingLevel?: 2 | 3;
  heading?: string;
  className?: string;
}) {
  const { user } = useAuth();
  const userId = user?.id ?? null;
  const qc = useQueryClient();
  const toast = useToast();
  const toSignIn = useSignInRedirect();
  const key = convoKeys.thread(songId, userId);

  const [chosen, setSortState] = useState<SortMode>(loadSort);
  const setSort = (m: SortMode) => {
    setSortState(m);
    if (m === "moment") return;
    try {
      window.localStorage.setItem(SORT_KEY, m);
    } catch {
      /* not kept, fine */
    }
  };
  /** Comments the person folded or unfolded by hand; combined with the buried ones below. */
  const [toggled, setToggled] = useState<Set<string>>(new Set());
  const [opened, setOpened] = useState<Set<string>>(new Set());
  const [topLimit, setTopLimit] = useState(compact ? 8 : 20);
  const [replyTo, setReplyTo] = useState<string | null>(null);
  const [fresh, setFresh] = useState<Set<string>>(new Set());
  const [pendingVotes, setPendingVotes] = useState<Map<string, number>>(new Map());
  const [pendingReacts, setPendingReacts] = useState<Map<string, boolean>>(new Map());
  const [deleting, setDeleting] = useState<Comment | null>(null);
  const [deleteBusy, setDeleteBusy] = useState(false);
  const [deleteError, setDeleteError] = useState<string | null>(null);
  const seq = useRef(0);
  const buried = useRef<{ songId: string; ids: Set<string> } | null>(null);

  // A different song starts fresh.
  useEffect(() => {
    setToggled(new Set());
    setOpened(new Set());
    setReplyTo(null);
    setFresh(new Set());
    setPendingVotes(new Map());
    setPendingReacts(new Map());
    setTopLimit(compact ? 8 : 20);
  }, [songId, compact]);

  const q = useQuery({
    queryKey: key,
    queryFn: () => fetchThread(songId, userId),
    refetchInterval: CONVO_POLL_MS,
    retry: 1,
  });
  const data = q.data;
  const byMoment = Boolean(moments) && canSortByMoment(data?.comments ?? []);
  const sort: SortMode = chosen === "moment" && !byMoment ? "best" : chosen;

  const ids = useRef<Set<string>>(new Set());
  ids.current = new Set((data?.comments ?? []).map((c) => c.id));

  const refresh = useCallback(() => qc.invalidateQueries({ queryKey: convoKeys.thread(songId, userId) }), [qc, songId, userId]);
  const refreshAll = useCallback(
    () =>
      Promise.all([
        qc.invalidateQueries({ queryKey: convoKeys.all(songId) }),
        qc.invalidateQueries({ queryKey: ["stats", "song"] }),
        qc.invalidateQueries({ queryKey: ["comments", "song", songId] }),
      ]),
    [qc, songId],
  );

  useConversationLive(
    songId,
    [
      { table: "comments", filter: `song_id=eq.${songId}` },
      { table: "comment_votes", relevant: (row) => ids.current.has(String(row.comment_id ?? "")) },
      { table: "reactions", filter: "target_type=eq.comment", relevant: (row) => ids.current.has(String(row.target_id ?? "")) },
    ],
    () => void refresh(),
  );

  const tree = useMemo(() => {
    if (!data) return [] as Array<TreeNode<Comment>>;
    return pinToFront(buildTree(data.comments, { sort, scores: data.scores, maxDepth: COMMENT_MAX_DEPTH }), fresh);
  }, [data, sort, fresh]);

  // Comments buried by votes start folded, like Reddit. Worked out once per song, so a thread
  // never folds by itself while someone reads it.
  if (data && buried.current?.songId !== songId) {
    buried.current = { songId, ids: autoCollapsedIds(buildTree(data.comments, { scores: data.scores, maxDepth: COMMENT_MAX_DEPTH })) };
  }
  const collapsed = useMemo(() => {
    const out = new Set(buried.current?.songId === songId ? buried.current.ids : []);
    for (const id of toggled) {
      if (out.has(id)) out.delete(id);
      else out.add(id);
    }
    return out;
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [toggled, songId, data]);

  const total = data ? countAll(tree) : 0;

  // An alert leads to one comment: open the talk around it, however deep it sits.
  useCommentInAddress(compact ? undefined : data?.comments, (id) => {
    const above = ancestorIds(data?.comments ?? [], id);
    setOpened((s) => new Set([...s, ...above]));
    const folded = [id, ...above].filter((x) => collapsed.has(x));
    if (folded.length) setToggled((s) => folded.reduce((acc, x) => toggleCollapsed(acc, x), s));
    setTopLimit((l) => Math.max(l, tree.findIndex((n) => n.comment.id === (above[above.length - 1] ?? id)) + 1));
  });

  /* ---------- votes ---------- */
  const getVote = (id: string) => {
    const s = data?.scores.get(id) ?? { ups: 0, downs: 0 };
    return applyVoteOverride(s, data?.myVotes.get(id) ?? 0, pendingVotes.get(id));
  };

  const vote = async (id: string, pressed: 1 | -1) => {
    if (!userId) return toSignIn();
    const current = pendingVotes.get(id) ?? data?.myVotes.get(id) ?? 0;
    const next = nextVote(current, pressed);
    const mySeq = ++seq.current;
    setPendingVotes((m) => new Map(m).set(id, next));
    const res =
      next === 0
        ? await supabase.from("comment_votes").delete().eq("comment_id", id).eq("user_id", userId)
        : await supabase.from("comment_votes").upsert({ comment_id: id, user_id: userId, value: next }, { onConflict: "comment_id,user_id" });
    if (res.error) {
      toast.error(`Could not save your vote. ${friendlyError(res.error)}`);
    } else {
      await refresh();
    }
    if (seq.current === mySeq || res.error) {
      setPendingVotes((m) => {
        const n = new Map(m);
        n.delete(id);
        return n;
      });
    }
  };

  /* ---------- reactions ---------- */
  const getReactions = (id: string) => {
    const counts = new Map<ReactionEmoji, number>();
    const mine = new Set<ReactionEmoji>();
    const server = data?.reactions.get(id);
    for (const e of REACTION_EMOJIS) {
      const k = reactionKey(id, e);
      const r = applyReactionOverride(server?.get(e) ?? 0, Boolean(data?.myReactions.has(k)), pendingReacts.get(k));
      if (r.n > 0) counts.set(e, r.n);
      if (r.mine) mine.add(e);
    }
    return { counts, mine };
  };

  const react = async (id: string, emoji: ReactionEmoji) => {
    if (!userId) return toSignIn();
    const k = reactionKey(id, emoji);
    const has = pendingReacts.get(k) ?? Boolean(data?.myReactions.has(k));
    setPendingReacts((m) => new Map(m).set(k, !has));
    const res = has
      ? await supabase.from("reactions").delete().eq("target_type", "comment").eq("target_id", id).eq("user_id", userId).eq("emoji", emoji)
      : await supabase.from("reactions").insert({ target_type: "comment", target_id: id, user_id: userId, emoji });
    if (res.error && res.error.code !== "23505") toast.error(`Could not save your reaction. ${friendlyError(res.error)}`);
    else await refresh();
    setPendingReacts((m) => {
      const n = new Map(m);
      n.delete(k);
      return n;
    });
  };

  /* ---------- posting and deleting ---------- */
  const addToCache = (c: Comment | null) => {
    if (!c) return;
    qc.setQueryData<ThreadData>(key, (old) => (old && !old.comments.some((x) => x.id === c.id) ? { ...old, comments: [...old.comments, c] } : old));
    setFresh((s) => new Set(s).add(c.id));
  };

  const onPosted = (c: Comment | null, parentId: string | null) => {
    addToCache(c);
    if (parentId) {
      setReplyTo(null);
      // Make sure the new reply shows: open its parent and every ancestor.
      const chain = [parentId, ...ancestorIds(data?.comments ?? [], parentId)].filter((x) => collapsed.has(x));
      if (chain.length) setToggled((s) => chain.reduce((acc, x) => toggleCollapsed(acc, x), s));
    }
    void refreshAll();
  };

  const confirmDelete = async () => {
    if (!deleting) return;
    setDeleteBusy(true);
    setDeleteError(null);
    const { error } = await supabase.from("comments").delete().eq("id", deleting.id);
    setDeleteBusy(false);
    if (error) {
      setDeleteError(conversationErrorText(error) ?? friendlyError(error));
      return;
    }
    setDeleting(null);
    toast.success("Comment deleted.");
    await refreshAll();
  };

  const ctx: TreeCtx = {
    songId,
    ownerId,
    userId,
    maxDepth: COMMENT_MAX_DEPTH,
    compact,
    moments,
    votesOn: data?.votesOn ?? true,
    reactionsOn: data?.reactionsOn ?? true,
    collapsed,
    toggle: (id) => setToggled((s) => toggleCollapsed(s, id)),
    childLimit: (node) => (opened.has(node.comment.id) ? Number.POSITIVE_INFINITY : initialChildLimit(node.depth) + node.children.filter((ch) => fresh.has(ch.comment.id)).length),
    showAllChildren: (id) => setOpened((s) => new Set(s).add(id)),
    replyTo,
    setReplyTo,
    getVote,
    vote: (id, p) => void vote(id, p),
    getReactions,
    react: (id, e) => void react(id, e),
    askDelete: setDeleting,
    onPosted: (c, parentId) => onPosted(c, parentId),
    requireSignIn: toSignIn,
    fresh,
  };

  const H = headingLevel === 2 ? "h2" : "h3";
  const headingId = `convo-comments-${songId}`;
  const shown = tree.slice(0, topLimit);
  const moreTop = tree.length - shown.length;

  return (
    <section id={compact ? undefined : "comments"} aria-labelledby={headingId} className={cx("scroll-mt-24", className)}>
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-baseline gap-2">
          <H id={headingId} className={cx("normal-case font-[750]", compact ? "text-base" : "text-lg")}>
            {heading}
          </H>
          {total > 0 && <span className="font-mono text-sm tabular-nums text-fg-subtle">{total}</span>}
        </div>
        {total > 1 && <SortPicker value={sort} onChange={setSort} moments={byMoment} />}
      </div>

      <div className={cx("card mt-3", compact ? "p-3" : "p-4 sm:p-5")}>
        {user ? (
          <ConversationComposer songId={songId} compact={compact} moments={moments} onPosted={(c) => onPosted(c, null)} />
        ) : (
          <div className="flex flex-col items-start gap-3 sm:flex-row sm:items-center sm:justify-between">
            <p className="text-sm text-fg-muted">Sign in to join the conversation.</p>
            <Button size="sm" onClick={toSignIn}>
              Sign in to comment
            </Button>
          </div>
        )}
      </div>

      <div className={compact ? "mt-4" : "mt-6"}>
        {q.isLoading ? (
          <div className="space-y-4" aria-busy="true" aria-label="Loading comments">
            <div className="skeleton h-14 w-full" />
            <div className="skeleton ml-8 h-12 w-4/5" />
            <div className="skeleton h-14 w-11/12" />
          </div>
        ) : q.isError && !data ? (
          <ErrorState compact error={q.error} onRetry={() => q.refetch()} />
        ) : total === 0 ? (
          <div className="flex items-center gap-3 rounded-card border border-dashed border-ink-600 px-4 py-5">
            <span className="stamp h-9 w-9" aria-hidden>
              <MessagesSquare className="h-4 w-4" />
            </span>
            <div>
              <p className="text-sm font-semibold text-fg">No comments yet</p>
              <p className="text-sm text-fg-muted">Be the first to say what you hear.</p>
            </div>
          </div>
        ) : (
          <TreeContext.Provider value={ctx}>
            <ul aria-label={`${heading}, ${total}`}>
              {shown.map((n) => (
                <CommentNode key={n.comment.id} node={n} />
              ))}
            </ul>
            {moreTop > 0 && (
              <div className="mt-5 flex justify-center">
                <Button variant="secondary" size="sm" onClick={() => setTopLimit((l) => l + (compact ? 8 : 20))}>
                  Show {Math.min(moreTop, compact ? 8 : 20)} more {moreTop === 1 ? "comment" : "comments"}
                </Button>
              </div>
            )}
          </TreeContext.Provider>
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
        description="Replies under it go too. This cannot be undone."
        confirmLabel="Delete comment"
        danger
        loading={deleteBusy}
        error={deleteError}
      />
    </section>
  );
}
