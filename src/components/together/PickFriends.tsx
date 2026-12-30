import { useState, type ReactNode } from "react";
import { useQuery, type QueryKey } from "@tanstack/react-query";
import { Check, Search, Users } from "lucide-react";
import { friendlyError } from "../../lib/errors";
import type { AskResult, Friend } from "../../lib/features/sharedPlaylists";
import { displayName } from "../../lib/format";
import { Avatar } from "../Avatar";
import { FormError } from "../Field";
import { EmptyState, ErrorState } from "../States";
import { Button, ButtonLink, cx } from "../ui";

/** Pick friends for a playlist or a group. Friends are people who follow each other with you. A no shows beside the name. */
export function PickFriends({
  queryKey,
  load,
  standing,
  most,
  action,
  go,
  onDone,
  before,
  foot,
}: {
  queryKey: QueryKey;
  load: () => Promise<Friend[]>;
  /** Why someone can't be picked, in a few words, or null when they can. */
  standing: (f: Friend) => string | null;
  most: number;
  action: (n: number) => string;
  go: (who: string[]) => Promise<AskResult>;
  /** Everyone picked is in. */
  onDone: (names: string[]) => void;
  before?: ReactNode;
  foot?: ReactNode;
}) {
  const q = useQuery({ queryKey, queryFn: load, staleTime: 0 });
  const [picked, setPicked] = useState<string[]>([]);
  const [find, setFind] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [refused, setRefused] = useState<Map<string, string>>(new Map());
  const all = q.data ?? [];
  const want = find.trim().toLowerCase().replace(/^@/, "");
  const list = want ? all.filter((p) => p.handle.toLowerCase().includes(want) || (p.display_name ?? "").toLowerCase().includes(want)) : all;
  const full = picked.length >= most;

  const submit = async () => {
    if (busy) return;
    if (!picked.length) return setError("Pick someone first.");
    setBusy(true);
    setError(null);
    try {
      const r = await go(picked);
      if (!r.refused.length) return onDone(r.done.map((id) => displayName(all.find((p) => p.id === id))));
      setRefused(new Map(r.refused.map((x) => [x.id, x.why])));
      setPicked([]);
      void q.refetch();
    } catch (err) {
      setError(friendlyError(err, "ONUS could not do that just now. Try again."));
    } finally {
      setBusy(false);
    }
  };

  if (q.isLoading)
    return (
      <div className="space-y-2" aria-busy="true" aria-label="Loading your friends">
        <div className="skeleton h-12 w-full" />
        <div className="skeleton h-12 w-full" />
      </div>
    );
  if (q.isError) return <ErrorState compact error={q.error} onRetry={() => void q.refetch()} />;
  if (!all.length)
    return (
      <EmptyState
        icon={<Users className="h-5 w-5" aria-hidden />}
        title="Nobody here yet"
        body="When you follow someone and they follow you back, they show up here."
        action={<ButtonLink to="/explore?tab=musicians">Find musicians</ButtonLink>}
      />
    );
  return (
    <div className="space-y-4" data-testid="pick-friends">
      {before}
      {all.length > 6 && (
        <div className="relative">
          <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-fg-muted" aria-hidden />
          <input type="search" aria-label="Find a friend" placeholder="Find a friend" value={find} onChange={(e) => setFind(e.target.value)} className="input pl-9" />
        </div>
      )}
      <fieldset className="min-w-0">
        <legend className="field-label">Friends</legend>
        <ul className="-mx-2 max-h-[min(20rem,42dvh)] overflow-y-auto overscroll-contain">
          {list.map((p) => {
            const on = picked.includes(p.id);
            const why = standing(p);
            const off = Boolean(why) || (full && !on);
            return (
              <li key={p.id}>
                <label className={cx("flex min-h-[52px] items-center gap-3 rounded-md px-2 py-1.5 focus-within:ring-2 focus-within:ring-inset focus-within:ring-accent-ring", on ? "bg-accent-soft" : off ? "" : "hover:bg-ink-800", off ? "cursor-default" : "cursor-pointer")}>
                  <input
                    type="checkbox"
                    className="sr-only"
                    checked={on}
                    disabled={off}
                    onChange={() => {
                      setError(null);
                      setPicked((l) => (on ? l.filter((x) => x !== p.id) : [...l, p.id]));
                    }}
                  />
                  <Avatar profile={p} size="md" className={off ? "opacity-60" : undefined} />
                  <span className="min-w-0 flex-1">
                    <span className={cx("block truncate font-medium", off ? "text-fg-muted" : "text-fg")}>{displayName(p)}</span>
                    <span className={cx("block text-xs", refused.has(p.id) ? "text-warn" : "truncate text-fg-muted")}>{refused.get(p.id) ?? why ?? `@${p.handle}`}</span>
                  </span>
                  <span className={cx("flex h-6 w-6 shrink-0 items-center justify-center rounded-full border-[1.5px]", on ? "border-accent bg-accent text-accent-fg" : off ? "border-ink-600 text-fg-muted" : "border-line")} aria-hidden>
                    {(on || p.state === "in") && <Check className="h-4 w-4" />}
                  </span>
                </label>
              </li>
            );
          })}
          {!list.length && <li className="px-2 py-3 text-sm text-fg-muted">No friend by that name.</li>}
        </ul>
      </fieldset>
      <FormError message={error} />
      <Button className="w-full" loading={busy} onClick={() => void submit()}>
        {action(picked.length)}
      </Button>
      {foot && <p className="text-center text-xs text-fg-muted">{foot}</p>}
    </div>
  );
}
