import { useId, useState, type FormEvent } from "react";
import { Link } from "react-router-dom";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { AlertCircle, ArrowDown, Check, ExternalLink, GitBranch, Music2, X } from "lucide-react";
import { useAuth } from "../auth/AuthProvider";
import { supabase } from "../lib/supabase";
import { SONG_SELECT } from "../lib/selects";
import type { FamilyEdge, Song, SongLink, SongLinkKind } from "../lib/types";
import { displayName } from "../lib/format";
import { friendlyError } from "../lib/errors";
import { useDebounced } from "../hooks/useDebounced";
import { useDraft } from "../hooks/useDraft";
import {
  fetchLinksWaitingOnMe,
  fetchSongFamily,
  familyTreeKeys,
  groupByGeneration,
  proposeSongLink,
  removeSongLink,
  respondToSongLink,
} from "../lib/features/familyTree";
import { SUNO_SONG_LINK_ERROR, SUNO_SONG_URL, uniqueIds } from "../lib/features/shared";
import { settleSunoLink } from "../lib/features/sunoLink";
import { sunoSeed } from "../lib/suno";
import { LINK_KIND_HINT, LINK_KIND_LABEL, LINK_KIND_VERB, SONG_LINK_KINDS, generationName } from "../lib/features/familyRecipeRelayWords";
import { ConfirmDialog } from "./Dialog";
import { DraftNote, FormError, TextArea, TextField, focusFirstInvalid } from "./Field";
import { SunoLinkField } from "./SunoLinkField";
import { SongPicker } from "./SongPicker";
import { ErrorState } from "./States";
import { useToast } from "./Toast";
import { CoverPlate, SongCoverPlate } from "./CoverPlate";
import { Avatar } from "./Avatar";
import { Badge, Button, ButtonLink, cx } from "./ui";
import { MadeTags } from "./MadeTags";

/* ------------------------------------------------------------------ */
/* Data                                                                 */
/* ------------------------------------------------------------------ */

export interface SongFamily {
  edges: FamilyEdge[];
  songs: Map<string, Song>;
}

/** The family edges of one song, with every ONUS song in them loaded. */
export function useSongFamily(songId: string, depth: number) {
  return useQuery({
    queryKey: familyTreeKeys.family(songId, depth),
    enabled: Boolean(songId),
    queryFn: async (): Promise<SongFamily> => {
      const edges = await fetchSongFamily(songId, depth);
      const ids = uniqueIds(edges.flatMap((e) => [e.child_song_id, e.parent_song_id]));
      if (ids.length === 0) return { edges, songs: new Map() };
      const { data, error } = await supabase.from("songs").select(SONG_SELECT).in("id", ids);
      if (error) throw error;
      return { edges, songs: new Map(((data ?? []) as Song[]).map((s) => [s.id, s])) };
    },
  });
}

/** Refresh every family tree and the "waiting for you" lists after a change. */
function useRefreshFamily() {
  const qc = useQueryClient();
  return () => qc.invalidateQueries({ queryKey: familyTreeKeys.all });
}

function linkError(err: unknown): string {
  const e = err as { code?: string } | null;
  if (e?.code === "23505") return "These two songs are already linked.";
  return friendlyError(err);
}

/* ------------------------------------------------------------------ */
/* Tree                                                                 */
/* ------------------------------------------------------------------ */

function SongName({ id, songs, currentId }: { id: string | null; songs: Map<string, Song>; currentId: string }) {
  if (!id) return <span className="font-medium text-fg">a song on Suno</span>;
  if (id === currentId) return <span className="font-medium text-fg">this song</span>;
  const s = songs.get(id);
  if (!s) return <span className="font-medium text-fg">a song on ONUS</span>;
  return (
    <Link to={`/songs/${s.id}`} className="link font-medium">
      {s.title}
    </Link>
  );
}

/** "<newer> is a remix of <older>." with both songs as links. */
function EdgeSentence({ edge, songs, currentId }: { edge: Pick<FamilyEdge, "child_song_id" | "parent_song_id" | "kind">; songs: Map<string, Song>; currentId: string }) {
  return (
    <>
      <SongName id={edge.child_song_id} songs={songs} currentId={currentId} /> {LINK_KIND_VERB[edge.kind]}{" "}
      <SongName id={edge.parent_song_id} songs={songs} currentId={currentId} />.
    </>
  );
}

function NodeCard({ songId, sunoUrl, songs }: { songId: string | null; sunoUrl: string | null; songs: Map<string, Song> }) {
  const s = songId ? songs.get(songId) : null;
  if (!songId && sunoUrl) {
    return (
      <div className="flex items-center gap-3">
        <CoverPlate seed={sunoSeed(sunoUrl)} className="h-12 w-12" />
        <div className="min-w-0">
          <p className="text-sm font-medium text-fg">A song on Suno, not on ONUS</p>
          <a href={sunoUrl} target="_blank" rel="noopener noreferrer" className="link inline-flex min-h-[24px] items-center gap-1 text-sm">
            Open on Suno <ExternalLink className="h-3.5 w-3.5" aria-hidden />
            <span className="sr-only">(opens in a new tab)</span>
          </a>
        </div>
      </div>
    );
  }
  return (
    <div className="flex items-center gap-3">
      {s ? (
        // Same plate as the song's own page: its ONUS id and title.
        <SongCoverPlate song={s} title={s.title} className="h-12 w-12" />
      ) : (
        <span className="flex h-12 w-12 shrink-0 items-center justify-center border-[1.5px] border-line text-fg-soft">
          <Music2 className="h-4 w-4" aria-hidden />
        </span>
      )}
      <div className="min-w-0">
        {s ? (
          <Link to={`/songs/${s.id}`} className="block truncate font-medium text-fg underline decoration-fg-subtle/50 underline-offset-4 hover:decoration-fg">
            {s.title}
          </Link>
        ) : (
          <p className="font-medium text-fg">A song on ONUS</p>
        )}
        {s?.owner && (
          <Link to={`/u/${s.owner.handle}`} className="mt-0.5 inline-flex min-h-[24px] items-center gap-1.5 text-xs text-fg-muted hover:text-fg">
            <Avatar profile={s.owner} size="xs" />
            {displayName(s.owner)}
          </Link>
        )}
        {s ? <MadeTags id={s.id} song={s} className="mt-0.5 flex" /> : null}
      </div>
    </div>
  );
}

function EdgeItem({ edge, family, current, onAsk }: { edge: FamilyEdge; family: SongFamily; current: Song; onAsk: (a: PendingAction) => void }) {
  const { user } = useAuth();
  const toast = useToast();
  const refresh = useRefreshFamily();
  const [busy, setBusy] = useState(false);
  const up = edge.generation < 0;
  const nodeId = up ? edge.parent_song_id : edge.child_song_id;
  const parent = edge.parent_song_id ? family.songs.get(edge.parent_song_id) : null;
  const child = family.songs.get(edge.child_song_id);
  const iOwnParent = Boolean(user && parent && parent.owner_id === user.id);
  const iOwnChild = Boolean(user && child && child.owner_id === user.id);
  const pending = edge.status === "pending";
  // A pending link to the song this page is about is answered in "Waiting for you" above, which shows the note too.
  const answeredAbove = pending && iOwnParent && edge.parent_song_id === current.id;

  const confirm = async () => {
    setBusy(true);
    try {
      await respondToSongLink(edge.link_id, true);
      toast.success("Link confirmed. It now shows in both family trees.");
      await refresh();
    } catch (err) {
      toast.error(linkError(err));
    } finally {
      setBusy(false);
    }
  };

  return (
    <li className={cx("rounded-card border bg-ink-900 p-4", pending ? "border-dashed border-warn/50" : "border-ink-600")}>
      <div className="flex flex-wrap items-start justify-between gap-3">
        <NodeCard songId={nodeId} sunoUrl={up ? edge.parent_suno_url : null} songs={family.songs} />
        <Badge tone={pending ? "warn" : "neutral"}>{pending ? "Waiting for the parent's creator" : LINK_KIND_LABEL[edge.kind]}</Badge>
      </div>
      <p className="mt-3 text-sm text-fg-soft">
        <EdgeSentence edge={edge} songs={family.songs} currentId={current.id} />
        {pending && " Only the two creators can see this until it is confirmed."}
      </p>
      {iOwnParent || iOwnChild ? (
        <div className="mt-3 flex flex-wrap gap-2">
          {answeredAbove && <p className="text-xs text-fg-muted">Answer it in Waiting for you, above.</p>}
          {pending && iOwnParent && !answeredAbove && (
            <>
              <Button size="sm" onClick={() => void confirm()} loading={busy}>
                <Check className="h-4 w-4" aria-hidden /> Confirm link
              </Button>
              <Button size="sm" variant="secondary" onClick={() => onAsk({ type: "decline", linkId: edge.link_id })}>
                Decline
              </Button>
            </>
          )}
          {(iOwnChild || (iOwnParent && !pending)) && (
            <button type="button" className="btn-quiet btn-quiet-danger" onClick={() => onAsk({ type: "remove", linkId: edge.link_id })}>
              <X className="h-3.5 w-3.5" aria-hidden /> Remove link
            </button>
          )}
        </div>
      ) : null}
    </li>
  );
}

type PendingAction = { type: "decline" | "remove"; linkId: string };

/** Decline or remove, asked first in a dialog. */
function useLinkActions() {
  const toast = useToast();
  const refresh = useRefreshFamily();
  const [ask, setAsk] = useState<PendingAction | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const run = async () => {
    if (!ask) return;
    setBusy(true);
    setError(null);
    try {
      if (ask.type === "decline") {
        await respondToSongLink(ask.linkId, false);
        toast.success("Link declined. It does not show in either family tree.");
      } else {
        await removeSongLink(ask.linkId);
        toast.success("Link removed. Both songs stay on ONUS.");
      }
      setAsk(null);
      await refresh();
    } catch (err) {
      setError(linkError(err));
    } finally {
      setBusy(false);
    }
  };

  const dialog = (
    <ConfirmDialog
      open={Boolean(ask)}
      onClose={() => {
        setAsk(null);
        setError(null);
      }}
      onConfirm={() => void run()}
      title={ask?.type === "decline" ? "Decline this link?" : "Remove this link?"}
      description={
        ask?.type === "decline"
          ? "The link will not show in either family tree. The other creator can see that you declined it. You cannot undo this."
          : "Both songs stay on ONUS. Only the family link goes away. To add it back, the newer song's creator names the parent again."
      }
      confirmLabel={ask?.type === "decline" ? "Decline link" : "Remove link"}
      danger
      loading={busy}
      error={error}
    />
  );
  return { setAsk, dialog };
}

/**
 * The whole family as a list of generations: older songs above, this song in the middle,
 * newer songs below. A plain nested list, so it reads in order with a screen reader.
 */
export function FamilyTreeView({ song, family }: { song: Song; family: SongFamily }) {
  const { setAsk, dialog } = useLinkActions();
  const up = groupByGeneration(family.edges.filter((e) => e.generation < 0));
  const down = groupByGeneration(family.edges.filter((e) => e.generation > 0));

  const block = (g: { generation: number; edges: FamilyEdge[] }) => {
    const headingId = `gen-${g.generation}`;
    return (
      <li key={g.generation}>
        <h3 id={headingId} className="mb-2 text-sm font-semibold text-fg">
          {generationName(g.generation)} <span className="font-normal text-fg-subtle">({g.edges.length})</span>
        </h3>
        <ul className="grid gap-3 sm:grid-cols-2">
          {g.edges.map((e) => (
            <EdgeItem key={`${e.link_id}-${e.generation}`} edge={e} family={family} current={song} onAsk={setAsk} />
          ))}
        </ul>
      </li>
    );
  };

  const arrow = (
    <div className="flex justify-center py-1 text-fg-subtle" aria-hidden>
      <ArrowDown className="h-5 w-5" />
    </div>
  );

  return (
    <div>
      <h2 className="sr-only">The family, oldest songs first</h2>
      {up.length > 0 ? (
        <>
          <p className="mb-3 text-sm text-fg-muted">Older songs this one came from</p>
          <ol className="space-y-6">{up.map(block)}</ol>
          {arrow}
        </>
      ) : (
        <p className="mb-3 text-sm text-fg-muted">No older songs are named yet.</p>
      )}
      <div className="rounded-card border-2 border-accent/60 bg-accent-soft p-4" aria-current="true">
        <p className="eyebrow mb-1">This song</p>
        <NodeCard songId={song.id} sunoUrl={null} songs={new Map([[song.id, song]])} />
      </div>
      {down.length > 0 ? (
        <>
          {arrow}
          <p className="mb-3 text-sm text-fg-muted">Newer songs that came from this one</p>
          <ol className="space-y-6">{down.map(block)}</ol>
        </>
      ) : (
        <p className="mt-3 text-sm text-fg-muted">No newer songs name this one as a parent yet.</p>
      )}
      {dialog}
    </div>
  );
}

/* ------------------------------------------------------------------ */
/* Waiting for you                                                      */
/* ------------------------------------------------------------------ */

function WaitingRow({ link, onAsk }: { link: SongLink; onAsk: (a: PendingAction) => void }) {
  const toast = useToast();
  const refresh = useRefreshFamily();
  const [busy, setBusy] = useState(false);
  const songs = new Map<string, Song>();
  if (link.child) songs.set(link.child.id, link.child);
  if (link.parent) songs.set(link.parent.id, link.parent);
  const confirm = async () => {
    setBusy(true);
    try {
      await respondToSongLink(link.id, true);
      toast.success("Link confirmed. It now shows in both family trees.");
      await refresh();
    } catch (err) {
      toast.error(linkError(err));
    } finally {
      setBusy(false);
    }
  };
  return (
    <li className="rounded-card border border-warn/40 bg-ink-900 p-4">
      <p className="text-sm text-fg-soft">
        <span className="font-semibold text-fg">{link.creator ? displayName(link.creator) : "Someone"}</span> says their song{" "}
        <SongName id={link.child_song_id} songs={songs} currentId="" /> {LINK_KIND_VERB[link.kind]} your song{" "}
        <SongName id={link.parent_song_id} songs={songs} currentId="" />.
      </p>
      {link.note && <p className="mt-2 whitespace-pre-line break-words border-l-2 border-ink-500 pl-3 text-sm text-fg-muted">{link.note}</p>}
      <p className="mt-2 text-xs text-fg-subtle">If you confirm, the link shows in both family trees. If you decline, it does not show anywhere.</p>
      <div className="mt-3 flex flex-wrap gap-2">
        <Button size="sm" onClick={() => void confirm()} loading={busy}>
          <Check className="h-4 w-4" aria-hidden /> Confirm link
        </Button>
        <Button size="sm" variant="secondary" onClick={() => onAsk({ type: "decline", linkId: link.id })}>
          Decline
        </Button>
        <Link to={`/songs/${link.child_song_id}`} className="btn-quiet">
          Listen first
        </Link>
      </div>
    </li>
  );
}

/**
 * Family links other creators named on your songs, waiting for your answer.
 * Shows nothing when there are none. Pass songId to show only one song's.
 */
export function WaitingLinks({ songId, className }: { songId?: string; className?: string }) {
  const { user } = useAuth();
  const { setAsk, dialog } = useLinkActions();
  const q = useQuery({
    queryKey: familyTreeKeys.waitingOnMe(user?.id),
    enabled: Boolean(user),
    queryFn: () => fetchLinksWaitingOnMe(user!.id),
  });
  const list = (q.data ?? []).filter((l) => !songId || l.parent_song_id === songId);
  if (!user || q.isLoading || q.isError || list.length === 0) return null;
  return (
    <section aria-labelledby="waiting-links-h" className={className}>
      <h2 id="waiting-links-h" className="text-lg font-[750]">
        Waiting for you
      </h2>
      <p className="mt-1 text-sm text-fg-muted">
        {list.length === 1 ? "A creator says their song came from yours." : `${list.length} creators say their songs came from yours.`} Check each one and
        confirm it if it is true.
      </p>
      <ul className="mt-4 space-y-3">
        {list.map((l) => (
          <WaitingRow key={l.id} link={l} onAsk={setAsk} />
        ))}
      </ul>
      {dialog}
    </section>
  );
}

/* ------------------------------------------------------------------ */
/* Name a parent song                                                   */
/* ------------------------------------------------------------------ */

type Source = "mine" | "onus" | "suno";
interface LinkDraft {
  source: Source | "";
  mySongId: string;
  otherSongId: string;
  otherSongTitle: string;
  sunoUrl: string;
  kind: SongLinkKind | "";
  requestId: string;
  collabId: string;
  note: string;
}
const EMPTY: LinkDraft = { source: "", mySongId: "", otherSongId: "", otherSongTitle: "", sunoUrl: "", kind: "", requestId: "", collabId: "", note: "" };

const SOURCES: Array<{ key: Source; label: string; hint: string }> = [
  { key: "mine", label: "One of my songs on ONUS", hint: "The link counts right away." },
  { key: "onus", label: "Someone else's song on ONUS", hint: "Its creator is asked to confirm it." },
  { key: "suno", label: "A song on Suno that is not on ONUS", hint: "Paste its Suno song link." },
];

function RadioGroup<T extends string>({
  legend,
  name,
  value,
  onChange,
  options,
  error,
}: {
  legend: string;
  name: string;
  value: T | "";
  onChange: (v: T) => void;
  options: Array<{ key: T; label: string; hint?: string }>;
  error?: string;
}) {
  const id = useId();
  return (
    <fieldset aria-describedby={error ? `${id}-error` : undefined}>
      <legend className="field-label">{legend}</legend>
      <div className="space-y-2">
        {options.map((o, i) => (
          <label
            key={o.key}
            className={cx(
              "flex cursor-pointer items-start gap-3 rounded-lg border px-3.5 py-2.5 transition-colors",
              value === o.key ? "border-accent bg-accent-soft" : "border-line bg-ink-900 hover:border-fg-subtle",
            )}
          >
            <input
              type="radio"
              name={name}
              value={o.key}
              checked={value === o.key}
              onChange={() => onChange(o.key)}
              aria-invalid={error && i === 0 ? true : undefined}
              className="mt-1 h-4 w-4 shrink-0 accent-accent"
            />
            <span className="min-w-0">
              <span className="block text-sm font-medium text-fg">{o.label}</span>
              {o.hint && <span className="mt-0.5 block text-xs text-fg-muted">{o.hint}</span>}
            </span>
          </label>
        ))}
      </div>
      {error && (
        <p id={`${id}-error`} className="field-error flex items-start gap-1.5" role="alert">
          <AlertCircle className="mt-px h-3.5 w-3.5 shrink-0" aria-hidden />
          <span>{error}</span>
        </p>
      )}
    </fieldset>
  );
}

/** Search every ONUS song by title and pick one with a radio button. */
function OnusSongSearch({ excludeId, value, onPick, error }: { excludeId: string; value: string; onPick: (s: Song) => void; error?: string }) {
  const { user } = useAuth();
  const [text, setText] = useState("");
  const term = useDebounced(text.trim().replace(/[%*,()]/g, " "), 300);
  const id = useId();
  const q = useQuery({
    queryKey: ["family-tree", "song-search", term],
    enabled: term.length >= 2,
    queryFn: async () => {
      const { data, error: err } = await supabase.from("songs").select(SONG_SELECT).ilike("title", `%${term}%`).order("created_at", { ascending: false }).limit(10);
      if (err) throw err;
      return ((data ?? []) as Song[]).filter((s) => s.id !== excludeId && s.owner_id !== user?.id);
    },
  });
  return (
    <div>
      <TextField
        label="Find the song by its title"
        type="search"
        value={text}
        onChange={(e) => setText(e.target.value)}
        placeholder="Type at least 2 letters"
        hint="Then pick it from the list below."
        error={error}
        id={id}
      />
      {term.length >= 2 && (
        <div className="mt-3" aria-live="polite">
          {q.isLoading ? (
            <p className="text-sm text-fg-muted">Looking for songs...</p>
          ) : q.isError ? (
            <p className="text-sm text-danger">{friendlyError(q.error)}</p>
          ) : (q.data ?? []).length === 0 ? (
            <p className="text-sm text-fg-muted">No songs by other people match that title. Check the spelling, or paste its Suno link instead.</p>
          ) : (
            <fieldset>
              <legend className="sr-only">Songs that match</legend>
              <ul className="space-y-2">
                {q.data!.map((s) => (
                  <li key={s.id}>
                    <label
                      className={cx(
                        "flex cursor-pointer items-center gap-3 rounded-lg border px-3.5 py-2.5",
                        value === s.id ? "border-accent bg-accent-soft" : "border-line bg-ink-900 hover:border-fg-subtle",
                      )}
                    >
                      <input type="radio" name={`${id}-pick`} checked={value === s.id} onChange={() => onPick(s)} className="h-4 w-4 shrink-0 accent-accent" />
                      <span className="min-w-0">
                        <span className="block truncate text-sm font-medium text-fg">{s.title}</span>
                        <span className="block truncate text-xs text-fg-muted">by {displayName(s.owner)}</span>
                      </span>
                    </label>
                  </li>
                ))}
              </ul>
            </fieldset>
          )}
        </div>
      )}
    </div>
  );
}

/** Requests the person made or answered, and collabs they posted or replied to: what the link can point at. */
function useLinkContexts(kind: SongLinkKind | "") {
  const { user } = useAuth();
  const requests = useQuery({
    queryKey: ["family-tree", "my-requests", user?.id],
    enabled: Boolean(user) && kind === "answered_request",
    queryFn: async () => {
      const { data, error } = await supabase
        .from("song_requests")
        .select("id, title")
        .or(`requester_id.eq.${user!.id},creator_id.eq.${user!.id}`)
        .order("created_at", { ascending: false })
        .limit(50);
      if (error) throw error;
      return (data ?? []) as Array<{ id: string; title: string }>;
    },
  });
  const collabs = useQuery({
    queryKey: ["family-tree", "my-collabs", user?.id],
    enabled: Boolean(user) && kind === "from_collab",
    queryFn: async () => {
      const [mine, replies] = await Promise.all([
        supabase.from("collab_posts").select("id, title").eq("author_id", user!.id).order("created_at", { ascending: false }).limit(50),
        supabase.from("collab_replies").select("post_id").eq("author_id", user!.id).limit(100),
      ]);
      if (mine.error) throw mine.error;
      if (replies.error) throw replies.error;
      const own = (mine.data ?? []) as Array<{ id: string; title: string }>;
      const replied = uniqueIds(((replies.data ?? []) as Array<{ post_id: string }>).map((r) => r.post_id)).filter((id) => !own.some((o) => o.id === id));
      if (replied.length === 0) return own;
      const more = await supabase.from("collab_posts").select("id, title").in("id", replied);
      if (more.error) throw more.error;
      return [...own, ...((more.data ?? []) as Array<{ id: string; title: string }>)];
    },
  });
  return { requests, collabs };
}

function ContextSelect({
  label,
  value,
  onChange,
  options,
  loading,
  failed,
  empty,
  error,
}: {
  label: string;
  value: string;
  onChange: (v: string) => void;
  options: Array<{ id: string; title: string }>;
  loading: boolean;
  failed: boolean;
  empty: string;
  error?: string;
}) {
  const id = useId();
  return (
    <div>
      <label htmlFor={id} className="field-label">
        {label}
      </label>
      <select
        id={id}
        className="input h-10 py-0"
        value={value}
        onChange={(e) => onChange(e.target.value)}
        disabled={loading || failed}
        aria-invalid={error ? true : undefined}
        aria-describedby={`${id}-hint${error ? ` ${id}-error` : ""}`}
      >
        <option value="">{loading ? "Loading..." : "Pick one"}</option>
        {options.map((o) => (
          <option key={o.id} value={o.id}>
            {o.title}
          </option>
        ))}
      </select>
      <p id={`${id}-hint`} className="field-hint">
        {failed ? "This list could not be loaded right now." : options.length === 0 && !loading ? empty : "Only ones you took part in are listed."}
      </p>
      {error && (
        <p id={`${id}-error`} className="field-error flex items-start gap-1.5" role="alert">
          <AlertCircle className="mt-px h-3.5 w-3.5 shrink-0" aria-hidden />
          <span>{error}</span>
        </p>
      )}
    </div>
  );
}

/** The newer song's creator names a parent. */
export function NameParentForm({ child, onDone, onCancel }: { child: Song; onDone: () => void; onCancel: () => void }) {
  const { user } = useAuth();
  const toast = useToast();
  const refresh = useRefreshFamily();
  const [v, setV, draft] = useDraft<LinkDraft>(`song-link:${child.id}`, EMPTY);
  const set = <K extends keyof LinkDraft>(k: K, x: LinkDraft[K]) => setV((p) => ({ ...p, [k]: x }));
  const [errors, setErrors] = useState<Partial<Record<"source" | "song" | "sunoUrl" | "kind" | "request" | "collab" | "note", string>>>({});
  const [serverError, setServerError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const ctx = useLinkContexts(v.kind);

  const submit = async (e: FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    const form = e.currentTarget;
    const next: typeof errors = {};
    if (!v.source) next.source = "Pick where the parent song is.";
    if (v.source === "mine" && !v.mySongId) next.song = "Pick one of your songs.";
    if (v.source === "mine" && v.mySongId === child.id) next.song = "A song cannot be its own parent. Pick another one.";
    if (v.source === "onus" && !v.otherSongId) next.song = "Search for the song, then pick it from the list.";
    const pasted = v.source === "suno" ? await settleSunoLink(v.sunoUrl, setBusy) : null;
    if (pasted && !SUNO_SONG_URL.test(pasted.url)) next.sunoUrl = pasted.url ? (pasted.error ?? SUNO_SONG_LINK_ERROR) : "Paste the Suno song link.";
    if (!v.kind) next.kind = "Pick how the songs are related.";
    if (v.kind === "answered_request" && !v.requestId) next.request = "Pick the request your song answered.";
    if (v.kind === "from_collab" && !v.collabId) next.collab = "Pick the collab your song came from.";
    if (v.note.length > 300) next.note = "Keep the note to 300 characters.";
    setErrors(next);
    if (Object.keys(next).length) {
      focusFirstInvalid(form);
      return;
    }
    setBusy(true);
    setServerError(null);
    try {
      const link = await proposeSongLink(user!.id, {
        childSongId: child.id,
        parentSongId: v.source === "mine" ? v.mySongId : v.source === "onus" ? v.otherSongId : null,
        parentSunoUrl: pasted?.url ?? null,
        kind: v.kind as SongLinkKind,
        requestId: v.kind === "answered_request" ? v.requestId : null,
        collabId: v.kind === "from_collab" ? v.collabId : null,
        note: v.note,
      });
      draft.clear();
      toast.success(
        link.status === "pending"
          ? `Sent. ${link.parent?.owner ? displayName(link.parent.owner) : "The parent's creator"} is asked to confirm it. Until then only the two of you see it.`
          : "Link added. It shows in the family tree now.",
      );
      await refresh();
      onDone();
    } catch (err) {
      setServerError(linkError(err));
    } finally {
      setBusy(false);
    }
  };

  return (
    <form onSubmit={submit} noValidate className="space-y-6">
      <DraftNote draft={draft} />
      <RadioGroup<Source> legend="Where is the parent song?" name={`src-${child.id}`} value={v.source} onChange={(x) => set("source", x)} options={SOURCES} error={errors.source} />
      {v.source === "mine" && (
        <SongPicker value={v.mySongId} onChange={(x) => set("mySongId", x)} label="Your song that came first" required error={errors.song} />
      )}
      {v.source === "onus" && (
        <div>
          <OnusSongSearch
            excludeId={child.id}
            value={v.otherSongId}
            onPick={(s) => setV((p) => ({ ...p, otherSongId: s.id, otherSongTitle: s.title }))}
            error={errors.song}
          />
          {v.otherSongId && (
            <p className="mt-2 text-sm text-fg-soft" role="status">
              Picked: <span className="font-medium text-fg">{v.otherSongTitle}</span>
            </p>
          )}
        </div>
      )}
      {v.source === "suno" && (
        <SunoLinkField
          label="Suno song link of the parent song"
          value={v.sunoUrl}
          onChange={(x) => {
            set("sunoUrl", x);
            setErrors((p) => ({ ...p, sunoUrl: undefined }));
          }}
          hint="If that song is on ONUS too, we link to it there."
          error={errors.sunoUrl}
        />
      )}
      <RadioGroup<SongLinkKind>
        legend={`How is "${child.title}" related to it?`}
        name={`kind-${child.id}`}
        value={v.kind}
        onChange={(x) => set("kind", x)}
        options={SONG_LINK_KINDS.map((k) => ({ key: k, label: LINK_KIND_LABEL[k], hint: LINK_KIND_HINT[k] }))}
        error={errors.kind}
      />
      {v.kind === "answered_request" && (
        <ContextSelect
          label="Which request?"
          value={v.requestId}
          onChange={(x) => set("requestId", x)}
          options={ctx.requests.data ?? []}
          loading={ctx.requests.isLoading}
          failed={ctx.requests.isError}
          empty="You have not made or answered a request yet. Pick another kind of link."
          error={errors.request}
        />
      )}
      {v.kind === "from_collab" && (
        <ContextSelect
          label="Which collab?"
          value={v.collabId}
          onChange={(x) => set("collabId", x)}
          options={ctx.collabs.data ?? []}
          loading={ctx.collabs.isLoading}
          failed={ctx.collabs.isError}
          empty="You have not posted or replied to a collab yet. Pick another kind of link."
          error={errors.collab}
        />
      )}
      <TextArea
        label="A note for the other creator"
        optional
        rows={3}
        maxLength={300}
        showCount
        value={v.note}
        onChange={(e) => set("note", e.target.value)}
        placeholder="I loved your chorus and built my remix around it."
        error={errors.note}
      />
      <FormError message={serverError} />
      <div className="flex flex-col-reverse gap-2 border-t border-ink-600 pt-5 sm:flex-row sm:justify-end">
        <Button variant="ghost" onClick={onCancel}>
          Cancel
        </Button>
        <Button type="submit" loading={busy}>
          <GitBranch className="h-4 w-4" aria-hidden /> Add to family tree
        </Button>
      </div>
    </form>
  );
}

/* ------------------------------------------------------------------ */
/* Song page section                                                    */
/* ------------------------------------------------------------------ */

/** Parents and children of one song, for the song page. The full tree lives on /songs/:id/family. */
export function FamilySection({ song }: { song: Song }) {
  const { user } = useAuth();
  const q = useSongFamily(song.id, 1);
  const isOwner = user?.id === song.owner_id;
  const parents = (q.data?.edges ?? []).filter((e) => e.generation === -1);
  const children = (q.data?.edges ?? []).filter((e) => e.generation === 1);
  const songs = q.data?.songs ?? new Map<string, Song>();

  const lines = (list: FamilyEdge[]) => (
    <ul className="space-y-1.5">
      {list.map((e) => (
        <li key={e.link_id} className="text-sm text-fg-soft">
          <EdgeSentence edge={e} songs={songs} currentId={song.id} />
          {e.status === "pending" && <span className="ml-1.5 text-xs text-warn">(waiting for confirmation)</span>}
        </li>
      ))}
    </ul>
  );

  return (
    <section aria-labelledby="family-h" className="card p-5 sm:p-6">
      <div className="flex flex-wrap items-baseline justify-between gap-2">
        <h2 id="family-h" className="label">
          Family tree
        </h2>
        <Link to={`/songs/${song.id}/family`} className="link text-sm">
          See the whole family tree
        </Link>
      </div>
      <p className="mt-1 text-sm text-fg-muted">Songs this one came from, and songs that came from it.</p>
      <div className="mt-4">
        {q.isLoading ? (
          <div className="space-y-2" aria-busy="true">
            <div className="skeleton h-5 w-2/3" />
            <div className="skeleton h-5 w-1/2" />
          </div>
        ) : q.isError ? (
          <ErrorState compact error={q.error} onRetry={() => q.refetch()} />
        ) : parents.length + children.length === 0 ? (
          <p className="text-sm text-fg-muted">
            No family yet.{" "}
            {isOwner ? "If this song came from another song, name its parent so both creators get credit." : "When someone remixes or builds on this song, it shows here."}
          </p>
        ) : (
          <div className="space-y-4">
            {parents.length > 0 && (
              <div>
                <h3 className="mb-1.5 text-sm font-semibold text-fg">Came from</h3>
                {lines(parents)}
              </div>
            )}
            {children.length > 0 && (
              <div>
                <h3 className="mb-1.5 text-sm font-semibold text-fg">Led to</h3>
                {lines(children)}
              </div>
            )}
          </div>
        )}
      </div>
      {isOwner && (
        <ButtonLink to={`/songs/${song.id}/family?add=1`} variant="secondary" size="sm" className="mt-4">
          <GitBranch className="h-4 w-4" aria-hidden /> Name a parent song
        </ButtonLink>
      )}
      {isOwner && <WaitingLinks songId={song.id} className="mt-6 border-t border-ink-600 pt-5" />}
    </section>
  );
}
