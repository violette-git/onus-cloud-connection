import type { GroupPerson } from "../../lib/features/groups";
import { Users } from "lucide-react";
import { Avatar } from "../Avatar";

/** Two faces of a group, one over the other, in the room of one. */
export function GroupFace({ people }: { people: GroupPerson[] }) {
  if (people.length < 2)
    return people[0] ? (
      <Avatar profile={people[0]} size="md" />
    ) : (
      <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-full border border-ink-600 text-fg-muted" aria-hidden>
        <Users className="h-4 w-4" />
      </span>
    );
  return (
    <span className="relative block h-10 w-10 shrink-0" aria-hidden>
      <span className="absolute left-0 top-0">
        <Avatar profile={people[0]!} size="xs" />
      </span>
      <span className="absolute bottom-0 right-0 rounded-full ring-2 ring-ink-850">
        <Avatar profile={people[1]!} size="xs" />
      </span>
    </span>
  );
}
