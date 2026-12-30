import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { Link } from "react-router-dom";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { Bell, CheckCheck, SlidersHorizontal } from "lucide-react";
import { useAuth } from "../auth/AuthProvider";
import { supabase } from "../lib/supabase";
import { NOTIFICATION_SELECT } from "../lib/selects";
import type { AppNotification } from "../lib/types";
import { displayName, timeAgo } from "../lib/format";
import { friendlyError } from "../lib/errors";
import { alertKind, foldNotes, type AlertKind, type Fold, type Waiting } from "../lib/features/new/waiting";
import { WAITING, lookAgain, useInSight, useWaiting } from "../hooks/useWaiting";
import { Count } from "../components/alerts/Count";
import { Faces } from "../components/alerts/Slip";
import { WaitingSwitch } from "../components/alerts/WaitingSwitch";
import { actorName, describe, loadTitles, type Titles } from "../components/alerts/words";
import { SongCoverPlate } from "../components/CoverPlate";
import { EmptyState, ErrorState } from "../components/States";
import { useToast } from "../components/Toast";
import { Button, ButtonLink } from "../components/ui";
import { WaitingLinks } from "../components/FamilyTree";
import { MadeTags } from "../components/MadeTags";

/** How many the page loads. Older ones stay on the server. */
const PAGE = 60;

/**
 * Looking at the page counts as reading it, so the number goes away. What was new keeps its mark for a while, so nobody
 * loses their place: until it is opened, or for ten minutes.
 */
const kept = new Map<string, number>();
const KEEP_MS = 10 * 60_000;
const isNew = (n: AppNotification) => !n.read_at || Date.now() - (kept.get(n.id) ?? 0) < KEEP_MS;

const FILTERS: Array<[AlertKind | "all", string]> = [
  ["all", "All"],
  ["talk", "Comments"],
  ["likes", "Likes"],
  ["rest", "Everything else"],
];

/** "Ada, Bo and 3 others", with each name standing out. */
function Names({ f }: { f: Fold<AppNotification> }) {
  if (f.people.length < 2) return <b>{actorName(f.n)}</b>;
  const more = f.people.length - 2;
  return (
    <>
      <b>{displayName(f.people[0])}</b>
      {more ? ", " : " and "}
      <b>{displayName(f.people[1])}</b>
      {more > 0 && ` and ${more} ${more === 1 ? "other" : "others"}`}
    </>
  );
}

function Row({ f, titles, me, onOpen }: { f: Fold<AppNotification>; titles: Titles | undefined; me: string | undefined; onOpen: (f: Fold<AppNotification>) => void }) {
  const { n } = f;
  const { text, target, to } = describe(n, titles);
  // The song's plate, only for a song ONUS could read the title of (the same plate as its page).
  const songTitle = n.song_id ? titles?.song.get(n.song_id) : undefined;
  return (
    <Link to={n.kind === "follow" && f.people.length > 1 && me ? `/u/${me}/followers` : to} onClick={() => onOpen(f)} className="al-row" data-kind={alertKind(n.kind)} data-new={f.fresh || undefined} data-testid="note">
      <Faces people={f.people} icon={<Bell aria-hidden />} />
      <span className="min-w-0 flex-1">
        <p>
          <Names f={f} /> {text}
          {target && (
            <>
              {" "}
              <b>{target}</b>
            </>
          )}
        </p>
        <p className="al-when flex flex-wrap items-center gap-x-2 gap-y-1">
          {f.fresh && <span className="al-newword mr-0">NEW</span>}
          {timeAgo(n.created_at)}
          {songTitle && n.song_id ? <MadeTags id={n.song_id} /> : null}
        </p>
      </span>
      {songTitle && n.song_id && <SongCoverPlate song={{ id: n.song_id }} title={songTitle} tags={false} className="h-11 w-11" />}
    </Link>
  );
}

export default function NotificationsPage() {
  const { user, profile } = useAuth();
  const qc = useQueryClient();
  const toast = useToast();
  const { notes } = useWaiting();
  const inSight = useInSight();
  const [filter, setFilter] = useState<AlertKind | "all">("all");
  const [, draw] = useState(0);
  const key = useMemo(() => ["notifications", user?.id], [user?.id]);

  const q = useQuery({
    queryKey: key,
    enabled: Boolean(user),
    // Someone who comes here from a number or a slip has to see what it was about.
    refetchOnMount: "always",
    queryFn: async () => {
      const { data, error } = await supabase.from("notifications").select(NOTIFICATION_SELECT).eq("user_id", user!.id).order("created_at", { ascending: false }).limit(PAGE);
      if (error) throw error;
      const list = (data ?? []) as AppNotification[];
      return { list, titles: await loadTitles(list) };
    },
  });
  const list = useMemo(() => q.data?.list ?? [], [q.data]);

  type PageData = { list: AppNotification[]; titles: Titles };

  /** Marks these read, or everything with null: on screen and in every number right away, then on the server. */
  const markRead = useCallback(
    async (ids: string[] | null): Promise<unknown> => {
      const now = new Date().toISOString();
      qc.setQueryData<PageData>(key, (old) => old && { ...old, list: old.list.map((n) => (n.read_at || (ids && !ids.includes(n.id)) ? n : { ...n, read_at: now })) });
      qc.setQueriesData<Waiting>({ queryKey: [WAITING] }, (w) => w && { ...w, notes: ids ? Math.max(0, w.notes - ids.length) : 0 });
      const { error } = await supabase.rpc("mark_notifications_read", { p_ids: ids });
      void lookAgain(qc);
      return error;
    },
    [key, qc],
  );

  // Seen for a moment is read. A page behind another window waits until someone looks.
  const failed = useRef(false);
  useEffect(() => {
    if (!inSight || failed.current) return;
    const ids = list.filter((n) => !n.read_at).map((n) => n.id);
    if (!ids.length) return;
    const t = window.setTimeout(() => {
      for (const id of ids) kept.set(id, Date.now());
      void markRead(list.length < PAGE ? ids : null).then((error) => {
        if (error) failed.current = true;
      });
    }, 1200);
    return () => window.clearTimeout(t);
  }, [list, inSight, markRead]);

  const open = (f: Fold<AppNotification>) => {
    for (const n of f.all) kept.delete(n.id);
    const ids = f.all.filter((n) => !n.read_at).map((n) => n.id);
    if (ids.length) void markRead(ids);
  };
  const clearAll = async () => {
    kept.clear();
    draw((x) => x + 1);
    const error = await markRead(null);
    if (!error) return;
    void qc.invalidateQueries({ queryKey: key });
    toast.error(friendlyError(error));
  };

  const kinds = new Set(list.map((n) => alertKind(n.kind)));
  const shown = filter === "all" || !kinds.has(filter) ? list : list.filter((n) => alertKind(n.kind) === filter);
  const folds = foldNotes(shown, isNew);
  const groups = [
    { label: "New", items: folds.filter((f) => f.fresh) },
    { label: "Earlier", items: folds.filter((f) => !f.fresh) },
  ].filter((g) => g.items.length);
  const anyNew = list.some(isNew) || notes > 0;

  return (
    <div className="container-onus py-8 sm:py-12">
      <div className="mx-auto max-w-2xl">
        <h1 className="sr-only">Notifications</h1>
        <WaitingSwitch on="notes" />
        <WaitingLinks className="mt-8" />
        {list.length > 0 && (
          <div className="mt-4 space-y-3">
            {kinds.size > 1 && (
              <div className="al-chips" role="group" aria-label="Which notifications">
                {FILTERS.filter(([k]) => k === "all" || kinds.has(k)).map(([k, label]) => (
                  <button key={k} type="button" className="al-chip" aria-pressed={filter === k} onClick={() => setFilter(k)}>
                    {label}
                    {k !== "all" && <Count n={list.filter((n) => alertKind(n.kind) === k && isNew(n)).length} />}
                  </button>
                ))}
              </div>
            )}
            <div className="flex items-center justify-between gap-3">
              <Button variant="secondary" size="sm" onClick={() => void clearAll()} disabled={!anyNew}>
                <CheckCheck className="h-4 w-4" aria-hidden /> Mark all read
              </Button>
              <Link to="/settings#alerts" className="inline-flex min-h-11 items-center gap-2 text-sm font-semibold text-fg-soft underline-offset-4 hover:text-fg hover:underline">
                <SlidersHorizontal className="h-4 w-4" aria-hidden /> Choose alerts
              </Link>
            </div>
          </div>
        )}
        <div className="mt-6">
          {q.isLoading ? (
            <div className="space-y-2" aria-busy="true" aria-label="Loading notifications">
              {[0, 1, 2, 3].map((i) => (
                <div key={i} className="skeleton h-16 w-full" />
              ))}
            </div>
          ) : q.isError ? (
            <ErrorState error={q.error} onRetry={() => q.refetch()} />
          ) : list.length === 0 ? (
            <EmptyState
              icon={<Bell className="h-5 w-5" aria-hidden />}
              title="Nothing yet"
              body="When someone follows you, likes your songs or replies to you, it shows up here. A good start is to find musicians you like and follow them."
              action={
                <ButtonLink to="/explore?tab=musicians" variant="secondary">
                  Find musicians
                </ButtonLink>
              }
            />
          ) : (
            <div className="space-y-8">
              {groups.map((g) => (
                <section key={g.label} aria-label={g.label}>
                  <h2 className="mb-3 text-xl">{g.label}</h2>
                  <ul className="al-rows">
                    {g.items.map((f) => (
                      <li key={f.key}>
                        <Row f={f} titles={q.data?.titles} me={profile?.handle} onOpen={open} />
                      </li>
                    ))}
                  </ul>
                </section>
              ))}
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
