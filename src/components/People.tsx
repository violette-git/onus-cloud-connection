import type { ReactNode } from "react";
import { Link } from "react-router-dom";
import type { ProfileMini } from "../lib/types";
import { displayName } from "../lib/format";
import { useFollowingSet } from "../hooks/useSocial";
import { Avatar } from "./Avatar";
import { FollowButton } from "./Social";
import { Badge, Tag } from "./ui";

export interface PersonCardData extends ProfileMini {
  id: string;
  bio?: string | null;
  genres?: string[] | null;
  open_to_requests?: boolean;
  open_to_collabs?: boolean;
}

/** A person in a directory or follower list, with a follow button. `note` adds one line under the name block. */
export function PersonCard({ person, following, note }: { person: PersonCardData; following: boolean | undefined; note?: ReactNode }) {
  return (
    <div className="card flex h-full flex-col p-4 sm:p-5">
      <div className="flex items-start gap-3">
        <Link to={`/u/${person.handle}`} className="shrink-0 rounded-full" aria-label={displayName(person)}>
          <Avatar profile={person} size="md" />
        </Link>
        <div className="min-w-0 flex-1">
          <Link to={`/u/${person.handle}`} className="block truncate font-medium text-fg hover:text-accent-text">
            {displayName(person)}
          </Link>
          <p className="truncate text-xs text-fg-subtle">@{person.handle}</p>
        </div>
        <FollowButton profileId={person.id} following={following} />
      </div>
      {note && <div className="mt-3 text-sm text-fg-soft">{note}</div>}
      {person.bio && <p className="mt-3 line-clamp-2 text-sm text-fg-muted">{person.bio}</p>}
      {((person.genres?.length ?? 0) > 0 || person.open_to_requests || person.open_to_collabs) && (
        <div className="mt-auto flex flex-wrap gap-1.5 pt-3">
          {person.open_to_requests && <Badge tone="success">Taking requests</Badge>}
          {person.open_to_collabs && <Badge tone="accent">Open to collabs</Badge>}
          {(person.genres ?? []).slice(0, 3).map((g) => (
            <Tag key={g}>{g}</Tag>
          ))}
        </div>
      )}
    </div>
  );
}

/** A grid of people with the viewer's follow state loaded in one query. */
export function PeopleGrid({ people }: { people: PersonCardData[] }) {
  const following = useFollowingSet(people.map((p) => p.id));
  return (
    <ul className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-3">
      {people.map((p) => (
        <li key={p.id} data-tour="person">
          <PersonCard person={p} following={following.data?.has(p.id)} />
        </li>
      ))}
    </ul>
  );
}

/** One compact line for the side rail. */
export function PersonRow({ person, following }: { person: PersonCardData; following: boolean | undefined }) {
  return (
    <div className="flex items-center gap-3 px-2 py-2">
      <Link to={`/u/${person.handle}`} className="flex min-w-0 flex-1 items-center gap-3 rounded-md hover:opacity-90">
        <Avatar profile={person} size="sm" />
        <span className="min-w-0">
          <span className="block truncate text-sm font-medium text-fg">{displayName(person)}</span>
          <span className="block truncate text-xs text-fg-subtle">@{person.handle}</span>
        </span>
      </Link>
      <FollowButton profileId={person.id} following={following} className="min-w-0 px-2.5" />
    </div>
  );
}
