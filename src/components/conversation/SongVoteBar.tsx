import { useState } from "react";
import { Link } from "react-router-dom";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { Flame, Heart, ThumbsDown } from "lucide-react";
import { useAuth } from "../../auth/AuthProvider";
import { supabase } from "../../lib/supabase";
import { friendlyError } from "../../lib/errors";
import { track } from "../../lib/track";
import {
  REACTION_EMOJIS,
  applyReactionOverride,
  applyVoteOverride,
  heatCooldownSentence,
  heatMoveAt,
  isMissingFeature,
  parseHeatCooldown,
  shortCount,
  type ReactionEmoji,
} from "../../lib/conversation";
import { useSignInRedirect } from "../../hooks/useSocial";
import { ConfirmDialog } from "../Dialog";
import { useToast } from "../Toast";
import { cx } from "../ui";
import { ReactionBar } from "./ReactionBar";
import { CONVO_POLL_MS, convoKeys, fetchSongMeta, useConversationLive } from "./data";

/**
 * Like, Dislike, emoji reactions and one Heat for a song. Likes stay in song_likes, so the
 * Like button elsewhere, the Liked playlist and the like counts all agree.
 */
export function SongVoteBar({ songId, ownerId, compact = false, className }: { songId: string; ownerId?: string; compact?: boolean; className?: string }) {
  const { user } = useAuth();
  const userId = user?.id ?? null;
  const qc = useQueryClient();
  const toast = useToast();
  const toSignIn = useSignInRedirect();
  const [pendingVote, setPendingVote] = useState<number | undefined>(undefined);
  const [pendingReacts, setPendingReacts] = useState<Map<ReactionEmoji, boolean>>(new Map());
  const [heatAsk, setHeatAsk] = useState(false);
  const [heatBusy, setHeatBusy] = useState(false);
  const [heatError, setHeatError] = useState<string | null>(null);
  const [blockedUntil, setBlockedUntil] = useState<Date | null>(null);

  const q = useQuery({
    queryKey: convoKeys.song(songId, userId),
    queryFn: () => fetchSongMeta(songId, userId),
    refetchInterval: CONVO_POLL_MS,
    retry: 1,
  });
  const m = q.data;

  const refresh = () =>
    Promise.all([
      qc.invalidateQueries({ queryKey: convoKeys.song(songId, userId) }),
      // The same keys the Like button uses, so every like count and Liked list follows.
      qc.invalidateQueries({ queryKey: ["liked", "song"] }),
      qc.invalidateQueries({ queryKey: ["stats", "song"] }),
    ]);

  useConversationLive(
    `bar-${songId}`,
    [
      { table: "song_likes", filter: `song_id=eq.${songId}` },
      { table: "song_dislikes", filter: `song_id=eq.${songId}` },
      { table: "heat_votes", filter: `song_id=eq.${songId}` },
      { table: "reactions", filter: `target_id=eq.${songId}` },
      { table: "comments", filter: `song_id=eq.${songId}` },
    ],
    () => void qc.invalidateQueries({ queryKey: convoKeys.song(songId, userId) }),
  );

  const full = m?.full ?? true;
  const votes = applyVoteOverride({ ups: m?.stats.like_count ?? 0, downs: m?.stats.dislike_count ?? 0 }, m?.myVote ?? 0, pendingVote);

  const setVote = async (pressed: 1 | -1) => {
    if (!userId) return toSignIn();
    if (!m || pendingVote !== undefined) return;
    const next = votes.mine === pressed ? 0 : pressed;
    setPendingVote(next);
    const rpc = await supabase.rpc("set_song_vote", { p_song: songId, p_value: next });
    let error: { code?: string; message?: string } | null = rpc.error;
    // Before the vote function exists, a like still works the old way.
    if (error && isMissingFeature(error) && next !== -1) {
      const old =
        next === 1
          ? await supabase.from("song_likes").insert({ song_id: songId, user_id: userId })
          : await supabase.from("song_likes").delete().eq("song_id", songId).eq("user_id", userId);
      error = old.error && old.error.code !== "23505" ? old.error : null;
    }
    if (error) toast.error(`Could not save that. ${friendlyError(error)}`);
    else if (next === 1) track("like", { song_id: songId });
    await refresh();
    setPendingVote(undefined);
  };

  /* ---------- reactions ---------- */
  const reactionCounts = new Map<ReactionEmoji, number>();
  const myReactions = new Set<ReactionEmoji>();
  for (const e of REACTION_EMOJIS) {
    const r = applyReactionOverride(m?.reactions.get(e) ?? 0, Boolean(m?.myReactions.has(e)), pendingReacts.get(e));
    if (r.n > 0) reactionCounts.set(e, r.n);
    if (r.mine) myReactions.add(e);
  }
  const react = async (emoji: ReactionEmoji) => {
    if (!userId) return toSignIn();
    const has = pendingReacts.get(emoji) ?? Boolean(m?.myReactions.has(emoji));
    setPendingReacts((p) => new Map(p).set(emoji, !has));
    const res = has
      ? await supabase.from("reactions").delete().eq("target_type", "song").eq("target_id", songId).eq("user_id", userId).eq("emoji", emoji)
      : await supabase.from("reactions").insert({ target_type: "song", target_id: songId, user_id: userId, emoji });
    if (res.error && res.error.code !== "23505") toast.error(`Could not save your reaction. ${friendlyError(res.error)}`);
    await qc.invalidateQueries({ queryKey: convoKeys.song(songId, userId) });
    setPendingReacts((p) => {
      const n = new Map(p);
      n.delete(emoji);
      return n;
    });
  };

  /* ---------- heat ---------- */
  const heatHere = m?.myHeat?.song_id === songId;
  const heatElsewhere = Boolean(m?.myHeat && !heatHere);
  const cooldown = blockedUntil ?? (heatElsewhere ? heatMoveAt(m?.myHeat?.given_at) : null);
  const isOwner = Boolean(userId && ownerId && userId === ownerId);

  const pressHeat = () => {
    if (!userId) return toSignIn();
    if (!m) return;
    if (heatHere) {
      toast.show("Your heat is on this song. You get one, and it stays here until you move it.", "info");
      return;
    }
    if (cooldown) {
      toast.show(heatCooldownSentence(cooldown), "info");
      return;
    }
    setHeatError(null);
    setHeatAsk(true);
  };

  const giveHeat = async () => {
    setHeatBusy(true);
    setHeatError(null);
    const { error } = await supabase.rpc("give_heat", { p_song: songId });
    setHeatBusy(false);
    if (error) {
      const until = parseHeatCooldown(error.message);
      if (until) {
        setBlockedUntil(until);
        setHeatError(heatCooldownSentence(until));
      } else setHeatError(friendlyError(error));
      return;
    }
    setHeatAsk(false);
    setBlockedUntil(null);
    toast.success(heatElsewhere ? "Your heat moved to this song." : "Heat given. This song has your heat.");
    // The song that lost the heat changes too, so refresh every conversation.
    await Promise.all([qc.invalidateQueries({ queryKey: ["convo"] }), qc.invalidateQueries({ queryKey: ["explore", "trending"] })]);
  };

  /* ---------- view ---------- */
  const big = !compact;
  const pill = cx(
    "inline-flex items-center gap-1.5 rounded-full border-[1.5px] font-mono font-semibold tabular-nums transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent-ring disabled:opacity-60",
    big ? "h-11 px-4 text-sm" : "h-9 px-3 text-[0.8125rem]",
  );
  const icon = big ? "h-[18px] w-[18px]" : "h-4 w-4";
  const loading = q.isLoading;

  if (q.isError && !m) {
    // Counts could not load: say so quietly and keep the page working.
    return <p className={cx("text-sm text-fg-muted", className)}>Votes and reactions could not load right now.</p>;
  }

  return (
    <div className={cx("flex flex-col gap-2.5", className)} aria-busy={loading || undefined}>
      <div className="flex flex-wrap items-center gap-2">
        <button
          type="button"
          onClick={() => void setVote(1)}
          aria-pressed={votes.mine === 1}
          aria-label={`${votes.mine === 1 ? "Liked" : "Like"}, ${votes.ups} ${votes.ups === 1 ? "like" : "likes"}`}
          disabled={loading}
          className={cx(pill, votes.mine === 1 ? "border-flare/70 bg-flare-soft text-flare-text hover:bg-flare/20" : "border-line text-fg-muted hover:border-fg hover:text-fg")}
        >
          <Heart className={cx(icon, votes.mine === 1 && "fill-current")} aria-hidden />
          <span className="font-sans">{votes.mine === 1 ? "Liked" : "Like"}</span>
          <span className="opacity-75">{shortCount(votes.ups)}</span>
        </button>

        {full && (
          <button
            type="button"
            onClick={() => void setVote(-1)}
            aria-pressed={votes.mine === -1}
            aria-label={`${votes.mine === -1 ? "Disliked" : "Dislike"}, ${votes.downs} ${votes.downs === 1 ? "dislike" : "dislikes"}`}
            disabled={loading}
            className={cx(pill, votes.mine === -1 ? "border-riso-sky/70 bg-riso-sky/10 text-riso-sky" : "border-line text-fg-muted hover:border-fg hover:text-fg")}
          >
            <ThumbsDown className={cx(icon, votes.mine === -1 && "fill-current")} aria-hidden />
            {big && <span className="font-sans">{votes.mine === -1 ? "Disliked" : "Dislike"}</span>}
            <span className="opacity-75">{shortCount(votes.downs)}</span>
          </button>
        )}

        {full && m?.heatOn !== false && (
          <button
            type="button"
            onClick={pressHeat}
            aria-pressed={heatHere}
            aria-label={`${heatHere ? "Your heat is on this song" : heatElsewhere ? "Move your heat to this song" : "Give heat"}, ${m?.stats.heat_count ?? 0} heat`}
            disabled={loading}
            data-tip={heatHere ? "Your one heat is here" : "Everyone gets one heat"}
            className={cx(
              pill,
              heatHere
                ? "border-riso-tangerine/80 bg-riso-tangerine/15 text-riso-tangerine"
                : "border-line text-fg-muted hover:border-riso-tangerine hover:text-riso-tangerine",
            )}
          >
            <Flame className={cx(icon, heatHere && "fill-current", heatHere && "moving:animate-pulse")} aria-hidden />
            <span className="font-sans">{heatHere ? "Your heat" : heatElsewhere ? "Move heat here" : "Give heat"}</span>
            <span className="opacity-75">{shortCount(m?.stats.heat_count ?? 0)}</span>
          </button>
        )}

        {full && m?.reactionsOn !== false && (
          <ReactionBar counts={reactionCounts} mine={myReactions} onToggle={(e) => void react(e)} about="this song" size={big ? "md" : "sm"} className="sm:ml-1" />
        )}
      </div>

      {heatElsewhere && m?.myHeat && (
        <p className="text-xs text-fg-muted">
          Your heat is on{" "}
          <Link to={`/songs/${m.myHeat.song_id}`} className="link">
            {m.myHeatTitle ?? "another song"}
          </Link>
          .{cooldown ? ` ${heatCooldownSentence(cooldown)}` : " You can move it here."}
        </p>
      )}

      <ConfirmDialog
        open={heatAsk}
        onClose={() => {
          setHeatAsk(false);
          setHeatError(null);
        }}
        onConfirm={() => void giveHeat()}
        title={heatElsewhere ? "Move your heat to this song?" : "Give this song your heat?"}
        description={
          (heatElsewhere
            ? `It leaves ${m?.myHeatTitle ? `"${m.myHeatTitle}"` : "the other song"}. `
            : "Everyone gets one heat, for the song they love most right now. ") +
          "After this you can move it again in 24 hours." +
          (isOwner ? " This is your own song, so it will not count toward trending." : "")
        }
        confirmLabel={heatElsewhere ? "Move my heat" : "Give heat"}
        loading={heatBusy}
        error={heatError}
      />
    </div>
  );
}
