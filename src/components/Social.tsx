import { useEffect, useState } from "react";
import { useQueryClient } from "@tanstack/react-query";
import { Heart, MessageCircle, UserCheck, UserPlus } from "lucide-react";
import { useAuth } from "../auth/AuthProvider";
import { supabase } from "../lib/supabase";
import { friendlyError } from "../lib/errors";
import { signal, track } from "../lib/track";
import { songThatLedTo } from "../lib/trendSignals";
import { useSignInRedirect, type LikeKind } from "../hooks/useSocial";
import { useToast } from "./Toast";
import { buttonClass, cx } from "./ui";

const compact = new Intl.NumberFormat("en-US", { notation: "compact", maximumFractionDigits: 1 });
export function formatCount(n: number): string {
  return n < 1000 ? String(n) : compact.format(n);
}

/**
 * Heart toggle with an optimistic count. Flips at once, rolls back with a toast if the
 * database refuses. Signed-out people go to sign in first.
 */
export function LikeButton({
  kind,
  id,
  liked,
  count,
  size = "sm",
  showLabel = false,
  className,
}: {
  kind: LikeKind;
  id: string;
  liked: boolean;
  count: number | undefined;
  size?: "sm" | "md" | "lg";
  /** Spell out Like / Liked beside the count, for big spots like the radio card. */
  showLabel?: boolean;
  className?: string;
}) {
  const { user } = useAuth();
  const qc = useQueryClient();
  const toast = useToast();
  const toSignIn = useSignInRedirect();
  const [state, setState] = useState({ liked, count: count ?? 0 });
  const [pending, setPending] = useState(false);

  useEffect(() => {
    if (!pending) setState({ liked, count: count ?? 0 });
  }, [liked, count, pending]);

  const toggle = async () => {
    if (!user) return toSignIn();
    if (pending) return;
    const prev = state;
    const next = { liked: !prev.liked, count: Math.max(0, prev.count + (prev.liked ? -1 : 1)) };
    setState(next);
    setPending(true);
    const table = kind === "song" ? "song_likes" : "post_likes";
    const col = kind === "song" ? "song_id" : "post_id";
    const res = prev.liked
      ? await supabase.from(table).delete().eq(col, id).eq("user_id", user.id)
      : await supabase.from(table).insert({ [col]: id, user_id: user.id });
    // A duplicate like means it was already liked: keep the liked state.
    if (res.error && res.error.code !== "23505") {
      setState(prev);
      toast.error(`Could not ${prev.liked ? "remove your like" : "like that"}. ${friendlyError(res.error)}`);
    } else if (!prev.liked && kind === "song" && !res.error) {
      track("like", { song_id: id });
    }
    await Promise.all([qc.invalidateQueries({ queryKey: ["liked", kind] }), qc.invalidateQueries({ queryKey: ["stats", kind] })]);
    setPending(false);
  };

  const label = state.liked ? `Unlike, ${state.count} likes` : `Like, ${state.count} likes`;
  return (
    <button
      type="button"
      onClick={toggle}
      aria-pressed={state.liked}
      aria-label={label}
      className={cx(
        "inline-flex items-center gap-1.5 rounded border-[1.5px] font-mono font-semibold tabular-nums transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent-ring",
        size === "sm" ? "h-9 px-2.5 text-[0.8125rem]" : size === "md" ? "h-11 px-3.5 text-sm" : "h-14 gap-2.5 px-6 text-base",
        // Flare means loved.
        state.liked ? "border-flare/70 bg-flare-soft text-flare-text hover:bg-flare/20" : "border-line bg-transparent text-fg-muted hover:border-fg hover:text-fg",
        className,
      )}
    >
      <Heart className={cx(size === "lg" ? "h-5 w-5" : "h-4 w-4", state.liked && "fill-current")} aria-hidden />
      {showLabel && <span className="font-sans">{state.liked ? "Liked" : "Like"}</span>}
      <span className={cx(showLabel && "opacity-70")}>{formatCount(state.count)}</span>
    </button>
  );
}

export function CommentCount({ count, className }: { count: number | undefined; className?: string }) {
  const n = count ?? 0;
  return (
    <span className={cx("inline-flex items-center gap-1.5 font-mono text-[0.8125rem] tabular-nums text-fg-muted", className)}>
      <MessageCircle className="h-4 w-4" aria-hidden />
      {formatCount(n)}
      <span className="sr-only">{n === 1 ? "comment" : "comments"}</span>
    </span>
  );
}

/** Follow toggle with optimistic state and rollback. Hidden for yourself. */
export function FollowButton({
  profileId,
  following,
  size = "sm",
  className,
}: {
  profileId: string;
  following: boolean | undefined;
  size?: "sm" | "md";
  className?: string;
}) {
  const { user } = useAuth();
  const qc = useQueryClient();
  const toast = useToast();
  const toSignIn = useSignInRedirect();
  const [state, setState] = useState(Boolean(following));
  const [pending, setPending] = useState(false);

  useEffect(() => {
    if (!pending) setState(Boolean(following));
  }, [following, pending]);

  if (user?.id === profileId) return null;

  const toggle = async () => {
    if (!user) return toSignIn();
    if (pending) return;
    const prev = state;
    setState(!prev);
    setPending(true);
    const res = prev
      ? await supabase.from("follows").delete().eq("follower_id", user.id).eq("followee_id", profileId)
      : await supabase.from("follows").insert({ follower_id: user.id, followee_id: profileId });
    if (res.error && res.error.code !== "23505") {
      setState(prev);
      toast.error(`Could not ${prev ? "unfollow" : "follow"}. ${friendlyError(res.error)}`);
    } else if (!prev) signal("follow", songThatLedTo(profileId));
    await Promise.all([
      qc.invalidateQueries({ queryKey: ["following-set"] }),
      qc.invalidateQueries({ queryKey: ["profile-stats"] }),
      qc.invalidateQueries({ queryKey: ["who-to-follow"] }),
      qc.invalidateQueries({ queryKey: ["follow-list"] }),
      qc.invalidateQueries({ queryKey: ["home-feed"] }),
    ]);
    setPending(false);
  };

  return (
    <button
      type="button"
      onClick={toggle}
      aria-pressed={state}
      className={buttonClass(state ? "secondary" : "primary", size, cx("min-w-[104px]", className))}
    >
      {state ? <UserCheck className="h-4 w-4" aria-hidden /> : <UserPlus className="h-4 w-4" aria-hidden />}
      {state ? "Following" : "Follow"}
    </button>
  );
}
