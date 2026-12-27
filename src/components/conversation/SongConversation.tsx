import { CommentTree } from "./CommentTree";
import { SongVoteBar } from "./SongVoteBar";

/**
 * Everything people say about one song: Like, Dislike, reactions and Heat, then the threaded
 * comments. Pass voteBar={false} when the page already shows the SongVoteBar higher up.
 */
export function SongConversation({
  songId,
  ownerId,
  voteBar = true,
  compact = false,
  className,
}: {
  songId: string;
  ownerId: string;
  voteBar?: boolean;
  compact?: boolean;
  className?: string;
}) {
  return (
    <div className={className}>
      {voteBar && <SongVoteBar songId={songId} ownerId={ownerId} compact={compact} className="mb-6" />}
      <CommentTree songId={songId} ownerId={ownerId} compact={compact} moments />
    </div>
  );
}
