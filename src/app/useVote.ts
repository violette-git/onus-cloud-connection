/** Like and dislike for one song, the same vote as the website's bar (set_song_vote). A like lands in Liked songs. */
import { useState } from "react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { useAuth } from "../auth/AuthProvider";
import { CONVO_POLL_MS, convoKeys, fetchSongMeta } from "../components/conversation/data";
import { useToast } from "../components/Toast";
import { useSignInRedirect } from "../hooks/useSocial";
import { applyVoteOverride } from "../lib/conversation";
import { friendlyError } from "../lib/errors";
import { supabase } from "../lib/supabase";
import { track } from "../lib/track";

export function useVote(songId: string | null) {
  const { user } = useAuth();
  const userId = user?.id ?? null;
  const qc = useQueryClient();
  const toast = useToast();
  const toSignIn = useSignInRedirect();
  const [pending, setPending] = useState<{ id: string; value: number } | null>(null);
  const q = useQuery({
    queryKey: convoKeys.song(songId ?? "", userId),
    queryFn: () => fetchSongMeta(songId!, userId),
    enabled: Boolean(songId),
    refetchInterval: CONVO_POLL_MS * 3,
    retry: 1,
  });
  const m = q.data;
  const votes = applyVoteOverride({ ups: m?.stats.like_count ?? 0, downs: m?.stats.dislike_count ?? 0 }, m?.myVote ?? 0, pending && pending.id === songId ? pending.value : undefined);

  const press = async (value: 1 | -1) => {
    if (!songId) return;
    if (!userId) return toSignIn();
    if (!m || pending) return;
    const next = votes.mine === value ? 0 : value;
    setPending({ id: songId, value: next });
    const { error } = await supabase.rpc("set_song_vote", { p_song: songId, p_value: next });
    if (error) toast.error(`Could not save that. ${friendlyError(error)}`);
    else if (next === 1) {
      track("like", { song_id: songId });
      toast.show("Added to Liked songs.");
    } else if (value === 1) toast.show("Taken out of Liked songs.");
    await Promise.all([
      qc.invalidateQueries({ queryKey: convoKeys.song(songId, userId) }),
      qc.invalidateQueries({ queryKey: ["liked", "song"] }),
      qc.invalidateQueries({ queryKey: ["stats", "song"] }),
    ]);
    setPending(null);
  };

  return { liked: votes.mine === 1, disliked: votes.mine === -1, likes: votes.ups, comments: m?.stats.comment_count ?? 0, ready: Boolean(m), press };
}
