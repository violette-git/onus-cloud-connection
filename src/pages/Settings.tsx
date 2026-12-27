import { useEffect, useId, useRef, useState, type FormEvent } from "react";
import { Link, useNavigate } from "react-router-dom";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { AlertTriangle, Check, CheckCircle2, LogOut, Palette, Plus, X } from "lucide-react";
import { useAuth } from "../auth/AuthProvider";
import { supabase } from "../lib/supabase";
import type { Accent, Profile } from "../lib/types";
import { ACCENTS, GENRE_PRESETS, LIMITS, SKILL_PRESETS } from "../lib/constants";
import { ACCENT_TONES, accentOf, presetHex } from "../lib/accent";
import { blend, checkAccent, formatRatio, inkOn, normalizeHex } from "../lib/contrast";
import { useGenreFollows, useToggleGenre } from "../hooks/useGenreFollows";
import { useToast } from "../components/Toast";
import { friendlyError } from "../lib/errors";
import { Avatar } from "../components/Avatar";
import { PageHeader } from "../components/Cards";
import { ChipInput } from "../components/ChipInput";
import { FormError, TextArea, TextField, Toggle, focusFirstInvalid } from "../components/Field";
import { DisplaySettings } from "../components/DisplaySettings";
import { CarSettingsPanel } from "../components/CarSettingsPanel";
import { PushSettingsPanel } from "../components/PushSettingsPanel";
import { FeaturedEditor } from "../components/Featured";
import { ConnectedLoginsCard } from "../components/SocialLogins";
import { ErrorState, PageLoading } from "../components/States";
import { Button, ButtonLink, Chip, cx } from "../components/ui";
import { fetchIsRadioAdmin, streamKeys } from "../lib/features/radioStream";
import { SunoTermsCard } from "../components/SunoTerms";
import { SitePlayerCard } from "../components/embed/SitePlayerSwitch";
import { StandingRightsCard } from "../components/StandingRights";
import { AiLabelPrompt } from "../components/AiLabelPrompt";
import { setUsageCountsShared, usageCountsShared } from "../lib/track";
import { CollabSettings } from "../components/CollabFinding";
import { deleteMyAccount, handleMatches } from "../lib/features/account";
import { InstallCard } from "../components/InstallApp";
import { HistoryCard } from "../components/HistoryCard";
import { shareOrigin } from "../lib/siteAddress";

type Errors = Partial<Record<"handle" | "display_name" | "bio" | "avatar_url" | "suno_handle" | "banner_url" | "location" | "links" | "accent_custom", string>>;

const HTTPS_URL = /^https:\/\/[^\s/$.?#][^\s]*$/i;

function ContrastReport({ hex, onUse }: { hex: string; onUse: (hex: string) => void }) {
  const c = checkAccent(hex);
  return (
    <div className="mt-4 space-y-3">
      <div className="rounded-card border border-ink-600 bg-ink-850 p-4">
        <p className="label mb-2 text-fg-subtle">Preview</p>
        <div className="flex flex-wrap items-center gap-3">
          <span
            className="inline-flex items-center rounded-full border px-2.5 py-0.5 text-xs font-medium leading-5"
            style={{ color: c.text, borderColor: `${c.base}73`, background: blend(c.base, "#1b1a15", 0.14) }}
          >
            Open to collabs
          </span>
          <span className="text-sm font-medium" style={{ color: c.text }}>
            Text in your color
          </span>
          <span className="h-6 w-16 rounded-sm border border-ink-600" style={{ background: c.base }} aria-hidden />
        </div>
      </div>
      {c.readable ? (
        <p className="flex items-start gap-2 text-sm text-success" role="status">
          <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0" aria-hidden />
          <span>
            Easy to read. Text in this color has {formatRatio(c.ratio)} contrast on ONUS. It needs 4.5:1.
          </span>
        </p>
      ) : (
        <div className="space-y-2" role="status">
          <p className="flex items-start gap-2 text-sm text-warn">
            <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0" aria-hidden />
            <span>
              Too dark to read as text on ONUS: {formatRatio(c.ratio)}, and it needs 4.5:1. Your banner keeps this color. Text on your page will use a lighter
              shade, <span className="font-mono">{c.text}</span>.
            </span>
          </p>
          <Button type="button" variant="secondary" size="sm" onClick={() => onUse(c.text)}>
            Use the nearest readable shade
          </Button>
        </div>
      )}
    </div>
  );
}

function AccentPicker({
  value,
  onChange,
  customOn,
  onCustomOn,
  customDraft,
  onCustomDraft,
  error,
}: {
  value: Accent;
  onChange: (a: Accent) => void;
  customOn: boolean;
  onCustomOn: (on: boolean) => void;
  customDraft: string;
  onCustomDraft: (v: string) => void;
  error?: string;
}) {
  const colorId = useId();
  const valid = normalizeHex(customDraft);
  return (
    <fieldset>
      <legend className="field-label">Profile color</legend>
      <div role="radiogroup" aria-label="Profile color" className="flex flex-wrap gap-3">
        {ACCENTS.map((a) => {
          const tone = ACCENT_TONES[a];
          const selected = !customOn && a === value;
          return (
            <button
              key={a}
              type="button"
              role="radio"
              aria-checked={selected}
              onClick={() => {
                onChange(a);
                onCustomOn(false);
              }}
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
        <button
          type="button"
          role="radio"
          aria-checked={customOn}
          onClick={() => {
            if (!customOn && !normalizeHex(customDraft)) onCustomDraft(presetHex(value));
            onCustomOn(true);
          }}
          className={cx(
            "flex flex-col items-center gap-1.5 rounded-lg p-1.5 text-xs transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent-ring",
            customOn ? "text-fg" : "text-fg-muted hover:text-fg",
          )}
        >
          <span
            className={cx("flex h-9 w-9 items-center justify-center rounded-full border-2", customOn ? "border-fg" : "border-line")}
            style={customOn && valid ? { background: valid } : undefined}
          >
            {customOn && valid ? <Check className="h-4 w-4" style={{ color: inkOn(valid) }} aria-hidden /> : <Palette className="h-4 w-4" aria-hidden />}
          </span>
          Custom
        </button>
      </div>
      <p className="field-hint">Tints the banner and badges on your profile.</p>
      {customOn && (
        <div className="mt-4 rounded-card border border-ink-600 bg-ink-900 p-4">
          <div className="flex flex-wrap items-start gap-4">
            <div>
              <label htmlFor={colorId} className="field-label">
                Pick a color
              </label>
              <input
                id={colorId}
                type="color"
                value={valid ?? "#000000"}
                onChange={(e) => onCustomDraft(e.target.value)}
                className="block h-10 w-16 cursor-pointer rounded-lg border border-line bg-ink-850 p-1 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent-ring"
              />
            </div>
            <div className="min-w-[12rem] flex-1">
              <TextField
                label="Hex code"
                value={customDraft}
                onChange={(e) => onCustomDraft(e.target.value.trim())}
                maxLength={7}
                placeholder="#3fa9f5"
                spellCheck={false}
                autoComplete="off"
                autoCapitalize="off"
                hint="A # and 6 letters or numbers, like #3fa9f5."
                error={error}
                className="font-mono"
              />
            </div>
          </div>
          {valid && <ContrastReport hex={valid} onUse={onCustomDraft} />}
        </div>
      )}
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
      <h2 className="text-lg font-[750]">Followed genres</h2>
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
  const [customOn, setCustomOn] = useState(Boolean(normalizeHex(profile.accent_custom)));
  const [customDraft, setCustomDraft] = useState(normalizeHex(profile.accent_custom) ?? "");
  // The custom color as last saved. Only sent when it changes, so saving other fields never depends on it.
  const savedCustom = useRef<string | null>(normalizeHex(profile.accent_custom));
  const [errors, setErrors] = useState<Errors>({});
  const [serverError, setServerError] = useState<string | null>(null);
  const [saved, setSaved] = useState(false);
  const [busy, setBusy] = useState(false);

  // A snapshot of the form lets us say plainly whether there are unsaved changes,
  // and keep the "Saved" message on screen until the next edit.
  const snapshot = JSON.stringify([handle, displayName, bio, avatarUrl, sunoHandle, genres, skills, openRequests, openCollabs, bannerUrl, location, links, accent, customOn, customOn ? customDraft : ""]);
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
    const customHex = customOn ? normalizeHex(customDraft) : null;
    if (customOn && !customHex) next.accent_custom = "Use a # and 6 letters or numbers, like #3fa9f5.";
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
        display_name: displayName.trim(),
        bio: bio.trim(),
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
        ...(customHex !== savedCustom.current ? { accent_custom: customHex } : {}),
      })
      .eq("id", profile.id);
    setBusy(false);
    if (error) {
      if (error.code === "23505") setErrors({ handle: "That handle is taken. Try another one." });
      else if (/accent_custom/i.test(error.message ?? "")) setServerError("Custom colors are not available yet. Pick one of the preset colors for now.");
      else setServerError(friendlyError(error));
      return;
    }
    setSunoHandle(s);
    setLinks(cleanLinks);
    savedCustom.current = customHex;
    if (customHex) setCustomDraft(customHex);
    setSavedSnapshot(JSON.stringify([handle, displayName, bio, avatarUrl, s, genres, skills, openRequests, openCollabs, bannerUrl, location, cleanLinks, accent, customOn, customOn ? (customHex ?? customDraft) : ""]));
    setSaved(true);
    await refreshProfile();
    await qc.invalidateQueries({ queryKey: ["profile"] });
    await qc.invalidateQueries({ queryKey: ["follow-list"] });
  };

  const preview = { handle: handle || profile.handle, display_name: displayName || null, avatar_url: avatarUrl.trim() || null };

  return (
    <form onSubmit={submit} noValidate className="space-y-8">
      <section className="card p-6 sm:p-8">
        <h2 className="text-lg font-[750]">Profile</h2>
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
            hint={`Your public name, used in your page link: ${new URL(shareOrigin()).host}/u/${handle || "handle"}. If you change it, old links to your page stop working.`}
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
          <h2 className="text-lg font-[750]">Look and links</h2>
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
        <AccentPicker
          value={accent}
          onChange={setAccent}
          customOn={customOn}
          onCustomOn={setCustomOn}
          customDraft={customDraft}
          onCustomDraft={setCustomDraft}
          error={errors.accent_custom}
        />
        <LinksEditor value={links} onChange={setLinks} error={errors.links} />
      </section>

      <section className="card space-y-6 p-6 sm:p-8">
        <h2 className="text-lg font-[750]">Availability</h2>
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
                <CollabSettings key={`collab-${profile.id}`} profile={profile} />
              </div>
              <div className="mt-8">
                <FeaturedEditor profileId={profile.id} />
              </div>
              <div className="mt-8">
                <GenreFollowsManager />
              </div>
              <SunoTermsCard uid={profile.id} />
              <StandingRightsCard uid={profile.id} />
              <SitePlayerCard uid={profile.id} />
              <AiLabelPrompt uid={profile.id} />
            </>
          ) : (
            <ErrorState error={new Error("Your profile is still being set up. Try again in a moment.")} onRetry={() => void refreshProfile()} />
          )}
        </div>
        <RadioAdminLink />
        {user && <ConnectedLoginsCard uid={user.id} />}
        <section className="card mt-8 p-6 sm:p-8" aria-labelledby="display-h">
          <h2 id="display-h" className="text-lg font-[750]">
            Display
          </h2>
          <p className="mb-6 mt-1 text-sm text-fg-muted">Make ONUS calmer or easier to read. Changes apply right away.</p>
          <DisplaySettings />
        </section>
        <PushSettingsPanel />
        <CarSettingsPanel />
        <InstallCard />
        {user && <HistoryCard uid={user.id} />}
        <UsageCountsCard />
        <section className="card mt-8 flex flex-col gap-4 p-6 sm:flex-row sm:items-center sm:justify-between sm:p-8">
          <div>
            <h2 className="text-lg font-[750]">Sign out</h2>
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
        {profile && <DeleteAccountCard handle={profile.handle} />}
      </div>
    </div>
  );
}

/** Only radio admins see this: a link to the stream switch at /admin/radio. */
function RadioAdminLink() {
  const { user } = useAuth();
  const admin = useQuery({ queryKey: streamKeys.admin(user?.id ?? ""), queryFn: fetchIsRadioAdmin, enabled: Boolean(user), staleTime: 300_000 });
  if (admin.data !== true) return null;
  return (
    <section className="card mt-8 flex flex-col gap-4 p-6 sm:flex-row sm:items-center sm:justify-between sm:p-8" aria-labelledby="radio-admin-h">
      <div>
        <h2 id="radio-admin-h" className="text-lg font-[750]">
          Radio stream
        </h2>
        <p className="mt-1 text-sm text-fg-muted">Turn the live server stream on or off for every listener, and see if the tape deck is on air.</p>
      </div>
      <ButtonLink to="/admin/radio" variant="secondary">
        Open the stream switch
      </ButtonLink>
    </section>
  );
}

/** Usage counts switch (src/lib/track.ts): kept on this device, on unless switched off. */
function UsageCountsCard() {
  const [on, setOn] = useState(true);
  const [dnt, setDnt] = useState(false);
  useEffect(() => {
    setOn(usageCountsShared());
    const nav = navigator as Navigator & { doNotTrack?: string | null };
    setDnt(nav.doNotTrack === "1");
  }, []);
  return (
    <section className="card mt-8 p-6 sm:p-8" aria-labelledby="usage-counts-h">
      <h2 id="usage-counts-h" className="text-lg font-[750]">
        Usage counts
      </h2>
      <p className="mb-6 mt-1 text-sm text-fg-muted">
        ONUS counts page views, plays and radio minutes with a random browser id, never with your name.{" "}
        <Link to="/privacy" className="link">
          What ONUS counts
        </Link>
      </p>
      <Toggle
        checked={on && !dnt}
        disabled={dnt}
        onChange={(next) => {
          setOn(next);
          setUsageCountsShared(next);
        }}
        label="Share anonymous usage counts"
        description={dnt ? "Your browser asks sites not to track you (Do Not Track), so this browser sends nothing." : "Saved on this device. Off means this browser sends nothing."}
      />
    </section>
  );
}

/** Self-serve account deletion: type your handle to confirm. Owner accounts get a friendly refusal from the database. */
function DeleteAccountCard({ handle }: { handle: string }) {
  const { signOut } = useAuth();
  const navigate = useNavigate();
  const queryClient = useQueryClient();
  const toast = useToast();
  const inputId = useId();
  const [open, setOpen] = useState(false);
  const [typed, setTyped] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const ok = handleMatches(typed, handle);

  async function onDelete(e: FormEvent) {
    e.preventDefault();
    if (!ok || busy) return;
    setBusy(true);
    setError(null);
    try {
      await deleteMyAccount(typed.trim());
    } catch (err) {
      setError(friendlyError(err, "ONUS could not delete your account just now. Nothing was deleted. Try again in a minute."));
      setBusy(false);
      return;
    }
    await signOut();
    queryClient.clear();
    toast.success("Your ONUS account is deleted. Thanks for being here.");
    navigate("/", { replace: true });
  }

  return (
    <section className="card mt-8 border-danger/40 p-6 sm:p-8" aria-labelledby="delete-account-h">
      <h2 id="delete-account-h" className="text-lg font-[750]">
        Delete my account
      </h2>
      <p className="mt-1 text-sm text-fg-muted">This removes your account for good. It can't be undone.</p>
      {!open ? (
        <Button variant="danger" className="mt-5" onClick={() => setOpen(true)}>
          Delete my account
        </Button>
      ) : (
        <form className="mt-5 space-y-4" onSubmit={onDelete} noValidate>
          <div className="rounded-card border border-danger/40 bg-danger/10 p-4 text-sm text-fg-soft">
            <p className="flex items-start gap-2 font-semibold text-danger">
              <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0" aria-hidden />
              <span>Everything below is deleted right away:</span>
            </p>
            <ul className="mt-2 list-disc space-y-1 pl-9">
              <li>Your profile, handle, sign-in and settings.</li>
              <li>Your songs, song files, covers and lyrics, and their spots on ONUS Radio.</li>
              <li>Your posts, comments, likes, reactions, playlists, follows and messages.</li>
              <li>Your requests, collab posts, collab rooms and takes, chat messages and challenge entries.</li>
              <li>Comments other people left on your songs and posts.</li>
            </ul>
            <p className="mt-2 pl-6 text-fg-muted">Copies of chat messages already posted to the ONUS Discord server stay on Discord.</p>
          </div>
          <TextField
            id={inputId}
            label={`Type your handle, ${handle}, to confirm`}
            value={typed}
            onChange={(e) => setTyped(e.target.value)}
            autoComplete="off"
            autoCapitalize="off"
            spellCheck={false}
            prefix="@"
          />
          <FormError message={error} />
          <div className="flex flex-wrap gap-3">
            <Button type="submit" variant="danger" disabled={!ok} loading={busy}>
              Delete my account for good
            </Button>
            <Button
              variant="secondary"
              disabled={busy}
              onClick={() => {
                setOpen(false);
                setTyped("");
                setError(null);
              }}
            >
              Keep my account
            </Button>
          </div>
        </form>
      )}
    </section>
  );
}
