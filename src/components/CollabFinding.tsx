/**
 * Finding collaborators: shared pieces for the looking-for posts, /find, Settings and Profile.
 * Data layer: src/lib/features/collabFinding.ts and collabRooms.ts.
 */
import { useEffect, useId, useState, type ReactNode } from "react";
import { Link } from "react-router-dom";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { Bookmark, CheckCircle2, Clock, Globe2, Handshake, Mail, MapPin, Mic2, Music2, Send, Sparkles, UserX } from "lucide-react";
import type { ArtistCard as ArtistRow, CollabPostLookingFor, MakerLabel, Profile, ProfileCollabExtras } from "../lib/types";
import { TOOLS, toolInfo } from "../lib/tools";
import { displayName } from "../lib/format";
import { friendlyError } from "../lib/errors";
import {
  COLLAB_LIMITS,
  COLLAB_ROLES,
  blockPerson,
  broadcastPreview,
  broadcastToMatches,
  getBroadcast,
  COLLAB_TOOL_IDS,
  MAKER_LABELS,
  collabFindKeys,
  creditLabel,
  filtersCanAlert,
  filtersName,
  listSavedSearches,
  saveSearch,
  type CleanFilters,
  type LookingForPost,
  lastActiveText,
  listBlocks,
  makerLabel,
  roleLabel,
  saveCollabProfile,
  scopeLabel,
  unblockPerson,
} from "../lib/features/collabFinding";
import { supabase } from "../lib/supabase";
import { listPersonCredits, listSongCredits, removeMyCredit, roomKeys } from "../lib/features/collabRooms";
import { Avatar } from "./Avatar";
import { ChipInput } from "./ChipInput";
import { ConfirmDialog, Modal } from "./Dialog";
import { FormError, TextField, Toggle } from "./Field";
import { useToast } from "./Toast";
import { Badge, Button, Chip, Tag, cx } from "./ui";
import { MadeTags } from "./MadeTags";

export const COLLAB_TOOLS = TOOLS.filter((t) => (COLLAB_TOOL_IDS as readonly string[]).includes(t.id));

export function toolLabel(id: string): string {
  return toolInfo(id).id === id ? toolInfo(id).label : id;
}

/* ------------------------------------------------------------------ pickers */

function ChipGroup({ label, hint, error, optional, children }: { label: string; hint?: string; error?: string | null; optional?: boolean; children: ReactNode }) {
  const id = useId();
  return (
    <fieldset aria-describedby={`${id}-hint`}>
      <legend className="field-label">
        {label}
        {optional && <span className="ml-1.5 font-normal text-fg-subtle">(optional)</span>}
      </legend>
      <div className="mt-1 flex flex-wrap gap-2">{children}</div>
      {(hint || error) && (
        <p id={`${id}-hint`} className={cx("field-hint", error && "text-danger")} role={error ? "alert" : undefined}>
          {error ?? hint}
        </p>
      )}
    </fieldset>
  );
}

/** Pick roles from the fixed list (up to 6). */
export function RoleChips({
  value,
  onChange,
  label = "Roles",
  hint,
  error,
  optional,
}: {
  value: string[];
  onChange: (next: string[]) => void;
  label?: string;
  hint?: string;
  error?: string | null;
  optional?: boolean;
}) {
  const [note, setNote] = useState<string | null>(null);
  const toggle = (id: string) => {
    setNote(null);
    if (value.includes(id)) onChange(value.filter((v) => v !== id));
    else if (value.length >= COLLAB_LIMITS.roles) setNote(`You can pick up to ${COLLAB_LIMITS.roles}.`);
    else onChange([...value, id]);
  };
  return (
    <ChipGroup label={label} hint={note ?? hint} error={error} optional={optional}>
      {COLLAB_ROLES.map((r) => (
        <Chip key={r.id} selected={value.includes(r.id)} onClick={() => toggle(r.id)}>
          {r.label}
        </Chip>
      ))}
    </ChipGroup>
  );
}

/** Pick music tools (Suno, Treblo, ...), up to 6. */
export function ToolChips({ value, onChange, label = "Tools", hint, optional = true }: { value: string[]; onChange: (next: string[]) => void; label?: string; hint?: string; optional?: boolean }) {
  const toggle = (id: string) => (value.includes(id) ? onChange(value.filter((v) => v !== id)) : value.length < COLLAB_LIMITS.tools && onChange([...value, id]));
  return (
    <ChipGroup label={label} hint={hint} optional={optional}>
      {COLLAB_TOOLS.map((t) => (
        <Chip key={t.id} selected={value.includes(t.id)} onClick={() => toggle(t.id)}>
          {t.label}
        </Chip>
      ))}
    </ChipGroup>
  );
}

/** A plain native select with a label. "" means any. */
export function PlainSelect({
  label,
  value,
  onChange,
  options,
  anyLabel = "Any",
  className,
}: {
  label: string;
  value: string;
  onChange: (v: string) => void;
  options: ReadonlyArray<{ id: string; label: string }>;
  anyLabel?: string | null;
  className?: string;
}) {
  const id = useId();
  return (
    <div className={className}>
      <label htmlFor={id} className="field-label">
        {label}
      </label>
      <select id={id} className="input h-10 py-0" value={value} onChange={(e) => onChange(e.target.value)}>
        {anyLabel !== null && <option value="">{anyLabel}</option>}
        {options.map((o) => (
          <option key={o.id} value={o.id}>
            {o.label}
          </option>
        ))}
      </select>
    </div>
  );
}

/** Radio buttons in a row, for a few choices. */
export function RadioRow<T extends string>({
  label,
  value,
  onChange,
  options,
  hint,
}: {
  label: string;
  value: T | "";
  onChange: (v: T) => void;
  options: ReadonlyArray<{ id: T; label: string }>;
  hint?: string;
}) {
  const name = useId();
  return (
    <fieldset>
      <legend className="field-label">{label}</legend>
      <div className="mt-1 flex flex-wrap gap-2">
        {options.map((o) => (
          <label
            key={o.id}
            className={cx(
              "inline-flex min-h-9 cursor-pointer items-center gap-2 rounded-full border px-3 font-mono text-[0.8125rem]",
              value === o.id ? "border-accent bg-accent-soft text-accent-text" : "border-line text-fg-soft hover:border-fg",
            )}
          >
            <input type="radio" name={name} className="accent-current" checked={value === o.id} onChange={() => onChange(o.id)} />
            {o.label}
          </label>
        ))}
      </div>
      {hint && <p className="field-hint">{hint}</p>}
    </fieldset>
  );
}

/* ------------------------------------------------------------------ looking-for post bits */

/** Roles, scope, thanks, place and tools of a looking-for post, as small badges. */
export function LookingForFacts({ post, compact = false }: { post: CollabPostLookingFor; compact?: boolean }) {
  const roles = post.roles_wanted ?? [];
  const scope = scopeLabel(post.scope);
  const credit = creditLabel(post.credit);
  const tools = post.tools ?? [];
  const place = post.remote_ok === false ? post.city || "In person" : "Remote is fine";
  return (
    <div className={cx("flex flex-col", compact ? "gap-2" : "gap-3")}>
      {roles.length > 0 && (
        <div className="flex flex-wrap items-center gap-1.5">
          {!compact && <span className="mr-1 label">Roles needed</span>}
          {roles.map((r) => (
            <Badge key={r} tone="accent">
              {roleLabel(r)}
            </Badge>
          ))}
        </div>
      )}
      <div className="flex flex-wrap items-center gap-x-3 gap-y-1 text-xs text-fg-muted">
        <span className="inline-flex items-center gap-1">
          {post.remote_ok === false ? <MapPin className="h-3.5 w-3.5" aria-hidden /> : <Globe2 className="h-3.5 w-3.5" aria-hidden />} {place}
        </span>
        {scope && (
          <span className="inline-flex items-center gap-1">
            <Music2 className="h-3.5 w-3.5" aria-hidden /> {scope}
          </span>
        )}
        {credit && (
          <span className="inline-flex items-center gap-1">
            <Handshake className="h-3.5 w-3.5" aria-hidden /> {credit}
          </span>
        )}
        {tools.length > 0 && (
          <span className="inline-flex items-center gap-1">
            <Sparkles className="h-3.5 w-3.5" aria-hidden /> {tools.map(toolLabel).join(", ")}
          </span>
        )}
      </div>
    </div>
  );
}

/* ------------------------------------------------------------------ artist card */

export function ArtistCardView({ artist, now = Date.now() }: { artist: ArtistRow; now?: number }) {
  const active = lastActiveText(artist.last_active_at, now);
  return (
    <article className="card flex h-full flex-col p-5">
      <Link to={`/u/${artist.handle}`} className="flex items-center gap-3 rounded-md hover:opacity-90">
        <Avatar profile={artist} size="md" />
        <span className="min-w-0">
          <span className="block truncate font-semibold text-fg">{displayName(artist)}</span>
          <span className="block truncate text-xs text-fg-subtle">@{artist.handle}</span>
        </span>
      </Link>
      <div className="mt-3 flex flex-wrap gap-1.5">
        {artist.available_now && (
          <Badge tone="success">
            <CheckCircle2 className="h-3 w-3" aria-hidden /> Available now
          </Badge>
        )}
        {artist.maker_label && <Badge>{makerLabel(artist.maker_label)}</Badge>}
      </div>
      {artist.bio && <p className="mt-3 line-clamp-2 text-sm text-fg-muted">{artist.bio}</p>}
      {artist.roles.length > 0 && (
        <div className="mt-3 flex flex-wrap gap-1.5">
          {artist.roles.slice(0, 4).map((r) => (
            <Badge key={r} tone="accent">
              {roleLabel(r)}
            </Badge>
          ))}
        </div>
      )}
      {(artist.genres?.length ?? 0) > 0 && (
        <div className="mt-3 flex flex-wrap gap-1.5">
          {artist.genres!.slice(0, 3).map((g) => (
            <Tag key={g}>{g}</Tag>
          ))}
        </div>
      )}
      <div className="mt-auto pt-4">
        <Link to={`/inbox/${artist.handle}`} className="btn-quiet">
          <Mail className="h-3.5 w-3.5" aria-hidden /> Message
        </Link>
      </div>
      <div className="mt-3 flex flex-wrap items-center gap-x-3 gap-y-1 border-t border-ink-600 pt-3 text-xs text-fg-subtle">
        <span className="inline-flex items-center gap-1">
          <Music2 className="h-3.5 w-3.5" aria-hidden /> {artist.song_count} {artist.song_count === 1 ? "song" : "songs"}
        </span>
        {artist.location && (
          <span className="inline-flex items-center gap-1">
            <MapPin className="h-3.5 w-3.5" aria-hidden /> {artist.location}
          </span>
        )}
        {active && (
          <span className="inline-flex items-center gap-1">
            <Clock className="h-3.5 w-3.5" aria-hidden /> {active}
          </span>
        )}
      </div>
    </article>
  );
}

/* ------------------------------------------------------------------ profile strip */

type WithExtras = Profile & ProfileCollabExtras;

/** Under the bio on a profile: what they do and whether they are free to collaborate now. */
export function CollabStrip({ profile }: { profile: WithExtras }) {
  const roles = profile.roles ?? [];
  const instruments = profile.instruments ?? [];
  const influences = profile.influences ?? [];
  const tools = profile.ai_tools ?? [];
  const maker = makerLabel(profile.maker_label);
  const voice = [profile.voice_type, profile.voice_range].filter(Boolean).join(", ");
  const active = lastActiveText(profile.last_active_at, Date.now());
  const any = profile.available_now || roles.length || instruments.length || influences.length || tools.length || maker || voice || profile.daw;
  if (!any) return null;
  const row = (label: string, body: ReactNode) => (
    <div>
      <dt className="mb-1.5 label">{label}</dt>
      <dd className="flex flex-wrap gap-1.5 text-sm text-fg-soft">{body}</dd>
    </div>
  );
  return (
    <section className="mt-5 rounded-card border border-ink-600 bg-ink-900 p-4" aria-label="Collaborating">
      <div className="flex flex-wrap items-center gap-2">
        <span className="label">Collaborating</span>
        {profile.available_now && (
          <Badge tone="success">
            <CheckCircle2 className="h-3 w-3" aria-hidden /> Available now
          </Badge>
        )}
        {maker && <Badge>{maker}</Badge>}
        {active && <span className="text-xs text-fg-subtle">{active}</span>}
      </div>
      <dl className="mt-3 grid gap-4 sm:grid-cols-2">
        {roles.length > 0 &&
          row(
            "Roles",
            roles.map((r) => (
              <Badge key={r} tone="accent">
                {roleLabel(r)}
              </Badge>
            )),
          )}
        {instruments.length > 0 && row("Instruments", instruments.map((i) => <Tag key={i}>{i}</Tag>))}
        {influences.length > 0 && row("Influences", influences.map((i) => <Tag key={i}>{i}</Tag>))}
        {tools.length > 0 && row("AI tools", tools.map((t) => <Tag key={t}>{toolLabel(t)}</Tag>))}
        {profile.daw && row("Recording software", <span>{profile.daw}</span>)}
        {voice &&
          row(
            "Voice",
            <span className="inline-flex items-center gap-1">
              <Mic2 className="h-3.5 w-3.5" aria-hidden /> {voice}
            </span>,
          )}
      </dl>
    </section>
  );
}

/* ------------------------------------------------------------------ settings */

const VOICE_ROLES = new Set(["vocalist", "human_singer_for_ai_track"]);

/** The "Collaborating" settings card: its own save button, so it never blocks the main profile form. */
export function CollabSettings({ profile }: { profile: WithExtras }) {
  const qc = useQueryClient();
  const [roles, setRoles] = useState<string[]>(profile.roles ?? []);
  const [instruments, setInstruments] = useState<string[]>(profile.instruments ?? []);
  const [influences, setInfluences] = useState<string[]>(profile.influences ?? []);
  const [available, setAvailable] = useState(Boolean(profile.available_now));
  const [daw, setDaw] = useState(profile.daw ?? "");
  const [aiTools, setAiTools] = useState<string[]>(profile.ai_tools ?? []);
  const [maker, setMaker] = useState<MakerLabel | "">(profile.maker_label ?? "");
  const [voiceType, setVoiceType] = useState(profile.voice_type ?? "");
  const [voiceRange, setVoiceRange] = useState(profile.voice_range ?? "");
  const snapshot = JSON.stringify([roles, instruments, influences, available, daw, aiTools, maker, voiceType, voiceRange]);
  const [savedSnap, setSavedSnap] = useState(snapshot);
  const [saved, setSaved] = useState(false);
  const save = useMutation({
    mutationFn: () =>
      saveCollabProfile(profile.id, {
        roles,
        instruments,
        influences,
        availableNow: available,
        daw,
        aiTools,
        makerLabel: maker || null,
        voiceType,
        voiceRange,
      }),
    onSuccess: async () => {
      setSavedSnap(snapshot);
      setSaved(true);
      await qc.invalidateQueries({ queryKey: ["profile"] });
      await qc.invalidateQueries({ queryKey: collabFindKeys.all });
    },
  });
  const dirty = snapshot !== savedSnap;
  useEffect(() => {
    if (dirty) setSaved(false);
  }, [dirty]);
  const showVoice = roles.some((r) => VOICE_ROLES.has(r)) || Boolean(voiceType || voiceRange);

  return (
    <section className="card space-y-6 p-6 sm:p-8" aria-labelledby="collab-settings-h">
      <div>
        <h2 id="collab-settings-h" className="text-lg font-[750]">
          Collaborating
        </h2>
        <p className="mt-1 text-sm text-fg-muted">Tell people what you do, so the right ones find you on the Find page.</p>
      </div>
      <Toggle
        checked={available}
        onChange={setAvailable}
        label="Available now"
        description="People can find you in Find, and you may get one short ask per post from someone looking for your role. Turn it off any time."
      />
      <RoleChips value={roles} onChange={setRoles} label="What you do" optional hint="Pick up to 6. These are the roles people search for." />
      <ChipInput
        label="Instruments"
        optional
        value={instruments}
        onChange={setInstruments}
        presets={["Guitar", "Bass", "Piano", "Drums", "Violin", "Saxophone", "Synth"]}
        max={COLLAB_LIMITS.instruments.count}
        maxLength={COLLAB_LIMITS.instruments.length}
      />
      <ChipInput
        label="Influences"
        optional
        value={influences}
        onChange={setInfluences}
        presets={[]}
        max={COLLAB_LIMITS.influences.count}
        maxLength={COLLAB_LIMITS.influences.length}
        hint="Artists or sounds that shape your music. Type one and press Enter."
      />
      <TextField label="Recording software" optional value={daw} onChange={(e) => setDaw(e.target.value)} maxLength={COLLAB_LIMITS.daw} placeholder="FL Studio, Ableton, GarageBand..." hint="The app you record or edit in, if any." />
      <ToolChips value={aiTools} onChange={setAiTools} label="AI music tools you use" />
      <RadioRow<MakerLabel> label="How you make music" value={maker} onChange={setMaker} options={MAKER_LABELS} hint="An honest label helps people pick the right partner." />
      {showVoice && (
        <div className="grid gap-4 sm:grid-cols-2">
          <TextField label="Voice type" optional value={voiceType} onChange={(e) => setVoiceType(e.target.value)} maxLength={COLLAB_LIMITS.voice} placeholder="Soprano, baritone, rap..." />
          <TextField label="Voice range" optional value={voiceRange} onChange={(e) => setVoiceRange(e.target.value)} maxLength={COLLAB_LIMITS.voice} placeholder="G3 to C5" />
        </div>
      )}
      <FormError message={save.isError ? friendlyError(save.error) : null} />
      <div className="flex flex-col-reverse items-stretch gap-3 sm:flex-row sm:items-center sm:justify-end">
        <span role="status" className="text-sm">
          {dirty ? <span className="text-warn">Unsaved changes in this section.</span> : saved ? <span className="text-success">Saved.</span> : null}
        </span>
        <Button onClick={() => save.mutate()} loading={save.isPending} disabled={!dirty}>
          Save collaborating
        </Button>
      </div>
      <BlockedPeople userId={profile.id} />
    </section>
  );
}

/** People you blocked, with a way back (migration 20261226210000_onus_blocking.sql says what a block does). */
function BlockedPeople({ userId }: { userId: string }) {
  const qc = useQueryClient();
  const q = useQuery({
    queryKey: [...collabFindKeys.blocks(userId), "people"],
    queryFn: async () => {
      const list = await listBlocks(userId);
      if (list.length === 0) return [];
      const { data } = await supabase.from("profiles").select("id,handle,display_name,avatar_url").in("id", list.map((b) => b.blocked_id));
      return (data ?? []) as Array<{ id: string; handle: string; display_name: string | null; avatar_url: string | null }>;
    },
  });
  const unblock = useMutation({
    mutationFn: (other: string) => unblockPerson(userId, other),
    // their posts, comments and requests come back everywhere
    onSuccess: () => qc.invalidateQueries(),
  });
  const list = q.data ?? [];
  return (
    <div className="border-t border-ink-600 pt-5">
      <h3 className="font-semibold">Blocked people</h3>
      <p className="mt-1 text-sm text-fg-muted">{BLOCK_DOES} To block someone, open their profile or your messages with them.</p>
      {list.length === 0 ? (
        <p className="mt-3 text-sm text-fg-subtle">{q.isLoading ? "Loading..." : "You have not blocked anyone."}</p>
      ) : (
        <ul className="mt-3 space-y-2">
          {list.map((p) => (
            <li key={p.id} className="flex items-center justify-between gap-3">
              <Link to={`/u/${p.handle}`} className="flex min-w-0 items-center gap-2 hover:opacity-90">
                <Avatar profile={p} size="sm" />
                <span className="truncate text-sm">{displayName(p)}</span>
              </Link>
              <Button size="sm" variant="secondary" onClick={() => unblock.mutate(p.id)} loading={unblock.isPending && unblock.variables === p.id}>
                <UserX className="h-3.5 w-3.5" aria-hidden /> Unblock
              </Button>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}

/* ------------------------------------------------------------------ block, credits */

const BLOCK_DOES = "Blocking stops private messages and collab asks between you, and hides their posts, comments, chat and requests from you. Their songs still play. They don't get a notice.";

/** Block or unblock a person, on their profile and in your messages with them. Asks first when blocking. */
export function BlockButton({ userId, otherId, name }: { userId: string; otherId: string; name: string }) {
  const qc = useQueryClient();
  const toast = useToast();
  const [asking, setAsking] = useState(false);
  const q = useQuery({ queryKey: collabFindKeys.blocks(userId), queryFn: () => listBlocks(userId) });
  const blocked = (q.data ?? []).some((b) => b.blocked_id === otherId);
  const m = useMutation({
    mutationFn: async (block: boolean) => {
      await (block ? blockPerson(userId, otherId) : unblockPerson(userId, otherId));
      return block;
    },
    onSuccess: (block) => {
      setAsking(false);
      toast.success(block ? `You blocked ${name}.` : `You unblocked ${name}.`);
      // what they wrote goes, or comes back, everywhere
      void qc.invalidateQueries();
    },
  });
  return (
    <>
      <button
        type="button"
        className="btn-quiet"
        onClick={() => (blocked ? m.mutate(false) : setAsking(true))}
        disabled={q.isLoading || m.isPending}
      >
        <UserX className="h-3.5 w-3.5" aria-hidden /> {blocked ? "Unblock" : "Block"}
      </button>
      <ConfirmDialog
        open={asking}
        onClose={() => {
          setAsking(false);
          m.reset();
        }}
        onConfirm={() => m.mutate(true)}
        title={`Block ${name}?`}
        description={`${BLOCK_DOES} You can unblock them any time in Settings.`}
        confirmLabel="Block"
        cancelLabel="Not now"
        danger
        loading={m.isPending}
        error={m.isError ? friendlyError(m.error) : null}
      />
    </>
  );
}

/** Songs this person is credited on, from accepted takes in collab rooms. */
export function ProfileCredits({ personId, isMe }: { personId: string; isMe: boolean }) {
  const q = useQuery({ queryKey: roomKeys.personCredits(personId), queryFn: () => listPersonCredits(personId) });
  if (q.isLoading) return <div className="skeleton h-24 w-full" />;
  if (q.isError) return <p className="text-sm text-danger">{friendlyError(q.error)}</p>;
  const list = q.data ?? [];
  if (list.length === 0)
    return (
      <p className="rounded-card border border-ink-600 p-5 text-sm text-fg-muted">
        {isMe ? "When a room owner accepts your take, you get credit on their song and it shows here. " : "No song credits yet. "}
        <Link to="/rooms" className="link">
          Browse open rooms
        </Link>
      </p>
    );
  return (
    <ul className="divide-y divide-ink-600 rounded-card border border-ink-600">
      {list.map((c) => (
        <li key={c.id} className="flex flex-wrap items-center justify-between gap-2 p-4">
          <span className="min-w-0">
            {c.song ? (
              <>
                <Link to={`/songs/${c.song.id}`} className="font-medium hover:underline">
                  {c.song.title}
                </Link>
                <MadeTags id={c.song.id} song={c.song} className="ml-1.5 align-middle" />
              </>
            ) : (
              <span className="font-medium">A song</span>
            )}
            <span className="ml-2 text-sm text-fg-muted">{roleLabel(c.role)}</span>
          </span>
          {c.from_room && (
            <Link to={`/rooms/${c.from_room}`} className="text-sm text-fg-subtle hover:text-fg">
              From a room
            </Link>
          )}
        </li>
      ))}
    </ul>
  );
}

/** Credits on a song page: people whose takes were accepted in a collab room. A credited person may remove their own. */
export function SongCredits({ songId, viewerId }: { songId: string; viewerId: string | undefined }) {
  const qc = useQueryClient();
  const q = useQuery({ queryKey: roomKeys.songCredits(songId), queryFn: () => listSongCredits(songId) });
  const remove = useMutation({
    mutationFn: (id: string) => removeMyCredit(id),
    onSuccess: () => qc.invalidateQueries({ queryKey: roomKeys.songCredits(songId) }),
  });
  const list = q.data ?? [];
  if (q.isLoading || q.isError || list.length === 0) return null;
  return (
    <section className="card p-5" aria-labelledby={`credits-${songId}`}>
      <h2 id={`credits-${songId}`} className="label">
        Credits
      </h2>
      <ul className="mt-3 space-y-2">
        {list.map((c) => (
          <li key={c.id} className="flex items-center justify-between gap-2">
            <Link to={c.person ? `/u/${c.person.handle}` : "#"} className="flex min-w-0 items-center gap-2 hover:opacity-90">
              <Avatar profile={c.person} size="sm" />
              <span className="min-w-0">
                <span className="block truncate text-sm font-medium">{displayName(c.person)}</span>
                <span className="block text-xs text-fg-subtle">{roleLabel(c.role)}</span>
              </span>
            </Link>
            <span className="flex shrink-0 items-center gap-2">
              {c.from_room && (
                <Link to={`/rooms/${c.from_room}`} className="text-xs text-fg-subtle hover:text-fg">
                  From a room
                </Link>
              )}
              {viewerId && viewerId === c.person_id && (
                <button type="button" className="text-xs text-fg-subtle hover:text-danger" onClick={() => remove.mutate(c.id)} disabled={remove.isPending}>
                  Remove my credit
                </button>
              )}
            </span>
          </li>
        ))}
      </ul>
    </section>
  );
}

/* ------------------------------------------------------------------ board card, save search */

export function LookingForCard({ post }: { post: LookingForPost }) {
  return (
    <Link to={`/collabs/${post.id}`} className="card card-hover group flex h-full flex-col p-5 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent-ring">
      <div className="flex items-start justify-between gap-3">
        <h3 className="line-clamp-2 text-lg font-bold leading-snug text-fg">{post.title}</h3>
        {post.status === "closed" && <Badge className="shrink-0">Closed</Badge>}
      </div>
      <p className="mt-2 line-clamp-2 text-sm text-fg-muted">{post.description}</p>
      <div className="mt-4">
        {(post.roles_wanted?.length ?? 0) > 0 ? (
          <LookingForFacts post={post} compact />
        ) : (
          (post.looking_for?.length ?? 0) > 0 && (
            <div className="flex flex-wrap gap-1.5">
              {post.looking_for!.map((l) => (
                <Badge key={l} tone="accent">
                  {l}
                </Badge>
              ))}
            </div>
          )
        )}
      </div>
      <div className="mt-auto pt-5">
        {(post.genres?.length ?? 0) > 0 && (
          <div className="flex flex-wrap gap-1.5">
            {post.genres!.slice(0, 3).map((g) => (
              <Tag key={g}>{g}</Tag>
            ))}
          </div>
        )}
        <div className="mt-4 flex items-center gap-2 border-t border-ink-600 pt-4 text-xs text-fg-subtle">
          <Avatar profile={post.author} size="xs" />
          <span className="truncate">{displayName(post.author)}</span>
        </div>
      </div>
    </Link>
  );
}

/** "Save this search": stores the filters; with alerts on, new matching collab posts send a notification. */
export function SaveSearchButton({ userId, filters }: { userId: string; filters: CleanFilters }) {
  const qc = useQueryClient();
  const saved = useQuery({ queryKey: collabFindKeys.saved(userId), queryFn: () => listSavedSearches(userId) });
  const count = saved.data?.length ?? 0;
  const full = count >= COLLAB_LIMITS.savedSearches;
  const m = useMutation({
    mutationFn: () => saveSearch(userId, filtersName(filters), filters, filtersCanAlert(filters)),
    onSuccess: () => qc.invalidateQueries({ queryKey: collabFindKeys.saved(userId) }),
  });
  return (
    <div className="flex flex-col items-start gap-1">
      <Button variant="secondary" size="sm" onClick={() => m.mutate()} loading={m.isPending} disabled={full || m.isSuccess}>
        <Bookmark className="h-3.5 w-3.5" aria-hidden /> {m.isSuccess ? "Saved" : "Save this search"}
      </Button>
      <span className="text-xs text-fg-subtle" role="status">
        {m.isError
          ? friendlyError(m.error)
          : full
            ? `You have ${COLLAB_LIMITS.savedSearches} saved searches, the most you can keep. Remove one on the Find page.`
            : !filtersCanAlert(filters)
              ? "Add a role, genre, tool, city, size or thanks to get alerts."
              : m.isSuccess
                ? "We will tell you when a new post matches."
                : null}
      </span>
    </div>
  );
}

/* ------------------------------------------------------------------ ask all matches */

/**
 * Author only, on a looking-for post: send one short message to each available person who fits (up to 20).
 * First shows how many people match and how many asks are left today, then a confirm with an optional note.
 */
export function AskAllMatches({ postId }: { postId: string }) {
  const qc = useQueryClient();
  const [open, setOpen] = useState(false);
  const [note, setNote] = useState("");
  const sent = useQuery({ queryKey: [...collabFindKeys.broadcast(postId), "sent"], queryFn: () => getBroadcast(postId) });
  const preview = useQuery({ queryKey: collabFindKeys.broadcast(postId), queryFn: () => broadcastPreview(postId), enabled: open });
  const send = useMutation({
    mutationFn: () => broadcastToMatches(postId, note),
    onSuccess: async () => {
      setOpen(false);
      await qc.invalidateQueries({ queryKey: collabFindKeys.broadcast(postId) });
    },
  });

  if (sent.data)
    return (
      <p className="flex items-center gap-2 rounded-md border border-success/40 bg-success/10 px-3 py-2 text-sm text-success" role="status">
        <Send className="h-4 w-4" aria-hidden /> Sent to {sent.data.recipient_count} {sent.data.recipient_count === 1 ? "person" : "people"}. Replies come to your inbox.
      </p>
    );

  const p = preview.data;
  const reason = !p
    ? null
    : !p.open
      ? "This post is closed. Reopen it to ask people."
      : p.needs_roles
        ? "Add the roles you need first (Edit post), so ONUS knows who fits."
        : p.already_sent
          ? "You already asked for this post. Each post gets one ask."
          : p.left_today <= 0
            ? `You can ask for ${COLLAB_LIMITS.broadcastsPerDay} posts a day. Try again tomorrow.`
            : p.matches === 0
              ? "Nobody who is marked available fits yet. Save a search or try again later."
              : null;

  return (
    <div>
      <Button variant="secondary" className="w-full" onClick={() => setOpen(true)}>
        <Send className="h-4 w-4" aria-hidden /> Ask all matches
      </Button>
      <Modal
        open={open}
        onClose={() => setOpen(false)}
        title="Ask everyone who fits?"
        description="ONUS sends each matching person one short message from you, with a link to this post. Only people who turned on Available now and have a role you need are asked."
        footer={
          <>
            <Button variant="ghost" onClick={() => setOpen(false)}>
              Cancel
            </Button>
            <Button onClick={() => send.mutate()} loading={send.isPending} disabled={!p || Boolean(reason)}>
              {p && !reason ? `Send to ${Math.min(p.matches, COLLAB_LIMITS.broadcastPeople)}` : "Send"}
            </Button>
          </>
        }
      >
        {preview.isLoading ? (
          <p className="text-sm text-fg-muted">Counting who fits...</p>
        ) : preview.isError ? (
          <FormError message={friendlyError(preview.error)} />
        ) : p ? (
          <div className="space-y-4">
            <p className="text-sm text-fg-soft">
              This sends one message to {Math.min(p.matches, COLLAB_LIMITS.broadcastPeople)} available {p.matches === 1 ? "person" : "people"} who fit
              {p.matches > COLLAB_LIMITS.broadcastPeople ? ` (${p.matches} match; the closest ${COLLAB_LIMITS.broadcastPeople} get it)` : ""}. You can do this
              once per post, and for {COLLAB_LIMITS.broadcastsPerDay} posts a day. You have {p.left_today} left today.
            </p>
            {reason ? (
              <p className="rounded-md border border-warn/40 bg-warn/10 px-3 py-2 text-sm text-warn">{reason}</p>
            ) : (
              <TextField
                label="A short note"
                optional
                value={note}
                onChange={(e) => setNote(e.target.value)}
                maxLength={COLLAB_LIMITS.broadcastNote}
                showCount
                placeholder="Hey! I'd love a warm alto on the chorus."
                hint="It goes at the top of each message. Each person gets one message."
              />
            )}
            <FormError message={send.isError ? friendlyError(send.error) : null} />
          </div>
        ) : null}
      </Modal>
    </div>
  );
}
