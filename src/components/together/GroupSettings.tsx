import { useState } from "react";
import { UserPlus } from "lucide-react";
import { Link } from "react-router-dom";
import { friendlyError } from "../../lib/errors";
import { GROUP_NAME_MAX, GROUP_ROOM, groupAdd, groupFriends, groupKeys, groupLeave, groupQuiet, groupRename, type GroupPerson, type GroupTalk } from "../../lib/features/groups";
import { nameList } from "../../lib/features/sendSong";
import { displayName } from "../../lib/format";
import { Avatar } from "../Avatar";
import { ConfirmDialog, Modal } from "../Dialog";
import { TextField, Toggle } from "../Field";
import { GuideLink } from "../GuideLink";
import { useToast } from "../Toast";
import { Button } from "../ui";
import { PickFriends } from "./PickFriends";

/** Who is in the group, its name, quiet, and the way out. */
export function GroupSettings({ talk, me, onClose, onChanged, onLeft }: { talk: GroupTalk; me: string | undefined; onClose: () => void; onChanged: () => Promise<unknown>; onLeft: () => void }) {
  const toast = useToast();
  const { group, people } = talk;
  const isOwner = group.owner_id === me;
  const [name, setName] = useState(group.name ?? "");
  const [adding, setAdding] = useState(false);
  const [leaving, setLeaving] = useState(false);
  const [out, setOut] = useState<GroupPerson | null>(null);
  const [busy, setBusy] = useState(false);

  const run = async (work: () => Promise<unknown>, said: string | null, after: () => unknown = onChanged) => {
    setBusy(true);
    try {
      await work();
      if (said) toast.success(said);
      await after();
    } catch (err) {
      toast.error(friendlyError(err));
    }
    setBusy(false);
    setOut(null);
    setLeaving(false);
  };

  if (adding)
    return (
      <Modal open onClose={() => setAdding(false)} title="Add friends" description="They see what is said from now on, not what was said before.">
        <PickFriends
          queryKey={groupKeys.friends(group.id)}
          load={() => groupFriends(group.id)}
          standing={(f) => (f.state === "in" ? "In the group" : f.state === "left" ? "Left this group" : null)}
          most={Math.max(0, GROUP_ROOM - people.length)}
          action={(n) => (n > 1 ? `Add ${n} friends` : "Add")}
          go={async (who) => {
            const r = await groupAdd(group.id, who);
            if (r.done.length) await onChanged();
            return r;
          }}
          onDone={(names) => {
            toast.success(`Added ${nameList(names)}.`);
            setAdding(false);
          }}
        />
      </Modal>
    );
  if (leaving)
    return (
      <ConfirmDialog
        open
        onClose={() => setLeaving(false)}
        onConfirm={() => void run(() => groupLeave(group.id), "You left the group.", onLeft)}
        title="Leave this group?"
        description="You stop seeing it, and nobody can add you back. What you wrote stays for the others."
        confirmLabel="Leave"
        cancelLabel="Stay"
        danger
        loading={busy}
      />
    );
  if (out)
    return (
      <ConfirmDialog
        open
        onClose={() => setOut(null)}
        onConfirm={() => void run(() => groupLeave(group.id, out.id), `${displayName(out)} is out of the group.`)}
        title={`Take ${displayName(out)} out?`}
        description="They stop seeing this group. What they wrote stays."
        confirmLabel="Take out"
        danger
        loading={busy}
      />
    );
  return (
    <Modal open onClose={onClose} title="This group">
      <div className="space-y-6" data-testid="group-settings">
        {isOwner && (
          <form
            className="flex items-end gap-2"
            onSubmit={(e) => {
              e.preventDefault();
              void run(() => groupRename(group.id, name.trim()), name.trim() ? "New name saved." : "The group goes by its people now.");
            }}
          >
            <div className="min-w-0 flex-1">
              <TextField label="Name" value={name} maxLength={GROUP_NAME_MAX} placeholder="No name" autoComplete="off" onChange={(e) => setName(e.target.value)} />
            </div>
            <Button type="submit" variant="secondary" className="h-11 shrink-0" disabled={busy || name.trim() === (group.name ?? "")}>
              Save
            </Button>
          </form>
        )}
        <section aria-label="People in this group">
          <div className="flex items-center justify-between gap-3">
            <h3 className="field-label !mb-0">
              {people.length} {people.length === 1 ? "person" : "people"}
            </h3>
            {isOwner && people.length < GROUP_ROOM && (
              <Button variant="secondary" size="sm" onClick={() => setAdding(true)}>
                <UserPlus className="h-4 w-4" aria-hidden /> Add friends
              </Button>
            )}
          </div>
          <ul className="mt-2">
            {people.map((p) => (
              <li key={p.id} className="flex min-h-[52px] items-center gap-3">
                <Link to={`/u/${p.handle}`} className="flex min-w-0 flex-1 items-center gap-3 rounded-md py-1.5 hover:opacity-90">
                  <Avatar profile={p} size="md" />
                  <span className="min-w-0">
                    <span className="block truncate font-medium text-fg">{p.id === me ? "You" : displayName(p)}</span>
                    <span className="block truncate text-xs text-fg-muted">{p.id === group.owner_id ? "Looks after the group" : `@${p.handle}`}</span>
                  </span>
                </Link>
                {isOwner && p.id !== me && (
                  <Button variant="ghost" size="sm" className="shrink-0" onClick={() => setOut(p)} aria-label={`Take ${displayName(p)} out`}>
                    Take out
                  </Button>
                )}
              </li>
            ))}
          </ul>
        </section>
        <Toggle label="Quiet" description="No dot and no phone alerts for this group." checked={group.quiet} disabled={busy} onChange={(on) => void run(() => groupQuiet(group.id, on), null)} />
        <div className="flex flex-wrap items-center justify-between gap-3">
          <Button variant="secondary" onClick={() => setLeaving(true)}>
            Leave the group
          </Button>
          <GuideLink to="talk-in-a-group">How groups work</GuideLink>
        </div>
      </div>
    </Modal>
  );
}
