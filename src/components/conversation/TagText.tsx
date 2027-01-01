import { useState } from "react";
import { Link } from "react-router-dom";
import { useQueryClient } from "@tanstack/react-query";
import { UserMinus } from "lucide-react";
import { useAuth } from "../../auth/AuthProvider";
import { friendlyError } from "../../lib/errors";
import { tagParts } from "../../lib/features/new/tags";
import { supabase } from "../../lib/supabase";
import type { Comment } from "../../lib/types";
import { useToast } from "../Toast";

/** A comment's words, with every tagged name as a link to that person's page. */
export function TagText({ comment }: { comment: Pick<Comment, "body" | "tags"> }) {
  return (
    <>
      {tagParts(comment.body, comment.tags).map((p, i) =>
        "tag" in p ? (
          <Link key={i} to={`/u/${p.tag.handle}`} className="rounded-sm font-semibold text-accent-text hover:underline focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent-ring">
            {p.text}
          </Link>
        ) : (
          p.text
        ),
      )}
    </>
  );
}

/** Takes your own name off a comment: the words stay, the link to you goes. Only shows to the person tagged. */
export function UntagButton({ comment }: { comment: Pick<Comment, "id" | "tags"> }) {
  const { user } = useAuth();
  const qc = useQueryClient();
  const toast = useToast();
  const [busy, setBusy] = useState(false);
  if (!user || !comment.tags?.some((t) => t.user?.id === user.id)) return null;
  const drop = async () => {
    setBusy(true);
    const { error } = await supabase.from("comment_tags").delete().eq("comment_id", comment.id).eq("user_id", user.id);
    setBusy(false);
    if (error) return toast.error(friendlyError(error));
    toast.success("Your tag is off that comment.");
    await Promise.all([qc.invalidateQueries({ queryKey: ["convo"] }), qc.invalidateQueries({ queryKey: ["comments"] })]);
  };
  return (
    <button type="button" className="btn-quiet" disabled={busy} onClick={() => void drop()}>
      <UserMinus className="h-3.5 w-3.5" aria-hidden /> Remove my tag
    </button>
  );
}
