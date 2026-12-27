import { useState } from "react";
import { Link } from "react-router-dom";
import { useQuery } from "@tanstack/react-query";
import { Handshake, Search } from "lucide-react";
import { supabase } from "../lib/supabase";
import type { Collaborator } from "../lib/types";
import { displayName, formatDate } from "../lib/format";
import { useFollowingSet } from "../hooks/useSocial";
import { PersonCard } from "./People";
import { SearchInput } from "./Filters";
import { EmptyState, ErrorState, SkeletonCards } from "./States";
import { ButtonLink } from "./ui";

/** Where to find people who said they are open to collabs. */
export const OPEN_TO_COLLABS_PATH = "/explore?tab=musicians&open=collabs";

const plural = (n: number, one: string, many: string) => `${n} ${n === 1 ? one : many}`;

/** "2 requests, 1 prompt relay" from the real counts; parts that are 0 are left out. */
export function workedTogether(c: Pick<Collaborator, "request_count" | "relay_count" | "song_link_count">): string {
  const parts: string[] = [];
  if (c.request_count > 0) parts.push(plural(c.request_count, "song request", "song requests"));
  if (c.relay_count > 0) parts.push(plural(c.relay_count, "prompt relay", "prompt relays"));
  if (c.song_link_count > 0) parts.push(plural(c.song_link_count, "linked song", "linked songs"));
  return parts.join(", ");
}

export function useCollaborators(profileId: string) {
  return useQuery({
    queryKey: ["profile-collaborators", profileId],
    retry: false,
    queryFn: async () => {
      const { data, error } = await supabase.rpc("profile_collaborators", { p_profile: profileId });
      if (error) throw error;
      return (data ?? []) as Collaborator[];
    },
  });
}

/** The Collaborators tab on a profile: people this person has finished something with on ONUS. */
export function ProfileCollaborators({ profileId, handle, isMe }: { profileId: string; handle: string; isMe: boolean }) {
  const q = useCollaborators(profileId);
  const [filter, setFilter] = useState("");
  const people = q.data ?? [];
  const following = useFollowingSet(people.map((p) => p.collaborator_id));
  const term = filter.trim().toLowerCase();
  const shown = term ? people.filter((p) => p.handle.toLowerCase().includes(term) || (p.display_name ?? "").toLowerCase().includes(term)) : people;

  const how = (
    <p className="text-sm text-fg-muted">
      Counted from finished song requests, revealed prompt relays and confirmed song links. <Link to="/help#word-collaborator" className="link">How this works</Link>
    </p>
  );

  if (q.isLoading) return <SkeletonCards count={3} />;
  if (q.isError) return <ErrorState error={q.error} onRetry={() => q.refetch()} />;
  if (people.length === 0)
    return (
      <EmptyState
        icon={<Handshake className="h-5 w-5" aria-hidden />}
        title="No collaborators yet"
        body={
          isMe
            ? "People show up here after you finish something together: a song request, a prompt relay or a confirmed song link."
            : `People show up here after @${handle} finishes something with them: a song request, a prompt relay or a confirmed song link.`
        }
        action={
          isMe ? (
            <ButtonLink to={OPEN_TO_COLLABS_PATH} variant="secondary">
              <Search className="h-4 w-4" aria-hidden /> Find people open to collabs
            </ButtonLink>
          ) : undefined
        }
      />
    );

  return (
    <div>
      <div className="mb-5 flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        {how}
        {people.length > 3 && <SearchInput value={filter} onChange={setFilter} placeholder="Filter collaborators by name" />}
      </div>
      {shown.length === 0 ? (
        <p className="text-sm text-fg-soft" role="status">
          No collaborator matches “{filter.trim()}”.
        </p>
      ) : (
        <ul className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
          {shown.map((c) => (
            <li key={c.collaborator_id}>
              <PersonCard
                person={{
                  id: c.collaborator_id,
                  handle: c.handle,
                  display_name: c.display_name,
                  avatar_url: c.avatar_url,
                  bio: c.bio,
                  genres: c.genres,
                  open_to_requests: c.open_to_requests,
                  open_to_collabs: c.open_to_collabs,
                }}
                following={following.data?.has(c.collaborator_id)}
                note={
                  <>
                    <span className="sr-only">Worked with {displayName({ handle: c.handle, display_name: c.display_name })} on: </span>
                    <span className="font-medium text-[hsl(var(--acc-text))]">{workedTogether(c)}</span>
                    <span className="block text-xs text-fg-subtle">Last time {formatDate(c.last_worked_at)}</span>
                  </>
                }
              />
            </li>
          ))}
        </ul>
      )}
      {isMe && (
        <p className="mt-6 text-sm text-fg-muted">
          Looking for someone new? <Link to={OPEN_TO_COLLABS_PATH} className="link">Find people open to collabs</Link>.
        </p>
      )}
    </div>
  );
}
