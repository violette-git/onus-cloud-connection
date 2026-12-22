import { useQuery } from "@tanstack/react-query";
import { Link, useSearchParams } from "react-router-dom";
import { DoorOpen, GitFork, Music2, Plus } from "lucide-react";
import { useAuth } from "../auth/AuthProvider";
import { displayName, timeAgo } from "../lib/format";
import { listRooms, roomKeys } from "../lib/features/collabRooms";
import type { CollabRoom } from "../lib/types";
import { PageHeader } from "../components/Cards";
import { Segmented } from "../components/Filters";
import { EmptyState, ErrorState, SkeletonCards } from "../components/States";
import { Avatar } from "../components/Avatar";
import { Badge, ButtonLink } from "../components/ui";
import { MadeTags } from "../components/MadeTags";

type Show = "open" | "mine" | "closed";

export function RoomCard({ room }: { room: CollabRoom }) {
  return (
    <Link to={`/rooms/${room.id}`} className="card card-hover flex h-full flex-col p-5 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent-ring">
      <div className="flex items-start justify-between gap-3">
        <h3 className="line-clamp-2 text-lg font-bold leading-snug">{room.title}</h3>
        {room.status === "closed" ? <Badge>Closed</Badge> : <Badge tone="accent">Open</Badge>}
      </div>
      <p className="mt-2 line-clamp-3 text-sm text-fg-muted">{room.brief}</p>
      <div className="mt-3 flex flex-wrap gap-x-3 gap-y-1 text-xs text-fg-subtle">
        {room.song && (
          <span className="inline-flex items-center gap-1">
            <Music2 className="h-3.5 w-3.5" aria-hidden /> {room.song.title}
            <MadeTags id={room.song.id} />
          </span>
        )}
        {room.forked_from && (
          <span className="inline-flex items-center gap-1">
            <GitFork className="h-3.5 w-3.5" aria-hidden /> A remix of another room
          </span>
        )}
      </div>
      <div className="mt-auto flex items-center gap-2 border-t border-ink-600 pt-3 text-xs text-fg-subtle">
        <Avatar profile={room.owner} size="xs" />
        <span className="truncate">{displayName(room.owner)}</span>
        <span aria-hidden>·</span>
        <span>updated {timeAgo(room.updated_at)}</span>
      </div>
    </Link>
  );
}

/** /rooms: open collab rooms, where people add takes to a song in progress. */
export default function RoomsPage() {
  const { user } = useAuth();
  const [params, setParams] = useSearchParams();
  const raw = params.get("show");
  const show: Show = raw === "mine" && user ? "mine" : raw === "closed" ? "closed" : "open";
  const f = show === "mine" ? { ownerId: user!.id } : { status: show };
  const q = useQuery({ queryKey: roomKeys.list(f), queryFn: () => listRooms({ ...f, limit: 60 }) });
  const list = q.data ?? [];

  return (
    <div className="container-onus py-12 sm:py-16">
      <PageHeader
        eyebrow="Collab rooms"
        title="Rooms"
        description="A room is a song in progress. Its owner says what it needs, people add a take (a vocal, a beat, a part) as a link or a file, and the owner picks the ones that make the song. Accepted takes get credit on the song."
        actions={
          <>
            <ButtonLink to="/collabs" variant="secondary">
              Looking-for posts
            </ButtonLink>
            <ButtonLink to="/rooms/new">
              <Plus className="h-4 w-4" aria-hidden /> Open a room
            </ButtonLink>
          </>
        }
      />
      <div className="mt-10">
        <Segmented<Show>
          label="Show"
          options={[{ key: "open", label: "Open" }, ...(user ? [{ key: "mine" as const, label: "Mine" }] : []), { key: "closed", label: "Closed" }]}
          value={show}
          onChange={(v) => setParams(v === "open" ? {} : { show: v }, { replace: true })}
        />
      </div>
      <div className="mt-8">
        {q.isLoading ? (
          <SkeletonCards count={6} />
        ) : q.isError ? (
          <ErrorState error={q.error} onRetry={() => q.refetch()} />
        ) : list.length === 0 ? (
          <EmptyState
            icon={<DoorOpen className="h-5 w-5" aria-hidden />}
            title={show === "mine" ? "You have no rooms yet" : "No rooms here yet"}
            body="Open a room for a song you are working on, and let people add their takes."
            action={<ButtonLink to="/rooms/new">Open a room</ButtonLink>}
          />
        ) : (
          <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
            {list.map((r) => (
              <RoomCard key={r.id} room={r} />
            ))}
          </div>
        )}
      </div>
    </div>
  );
}
