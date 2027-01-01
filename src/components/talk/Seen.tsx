import { useState } from "react";
import { Link } from "react-router-dom";
import { useQuery } from "@tanstack/react-query";
import { useAuth } from "../../auth/AuthProvider";
import { fetchSocialPrefs, nameList, sendKeys } from "../../lib/features/sendSong";
import type { GroupPerson } from "../../lib/features/groups";
import { seenWords } from "../../lib/features/new/seen";
import { displayName } from "../../lib/format";

/** Whether this person shows and sees "Seen". False until we know. */
export function useSeenOn(): boolean {
  const { user } = useAuth();
  const q = useQuery({ queryKey: sendKeys.prefs(user?.id ?? ""), queryFn: () => fetchSocialPrefs(user!.id), enabled: Boolean(user), staleTime: 5 * 60_000 });
  return q.data?.read_receipts === true;
}

/** Under your message to one person: sent, or when they saw it. */
export function SeenLine({ at }: { at: string | null }) {
  return (
    <span className="text-xs text-fg-muted" data-testid="seen">
      {at ? seenWords(at) : "Sent"}
    </span>
  );
}

/** Under your newest message in a group. Press it for every name. */
export function SeenByLine({ seen }: { seen: { who: GroupPerson[]; all: boolean } }) {
  const [open, setOpen] = useState(false);
  const names = seen.who.map((p) => displayName(p));
  if (!names.length) return <SeenLine at={null} />;
  const short = seen.all ? "everyone" : nameList(names);
  const full = names.length === 1 ? names[0] : `${names.slice(0, -1).join(", ")} and ${names.at(-1)}`;
  if (short === full) return <span className="max-w-full break-words text-right text-xs text-fg-muted" data-testid="seen">Seen by {full}</span>;
  return (
    <button type="button" aria-expanded={open} onClick={() => setOpen(!open)} className="-my-1.5 max-w-full break-words rounded py-2 text-right text-xs text-fg-muted underline decoration-dotted underline-offset-4 hover:text-fg" data-testid="seen">
      Seen by {open ? full : short}
    </button>
  );
}

const NEWS = "onus:seen-news";
/** Said once on each device, so nobody finds out by surprise that others can see it. */
export function SeenNews({ show }: { show: boolean }) {
  const [gone, setGone] = useState(() => {
    try {
      return Boolean(localStorage.getItem(NEWS));
    } catch {
      return true;
    }
  });
  if (gone || !show) return null;
  const done = () => {
    setGone(true);
    try {
      localStorage.setItem(NEWS, "1");
    } catch {
      /* says it again next time */
    }
  };
  return (
    <p className="msg-hint" data-testid="seen-news">
      <span>
        New: people can see when you read their messages, and you can see when they read yours.{" "}
        <Link to="/settings#read-receipts" onClick={done} className="font-bold underline underline-offset-4">
          Change it
        </Link>
      </span>
      <button type="button" onClick={done}>
        Got it
      </button>
    </p>
  );
}
