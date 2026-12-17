import { useEffect, useState, type FormEvent } from "react";
import { Link, useNavigate } from "react-router-dom";
import { useQueryClient } from "@tanstack/react-query";
import { Check, CheckCircle2, LogOut, Plus, X } from "lucide-react";
import { useAuth } from "../auth/AuthProvider";
import { supabase } from "../lib/supabase";
import type { Accent, Profile } from "../lib/types";
import { ACCENTS, GENRE_PRESETS, LIMITS, SKILL_PRESETS } from "../lib/constants";
import { ACCENT_TONES, accentOf } from "../lib/accent";
import { useMySongs } from "../hooks/useSocial";
import { useGenreFollows, useToggleGenre } from "../hooks/useGenreFollows";
import { useToast } from "../components/Toast";
import { friendlyError } from "../lib/errors";
import { Avatar } from "../components/Avatar";
import { PageHeader } from "../components/Cards";
import { ChipInput } from "../components/ChipInput";
import { FormError, TextArea, TextField, Toggle, focusFirstInvalid } from "../components/Field";
import { DisplaySettings } from "../components/DisplaySettings";
import { ErrorState, PageLoading } from "../components/States";
import { Button, Chip, cx } from "../components/ui";

type Errors = Partial<Record<"handle" | "display_name" | "bio" | "avatar_url" | "suno_handle" | "banner_url" | "location" | "links", string>>;

const HTTPS_URL = /^https:\/\/[^\s/$.?#][^\s]*$/i;

function AccentPicker({ value, onChange }: { value: Accent; onChange: (a: Accent) => void }) {
  return (
    <fieldset>
      <legend className="field-label">Accent color</legend>
      <div role="radiogroup" aria-label="Accent color" className="flex flex-wrap gap-3">
        {ACCENTS.map((a) => {
          const tone = ACCENT_TONES[a];
          const selected = a === value;
          return (
            <button
              key={a}
              type="button"
              role="radio"
              aria-checked={selected}
              onClick={() => onChange(a)}
              className={cx(
                "flex flex-col items-center gap-1.5 rounded-lg p-1.5 text-xs transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent-ring",
                selected ? "text-fg" : "text-fg-muted hover:text-fg",
              )}
            >
              <span
                className={cx("flex h-9 w-9 items-center justify-center rounded-full border-2", selected ? "border-fg" : "border-transparent")}
                style={{ background: `hsl(${tone.base})` }}
              >
                {selected && <Check className="h-4 w-4 text-white drop-shadow" aria-hidden />}
              </span>
              {tone.label}
            </button>
          );
        })}
      </div>
      <p className="field-hint">Tints the banner and badges on your profile.</p>
    </fieldset>
  );
}

function LinksEditor({ value, onChange, error }: { value: string[]; onChange: (v: string[]) => void; error?: string }) {
  return (
    <fieldset>
      <legend className="field-label flex w-full items-baseline justify-between gap-3">
        <span>
          Links<span className="ml-1.5 font-normal text-fg-subtle">(optional)</span>
        </span>
        <span className="text-xs font-normal tabular-nums text-fg-subtle">
          {value.length}/{LIMITS.links}
        </span>
      </legend>
      <div className="space-y-2">
        {value.map((link, i) => (
          <div key={i} className="flex gap-2">
            <label className="sr-only" htmlFor={`link-${i}`}>
              Link {i + 1}
            </label>
            <input
              id={`link-${i}`}
              type="url"
              inputMode="url"
              className="input h-10 py-0"
              value={link}
              placeholder="https://..."
              autoComplete="url"
              onChange={(e) => onChange(value.map((v, idx) => (idx === i ? e.target.value : v)))}
              aria-invalid={error && link.trim() && !HTTPS_URL.test(link.trim()) ? true : undefined}
            />
            <button
              type="button"
              onClick={() => onChange(value.filter((_, idx) => idx !== i))}
              className="inline-flex h-10 w-10 shrink-0 items-center justify-center rounded-lg border border-line bg-ink-900 text-fg-muted hover:border-fg-subtle hover:text-fg"
              aria-label={`Remove link ${i + 1}`}
              data-tip="Remove link"
              data-tip-align="end"
            >
              <X className="h-4 w-4" aria-hidden />
            </button>
          </div>
        ))}
      </div>
      {value.length < LIMITS.links && (
        <button
          type="button"
          onClick={() => onChange([...value, ""])}
          className="mt-2 inline-flex h-9 items-center gap-1.5 rounded-lg border border-ink-500 bg-ink-800 px-3 text-sm text-fg-soft hover:bg-ink-700"
        >
          <Plus className="h-4 w-4" aria-hidden /> Add a link
        </button>
      )}
      <p className="field-hint">Your site, YouTube, Instagram, a store. Up to 5, each starting with https://</p>
      {error && (
        <p className="field-error" role="alert">
          {error}
        </p>
      )}
    </fieldset>
  );
}

function PinnedSongSelect({ value, onChange }: { value: string; onChange: (v: string) => void }) {
  const songs = useMySongs();
  const list = songs.data ?? [];
  return (
    <div>
      <label htmlFor="pinned-song" className="field-label">
        Pinned song<span className="ml-1.5 font-normal text-fg-subtle">(optional)</span>
      </label>
      <select id="pinned-song" className="input h-10 py-0" value={value} onChange={(e) => onChange(e.target.value)} disabled={songs.isLoading || songs.isError}>
        <option value="">{songs.isLoading ? "Loading your songs..." : "No pinned song"}</option>
        {list.map((s) => (
          <option key={s.id} value={s.id}>
            {s.title}
          </option>
        ))}
      </select>
      <p className="field-hint">
        {songs.isError ? (
          "Your songs could not be loaded right now."
        ) : list.length === 0 && !songs.isLoading ? (
          <>
            Add a song first, then pin it. <Link to="/songs/new" className="link">Add a Suno song</Link>.
          </>
        ) : (
          "Shown at the top of your profile. Only your own songs can be pinned."
        )}
      </p>
    </div>
  );
}

function GenreFollowsManager() {
  const follows = useGenreFollows();
  const toggle = useToggleGenre();
  const toast = useToast();
  const [draft, setDraft] = useState("");
  const list = follows.data ?? [];
  const lower = list.map((g) => g.toLowerCase());
  const flip = async (genre: string, follow: boolean) => {
    const err = await toggle(genre, follow);
    if (err) toast.error(`Could not update ${genre}. ${friendlyError(err)}`);
  };
  const custom = list.filter((g) => !GENRE_PRESETS.some((p) => p.toLowerCase() === g.toLowerCase()));
  return (
    <section className="card p-6 sm:p-8">
      <h2 className="text-lg font-semibold">Followed genres</h2>
      <p className="mt-1 text-sm text-fg-muted">Pick the genres you want to hear more of. Changes save right away.</p>
      <div className="mt-5">
        {follows.isLoading ? (
          <div className="flex flex-wrap gap-2" aria-busy="true" aria-label="Loading genres">
            {[0, 1, 2, 3, 4].map((i) => (
              <div key={i} className="skeleton h-8 w-20 rounded-full" />
            ))}
          </div>
        ) : follows.isError ? (
          <ErrorState compact error={follows.error} onRetry={() => follows.refetch()} />
        ) : (
          <>
            <div className="flex flex-wrap gap-2" role="group" aria-label="Genres">
              {GENRE_PRESETS.map((g) => {
                const on = lower.includes(g.toLowerCase());
                return (
                  <Chip key={g} selected={on} onClick={() => void flip(g, !on)}>
                    {g}
                  </Chip>
                );
              })}
              {custom.map((g) => (
                <Chip key={g} selected onClick={() => void flip(g, false)}>
                  {g}
                  <X className="h-3.5 w-3.5" aria-label={`Unfollow ${g}`} />
                </Chip>
              ))}
            </div>
            <form
              className="mt-4 flex gap-2"
              onSubmit={(e) => {
                e.preventDefault();
                const g = draft.trim().replace(/\s+/g, " ");
                if (!g || g.length > LIMITS.tagLength) return;
                if (!lower.includes(g.toLowerCase())) void flip(g, true);
                setDraft("");
              }}
            >
              <label htmlFor="genre-draft" className="sr-only">
                Follow another genre
              </label>
              <input id="genre-draft" className="input h-10 max-w-xs py-0" placeholder="Another genre" value={draft} maxLength={LIMITS.tagLength} onChange={(e) => setDraft(e.target.value)} />
              <Button type="submit" variant="secondary" disabled={!draft.trim()}>
                <Plus className="h-4 w-4" aria-hidden /> Follow
              </Button>
            </form>
          </>
        )}
      </div>
    </section>
  );
}

function ProfileForm({ profile }: { profile: Profile }) {
  const qc = useQueryClient();
  const { refreshProfile } = useAuth();
  const [handle, setHandle] = useState(profile.handle);
  const [displayName, setDisplayName] = useState(profile.display_name ?? "");
  const [bio, setBio] = useState(profile.bio ?? "");
  const [avatarUrl, setAvatarUrl] = useState(profile.avatar_url ?? "");
  const [sunoHandle, setSunoHandle] = useState(profile.suno_handle ?? "");
  const [genres, setGenres] = useState<string[]>(profile.genres ?? []);
  const [skills, setSkills] = useState<string[]>(profile.skills ?? []);
  const [openRequests, setOpenRequests] = useState(profile.open_to_requests);
  const [openCollabs, setOpenCollabs] = useState(profile.open_to_collabs);
  const [bannerUrl, setBannerUrl] = useState(profile.banner_url ?? "");
  const [location, setLocation] = useState(profile.location ?? "");
  const [links, setLinks] = useState<string[]>(profile.links ?? []);
  const [accent, setAccent] = useState<Accent>(accentOf(profile.accent));
  const [pinned, setPinned] = useState(profile.pinned_song_id ?? "");
  const [errors, setErrors] = useState<Errors>({});
  const [serverError, setServerError] = useState<string | null>(null);
  const [saved, setSaved] = useState(false);
  const [busy, setBusy] = useState(false);

  // A snapshot of the form lets us say plainly whether there are unsaved changes,
  // and keep the "Saved" message on screen until the next edit.
  const snapshot = JSON.stringify([handle, displayName, bio, avatarUrl, sunoHandle, genres, skills, openRequests, openCollabs, bannerUrl, location, links, accent, pinned]);
  const [savedSnapshot, setSavedSnapshot] = useState(snapshot);
  const dirty = snapshot !== savedSnapshot;

  useEffect(() => {
    if (!dirty) return;
    const warn = (e: BeforeUnloadEvent) => {
      e.preventDefault();
      e.returnValue = "";
    };
    window.addEventListener("beforeunload", warn);
    return () => window.removeEventListener("beforeunload", warn);
  }, [dirty]);

  const submit = async (e: FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    const formEl = e.currentTarget;
    const next: Errors = {};
    const h = handle.trim();
    const s = sunoHandle.trim().replace(/^@/, "");
    const a = avatarUrl.trim();
    if (!LIMITS.handle.pattern.test(h)) next.handle = "Use 3 to 24 letters, numbers or underscores.";
    if (displayName.trim().length > LIMITS.displayName) next.display_name = `Keep it under ${LIMITS.displayName} characters.`;
    if (bio.trim().length > LIMITS.bio) next.bio = `Keep it under ${LIMITS.bio} characters.`;
    if (a && !/^https:\/\/\S+$/.test(a)) next.avatar_url = "Use an image link that starts with https://";
    if (s && !LIMITS.sunoHandle.test(s)) next.suno_handle = "Use up to 40 letters, numbers, dots, dashes or underscores.";
    const b = bannerUrl.trim();
    const loc = location.trim();
    const cleanLinks = links.map((l) => l.trim()).filter(Boolean);
    if (b && !/^https:\/\/\S+$/.test(b)) next.banner_url = "Use an image link that starts with https://";
    if (loc.length > LIMITS.location) next.location = `Keep it under ${LIMITS.location} characters.`;
    if (cleanLinks.length > LIMITS.links) next.links = `Up to ${LIMITS.links} links.`;
    else if (cleanLinks.some((l) => !HTTPS_URL.test(l))) next.links = "Each link must start with https://";
    setErrors(next);
    if (Object.keys(next).length) {
      focusFirstInvalid(formEl);
      return;
    }

    setBusy(true);
    setServerError(null);
    const { error } = await supabase
      .from("profiles")
      .update({
        handle: h,
        display_name: displayName.trim() || null,
        bio: bio.trim() || null,
        avatar_url: a || null,
        suno_handle: s || null,
        genres,
        skills,
        open_to_requests: openRequests,
        open_to_collabs: openCollabs,
        banner_url: b || null,
        location: loc || null,
        links: cleanLinks,
        accent,
        pinned_song_id: pinned || null,
      })
      .eq("id", profile.id);
    setBusy(false);
    if (error) {
      if (error.code === "23505") setErrors({ handle: "That handle is taken. Try another one." });
      else if (/pinned/i.test(error.message ?? "")) setServerError("That song cannot be pinned. Pin one of your own songs.");
      else setServerError(friendlyError(error));
      return;
    }
    setSunoHandle(s);
    setLinks(cleanLinks);
    setSavedSnapshot(JSON.stringify([handle, displayName, bio, avatarUrl, s, genres, skills, openRequests, openCollabs, bannerUrl, location, cleanLinks, accent, pinned]));
    setSaved(true);
    await refreshProfile();
    await qc.invalidateQueries({ queryKey: ["profile"] });
    await qc.invalidateQueries({ queryKey: ["follow-list"] });
  };

  const preview = { handle: handle || profile.handle, display_name: displayName || null, avatar_url: avatarUrl.trim() || null };

  return (
    <form onSubmit={submit} noValidate className="space-y-8">
      <section className="card p-6 sm:p-8">
        <h2 className="text-lg font-semibold">Profile</h2>
        <p className="mt-1 text-sm text-fg-muted">
          This is what people see on{" "}
          <Link to={`/u/${profile.handle}`} className="link">
            your public page
          </Link>
          .
        </p>
        <div className="mt-6 flex items-center gap-4">
          <Avatar profile={preview} size="lg" />
          <div className="min-w-0 text-sm">
            <p className="truncate font-medium">{displayName.trim() || `@${handle}`}</p>
            <p className="truncate text-fg-subtle">@{handle}</p>
          </div>
        </div>
        <div className="mt-6 grid gap-6 sm:grid-cols-2">
          <TextField
            label="Handle"
            prefix="@"
            value={handle}
            onChange={(e) => setHandle(e.target.value.replace(/\s/g, ""))}
            maxLength={LIMITS.handle.max}
            autoComplete="username"
            hint={`Your public name, used in your page link: ${typeof window === "undefined" ? "" : window.location.host}/u/${handle || "handle"}. If you change it, old links to your page stop working.`}
            error={errors.handle}
          />
          <TextField
            label="Display name"
            optional
            value={displayName}
            onChange={(e) => setDisplayName(e.target.value)}
            maxLength={LIMITS.displayName}
            autoComplete="nickname"
            hint="The name shown above your handle. Spaces are fine."
            error={errors.display_name}
          />
        </div>
        <div className="mt-6 space-y-6">
          <TextArea
            label="Bio"
            optional
            value={bio}
            onChange={(e) => setBio(e.target.value)}
            maxLength={LIMITS.bio}
            showCount
            rows={4}
            placeholder="What you make, what you love, what you are great at."
            error={errors.bio}
          />
          <div className="grid gap-6 sm:grid-cols-2">
            <TextField
              label="Avatar image link"
              optional
              type="url"
              value={avatarUrl}
              onChange={(e) => setAvatarUrl(e.target.value)}
              placeholder="https://..."
              autoComplete="photo"
              hint="A link to a square picture of you or your logo."
              error={errors.avatar_url}
            />
            <TextField
              label="Suno handle"
              optional
              prefix="@"
              value={sunoHandle}
              onChange={(e) => setSunoHandle(e.target.value.replace(/\s/g, ""))}
              maxLength={41}
              autoComplete="off"
              hint="We link to your public Suno profile."
              error={errors.suno_handle}
            />
          </div>
          <ChipInput label="Genres" optional value={genres} onChange={setGenres} presets={GENRE_PRESETS} max={LIMITS.tags} maxLength={LIMITS.tagLength} />
          <ChipInput label="Skills" optional value={skills} onChange={setSkills} presets={SKILL_PRESETS} max={LIMITS.tags} maxLength={LIMITS.tagLength} />
        </div>
      </section>

      <section className="card space-y-6 p-6 sm:p-8">
        <div>
          <h2 className="text-lg font-semibold">Look and links</h2>
          <p className="mt-1 text-sm text-fg-muted">Make your page yours.</p>
        </div>
        <div className="grid gap-6 sm:grid-cols-2">
          <TextField
            label="Banner image link"
            optional
            type="url"
            value={bannerUrl}
            onChange={(e) => setBannerUrl(e.target.value)}
            placeholder="https://..."
            hint="A wide image works best. Without one, your accent color makes the banner."
            error={errors.banner_url}
          />
          <TextField
            label="Location"
            optional
            value={location}
            onChange={(e) => setLocation(e.target.value)}
            maxLength={LIMITS.location}
            autoComplete="address-level2"
            placeholder="City, country"
            error={errors.location}
          />
        </div>
        <AccentPicker value={accent} onChange={setAccent} />
        <LinksEditor value={links} onChange={setLinks} error={errors.links} />
        <PinnedSongSelect value={pinned} onChange={setPinned} />
      </section>

      <section className="card space-y-6 p-6 sm:p-8">
        <h2 className="text-lg font-semibold">Availability</h2>
        <Toggle checked={openRequests} onChange={setOpenRequests} label="Taking requests" description="Show a badge on your profile so people know you make custom songs." />
        <Toggle checked={openCollabs} onChange={setOpenCollabs} label="Open to collabs" description="Let other creators know you are up for working together." />
      </section>

      <FormError message={serverError} />
      <div className="flex flex-col-reverse items-stretch gap-3 sm:flex-row sm:items-center sm:justify-end">
        <span role="status" className="inline-flex items-center justify-center gap-1.5 text-sm">
          {dirty ? (
            <span className="text-warn">You have unsaved changes. Press Save changes to keep them.</span>
          ) : saved ? (
            <span className="inline-flex items-center gap-1.5 text-success">
              <CheckCircle2 className="h-4 w-4" aria-hidden /> Saved. Your page shows the changes.
            </span>
          ) : null}
        </span>
        <Button type="submit" size="lg" loading={busy}>
          Save changes
        </Button>
      </div>
    </form>
  );
}

export default function SettingsPage() {
  const { profile, profileLoading, profileError, refreshProfile, signOut, user } = useAuth();
  const navigate = useNavigate();

  return (
    <div className="container-onus py-12 sm:py-16">
      <div className="mx-auto max-w-2xl">
        <PageHeader eyebrow="Settings" title="Your account" description={user?.email ? `Signed in as ${user.email}` : undefined} />
        <div className="mt-10">
          {profileLoading ? (
            <PageLoading />
          ) : profileError ? (
            <ErrorState error={profileError} onRetry={() => void refreshProfile()} />
          ) : profile ? (
            <>
              <ProfileForm key={profile.id} profile={profile} />
              <div className="mt-8">
                <GenreFollowsManager />
              </div>
            </>
          ) : (
            <ErrorState error={new Error("Your profile is still being set up. Try again in a moment.")} onRetry={() => void refreshProfile()} />
          )}
        </div>
        <section className="card mt-8 p-6 sm:p-8" aria-labelledby="display-h">
          <h2 id="display-h" className="text-lg font-semibold">
            Display
          </h2>
          <p className="mb-6 mt-1 text-sm text-fg-muted">Make ONUS calmer or easier to read. Changes apply right away.</p>
          <DisplaySettings />
        </section>
        <section className="card mt-8 flex flex-col gap-4 p-6 sm:flex-row sm:items-center sm:justify-between sm:p-8">
          <div>
            <h2 className="text-lg font-semibold">Sign out</h2>
            <p className="mt-1 text-sm text-fg-muted">Sign out of ONUS on this device. Unsent drafts on this device are removed.</p>
          </div>
          <Button
            variant="secondary"
            onClick={async () => {
              await signOut();
              navigate("/");
            }}
          >
            <LogOut className="h-4 w-4" aria-hidden /> Sign out
          </Button>
        </section>
      </div>
    </div>
  );
}
