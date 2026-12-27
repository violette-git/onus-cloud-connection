/** /invite: your link and the people you brought. /join/:handle: where that link leads. */
import { Link, Navigate, useParams } from "react-router-dom";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { useAuth } from "../auth/AuthProvider";
import { Avatar } from "../components/Avatar";
import { PageHeader } from "../components/Cards";
import { ShareButton } from "../components/ShareButton";
import { EmptyState, ErrorState, PageLoading } from "../components/States";
import { PersonRow, SignInCard, SongRows, TogetherNav, useRun } from "../components/Together";
import { Button, ButtonLink } from "../components/ui";
import { fetchChain, forgetInvite, invitedBy, keepInvite, togetherKeys, type Brought, type ChartSong } from "../lib/features/together";
import { displayName } from "../lib/format";
import { supabase } from "../lib/supabase";
import type { ProfileMini } from "../lib/types";

export default function InvitePage() {
  const { user, profile } = useAuth();
  return (
    <div className="container-onus py-12 sm:py-16">
      <PageHeader eyebrow="Together" title="Bring people in" description="Send your link to an artist or a listener you like. Then watch what they make." />
      <TogetherNav />
      {!user ? (
        <div className="max-w-xl">
          <SignInCard text="Your link has your name on it." cta="Sign in to get your link" />
        </div>
      ) : (
        profile && <Mine handle={profile.handle} />
      )}
    </div>
  );
}

function Mine({ handle }: { handle: string }) {
  const { user } = useAuth();
  const qc = useQueryClient();
  const q = useQuery({ queryKey: [...togetherKeys.chain, user!.id], queryFn: fetchChain, staleTime: 60_000 });
  const by = useQuery({ queryKey: [...togetherKeys.chain, "by", user!.id], queryFn: invitedBy, staleTime: 300_000 });
  const { busy, error, run } = useRun(() => qc.invalidateQueries({ queryKey: togetherKeys.chain }));
  const list = q.data ?? [];
  const songs = list.map((p) => p.song).filter((s): s is ChartSong => s !== null);
  return (
    <>
      <div className="card mt-10 flex flex-wrap items-center gap-4 p-5">
        <div className="min-w-0 flex-1 basis-56">
          <p className="text-sm font-semibold">Your link</p>
          <p className="mt-1 break-all font-mono text-sm text-fg-soft" data-testid="invite-link">
            onus.social/join/{handle}
          </p>
        </div>
        <ShareButton path={`/join/${handle}`} label="Copy the link" />
      </div>
      <div className="mt-10 grid gap-12 lg:grid-cols-2">
        <section aria-labelledby="chain-h" className="min-w-0">
          <h2 id="chain-h" className="text-xl font-[750]">
            Your chain{list.length > 0 && `, ${list.length} ${list.length === 1 ? "person" : "people"}`}
          </h2>
          {q.isLoading ? (
            <div className="skeleton mt-4 h-24 w-full" aria-busy="true" />
          ) : q.isError ? (
            <ErrorState error={q.error} onRetry={() => q.refetch()} />
          ) : list.length === 0 ? (
            <p className="mt-3 text-fg-muted">Nobody yet. The first one who joins with your link shows up here, and so does everyone they bring.</p>
          ) : (
            <Branch list={list} by={user!.id} />
          )}
        </section>
        {songs.length > 0 && (
          <section aria-labelledby="made-h" className="min-w-0">
            <h2 id="made-h" className="mb-4 text-xl font-[750]">
              What they make
            </h2>
            <SongRows songs={songs.slice(0, 20)} numbers={false} />
          </section>
        )}
      </div>
      {by.data && (
        <p className="mt-10 text-sm text-fg-muted">
          <Link to={`/u/${by.data}`} className="link">
            @{by.data}
          </Link>{" "}
          brought you here and sees you in their chain.{" "}
          <Button variant="ghost" size="sm" loading={busy === "forget"} onClick={() => void run("forget", forgetInvite)}>
            Step out of it
          </Button>
          {error && <span className="text-warn"> {error}</span>}
        </p>
      )}
    </>
  );
}

/** One person's people, each with their own under them. */
function Branch({ list, by }: { list: Brought[]; by: string }) {
  const mine = list.filter((p) => p.by === by);
  if (!mine.length) return null;
  return (
    <ul className="mt-4 space-y-4" data-testid={mine[0]!.step === 1 ? "chain" : undefined}>
      {mine.map((p) => (
        <li key={p.id} className="min-w-0">
          <PersonRow person={p} note={p.songs ? `${p.songs} ${p.songs === 1 ? "song" : "songs"}` : "listens"} />
          <div className="ml-5 border-l-2 border-ink-600 pl-4">
            <Branch list={list} by={p.id} />
          </div>
        </li>
      ))}
    </ul>
  );
}

export function JoinPage() {
  const { handle = "" } = useParams();
  const { user, loading } = useAuth();
  const q = useQuery({
    queryKey: ["join", handle.toLowerCase()],
    queryFn: async () => {
      const { data, error } = await supabase.from("profiles").select("id, handle, display_name, avatar_url").eq("handle", handle).maybeSingle();
      if (error) throw error;
      return data as ProfileMini | null;
    },
    staleTime: 300_000,
  });
  if (loading || q.isLoading) return <PageLoading />;
  if (user) return <Navigate to={q.data ? `/u/${q.data.handle}` : "/"} replace />;
  const p = q.data;
  if (!p)
    return (
      <div className="container-onus py-16">
        <EmptyState title="That link doesn't lead to anyone" body="You can join all the same." action={<ButtonLink to="/auth?mode=signup">Join ONUS</ButtonLink>} />
      </div>
    );
  return (
    <div className="container-onus py-16">
      <div className="card mx-auto max-w-xl p-6 text-center sm:p-10">
        <Avatar profile={p} size="xl" />
        <h1 className="mt-5 text-3xl font-[800] leading-tight [overflow-wrap:anywhere]">{displayName(p)} wants you on ONUS</h1>
        <p className="mt-3 text-fg-soft">Hear songs people made, on the radio or one by one. Add yours, get honest reviews and make new ones with others.</p>
        <div className="mt-6 flex flex-wrap justify-center gap-3" onClick={() => keepInvite(p.handle)}>
          <ButtonLink to="/auth?mode=signup">Join with this link</ButtonLink>
          <ButtonLink to={`/u/${p.handle}`} variant="secondary">
            Hear {displayName(p)} first
          </ButtonLink>
        </div>
        <p className="mt-6 text-sm text-fg-muted">@{p.handle} sees that you joined and the songs you put up. You can step out of that any time.</p>
      </div>
    </div>
  );
}
