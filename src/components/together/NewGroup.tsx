import { useState } from "react";
import { useNavigate } from "react-router-dom";
import { useQueryClient } from "@tanstack/react-query";
import { GROUP_NAME_MAX, GROUP_ROOM, groupFriends, groupKeys, groupStart } from "../../lib/features/groups";
import { Modal } from "../Dialog";
import { TextField } from "../Field";
import { GuideLink } from "../GuideLink";
import { useToast } from "../Toast";
import { PickFriends } from "./PickFriends";

/** Pick friends, name the group or don't, and it opens. */
export default function NewGroup({ onClose }: { onClose: () => void }) {
  const [name, setName] = useState("");
  const navigate = useNavigate();
  const qc = useQueryClient();
  const toast = useToast();
  return (
    <Modal open onClose={onClose} title="New group" description="Words and songs for a few friends. Only the people in it can read it.">
      <PickFriends
        queryKey={groupKeys.friends(null)}
        load={() => groupFriends(null)}
        standing={() => null}
        most={GROUP_ROOM - 1}
        before={<TextField label="Name" hint="You can leave it empty." value={name} maxLength={GROUP_NAME_MAX} onChange={(e) => setName(e.target.value)} autoComplete="off" />}
        action={(n) => (n ? `Start with ${n} ${n === 1 ? "friend" : "friends"}` : "Start the group")}
        go={async (who) => {
          const r = await groupStart(who, name.trim());
          void qc.invalidateQueries({ queryKey: ["groups"] });
          // The group is there. Who could not come is said on its page, not here.
          if (r.refused.length) toast.show(r.refused[0]!.why);
          onClose();
          navigate(`/inbox/g/${r.id}`);
          return { done: r.added, refused: [] };
        }}
        onDone={() => undefined}
        foot={<GuideLink to="talk-in-a-group">How groups work</GuideLink>}
      />
    </Modal>
  );
}
