import { useState, type FormEvent } from "react";
import { Link } from "react-router-dom";
import { useQueryClient } from "@tanstack/react-query";
import { Send } from "lucide-react";
import { useAuth } from "../auth/AuthProvider";
import { useDraft } from "../hooks/useDraft";
import { supabase } from "../lib/supabase";
import type { Post, PostStats } from "../lib/types";
import { LIMITS } from "../lib/constants";
import { displayName, formatDateTime, timeAgo } from "../lib/format";
import { friendlyError } from "../lib/errors";
import { Avatar } from "./Avatar";
import { ReportButton } from "./ReportButton";
import { CommentCount, LikeButton } from "./Social";
import { SongPicker } from "./SongPicker";
import { SunoMedia } from "./SunoEmbed";
import { useToast } from "./Toast";
import { Button } from "./ui";

/** Text post composer with an optional attached song of your own. */
export function PostComposer({ onPosted }: { onPosted?: () => void }) {
  const { user, profile } = useAuth();
  const qc = useQueryClient();
  const toast = useToast();
  const [v, setV, draft] = useDraft("post", { body: "", songId: "" });
  const { body, songId } = v;
  const setBody = (x: string) => setV((p) => ({ ...p, body: x }));
  const setSongId = (x: string) => setV((p) => ({ ...p, songId: x }));
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [attach, setAttach] = useState(Boolean(songId));

  if (!user) return null;

  const submit = async (e: FormEvent) => {
    e.preventDefault();
    const b = body.trim();
    if (b.length < LIMITS.postBody.min) {
      setError("Write something to post.");
      return;
    }
    setBusy(true);
    setError(null);
    const { error: err } = await supabase.from("posts").insert({ author_id: user.id, body: b, song_id: songId || null });
    setBusy(false);
    if (err) {
      setError(friendlyError(err));
      return;
    }
    draft.clear();
    setAttach(false);
    toast.success("Posted.");
    await qc.invalidateQueries({ queryKey: ["home-feed"] });
    await qc.invalidateQueries({ queryKey: ["profile-posts"] });
    onPosted?.();
  };

  return (
    <form onSubmit={submit} noValidate className="card p-4 sm:p-5">
      <div className="flex gap-3">
        <Avatar profile={profile ?? { handle: "you", display_name: null, avatar_url: null }} size="md" className="hidden sm:inline-flex" />
        <div className="min-w-0 flex-1">
          <label htmlFor="composer" className="sr-only">
            Write a post
          </label>
          <textarea
            id="composer"
            className="input min-h-[84px] resize-y leading-relaxed"
            rows={3}
            value={body}
            maxLength={LIMITS.postBody.max}
            onChange={(e) => setBody(e.target.value)}
            placeholder="What are you working on? Share a song, a prompt that worked, a question."
            aria-invalid={error ? true : undefined}
            aria-describedby={error ? "composer-error" : undefined}
          />
          {attach && (
            <div className="mt-3">
              <SongPicker value={songId} onChange={setSongId} />
            </div>
          )}
          {error && (
            <p id="composer-error" role="alert" className="mt-2 text-xs text-danger">
              {error}
            </p>
          )}
          <div className="mt-3 flex flex-wrap items-center justify-between gap-3">
            <div className="flex items-center gap-3">
              {!attach && (
                <Button variant="ghost" size="sm" onClick={() => setAttach(true)}>
                  Attach a song
                </Button>
              )}
              <span className="text-xs tabular-nums text-fg-subtle">
                {body.length}/{LIMITS.postBody.max}
                {draft.saved && body ? " · draft saved" : ""}
              </span>
            </div>
            <Button type="submit" size="sm" loading={busy}>
              <Send className="h-4 w-4" aria-hidden /> Post
            </Button>
          </div>
        </div>
      </div>
    </form>
  );
}

/** A post in a feed or list. */
export function PostCard({ post, stats, liked, linkToPage = true }: { post: Post; stats?: PostStats; liked?: boolean; linkToPage?: boolean }) {
  const { user } = useAuth();
  return (
    <article className="card p-4 sm:p-5">
      <header className="flex items-center gap-3">
        <Link to={post.author ? `/u/${post.author.handle}` : "#"} className="shrink-0 rounded-full" aria-label={displayName(post.author)}>
          <Avatar profile={post.author} size="md" />
        </Link>
        <div className="min-w-0">
          {post.author ? (
            <Link to={`/u/${post.author.handle}`} className="block truncate font-medium text-fg hover:text-accent-text">
              {displayName(post.author)}
            </Link>
          ) : (
            <span className="block truncate font-medium text-fg-soft">Unknown</span>
          )}
          <span className="block truncate text-xs text-fg-subtle">
            {post.author ? `@${post.author.handle} · ` : ""}
            {linkToPage ? (
              <Link to={`/posts/${post.id}`} className="hover:text-fg-soft hover:underline" title={formatDateTime(post.created_at)}>
                {timeAgo(post.created_at)}
              </Link>
            ) : (
              <time dateTime={post.created_at}>{formatDateTime(post.created_at)}</time>
            )}
            {post.edited_at && " · edited"}
          </span>
        </div>
      </header>
      <p className="mt-3 whitespace-pre-line break-words text-base leading-relaxed text-fg-soft">{post.body}</p>
      {post.song && (
        <div className="mt-4">
          <SunoMedia url={post.song.suno_url} songId={post.song.suno_song_id} title={post.song.title} onAir={{ id: post.song.id, title: post.song.title, href: `/songs/${post.song.id}` }} />
          <p className="mt-2 text-sm">
            <Link to={`/songs/${post.song.id}`} className="font-medium text-fg-soft hover:text-accent-text">
              {post.song.title}
            </Link>
          </p>
        </div>
      )}
      <footer className="mt-4 flex items-center gap-3 border-t border-ink-600 pt-3">
        <LikeButton kind="post" id={post.id} liked={Boolean(liked)} count={stats?.like_count} />
        {linkToPage ? (
          <Link to={`/posts/${post.id}#comments`} className="rounded-md px-1.5 py-1 hover:bg-ink-800" aria-label={`Comments, ${stats?.comment_count ?? 0}`}>
            <CommentCount count={stats?.comment_count} />
          </Link>
        ) : (
          <CommentCount count={stats?.comment_count} />
        )}
        {user?.id !== post.author_id && <ReportButton targetType="post" targetId={post.id} className="ml-auto" />}
      </footer>
    </article>
  );
}
