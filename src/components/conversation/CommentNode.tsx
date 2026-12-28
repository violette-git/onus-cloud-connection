import { createContext, useContext } from "react";
import { Link } from "react-router-dom";
import { CornerDownRight, SquareMinus, SquarePlus, Trash2 } from "lucide-react";
import type { Comment } from "../../lib/types";
import type { ReactionEmoji, TreeNode } from "../../lib/conversation";
import { pluralize, shortCount, splitChildren } from "../../lib/conversation";
import { momentOf } from "../../lib/features/new/moments";
import { displayName, formatDateTime, timeAgo } from "../../lib/format";
import { Avatar } from "../Avatar";
import { MomentChip } from "../MomentChip";
import { ReportButton } from "../ReportButton";
import { cx } from "../ui";
import { ConversationComposer } from "./Composer";
import { ReactionBar } from "./ReactionBar";
import { TagText, UntagButton } from "./TagText";
import { VoteArrows } from "./VoteArrows";

export interface TreeCtx {
  songId: string;
  ownerId: string;
  userId: string | null;
  maxDepth: number;
  compact: boolean;
  /** Comments may point at a moment of the song here. On the radio a time is only shown: a press on it would end the radio. */
  moments: boolean | "radio";
  votesOn: boolean;
  reactionsOn: boolean;
  collapsed: ReadonlySet<string>;
  toggle: (id: string) => void;
  childLimit: (node: TreeNode<Comment>) => number;
  showAllChildren: (id: string) => void;
  replyTo: string | null;
  setReplyTo: (id: string | null) => void;
  getVote: (id: string) => { ups: number; downs: number; mine: number };
  vote: (id: string, pressed: 1 | -1) => void;
  getReactions: (id: string) => { counts: ReadonlyMap<ReactionEmoji, number>; mine: ReadonlySet<ReactionEmoji> };
  react: (id: string, emoji: ReactionEmoji) => void;
  askDelete: (c: Comment) => void;
  onPosted: (c: Comment | null, parentId: string) => void;
  requireSignIn: () => void;
  fresh: ReadonlySet<string>;
}

export const TreeContext = createContext<TreeCtx | null>(null);
function useTree(): TreeCtx {
  const ctx = useContext(TreeContext);
  if (!ctx) throw new Error("CommentNode must be inside a CommentTree");
  return ctx;
}

/** Sizes per depth: top-level comments get the bigger avatar, replies a small one, so deep threads fit a phone. */
function geometry(depth: number) {
  const top = depth === 1;
  return {
    avatar: (top ? "sm" : "xs") as "sm" | "xs",
    /** avatar width in px */
    w: top ? 32 : 24,
  };
}

/** One comment and, below it, its replies. Recursive. */
export function CommentNode({ node }: { node: TreeNode<Comment> }) {
  const t = useTree();
  const c = node.comment;
  const g = geometry(node.depth);
  const name = displayName(c.author);
  const about = `${name}'s comment`;
  const isCollapsed = t.collapsed.has(c.id);
  const mine = t.userId === c.author_id;
  const isArtist = c.author_id === t.ownerId;
  const canDelete = Boolean(t.userId) && (mine || t.userId === t.ownerId);
  const canReply = node.depth < t.maxDepth;
  const v = t.getVote(c.id);
  const r = t.getReactions(c.id);
  const { shown, hiddenCount } = splitChildren(node, t.childLimit(node));
  const replying = t.replyTo === c.id;
  const headingId = `cm-${c.id}`;
  const lineLeft = g.w / 2;
  const childPad = g.w / 2 + 9;
  const moment = t.moments ? momentOf(c) : null;

  return (
    <li className={cx("relative", node.depth === 1 ? "mt-5 first:mt-0" : "mt-3")}>
      {/* The thread line: click it to fold this comment and its replies. The [-] button in the header does the same for keyboards. */}
      {!isCollapsed && (
        <button
          type="button"
          tabIndex={-1}
          aria-hidden
          onClick={() => t.toggle(c.id)}
          className="group absolute bottom-0 z-[1] w-4 cursor-pointer"
          style={{ left: lineLeft - 8, top: g.w + 6 }}
          title="Fold this thread"
        >
          <span className="absolute inset-y-0 left-1/2 w-px -translate-x-1/2 bg-ink-600 transition-colors group-hover:w-0.5 group-hover:bg-accent" />
        </button>
      )}

      <article id={t.compact ? undefined : `comment-${c.id}`} aria-labelledby={headingId} className="scroll-mt-24 rounded-md">
        <header className="flex min-h-[24px] items-center gap-2">
          <Link to={c.author ? `/u/${c.author.handle}` : "#"} className="shrink-0 rounded-full focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent-ring" tabIndex={-1} aria-hidden>
            <Avatar profile={c.author} size={g.avatar} className={cx(isCollapsed && "opacity-60")} />
          </Link>
          <div id={headingId} className="flex min-w-0 flex-1 flex-wrap items-baseline gap-x-2 gap-y-0.5 text-sm">
            {c.author ? (
              <Link to={`/u/${c.author.handle}`} className="truncate font-semibold text-fg hover:text-accent-text">
                {name}
              </Link>
            ) : (
              <span className="font-semibold text-fg-soft">Someone</span>
            )}
            {isArtist && (
              <span className="rounded-sm bg-paper px-1.5 py-px font-mono text-[0.625rem] font-semibold uppercase tracking-[0.08em] text-accent-fg" title="Made this song">
                Artist
              </span>
            )}
            {mine && !isArtist && <span className="font-mono text-[0.6875rem] uppercase tracking-[0.08em] text-accent-text">You</span>}
            <time dateTime={c.created_at} title={formatDateTime(c.created_at)} className="text-xs text-fg-subtle">
              {timeAgo(c.created_at)}
            </time>
            {t.fresh.has(c.id) && <span className="text-xs font-medium text-accent-text">New</span>}
            {isCollapsed && (
              <span className="text-xs text-fg-subtle">
                {t.votesOn && <>{pluralize(v.ups - v.downs, "point")}</>}
                {t.votesOn && node.descendants > 0 && " · "}
                {node.descendants > 0 && pluralize(node.descendants, "reply", "replies")}
              </span>
            )}
          </div>
          <button
            type="button"
            onClick={() => t.toggle(c.id)}
            aria-expanded={!isCollapsed}
            aria-label={isCollapsed ? `Show ${about}${node.descendants ? ` and ${pluralize(node.descendants, "reply", "replies")}` : ""}` : `Fold ${about}`}
            data-tip={isCollapsed ? "Show" : "Fold"}
            className="inline-flex h-8 w-8 shrink-0 items-center justify-center rounded text-fg-subtle transition-colors hover:bg-ink-800 hover:text-fg focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent-ring"
          >
            {isCollapsed ? <SquarePlus className="h-4 w-4" aria-hidden /> : <SquareMinus className="h-4 w-4" aria-hidden />}
          </button>
        </header>

        {!isCollapsed && (
          <div style={{ paddingLeft: g.w + 8 }}>
            <div className="flex items-start gap-1">
              {/* As tall as a thumb, and pulled up and down so the words keep their place. */}
              {moment !== null && <MomentChip songId={t.songId} seconds={moment} still={t.moments === "radio"} className="-my-2 mr-1" />}
              <p className="mt-0.5 min-w-0 flex-1 whitespace-pre-line break-words text-[0.9375rem] leading-relaxed text-fg-soft">
                <TagText comment={c} />
              </p>
            </div>

            <div className="-ml-1 mt-2 flex flex-wrap items-center gap-1.5">
              {t.votesOn && <VoteArrows ups={v.ups} downs={v.downs} mine={v.mine} about={about} onVote={(p) => (t.userId ? t.vote(c.id, p) : t.requireSignIn())} />}
              {canReply && (
                <button
                  type="button"
                  onClick={() => (t.userId ? t.setReplyTo(replying ? null : c.id) : t.requireSignIn())}
                  aria-expanded={replying}
                  className="btn-quiet"
                >
                  <CornerDownRight className="h-3.5 w-3.5" aria-hidden /> Reply
                </button>
              )}
              {t.reactionsOn && (
                <ReactionBar counts={r.counts} mine={r.mine} about={about} onToggle={(e) => (t.userId ? t.react(c.id, e) : t.requireSignIn())} />
              )}
              {canDelete && (
                <button type="button" onClick={() => t.askDelete(c)} className="btn-quiet btn-quiet-danger">
                  <Trash2 className="h-3.5 w-3.5" aria-hidden /> Delete
                </button>
              )}
              <UntagButton comment={c} />
              {!mine && <ReportButton targetType="comment" targetId={c.id} />}
            </div>

            {replying && t.userId && (
              <div className="mt-3">
                <ConversationComposer
                  songId={t.songId}
                  parentId={c.id}
                  replyingTo={name}
                  compact={t.compact}
                  autoFocus
                  onCancel={() => t.setReplyTo(null)}
                  onPosted={(posted) => t.onPosted(posted, c.id)}
                />
              </div>
            )}
          </div>
        )}
      </article>

      {!isCollapsed && shown.length > 0 && (
        <ul style={{ paddingLeft: childPad }} aria-label={`Replies to ${about}`}>
          {shown.map((child) => (
            <CommentNode key={child.comment.id} node={child} />
          ))}
        </ul>
      )}
      {!isCollapsed && hiddenCount > 0 && (
        <div className="pt-2" style={{ paddingLeft: childPad }}>
          <button type="button" onClick={() => t.showAllChildren(c.id)} className="btn-quiet text-accent-text hover:text-accent-text">
            <SquarePlus className="h-3.5 w-3.5" aria-hidden /> {shortCount(hiddenCount)} more {hiddenCount === 1 ? "reply" : "replies"}
          </button>
        </div>
      )}
    </li>
  );
}
